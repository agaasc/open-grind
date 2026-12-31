//! Backups, and what this device shares with the others of the same person.
//!
//! One secret stands behind all of it: written down it is the recovery code,
//! shown as a QR code it adds another device. App settings are sealed with a
//! key made from it, which this device keeps without Face ID. The records of
//! the private history stay sealed with their own key, as they lie on disk.

mod bundle;
#[cfg(target_os = "ios")]
pub mod documents;
mod extras;
mod folder;
mod hookbook;
pub(crate) mod people;
#[cfg(target_os = "ios")]
mod scanner;
mod signature;
mod zip;

use std::collections::HashSet;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Runtime};

use crate::chat_cache::{
	entries, file_name, open, record_file, remove_any, seal, Key,
};
use crate::old_chats::{self, OldChats, StoredChats};
use crate::photo_vault;
use crate::private_history::media::{add_media, AddedMedia};
use crate::private_history::merge::{Source, MEDIA_DIR, RECORDS_DIR};
use crate::private_history::secret::Secret;
use crate::private_history::{
	blocking, change_secret, in_turn, opened, stored_secret, take_over, Files,
	Outcome, PrivateHistoryError as Error,
};
use crate::saved_profiles::SavedProfiles;
use crate::storage::{
	ArchiveKeyStorage, ArchiveSeedStorage, LocalListKeyStorage,
};
use bundle::{Bundle, Writer};
use extras::{Chosen, Sizes, Stores};
use folder::{Folder, Media, Reach};

const BACKUPS: &str = "backups";
const EXTENSION: &str = "ogbackup";
const PROOF: &str = "proof";
const SETTINGS: &str = "settings";
const INFO: &str = "info";
const FAVORITES: &str = "favorites";
const MOODS: &str = "moods";
const CITIES: &str = "cities";
const PHONES: &str = "phones";
const PHRASES: &str = "phrases";
const FILTERS: &str = "filters";
const SOCIALS: &str = "socials";
const DETAILS: &str = "details";
const PLACES: &str = "places";
const TOGETHER: &str = "together";
const HEALTH: &str = "health";
const VAULT_KNOWN: &str = "vault-known";
const CHATS: &str = "chats";
const CHAT_MEDIA: &str = "chat-media";
const CHATS_FROM: &str = "chats-from";
const HOOKBOOK_SCRATCH: &str = "reading";
const FOLDER: &str = "shared-folder.json";
/// The secret of the photo vault, sealed for the person's other devices.
const VAULT_KEY: &str = "vault-key";
const VAULT: &str = "vault-";

fn archive_key() -> Outcome<Option<Key>> {
	Ok(ArchiveKeyStorage::load()?.and_then(|key| key.try_into().ok()))
}

fn seed() -> Outcome<Option<Secret>> {
	Ok(ArchiveSeedStorage::load()?.and_then(|seed| Secret::from_bytes(&seed)))
}

/// Makes a secret unless there is one, for the first use on this device.
fn ensure(files: &Files) -> Outcome<Key> {
	if let Some(key) = archive_key()? {
		return Ok(key);
	}
	let secret = if files.set_up() {
		opened().or_else(|_| stored_secret())?
	} else {
		let secret = Secret::generate()?;
		ArchiveSeedStorage::save(secret.as_bytes())?;
		secret
	};
	remember(&secret)?;
	Ok(secret.archive_key())
}

fn remember(secret: &Secret) -> Outcome<()> {
	Ok(ArchiveKeyStorage::save(&secret.archive_key())?)
}

/// For the private history, which takes the secret behind Face ID.
pub(crate) fn secret_for_private_history() -> Outcome<Secret> {
	match seed()? {
		Some(secret) => Ok(secret),
		None => Secret::generate(),
	}
}

pub(crate) fn private_history_has(secret: &Secret) -> Outcome<()> {
	remember(secret)?;
	Ok(ArchiveSeedStorage::delete()?)
}

/// The private history was erased together with its secret.
pub(crate) fn forget() -> Outcome<()> {
	folder::forget_seen();
	ArchiveSeedStorage::delete()?;
	Ok(ArchiveKeyStorage::delete()?)
}

