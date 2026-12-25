//! Several accounts on one device, one of them in use.
//!
//! The account in use lives where it always did. The others are put aside in
//! the keyring, each with its own device identity and signing key, so that
//! Grindr sees every account on the device it signed in with.

use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::Manager;
use tokio::time::Instant;

use super::{forget_account, hidden_account, ACCOUNT};
use crate::error::AppError;
use crate::media::MediaProxy;
use crate::state::AppState;
use crate::storage::{
	AuthStorage, DeviceStorage, OtherAccountsStorage, SigningKeyStorage,
};
use crate::voice::VoiceRecorder;

/// The account in use included.
const MOST_ACCOUNTS: usize = 3;

/// How the app shows an account that is not in use.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Label {
	pub name: Option<String>,
	pub photo: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct OtherAccount {
	credentials: grindr::Credentials,
	device: grindr::DeviceInfo,
	signing_key: Option<grindr::DeviceSigningKey>,
	label: Label,
	last_used: u64,
}

impl OtherAccount {
	fn profile_id(&self) -> Option<u64> {
		self.credentials.profile_id.as_ref()?.parse().ok()
	}

	async fn in_use(
		client: &grindr::GrindrClient,
		label: Label,
	) -> Option<Self> {
		let credentials = client
			.session_receiver()
			.borrow()
			.as_ref()
			.map(|session| session.credentials.clone())?;
		let signing_key = client.signing_key_receiver().borrow().clone();
		Some(Self {
			credentials,
			device: client.current_device().await,
			signing_key,
			label,
			last_used: SystemTime::now()
				.duration_since(UNIX_EPOCH)
				.map_or(0, |passed| passed.as_millis() as u64),
		})
	}
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OtherAccountView {
	profile_id: u64,
	last_used: u64,
	#[serde(flatten)]
	label: Label,
}

fn refused(reason: &str) -> AppError {
	AppError::Auth(reason.to_owned())
}

fn without(accounts: &mut Vec<OtherAccount>, profile_id: Option<u64>) {
	accounts.retain(|account| account.profile_id() != profile_id);
}

/// Whose chats stay on the device, beside those of the account in use. An error
/// is not an empty list: nobody's chats may be deleted because of it.
pub(crate) fn others() -> Result<Vec<u64>, AppError> {
	Ok(OtherAccountsStorage::load()?
		.iter()
		.filter_map(OtherAccount::profile_id)
		.collect())
}

fn in_use(client: &grindr::GrindrClient) -> Option<u64> {
	client
		.session_receiver()
		.borrow()
		.as_ref()
		.and_then(crate::api::session_recovery::profile_id_of)
}

#[tauri::command]
pub async fn other_accounts(
	state: tauri::State<'_, AppState>,
) -> Result<Vec<OtherAccountView>, AppError> {
	let current = in_use(state.client()?);
	Ok(OtherAccountsStorage::load()?
		.into_iter()
		.filter_map(|account| {
			let profile_id = account.profile_id()?;
			(Some(profile_id) != current).then_some(OtherAccountView {
				profile_id,
				last_used: account.last_used,
				label: account.label,
			})
		})
		.collect())
}

/// Puts the account in use aside, so that another one can sign in.
#[tauri::command]
pub async fn set_account_aside(
	app: tauri::AppHandle,
	state: tauri::State<'_, AppState>,
	media: tauri::State<'_, MediaProxy>,
	label: Label,
) -> Result<(), AppError> {
	let _one_at_a_time = ACCOUNT.lock().await;
	let client = state.client()?;
	keep_in_use(client, label, MOST_ACCOUNTS - 1).await?;
	leave(&app, client, &media).await
}

/// Continues with an account that was put aside, and puts the one in use aside.
#[tauri::command]
pub async fn switch_account(
	app: tauri::AppHandle,
	state: tauri::State<'_, AppState>,
	media: tauri::State<'_, MediaProxy>,
	profile_id: u64,
	label: Label,
) -> Result<(), AppError> {
	let _one_at_a_time = ACCOUNT.lock().await;
	let client = state.client()?;
	let known = OtherAccountsStorage::load()?
		.iter()
		.any(|account| account.profile_id() == Some(profile_id));
	if !known {
		return Err(refused("this account is not on this device"));
	}
	if in_use(client).is_some() {
		// One more for a moment, so that nothing is lost if the app ends here.
		keep_in_use(client, label, MOST_ACCOUNTS).await?;
		leave(&app, client, &media).await?;
	}
	take_up(client, profile_id).await
}

/// Forgets an account that is not in use, with its chats.
#[tauri::command]
pub async fn forget_other_account(
	app: tauri::AppHandle,
	profile_id: u64,
) -> Result<(), AppError> {
	let _one_at_a_time = ACCOUNT.lock().await;
	let mut accounts = OtherAccountsStorage::load()?;
	without(&mut accounts, Some(profile_id));
	OtherAccountsStorage::save(&accounts)?;
	if crate::chat_cache::forget_chats_of(&app, profile_id)
		.await
		.is_err()
	{
		tracing::warn!("[chat-cache] could not delete the cached chats");
	}
	Ok(())
}

async fn keep_in_use(
	client: &grindr::GrindrClient,
	label: Label,
	most: usize,
) -> Result<(), AppError> {
	let Some(current) = OtherAccount::in_use(client, label).await else {
		return Ok(());
	};
	if current.profile_id().is_none() {
		return Err(refused("the account in use has no profile yet"));
	}
	let mut accounts = OtherAccountsStorage::load()?;
	without(&mut accounts, current.profile_id());
	if accounts.len() >= most {
		return Err(refused("there is no room for another account"));
	}
	accounts.push(current);
	OtherAccountsStorage::save(&accounts)
}

/// Everything a sign-out does on this device, but the chats stay.
async fn leave(
	app: &tauri::AppHandle,
	client: &grindr::GrindrClient,
	media: &MediaProxy,
) -> Result<(), AppError> {
	let ended = in_use(client).map(|profile_id| profile_id.to_string());
	let _released = crate::api::push::release_account(
		app,
		ended.as_deref(),
		Instant::now() + hidden_account::RELEASE_LIMIT,
	)
	.await;
	forget_account(client, media, &app.state::<VoiceRecorder>()).await?;
	crate::api::facebook_oauth::forget_sign_in_profile(app).await;
	crate::api::apple_oauth::forget_sign_in_profile(app).await;
	crate::upload::staged::discard_all(app);
	Ok(())
}

async fn take_up(
	client: &grindr::GrindrClient,
	profile_id: u64,
) -> Result<(), AppError> {
	let mut accounts = OtherAccountsStorage::load()?;
	let account = accounts
		.iter()
		.find(|account| account.profile_id() == Some(profile_id))
		.cloned()
		.ok_or_else(|| refused("this account is not on this device"))?;
	let current = client.current_device().await;
	let mut device = account.device;
	device.locale = current.locale;
	device.accept_language = current.accept_language;
	DeviceStorage::save(&device)?;
	client.rotate_device(device).await?;
	if !client.resume(account.credentials.clone()).await {
		return Err(refused("the session could not be continued"));
	}
	if let Some(key) = account.signing_key {
		if client.restore_signing_key(key.clone()).await {
			SigningKeyStorage::save(&key)?;
		}
	}
	AuthStorage::set_credentials(&account.credentials)?;
	without(&mut accounts, Some(profile_id));
	OtherAccountsStorage::save(&accounts)
}

#[cfg(all(
	test,
	any(
		target_os = "linux",
		all(target_os = "macos", not(feature = "keychain"))
	)
))]
mod tests {
	use super::*;
	use crate::storage::test_support::with_file_store;
	use crate::voice::test_support::Rig;

