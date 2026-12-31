//! The photo vault: photos and videos the person saved from Grindr, sealed on
//! this device behind Face ID.
//!
//! It keeps its files the way the private history does, but apart from it and
//! with a secret of its own. It belongs to the device, not to an account.

#[cfg(target_os = "ios")]
mod ios;

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use grindr::{Bytes, MediaFetcher};
use serde::{Deserialize, Serialize};
use tauri::ipc::Response;
use tauri::{AppHandle, Runtime};

use crate::chat_cache::{entries, remove_any};
use crate::old_chats::StoredChats;
use crate::private_history::media::{ready, AddedMedia, LastVideo, MAX_BYTES};
use crate::private_history::merge::MEDIA_DIR;
use crate::private_history::secret::Secret;
use crate::private_history::{
	blocking, Files, Outcome, PrivateHistoryError as Error,
};
use crate::upload::picked::PickedFile;

const DIR: &str = "photo-vault";
/// Copies on their way out, unsealed for as long as the sheet is open.
const LEAVING: &str = "photo-vault-leaving";

static UNLOCKED: Mutex<Option<Secret>> = Mutex::new(None);
static COVERS: AtomicBool = AtomicBool::new(true);
static LAST_VIDEO: LastVideo = LastVideo::new();

fn unlocked() -> MutexGuard<'static, Option<Secret>> {
	UNLOCKED.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(crate) fn opened() -> Outcome<Secret> {
	unlocked().clone().ok_or(Error::Locked)
}

/// Whether the app switcher shows a black screen now.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub(crate) fn covers() -> bool {
	COVERS.load(Ordering::Relaxed) && unlocked().is_some()
}

pub(crate) fn files_of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Files> {
	Ok(Files::at(crate::app_data::data_dir(app)?.join(DIR)))
}

mod key {
	use super::{Error, Outcome, Secret};

	/// Shows Face ID.
	pub fn load() -> Outcome<Secret> {
		#[cfg(target_os = "ios")]
		let bytes = super::ios::load_key()?;
		#[cfg(not(target_os = "ios"))]
		let bytes = crate::storage::PhotoVaultKeyStorage::load()?
			.ok_or(Error::KeyLost)?;
		Secret::from_bytes(&bytes).ok_or(Error::KeyLost)
	}

	pub fn save(secret: &Secret) -> Outcome<()> {
		#[cfg(target_os = "ios")]
		return super::ios::save_key(secret.as_bytes());
		#[cfg(not(target_os = "ios"))]
		Ok(crate::storage::PhotoVaultKeyStorage::save(
			secret.as_bytes(),
		)?)
	}
}

/// The secret, with Face ID unless the vault is open already.
pub(crate) fn own_secret(files: &Files) -> Outcome<Secret> {
	if let Ok(secret) = opened() {
		return Ok(secret);
	}
	let secret = key::load()?;
	if files.opens_with(&secret)? {
		Ok(secret)
	} else {
		Err(Error::KeyLost)
	}
}

pub(crate) fn start(files: &Files, secret: &Secret) -> Outcome<()> {
	key::save(secret)?;
	Ok(files.start(secret)?)
}

