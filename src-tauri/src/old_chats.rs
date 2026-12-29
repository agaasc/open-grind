//! Chats of another account, brought here to read. Nothing of them is ever
//! sent anywhere, and signing out does not touch them.

use std::collections::HashSet;
use std::sync::{Mutex, PoisonError};

use grindr::Bytes;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::ipc::Response;
use tauri::{AppHandle, Runtime};

use crate::chat_cache::{ChatCache, Key};
use crate::private_history::media::content_type;
use crate::private_history::{blocking, Outcome, PrivateHistoryError as Error};
use crate::storage::{ChatCacheKeyStorage, OldChatsKeyStorage};

const DIR: &str = "old-chats";
const MEDIA_DIR: &str = "old-chat-media";
const CACHE_DIR: &str = "chat-cache";
const OWNER_RECORD: &str = "owner";

/// Whose chats they are.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Owner {
	kind: String,
	pub account: u64,
	name: String,
}

impl Owner {
	pub fn new(account: u64, name: &str) -> Self {
		Self {
			kind: OWNER_RECORD.to_owned(),
			account,
			name: name.to_owned(),
		}
	}

	pub fn to_json(&self) -> Outcome<Vec<u8>> {
		serde_json::to_vec(self).map_err(|_| Error::Failed)
	}

	pub fn from_json(json: &[u8]) -> Option<Self> {
		serde_json::from_slice(json).ok()
	}
}

/// The messages with a picture, a video or a voice that was kept.
pub fn media_ids(chat: &[u8]) -> Vec<String> {
	let Ok(chat) = serde_json::from_slice::<Value>(chat) else {
		return Vec::new();
	};
	messages_of(&chat)
		.iter()
		.filter(|message| message.get("media").is_some())
		.filter_map(|message| Some(message.get("id")?.as_str()?.to_owned()))
		.collect()
}

/// His profile photo, when it was saved with the chat.
pub fn face_id(chat: &[u8]) -> Option<String> {
	let chat = serde_json::from_slice::<Value>(chat).ok()?;
	Some(format!("face:{}", chat.get("face")?.as_str()?))
}

/// Everything that was kept with a chat. A profile photo always goes along.
pub fn kept_ids(chat: &[u8], media: bool) -> Vec<String> {
	let mut ids = if media { media_ids(chat) } else { Vec::new() };
	ids.extend(face_id(chat));
	ids
}

fn messages_of(chat: &Value) -> &[Value] {
	chat.get("messages")
		.and_then(Value::as_array)
		.map_or(&[], Vec::as_slice)
}

pub fn chat_id(record: &[u8]) -> Option<String> {
	let record = serde_json::from_slice::<Value>(record).ok()?;
	Some(record.get("id")?.as_str()?.to_owned())
}

fn is_chat(record: &[u8]) -> bool {
	serde_json::from_slice::<Value>(record)
		.is_ok_and(|record| record["kind"] == "chat")
}

/// Marks one that Grindr may not list any more, so that it is not dropped.
pub fn as_restored(chat: &[u8]) -> Outcome<Vec<u8>> {
	let mut chat: Value =
		serde_json::from_slice(chat).map_err(|_| Error::NotArchive)?;
	chat["restored"] = true.into();
	serde_json::to_vec(&chat).map_err(|_| Error::Failed)
}

/// The chats of accounts on this device, or those that were brought here.
pub struct StoredChats {
	records: ChatCache,
	media: ChatCache,
	key: Key,
}

impl StoredChats {
	pub fn of(app: &AppHandle, old: bool) -> Outcome<Self> {
		if old {
			let OldChats {
				records,
				media,
				key,
			} = OldChats::of(app)?;
			return Ok(Self {
				records,
				media,
				key,
			});
		}
		Ok(Self {
			records: ChatCache::at(app, CACHE_DIR)?,
			media: ChatCache::media(app)?,
			key: ChatCacheKeyStorage::load_or_create()?,
		})
	}

	pub fn accounts(&self) -> Outcome<Vec<u64>> {
		Ok(self.records.accounts()?)
	}

	/// The name it was brought here with, empty for one on this device.
	pub fn owner(&self, account: u64) -> String {
		self.records
			.read(account, &self.key, OWNER_RECORD)
			.and_then(|owner| Owner::from_json(&owner))
			.map_or_else(String::new, |owner| owner.name)
	}

