//! Profiles seen in Browse, kept sealed on this device to show them at once,
//! and later when Grindr no longer does. They belong to the device and not to
//! an account.

use grindr::Bytes;
use tauri::ipc::Response;
use tauri::{AppHandle, Runtime};

use crate::chat_cache::{ChatCache, Key};
use crate::old_chats::device_key;
use crate::private_history::media::content_type;
use crate::private_history::{blocking, Outcome, PrivateHistoryError as Error};

const DIR: &str = "saved-profiles";
const PHOTO_DIR: &str = "saved-profile-photos";
/// One folder for all accounts.
const SHARED: u64 = 0;
const MAX_PHOTO_BYTES: usize = 10 * 1024 * 1024;

pub struct SavedProfiles {
	records: ChatCache,
	photos: ChatCache,
	key: Key,
}

impl SavedProfiles {
	pub fn of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Self> {
		Ok(Self {
			records: ChatCache::at(app, DIR)?,
			photos: ChatCache::at(app, PHOTO_DIR)?,
			key: device_key()?,
		})
	}

	pub fn records(&self) -> Outcome<Vec<Vec<u8>>> {
		Ok(self.records.records(SHARED, &self.key)?)
	}

	pub fn write(&self, id: &str, content: &[u8]) -> Outcome<()> {
		Ok(self.records.write(SHARED, &self.key, id, content)?)
	}

	pub fn record(&self, id: &str) -> Option<Vec<u8>> {
		self.records.read(SHARED, &self.key, id)
	}

	pub fn photo(&self, id: &str) -> Option<Vec<u8>> {
		self.photos.read(SHARED, &self.key, id)
	}

	pub fn has_photo(&self, id: &str) -> bool {
		self.photos.has(SHARED, &self.key, id)
	}

	pub fn keep_photo(&self, id: &str, content: &[u8]) -> Outcome<()> {
		Ok(self.photos.write(SHARED, &self.key, id, content)?)
	}

	#[cfg(test)]
	pub(crate) fn in_dir(dir: &std::path::Path, key: Key) -> Self {
		Self {
			records: ChatCache::in_dir(dir.join(DIR)),
			photos: ChatCache::in_dir(dir.join(PHOTO_DIR)),
			key,
		}
	}

	pub fn size(&self) -> Outcome<u64> {
		Ok(self.records.size(SHARED)? + self.photos.size(SHARED)?)
	}
}

#[tauri::command]
pub async fn saved_profiles_load(app: AppHandle) -> Outcome<Response> {
	blocking(move || {
		let records = SavedProfiles::of(&app)?.records()?;
		Ok(Response::new(
			[&b"["[..], &records.join(&b",\n"[..]), b"]"].concat(),
		))
	})
	.await
}

/// Each with its id. Several at once, because Browse brings many.
#[tauri::command]
pub async fn saved_profiles_write(
	app: AppHandle,
	records: Vec<(String, String)>,
) -> Outcome<()> {
	blocking(move || {
		let saved = SavedProfiles::of(&app)?;
		for (id, content) in records {
			saved.write(&id, content.as_bytes())?;
		}
		Ok(())
	})
	.await
}

#[tauri::command]
pub async fn saved_profiles_remove(
	app: AppHandle,
	records: Vec<String>,
	photos: Vec<String>,
) -> Outcome<()> {
	blocking(move || {
		let saved = SavedProfiles::of(&app)?;
		for id in records {
			saved.records.remove(SHARED, &saved.key, &id)?;
		}
		for id in photos {
			saved.photos.remove(SHARED, &saved.key, &id)?;
		}
		Ok(())
	})
	.await
}

/// Fetches a photo from Grindr's picture server, once.
#[tauri::command]
pub async fn saved_profiles_photo(
	app: AppHandle,
	id: String,
	url: String,
) -> Outcome<()> {
	if SavedProfiles::of(&app)?.has_photo(&id) {
		return Ok(());
	}
	let bytes = crate::media::download(
		&app,
		&url,
		grindr::MediaFetcher::ImageLoader,
		MAX_PHOTO_BYTES,
	)
	.await
	.ok_or(Error::Failed)?;
	blocking(move || SavedProfiles::of(&app)?.keep_photo(&id, &bytes)).await
}

#[tauri::command]
pub async fn saved_profiles_size(app: AppHandle) -> Outcome<u64> {
	blocking(move || SavedProfiles::of(&app)?.size()).await
}

#[tauri::command]
pub async fn saved_profiles_clear(app: AppHandle) -> Outcome<()> {
	blocking(move || {
		let saved = SavedProfiles::of(&app)?;
		saved.photos.clear(SHARED)?;
		Ok(saved.records.clear(SHARED)?)
	})
	.await
}

/// A photo the page asks for by its link.
pub(crate) async fn read<R: Runtime>(
	app: &AppHandle<R>,
	id: String,
) -> Option<(&'static str, Bytes)> {
	let app = app.clone();
	tauri::async_runtime::spawn_blocking(move || {
		let Some(bytes) = SavedProfiles::of(&app).ok()?.photo(&id) else {
			// MyMeets has them only there.
			return cfg!(feature = "mymeets")
				.then(|| crate::archive::people::photo(&app, &id))?;
		};
		Some((content_type(&bytes), Bytes::from(bytes)))
	})
	.await
	.ok()?
}
