//! The private history: encrypted records that only open with the key behind
//! Face ID, and that belong to the device, not to the signed-in account.
//!
//! The recovery code is the secret itself. Without the code and without this
//! device's keychain nothing in here can be read again.

#[cfg(target_os = "ios")]
pub mod ios;
pub(crate) mod media;
pub(crate) mod merge;
pub(crate) mod secret;

#[cfg(target_os = "ios")]
use ios as vault;
#[cfg(not(target_os = "ios"))]
mod plain_vault;
#[cfg(not(target_os = "ios"))]
use plain_vault as vault;

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::ipc::Response;
use tauri::{AppHandle, Runtime};

use crate::chat_cache::{entries, file_name, open, remove_any, seal};
use crate::error::AppError;
use crate::storage::StayingKeyStorage;
use secret::Secret;

const DIR: &str = "private-history";
const RECORDS: &str = "records";
/// Opens with the right secret only, which is how a typed code is checked.
const PROOF: &str = "proof";

static UNLOCKED: Mutex<Option<Secret>> = Mutex::new(None);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub enum PrivateHistoryError {
	/// The person closed Face ID or it did not recognise them.
	Cancelled,
	/// This device has no passcode or no Face ID that could guard the key.
	NoDeviceLock,
	/// This is no backup, or it is damaged.
	NotArchive,
	/// The backup or the folder belongs to another recovery code.
	OtherKey,
	/// The camera is missing or not allowed.
	NoCamera,
	/// The shared folder is gone or this device may no longer open it.
	NoFolder,
	/// The key is gone, only the recovery code helps.
	KeyLost,
	WrongCode,
	AlreadySetUp,
	NotSetUp,
	Locked,
	NotMedia,
	TooLarge,
	/// The Photos app may not be written to.
	NoPhotos,
	Failed,
}

pub(crate) type Outcome<T> = Result<T, PrivateHistoryError>;

impl From<io::Error> for PrivateHistoryError {
	fn from(error: io::Error) -> Self {
		tracing::warn!("[private-history] files: {:?}", error.kind());
		Self::Failed
	}
}

impl From<AppError> for PrivateHistoryError {
	fn from(_: AppError) -> Self {
		Self::Failed
	}
}

impl From<tauri::Error> for PrivateHistoryError {
	fn from(_: tauri::Error) -> Self {
		Self::Failed
	}
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Protection {
	/// Falls back to the device passcode when Face ID does not work.
	pub passcode: bool,
	/// Drops the key when a face or finger is added to the device.
	pub current_biometrics_only: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrivateHistoryState {
	available: bool,
	set_up: bool,
	unlocked: bool,
}

pub(crate) struct Files {
	root: PathBuf,
}

impl Files {
	pub(crate) fn of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Self> {
		Ok(Self {
			root: crate::app_data::data_dir(app)?.join(DIR),
		})
	}

	/// Another set of sealed files, with a secret of its own.
	pub(crate) fn at(root: PathBuf) -> Self {
		Self { root }
	}

	fn proof(&self) -> PathBuf {
		self.root.join(PROOF)
	}

	pub(crate) fn set_up(&self) -> bool {
		self.proof().is_file()
	}

	pub(crate) fn start(&self, secret: &Secret) -> io::Result<()> {
		fs::create_dir_all(&self.root)?;
		let sealed = seal(&secret.key(), PROOF, PROOF.as_bytes())?;
		replace(&self.proof(), &sealed)
	}

	pub(crate) fn opens_with(&self, secret: &Secret) -> io::Result<bool> {
		let sealed = fs::read(self.proof())?;
		Ok(open(&secret.key(), PROOF, &sealed).is_some())
	}

	/// Leaves a file that does not open where it is: it may be the only copy.
	pub(crate) fn load(&self, secret: &Secret) -> io::Result<Vec<u8>> {
		let key = secret.key();
		let mut json = vec![b'['];
		for path in entries(&self.root.join(RECORDS))? {
			let opened = fs::read(&path)
				.ok()
				.and_then(|sealed| open(&key, &file_name(&path), &sealed));
			let Some(record) = opened else {
				tracing::warn!("[private-history] a record does not open");
				continue;
			};
			if merge::is_deleted(&record) {
				continue;
			}
			if json.len() > 1 {
				json.extend_from_slice(b",\n");
			}
			json.extend_from_slice(&record);
		}
		json.push(b']');
		Ok(json)
	}

	fn record(&self, secret: &Secret, id: &str) -> (PathBuf, String) {
		let name = secret.name_of(id);
		(self.root.join(RECORDS).join(&name), name)
	}

	pub(crate) fn write(
		&self,
		secret: &Secret,
		id: &str,
		content: &[u8],
	) -> io::Result<()> {
		let (path, name) = self.record(secret, id);
		fs::create_dir_all(self.root.join(RECORDS))?;
		replace(&path, &seal(&secret.key(), &name, content)?)
	}

	pub(crate) fn remove(&self, secret: &Secret, id: &str) -> io::Result<()> {
		self.write(secret, id, &merge::deleted(id))
	}

	fn erase(&self) -> io::Result<()> {
		remove_any(&self.root)
	}
}

/// Never leaves half a file behind under the real name.
fn replace(path: &Path, content: &[u8]) -> io::Result<()> {
	let temp = path.with_file_name(".writing");
	let written = fs::File::create(&temp)
		.and_then(|mut file| {
			file.write_all(content)?;
			file.sync_all()
		})
		.and_then(|()| fs::rename(&temp, path));
	if written.is_err() {
		fs::remove_file(&temp).ok();
	}
	written
}

fn unlocked() -> MutexGuard<'static, Option<Secret>> {
	UNLOCKED.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(crate) fn is_unlocked() -> bool {
	unlocked().is_some()
}

pub(crate) fn opened() -> Outcome<Secret> {
	unlocked().clone().ok_or(PrivateHistoryError::Locked)
}

fn available() -> bool {
	cfg!(any(target_os = "ios", demo, debug_assertions))
}

pub(crate) fn stored_secret() -> Outcome<Secret> {
	Secret::from_bytes(&vault::load()?).ok_or(PrivateHistoryError::KeyLost)
}

/// Face ID and the file system both block, so neither runs on the runtime.
pub(crate) async fn blocking<T: Send + 'static>(
	work: impl FnOnce() -> Outcome<T> + Send + 'static,
) -> Outcome<T> {
	static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
	in_turn(&ONE_AT_A_TIME, work).await
}

/// The same for work that has its own line to stand in.
pub(crate) async fn in_turn<T: Send + 'static>(
	line: &'static Mutex<()>,
	work: impl FnOnce() -> Outcome<T> + Send + 'static,
) -> Outcome<T> {
	tauri::async_runtime::spawn_blocking(move || {
		let _turn = line.lock().unwrap_or_else(PoisonError::into_inner);
		work()
	})
	.await?
}

