//! One folder that all devices of a person share, usually in iCloud Drive.
//!
//! Everything in it is sealed, so whoever runs the folder sees only sizes and
//! dates. A device looks at a file again only when one of the two changed.

use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime};

use super::{Key, PROOF, SETTINGS, VAULT_KEY};
use crate::chat_cache::{entries, file_name, open, remove_any, seal};
use crate::private_history::merge::{MEDIA_DIR, RECORDS_DIR};
use crate::private_history::secret::Secret;
use crate::private_history::{Files, Outcome, PrivateHistoryError as Error};

/// A photo arrives before the record that mentions it.
const UNWANTED_FOR: Duration = Duration::from_secs(24 * 60 * 60);
const NAME_LEN: usize = 64;

/// Where photos and videos go.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Media {
	/// Not at all.
	Leave,
	/// To both sides.
	Copy,
	/// Into the folder and nowhere else: this app reads them from there.
	Move,
}

impl Media {
	pub fn wanted(wanted: bool) -> Self {
		match (wanted || Self::ONLY_THERE, Self::ONLY_THERE) {
			(false, _) => Self::Leave,
			(true, false) => Self::Copy,
			(true, true) => Self::Move,
		}
	}

	/// MyMeets keeps no copies of its own.
	pub const ONLY_THERE: bool = cfg!(feature = "mymeets");
}

