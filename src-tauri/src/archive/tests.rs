use super::*;
use crate::old_chats::tests::{chat, old, stored};
use crate::private_history::tests::{files, secret};
use crate::scratch_dir::ScratchDir;
use crate::storage::test_support::with_file_store;

const RECORD: &str = "{\"kind\":\"person\",\"id\":\"x\",\"updatedAt\":5}";

fn backup(dir: &ScratchDir, files: &Files, by: u8) -> PathBuf {
	let path = dir.join("backup");
	let key = secret(by).archive_key();
	write_backup(
		&path,
		files,
		&key,
		Some("{\"units\":1}"),
		Records::WithMedia(None),
		None,
		None,
	)
	.unwrap();
	path
}

#[test]
fn a_backup_opens_with_its_code_only_and_brings_everything_back() {
	let (_a, there) = files();
	there.start(&secret(1)).unwrap();
	there
		.write(&secret(1), "person:x", RECORD.as_bytes())
		.unwrap();
	let dir = ScratchDir::new();
	let path = backup(&dir, &there, 1);
	let mut bundle = open_bundle(&path).unwrap();
	assert!(proves(&mut bundle, &secret(1).archive_key()).unwrap());
	assert!(!proves(&mut bundle, &secret(2).archive_key()).unwrap());
	assert_eq!(
		settings_in(&mut bundle, &secret(1).archive_key()).unwrap(),
		Some("{\"units\":1}".to_owned())
	);

	let (_b, here) = files();
	here.start(&secret(2)).unwrap();
	assert!(here
		.merge_from(&secret(2), &mut bundle, &secret(1), true)
		.unwrap());
	let records = here.load(&secret(2)).unwrap();
	assert_eq!(records, format!("[{RECORD}]").as_bytes());
}

#[test]
fn a_backup_tells_nothing_but_its_date() {
	let (_a, there) = files();
	there.start(&secret(1)).unwrap();
	there
		.write(&secret(1), "person:x", RECORD.as_bytes())
		.unwrap();
	let dir = ScratchDir::new();
	let bytes = fs::read(backup(&dir, &there, 1)).unwrap();
	for word in ["person", "units", &secret(1).code()] {
		let found = bytes
			.windows(word.len())
			.any(|part| part == word.as_bytes());
		assert!(!found, "{word}");
	}
}

#[test]
fn the_key_kept_without_face_id_opens_no_record() {
	let secret = secret(1);
	let key = secret.archive_key();
	assert_ne!(key, secret.key());
	let name = secret.name_of("person:x");
	let sealed = seal(&secret.key(), &name, RECORD.as_bytes()).unwrap();
	assert!(open(&key, &name, &sealed).is_none());
}

#[test]
fn a_backup_id_never_leaves_its_folder() {
	let backups = Backups {
		root: PathBuf::from("/x"),
	};
	assert!(backups.path("../a").is_err());
	assert!(backups.path("").is_err());
	assert!(backups.path("ab-12").is_ok());
}

#[test]
fn a_file_of_favorites_is_told_from_a_backup() {
	let dir = ScratchDir::new();
	let path = dir.join("favorites");
	let key = secret(1).archive_key();
	let mut writer = Writer::create(&path).unwrap();
	add_head(&mut writer, &key).unwrap();
	let sealed = seal(&key, FAVORITES, b"[7]").unwrap();
	writer.add(FAVORITES, &sealed).unwrap();
	writer.finish().unwrap();
	let mut bundle = open_bundle(&path).unwrap();
	assert!(bundle.part(FAVORITES).unwrap().is_some());
	assert!(!fs::read(&path)
		.unwrap()
		.windows(3)
		.any(|part| part == b"[7]"));
	let (_a, there) = files();
	let mut other = open_bundle(&backup(&dir, &there, 1)).unwrap();
	assert!(other.part(FAVORITES).unwrap().is_none());
}