	/// The chats, and their photos, videos and voices.
	pub fn sizes(&self) -> Outcome<(u64, u64)> {
		let (mut chats, mut media) = (0, 0);
		for account in self.accounts()? {
			chats += self.records.size(account)?;
			media += self.media.size(account)?;
		}
		Ok((chats, media))
	}

	pub fn chats(&self, account: u64) -> Outcome<Vec<Vec<u8>>> {
		let mut chats = self.records.records(account, &self.key)?;
		chats.retain(|record| is_chat(record));
		Ok(chats)
	}

	pub fn media(&self, account: u64, id: &str) -> Option<Vec<u8>> {
		self.media.read(account, &self.key, id)
	}

	/// How large one picture or video is, 0 when it is not here.
	pub fn media_size(&self, account: u64, id: &str) -> u64 {
		self.media.size_of(account, &self.key, id)
	}

	/// How much of the pictures is in the other one too.
	pub fn media_also_in(&self, other: &Self) -> Outcome<u64> {
		let theirs = other.accounts()?;
		let mut size = 0;
		for account in self.accounts()? {
			if !theirs.contains(&account) {
				continue;
			}
			let ids: HashSet<_> = self
				.chats(account)?
				.iter()
				.flat_map(|chat| kept_ids(chat, true))
				.collect();
			for id in ids {
				if other.media.has(account, &other.key, &id) {
					size += self.media.size_of(account, &self.key, &id);
				}
			}
		}
		Ok(size)
	}
}

pub struct OldChats {
	records: ChatCache,
	media: ChatCache,
	key: Key,
}

/// Belongs to the device, so signing out does not touch it.
pub(crate) fn device_key() -> Outcome<Key> {
	static ONCE: Mutex<()> = Mutex::new(());
	let _one_at_a_time = ONCE.lock().unwrap_or_else(PoisonError::into_inner);
	let known = OldChatsKeyStorage::load()?;
	if let Some(key) = known.and_then(|key| key.try_into().ok()) {
		return Ok(key);
	}
	let mut key = [0u8; 32];
	getrandom::fill(&mut key).map_err(|_| Error::Failed)?;
	OldChatsKeyStorage::save(&key)?;
	Ok(key)
}

/// What the cache notes about how much of a chat it has read.
const PROGRESS: [&str; 5] =
	["headAt", "olderKey", "complete", "syncedTo", "media"];

/// Read to its start, up to when, and whether with its pictures.
fn progress(chat: &Value) -> (bool, bool, u64) {
	let complete = chat["complete"] == true;
	(
		complete,
		complete && chat["media"]["done"] == true,
		chat["syncedTo"].as_f64().unwrap_or(0.0) as u64,
	)
}

/// All messages of both, each once, newest first. The newer copy names it.
fn merged(known: Value, incoming: Value) -> Value {
	let newest = |chat: &Value| chat["lastActivity"].as_f64().unwrap_or(0.0);
	let (older, mut newer) = if newest(&known) > newest(&incoming) {
		(incoming, known)
	} else {
		(known, incoming)
	};
	let mut messages = messages_of(&newer).to_vec();
	for message in messages_of(&older) {
		let same = messages.iter_mut().find(|m| m["id"] == message["id"]);
		match (same, message.get("media")) {
			(None, _) => messages.push(message.clone()),
			(Some(same), Some(media)) if same.get("media").is_none() => {
				same["media"] = media.clone();
			}
			_ => {}
		}
	}
	messages.sort_by(|a, b| {
		let at = |message: &Value| message["at"].as_f64().unwrap_or(0.0);
		at(b).total_cmp(&at(a))
	});
	newer["messages"] = Value::Array(messages);
	// How far it was read belongs together, and the one that got further has
	// every message of the other. Else all of it would be fetched again.
	if progress(&older) > progress(&newer) {
		for part in PROGRESS {
			match older.get(part) {
				Some(known) => newer[part] = known.clone(),
				None => drop(newer.as_object_mut().map(|to| to.remove(part))),
			}
		}
	}
	for part in ["face", "info"] {
		let lacks = newer
			.get(part)
			.is_none_or(|part| part.get("profile").is_some_and(Value::is_null));
		if let (true, Some(kept)) = (lacks, older.get(part)) {
			newer[part] = kept.clone();
		}
	}
	newer
}