/// The secret of this device. Shows Face ID when it lies behind it.
pub(crate) fn own_secret(files: &Files) -> Outcome<Secret> {
	ensure(files)?;
	match seed()? {
		Some(secret) => Ok(secret),
		None => stored_secret(),
	}
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveState {
	ready: bool,
	/// The name of the shared folder.
	folder: Option<String>,
	/// Another name the app is signed for, so iOS hands over no folder.
	signed_as: Option<String>,
}

#[tauri::command]
pub async fn archive_state(app: AppHandle) -> Outcome<ArchiveState> {
	let known = KnownFolder::load(&app)?;
	blocking(|| {
		Ok(ArchiveState {
			ready: archive_key()?.is_some(),
			folder: known.map(|folder| folder.name),
			signed_as: signature::signed_as_other(),
		})
	})
	.await
}

/// The recovery code, also what the QR code holds.
#[tauri::command]
pub async fn archive_code(app: AppHandle) -> Outcome<String> {
	let files = Files::of(&app)?;
	blocking(move || Ok(own_secret(&files)?.code())).await
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Info {
	created_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
	id: String,
	created_at: u64,
	size: u64,
	/// Opens without typing the recovery code.
	own: bool,
	has_media: bool,
}

struct Backups {
	root: PathBuf,
}

impl Backups {
	fn of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Self> {
		let root = crate::app_data::data_dir(app)?.join(BACKUPS);
		fs::create_dir_all(&root)?;
		Ok(Self { root })
	}

	/// Beside the backups, but never listed with them.
	fn incoming(&self, id: &str) -> Outcome<PathBuf> {
		Ok(self.path(id)?.with_extension("incoming"))
	}

	fn path(&self, id: &str) -> Outcome<PathBuf> {
		if id.is_empty()
			|| !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
		{
			return Err(Error::Failed);
		}
		Ok(self.root.join(format!("{id}.{EXTENSION}")))
	}

	fn describe(&self, id: &str, key: Option<&Key>) -> Outcome<Backup> {
		let path = self.path(id)?;
		let mut bundle = open_bundle(&path)?;
		let info: Info = bundle
			.part(INFO)?
			.and_then(|info| serde_json::from_slice(&info).ok())
			.ok_or(Error::NotArchive)?;
		Ok(Backup {
			id: id.to_owned(),
			created_at: info.created_at,
			size: fs::metadata(&path)?.len(),
			own: match key {
				Some(key) => proves(&mut bundle, key)?,
				None => false,
			},
			has_media: bundle.size_of(MEDIA_DIR) > 0,
		})
	}

	fn all(&self, key: Option<&Key>) -> Outcome<Vec<Backup>> {
		let mut backups: Vec<_> = entries(&self.root)?
			.iter()
			.filter_map(|path| {
				let name = file_name(path);
				let id = name.strip_suffix(&format!(".{EXTENSION}"))?;
				self.describe(id, key).ok()
			})
			.collect();
		backups.sort_by_key(|backup| std::cmp::Reverse(backup.created_at));
		Ok(backups)
	}
}

fn open_bundle(path: &std::path::Path) -> Outcome<Bundle> {
	Bundle::open(path).map_err(|error| {
		tracing::warn!("[archive] no backup: {:?}", error.kind());
		Error::NotArchive
	})
}

fn proves(bundle: &mut Bundle, key: &Key) -> Outcome<bool> {
	let proof = bundle.part(PROOF)?.ok_or(Error::NotArchive)?;
	Ok(open(key, PROOF, &proof).is_some())
}

fn now() -> u64 {
	SystemTime::now()
		.duration_since(UNIX_EPOCH)
		.map_or(0, |since| since.as_millis() as u64)
}

fn add_head(writer: &mut Writer, key: &Key) -> Outcome<()> {
	let info = Info { created_at: now() };
	let info = serde_json::to_vec(&info).map_err(|_| Error::Failed)?;
	writer.add(INFO, &info)?;
	Ok(writer.add(PROOF, &seal(key, PROOF, PROOF.as_bytes())?)?)
}

fn write_backup(
	path: &std::path::Path,
	files: &Files,
	key: &Key,
	settings: Option<&str>,
	records: Records<'_>,
	vault: Option<&Vault>,
	extras: Option<(&Stores, &Chosen)>,
) -> Outcome<()> {
	let mut writer = Writer::create(path)?;
	add_head(&mut writer, key)?;
	if let Some(settings) = settings {
		writer.add(SETTINGS, &seal(key, SETTINGS, settings.as_bytes())?)?;
	}
	let (dirs, elsewhere): (&[&str], _) = match records {
		Records::None => (&[], None),
		Records::Alone => (&[RECORDS_DIR], None),
		Records::WithMedia(elsewhere) => (&[RECORDS_DIR, MEDIA_DIR], elsewhere),
	};
	for dir in dirs {
		for name in files.sealed_names(dir)? {
			let path = files.sealed_path(dir, &name);
			writer.add_file(&format!("{dir}/{name}"), &path)?;
		}
	}
	if let Some(folder) = elsewhere {
		folder(files, &mut |name, sealed| {
			writer.add(&format!("{MEDIA_DIR}/{name}"), sealed)
		})?;
	}
	if let Some(vault) = vault {
		vault.add_to(&mut writer, key)?;
	}
	if let Some((stores, chosen)) = extras {
		extras::add(&mut writer, key, stores, chosen)?;
	}
	Ok(writer.finish()?)
}

/// What of the journal goes into a backup.
enum Records<'a> {
	None,
	Alone,
	/// And the photos that lie only in the folder, for the app without a copy.
	WithMedia(Option<&'a Elsewhere>),
}

/// Hands over each photo that these files have no copy of, still sealed.
type Elsewhere = Box<
	dyn Fn(
		&Files,
		&mut dyn FnMut(&str, &[u8]) -> std::io::Result<()>,
	) -> std::io::Result<()>,
>;

fn all_of(shared: Folder<impl Reach + 'static>) -> Elsewhere {
	Box::new(move |files, take| shared.media_not_in(files, take))
}

/// The photo vault, which has files and a secret of its own.
struct Vault {
	files: Files,
	secret: Secret,
	elsewhere: Option<Elsewhere>,
}

impl Vault {
	/// Shows Face ID unless it is open. None while there is no vault.
	fn of(files: Files) -> Outcome<Option<Self>> {
		if !files.set_up() {
			return Ok(None);
		}
		let secret = photo_vault::own_secret(&files)?;
		Ok(Some(Self {
			files,
			secret,
			elsewhere: None,
		}))
	}

	fn add_to(&self, writer: &mut Writer, key: &Key) -> Outcome<()> {
		writer
			.add(VAULT_KEY, &seal(key, VAULT_KEY, self.secret.as_bytes())?)?;
		for dir in [RECORDS_DIR, MEDIA_DIR] {
			for name in self.files.sealed_names(dir)? {
				let path = self.files.sealed_path(dir, &name);
				writer.add_file(&format!("{VAULT}{dir}/{name}"), &path)?;
			}
		}
		if let Some(folder) = &self.elsewhere {
			folder(&self.files, &mut |name, sealed| {
				writer.add(&format!("{VAULT}{MEDIA_DIR}/{name}"), sealed)
			})?;
		}
		Ok(())
	}
}

fn vault_secret(sealed: &[u8], key: &Key) -> Outcome<Secret> {
	open(key, VAULT_KEY, sealed)
		.and_then(|secret| Secret::from_bytes(&secret))
		.ok_or(Error::OtherKey)
}

struct VaultParts<'a>(&'a mut Bundle);

impl Source for VaultParts<'_> {
	fn names(&mut self, dir: &str) -> io::Result<Vec<String>> {
		self.0.names(&format!("{VAULT}{dir}"))
	}

	fn read(&mut self, dir: &str, name: &str) -> io::Result<Option<Vec<u8>>> {
		self.0.read(&format!("{VAULT}{dir}"), name)
	}
}