#[test]
fn the_photo_vault_travels_with_a_backup_under_its_own_secret() {
	let (_a, history) = files();
	history.start(&secret(1)).unwrap();
	let (_b, theirs) = files();
	theirs.start(&secret(3)).unwrap();
	let photo = "{\"kind\":\"photo\",\"id\":\"p\",\"updatedAt\":5,\"media\":[{\"id\":\"p\"}]}";
	theirs
		.write(&secret(3), "photo:p", photo.as_bytes())
		.unwrap();
	theirs
		.write_media(&secret(3), "p", b"\xFF\xD8photo")
		.unwrap();
	let vault = Vault {
		files: theirs,
		secret: secret(3),
		elsewhere: None,
	};
	let dir = ScratchDir::new();
	let path = dir.join("backup");
	let key = secret(1).archive_key();
	write_backup(
		&path,
		&history,
		&key,
		None,
		Records::WithMedia(None),
		Some(&vault),
		None,
	)
	.unwrap();

	let mut bundle = open_bundle(&path).unwrap();
	assert_eq!(bundle.size_of(RECORDS_DIR), 0);
	let sealed = bundle.part(VAULT_KEY).unwrap().unwrap();
	assert!(vault_secret(&sealed, &secret(2).archive_key()).is_err());
	let found = vault_secret(&sealed, &key).unwrap();
	let (_c, here) = files();
	here.start(&secret(4)).unwrap();
	assert!(here
		.merge_from(&secret(4), &mut VaultParts(&mut bundle), &found, true)
		.unwrap());
	assert_eq!(
		here.load(&secret(4)).unwrap(),
		format!("[{photo}]").as_bytes()
	);
	let photo = here.read_media(&secret(4), "p").unwrap();
	assert_eq!(photo.as_ref(), b"\xFF\xD8photo");
}

#[test]
fn chats_are_read_in_a_fresh_installation_with_the_code_alone() {
	const ACCOUNT: u64 = 7;
	let dir = ScratchDir::new();
	let there = old(&dir.join("there"), [1; 32]);
	let messages = serde_json::json!([
		{"id": "7:b", "at": 2, "text": "salut", "media": {"type": "photo"}},
		{"id": "7:a", "at": 1, "text": "bonjour"},
	]);
	let mut one = chat(2, messages);
	one["face"] = "abc".into();
	let one = one.to_string();
	there.keep(ACCOUNT, one.as_bytes()).unwrap();
	there.keep_media(ACCOUNT, "7:b", b"\xFF\xD8photo").unwrap();
	there
		.keep_media(ACCOUNT, "face:abc", b"\xFF\xD8face")
		.unwrap();
	let from = stored(&dir.join("there"), [1; 32]);
	let path = dir.join("chats");
	let key = secret(1).archive_key();
	write_chats(&path, &key, &from, ACCOUNT, "Andreas", true).unwrap();
	let bytes = fs::read(&path).unwrap();
	for word in ["salut", "Andreas", "photo"] {
		assert!(!bytes.windows(word.len()).any(|at| at == word.as_bytes()));
	}

	let here = old(&dir.join("here"), [9; 32]);
	let mut bundle = open_bundle(&path).unwrap();
	let wrong = key_of(&mut bundle, Some(&secret(2).code()));
	assert!(matches!(wrong, Err(Error::WrongCode)));
	let key = key_of(&mut bundle, Some(&secret(1).code())).unwrap();
	// Importing twice adds nothing twice.
	for _ in 0..2 {
		assert_eq!(read_chats(&mut bundle, &key, &here).unwrap().chats, 1);
	}
	let kept = stored(&dir.join("here"), [9; 32]);
	let chats = kept.chats(ACCOUNT).unwrap();
	assert_eq!(chats.len(), 1);
	let read: serde_json::Value = serde_json::from_slice(&chats[0]).unwrap();
	assert_eq!(read["messages"].as_array().unwrap().len(), 2);
	assert_eq!(read["messages"][0]["text"], "salut");
	assert_eq!(
		kept.media(ACCOUNT, "7:b").unwrap(),
		b"\xFF\xD8photo".to_vec()
	);
	let face = b"\xFF\xD8face".to_vec();
	assert_eq!(kept.media(ACCOUNT, "face:abc").unwrap(), face);

	// His profile photo comes along even without the photos of the chat.
	write_chats(&path, &key, &from, ACCOUNT, "Andreas", false).unwrap();
	let last = old(&dir.join("last"), [8; 32]);
	let mut bundle = open_bundle(&path).unwrap();
	read_chats(&mut bundle, &key, &last).unwrap();
	assert!(last.has_media(ACCOUNT, "face:abc").unwrap());
	assert!(!last.has_media(ACCOUNT, "7:b").unwrap());
}

