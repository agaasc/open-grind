//! Who Open Grind knows, for the other app that shares the folder: profiles,
//! small photos, and when they last wrote. Only Open Grind writes it.

use std::collections::{BTreeSet, HashMap};
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use grindr::Bytes;
use serde::Deserialize;
use tauri::{AppHandle, Runtime};

use super::folder::{Folder, Reach, Stamp};
use super::{archive_key, open_shared, Key};
use crate::chat_cache::{open, record_file, seal};
use crate::old_chats::StoredChats;
use crate::private_history::media::content_type;
use crate::private_history::{in_turn, Outcome, PrivateHistoryError as Error};
use crate::saved_profiles::SavedProfiles;

const DIR: &str = "people";
const PHOTOS: &str = "people-photos";
/// So few that a sync looks at them quickly, and one change stays small.
const PARTS: u8 = 32;

static LINE: Mutex<()> = Mutex::new(());
static READ: Mutex<Option<HashMap<PathBuf, Stamp>>> = Mutex::new(None);

/// Names that tell nothing, as long as those of the records.
fn sealed_name(key: &Key, id: &str) -> String {
	let name = record_file(key, id);
	name.split('.').next().unwrap_or(&name).to_owned()
}

fn part_name(key: &Key, part: u8) -> String {
	sealed_name(key, &format!("people:{part}"))
}

/// What is in each part, or only in those that changed since the last look.
fn parts<R: Reach>(
	folder: &Folder<R>,
	key: &Key,
	only_new: bool,
) -> Outcome<Vec<(u8, String)>> {
	let mut seen = READ.lock().unwrap_or_else(PoisonError::into_inner);
	let seen = seen.get_or_insert_default();
	let mut found = Vec::new();
	for part in 0..PARTS {
		let name = part_name(key, part);
		let path = folder.path(DIR, &name);
		let stamp = super::folder::stamp(&path);
		if only_new && stamp.is_some() && seen.get(&path) == stamp.as_ref() {
			continue;
		}
		let text = folder
			.read(DIR, &name)?
			.and_then(|sealed| open(key, &name, &sealed))
			.and_then(|text| String::from_utf8(text).ok());
		if let Some(text) = text {
			found.push((part, text));
			if let Some(stamp) = super::folder::stamp(&path) {
				seen.insert(path, stamp);
			}
		}
	}
	Ok(found)
}

pub(super) fn forget_read() {
	*READ.lock().unwrap_or_else(PoisonError::into_inner) = None;
}

#[tauri::command]
pub async fn archive_people_read(
	app: AppHandle,
	only_new: bool,
) -> Outcome<Vec<(u8, String)>> {
	in_turn(&LINE, move || {
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		parts(&open_shared(&app)?, &key, only_new)
	})
	.await
}

#[tauri::command]
pub async fn archive_people_write(
	app: AppHandle,
	parts: Vec<(u8, String)>,
) -> Outcome<()> {
	in_turn(&LINE, move || {
		let shared = open_shared(&app)?;
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		shared.claim(&key)?;
		for (part, text) in parts {
			let name = part_name(&key, part % PARTS);
			shared.write(DIR, &name, &seal(&key, &name, text.as_bytes())?)?;
		}
		Ok(())
	})
	.await
}

#[derive(Debug, Deserialize)]
pub struct Photo {
	id: String,
	/// The same one, saved with the chats of this account.
	chat: Option<(u64, String)>,
}

/// Puts these photos there, and takes away what nobody wants any more.
/// Answers which are there.
#[tauri::command]
pub async fn archive_people_photos(
	app: AppHandle,
	photos: Vec<Photo>,
) -> Outcome<Vec<String>> {
	in_turn(&LINE, move || {
		let shared = open_shared(&app)?;
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		shared.claim(&key)?;
		let saved = SavedProfiles::of(&app)?;
		let chats = StoredChats::of(&app, false)?;
		share_photos(&shared, &key, &photos, |photo| {
			saved.photo(&photo.id).or_else(|| {
				let (account, message) = photo.chat.as_ref()?;
				chats.media(*account, message)
			})
		})
	})
	.await
}

fn share_photos<R: Reach>(
	folder: &Folder<R>,
	key: &Key,
	photos: &[Photo],
	content: impl Fn(&Photo) -> Option<Vec<u8>>,
) -> Outcome<Vec<String>> {
	let there = folder.names(PHOTOS)?;
	let mut wanted = BTreeSet::new();
	let mut shared = Vec::new();
	for photo in photos {
		let name = sealed_name(key, &photo.id);
		if !there.contains(&name) {
			let Some(content) = content(photo) else {
				continue;
			};
			folder.write(PHOTOS, &name, &seal(key, &name, &content)?)?;
		}
		wanted.insert(name);
		shared.push(photo.id.clone());
	}
	folder.tidy(PHOTOS, there.difference(&wanted))?;
	Ok(shared)
}

/// One of them, for the app that has no copy.
pub(crate) fn photo<R: Runtime>(
	app: &AppHandle<R>,
	id: &str,
) -> Option<(&'static str, Bytes)> {
	let key = archive_key().ok()??;
	let bytes = photo_in(&open_shared(app).ok()?, &key, id)?;
	Some((content_type(&bytes), Bytes::from(bytes)))
}

fn photo_in<R: Reach>(
	folder: &Folder<R>,
	key: &Key,
	id: &str,
) -> Option<Vec<u8>> {
	let name = sealed_name(key, id);
	open(key, &name, &folder.read(PHOTOS, &name).ok()??)
}

#[cfg(test)]
mod tests {
	use super::super::folder::Direct;
	use super::*;
	use crate::scratch_dir::ScratchDir;

	const KEY: Key = [7; 32];

	fn folder(dir: &ScratchDir) -> Folder<Direct> {
		Folder {
			root: dir.to_path_buf(),
			reach: Direct,
		}
	}

	#[test]
	fn a_part_is_read_again_only_once_it_changed() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let write = |text: &str| {
			let name = part_name(&KEY, 3);
			let sealed = seal(&KEY, &name, text.as_bytes()).unwrap();
			folder.write(DIR, &name, &sealed).unwrap();
		};
		write("[1]");
		let read = |only_new| parts(&folder, &KEY, only_new).unwrap();
		assert_eq!(read(true), [(3, "[1]".to_owned())]);
		assert!(read(true).is_empty());
		assert_eq!(read(false).len(), 1);
		write("[1,2]");
		assert_eq!(read(true), [(3, "[1,2]".to_owned())]);
		assert!(parts(&folder, &[8; 32], false).unwrap().is_empty());
	}

	#[test]
	fn photos_go_there_once_and_tell_nothing_by_their_name() {
		let dir = ScratchDir::new();
		let folder = folder(&dir);
		let photos = ["a", "missing"].map(|id| Photo {
			id: id.to_owned(),
			chat: None,
		});
		let share = || {
			share_photos(&folder, &KEY, &photos, |photo| {
				(photo.id == "a").then(|| b"\xFF\xD8photo".to_vec())
			})
			.unwrap()
		};
		assert_eq!(share(), ["a"]);
		assert_eq!(share(), ["a"]);
		assert_eq!(photo_in(&folder, &KEY, "a").unwrap(), b"\xFF\xD8photo");
		assert!(photo_in(&folder, &KEY, "missing").is_none());
		assert!(!folder.names(PHOTOS).unwrap().contains("a"));
	}
}
