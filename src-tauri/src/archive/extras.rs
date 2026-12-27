//! What the person can leave out of a backup, or take along: chats that were
//! saved on this device, and saved profiles.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::bundle::{Bundle, Writer};
use super::{add_chats, read_chats_of, sealed_part, Taken, To, CHATS_FROM};
use crate::chat_cache::{record_file, seal, Key};
use crate::old_chats::{OldChats, Owner, StoredChats};
use crate::private_history::{Outcome, PrivateHistoryError as Error};
use crate::saved_profiles::SavedProfiles;

const PROFILES: &str = "profiles";
/// Marks the chats of an account that was on the device itself.
const OWN: &str = "own";
const PROFILE_PHOTOS: &str = "profile-photos";

/// What goes into the backup.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Chosen {
	pub chats: bool,
	pub chat_media: bool,
	pub old_chats: bool,
	pub profiles: bool,
	/// The names of the accounts on this device, for reading them elsewhere.
	pub names: Vec<(u64, String)>,
}

/// How much each of them adds, in bytes.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sizes {
	pub chats: u64,
	pub chat_media: u64,
	pub old_chats: u64,
	pub profiles: u64,
	pub vault: u64,
}

pub struct Stores {
	pub chats: StoredChats,
	pub old: StoredChats,
	pub profiles: SavedProfiles,
}

/// Each account has a number of its own in the backup, so that its parts tell
/// nobody whose they are.
fn prefix(index: usize) -> String {
	format!("{index}:")
}

pub fn add(
	writer: &mut Writer,
	key: &Key,
	stores: &Stores,
	chosen: &Chosen,
) -> Outcome<()> {
	let mut index = 0;
	let mut added = HashSet::new();
	let mut add_accounts = |chats: &StoredChats,
	                        media: bool,
	                        own: bool|
	 -> Outcome<()> {
		for account in chats.accounts()? {
			if chats.chats(account)?.is_empty() {
				continue;
			}
			let named = chosen.names.iter().find(|(id, _)| *id == account);
			let owner = match named {
				Some((_, name)) => name.clone(),
				None => chats.owner(account),
			};
			let prefix = prefix(index);
			let from = Owner::new(account, &owner);
			add_chats(writer, key, chats, &from, media, &prefix, &mut added)?;
			if own {
				let part = format!("{prefix}{OWN}");
				writer.add(&part, &seal(key, &part, b"own")?)?;
			}
			index += 1;
		}
		Ok(())
	};
	if chosen.chats {
		add_accounts(&stores.chats, chosen.chat_media, true)?;
	}
	if chosen.old_chats {
		add_accounts(&stores.old, true, false)?;
	}
	if chosen.profiles {
		add_profiles(writer, key, &stores.profiles)?;
	}
	Ok(())
}

fn kept(profile: &Value) -> Vec<String> {
	profile["kept"]
		.as_array()
		.into_iter()
		.flatten()
		.filter_map(|id| Some(id.as_str()?.to_owned()))
		.collect()
}

fn add_profiles(
	writer: &mut Writer,
	key: &Key,
	saved: &SavedProfiles,
) -> Outcome<()> {
	let mut index = 0;
	let mut added = HashSet::new();
	for record in saved.records()? {
		let Ok(profile) = serde_json::from_slice::<Value>(&record) else {
			continue;
		};
		// Who was in Browse last means nothing on another day.
		if profile["kind"] != "profile" {
			continue;
		}
		for id in kept(&profile) {
			let part = format!("{PROFILE_PHOTOS}/{}", record_file(key, &id));
			if let (true, Some(photo)) =
				(added.insert(id.clone()), saved.photo(&id))
			{
				writer.add(&part, &seal(key, &part, &photo)?)?;
			}
		}
		let part = format!("{PROFILES}/{index}");
		writer.add(&part, &seal(key, &part, &record)?)?;
		index += 1;
	}
	Ok(())
}

/// Where the chats of a backup go.
pub struct Places<'a> {
	/// Those to read only.
	pub old: &'a OldChats,
	/// Those of the accounts on this device.
	pub cache: &'a OldChats,
	pub accounts: Vec<u64>,
	/// The one in use.
	pub current: Option<u64>,
}

/// Puts the chats where they were: those of an account that is on this device
/// to its own, those that had been brought from elsewhere to the others.
pub fn restore_chats(
	bundle: &mut Bundle,
	key: &Key,
	places: &Places,
) -> Outcome<Taken> {
	let mut sections = Vec::new();
	for index in 0.. {
		let prefix = prefix(index);
		let part = format!("{prefix}{CHATS_FROM}");
		if bundle.part(&part)?.is_none() {
			break;
		}
		let from = sealed_part(bundle, key, &part)?
			.and_then(|from| Owner::from_json(&from))
			.ok_or(Error::NotArchive)?;
		let own = bundle.part(&format!("{prefix}{OWN}"))?.is_some();
		sections.push((prefix, from.account, own));
	}
	// A backup of an older version does not say it, but had them first.
	if !sections.iter().any(|(_, _, own)| *own) {
		let mut seen = HashSet::new();
		for (_, account, own) in &mut sections {
			*own = seen.insert(*account);
		}
	}
	let mut all = Taken::default();
	let (mut ours, mut theirs) = (HashSet::new(), HashSet::new());
	for (prefix, account, own) in sections {
		let to_cache = own && places.accounts.contains(&account);
		let to = if to_cache {
			To::Cache(places.cache)
		} else {
			To::Old(places.old, places.cache)
		};
		let (taken, ids) = read_chats_of(bundle, key, &to, &prefix)?;
		all.chats += taken.chats;
		all.media += taken.media;
		all.missing += taken.missing;
		if Some(account) == places.current {
			let read = if to_cache { &mut ours } else { &mut theirs };
			read.extend(ids);
		}
	}
	// An older version put them all with the others when it restored.
	if let Some(account) = places.current {
		let doubles = ours.difference(&theirs).cloned().collect();
		places.old.forget_doubles(account, places.cache, &doubles)?;
	}
	Ok(all)
}

/// Adds the profiles, the one that was seen later wins. Answers how many.
pub fn restore_profiles(
	bundle: &mut Bundle,
	key: &Key,
	saved: &SavedProfiles,
) -> Outcome<usize> {
	let mut taken = 0;
	for index in 0.. {
		let Some(record) =
			sealed_part(bundle, key, &format!("{PROFILES}/{index}"))?
		else {
			break;
		};
		let theirs: Value =
			serde_json::from_slice(&record).map_err(|_| Error::NotArchive)?;
		let id = theirs["id"].as_u64().ok_or(Error::NotArchive)?;
		let id = format!("p{id}");
		let ours = saved
			.record(&id)
			.and_then(|ours| serde_json::from_slice::<Value>(&ours).ok());
		let seen = |profile: &Value| profile["seenAt"].as_u64().unwrap_or(0);
		if ours.is_some_and(|ours| seen(&ours) >= seen(&theirs)) {
			continue;
		}
		for photo in kept(&theirs) {
			if saved.has_photo(&photo) {
				continue;
			}
			let part = format!("{PROFILE_PHOTOS}/{}", record_file(key, &photo));
			if let Some(content) = sealed_part(bundle, key, &part)? {
				saved.keep_photo(&photo, &content)?;
			}
		}
		saved.write(&id, &record)?;
		taken += 1;
	}
	Ok(taken)
}