#[test]
fn a_backup_opens_in_a_fresh_installation_with_the_code_alone() {
	with_file_store(|_| fresh_installation());
}

fn fresh_installation() {
	let (_a, there) = files();
	there.start(&secret(1)).unwrap();
	there
		.write(&secret(1), "person:x", RECORD.as_bytes())
		.unwrap();
	let dir = ScratchDir::new();
	let path = backup(&dir, &there, 1);

	// Nothing is set up here, as after installing with another app id.
	let (_b, here) = files();
	assert!(!here.set_up());
	let mut bundle = open_bundle(&path).unwrap();
	let code = secret(1).code();
	let wrong = restore(&here, &mut bundle, Some(&secret(2).code()), true);
	assert!(matches!(wrong, Err(Error::WrongCode)));
	assert!(!here.set_up());
	let restored = restore(&here, &mut bundle, Some(&code), true).unwrap();
	assert_eq!(restored.settings.as_deref(), Some("{\"units\":1}"));
	assert!(restored.records);
	assert!(here.set_up());
}

#[test]
fn a_backup_holds_the_chats_and_profiles_that_were_chosen() {
	const ACCOUNT: u64 = 7;
	let dir = ScratchDir::new();
	let (_a, history) = files();
	let cache = old(&dir.join("cache"), [1; 32]);
	let mut one = chat(
		1,
		serde_json::json!([
			{"id": "7:a", "at": 1, "text": "bonjour", "media": {"type": "photo"}},
		]),
	);
	one["face"] = "abc".into();
	cache.keep(ACCOUNT, one.to_string().as_bytes()).unwrap();
	cache.keep_media(ACCOUNT, "7:a", b"\xFF\xD8photo").unwrap();
	let other = old(&dir.join("other"), [2; 32]);
	let before = old_chats::Owner::new(9, "Before");
	other.keep_owner(&before).unwrap();
	let two = chat(
		2,
		serde_json::json!([{"id": "9:b", "at": 2, "text": "hej"}]),
	);
	other.keep(9, two.to_string().as_bytes()).unwrap();
	let profiles = SavedProfiles::in_dir(&dir.join("there"), [3; 32]);
	let record = |seen: u64, name: &str| {
		serde_json::json!({
			"kind": "profile", "id": 5, "name": name, "seenAt": seen,
			"kept": ["small-x"],
		})
		.to_string()
	};
	profiles
		.write("p5", record(10, "Later").as_bytes())
		.unwrap();
	profiles.write("grid7", b"{\"kind\":\"grid\"}").unwrap();
	profiles.keep_photo("small-x", b"\xFF\xD8small").unwrap();
	let stores = Stores {
		chats: stored(&dir.join("cache"), [1; 32]),
		old: stored(&dir.join("other"), [2; 32]),
		profiles,
	};
	let key = secret(1).archive_key();
	let path = dir.join("backup");
	let write = |chosen: &Chosen| {
		let extras = Some((&stores, chosen));
		write_backup(&path, &history, &key, None, Records::Alone, None, extras)
			.unwrap();
		open_bundle(&path).unwrap()
	};

	let nothing = &mut write(&Chosen::default());
	let empty = old(&dir.join("empty"), [4; 32]);
	let none = extras::restore_chats(nothing, &key, &reading(&empty)).unwrap();
	assert_eq!(none, Taken::default());

	let all = &mut write(&Chosen {
		chats: true,
		chat_media: true,
		old_chats: true,
		profiles: true,
		names: vec![(ACCOUNT, "Now".to_owned())],
	});
	let bytes = fs::read(&path).unwrap();
	for word in ["bonjour", "Before", "Now", "Later", "small", "photo\0"] {
		assert!(!bytes.windows(word.len()).any(|at| at == word.as_bytes()));
	}
	// It is a backup, not a file of chats.
	assert!(all.part(CHATS_FROM).unwrap().is_none());
	let here = old(&dir.join("here"), [5; 32]);
	for _ in 0..2 {
		let taken = extras::restore_chats(all, &key, &reading(&here)).unwrap();
		let expected = Taken {
			chats: 2,
			media: 1,
			missing: 0,
		};
		assert_eq!(taken, expected);
	}
	let kept = stored(&dir.join("here"), [5; 32]);
	assert_eq!(kept.owner(ACCOUNT), "Now");
	assert_eq!(kept.owner(9), "Before");
	assert_eq!(kept.chats(ACCOUNT).unwrap().len(), 1);
	assert!(kept.media(ACCOUNT, "7:a").is_some());

	let saved = SavedProfiles::in_dir(&dir.join("saved"), [6; 32]);
	saved.write("p5", record(3, "Earlier").as_bytes()).unwrap();
	assert_eq!(extras::restore_profiles(all, &key, &saved).unwrap(), 1);
	assert_eq!(saved.record("p5").unwrap(), record(10, "Later").as_bytes());
	assert!(saved.has_photo("small-x"));
	// The same again, or an older one, changes nothing.
	assert_eq!(extras::restore_profiles(all, &key, &saved).unwrap(), 0);
}