/// How a file outside the app is reached. The system may have to download it
/// first or tell other apps to wait.
pub trait Reach {
	fn reading<T>(
		&self,
		path: &Path,
		read: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T>;
	fn writing<T>(
		&self,
		path: &Path,
		write: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T>;
}

fn is_old(path: &Path) -> bool {
	stamp(path).is_some_and(|(modified, _)| {
		modified.elapsed().is_ok_and(|age| age > UNWANTED_FOR)
	})
}

pub struct Folder<R: Reach> {
	pub root: PathBuf,
	pub reach: R,
}

pub(super) type Stamp = (SystemTime, u64);

pub(super) fn stamp(path: &Path) -> Option<Stamp> {
	let about = fs::metadata(path).ok()?;
	Some((about.modified().ok()?, about.len()))
}

/// As they were after the last look: this device and the folder.
static SEEN: Mutex<Option<HashMap<PathBuf, (Stamp, Stamp)>>> = Mutex::new(None);

pub fn forget_seen() {
	*SEEN.lock().unwrap_or_else(PoisonError::into_inner) = None;
}

fn unchanged(path: &Path, now: (Option<Stamp>, Option<Stamp>)) -> bool {
	let (Some(ours), Some(theirs)) = now else {
		return false;
	};
	SEEN.lock()
		.unwrap_or_else(PoisonError::into_inner)
		.as_ref()
		.is_some_and(|seen| seen.get(path) == Some(&(ours, theirs)))
}

fn saw(path: PathBuf, now: (Option<Stamp>, Option<Stamp>)) {
	if let (Some(ours), Some(theirs)) = now {
		SEEN.lock()
			.unwrap_or_else(PoisonError::into_inner)
			.get_or_insert_default()
			.insert(path, (ours, theirs));
	}
}

/// iCloud leaves “.name.icloud” in place of a file it has not downloaded.
fn real_name(name: &str) -> String {
	name.strip_prefix('.')
		.and_then(|name| name.strip_suffix(".icloud"))
		.unwrap_or(name)
		.to_owned()
}

fn is_ours(name: &str) -> bool {
	name.len() == NAME_LEN && name.bytes().all(|b| b.is_ascii_hexdigit())
}

impl<R: Reach> Folder<R> {
	pub(super) fn path(&self, dir: &str, name: &str) -> PathBuf {
		self.root.join(dir).join(name)
	}

	fn exists(&self, dir: &str, name: &str) -> bool {
		let path = self.path(dir, name);
		path.is_file()
			|| path.with_file_name(format!(".{name}.icloud")).is_file()
	}

	pub(super) fn names(&self, dir: &str) -> io::Result<BTreeSet<String>> {
		let dir = self.root.join(dir);
		if !dir.is_dir() {
			return Ok(BTreeSet::new());
		}
		self.reach.reading(&dir, |dir| {
			Ok(entries(dir)?
				.iter()
				.map(|path| real_name(&file_name(path)))
				.filter(|name| is_ours(name))
				.collect())
		})
	}

	pub(super) fn read(
		&self,
		dir: &str,
		name: &str,
	) -> io::Result<Option<Vec<u8>>> {
		if !self.exists(dir, name) {
			return Ok(None);
		}
		self.reach
			.reading(&self.path(dir, name), |path| fs::read(path))
			.map(Some)
	}

	pub(super) fn write(
		&self,
		dir: &str,
		name: &str,
		content: &[u8],
	) -> io::Result<()> {
		fs::create_dir_all(self.root.join(dir))?;
		self.reach.writing(&self.path(dir, name), |path| {
			// Half a file must never be uploaded under the real name.
			let temp = std::env::temp_dir().join(format!("sync-{name}"));
			fs::write(&temp, content)?;
			let moved = fs::rename(&temp, path)
				.or_else(|_| fs::copy(&temp, path).map(drop));
			fs::remove_file(&temp).ok();
			moved
		})
	}

	fn remove(&self, dir: &str, name: &str) -> io::Result<()> {
		self.reach.writing(&self.path(dir, name), remove_any)
	}

	/// None while nobody shares anything in it yet.
	pub fn belongs_to(&self, key: &Key) -> io::Result<Option<bool>> {
		Ok(self
			.read("", PROOF)?
			.map(|proof| open(key, PROOF, &proof).is_some()))
	}

	/// Makes it the folder of this key, unless it is someone else's.
	pub fn claim(&self, key: &Key) -> Outcome<()> {
		match self.belongs_to(key)? {
			Some(true) => Ok(()),
			Some(false) => Err(Error::OtherKey),
			None => {
				let proof = seal(key, PROOF, PROOF.as_bytes())?;
				Ok(self.write("", PROOF, &proof)?)
			}
		}
	}

	/// The part of it that belongs to the photo vault.
	pub fn vault(self) -> Self {
		Self {
			root: self.root.join("vault"),
			..self
		}
	}

	pub fn vault_key(&self) -> io::Result<Option<Vec<u8>>> {
		self.read("", VAULT_KEY)
	}

	pub fn save_vault_key(&self, sealed: &[u8]) -> io::Result<()> {
		self.write("", VAULT_KEY, sealed)
	}

	pub fn has_records(&self) -> io::Result<bool> {
		Ok(!self.names(RECORDS_DIR)?.is_empty())
	}

	pub fn settings(&self, key: &Key) -> io::Result<Option<String>> {
		Ok(self
			.read("", SETTINGS)?
			.and_then(|sealed| open(key, SETTINGS, &sealed))
			.and_then(|settings| String::from_utf8(settings).ok()))
	}

	pub fn save_settings(&self, key: &Key, settings: &str) -> io::Result<()> {
		let sealed = seal(key, SETTINGS, settings.as_bytes())?;
		self.write("", SETTINGS, &sealed)
	}

	/// Brings records, and media if asked, to the same state on both sides.
	/// Answers whether this device has anything new.
	pub fn sync(
		&self,
		files: &Files,
		secret: &Secret,
		media: Media,
	) -> io::Result<bool> {
		let mut changed = self.sync_records(files, secret)?;
		match media {
			Media::Leave => {}
			Media::Copy => changed |= self.sync_media(files, secret)?,
			Media::Move => self.move_media(files, secret)?,
		}
		Ok(changed)
	}

	fn sync_records(&self, files: &Files, secret: &Secret) -> io::Result<bool> {
		let mut names = self.names(RECORDS_DIR)?;
		names.extend(files.sealed_names(RECORDS_DIR)?);
		let mut changed = false;
		for name in names.iter().filter(|name| is_ours(name)) {
			let here = files.sealed_path(RECORDS_DIR, name);
			let there = self.path(RECORDS_DIR, name);
			let stamps = || (stamp(&here), stamp(&there));
			if unchanged(&there, stamps()) {
				continue;
			}
			let ours = fs::read(&here).ok();
			let theirs = self.read(RECORDS_DIR, name)?;
			let newer =
				|a: &[u8], b: &[u8]| Files::sealed_is_newer(secret, name, a, b);
			match (&ours, &theirs) {
				(Some(ours), None) => self.write(RECORDS_DIR, name, ours)?,
				(Some(ours), Some(theirs)) if newer(ours, theirs) => {
					self.write(RECORDS_DIR, name, ours)?;
				}
				(ours, Some(theirs))
					if newer(theirs, ours.as_deref().unwrap_or_default()) =>
				{
					files.put_sealed(RECORDS_DIR, name, theirs)?;
					changed = true;
				}
				_ => {}
			}
			saw(there.clone(), stamps());
		}
		Ok(changed)
	}

	/// One photo or video, straight from the folder.
	pub fn media(&self, secret: &Secret, id: &str) -> Option<Vec<u8>> {
		let name = secret.name_of(id);
		let sealed = self.read(MEDIA_DIR, &name).ok()??;
		open(&secret.key(), &name, &sealed)
	}

	/// Tidying up is left to the app that has them all.
	/// Every photo that these files have no copy of, still sealed.
	pub fn media_not_in(
		&self,
		files: &Files,
		take: &mut dyn FnMut(&str, &[u8]) -> io::Result<()>,
	) -> io::Result<()> {
		let here = files.sealed_names(MEDIA_DIR)?;
		for name in self.names(MEDIA_DIR)? {
			if here.contains(&name) {
				continue;
			}
			if let Some(sealed) = self.read(MEDIA_DIR, &name)? {
				take(&name, &sealed)?;
			}
		}
		Ok(())
	}

	pub fn media_size(&self) -> u64 {
		self.names(MEDIA_DIR)
			.unwrap_or_default()
			.iter()
			.filter_map(|name| fs::metadata(self.path(MEDIA_DIR, name)).ok())
			.map(|file| file.len())
			.sum()
	}

	fn move_media(&self, files: &Files, secret: &Secret) -> io::Result<()> {
		let wanted: BTreeSet<String> = files
			.wanted_media(secret)?
			.iter()
			.map(|id| secret.name_of(id))
			.collect();
		let here = files.sealed_names(MEDIA_DIR)?;
		if here.is_empty() {
			return Ok(());
		}
		let there = self.names(MEDIA_DIR)?;
		for name in here.iter().filter(|name| wanted.contains(*name)) {
			let path = files.sealed_path(MEDIA_DIR, name);
			if !there.contains(name) {
				self.write(MEDIA_DIR, name, &fs::read(&path)?)?;
			}
			remove_any(&path)?;
		}
		Ok(())
	}

	/// Removes these once they lay there for a day without being wanted.
	pub(super) fn tidy<'a>(
		&self,
		dir: &str,
		unwanted: impl Iterator<Item = &'a String>,
	) -> io::Result<()> {
		for name in unwanted {
			if is_old(&self.path(dir, name)) {
				self.remove(dir, name)?;
			}
		}
		Ok(())
	}

	fn sync_media(&self, files: &Files, secret: &Secret) -> io::Result<bool> {
		let wanted: BTreeSet<String> = files
			.wanted_media(secret)?
			.iter()
			.map(|id| secret.name_of(id))
			.collect();
		let here: BTreeSet<String> =
			files.sealed_names(MEDIA_DIR)?.into_iter().collect();
		let there = self.names(MEDIA_DIR)?;
		let mut changed = false;
		for name in &wanted {
			match (here.contains(name), there.contains(name)) {
				(true, false) => {
					let sealed = fs::read(files.sealed_path(MEDIA_DIR, name))?;
					self.write(MEDIA_DIR, name, &sealed)?;
				}
				(false, true) => {
					let sealed = self.read(MEDIA_DIR, name)?;
					let key = secret.key();
					let whole = sealed
						.filter(|sealed| open(&key, name, sealed).is_some());
					if let Some(sealed) = whole {
						files.put_sealed(MEDIA_DIR, name, &sealed)?;
						changed = true;
					}
				}
				_ => {}
			}
		}
		self.tidy(MEDIA_DIR, there.difference(&wanted))?;
		for name in here.difference(&wanted) {
			let path = files.sealed_path(MEDIA_DIR, name);
			if is_old(&path) {
				remove_any(&path)?;
			}
		}
		Ok(changed)
	}
}

#[cfg(not(target_os = "ios"))]
pub struct Direct;

#[cfg(not(target_os = "ios"))]
impl Reach for Direct {
	fn reading<T>(
		&self,
		path: &Path,
		read: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T> {
		read(path)
	}

	fn writing<T>(
		&self,
		path: &Path,
		write: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T> {
		write(path)
	}
}

#[cfg(test)]
mod tests {
	use super::*;
	use crate::private_history::tests::{files, secret};
	use crate::scratch_dir::ScratchDir;

	fn folder(dir: &ScratchDir) -> Folder<Direct> {
		Folder {
			root: dir.to_path_buf(),
			reach: Direct,
		}
	}

	fn add(files: &Files, id: &str, at: u64, media: &str) {
		let record = format!(
			"{{\"kind\":\"person\",\"id\":\"{id}\",\"updatedAt\":{at},\"media\":[{media}]}}"
		);
		files
			.write(&secret(1), &format!("person:{id}"), record.as_bytes())
			.unwrap();
	}

	fn text(files: &Files) -> String {
		String::from_utf8(files.load(&secret(1)).unwrap()).unwrap()
	}

	#[test]
	fn two_devices_end_up_with_the_same() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let (_a, phone) = files();
		let (_b, tablet) = files();
		add(&phone, "x", 5, "{\"id\":\"p\"}");
		phone.write_media(&secret(1), "p", b"photo").unwrap();
		add(&tablet, "x", 3, "");
		add(&tablet, "y", 3, "");
		assert!(!folder.sync(&phone, &secret(1), Media::Copy).unwrap());
		assert!(folder.sync(&tablet, &secret(1), Media::Copy).unwrap());
		assert!(folder.sync(&phone, &secret(1), Media::Copy).unwrap());
		assert!(!folder.sync(&phone, &secret(1), Media::Copy).unwrap());
		for files in [&phone, &tablet] {
			let records = text(files);
			assert!(records.contains("\"x\",\"updatedAt\":5"), "{records}");
			assert!(records.contains("\"y\""));
			assert_eq!(files.read_media(&secret(1), "p").unwrap(), "photo");
		}
	}

	#[test]
	fn an_app_that_only_reads_from_the_folder_keeps_no_photo() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let (_a, phone) = files();
		let (_b, second) = files();
		add(&phone, "x", 5, "{\"id\":\"p\"}");
		phone.write_media(&secret(1), "p", b"photo").unwrap();
		folder.sync(&phone, &secret(1), Media::Copy).unwrap();
		assert!(folder.sync(&second, &secret(1), Media::Move).unwrap());
		assert!(second.sealed_names(MEDIA_DIR).unwrap().is_empty());
		assert_eq!(folder.media(&secret(1), "p").unwrap(), b"photo");
		assert!(folder.media(&secret(2), "p").is_none());

		add(&second, "y", 6, "{\"id\":\"q\"}");
		second.write_media(&secret(1), "q", b"new").unwrap();
		folder.sync(&second, &secret(1), Media::Move).unwrap();
		assert!(second.sealed_names(MEDIA_DIR).unwrap().is_empty());
		folder.sync(&phone, &secret(1), Media::Copy).unwrap();
		assert_eq!(phone.read_media(&secret(1), "q").unwrap(), "new");
	}