	fn session(profile_id: &str) -> grindr::Session {
		grindr::Session {
			credentials: grindr::Credentials {
				email: format!("{profile_id}@example.com"),
				profile_id: Some(profile_id.to_owned()),
				auth_token: format!("token-{profile_id}"),
				kind: grindr::SessionKind::Email,
				third_party_user_id: None,
			},
			token: None,
		}
	}

	fn named(name: &str) -> Label {
		Label {
			name: Some(name.to_owned()),
			photo: None,
		}
	}

	async fn sign_out_here(client: &grindr::GrindrClient) {
		let voice = Rig::new();
		forget_account(client, &MediaProxy::default(), &voice.recorder)
			.await
			.unwrap();
	}

	fn on_a_device(test: impl std::future::Future<Output = ()>) {
		with_file_store(|_| {
			tokio::runtime::Runtime::new().unwrap().block_on(test);
		});
	}

	#[test]
	fn an_account_comes_back_with_its_own_device_and_sign_in() {
		on_a_device(async {
			let client = grindr::GrindrClient::new(
				grindr::DeviceInfo::generate(),
				Some(session("1")),
			)
			.unwrap();
			let first_device = client.current_device().await.device_id;

			keep_in_use(&client, named("One"), 2).await.unwrap();
			sign_out_here(&client).await;
			assert_eq!(in_use(&client), None);
			assert_eq!(others().unwrap(), [1]);
			assert_ne!(client.current_device().await.device_id, first_device);

			assert!(client.resume(session("2").credentials).await);
			let second_device = client.current_device().await.device_id;
			keep_in_use(&client, named("Two"), 3).await.unwrap();
			sign_out_here(&client).await;
			take_up(&client, 1).await.unwrap();

			assert_eq!(in_use(&client), Some(1));
			assert_eq!(others().unwrap(), [2]);
			assert_eq!(client.current_device().await.device_id, first_device);
			let stored = AuthStorage::get_credentials().unwrap().unwrap();
			assert_eq!(stored.auth_token, "token-1");
			let device = DeviceStorage::load().unwrap().unwrap();
			assert_eq!(device.device_id, first_device);

			sign_out_here(&client).await;
			take_up(&client, 2).await.unwrap();
			assert_eq!(client.current_device().await.device_id, second_device);
			assert!(others().unwrap().is_empty());
		});
	}