/// Adds the photos and videos in the backup. Shows Face ID when there is a
/// vault here already. Answers whether anything was new.
fn restore_vault(
	files: Files,
	bundle: &mut Bundle,
	key: &Key,
) -> Outcome<bool> {
	let Some(sealed) = bundle.part(VAULT_KEY)? else {
		return Ok(false);
	};
	let theirs = vault_secret(&sealed, key)?;
	let vault = match Vault::of(files)? {
		Some(vault) => vault,
		None => return Err(Error::NotSetUp),
	};
	Ok(vault.files.merge_from(
		&vault.secret,
		&mut VaultParts(bundle),
		&theirs,
		true,
	)?)
}

#[tauri::command]
pub async fn archive_backups(app: AppHandle) -> Outcome<Vec<Backup>> {
	let backups = Backups::of(&app)?;
	blocking(move || backups.all(archive_key()?.as_ref())).await
}

fn stores_of(app: &AppHandle) -> Outcome<Stores> {
	Ok(Stores {
		chats: StoredChats::of(app, false)?,
		old: StoredChats::of(app, true)?,
		profiles: SavedProfiles::of(app)?,
	})
}

/// How much of the vault lies only in the folder, for the app without a copy.
fn vault_elsewhere(app: &AppHandle) -> u64 {
	if !Media::ONLY_THERE {
		return 0;
	}
	open_shared(app).map_or(0, |folder| folder.vault().media_size())
}

/// What each part of a backup would add.
#[tauri::command]
pub async fn archive_backup_sizes(app: AppHandle) -> Outcome<Sizes> {
	let vault = photo_vault::files_of(&app)?;
	blocking(move || {
		let stores = stores_of(&app)?;
		let (chats, chat_media) = stores.chats.sizes()?;
		let (old, old_media) = stores.old.sizes()?;
		let twice = stores.old.media_also_in(&stores.chats)?;
		let mut in_vault = 0;
		for dir in [RECORDS_DIR, MEDIA_DIR] {
			for name in vault.sealed_names(dir)? {
				let file = fs::metadata(vault.sealed_path(dir, &name));
				in_vault += file.map_or(0, |file| file.len());
			}
		}
		Ok(Sizes {
			chats,
			chat_media,
			old_chats: (old + old_media).saturating_sub(twice),
			profiles: stores.profiles.size()?,
			vault: in_vault + vault_elsewhere(&app),
		})
	})
	.await
}

#[tauri::command]
pub async fn archive_backup_create(
	app: AppHandle,
	settings: Option<String>,
	records: Option<bool>,
	media: bool,
	vault: bool,
	extras: Chosen,
) -> Outcome<Backup> {
	let files = Files::of(&app)?;
	let vault_files = photo_vault::files_of(&app)?;
	let backups = Backups::of(&app)?;
	blocking(move || {
		let key = ensure(&files)?;
		let id = uuid::Uuid::new_v4().to_string();
		let path = backups.path(&id)?;
		let temp = backups.root.join(".writing");
		let mut vault = if vault { Vault::of(vault_files)? } else { None };
		let mut elsewhere = None;
		if Media::ONLY_THERE && media {
			elsewhere = Some(all_of(open_shared(&app)?));
			if let Some(vault) = &mut vault {
				vault.elsewhere = Some(all_of(open_shared(&app)?.vault()));
			}
		}
		let records = match (records.unwrap_or(true), media) {
			(false, _) => Records::None,
			(true, false) => Records::Alone,
			(true, true) => Records::WithMedia(elsewhere.as_ref()),
		};
		let settings = settings.as_deref();
		let stores = stores_of(&app)?;
		let written = write_backup(
			&temp,
			&files,
			&key,
			settings,
			records,
			vault.as_ref(),
			Some((&stores, &extras)),
		)
		.and_then(|()| Ok(fs::rename(&temp, &path)?));
		if written.is_err() {
			fs::remove_file(&temp).ok();
		}
		written?;
		backups.describe(&id, Some(&key))
	})
	.await
}