#[tauri::command]
pub fn private_history_state(app: AppHandle) -> Outcome<PrivateHistoryState> {
	Ok(PrivateHistoryState {
		available: available(),
		set_up: Files::of(&app)?.set_up(),
		unlocked: is_unlocked(),
	})
}

/// Answers the recovery code, which is shown once and saved by the person.
#[tauri::command]
pub async fn private_history_set_up(
	app: AppHandle,
	protection: Protection,
) -> Outcome<String> {
	let files = Files::of(&app)?;
	blocking(move || {
		if files.set_up() {
			return Err(PrivateHistoryError::AlreadySetUp);
		}
		let secret = crate::archive::secret_for_private_history()?;
		vault::save(secret.as_bytes(), protection)?;
		// Proves right away that this person can open it again.
		stored_secret()?;
		files.start(&secret)?;
		crate::archive::private_history_has(&secret)?;
		let code = secret.code();
		*unlocked() = Some(secret);
		Ok(code)
	})
	.await
}

/// Asks for Face ID and answers every record as one JSON array.
#[tauri::command]
pub async fn private_history_unlock(app: AppHandle) -> Outcome<Response> {
	let files = Files::of(&app)?;
	blocking(move || {
		if !files.set_up() {
			return Err(PrivateHistoryError::NotSetUp);
		}
		let secret = stored_secret()?;
		if !files.opens_with(&secret)? {
			return Err(PrivateHistoryError::KeyLost);
		}
		let records = files.load(&secret)?;
		*unlocked() = Some(secret);
		Ok(Response::new(records))
	})
	.await
}

/// Whether it opens at the next start without Face ID.
#[tauri::command]
pub async fn private_history_stay(on: bool) -> Outcome<()> {
	static LINE: Mutex<()> = Mutex::new(());
	in_turn(&LINE, move || {
		if on {
			Ok(StayingKeyStorage::save(opened()?.as_bytes())?)
		} else {
			Ok(StayingKeyStorage::delete()?)
		}
	})
	.await
}

/// Every record without asking, or nothing when it may not stay on.
#[tauri::command]
pub async fn private_history_reopen(app: AppHandle) -> Outcome<Response> {
	let files = Files::of(&app)?;
	blocking(move || {
		let staying = StayingKeyStorage::load()?
			.and_then(|secret| Secret::from_bytes(&secret));
		let Some(secret) = staying else {
			return Err(PrivateHistoryError::Locked);
		};
		if !files.set_up() || !files.opens_with(&secret)? {
			StayingKeyStorage::delete()?;
			return Err(PrivateHistoryError::Locked);
		}
		let records = files.load(&secret)?;
		*unlocked() = Some(secret);
		Ok(Response::new(records))
	})
	.await
}

/// Stores the key again from the recovery code.
#[tauri::command]
pub async fn private_history_recover(
	app: AppHandle,
	code: String,
	protection: Protection,
) -> Outcome<Response> {
	let files = Files::of(&app)?;
	blocking(move || {
		if !files.set_up() {
			return Err(PrivateHistoryError::NotSetUp);
		}
		let secret =
			Secret::from_code(&code).ok_or(PrivateHistoryError::WrongCode)?;
		if !files.opens_with(&secret)? {
			return Err(PrivateHistoryError::WrongCode);
		}
		vault::save(secret.as_bytes(), protection)?;
		let records = files.load(&secret)?;
		*unlocked() = Some(secret);
		Ok(Response::new(records))
	})
	.await
}

