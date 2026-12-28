//! Encrypted on-device copy of the chats, one file per chat.
//!
//! The key lives in the
//! platform's credential store, the files under the app's own data directory,
//! which iOS leaves out of backups.

use std::fs;
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use boring2::symm::{decrypt_aead, encrypt_aead, Cipher};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::ipc::Response;
use tauri::{AppHandle, Runtime};

use crate::api::auth::accounts::others;
use crate::hex::hex;
use crate::storage::ChatCacheKeyStorage;

const DIR: &str = "chat-cache";
/// Photos, videos and voice messages of the chats, beside the records.
const MEDIA_DIR: &str = "chat-media";
const EXTENSION: &str = "chat";
const FORMAT: u8 = 1;
const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;
const TAG_LEN: usize = 16;

pub(crate) type Key = [u8; KEY_LEN];

static LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Serialize)]
pub struct ChatCacheError(String);

impl From<io::Error> for ChatCacheError {
	fn from(error: io::Error) -> Self {
		Self(format!("io: {:?}", error.kind()))
	}
}

impl From<tauri::Error> for ChatCacheError {
	fn from(_: tauri::Error) -> Self {
		Self("tauri".to_owned())
	}
}

impl From<crate::error::AppError> for ChatCacheError {
	fn from(_: crate::error::AppError) -> Self {
		Self("key".to_owned())
	}
}

/// One folder of sealed files per account.
pub(crate) struct ChatCache {
	root: PathBuf,
}

impl ChatCache {
	fn of<R: Runtime>(app: &AppHandle<R>) -> Result<Self, ChatCacheError> {
		Ok(Self {
			root: crate::app_data::data_dir(app)?.join(DIR),
		})
	}

	pub(crate) fn at<R: Runtime>(
		app: &AppHandle<R>,
		dir: &str,
	) -> Result<Self, tauri::Error> {
		Ok(Self {
			root: crate::app_data::data_dir(app)?.join(dir),
		})
	}

	pub(crate) fn media<R: Runtime>(
		app: &AppHandle<R>,
	) -> Result<Self, tauri::Error> {
		Self::at(app, MEDIA_DIR)
	}

	#[cfg(test)]
	pub(crate) fn in_dir(root: PathBuf) -> Self {
		Self { root }
	}

	/// Every record that opens, one by one. Deletes nothing.
	pub(crate) fn records(
		&self,
		account: u64,
		key: &Key,
	) -> io::Result<Vec<Vec<u8>>> {
		Ok(entries(&self.account_dir(account))?
			.iter()
			.filter_map(|path| {
				open(key, &file_name(path), &fs::read(path).ok()?)
			})
			.collect())
	}

	pub(crate) fn read(
		&self,
		account: u64,
		key: &Key,
		record: &str,
	) -> Option<Vec<u8>> {
		let name = record_file(key, record);
		let sealed = fs::read(self.account_dir(account).join(&name)).ok()?;
		open(key, &name, &sealed)
	}

	pub(crate) fn has(&self, account: u64, key: &Key, record: &str) -> bool {
		self.account_dir(account)
			.join(record_file(key, record))
			.is_file()
	}

	pub(crate) fn accounts(&self) -> io::Result<Vec<u64>> {
		Ok(entries(&self.root)?
			.iter()
			.filter_map(|path| file_name(path).parse().ok())
			.collect())
	}

	fn account_dir(&self, account: u64) -> PathBuf {
		self.root.join(account.to_string())
	}

	/// Tidies up, unless it is unclear who else is on this device.
	fn keep_known(
		&self,
		account: u64,
		others: Option<Vec<u64>>,
	) -> io::Result<()> {
		let Some(mut kept) = others else {
			tracing::warn!("[chat-cache] the other accounts are not readable");
			return Ok(());
		};
		kept.push(account);
		self.keep_only(&kept)
	}

	/// Drops the chats of every account but these.
	fn keep_only(&self, accounts: &[u64]) -> io::Result<()> {
		let kept: Vec<_> = accounts
			.iter()
			.map(|account| self.account_dir(*account))
			.collect();
		for found in entries(&self.root)? {
			if !kept.contains(&found) {
				remove_any(&found)?;
			}
		}
		Ok(())
	}

	/// Drops what no longer opens.
	fn load(&self, account: u64, key: &Key) -> io::Result<Vec<u8>> {
		let mut json = vec![b'['];
		for path in entries(&self.account_dir(account))? {
			let record = fs::read(&path)
				.ok()
				.and_then(|sealed| open(key, &file_name(&path), &sealed));
			match record {
				Some(record) => {
					if json.len() > 1 {
						// A line for each, so that the page can read them one by one.
						json.extend_from_slice(b",\n");
					}
					json.extend_from_slice(&record);
				}
				None => remove_any(&path)?,
			}
		}
		json.push(b']');
		Ok(json)
	}