#[tauri::command]
pub async fn archive_backup_delete(app: AppHandle, id: String) -> Outcome<()> {
	let backups = Backups::of(&app)?;
	blocking(move || Ok(remove_any(&backups.path(&id)?)?)).await
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restored {
	/// The app settings in it, for the page to apply.
	settings: Option<String>,
	/// Whether the private history has anything new.
	records: bool,
	/// Whether the photo vault has anything new.
	vault: bool,
	/// How many chats came along, to read only.
	chats: usize,
	/// Their photos, videos and voices that are on this device now.
	chat_media: usize,
	/// Parts of the file that could not be read.
	missing: usize,
	/// How many saved profiles are new or were seen later.
	profiles: usize,
}

/// Adds what is in the backup. Without a code it must be of this device.
fn restore(
	files: &Files,
	bundle: &mut Bundle,
	code: Option<&str>,
	media: bool,
) -> Outcome<Restored> {
	let theirs = match code {
		Some(code) => {
			let secret = Secret::from_code(code).ok_or(Error::WrongCode)?;
			if !proves(bundle, &secret.archive_key())? {
				return Err(Error::WrongCode);
			}
			secret
		}
		None => {
			let key = archive_key()?.ok_or(Error::OtherKey)?;
			if !proves(bundle, &key)? {
				return Err(Error::OtherKey);
			}
			if bundle.size_of(RECORDS_DIR) == 0 {
				// Only settings, so nobody has to ask Face ID.
				return Ok(Restored {
					settings: settings_in(bundle, &key)?,
					records: false,
					vault: false,
					chats: 0,
					chat_media: 0,
					missing: 0,
					profiles: 0,
				});
			}
			own_secret(files)?
		}
	};
	let settings = settings_in(bundle, &theirs.archive_key())?;
	let has_records = bundle.size_of(RECORDS_DIR) > 0;
	let ours = if files.set_up() {
		opened().or_else(|_| stored_secret())?
	} else {
		// A new device simply becomes one more with the same code.
		let secret = match archive_key()? {
			Some(_) => own_secret(files)?,
			None => theirs.clone(),
		};
		if has_records {
			take_over(files, &secret)?;
		} else if archive_key()?.is_none() {
			ArchiveSeedStorage::save(secret.as_bytes())?;
			remember(&secret)?;
		}
		secret
	};
	let records =
		has_records && files.merge_from(&ours, bundle, &theirs, media)?;
	Ok(Restored {
		settings,
		records,
		vault: false,
		chats: 0,
		chat_media: 0,
		missing: 0,
		profiles: 0,
	})
}

fn settings_in(bundle: &mut Bundle, key: &Key) -> Outcome<Option<String>> {
	Ok(bundle
		.part(SETTINGS)?
		.and_then(|sealed| open(key, SETTINGS, &sealed))
		.and_then(|settings| String::from_utf8(settings).ok()))
}

#[tauri::command]
pub async fn archive_backup_restore(
	app: AppHandle,
	id: String,
	code: Option<String>,
	media: bool,
	// The one in use, absent while its chats are not cached.
	account: Option<u64>,
) -> Outcome<Restored> {
	let files = Files::of(&app)?;
	let vault_files = photo_vault::files_of(&app)?;
	let backups = Backups::of(&app)?;
	blocking(move || {
		let mut bundle = open_bundle(&backups.path(&id)?)?;
		let code = code.as_deref();
		let restored = restore(&files, &mut bundle, code, media)?;
		let key = match code.and_then(Secret::from_code) {
			Some(secret) => secret.archive_key(),
			None => archive_key()?.ok_or(Error::OtherKey)?,
		};
		// First, because closing Face ID for the vault ends it.
		let old = OldChats::of(&app)?;
		let cache = OldChats::cache_of(&app)?;
		let mut accounts = Vec::new();
		if let Some(account) = account {
			// Not knowing the others only leaves their chats to read.
			accounts = crate::api::auth::accounts::others().unwrap_or_default();
			accounts.push(account);
		}
		let places = extras::Places {
			old: &old,
			cache: &cache,
			accounts,
			current: account,
		};
		let taken = extras::restore_chats(&mut bundle, &key, &places)?;
		let saved = SavedProfiles::of(&app)?;
		let profiles = extras::restore_profiles(&mut bundle, &key, &saved)?;
		if bundle.part(VAULT_KEY)?.is_some() && !vault_files.set_up() {
			photo_vault::start(&vault_files, &Secret::generate()?)?;
		}
		let vault = restore_vault(vault_files, &mut bundle, &key)?;
		Ok(Restored {
			vault,
			chats: taken.chats,
			chat_media: taken.media,
			missing: taken.missing,
			profiles,
			..restored
		})
	})
	.await
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum IncomingKind {
	Backup,
	Favorites,
	Hookbook,
	Chats,
}

/// A file from outside, copied in and not used yet.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Incoming {
	id: String,
	kind: IncomingKind,
	/// Opens without typing the recovery code.
	own: bool,
}

/// Finds out what a file is and keeps a copy of it.
fn adopt(backups: &Backups, source: &std::path::Path) -> Outcome<Incoming> {
	if hookbook::is_hookbook(source) {
		let id = uuid::Uuid::new_v4().to_string();
		fs::copy(source, backups.incoming(&id)?)?;
		return Ok(Incoming {
			id,
			kind: IncomingKind::Hookbook,
			own: true,
		});
	}
	let mut bundle = open_bundle(source)?;
	let kind = if bundle.part(CHATS_FROM)?.is_some() {
		IncomingKind::Chats
	} else if bundle.part(FAVORITES)?.is_some() {
		IncomingKind::Favorites
	} else {
		IncomingKind::Backup
	};
	let own = match archive_key()? {
		Some(key) => proves(&mut bundle, &key)?,
		None => false,
	};
	let id = uuid::Uuid::new_v4().to_string();
	let target = match kind {
		IncomingKind::Backup => backups.path(&id)?,
		IncomingKind::Favorites
		| IncomingKind::Hookbook
		| IncomingKind::Chats => backups.incoming(&id)?,
	};
	fs::copy(source, target)?;
	Ok(Incoming { id, kind, own })
}

/// What came of the file that was last shared with this app.
static ARRIVED: Mutex<Option<Outcome<Incoming>>> = Mutex::new(None);
const ARRIVED_EVENT: &str = "archive-file-arrived";

/// Another app shared a file. The page takes it as soon as it is ready.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub(crate) fn file_arrived(app: &AppHandle, url: &str) {
	let path = tauri::Url::parse(url)
		.ok()
		.and_then(|url| url.to_file_path().ok());
	let (Some(path), Ok(backups)) = (path, Backups::of(app)) else {
		return;
	};
	let app = app.clone();
	tauri::async_runtime::spawn(async move {
		let adopted = blocking(move || {
			let adopted = adopt(&backups, &path);
			// The system made this copy for the app.
			fs::remove_file(&path).ok();
			adopted
		})
		.await;
		*ARRIVED.lock().unwrap_or_else(PoisonError::into_inner) = Some(adopted);
		app.emit(ARRIVED_EVENT, ()).ok();
	});
}

/// Once per file.
#[tauri::command]
pub fn archive_arrived_take() -> Outcome<Option<Incoming>> {
	ARRIVED
		.lock()
		.unwrap_or_else(PoisonError::into_inner)
		.take()
		.transpose()
}