/// A device where nobody is signed in.
fn reading(old: &OldChats) -> extras::Places<'_> {
	extras::Places {
		old,
		cache: old,
		accounts: Vec::new(),
		current: None,
	}
}

type Everything = Vec<(u64, String, serde_json::Value, Vec<Vec<u8>>)>;

/// Every chat of every account with every picture, to compare two devices.
fn everything(chats: &StoredChats) -> Everything {
	let mut all = Vec::new();
	for account in chats.accounts().unwrap() {
		for chat in chats.chats(account).unwrap() {
			let mut media = Vec::new();
			for id in old_chats::kept_ids(&chat, true) {
				media.push(chats.media(account, &id).expect("a picture"));
			}
			let mut chat: serde_json::Value =
				serde_json::from_slice(&chat).unwrap();
			chat.as_object_mut().unwrap().remove("restored");
			let id = chat["id"].as_str().unwrap().to_owned();
			all.push((account, id, chat, media));
		}
	}
	all.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
	all
}

/// A chat with a photo and a face, read to its start.
fn whole_chat(store: &OldChats, account: u64, n: u64) {
	let mut one = chat(
		n,
		serde_json::json!([
			{"id": format!("{account}:{n}a"), "at": n, "text": "salut"},
			{"id": format!("{account}:{n}b"), "at": n, "media": {"type": "photo"}},
		]),
	);
	one["id"] = format!("{account}:{n}").into();
	one["face"] = format!("{account}f{n}").into();
	one["complete"] = true.into();
	one["syncedTo"] = n.into();
	one["media"] = serde_json::json!({"done": true, "missed": 0, "tries": 1});
	store.keep(account, one.to_string().as_bytes()).unwrap();
	for id in [format!("{account}:{n}b"), format!("face:{account}f{n}")] {
		store.keep_media(account, &id, id.as_bytes()).unwrap();
	}
}