	pub(crate) fn write(
		&self,
		account: u64,
		key: &Key,
		record: &str,
		content: &[u8],
	) -> io::Result<()> {
		let dir = self.account_dir(account);
		fs::create_dir_all(&dir)?;
		let name = record_file(key, record);
		let sealed = seal(key, &name, content)?;
		let temp = dir.join(format!("{name}.tmp"));
		let written = fs::File::create(&temp)
			.and_then(|mut file| file.write_all(&sealed))
			.and_then(|()| fs::rename(&temp, dir.join(name)));
		if written.is_err() {
			fs::remove_file(&temp).ok();
		}
		written
	}

	pub(crate) fn remove(
		&self,
		account: u64,
		key: &Key,
		record: &str,
	) -> io::Result<()> {
		remove_any(&self.account_dir(account).join(record_file(key, record)))
	}

	pub(crate) fn size(&self, account: u64) -> io::Result<u64> {
		Ok(entries(&self.account_dir(account))?
			.iter()
			.filter_map(|path| fs::metadata(path).ok())
			.map(|file| file.len())
			.sum())
	}

	/// How large one of them is, 0 when it is not here.
	pub(crate) fn size_of(&self, account: u64, key: &Key, record: &str) -> u64 {
		let path = self.account_dir(account).join(record_file(key, record));
		fs::metadata(path).map_or(0, |file| file.len())
	}

	pub(crate) fn clear(&self, account: u64) -> io::Result<()> {
		remove_any(&self.account_dir(account))
	}

	fn is_empty(&self) -> io::Result<bool> {
		Ok(entries(&self.root)?.is_empty())
	}
}

pub(crate) fn entries(dir: &Path) -> io::Result<Vec<PathBuf>> {
	match fs::read_dir(dir) {
		Ok(found) => found.map(|entry| Ok(entry?.path())).collect(),
		Err(error)
			if matches!(
				error.kind(),
				ErrorKind::NotFound | ErrorKind::NotADirectory
			) =>
		{
			Ok(Vec::new())
		}
		Err(error) => Err(error),
	}
}

pub(crate) fn remove_any(path: &Path) -> io::Result<()> {
	let removed = if path.is_dir() {
		fs::remove_dir_all(path)
	} else {
		fs::remove_file(path)
	};
	match removed {
		Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
		removed => removed,
	}
}

pub(crate) fn file_name(path: &Path) -> String {
	path.file_name()
		.map(|name| name.to_string_lossy().into_owned())
		.unwrap_or_default()
}

/// A keyed name, so that the files do not tell who the chats are with.
pub(crate) fn record_file(key: &Key, record: &str) -> String {
	let mut digest = Sha256::new();
	digest.update(key);
	digest.update(record.as_bytes());
	format!("{}.{EXTENSION}", hex(&digest.finalize()))
}

pub(crate) fn seal(
	key: &Key,
	name: &str,
	content: &[u8],
) -> io::Result<Vec<u8>> {
	let mut nonce = [0u8; NONCE_LEN];
	getrandom::fill(&mut nonce).map_err(io::Error::other)?;
	let mut tag = [0u8; TAG_LEN];
	let ciphertext = encrypt_aead(
		Cipher::aes_256_gcm(),
		key,
		Some(&nonce),
		name.as_bytes(),
		content,
		&mut tag,
	)
	.map_err(io::Error::other)?;
	Ok([&[FORMAT][..], &nonce, &tag, &ciphertext].concat())
}

pub(crate) fn open(key: &Key, name: &str, sealed: &[u8]) -> Option<Vec<u8>> {
	let (&format, rest) = sealed.split_first()?;
	if format != FORMAT || rest.len() < NONCE_LEN + TAG_LEN {
		return None;
	}
	let (nonce, rest) = rest.split_at(NONCE_LEN);
	let (tag, ciphertext) = rest.split_at(TAG_LEN);
	decrypt_aead(
		Cipher::aes_256_gcm(),
		key,
		Some(nonce),
		name.as_bytes(),
		ciphertext,
		tag,
	)
	.ok()
}

fn exclusive() -> MutexGuard<'static, ()> {
	LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

async fn off_the_runtime<T: Send + 'static>(
	work: impl FnOnce() -> Result<T, ChatCacheError> + Send + 'static,
) -> Result<T, ChatCacheError> {
	tauri::async_runtime::spawn_blocking(move || {
		let _exclusive = exclusive();
		work()
	})
	.await?
}

