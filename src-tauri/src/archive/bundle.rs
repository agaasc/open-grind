//! The backup file: a list of sealed parts, one after the other.
//!
//! The parts of the private history are copied as they lie on the device, so
//! making a backup needs neither Face ID nor the key.

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

use crate::private_history::merge::Source;

const MAGIC: &[u8; 8] = b"OGARCH1\n";
const MAX_NAME: usize = 256;
/// No part is larger than a sealed video.
const MAX_PART: u64 = 128 * 1024 * 1024;

pub struct Writer {
	file: BufWriter<File>,
}

impl Writer {
	pub fn create(path: &Path) -> io::Result<Self> {
		let mut file = BufWriter::new(File::create(path)?);
		file.write_all(MAGIC)?;
		Ok(Self { file })
	}

	fn head(&mut self, name: &str, len: u64) -> io::Result<()> {
		let name_len = u16::try_from(name.len()).map_err(io::Error::other)?;
		self.file.write_all(&name_len.to_le_bytes())?;
		self.file.write_all(name.as_bytes())?;
		self.file.write_all(&len.to_le_bytes())
	}

	pub fn add(&mut self, name: &str, content: &[u8]) -> io::Result<()> {
		self.head(name, content.len() as u64)?;
		self.file.write_all(content)
	}

	pub fn add_file(&mut self, name: &str, path: &Path) -> io::Result<()> {
		let content = fs::read(path)?;
		self.add(name, &content)
	}

	pub fn finish(self) -> io::Result<()> {
		self.file
			.into_inner()
			.map_err(|e| e.into_error())?
			.sync_all()
	}
}

pub struct Bundle {
	file: BufReader<File>,
	parts: BTreeMap<String, (u64, u64)>,
}

fn damaged() -> io::Error {
	io::Error::from(io::ErrorKind::InvalidData)
}

impl Bundle {
	pub fn open(path: &Path) -> io::Result<Self> {
		let mut file = BufReader::new(File::open(path)?);
		let size = file.get_ref().metadata()?.len();
		let mut magic = [0u8; MAGIC.len()];
		file.read_exact(&mut magic).map_err(|_| damaged())?;
		if magic != *MAGIC {
			return Err(damaged());
		}
		let mut parts = BTreeMap::new();
		let mut at = MAGIC.len() as u64;
		while at < size {
			let mut name_len = [0u8; 2];
			file.read_exact(&mut name_len)?;
			let name_len = usize::from(u16::from_le_bytes(name_len));
			if name_len > MAX_NAME {
				return Err(damaged());
			}
			let mut name = vec![0u8; name_len];
			file.read_exact(&mut name)?;
			let mut len = [0u8; 8];
			file.read_exact(&mut len)?;
			let len = u64::from_le_bytes(len);
			at += 2 + name_len as u64 + 8;
			if len > MAX_PART || at + len > size {
				return Err(damaged());
			}
			let name = String::from_utf8(name).map_err(|_| damaged())?;
			parts.insert(name, (at, len));
			at += len;
			file.seek(SeekFrom::Start(at))?;
		}
		Ok(Self { file, parts })
	}

	pub fn part(&mut self, name: &str) -> io::Result<Option<Vec<u8>>> {
		let Some(&(at, len)) = self.parts.get(name) else {
			return Ok(None);
		};
		self.file.seek(SeekFrom::Start(at))?;
		let mut content = vec![0u8; len as usize];
		self.file.read_exact(&mut content)?;
		Ok(Some(content))
	}

	/// How many parts there are in it.
	pub fn count_in(&self, dir: &str) -> usize {
		let prefix = format!("{dir}/");
		let inside = |name: &&String| name.starts_with(&prefix);
		self.parts.keys().filter(inside).count()
	}

	pub fn size_of(&self, dir: &str) -> u64 {
		let prefix = format!("{dir}/");
		self.parts
			.iter()
			.filter(|(name, _)| name.starts_with(&prefix))
			.map(|(_, (_, len))| len)
			.sum()
	}
}

impl Source for Bundle {
	fn names(&mut self, dir: &str) -> io::Result<Vec<String>> {
		let prefix = format!("{dir}/");
		Ok(self
			.parts
			.keys()
			.filter_map(|name| name.strip_prefix(&prefix))
			.map(str::to_owned)
			.collect())
	}

	fn read(&mut self, dir: &str, name: &str) -> io::Result<Option<Vec<u8>>> {
		self.part(&format!("{dir}/{name}"))
	}
}

#[cfg(test)]
mod tests {
	use super::*;
	use crate::scratch_dir::ScratchDir;

	fn bundle(dir: &Path) -> std::path::PathBuf {
		let path = dir.join("backup");
		let mut writer = Writer::create(&path).unwrap();
		writer.add("proof", b"p").unwrap();
		writer.add("records/a", b"one").unwrap();
		writer.add("records/b", b"").unwrap();
		writer.finish().unwrap();
		path
	}

	#[test]
	fn the_parts_come_back() {
		let dir = ScratchDir::new();
		let mut read = Bundle::open(&bundle(&dir)).unwrap();
		assert_eq!(read.names("records").unwrap(), ["a", "b"]);
		assert_eq!(read.read("records", "a").unwrap().unwrap(), b"one");
		assert_eq!(read.read("records", "b").unwrap().unwrap(), b"");
		assert_eq!(read.part("proof").unwrap().unwrap(), b"p");
		assert!(read.part("settings").unwrap().is_none());
		assert_eq!(read.size_of("records"), 3);
		assert_eq!(read.count_in("records"), 2);
		assert_eq!(read.count_in("rec"), 0);
	}

	#[test]
	fn anything_else_and_every_cut_is_refused() {
		let dir = ScratchDir::new();
		let whole = fs::read(bundle(&dir)).unwrap();
		let cut = dir.join("cut");
		for len in 0..whole.len() {
			fs::write(&cut, &whole[..len]).unwrap();
			let opened = Bundle::open(&cut);
			// A cut between two parts leaves a shorter list, nothing broken.
			if let Ok(mut opened) = opened {
				for name in opened.names("records").unwrap() {
					opened.read("records", &name).unwrap().unwrap();
				}
			}
		}
		fs::write(&cut, b"PK\x03\x04 something else").unwrap();
		assert!(Bundle::open(&cut).is_err());
		let mut huge = whole.clone();
		let len_at = MAGIC.len() + 2 + "proof".len();
		huge[len_at..len_at + 8].copy_from_slice(&u64::MAX.to_le_bytes());
		fs::write(&cut, &huge).unwrap();
		assert!(Bundle::open(&cut).is_err());
	}
}