impl OldChats {
	pub fn of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Self> {
		Ok(Self {
			records: ChatCache::at(app, DIR)?,
			media: ChatCache::at(app, MEDIA_DIR)?,
			key: device_key()?,
		})
	}

	/// The chats of the accounts on this device, to add to them the same way.
	pub fn cache_of<R: Runtime>(app: &AppHandle<R>) -> Outcome<Self> {
		Ok(Self {
			records: ChatCache::at(app, CACHE_DIR)?,
			media: ChatCache::media(app)?,
			key: ChatCacheKeyStorage::load_or_create()?,
		})
	}

	pub fn has(&self, account: u64, id: &str) -> bool {
		self.records.has(account, &self.key, id)
	}

	pub fn media(&self, account: u64, id: &str) -> Option<Vec<u8>> {
		self.media.read(account, &self.key, id)
	}

	/// Forgets those that the other one has with everything in them.
	pub fn forget_doubles(
		&self,
		account: u64,
		other: &Self,
		ids: &HashSet<String>,
	) -> Outcome<()> {
		for id in ids {
			let read = |chats: &Self| {
				let chat = chats.records.read(account, &chats.key, id)?;
				let parsed: Value = serde_json::from_slice(&chat).ok()?;
				let said: HashSet<String> = messages_of(&parsed)
					.iter()
					.map(|message| message["id"].to_string())
					.collect();
				Some((said, kept_ids(&chat, true)))
			};
			let (Some((ours, media)), Some((theirs, _))) =
				(read(self), read(other))
			else {
				continue;
			};
			let there = |id: &String| {
				!self.media.has(account, &self.key, id)
					|| other.media.has(account, &other.key, id)
			};
			if ours.is_subset(&theirs) && media.iter().all(there) {
				self.forget(account, id)?;
			}
		}
		Ok(())
	}

	pub fn keep_owner(&self, owner: &Owner) -> Outcome<()> {
		Ok(self.records.write(
			owner.account,
			&self.key,
			OWNER_RECORD,
			&owner.to_json()?,
		)?)
	}

	/// Adds a chat. Bringing the same one again loses nothing.
	pub fn keep(&self, account: u64, chat: &[u8]) -> Outcome<()> {
		let incoming: Value =
			serde_json::from_slice(chat).map_err(|_| Error::NotArchive)?;
		let id = incoming["id"].as_str().ok_or(Error::NotArchive)?.to_owned();
		let known = self
			.records
			.read(account, &self.key, &id)
			.and_then(|known| serde_json::from_slice(&known).ok());
		let chat = match known {
			Some(known) => merged(known, incoming),
			None => incoming,
		};
		let chat = serde_json::to_vec(&chat).map_err(|_| Error::Failed)?;
		Ok(self.records.write(account, &self.key, &id, &chat)?)
	}

	fn owner(&self, account: u64) -> Option<Owner> {
		self.records
			.read(account, &self.key, OWNER_RECORD)
			.and_then(|owner| Owner::from_json(&owner))
	}

	/// Forgets one chat with all that was kept with it.
	fn forget(&self, account: u64, id: &str) -> Outcome<()> {
		if let Some(chat) = self.records.read(account, &self.key, id) {
			for media in kept_ids(&chat, true) {
				self.media.remove(account, &self.key, &media)?;
			}
		}
		Ok(self.records.remove(account, &self.key, id)?)
	}

	pub fn has_media(&self, account: u64, id: &str) -> Outcome<bool> {
		Ok(self.media.has(account, &self.key, id))
	}

	pub fn keep_media(
		&self,
		account: u64,
		id: &str,
		content: &[u8],
	) -> Outcome<()> {
		Ok(self.media.write(account, &self.key, id, content)?)
	}