	#[test]
	fn a_deleted_record_goes_everywhere() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let (_a, phone) = files();
		let (_b, tablet) = files();
		add(&phone, "x", 5, "");
		folder.sync(&phone, &secret(1), Media::Copy).unwrap();
		folder.sync(&tablet, &secret(1), Media::Copy).unwrap();
		assert!(text(&tablet).contains("\"x\""));
		tablet.remove(&secret(1), "person:x").unwrap();
		folder.sync(&tablet, &secret(1), Media::Copy).unwrap();
		assert!(folder.sync(&phone, &secret(1), Media::Copy).unwrap());
		assert_eq!(text(&phone), "[]");
	}

	#[test]
	fn someone_elses_folder_stays_untouched() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let ours = secret(1).archive_key();
		let theirs = secret(2).archive_key();
		assert_eq!(folder.belongs_to(&ours).unwrap(), None);
		folder.claim(&theirs).unwrap();
		assert!(matches!(folder.claim(&ours), Err(Error::OtherKey)));
		folder.save_settings(&theirs, "{}").unwrap();
		assert_eq!(folder.settings(&ours).unwrap(), None);
		assert_eq!(folder.settings(&theirs).unwrap().unwrap(), "{}");
	}

	#[test]
	fn damaged_files_change_nothing_here() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let (_a, phone) = files();
		add(&phone, "x", 5, "");
		folder.sync(&phone, &secret(1), Media::Copy).unwrap();
		let [name] = &phone.sealed_names(RECORDS_DIR).unwrap()[..] else {
			panic!("one record");
		};
		fs::write(folder.path(RECORDS_DIR, name), b"half").unwrap();
		assert!(!folder.sync(&phone, &secret(1), Media::Copy).unwrap());
		assert!(text(&phone).contains("\"x\""));
		let healed = fs::read(folder.path(RECORDS_DIR, name)).unwrap();
		assert_ne!(healed, b"half");
	}

	#[test]
	fn a_file_that_is_not_downloaded_yet_is_known_by_its_name() {
		assert_eq!(real_name(".abc.icloud"), "abc");
		assert_eq!(real_name("abc"), "abc");
		assert!(!is_ours("abc 2"));
	}
}