	#[test]
	fn there_is_room_for_three_accounts() {
		on_a_device(async {
			for profile_id in ["1", "2", "3"] {
				let client = grindr::GrindrClient::new(
					grindr::DeviceInfo::generate(),
					Some(session(profile_id)),
				)
				.unwrap();
				let kept =
					keep_in_use(&client, Label::default(), MOST_ACCOUNTS - 1)
						.await;
				assert_eq!(kept.is_ok(), profile_id != "3");
			}
			assert_eq!(others().unwrap(), [1, 2]);
		});
	}

	#[test]
	fn an_account_is_kept_once_with_its_latest_name() {
		on_a_device(async {
			let client = grindr::GrindrClient::new(
				grindr::DeviceInfo::generate(),
				Some(session("1")),
			)
			.unwrap();
			keep_in_use(&client, named("Old"), 2).await.unwrap();
			keep_in_use(&client, named("New"), 2).await.unwrap();
			let accounts = OtherAccountsStorage::load().unwrap();
			assert_eq!(accounts.len(), 1);
			assert_eq!(accounts[0].label, named("New"));
		});
	}

	#[test]
	fn an_unknown_account_is_refused_and_changes_nothing() {
		on_a_device(async {
			let client = grindr::GrindrClient::new(
				grindr::DeviceInfo::generate(),
				Some(session("1")),
			)
			.unwrap();
			assert!(take_up(&client, 9).await.is_err());
			assert_eq!(in_use(&client), Some(1));
		});
	}
}