	fn json(&self) -> Outcome<Vec<u8>> {
		let mut json = vec![b'['];
		for account in self.records.accounts()? {
			let size =
				self.records.size(account)? + self.media.size(account)?;
			let mut parts: Vec<Vec<u8>> =
				self.records.records(account, &self.key)?;
			parts.push(
				format!("{{\"kind\":\"size\",\"account\":{account},\"size\":{size}}}")
					.into_bytes(),
			);
			for record in parts {
				if json.len() > 1 {
					json.extend_from_slice(b",\n");
				}
				// The chat alone does not say whose it is.
				json.extend_from_slice(
					format!("{{\"account\":{account},\"record\":").as_bytes(),
				);
				json.extend_from_slice(&record);
				json.push(b'}');
			}
		}
		json.push(b']');
		Ok(json)
	}
}

/// Everything that was brought here.
#[tauri::command]
pub async fn old_chats_load(app: AppHandle) -> Outcome<Response> {
	blocking(move || Ok(Response::new(OldChats::of(&app)?.json()?))).await
}

/// Copies the chats of another account on this device. Answers how many.
#[tauri::command]
pub async fn old_chats_take(
	app: AppHandle,
	account: u64,
	name: String,
	media: bool,
	chat: Option<String>,
) -> Outcome<usize> {
	blocking(move || {
		let stored = StoredChats::of(&app, false)?;
		let old = OldChats::of(&app)?;
		let mut chats = stored.chats(account)?;
		if let Some(only) = &chat {
			chats.retain(|record| {
				chat_id(record).as_deref() == Some(only.as_str())
			});
		}
		for chat in &chats {
			for id in kept_ids(chat, media) {
				if old.has_media(account, &id)? {
					continue;
				}
				if let Some(content) = stored.media(account, &id) {
					old.keep_media(account, &id, &content)?;
				}
			}
			old.keep(account, chat)?;
		}
		// One chat may come without the name, which must not take it away.
		if !chats.is_empty()
			&& (!name.is_empty() || old.owner(account).is_none())
		{
			old.keep_owner(&Owner::new(account, &name))?;
		}
		Ok(chats.len())
	})
	.await
}

/// A chat that was brought here, for the cache of its own account.
#[derive(Debug, Serialize)]
pub struct Kept {
	chat: Value,
	/// The pictures, videos and voices of it that the cache has now.
	media: Vec<String>,
}

/// Gives the cache what is here already, so it need not be fetched again.
fn hand_over(
	old: &OldChats,
	cache: &StoredChats,
	account: u64,
	id: &str,
	media: bool,
) -> Outcome<Option<Kept>> {
	let Some(chat) = old.records.read(account, &old.key, id) else {
		return Ok(None);
	};
	let mut handed = Vec::new();
	for id in kept_ids(&chat, media) {
		if !cache.media.has(account, &cache.key, &id) {
			let Some(content) = old.media.read(account, &old.key, &id) else {
				continue;
			};
			cache.media.write(account, &cache.key, &id, &content)?;
		}
		handed.push(id);
	}
	let chat = serde_json::from_slice(&chat).map_err(|_| Error::Failed)?;
	Ok(Some(Kept {
		chat,
		media: handed,
	}))
}

#[tauri::command]
pub async fn old_chats_hand_over(
	app: AppHandle,
	account: u64,
	chat: String,
	media: bool,
) -> Outcome<Option<Kept>> {
	blocking(move || {
		let old = OldChats::of(&app)?;
		let cache = StoredChats::of(&app, false)?;
		hand_over(&old, &cache, account, &chat, media)
	})
	.await
}

#[tauri::command]
pub async fn old_chats_forget(
	app: AppHandle,
	account: u64,
	chat: Option<String>,
) -> Outcome<()> {
	blocking(move || {
		let old = OldChats::of(&app)?;
		if let Some(id) = &chat {
			return old.forget(account, id);
		}
		old.media.clear(account)?;
		Ok(old.records.clear(account)?)
	})
	.await
}

fn sound_or_picture(bytes: &[u8]) -> &'static str {
	match bytes {
		[_, _, _, _, b'f', b't', b'y', b'p', b'M', b'4', b'A', ..] => {
			"audio/mp4"
		}
		[b'I', b'D', b'3', ..] | [0xFF, 0xF1 | 0xF3 | 0xF9 | 0xFB, ..] => {
			"audio/mpeg"
		}
		_ => content_type(bytes),
	}
}

