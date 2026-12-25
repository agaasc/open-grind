//! Brings two copies of the history together: for every record the newer one
//! wins, and what was deleted stays deleted.

use std::collections::BTreeSet;
use std::time::{SystemTime, UNIX_EPOCH};

use super::media::SMALL;
use super::*;

/// Where another copy lies: a backup file or the shared folder.
pub(crate) trait Source {
	fn names(&mut self, dir: &str) -> io::Result<Vec<String>>;
	fn read(&mut self, dir: &str, name: &str) -> io::Result<Option<Vec<u8>>>;
}

pub(crate) const RECORDS_DIR: &str = "records";
pub(crate) const MEDIA_DIR: &str = "media";

const DELETED: &str = "{\"kind\":\"deleted\"";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Head {
	kind: String,
	#[serde(default)]
	id: String,
	#[serde(default)]
	updated_at: f64,
	#[serde(default)]
	media: Vec<MediaHead>,
}

#[derive(Deserialize)]
struct MediaHead {
	id: String,
}

impl Head {
	fn of(record: &[u8]) -> Option<Self> {
		serde_json::from_slice(record).ok()
	}

	fn key(&self) -> String {
		match self.kind.as_str() {
			"settings" => "settings".to_owned(),
			"deleted" => self.id.clone(),
			kind => format!("{kind}:{}", self.id),
		}
	}
}

pub(super) fn is_deleted(record: &[u8]) -> bool {
	record.starts_with(DELETED.as_bytes())
}

/// Kept in place of the record, so that another copy does not bring it back.
pub(super) fn deleted(key: &str) -> Vec<u8> {
	let now = SystemTime::now()
		.duration_since(UNIX_EPOCH)
		.map_or(0, |since| since.as_millis() as u64);
	let id = serde_json::Value::from(key);
	format!("{DELETED},\"id\":{id},\"updatedAt\":{now}}}").into_bytes()
}

fn newer(record: &[u8], than: &[u8]) -> bool {
	let at = |record| Head::of(record).map_or(0.0, |head| head.updated_at);
	at(record) > at(than)
}

impl Files {
	pub(crate) fn sealed_names(&self, dir: &str) -> io::Result<Vec<String>> {
		Ok(entries(&self.root.join(dir))?
			.iter()
			.map(|path| file_name(path))
			.filter(|name| !name.starts_with('.'))
			.collect())
	}

	pub(crate) fn sealed_path(&self, dir: &str, name: &str) -> PathBuf {
		self.root.join(dir).join(name)
	}

	/// A copy that is already sealed with the same secret.
	pub(crate) fn put_sealed(
		&self,
		dir: &str,
		name: &str,
		sealed: &[u8],
	) -> io::Result<()> {
		fs::create_dir_all(self.root.join(dir))?;
		replace(&self.sealed_path(dir, name), sealed)
	}

	fn unsealed(&self, secret: &Secret, name: &str) -> Option<Vec<u8>> {
		let sealed = fs::read(self.sealed_path(RECORDS, name)).ok()?;
		open(&secret.key(), name, &sealed)
	}

	/// Whether it was newer than what is here.
	fn merge_record(
		&self,
		secret: &Secret,
		record: &[u8],
	) -> io::Result<bool> {
		let Some(head) = Head::of(record) else {
			return Ok(false);
		};
		let key = head.key();
		let known = self.unsealed(secret, &secret.name_of(&key));
		if known.is_some_and(|known| !newer(record, &known)) {
			return Ok(false);
		}
		self.write(secret, &key, record)?;
		Ok(true)
	}

	/// Everything the records mention, small copies included.
	pub(crate) fn wanted_media(
		&self,
		secret: &Secret,
	) -> io::Result<BTreeSet<String>> {
		let mut wanted = BTreeSet::new();
		for name in self.sealed_names(RECORDS)? {
			let head = self
				.unsealed(secret, &name)
				.and_then(|record| Head::of(&record));
			for MediaHead { id } in head.into_iter().flat_map(|head| head.media)
			{
				wanted.insert(format!("{id}{SMALL}"));
				wanted.insert(id);
			}
		}
		Ok(wanted)
	}

	/// Takes over what is newer over there. Answers whether anything was.
	pub(crate) fn merge_from(
		&self,
		secret: &Secret,
		source: &mut dyn Source,
		theirs: &Secret,
		with_media: bool,
	) -> io::Result<bool> {
		let mut changed = false;
		let their_key = theirs.key();
		for name in source.names(RECORDS_DIR)? {
			let Some(sealed) = source.read(RECORDS_DIR, &name)? else {
				continue;
			};
			let Some(record) = open(&their_key, &name, &sealed) else {
				tracing::warn!("[private-history] a copied record stays shut");
				continue;
			};
			changed |= self.merge_record(secret, &record)?;
		}
		if with_media {
			for id in self.wanted_media(secret)? {
				if self.has_media(secret, &id) {
					continue;
				}
				let name = theirs.name_of(&id);
				let content = source
					.read(MEDIA_DIR, &name)?
					.and_then(|sealed| open(&their_key, &name, &sealed));
				if let Some(content) = content {
					self.write_media(secret, &id, &content)?;
					changed = true;
				}
			}
		}
		Ok(changed)
	}

	/// Which of two sealed copies of one record is newer.
	pub(crate) fn sealed_is_newer(
		secret: &Secret,
		name: &str,
		sealed: &[u8],
		than: &[u8],
	) -> bool {
		let key = secret.key();
		match (open(&key, name, sealed), open(&key, name, than)) {
			(Some(record), Some(than)) => newer(&record, &than),
			(Some(_), None) => true,
			(None, _) => false,
		}
	}