#[tauri::command]
pub async fn chat_cache_load(
	app: AppHandle,
	account: u64,
) -> Result<Response, ChatCacheError> {
	let cache = ChatCache::of(&app)?;
	let media = ChatCache::media(&app)?;
	off_the_runtime(move || {
		let key = ChatCacheKeyStorage::load_or_create()?;
		cache.keep_known(account, others().ok())?;
		media.keep_known(account, others().ok())?;
		Ok(Response::new(cache.load(account, &key)?))
	})
	.await
}

#[tauri::command]
pub async fn chat_cache_write(
	app: AppHandle,
	account: u64,
	record: String,
	content: String,
) -> Result<(), ChatCacheError> {
	let cache = ChatCache::of(&app)?;
	off_the_runtime(move || {
		let key = ChatCacheKeyStorage::load_or_create()?;
		Ok(cache.write(account, &key, &record, content.as_bytes())?)
	})
	.await
}

#[tauri::command]
pub async fn chat_cache_remove(
	app: AppHandle,
	account: u64,
	record: String,
) -> Result<(), ChatCacheError> {
	let cache = ChatCache::of(&app)?;
	off_the_runtime(move || {
		let key = ChatCacheKeyStorage::load_or_create()?;
		Ok(cache.remove(account, &key, &record)?)
	})
	.await
}

#[tauri::command]
pub async fn chat_cache_size(
	app: AppHandle,
	account: u64,
) -> Result<u64, ChatCacheError> {
	let cache = ChatCache::of(&app)?;
	let media = ChatCache::media(&app)?;
	off_the_runtime(move || Ok(cache.size(account)? + media.size(account)?))
		.await
}

#[tauri::command]
pub async fn chat_cache_clear(
	app: AppHandle,
	account: u64,
) -> Result<(), ChatCacheError> {
	forget_chats_of(&app, account).await
}

pub(crate) async fn forget_chats_of<R: Runtime>(
	app: &AppHandle<R>,
	account: u64,
) -> Result<(), ChatCacheError> {
	let cache = ChatCache::of(app)?;
	let media = ChatCache::media(app)?;
	off_the_runtime(move || {
		media.clear(account)?;
		cache.clear(account)?;
		forget_key_of_nothing(&cache)
	})
	.await
}

/// Forgets the chats of everyone who is no longer on this device.
pub(crate) async fn keep_only<R: Runtime>(
	app: &AppHandle<R>,
	accounts: Vec<u64>,
) -> Result<(), ChatCacheError> {
	let cache = ChatCache::of(app)?;
	let media = ChatCache::media(app)?;
	off_the_runtime(move || {
		if accounts.is_empty() {
			ChatCacheKeyStorage::delete();
		}
		media.keep_only(&accounts)?;
		cache.keep_only(&accounts)?;
		forget_key_of_nothing(&cache)
	})
	.await
}

/// Fetches a photo, a video or a voice message of a chat while its link still
/// works, and seals it. Answers its size, 0 when it was there already.
#[tauri::command]
pub async fn chat_media_keep(
	app: AppHandle,
	account: u64,
	id: String,
	url: String,
	video: bool,
) -> Result<u64, ChatCacheError> {
	const MAX_BYTES: usize = 100 * 1024 * 1024;
	let media = ChatCache::media(&app)?;
	let key =
		off_the_runtime(|| Ok(ChatCacheKeyStorage::load_or_create()?)).await?;
	if media.has(account, &key, &id) {
		return Ok(0);
	}
	let fetcher = if video {
		grindr::MediaFetcher::MediaPlayer
	} else {
		grindr::MediaFetcher::ImageLoader
	};
	let bytes = crate::media::download(&app, &url, fetcher, MAX_BYTES)
		.await
		.ok_or_else(|| ChatCacheError("media".to_owned()))?;
	off_the_runtime(move || {
		media.write(account, &key, &id, &bytes)?;
		Ok(bytes.len() as u64)
	})
	.await
}

#[tauri::command]
pub async fn chat_media_remove(
	app: AppHandle,
	account: u64,
	ids: Vec<String>,
) -> Result<(), ChatCacheError> {
	let media = ChatCache::media(&app)?;
	off_the_runtime(move || {
		let key = ChatCacheKeyStorage::load_or_create()?;
		for id in ids {
			media.remove(account, &key, &id)?;
		}
		Ok(())
	})
	.await
}

