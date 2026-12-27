pub(super) const DEVICE_INFO: &str = "device-info";
pub(super) const SESSION: &str = "session";
pub(super) const SIGNING_KEY: &str = "device-signing-key";
pub(super) const CHAT_CACHE_KEY: &str = "chat-cache-key";
pub(super) const PRIVATE_HISTORY_KEY: &str = "private-history-key";
pub(super) const ARCHIVE_KEY: &str = "archive-key";
pub(super) const ARCHIVE_SEED: &str = "archive-seed";
pub(super) const STAYING_KEY: &str = "staying-key";
pub(super) const OTHER_ACCOUNTS: &str = "other-accounts";
#[cfg(not(target_os = "ios"))]
pub(super) const PHOTO_VAULT_KEY: &str = "photo-vault-key";
pub(super) const OLD_CHATS_KEY: &str = "old-chats-key";
pub(super) const LOCAL_LIST_KEY: &str = "local-list-key";

use crate::api::auth::accounts::OtherAccount;
use crate::error::AppError;

pub struct DeviceStorage;

impl DeviceStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(DEVICE_INFO)
	}

	pub fn load() -> Result<Option<grindr::DeviceInfo>, AppError> {
		let entry = Self::entry()?;
		let bytes = match entry.get_secret() {
			Ok(b) => b,
			Err(keyring_core::Error::NoEntry) => return Ok(None),
			Err(e) => return Err(AppError::Auth(e.to_string())),
		};
		rmp_serde::from_slice::<grindr::DeviceInfo>(&bytes)
			.map(Some)
			.map_err(|e| AppError::Auth(format!("device decode failed: {e}")))
	}

	pub fn save(device: &grindr::DeviceInfo) -> Result<(), AppError> {
		let bytes = rmp_serde::encode::to_vec_named(device).map_err(|e| {
			AppError::Auth(format!("device encode failed: {e}"))
		})?;
		Self::entry()?
			.set_secret(&bytes)
			.map_err(|e| AppError::Auth(e.to_string()))
	}

	pub fn load_or_create() -> grindr::DeviceInfo {
		match Self::load() {
			Ok(Some(device)) => return device,
			Ok(None) => {}
			Err(e) => tracing::warn!(
				"[setup] could not load device info, replacing it: {e}"
			),
		}
		let device = grindr::DeviceInfo::generate();
		if let Err(e) = Self::save(&device) {
			tracing::error!("[setup] could not persist device info: {e}");
		}
		device
	}

	pub fn delete() {
		match Self::entry() {
			Ok(entry) => match entry.delete_credential() {
				Ok(()) | Err(keyring_core::Error::NoEntry) => {}
				Err(e) => tracing::warn!(
					"[auth] failed to delete keyring device info: {e}"
				),
			},
			Err(e) => tracing::warn!(
				"[auth] failed to open keyring entry for device deletion: {e}"
			),
		}
	}
}

pub struct AuthStorage;

impl AuthStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(SESSION)
	}

	pub fn get_credentials() -> Result<Option<grindr::Credentials>, AppError> {
		let entry = Self::entry()?;
		let bytes = match entry.get_secret() {
			Ok(b) => b,
			Err(keyring_core::Error::NoEntry) => return Ok(None),
			Err(e) => return Err(AppError::Auth(e.to_string())),
		};
		match rmp_serde::from_slice::<grindr::Credentials>(&bytes) {
			Ok(c) => Ok(Some(c)),
			Err(_) => {
				Self::delete_credentials();
				Ok(None)
			}
		}
	}

	pub fn set_credentials(
		credentials: &grindr::Credentials,
	) -> Result<(), AppError> {
		let bytes =
			rmp_serde::encode::to_vec_named(credentials).map_err(|e| {
				AppError::Auth(format!("credentials encode failed: {e}"))
			})?;
		Self::entry()?
			.set_secret(&bytes)
			.map_err(|e| AppError::Auth(e.to_string()))
	}

	pub fn delete_credentials() {
		match Self::entry() {
			Ok(entry) => match entry.delete_credential() {
				Ok(()) | Err(keyring_core::Error::NoEntry) => {}
				Err(e) => tracing::warn!(
					"[auth] failed to delete keyring session: {e}"
				),
			},
			Err(e) => tracing::warn!(
				"[auth] failed to open keyring entry for deletion: {e}"
			),
		}
	}
}