/// Files that were copied in but never used, some of them unencrypted.
pub(crate) fn drop_incoming<R: Runtime>(app: &AppHandle<R>) {
	let Ok(backups) = Backups::of(app) else {
		return;
	};
	for path in entries(&backups.root).unwrap_or_default() {
		let name = file_name(&path);
		if name.ends_with(".incoming") || name == HOOKBOOK_SCRATCH {
			remove_any(&path).ok();
		}
	}
}

#[tauri::command]
pub async fn archive_incoming_discard(
	app: AppHandle,
	id: String,
) -> Outcome<()> {
	Ok(remove_any(&Backups::of(&app)?.incoming(&id)?)?)
}

#[tauri::command]
pub async fn archive_hookbook_read(
	app: AppHandle,
	id: String,
) -> Outcome<hookbook::Hookbook> {
	let backups = Backups::of(&app)?;
	blocking(move || {
		let scratch = backups.root.join(HOOKBOOK_SCRATCH);
		hookbook::read(&backups.incoming(&id)?, &scratch)
	})
	.await
}

/// Puts one photo or video of the export into a private album.
#[tauri::command]
pub async fn archive_hookbook_media(
	app: AppHandle,
	id: String,
	asset: String,
	media: String,
) -> Outcome<AddedMedia> {
	let path = Backups::of(&app)?.incoming(&id)?;
	let bytes = blocking(move || hookbook::asset(&path, &asset)).await?;
	add_media(&app, media, bytes).await
}

/// Asks for a file of this app. None when the person closed the sheet.
#[tauri::command]
pub async fn archive_file_import(app: AppHandle) -> Outcome<Option<Incoming>> {
	let backups = Backups::of(&app)?;
	#[cfg(target_os = "ios")]
	let picked = documents::pick_file(&app).await?;
	#[cfg(not(target_os = "ios"))]
	let picked: Option<PathBuf> = None;
	let Some(picked) = picked else {
		return Ok(None);
	};
	blocking(move || {
		let adopted = adopt(&backups, &picked);
		fs::remove_file(&picked).ok();
		adopted.map(Some)
	})
	.await
}

/// The favorites in a file. The copy goes once it was read.
#[tauri::command]
pub async fn archive_favorites_open(
	app: AppHandle,
	id: String,
	code: Option<String>,
) -> Outcome<String> {
	let backups = Backups::of(&app)?;
	blocking(move || {
		let path = backups.incoming(&id)?;
		let mut bundle = open_bundle(&path)?;
		let key = key_of(&mut bundle, code.as_deref())?;
		let favorites = bundle
			.part(FAVORITES)?
			.and_then(|sealed| open(&key, FAVORITES, &sealed))
			.and_then(|favorites| String::from_utf8(favorites).ok())
			.ok_or(Error::NotArchive)?;
		fs::remove_file(path).ok();
		Ok(favorites)
	})
	.await
}

/// Saves the favorites to a file of their own. False when closed.
#[tauri::command]
pub async fn archive_favorites_export(
	app: AppHandle,
	content: String,
	name: String,
) -> Outcome<bool> {
	let files = Files::of(&app)?;
	let backups = Backups::of(&app)?;
	let path = blocking(move || {
		let key = ensure(&files)?;
		let path = backups.incoming(&uuid::Uuid::new_v4().to_string())?;
		let mut writer = Writer::create(&path)?;
		add_head(&mut writer, &key)?;
		writer.add(FAVORITES, &seal(&key, FAVORITES, content.as_bytes())?)?;
		writer.finish()?;
		Ok(path)
	})
	.await?;
	let exported = export(&app, path.clone(), &name).await;
	fs::remove_file(path).ok();
	exported
}

/// The key a file was sealed with: ours, or that of the typed code.
fn key_of(bundle: &mut Bundle, code: Option<&str>) -> Outcome<Key> {
	let key = match code {
		Some(code) => Secret::from_code(code)
			.ok_or(Error::WrongCode)?
			.archive_key(),
		None => archive_key()?.ok_or(Error::OtherKey)?,
	};
	if proves(bundle, &key)? {
		Ok(key)
	} else {
		Err(Error::WrongCode)
	}
}

/// Saves the chats of one account to a file of their own. False when closed.
#[tauri::command]
pub async fn archive_chats_export(
	app: AppHandle,
	account: u64,
	owner: String,
	name: String,
	media: bool,
	old: bool,
) -> Outcome<bool> {
	let files = Files::of(&app)?;
	let backups = Backups::of(&app)?;
	let of = app.clone();
	let path = blocking(move || {
		let chats = StoredChats::of(&of, old)?;
		let key = ensure(&files)?;
		let path = backups.incoming(&uuid::Uuid::new_v4().to_string())?;
		let written = write_chats(&path, &key, &chats, account, &owner, media);
		if written.is_err() {
			fs::remove_file(&path).ok();
		}
		written.map(|()| path)
	})
	.await?;
	let exported = export(&app, path.clone(), &name).await;
	fs::remove_file(path).ok();
	exported
}

fn write_chats(
	path: &std::path::Path,
	key: &Key,
	chats: &StoredChats,
	account: u64,
	owner: &str,
	media: bool,
) -> Outcome<()> {
	let mut writer = Writer::create(path)?;
	add_head(&mut writer, key)?;
	let mut added = HashSet::new();
	add_chats(
		&mut writer,
		key,
		chats,
		&old_chats::Owner::new(account, owner),
		media,
		"",
		&mut added,
	)?;
	Ok(writer.finish()?)
}