/// The phone has its own chats, those of a second account that is signed in,
/// and chats that were imported, some of them of its own account.
#[test]
fn the_other_device_has_everything_in_the_same_place() {
	const OWN: u64 = 7;
	const SECOND: u64 = 8;
	const IMPORTED: u64 = 9;
	for older_version in [false, true] {
		let dir = ScratchDir::new();
		let (_a, history) = files();
		let cache = old(&dir.join("a-cache"), [1; 32]);
		let copies = old(&dir.join("a-old"), [2; 32]);
		for n in 1..=30 {
			whole_chat(&cache, OWN, n);
			whole_chat(&cache, SECOND, n);
			whole_chat(&copies, IMPORTED, n);
		}
		for n in 1..=5 {
			whole_chat(&copies, OWN, n);
		}
		let stores = Stores {
			chats: stored(&dir.join("a-cache"), [1; 32]),
			old: stored(&dir.join("a-old"), [2; 32]),
			profiles: SavedProfiles::in_dir(&dir.join("profiles"), [3; 32]),
		};
		let key = secret(1).archive_key();
		let path = dir.join("backup");
		if older_version {
			// It did not mark them and saved every picture for each place.
			let mut writer = Writer::create(&path).unwrap();
			for (index, (from, account)) in [
				(&stores.chats, OWN),
				(&stores.chats, SECOND),
				(&stores.old, OWN),
				(&stores.old, IMPORTED),
			]
			.into_iter()
			.enumerate()
			{
				let me = old_chats::Owner::new(account, "");
				let prefix = format!("{index}:");
				let added = &mut HashSet::new();
				add_chats(&mut writer, &key, from, &me, true, &prefix, added)
					.unwrap();
			}
			writer.finish().unwrap();
		} else {
			let chosen = Chosen {
				chats: true,
				chat_media: true,
				old_chats: true,
				..Chosen::default()
			};
			let extras = Some((&stores, &chosen));
			write_backup(
				&path,
				&history,
				&key,
				None,
				Records::Alone,
				None,
				extras,
			)
			.unwrap();
		}

		let there = old(&dir.join("b-cache"), [4; 32]);
		let there_old = old(&dir.join("b-old"), [5; 32]);
		// What an earlier restore put in the wrong place.
		for n in 1..=30 {
			whole_chat(&there_old, OWN, n);
		}
		// One that only this device has stays.
		whole_chat(&there_old, OWN, 99);
		let places = extras::Places {
			old: &there_old,
			cache: &there,
			accounts: vec![SECOND, OWN],
			current: Some(OWN),
		};
		let mut bundle = open_bundle(&path).unwrap();
		for _ in 0..2 {
			let taken =
				extras::restore_chats(&mut bundle, &key, &places).unwrap();
			assert_eq!((taken.chats, taken.missing), (95, 0));
		}
		let own = everything(&stored(&dir.join("b-cache"), [4; 32]));
		assert_eq!(own.len(), 60);
		assert!(own == everything(&stores.chats), "{older_version}");
		let mut others = everything(&stored(&dir.join("b-old"), [5; 32]));
		others.retain(|(_, id, ..)| id != "7:99");
		assert_eq!(others.len(), 35);
		assert!(others == everything(&stores.old), "{older_version}");
		assert!(there_old.has(OWN, "7:99"));

		// Signed in to another account, they are all there to read.
		let elsewhere = old(&dir.join("c-old"), [6; 32]);
		extras::restore_chats(&mut bundle, &key, &reading(&elsewhere)).unwrap();
		let read = everything(&stored(&dir.join("c-old"), [6; 32]));
		assert_eq!(read.len(), 90);
	}
}