pub struct SigningKeyStorage;

impl SigningKeyStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(SIGNING_KEY)
	}

	pub fn load() -> Result<Option<grindr::DeviceSigningKey>, AppError> {
		let bytes = match Self::entry()?.get_secret() {
			Ok(b) => b,
			Err(keyring_core::Error::NoEntry) => return Ok(None),
			Err(e) => return Err(AppError::Auth(e.to_string())),
		};
		Ok(rmp_serde::from_slice::<grindr::DeviceSigningKey>(&bytes).ok())
	}

	pub fn save(key: &grindr::DeviceSigningKey) -> Result<(), AppError> {
		let bytes = rmp_serde::encode::to_vec_named(key).map_err(|e| {
			AppError::Auth(format!("signing key encode failed: {e}"))
		})?;
		Self::entry()?
			.set_secret(&bytes)
			.map_err(|e| AppError::Auth(e.to_string()))
	}

	pub fn delete() {
		if let Ok(entry) = Self::entry() {
			match entry.delete_credential() {
				Ok(()) | Err(keyring_core::Error::NoEntry) => {}
				Err(e) => tracing::warn!(
					"[signing] failed to delete keyring key: {e}"
				),
			}
		}
	}

	pub async fn restore(client: &grindr::GrindrClient) {
		let Some(key) = Self::load().unwrap_or(None) else {
			return;
		};
		if client.restore_signing_key(key).await {
			return;
		}
		tracing::warn!("[signing] stored key was refused, deleting it");
		Self::delete();
	}
}

/// The accounts on this device that are not in use.
pub struct OtherAccountsStorage;

impl OtherAccountsStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(OTHER_ACCOUNTS)
	}

	pub fn load() -> Result<Vec<OtherAccount>, AppError> {
		let bytes = match Self::entry()?.get_secret() {
			Ok(bytes) => bytes,
			Err(keyring_core::Error::NoEntry) => return Ok(Vec::new()),
			Err(e) => return Err(AppError::Auth(e.to_string())),
		};
		rmp_serde::from_slice(&bytes).map_err(|e| {
			AppError::Auth(format!("other accounts decode failed: {e}"))
		})
	}

	pub fn save(accounts: &[OtherAccount]) -> Result<(), AppError> {
		let entry = Self::entry()?;
		if accounts.is_empty() {
			return match entry.delete_credential() {
				Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
				Err(e) => Err(AppError::Auth(e.to_string())),
			};
		}
		let bytes = rmp_serde::encode::to_vec_named(accounts).map_err(|e| {
			AppError::Auth(format!("other accounts encode failed: {e}"))
		})?;
		entry
			.set_secret(&bytes)
			.map_err(|e| AppError::Auth(e.to_string()))
	}
}

/// The key of the encrypted chat cache. Losing it only means caching again.
pub struct ChatCacheKeyStorage;

impl ChatCacheKeyStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(CHAT_CACHE_KEY)
	}

	pub fn load_or_create() -> Result<[u8; 32], AppError> {
		let entry = Self::entry()?;
		match entry.get_secret() {
			Ok(bytes) => {
				if let Ok(key) = bytes.try_into() {
					return Ok(key);
				}
			}
			Err(keyring_core::Error::NoEntry) => {}
			Err(e) => return Err(AppError::Auth(e.to_string())),
		}
		let mut key = [0u8; 32];
		getrandom::fill(&mut key).map_err(|e| AppError::Auth(e.to_string()))?;
		entry
			.set_secret(&key)
			.map_err(|e| AppError::Auth(e.to_string()))?;
		Ok(key)
	}

	pub fn delete() {
		match Self::entry().map(|entry| entry.delete_credential()) {
			Ok(Ok(()) | Err(keyring_core::Error::NoEntry)) => {}
			Ok(Err(e)) => tracing::warn!(
				"[chat-cache] failed to delete the cache key: {e}"
			),
			Err(e) => {
				tracing::warn!("[chat-cache] failed to open the cache key: {e}")
			}
		}
	}
}