/// What the page asks for by its link: the account, a dash and the message.
pub(crate) async fn read<R: Runtime>(
	app: &AppHandle<R>,
	link: String,
) -> Option<(&'static str, Bytes)> {
	let app = app.clone();
	tauri::async_runtime::spawn_blocking(move || {
		// The page writes every colon of a message id as its code.
		let link = link.replace("%3A", ":");
		let (account, id) = link.split_once('-')?;
		let old = OldChats::of(&app).ok()?;
		let bytes = old.media.read(account.parse().ok()?, &old.key, id)?;
		Some((sound_or_picture(&bytes), Bytes::from(bytes)))
	})
	.await
	.ok()?
}

#[cfg(test)]
pub(crate) mod tests {
	use serde_json::json;

	use super::*;

	pub(crate) fn stored(dir: &std::path::Path, key: Key) -> StoredChats {
		StoredChats {
			records: ChatCache::in_dir(dir.join("records")),
			media: ChatCache::in_dir(dir.join("media")),
			key,
		}
	}

	pub(crate) fn old(dir: &std::path::Path, key: Key) -> OldChats {
		OldChats {
			records: ChatCache::in_dir(dir.join("records")),
			media: ChatCache::in_dir(dir.join("media")),
			key,
		}
	}

	pub(crate) fn chat(last: u64, messages: Value) -> Value {
		json!({
			"kind": "chat", "id": "1:2", "name": format!("at {last}"),
			"lastActivity": last, "messages": messages,
		})
	}

	#[test]
	fn the_cache_takes_over_what_a_backup_brought() {
		let dir = crate::scratch_dir::ScratchDir::new();
		let here = old(&dir.join("old"), [1; 32]);
		let cache = stored(&dir.join("cache"), [2; 32]);
		let mut brought = chat(
			9,
			json!([
				{ "id": "a", "at": 9, "media": { "type": "photo" } },
				{ "id": "b", "at": 8, "media": { "type": "photo" } },
				{ "id": "c", "at": 7 },
			]),
		);
		brought["face"] = json!("f");
		here.keep(1, &serde_json::to_vec(&brought).unwrap())
			.unwrap();
		here.keep_media(1, "a", b"picture").unwrap();
		here.keep_media(1, "face:f", b"face").unwrap();

		let kept = hand_over(&here, &cache, 1, "1:2", true).unwrap().unwrap();
		assert_eq!(kept.chat["messages"].as_array().unwrap().len(), 3);
		// The backup came without the picture of the second one.
		assert_eq!(kept.media, ["a", "face:f"]);
		assert_eq!(cache.media(1, "a").unwrap(), b"picture");
		assert!(cache.media(1, "b").is_none());
		// It stays here as well.
		assert!(here.has_media(1, "a").unwrap());

		let words = hand_over(&here, &cache, 1, "1:2", false).unwrap().unwrap();
		assert_eq!(words.media, ["face:f"]);
		assert!(hand_over(&here, &cache, 1, "1:3", true).unwrap().is_none());
		assert!(hand_over(&here, &cache, 5, "1:2", true).unwrap().is_none());
	}

	#[test]
	fn bringing_a_chat_again_keeps_every_message_once() {
		let mut known = chat(
			5,
			json!([
				{"id": "b", "at": 5, "media": {"type": "photo"}},
				{"id": "a", "at": 1},
			]),
		);
		known["face"] = json!("abc");
		known["info"] = json!({"at": 1, "profile": {"age": 30}});
		let incoming =
			chat(9, json!([{"id": "c", "at": 9}, {"id": "b", "at": 5}]));
		let mut gone = incoming.clone();
		gone["info"] = json!({"at": 2, "profile": null});
		let after = merged(known.clone(), gone);
		assert_eq!(after["info"]["profile"]["age"], 30);
		for both in [
			merged(known.clone(), incoming.clone()),
			merged(incoming, known),
		] {
			let ids: Vec<_> =
				messages_of(&both).iter().map(|m| m["id"].clone()).collect();
			assert_eq!(ids, ["c", "b", "a"]);
			assert_eq!(both["name"], "at 9");
			assert_eq!(messages_of(&both)[1]["media"]["type"], "photo");
			assert_eq!(both["face"], "abc");
			assert_eq!(both["info"]["profile"]["age"], 30);
		}
	}

