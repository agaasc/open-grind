//! Reads zip files, as far as other apps export them: no encryption, no
//! parts over 4 GB. Sizes in the file are never trusted.

use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::Path;

use flate2::read::DeflateDecoder;

const END: &[u8; 4] = b"PK\x05\x06";
const ENTRY: &[u8; 4] = b"PK\x01\x02";
const LOCAL: &[u8; 4] = b"PK\x03\x04";
const END_LEN: usize = 22;
const ENTRY_LEN: usize = 46;
const LOCAL_LEN: usize = 30;
const MAX_COMMENT: u64 = 65_535;
const MAX_DIRECTORY: usize = 16 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct Entry {
	pub name: String,
	stored: bool,
	compressed: u64,
	at: u64,
}

pub struct Zip {
	file: File,
	pub entries: Vec<Entry>,
}

fn damaged() -> io::Error {
	io::Error::from(io::ErrorKind::InvalidData)
}

fn number(bytes: &[u8], at: usize, len: usize) -> io::Result<u64> {
	let bytes = bytes.get(at..at + len).ok_or_else(damaged)?;
	Ok(bytes
		.iter()
		.rev()
		.fold(0, |sum, &byte| sum << 8 | u64::from(byte)))
}

impl Zip {
	pub fn open(path: &Path) -> io::Result<Self> {
		let mut file = File::open(path)?;
		let size = file.metadata()?.len();
		let tail_len = size.min(MAX_COMMENT + END_LEN as u64);
		file.seek(SeekFrom::Start(size - tail_len))?;
		let mut tail = Vec::new();
		file.by_ref().take(tail_len).read_to_end(&mut tail)?;
		let end = tail
			.windows(END.len())
			.rposition(|part| part == END)
			.ok_or_else(damaged)?;
		let end = &tail[end..];
		let len = number(end, 12, 4)? as usize;
		if len > MAX_DIRECTORY {
			return Err(damaged());
		}
		file.seek(SeekFrom::Start(number(end, 16, 4)?))?;
		let mut directory = vec![0u8; len];
		file.read_exact(&mut directory)?;
		let mut entries = Vec::new();
		let mut rest = &directory[..];
		while rest.starts_with(ENTRY) {
			let name_len = number(rest, 28, 2)? as usize;
			let extra = number(rest, 30, 2)? + number(rest, 32, 2)?;
			let name = rest
				.get(ENTRY_LEN..ENTRY_LEN + name_len)
				.ok_or_else(damaged)?;
			let encrypted = number(rest, 8, 2)? & 1 == 1;
			let method = number(rest, 10, 2)?;
			if !encrypted && (method == 0 || method == 8) {
				entries.push(Entry {
					name: String::from_utf8_lossy(name).into_owned(),
					stored: method == 0,
					compressed: number(rest, 20, 4)?,
					at: number(rest, 42, 4)?,
				});
			}
			rest = rest
				.get(ENTRY_LEN + name_len + extra as usize..)
				.ok_or_else(damaged)?;
		}
		Ok(Self { file, entries })
	}

	/// Refuses anything larger than `most`, whatever the file claims.
	pub fn read(&mut self, entry: &Entry, most: u64) -> io::Result<Vec<u8>> {
		self.file.seek(SeekFrom::Start(entry.at))?;
		let mut head = [0u8; LOCAL_LEN];
		self.file.read_exact(&mut head)?;
		if !head.starts_with(LOCAL) {
			return Err(damaged());
		}
		let skip = number(&head, 26, 2)? + number(&head, 28, 2)?;
		self.file.seek(SeekFrom::Current(skip as i64))?;
		let part = (&mut self.file).take(entry.compressed);
		let mut content = Vec::new();
		if entry.stored {
			part.take(most + 1).read_to_end(&mut content)?;
		} else {
			DeflateDecoder::new(part)
				.take(most + 1)
				.read_to_end(&mut content)?;
		}
		if content.len() as u64 > most {
			return Err(io::Error::other("too large"));
		}
		Ok(content)
	}

	/// By its last part without the extension, in any case.
	pub fn named(&self, dir: &str, stem: &str) -> Option<Entry> {
		self.entries
			.iter()
			.find(|entry| {
				let path = Path::new(&entry.name);
				let in_dir = path
					.parent()
					.is_some_and(|parent| parent.ends_with(dir));
				in_dir
					&& path.file_stem().is_some_and(|name| {
						name.to_string_lossy().eq_ignore_ascii_case(stem)
					})
			})
			.cloned()
	}
}

#[cfg(test)]
pub mod tests {
	use super::*;
	use crate::scratch_dir::ScratchDir;
	use flate2::{write::DeflateEncoder, Compression};
	use std::io::Write;

	/// Every second file is compressed, as real archives mix both.
	pub fn zipped(files: &[(&str, &[u8])]) -> Vec<u8> {
		let mut zip = Vec::new();
		let mut directory = Vec::new();
		for (index, (name, content)) in files.iter().enumerate() {
			let packed = index % 2 == 1;
			let body = if packed {
				let mut encoder =
					DeflateEncoder::new(Vec::new(), Compression::default());
				encoder.write_all(content).unwrap();
				encoder.finish().unwrap()
			} else {
				content.to_vec()
			};
			let at = zip.len() as u32;
			let mut about = vec![20, 0, 0, 0, if packed { 8 } else { 0 }, 0];
			about.extend([0; 8]);
			about.extend((body.len() as u32).to_le_bytes());
			about.extend((content.len() as u32).to_le_bytes());
			about.extend((name.len() as u16).to_le_bytes());
			about.extend([0; 2]);
			zip.extend(LOCAL);
			zip.extend(&about);
			zip.extend(name.as_bytes());
			zip.extend(&body);
			directory.extend(ENTRY);
			directory.extend([20, 0]);
			directory.extend(&about);
			directory.extend([0; 10]);
			directory.extend(at.to_le_bytes());
			directory.extend(name.as_bytes());
		}
		let start = zip.len() as u32;
		zip.extend(&directory);
		zip.extend(END);
		zip.extend([0; 8]);
		zip.extend((directory.len() as u32).to_le_bytes());
		zip.extend(start.to_le_bytes());
		zip.extend([0; 2]);
		zip
	}

	#[test]
	fn stored_and_compressed_files_come_back() {
		let dir = ScratchDir::new();
		let path = dir.join("a.zip");
		let long = "abc".repeat(1000);
		std::fs::write(
			&path,
			zipped(&[("x/a.txt", b"one"), ("x/B.txt", long.as_bytes())]),
		)
		.unwrap();
		let mut zip = Zip::open(&path).unwrap();
		let a = zip.named("x", "a").unwrap();
		let b = zip.named("x", "b").unwrap();
		assert_eq!(zip.read(&a, 10).unwrap(), b"one");
		assert_eq!(zip.read(&b, 3000).unwrap(), long.as_bytes());
		assert!(zip.read(&b, 2999).is_err());
		assert!(zip.named("y", "a").is_none());
	}

	#[test]
	fn a_cut_file_is_no_trouble() {
		let dir = ScratchDir::new();
		let path = dir.join("a.zip");
		let whole = zipped(&[("a", b"one"), ("b", b"two")]);
		for cut in 0..whole.len() {
			for part in [&whole[..cut], &whole[cut..]] {
				std::fs::write(&path, part).unwrap();
				let Ok(mut zip) = Zip::open(&path) else {
					continue;
				};
				for entry in zip.entries.clone() {
					let _ = zip.read(&entry, 100);
				}
			}
		}
	}
}