/// The chats of one account, each part with this before its name. A picture
/// that was added for the account already is not added again.
fn add_chats(
	writer: &mut Writer,
	key: &Key,
	chats: &StoredChats,
	from: &old_chats::Owner,
	media: bool,
	prefix: &str,
	added: &mut HashSet<(u64, String)>,
) -> Outcome<()> {
	let account = from.account;
	let part = format!("{prefix}{CHATS_FROM}");
	writer.add(&part, &seal(key, &part, &from.to_json()?)?)?;
	for (index, chat) in chats.chats(account)?.into_iter().enumerate() {
		let part = format!("{prefix}{CHATS}/{index}");
		writer.add(&part, &seal(key, &part, &chat)?)?;
		for id in old_chats::kept_ids(&chat, media) {
			if added.contains(&(account, id.clone())) {
				continue;
			}
			if let Some(content) = chats.media(account, &id) {
				let name = record_file(key, &id);
				let part = format!("{prefix}{CHAT_MEDIA}/{name}");
				writer.add(&part, &seal(key, &part, &content)?)?;
				added.insert((account, id));
			}
		}
	}
	Ok(())
}

/// Takes the chats in a file over, to read only. Answers how many.
#[tauri::command]
pub async fn archive_chats_import(
	app: AppHandle,
	id: String,
	code: Option<String>,
) -> Outcome<usize> {
	let backups = Backups::of(&app)?;
	let old = OldChats::of(&app)?;
	blocking(move || {
		let path = backups.incoming(&id)?;
		let mut bundle = open_bundle(&path)?;
		let key = key_of(&mut bundle, code.as_deref())?;
		let taken = read_chats(&mut bundle, &key, &old)?;
		fs::remove_file(path).ok();
		Ok(taken.chats)
	})
	.await
}

fn read_chats(
	bundle: &mut Bundle,
	key: &Key,
	old: &OldChats,
) -> Outcome<Taken> {
	Ok(read_chats_of(bundle, key, &To::Old(old, old), "")?.0)
}

/// Where the chats of a file go.
pub enum To<'a> {
	Cache(&'a OldChats),
	/// The second one may have the pictures that are saved only once.
	Old(&'a OldChats, &'a OldChats),
}

/// What came out of a file, and how much of it did not.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Taken {
	pub chats: usize,
	pub media: usize,
	pub missing: usize,
}

fn sealed_part(
	bundle: &mut Bundle,
	key: &Key,
	name: &str,
) -> Outcome<Option<Vec<u8>>> {
	Ok(bundle
		.part(name)?
		.and_then(|sealed| open(key, name, &sealed)))
}

fn read_chats_of(
	bundle: &mut Bundle,
	key: &Key,
	to: &To,
	prefix: &str,
) -> Outcome<(Taken, HashSet<String>)> {
	let (To::Cache(chats_here) | To::Old(chats_here, _)) = to;
	let chats = bundle.count_in(&format!("{prefix}{CHATS}"));
	let media = bundle.count_in(&format!("{prefix}{CHAT_MEDIA}"));
	let mut part =
		|name: &str| sealed_part(bundle, key, &format!("{prefix}{name}"));
	let from = part(CHATS_FROM)?.ok_or(Error::NotArchive)?;
	let from = old_chats::Owner::from_json(&from).ok_or(Error::NotArchive)?;
	let mut taken = 0;
	let mut ids = HashSet::new();
	let mut pictures = HashSet::new();
	for index in 0..chats {
		// One that is damaged does not keep the others out.
		let Some(chat) = part(&format!("{CHATS}/{index}"))? else {
			continue;
		};
		// The pictures first: a stop halfway leaves no chat without them.
		for id in old_chats::kept_ids(&chat, true) {
			let name = record_file(key, &id);
			if !chats_here.has_media(from.account, &id)? {
				let content = part(&format!("{CHAT_MEDIA}/{name}"))?;
				let Some(content) = content else {
					// It came with the same chat of the account itself.
					if let To::Old(old, other) = to {
						if let Some(content) = other.media(from.account, &id) {
							old.keep_media(from.account, &id, &content)?;
						}
					}
					continue;
				};
				chats_here.keep_media(from.account, &id, &content)?;
			}
			pictures.insert(name);
		}
		let Some(id) = old_chats::chat_id(&chat) else {
			continue;
		};
		if matches!(to, To::Cache(_)) && !chats_here.has(from.account, &id) {
			let chat = old_chats::as_restored(&chat)?;
			chats_here.keep(from.account, &chat)?;
		} else {
			chats_here.keep(from.account, &chat)?;
		}
		ids.insert(id);
		taken += 1;
	}
	if matches!(to, To::Old(..)) {
		chats_here.keep_owner(&from)?;
	}
	let lost = (chats - taken) + media.saturating_sub(pictures.len());
	if lost > 0 {
		tracing::warn!("[archive] {lost} parts of a file stay shut");
	}
	let taken = Taken {
		chats: taken,
		media: pictures.len(),
		missing: lost,
	};
	Ok((taken, ids))
}

fn local_list_key() -> Outcome<Key> {
	let known = LocalListKeyStorage::load()?;
	if let Some(key) = known.and_then(|key| key.try_into().ok()) {
		return Ok(key);
	}
	let mut key = [0u8; 32];
	getrandom::fill(&mut key).map_err(|_| Error::Failed)?;
	LocalListKeyStorage::save(&key)?;
	Ok(key)
}

/// Not the line of the journal and the vault: a sync stands in that one for as
/// long as iCloud takes, and no setting could be saved in the meantime.
static SEALED_LISTS: Mutex<()> = Mutex::new(());

async fn load_sealed(
	app: &AppHandle,
	name: &'static str,
) -> Outcome<Option<String>> {
	let path = crate::app_data::data_dir(app)?.join(name);
	in_turn(&SEALED_LISTS, move || {
		let sealed = match fs::read(path) {
			Ok(sealed) => sealed,
			Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
				return Ok(None);
			}
			Err(error) => return Err(error.into()),
		};
		Ok(open(&local_list_key()?, name, &sealed)
			.and_then(|text| String::from_utf8(text).ok()))
	})
	.await
}