/// The secret of the private history where the platform has no biometric lock.
/// On iOS it sits in a keychain item of its own, behind Face ID.
#[cfg(not(target_os = "ios"))]
pub struct PrivateHistoryKeyStorage;

#[cfg(not(target_os = "ios"))]
impl PrivateHistoryKeyStorage {
	fn entry() -> Result<super::Entry, AppError> {
		super::entry(PRIVATE_HISTORY_KEY)
	}

	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		match Self::entry()?.get_secret() {
			Ok(secret) => Ok(Some(secret)),
			Err(keyring_core::Error::NoEntry) => Ok(None),
			Err(e) => Err(AppError::Auth(e.to_string())),
		}
	}

	pub fn save(secret: &[u8]) -> Result<(), AppError> {
		Self::entry()?
			.set_secret(secret)
			.map_err(|e| AppError::Auth(e.to_string()))
	}

	pub fn delete() -> Result<(), AppError> {
		match Self::entry()?.delete_credential() {
			Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
			Err(e) => Err(AppError::Auth(e.to_string())),
		}
	}
}

/// Opens and seals what is shared between devices, without Face ID. The secret
/// behind it cannot be worked out from this key.
pub struct ArchiveKeyStorage;

/// The secret itself, only until the private history takes it behind Face ID.
pub struct ArchiveSeedStorage;

fn load_secret(name: &str) -> Result<Option<Vec<u8>>, AppError> {
	match super::entry(name)?.get_secret() {
		Ok(secret) => Ok(Some(secret)),
		Err(keyring_core::Error::NoEntry) => Ok(None),
		Err(e) => Err(AppError::Auth(e.to_string())),
	}
}

fn save_secret(name: &str, secret: &[u8]) -> Result<(), AppError> {
	super::entry(name)?
		.set_secret(secret)
		.map_err(|e| AppError::Auth(e.to_string()))
}

fn delete_secret(name: &str) -> Result<(), AppError> {
	match super::entry(name)?.delete_credential() {
		Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
		Err(e) => Err(AppError::Auth(e.to_string())),
	}
}

/// The secret of the private history without Face ID, only while the person lets
/// it stay on. Turning it off deletes this one.
pub struct StayingKeyStorage;

impl StayingKeyStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(STAYING_KEY)
	}

	pub fn save(secret: &[u8]) -> Result<(), AppError> {
		save_secret(STAYING_KEY, secret)
	}

	pub fn delete() -> Result<(), AppError> {
		delete_secret(STAYING_KEY)
	}
}

impl ArchiveKeyStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(ARCHIVE_KEY)
	}

	pub fn save(key: &[u8]) -> Result<(), AppError> {
		save_secret(ARCHIVE_KEY, key)
	}

	pub fn delete() -> Result<(), AppError> {
		delete_secret(ARCHIVE_KEY)
	}
}

impl ArchiveSeedStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(ARCHIVE_SEED)
	}

	pub fn save(seed: &[u8]) -> Result<(), AppError> {
		save_secret(ARCHIVE_SEED, seed)
	}

	pub fn delete() -> Result<(), AppError> {
		delete_secret(ARCHIVE_SEED)
	}
}

/// The secret of the photo vault where the platform has no biometric lock.
#[cfg(not(target_os = "ios"))]
pub struct PhotoVaultKeyStorage;

#[cfg(not(target_os = "ios"))]
impl PhotoVaultKeyStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(PHOTO_VAULT_KEY)
	}

	pub fn save(secret: &[u8]) -> Result<(), AppError> {
		save_secret(PHOTO_VAULT_KEY, secret)
	}
}

/// For the chats of other accounts that were brought here to read.
pub struct OldChatsKeyStorage;

impl OldChatsKeyStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(OLD_CHATS_KEY)
	}

	pub fn save(key: &[u8]) -> Result<(), AppError> {
		save_secret(OLD_CHATS_KEY, key)
	}
}

/// For lists that only this device needs, such as favorites on the move.
pub struct LocalListKeyStorage;

impl LocalListKeyStorage {
	pub fn load() -> Result<Option<Vec<u8>>, AppError> {
		load_secret(LOCAL_LIST_KEY)
	}

	pub fn save(key: &[u8]) -> Result<(), AppError> {
		save_secret(LOCAL_LIST_KEY, key)
	}
}