#[test]
fn a_chat_that_is_there_twice_is_saved_once_and_stays_read() {
	const ACCOUNT: u64 = 7;
	let dir = ScratchDir::new();
	let (_a, history) = files();
	let mut read = chat(
		1,
		serde_json::json!([
			{"id": "7:a", "at": 1, "media": {"type": "photo"}},
		]),
	);
	read["complete"] = true.into();
	read["syncedTo"] = 1.into();
	read["media"] = serde_json::json!({"done": true, "missed": 0, "tries": 1});
	let photo = vec![7u8; 50_000];
	let mut copy = read.clone();
	copy["complete"] = false.into();
	copy.as_object_mut().unwrap().remove("media");
	for (name, key, one) in [("cache", 1, &read), ("copies", 2, &copy)] {
		let store = old(&dir.join(name), [key; 32]);
		store.keep(ACCOUNT, one.to_string().as_bytes()).unwrap();
		store.keep_media(ACCOUNT, "7:a", &photo).unwrap();
	}
	let copies = old(&dir.join("copies"), [2; 32]);
	copies.keep_media(ACCOUNT, "7:b", &photo).unwrap();
	let later = chat(
		1,
		serde_json::json!([
			{"id": "7:b", "at": 1, "media": {"type": "photo"}},
		]),
	);
	copies.keep(ACCOUNT, later.to_string().as_bytes()).unwrap();
	let stores = Stores {
		chats: stored(&dir.join("cache"), [1; 32]),
		old: stored(&dir.join("copies"), [2; 32]),
		profiles: SavedProfiles::in_dir(&dir.join("profiles"), [3; 32]),
	};
	let key = secret(1).archive_key();
	let path = dir.join("backup");
	let chosen = Chosen {
		chats: true,
		chat_media: true,
		old_chats: true,
		..Chosen::default()
	};
	let extras = Some((&stores, &chosen));
	write_backup(&path, &history, &key, None, Records::Alone, None, extras)
		.unwrap();
	let size = fs::metadata(&path).unwrap().len();
	assert!((100_000..110_000).contains(&size), "{size}");

	let here = old(&dir.join("here"), [5; 32]);
	let mut bundle = open_bundle(&path).unwrap();
	let taken =
		extras::restore_chats(&mut bundle, &key, &reading(&here)).unwrap();
	assert_eq!(taken.missing, 0);
	let kept = stored(&dir.join("here"), [5; 32]);
	for id in ["7:a", "7:b"] {
		assert_eq!(kept.media(ACCOUNT, id).as_ref(), Some(&photo));
	}
	let chats = kept.chats(ACCOUNT).unwrap();
	let after: serde_json::Value = serde_json::from_slice(&chats[0]).unwrap();
	assert_eq!(after["messages"].as_array().unwrap().len(), 2);
	assert_eq!(after["complete"], true);
	assert_eq!(after["media"]["done"], true);
}

#[test]
fn a_restore_says_what_it_could_not_read() {
	const ACCOUNT: u64 = 7;
	let dir = ScratchDir::new();
	let cache = old(&dir.join("cache"), [1; 32]);
	for n in 0..40 {
		let mut one = chat(
			n,
			serde_json::json!([
				{"id": format!("{n}:a"), "at": n, "media": {"type": "photo"}},
				{"id": format!("{n}:b"), "at": n, "media": {"type": "video"}},
			]),
		);
		one["id"] = format!("7:{n}").into();
		// Some of them have the same face.
		one["face"] = format!("face{}", n % 30).into();
		cache.keep(ACCOUNT, one.to_string().as_bytes()).unwrap();
		for id in [
			format!("{n}:a"),
			format!("{n}:b"),
			format!("face:face{}", n % 30),
		] {
			cache.keep_media(ACCOUNT, &id, id.as_bytes()).unwrap();
		}
	}
	let from = stored(&dir.join("cache"), [1; 32]);
	let key = secret(1).archive_key();
	let path = dir.join("file");
	let mut writer = Writer::create(&path).unwrap();
	let me = old_chats::Owner::new(ACCOUNT, "Me");
	add_chats(&mut writer, &key, &from, &me, true, "", &mut HashSet::new())
		.unwrap();
	writer.finish().unwrap();

	let here = old(&dir.join("here"), [5; 32]);
	let mut whole = open_bundle(&path).unwrap();
	let taken = read_chats(&mut whole, &key, &here).unwrap();
	assert_eq!((taken.chats, taken.media, taken.missing), (40, 110, 0));
	let kept = stored(&dir.join("here"), [5; 32]);
	assert_eq!(kept.sizes().unwrap().1, from.sizes().unwrap().1);

	// One chat and one picture are damaged, the rest still comes.
	let mut writer = Writer::create(&path).unwrap();
	let me = old_chats::Owner::new(ACCOUNT, "Me");
	add_chats(&mut writer, &key, &from, &me, true, "", &mut HashSet::new())
		.unwrap();
	writer.add("chats/3", b"broken").unwrap();
	writer.finish().unwrap();
	let mut broken = open_bundle(&path).unwrap();
	let there = old(&dir.join("there"), [6; 32]);
	let taken = read_chats(&mut broken, &key, &there).unwrap();
	assert_eq!(taken.chats, 39);
	assert!(taken.missing >= 1);
}