	/// Seals everything anew under another secret, all of it or nothing.
	pub(crate) fn rekey(&self, from: &Secret, to: &Secret) -> io::Result<()> {
		let next = Files {
			root: self.root.with_extension("next"),
		};
		remove_any(&next.root)?;
		next.start(to)?;
		for name in self.sealed_names(RECORDS)? {
			let record = self.unsealed(from, &name).ok_or_else(shut)?;
			let head = Head::of(&record).ok_or_else(shut)?;
			next.write(to, &head.key(), &record)?;
		}
		for id in self.wanted_media(from)? {
			if let Some(content) = self.read_media(from, &id) {
				next.write_media(to, &id, &content)?;
			}
		}
		let old = self.root.with_extension("old");
		remove_any(&old)?;
		fs::rename(&self.root, &old)?;
		if let Err(error) = fs::rename(&next.root, &self.root) {
			fs::rename(&old, &self.root)?;
			return Err(error);
		}
		remove_any(&old)
	}
}

fn shut() -> io::Error {
	io::Error::other("a record does not open")
}

#[cfg(test)]
mod tests {
	use super::super::tests::{files, secret};
	use super::*;

	impl Source for Files {
		fn names(&mut self, dir: &str) -> io::Result<Vec<String>> {
			self.sealed_names(dir)
		}

		fn read(
			&mut self,
			dir: &str,
			name: &str,
		) -> io::Result<Option<Vec<u8>>> {
			Ok(fs::read(self.sealed_path(dir, name)).ok())
		}
	}

	fn person(id: &str, at: u64, media: &str) -> String {
		format!(
			"{{\"kind\":\"person\",\"id\":\"{id}\",\"updatedAt\":{at},\"media\":[{media}]}}"
		)
	}

	fn add(files: &Files, by: u8, id: &str, at: u64, media: &str) {
		let record = person(id, at, media);
		files
			.write(&secret(by), &format!("person:{id}"), record.as_bytes())
			.unwrap();
	}

	fn text(files: &Files, by: u8) -> String {
		String::from_utf8(files.load(&secret(by)).unwrap()).unwrap()
	}

	#[test]
	fn the_newer_record_wins_even_from_another_secret() {
		let (_a, here) = files();
		let (_b, mut there) = files();
		add(&here, 1, "x", 5, "");
		add(&here, 1, "y", 5, "");
		add(&there, 2, "x", 9, "");
		add(&there, 2, "y", 3, "");
		add(&there, 2, "z", 1, "");
		assert!(here
			.merge_from(&secret(1), &mut there, &secret(2), true)
			.unwrap());
		let records = text(&here, 1);
		assert!(records.contains(&person("x", 9, "")));
		assert!(records.contains(&person("y", 5, "")));
		assert!(records.contains(&person("z", 1, "")));
		assert!(!here
			.merge_from(&secret(1), &mut there, &secret(2), true)
			.unwrap());
	}

	#[test]
	fn what_was_deleted_does_not_come_back() {
		let (_a, here) = files();
		let (_b, mut there) = files();
		add(&here, 1, "x", 5, "");
		add(&there, 1, "x", 5, "");
		here.remove(&secret(1), "person:x").unwrap();
		assert_eq!(text(&here, 1), "[]");
		here.merge_from(&secret(1), &mut there, &secret(1), true)
			.unwrap();
		assert_eq!(text(&here, 1), "[]");
		let mut here = here;
		there
			.merge_from(&secret(1), &mut here, &secret(1), true)
			.unwrap();
		assert_eq!(text(&there, 1), "[]");
	}

	#[test]
	fn photos_come_along_only_when_asked() {
		let (_a, here) = files();
		let (_b, mut there) = files();
		add(&there, 2, "x", 5, "{\"id\":\"p\"}");
		there.write_media(&secret(2), "p", b"photo").unwrap();
		there.write_media(&secret(2), "p.small", b"small").unwrap();
		here.merge_from(&secret(1), &mut there, &secret(2), false)
			.unwrap();
		assert!(here.read_media(&secret(1), "p").is_none());
		here.merge_from(&secret(1), &mut there, &secret(2), true)
			.unwrap();
		assert_eq!(here.read_media(&secret(1), "p").unwrap(), "photo");
		assert_eq!(here.read_media(&secret(1), "p.small").unwrap(), "small");
	}

	#[test]
	fn a_new_secret_opens_everything_and_the_old_one_nothing() {
		let (_dir, files) = files();
		files.start(&secret(1)).unwrap();
		add(&files, 1, "x", 5, "{\"id\":\"p\"}");
		files.write_media(&secret(1), "p", b"photo").unwrap();
		let before = text(&files, 1);
		files.rekey(&secret(1), &secret(2)).unwrap();
		assert!(files.opens_with(&secret(2)).unwrap());
		assert!(!files.opens_with(&secret(1)).unwrap());
		assert_eq!(text(&files, 2), before);
		assert_eq!(text(&files, 1), "[]");
		assert_eq!(files.read_media(&secret(2), "p").unwrap(), "photo");
	}

	#[test]
	fn a_change_of_secret_that_fails_changes_nothing() {
		let (_dir, files) = files();
		files.start(&secret(1)).unwrap();
		add(&files, 1, "x", 5, "");
		add(&files, 3, "y", 5, "");
		assert!(files.rekey(&secret(1), &secret(2)).is_err());
		assert!(files.opens_with(&secret(1)).unwrap());
		assert!(text(&files, 1).contains("\"x\""));
	}
}