async fn save_sealed(
	app: &AppHandle,
	name: &'static str,
	content: String,
) -> Outcome<()> {
	let dir = crate::app_data::data_dir(app)?;
	in_turn(&SEALED_LISTS, move || {
		fs::create_dir_all(&dir)?;
		let sealed = seal(&local_list_key()?, name, content.as_bytes())?;
		let temp = dir.join(format!(".{name}"));
		fs::write(&temp, sealed)?;
		Ok(fs::rename(temp, dir.join(name))?)
	})
	.await
}

/// The favorites on the move, sealed, and there for every account.
#[tauri::command]
pub async fn archive_favorites_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, FAVORITES).await
}

#[tauri::command]
pub async fn archive_favorites_save(
	app: AppHandle,
	content: String,
) -> Outcome<()> {
	save_sealed(&app, FAVORITES, content).await
}

/// The profile moods, which are too personal for the plain settings file.
#[tauri::command]
pub async fn moods_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, MOODS).await
}

#[tauri::command]
pub async fn moods_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, MOODS, content).await
}

/// Where the people he knows live.
#[tauri::command]
pub async fn cities_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, CITIES).await
}

#[tauri::command]
pub async fn cities_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, CITIES, content).await
}

/// The phone numbers of the people he knows.
#[tauri::command]
pub async fn phones_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, PHONES).await
}

#[tauri::command]
pub async fn phones_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, PHONES, content).await
}

/// What he knows of others that their profiles do not say.
#[tauri::command]
pub async fn details_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, DETAILS).await
}

#[tauri::command]
pub async fn details_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, DETAILS, content).await
}

/// The social accounts of the people he knows.
#[tauri::command]
pub async fn socials_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, SOCIALS).await
}

#[tauri::command]
pub async fn socials_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, SOCIALS, content).await
}

/// His saved messages: those only on this device, and copies per account.
#[tauri::command]
pub async fn phrases_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, PHRASES).await
}

#[tauri::command]
pub async fn phrases_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, PHRASES, content).await
}

/// What he left out of the lists, with names of cities.
#[tauri::command]
pub async fn filters_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, FILTERS).await
}

#[tauri::command]
pub async fn filters_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, FILTERS, content).await
}

/// His medicines, doses and tests.
#[tauri::command]
pub async fn health_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, HEALTH).await
}

#[tauri::command]
pub async fn health_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, HEALTH, content).await
}

/// The places he set his location to, by name.
#[tauri::command]
pub async fn places_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, PLACES).await
}

#[tauri::command]
pub async fn places_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, PLACES, content).await
}

#[tauri::command]
pub async fn together_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, TOGETHER).await
}

#[tauri::command]
pub async fn together_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, TOGETHER, content).await
}

/// Which albums the vault has, for the chats to show while it is locked.
#[tauri::command]
pub async fn vault_known_load(app: AppHandle) -> Outcome<Option<String>> {
	load_sealed(&app, VAULT_KNOWN).await
}

#[tauri::command]
pub async fn vault_known_save(app: AppHandle, content: String) -> Outcome<()> {
	save_sealed(&app, VAULT_KNOWN, content).await
}

/// Lets the person put a copy anywhere. False when closed.
#[tauri::command]
pub async fn archive_backup_export(
	app: AppHandle,
	id: String,
	name: String,
) -> Outcome<bool> {
	let source = Backups::of(&app)?.path(&id)?;
	export(&app, source, &name).await
}

/// Hands a file over under a name the person can read.
pub(crate) async fn export(
	app: &AppHandle,
	source: PathBuf,
	name: &str,
) -> Outcome<bool> {
	let name: String = name
		.chars()
		.filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '.' | '_'))
		.collect();
	let dir = crate::app_data::data_dir(app)?.join("export");
	remove_any(&dir)?;
	fs::create_dir_all(&dir)?;
	let named = dir.join(name.trim_start_matches('.'));
	fs::copy(&source, &named)?;
	#[cfg(target_os = "ios")]
	let exported = documents::export_file(app, named).await;
	#[cfg(not(target_os = "ios"))]
	let exported = Ok(false);
	remove_any(&dir)?;
	exported
}

/// The shared folder as this device found it.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct KnownFolder {
	name: String,
	/// What opens it again, from the system.
	bookmark: Vec<u8>,
}

fn known_folder_file<R: Runtime>(app: &AppHandle<R>) -> Outcome<PathBuf> {
	Ok(crate::app_data::data_dir(app)?.join(FOLDER))
}

impl KnownFolder {
	fn load<R: Runtime>(app: &AppHandle<R>) -> Outcome<Option<Self>> {
		let known = fs::read(known_folder_file(app)?).ok();
		Ok(known.and_then(|known| serde_json::from_slice(&known).ok()))
	}

	fn save<R: Runtime>(&self, app: &AppHandle<R>) -> Outcome<()> {
		let path = known_folder_file(app)?;
		if let Some(dir) = path.parent() {
			fs::create_dir_all(dir)?;
		}
		let known = serde_json::to_vec(self).map_err(|_| Error::Failed)?;
		Ok(fs::write(path, known)?)
	}

	#[cfg(target_os = "ios")]
	fn open<R: Runtime>(
		&self,
		app: &AppHandle<R>,
	) -> Outcome<Folder<documents::SharedFolder>> {
		let shared =
			documents::open_folder(&self.bookmark).ok_or(Error::NoFolder)?;
		if let Some(bookmark) = &shared.renewed {
			let renewed = Self {
				name: self.name.clone(),
				bookmark: bookmark.clone(),
			};
			renewed.save(app)?;
		}
		Ok(Folder {
			root: shared.path.clone(),
			reach: shared,
		})
	}

	#[cfg(not(target_os = "ios"))]
	fn open<R: Runtime>(
		&self,
		_app: &AppHandle<R>,
	) -> Outcome<Folder<folder::Direct>> {
		Err(Error::NoFolder)
	}
}