/// Sets the history up with a secret that came from another device.
pub(crate) fn take_over(files: &Files, secret: &Secret) -> Outcome<()> {
	vault::save(
		secret.as_bytes(),
		Protection {
			passcode: true,
			current_biometrics_only: true,
		},
	)?;
	files.start(secret)?;
	crate::archive::private_history_has(secret)
}

/// Goes over to the secret of another device, with all records.
pub(crate) fn change_secret(
	files: &Files,
	from: &Secret,
	to: &Secret,
) -> Outcome<()> {
	files.rekey(from, to)?;
	vault::save(
		to.as_bytes(),
		Protection {
			passcode: true,
			current_biometrics_only: true,
		},
	)?;
	if StayingKeyStorage::load()?.is_some() {
		StayingKeyStorage::save(to.as_bytes())?;
	}
	let mut unlocked = unlocked();
	if unlocked.is_some() {
		*unlocked = Some(to.clone());
	}
	Ok(())
}

/// Every record again, after a restore or a sync added some.
#[tauri::command]
pub async fn private_history_reload(app: AppHandle) -> Outcome<Response> {
	let files = Files::of(&app)?;
	blocking(move || Ok(Response::new(files.load(&opened()?)?))).await
}

#[tauri::command]
pub fn private_history_lock() {
	*unlocked() = None;
	media::forget();
}

/// Whether Face ID is asked before switching to another account.
#[tauri::command]
pub async fn account_switch_guard(enabled: bool) -> Outcome<()> {
	#[cfg(target_os = "ios")]
	return blocking(move || ios::guard_switching(enabled)).await;
	#[cfg(not(target_os = "ios"))]
	if enabled {
		Err(PrivateHistoryError::NoDeviceLock)
	} else {
		Ok(())
	}
}

#[tauri::command]
pub async fn account_switch_confirm() -> Outcome<()> {
	#[cfg(target_os = "ios")]
	return blocking(ios::confirm_switching).await;
	#[cfg(not(target_os = "ios"))]
	Ok(())
}

/// Biometrics or the passcode, before the health data show. Does not wait for
/// a sync: someone is looking at the screen.
#[tauri::command]
pub async fn health_confirm() -> Outcome<()> {
	#[cfg(target_os = "ios")]
	{
		static LINE: Mutex<()> = Mutex::new(());
		in_turn(&LINE, ios::confirm_health).await
	}
	#[cfg(not(target_os = "ios"))]
	Ok(())
}

/// MyMeets was left: the next key asks again.
#[tauri::command]
pub fn app_gate_close() {
	#[cfg(target_os = "ios")]
	ios::gate::close();
}

/// Face ID again, for coming back to the app. Only reads the key, so it does
/// not wait for a sync: someone is looking at the screen.
#[tauri::command]
pub async fn private_history_confirm() -> Outcome<()> {
	static LINE: Mutex<()> = Mutex::new(());
	in_turn(&LINE, || {
		opened()?;
		stored_secret().map(drop)
	})
	.await
}

#[tauri::command]
pub async fn private_history_code() -> Outcome<String> {
	blocking(|| {
		opened()?;
		Ok(stored_secret()?.code())
	})
	.await
}

#[tauri::command]
pub async fn private_history_protect(protection: Protection) -> Outcome<()> {
	blocking(move || vault::save(opened()?.as_bytes(), protection)).await
}

#[tauri::command]
pub async fn private_history_write(
	app: AppHandle,
	record: String,
	content: String,
) -> Outcome<()> {
	let files = Files::of(&app)?;
	blocking(move || {
		Ok(files.write(&opened()?, &record, content.as_bytes())?)
	})
	.await
}

#[tauri::command]
pub async fn private_history_remove(
	app: AppHandle,
	record: String,
) -> Outcome<()> {
	let files = Files::of(&app)?;
	blocking(move || Ok(files.remove(&opened()?, &record)?)).await
}

/// Deletes every record and the key. Only while it is open.
#[tauri::command]
pub async fn private_history_erase(app: AppHandle) -> Outcome<()> {
	let files = Files::of(&app)?;
	blocking(move || {
		opened()?;
		files.erase()?;
		*unlocked() = None;
		media::forget();
		vault::delete()?;
		StayingKeyStorage::delete()?;
		crate::archive::forget()
	})
	.await
}

/// Whether the app switcher shows a black screen while the history is open.
#[tauri::command]
pub fn private_history_cover(enabled: bool) {
	#[cfg(target_os = "ios")]
	ios::set_cover(enabled);
	#[cfg(not(target_os = "ios"))]
	let _ = enabled;
}

#[cfg(test)]
pub(crate) mod tests;