fn forget_key_of_nothing(cache: &ChatCache) -> Result<(), ChatCacheError> {
	if cache.is_empty()? {
		ChatCacheKeyStorage::delete();
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;
	use crate::scratch_dir::ScratchDir;

	const KEY: Key = [7; KEY_LEN];
	const OTHER_KEY: Key = [8; KEY_LEN];

	fn cache(scratch: &Path) -> ChatCache {
		ChatCache {
			root: scratch.join(DIR),
		}
	}

	fn loaded(cache: &ChatCache, account: u64, key: &Key) -> Vec<String> {
		let json = cache.load(account, key).unwrap();
		let mut records: Vec<String> =
			serde_json::from_slice::<Vec<serde_json::Value>>(&json)
				.unwrap()
				.iter()
				.map(ToString::to_string)
				.collect();
		records.sort();
		records
	}

	#[test]
	fn written_chats_load_back_and_a_rewrite_replaces() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", br#"{"a":1}"#).unwrap();
		cache.write(1, &KEY, "1:3", br#"{"b":1}"#).unwrap();
		cache.write(1, &KEY, "1:2", br#"{"a":2}"#).unwrap();

		assert_eq!(loaded(&cache, 1, &KEY), [r#"{"a":2}"#, r#"{"b":1}"#]);
	}

	#[test]
	fn nothing_cached_loads_as_an_empty_list() {
		let scratch = ScratchDir::new();

		assert_eq!(cache(&scratch).load(1, &KEY).unwrap(), b"[]");
		assert_eq!(cache(&scratch).size(1).unwrap(), 0);
	}

	#[test]
	fn neither_the_files_nor_their_names_show_the_chat() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache
			.write(1, &KEY, "111:222", b"{\"text\":\"coffee\"}")
			.unwrap();

		let files = entries(&cache.account_dir(1)).unwrap();
		assert_eq!(files.len(), 1);
		let bytes = fs::read(&files[0]).unwrap();
		assert!(!bytes.windows(6).any(|window| window == b"coffee"));
		assert!(!file_name(&files[0]).contains("222"));
	}

	#[test]
	fn chats_sealed_with_a_lost_key_are_dropped() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", b"{}").unwrap();

		assert!(loaded(&cache, 1, &OTHER_KEY).is_empty());
		assert_eq!(cache.size(1).unwrap(), 0);
	}

	#[test]
	fn a_file_moved_onto_another_chat_does_not_open() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", b"{}").unwrap();
		let dir = cache.account_dir(1);
		fs::rename(
			dir.join(record_file(&KEY, "1:2")),
			dir.join(record_file(&KEY, "1:3")),
		)
		.unwrap();

		assert!(loaded(&cache, 1, &KEY).is_empty());
	}

	#[test]
	fn nothing_is_deleted_while_the_other_accounts_are_not_readable() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", b"{}").unwrap();
		cache.write(9, &KEY, "9:2", b"{}").unwrap();

		cache.keep_known(9, None).unwrap();
		assert_eq!(loaded(&cache, 1, &KEY), ["{}"]);
		cache.keep_known(9, Some(vec![1])).unwrap();
		assert_eq!(loaded(&cache, 1, &KEY), ["{}"]);
		cache.keep_known(9, Some(Vec::new())).unwrap();
		assert!(!cache.account_dir(1).exists());
		assert_eq!(loaded(&cache, 9, &KEY), ["{}"]);
	}

	#[test]
	fn only_the_chats_of_accounts_on_this_device_stay() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", b"{}").unwrap();
		cache.write(9, &KEY, "9:2", b"{}").unwrap();
		cache.write(5, &KEY, "5:2", b"{}").unwrap();

		cache.keep_only(&[9, 5]).unwrap();
		assert_eq!(loaded(&cache, 9, &KEY), ["{}"]);
		assert!(cache.account_dir(5).exists());
		assert!(!cache.account_dir(1).exists());

		cache.clear(9).unwrap();
		assert!(!cache.is_empty().unwrap());
		cache.keep_only(&[]).unwrap();
		assert!(cache.is_empty().unwrap());
	}

	#[test]
	fn the_size_counts_every_file_and_clearing_removes_them() {
		let scratch = ScratchDir::new();
		let cache = cache(&scratch);
		cache.write(1, &KEY, "1:2", &[b'x'; 100]).unwrap();
		let overhead = (1 + NONCE_LEN + TAG_LEN) as u64;
		assert_eq!(cache.size(1).unwrap(), 100 + overhead);

		cache.remove(1, &KEY, "1:2").unwrap();
		cache.remove(1, &KEY, "1:2").unwrap();
		assert_eq!(cache.size(1).unwrap(), 0);

		cache.write(1, &KEY, "1:2", b"{}").unwrap();
		cache.clear(1).unwrap();
		cache.clear(1).unwrap();
		assert_eq!(cache.size(1).unwrap(), 0);
	}
}