fn open_shared<R: Runtime>(app: &AppHandle<R>) -> Outcome<Folder<impl Reach>> {
	KnownFolder::load(app)?.ok_or(Error::NoFolder)?.open(app)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChosenFolder {
	name: String,
	/// Another device of this person has to let this one in first.
	needs_code: bool,
}

/// Asks for the folder. None when the person closed the sheet.
#[tauri::command]
pub async fn archive_folder_choose(
	app: AppHandle,
) -> Outcome<Option<ChosenFolder>> {
	#[cfg(target_os = "ios")]
	let picked = documents::pick_folder(&app).await?;
	#[cfg(not(target_os = "ios"))]
	let picked: Option<(Vec<u8>, String)> = None;
	let Some((bookmark, name)) = picked else {
		return Ok(None);
	};
	let files = Files::of(&app)?;
	blocking(move || {
		let known = KnownFolder { name, bookmark };
		let shared = known.open(&app)?;
		let key = archive_key()?;
		let ours = match &key {
			Some(key) => shared.belongs_to(key)?,
			// Without a key of its own it is new, or this device is.
			None => shared.belongs_to(&[0; 32])?,
		};
		if ours != Some(false) {
			shared.claim(&ensure(&files)?)?;
		}
		folder::forget_seen();
		people::forget_read();
		known.save(&app)?;
		Ok(Some(ChosenFolder {
			name: known.name,
			needs_code: ours == Some(false),
		}))
	})
	.await
}

/// Lets this device in with the recovery code or the QR code of another one.
#[tauri::command]
pub async fn archive_folder_join(app: AppHandle, code: String) -> Outcome<()> {
	let files = Files::of(&app)?;
	blocking(move || {
		let secret = Secret::from_code(&code).ok_or(Error::WrongCode)?;
		let shared = open_shared(&app)?;
		if shared.belongs_to(&secret.archive_key())? != Some(true) {
			return Err(Error::WrongCode);
		}
		folder::forget_seen();
		if files.set_up() {
			let ours = opened().or_else(|_| stored_secret())?;
			if ours.key() != secret.key() {
				change_secret(&files, &ours, &secret)?;
			}
			return remember(&secret);
		}
		if shared.has_records()? {
			return take_over(&files, &secret);
		}
		ArchiveSeedStorage::save(secret.as_bytes())?;
		remember(&secret)
	})
	.await
}

#[tauri::command]
pub async fn archive_folder_forget(app: AppHandle) -> Outcome<()> {
	folder::forget_seen();
	people::forget_read();
	Ok(remove_any(&known_folder_file(&app)?)?)
}

/// Nor do these wait in the line of the journal: iCloud can take long, and the
/// journal opens at the start of the app, just when they are read.
static SHARED_SETTINGS: Mutex<()> = Mutex::new(());

/// The app settings another device left there.
#[tauri::command]
pub async fn archive_folder_settings(
	app: AppHandle,
) -> Outcome<Option<String>> {
	in_turn(&SHARED_SETTINGS, move || {
		let shared = open_shared(&app)?;
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		shared.claim(&key)?;
		Ok(shared.settings(&key)?)
	})
	.await
}

#[tauri::command]
pub async fn archive_folder_save_settings(
	app: AppHandle,
	settings: String,
) -> Outcome<()> {
	in_turn(&SHARED_SETTINGS, move || {
		let shared = open_shared(&app)?;
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		shared.claim(&key)?;
		Ok(shared.save_settings(&key, &settings)?)
	})
	.await
}

/// The private history, only while it is open. Answers whether this device
/// has anything new.
#[tauri::command]
pub async fn archive_folder_sync(app: AppHandle, media: bool) -> Outcome<bool> {
	let files = Files::of(&app)?;
	blocking(move || {
		let secret = opened()?;
		let shared = open_shared(&app)?;
		shared.claim(&secret.archive_key())?;
		Ok(shared.sync(&files, &secret, Media::wanted(media))?)
	})
	.await
}

/// The photo vault, only while it is open. Both devices end up with the
/// secret that was in the folder first. Answers whether anything was new.
#[tauri::command]
pub async fn archive_folder_sync_vault(app: AppHandle) -> Outcome<bool> {
	let files = photo_vault::files_of(&app)?;
	blocking(move || {
		let ours = photo_vault::opened()?;
		let shared = open_shared(&app)?;
		let key = archive_key()?.ok_or(Error::OtherKey)?;
		shared.claim(&key)?;
		let shared = shared.vault();
		let secret = match shared.vault_key()? {
			Some(sealed) => vault_secret(&sealed, &key)?,
			None => {
				let sealed = seal(&key, VAULT_KEY, ours.as_bytes())?;
				shared.save_vault_key(&sealed)?;
				ours.clone()
			}
		};
		if secret.key() != ours.key() {
			photo_vault::change_secret(&files, &ours, &secret)?;
		}
		Ok(shared.sync(&files, &secret, Media::wanted(true))?)
	})
	.await
}

/// A photo or video this app has no copy of.
pub(crate) fn media_in_folder<R: Runtime>(
	app: &AppHandle<R>,
	secret: &Secret,
	id: &str,
	vault: bool,
) -> Option<grindr::Bytes> {
	if !Media::ONLY_THERE {
		return None;
	}
	let shared = open_shared(app).ok()?;
	let shared = if vault { shared.vault() } else { shared };
	shared.media(secret, id).map(grindr::Bytes::from)
}

/// What the QR code of another device says, or None when closed.
#[tauri::command]
pub async fn archive_scan(app: AppHandle) -> Outcome<Option<String>> {
	#[cfg(target_os = "ios")]
	return scanner::scan(&app).await;
	#[cfg(not(target_os = "ios"))]
	{
		let _ = app;
		Err(Error::NoCamera)
	}
}

#[cfg(test)]
mod tests;