/// Goes over to the secret of another device, with everything in it.
pub(crate) fn change_secret(
	files: &Files,
	from: &Secret,
	to: &Secret,
) -> Outcome<()> {
	files.rekey(from, to)?;
	key::save(to)?;
	let mut unlocked = unlocked();
	if unlocked.is_some() {
		*unlocked = Some(to.clone());
	}
	Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultState {
	available: bool,
	set_up: bool,
	unlocked: bool,
}

#[tauri::command]
pub fn photo_vault_state(app: AppHandle) -> Outcome<VaultState> {
	Ok(VaultState {
		available: cfg!(any(target_os = "ios", demo, debug_assertions)),
		set_up: files_of(&app)?.set_up(),
		unlocked: unlocked().is_some(),
	})
}

/// What an interrupted save left behind without a record.
fn sweep(files: &Files, secret: &Secret) -> std::io::Result<()> {
	let wanted: std::collections::BTreeSet<_> = files
		.wanted_media(secret)?
		.iter()
		.map(|id| secret.name_of(id))
		.collect();
	for name in files.sealed_names(MEDIA_DIR)? {
		if !wanted.contains(&name) {
			remove_any(&files.sealed_path(MEDIA_DIR, &name))?;
		}
	}
	Ok(())
}

/// Asks for Face ID and answers every record as one JSON array. The first
/// time it makes the vault.
#[tauri::command]
pub async fn photo_vault_open(app: AppHandle) -> Outcome<Response> {
	let files = files_of(&app)?;
	blocking(move || {
		if !files.set_up() {
			start(&files, &Secret::generate()?)?;
		}
		let was_open = opened().is_ok();
		let secret = own_secret(&files)?;
		if !was_open {
			sweep(&files, &secret)?;
		}
		let records = files.load(&secret)?;
		*unlocked() = Some(secret);
		Ok(Response::new(records))
	})
	.await
}

#[tauri::command]
pub fn photo_vault_lock() {
	*unlocked() = None;
	LAST_VIDEO.forget();
}

/// Biometrics or the passcode, every time, before the photos show without the
/// blur. Does not wait for a sync: someone is looking at the screen.
#[tauri::command]
pub async fn photo_vault_look() -> Outcome<()> {
	#[cfg(target_os = "ios")]
	{
		static LINE: Mutex<()> = Mutex::new(());
		crate::private_history::in_turn(
			&LINE,
			crate::private_history::ios::ask_who,
		)
		.await
	}
	#[cfg(not(target_os = "ios"))]
	Ok(())
}

#[tauri::command]
pub fn photo_vault_cover(enabled: bool) {
	COVERS.store(enabled, Ordering::Relaxed);
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Kept {
	#[serde(flatten)]
	media: AddedMedia,
	size: u64,
}

/// A picture on this device already, saved with the chats of one account.
#[derive(Debug, Deserialize)]
pub struct InChat {
	account: u64,
	message: String,
}

/// The chats brought from other accounts, and those of the chat cache.
fn chats_here(app: &AppHandle) -> Outcome<[StoredChats; 2]> {
	Ok([StoredChats::of(app, true)?, StoredChats::of(app, false)?])
}

#[derive(Debug, Serialize)]
pub struct Room {
	/// In the order asked for, 0 for one that is not here.
	sizes: Vec<u64>,
	/// Free on this device, when it says so.
	free: Option<u64>,
}

/// How much saving these takes, to tell before it is done.
#[tauri::command]
pub async fn photo_vault_room(
	app: AppHandle,
	items: Vec<InChat>,
) -> Outcome<Room> {
	blocking(move || {
		let chats = chats_here(&app)?;
		let sizes = items
			.iter()
			.map(|InChat { account, message }| {
				chats
					.iter()
					.map(|chats| chats.media_size(*account, message))
					.find(|size| *size > 0)
					.unwrap_or(0)
			})
			.collect();
		let free = free_space(&crate::app_data::data_dir(&app)?);
		Ok(Room { sizes, free })
	})
	.await
}

#[cfg(any(target_os = "ios", target_os = "linux"))]
#[allow(clippy::useless_conversion, clippy::unnecessary_cast)]
fn free_space(dir: &std::path::Path) -> Option<u64> {
	use std::os::unix::ffi::OsStrExt;

	let dir = std::ffi::CString::new(dir.as_os_str().as_bytes()).ok()?;
	let mut room = std::mem::MaybeUninit::<libc::statvfs>::uninit();
	// SAFETY: `dir` ends with a zero, and `room` is only read once filled.
	let room = unsafe {
		if libc::statvfs(dir.as_ptr(), room.as_mut_ptr()) != 0 {
			return None;
		}
		room.assume_init()
	};
	Some(room.f_bavail as u64 * room.f_frsize as u64)
}

#[cfg(not(any(target_os = "ios", target_os = "linux")))]
fn free_space(_dir: &std::path::Path) -> Option<u64> {
	None
}

/// Fetches one photo or video and seals it, from Grindr or, with `saved`, from
/// the chats on this device.
#[tauri::command]
pub async fn photo_vault_keep(
	app: AppHandle,
	id: String,
	url: String,
	video: bool,
	saved: Option<InChat>,
) -> Outcome<Kept> {
	opened()?;
	let files = files_of(&app)?;
	if let Some(InChat { account, message }) = saved {
		let from = app.clone();
		let bytes = blocking(move || {
			chats_here(&from)?
				.iter()
				.find_map(|chats| chats.media(account, &message))
				.ok_or(Error::Failed)
		})
		.await?;
		return seal(&app, files, id, bytes).await;
	}
	let fetcher = if video {
		MediaFetcher::MediaPlayer
	} else {
		MediaFetcher::ImageLoader
	};
	let bytes = crate::media::download(&app, &url, fetcher, MAX_BYTES as usize)
		.await
		.ok_or(Error::Failed)?;
	seal(&app, files, id, bytes.to_vec()).await
}

/// Seals a photo or video that the person picked.
#[tauri::command]
pub async fn photo_vault_keep_file(
	app: AppHandle,
	id: String,
	file: PickedFile,
) -> Outcome<Kept> {
	opened()?;
	let files = files_of(&app)?;
	let bytes = crate::private_history::media::read_picked(&app, file).await?;
	seal(&app, files, id, bytes).await
}

async fn seal(
	app: &AppHandle,
	files: Files,
	id: String,
	bytes: Vec<u8>,
) -> Outcome<Kept> {
	let size = bytes.len() as u64;
	let ready = ready(app, bytes).await?;
	// Locked in the meantime: then nothing of it may stay either.
	let media =
		blocking(move || Ok(files.keep(&opened()?, &id, &ready)?)).await?;
	Ok(Kept { media, size })
}

#[tauri::command]
pub async fn photo_vault_write(
	app: AppHandle,
	record: String,
	content: String,
) -> Outcome<()> {
	let files = files_of(&app)?;
	blocking(move || {
		Ok(files.write(&opened()?, &record, content.as_bytes())?)
	})
	.await
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Gone {
	record: String,
	media: String,
}

#[tauri::command]
pub async fn photo_vault_remove(
	app: AppHandle,
	items: Vec<Gone>,
) -> Outcome<()> {
	let files = files_of(&app)?;
	LAST_VIDEO.forget();
	blocking(move || {
		let secret = opened()?;
		for Gone { record, media } in items {
			files.remove(&secret, &record)?;
			files.remove_media(&secret, &media)?;
		}
		Ok(())
	})
	.await
}

/// For a vault whose key is gone. Nothing in it can be opened any more.
#[tauri::command]
pub async fn photo_vault_start_over(app: AppHandle) -> Outcome<()> {
	let files = files_of(&app)?;
	let root = crate::app_data::data_dir(&app)?.join(DIR);
	blocking(move || match own_secret(&files) {
		Err(Error::KeyLost) => Ok(remove_any(&root)?),
		Err(error) => Err(error),
		Ok(_) => Err(Error::AlreadySetUp),
	})
	.await
}

/// What the page asks for by its link, or nothing while it is locked.
pub(crate) async fn read<R: Runtime>(
	app: &AppHandle<R>,
	id: String,
) -> Option<(&'static str, Bytes)> {
	let files = files_of(app).ok()?;
	let app = app.clone();
	tauri::async_runtime::spawn_blocking(move || {
		LAST_VIDEO.read(&files, id, opened, |secret, id| {
			crate::archive::media_in_folder(&app, secret, id, true)
		})
	})
	.await
	.ok()?
}

/// One photo itself, for making a small copy of it that needs no Face ID.
#[tauri::command]
pub async fn photo_vault_photo(
	app: AppHandle,
	id: String,
) -> Outcome<tauri::ipc::Response> {
	opened()?;
	let (_, bytes) = read(&app, id).await.ok_or(Error::Failed)?;
	Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Way {
	/// Into the Photos app.
	Photos,
	/// The share sheet of the system.
	Share,
}

#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
struct Copy {
	path: PathBuf,
	video: bool,
}

fn extension(content_type: &str) -> &'static str {
	match content_type {
		"image/png" => "png",
		"image/gif" => "gif",
		"image/webp" => "webp",
		"image/heic" => "heic",
		"image/avif" => "avif",
		kind if kind.starts_with("video/") => "mp4",
		_ => "jpg",
	}
}

fn leaving<R: Runtime>(app: &AppHandle<R>) -> Outcome<PathBuf> {
	Ok(crate::app_data::data_dir(app)?.join(LEAVING))
}

/// Copies that were still there when the app ended.
pub(crate) fn drop_leaving<R: Runtime>(app: &AppHandle<R>) {
	if let Ok(dir) = leaving(app) {
		remove_any(&dir).ok();
	}
}

fn write_copy(
	dir: &std::path::Path,
	number: usize,
	bytes: &[u8],
) -> Outcome<Copy> {
	let kind = crate::private_history::media::content_type(bytes);
	let path = dir.join(format!("photo-{number}.{}", extension(kind)));
	fs::write(&path, bytes)?;
	Ok(Copy {
		path,
		video: kind.starts_with("video/"),
	})
}

fn unseal(files: &Files, dir: &PathBuf, ids: &[String]) -> Outcome<Vec<Copy>> {
	let secret = opened()?;
	remove_any(dir)?;
	fs::create_dir_all(dir)?;
	ids.iter()
		.enumerate()
		.map(|(index, id)| {
			let bytes = files.read_media(&secret, id).ok_or(Error::Failed)?;
			write_copy(dir, index + 1, &bytes)
		})
		.collect()
}

/// Lets copies out of the vault. False when the person closed the sheet.
#[tauri::command]
pub async fn photo_vault_let_out(
	app: AppHandle,
	ids: Vec<String>,
	way: Way,
) -> Outcome<bool> {
	let files = files_of(&app)?;
	let dir = leaving(&app)?;
	let copies = {
		let dir = dir.clone();
		blocking(move || unseal(&files, &dir, &ids)).await
	};
	let done = match copies {
		#[cfg(target_os = "ios")]
		Ok(copies) => match way {
			Way::Photos => ios::save_to_photos(copies).await.map(|()| true),
			Way::Share => ios::share(&app, copies).await,
		},
		#[cfg(not(target_os = "ios"))]
		Ok(copies) => {
			let _ = way;
			Ok(!copies.is_empty() && !entries(&dir)?.is_empty())
		}
		Err(error) => Err(error),
	};
	remove_any(&dir)?;
	done
}

/// One of the journal, for the Photos app.
#[tauri::command]
pub async fn photo_vault_save_private(
	app: AppHandle,
	id: String,
) -> Outcome<bool> {
	let bytes = crate::private_history::media::read(&app, id)
		.await
		.map(|(_, bytes)| bytes)
		.ok_or(Error::Failed)?;
	save_bytes(&app, bytes.to_vec()).await?;
	Ok(true)
}

/// Fetches one photo or video from Grindr and hands it to the Photos app. The
/// vault has no part in it, so it may stay locked.
#[tauri::command]
pub async fn photo_vault_save_photo(
	app: AppHandle,
	url: String,
	video: bool,
) -> Outcome<()> {
	let fetcher = if video {
		MediaFetcher::MediaPlayer
	} else {
		MediaFetcher::ImageLoader
	};
	let bytes = crate::media::download(&app, &url, fetcher, MAX_BYTES as usize)
		.await
		.ok_or(Error::Failed)?;
	save_bytes(&app, bytes.to_vec()).await
}

async fn save_bytes(app: &AppHandle, bytes: Vec<u8>) -> Outcome<()> {
	let dir = leaving(app)?.join(uuid::Uuid::new_v4().to_string());
	let written = {
		let dir = dir.clone();
		blocking(move || {
			fs::create_dir_all(&dir)?;
			write_copy(&dir, 1, &bytes)
		})
		.await
	};
	let done = match written {
		#[cfg(target_os = "ios")]
		Ok(copy) => ios::save_to_photos(vec![copy]).await,
		#[cfg(not(target_os = "ios"))]
		Ok(_) => Ok(()),
		Err(error) => Err(error),
	};
	fs::remove_dir_all(&dir).ok();
	done
}

#[cfg(test)]
mod tests {
	use super::*;
	use crate::private_history::tests::secret;
	use crate::scratch_dir::ScratchDir;

	fn record(id: &str) -> String {
		format!(
			"{{\"kind\":\"photo\",\"id\":\"{id}\",\"updatedAt\":5,\"media\":[{{\"id\":\"{id}\"}}]}}"
		)
	}

	#[test]
	fn a_save_that_was_interrupted_leaves_nothing_behind() {
		let dir = ScratchDir::new();
		let files = Files::at(dir.join(DIR));
		files.start(&secret(1)).unwrap();
		for id in ["a", "b"] {
			files.write_media(&secret(1), id, b"\xFF\xD8").unwrap();
		}
		files
			.write(&secret(1), "photo:a", record("a").as_bytes())
			.unwrap();
		sweep(&files, &secret(1)).unwrap();
		assert!(files.read_media(&secret(1), "a").is_some());
		assert!(!files.has_media(&secret(1), "b"));
	}

	#[test]
	fn copies_leave_with_a_name_that_fits_what_they_are() {
		for (kind, expected) in [
			("image/jpeg", "jpg"),
			("image/heic", "heic"),
			("video/mp4", "mp4"),
		] {
			assert_eq!(extension(kind), expected);
		}
	}

	#[test]
	fn nothing_is_unsealed_while_it_is_locked() {
		let dir = ScratchDir::new();
		let files = Files::at(dir.join(DIR));
		let out = dir.join(LEAVING);
		let copies = unseal(&files, &out, &["a".to_owned()]);
		assert!(matches!(copies, Err(Error::Locked)));
		assert!(!out.exists());
	}

	#[cfg(any(target_os = "ios", target_os = "linux"))]
	#[test]
	fn the_device_says_how_much_is_free() {
		assert!(super::free_space(&std::env::temp_dir()).is_some());
		assert!(super::free_space("/not/here".as_ref()).is_none());
	}
}