	#[test]
	fn an_older_copy_does_not_undo_how_far_a_chat_was_read() {
		let mut read = chat(5, json!([{"id": "a", "at": 5}]));
		for (part, value) in [
			("headAt", json!(5)),
			("olderKey", json!("a")),
			("complete", json!(true)),
			("syncedTo", json!(5)),
			("media", json!({"done": true, "missed": 0, "tries": 1})),
		] {
			read[part] = value;
		}
		// Copied at the same last message, before pictures were saved.
		let mut copy = read.clone();
		copy.as_object_mut().unwrap().remove("media");
		let mut half = read.clone();
		half["complete"] = json!(false);
		half["syncedTo"] = json!(0);
		for other in [copy, half] {
			for both in [
				merged(read.clone(), other.clone()),
				merged(other, read.clone()),
			] {
				for part in PROGRESS {
					assert_eq!(both[part], read[part], "{part}");
				}
			}
		}
	}

	#[test]
	fn pictures_in_both_places_count_once() {
		let dir = crate::scratch_dir::ScratchDir::new();
		let here = old(&dir.join("old"), [1; 32]);
		let cache = old(&dir.join("cache"), [2; 32]);
		let both = chat(
			9,
			json!([
				{ "id": "a", "at": 9, "media": { "type": "photo" } },
				{ "id": "b", "at": 8, "media": { "type": "photo" } },
			]),
		);
		here.keep(1, both.to_string().as_bytes()).unwrap();
		here.keep_media(1, "a", b"picture").unwrap();
		here.keep_media(1, "b", b"only here").unwrap();
		cache.keep(1, both.to_string().as_bytes()).unwrap();
		cache.keep_media(1, "a", b"picture").unwrap();
		let here = stored(&dir.join("old"), [1; 32]);
		let cache = stored(&dir.join("cache"), [2; 32]);
		assert_eq!(
			here.media_also_in(&cache).unwrap(),
			here.media.size_of(1, &here.key, "a")
		);
	}

	#[test]
	fn only_messages_with_a_kept_picture_are_looked_for() {
		let chat = chat(
			1,
			json!([{"id": "a", "media": {"type": "photo"}}, {"id": "b"}]),
		);
		assert_eq!(media_ids(chat.to_string().as_bytes()), ["a"]);
		assert!(media_ids(b"half").is_empty());
		let faced = br#"{"kind":"chat","face":"abc","messages":[]}"#;
		assert_eq!(kept_ids(faced, false), ["face:abc"]);
		assert!(kept_ids(b"half", true).is_empty());
		assert!(is_chat(chat.to_string().as_bytes()));
		assert!(!is_chat(b"{\"kind\":\"state\"}"));
	}

	#[test]
	fn a_voice_message_is_known_by_its_first_bytes() {
		assert_eq!(sound_or_picture(b"\0\0\0\x18ftypM4A "), "audio/mp4");
		assert_eq!(sound_or_picture(b"ID3\x04"), "audio/mpeg");
		assert_eq!(sound_or_picture(b"\xFF\xD8\xFF"), "image/jpeg");
	}

	#[test]
	fn one_chat_is_forgotten_and_the_others_stay() {
		let dir = crate::scratch_dir::ScratchDir::new();
		let old = old(&dir, [1; 32]);
		for id in ["a", "b"] {
			let message = format!("7:{id}");
			let mut one = chat(
				1,
				json!([{"id": message, "at": 1, "media": {"type": "photo"}}]),
			);
			one["id"] = id.into();
			assert_eq!(
				chat_id(one.to_string().as_bytes()).as_deref(),
				Some(id)
			);
			old.keep(7, one.to_string().as_bytes()).unwrap();
			old.keep_media(7, &message, b"photo").unwrap();
		}
		old.keep_owner(&Owner::new(7, "Me")).unwrap();
		old.forget(7, "a").unwrap();
		old.forget(7, "never").unwrap();
		assert!(!old.has_media(7, "7:a").unwrap());
		assert!(old.has_media(7, "7:b").unwrap());
		assert_eq!(stored(&dir, [1; 32]).chats(7).unwrap().len(), 1);
		assert_eq!(old.owner(7), Some(Owner::new(7, "Me")));
	}
}
