//! Reads an export of the app Hookbook (4.0), which is an unencrypted zip
//! around the database of that app. Nothing of it is kept in the open.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags, Row};
use serde::Serialize;

use super::zip::{Entry, Zip};
use crate::chat_cache::remove_any;
use crate::private_history::{Outcome, PrivateHistoryError as Error};

const DATABASE: &str = "CoreData/HookBookDatabase.sqlite";
const MAX_DATABASE: u64 = 64 * 1024 * 1024;
const MAX_ASSET: u64 = 100 * 1024 * 1024;
const AVATARS: &str = "Avatars";
const MEDIA: &str = "Media";
/// Core Data counts from 2001, everyone else from 1970.
const EPOCH_2001_S: f64 = 978_307_200.0;

impl From<rusqlite::Error> for Error {
	fn from(error: rusqlite::Error) -> Self {
		tracing::warn!("[hookbook] {:?}", error.sqlite_error_code());
		Self::NotArchive
	}
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Partner {
	id: String,
	name: String,
	phone: String,
	address: String,
	note: String,
	archived: bool,
	added_at: Option<i64>,
	/// Files to ask for, the avatar first.
	assets: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
	id: String,
	at: i64,
	partners: Vec<String>,
	unknown_partners: i64,
	protection: Option<&'static str>,
	stars: i64,
	tags: Vec<String>,
	place: String,
	address: String,
	note: String,
}

#[derive(Debug, Serialize)]
pub struct TagGroup {
	name: String,
	tags: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hookbook {
	partners: Vec<Partner>,
	activities: Vec<Activity>,
	tag_groups: Vec<TagGroup>,
	/// Photos that were still in iCloud when the export was made.
	missing_media: u64,
}

/// The database in the open, for as long as it is read.
struct Unpacked(PathBuf);

impl Drop for Unpacked {
	fn drop(&mut self) {
		remove_any(&self.0).ok();
	}
}

pub fn is_hookbook(path: &Path) -> bool {
	Zip::open(path).is_ok_and(|zip| database_of(&zip).is_some())
}

fn database_of(zip: &Zip) -> Option<Entry> {
	zip.entries
		.iter()
		.find(|entry| entry.name.ends_with(DATABASE))
		.cloned()
}

pub fn read(path: &Path, scratch: &Path) -> Outcome<Hookbook> {
	let mut zip = Zip::open(path).map_err(|_| Error::NotArchive)?;
	let database = database_of(&zip).ok_or(Error::NotArchive)?;
	let unpacked = Unpacked(scratch.to_path_buf());
	remove_any(&unpacked.0)?;
	fs::create_dir_all(&unpacked.0)?;
	let target = unpacked.0.join("db");
	for suffix in ["", "-wal", "-shm"] {
		let name = format!("{}{suffix}", database.name);
		let part = zip.entries.iter().find(|entry| entry.name == name);
		if let Some(part) = part.cloned() {
			let content = zip.read(&part, MAX_DATABASE)?;
			fs::write(unpacked.0.join(format!("db{suffix}")), content)?;
		}
	}
	let connection = Connection::open_with_flags(
		&target,
		OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX,
	)?;
	let read = read_database(&connection, &zip);
	drop(connection);
	let mut read = read?;
	read.missing_media = missing(&mut zip);
	Ok(read)
}

fn missing(zip: &mut Zip) -> u64 {
	let about = zip
		.entries
		.iter()
		.find(|entry| entry.name.ends_with("backup.json"))
		.cloned()
		.and_then(|entry| zip.read(&entry, MAX_DATABASE).ok())
		.and_then(|json| {
			serde_json::from_slice::<serde_json::Value>(&json).ok()
		});
	["omittedAvatarCount", "omittedMediaCount"]
		.iter()
		.filter_map(|key| about.as_ref()?.get(key)?.as_u64())
		.sum()
}

/// One avatar, photo or video, by the name that `read` gave it.
pub fn asset(path: &Path, name: &str) -> Outcome<Vec<u8>> {
	let mut zip = Zip::open(path).map_err(|_| Error::NotArchive)?;
	let (dir, stem) = name.split_once('/').ok_or(Error::Failed)?;
	let entry = zip.named(dir, stem).ok_or(Error::NotMedia)?;
	Ok(zip.read(&entry, MAX_ASSET)?)
}

/// Core Data numbers its link tables, and the numbers change with versions.
fn link_table(
	connection: &Connection,
	first: &str,
	second: &str,
) -> rusqlite::Result<Option<(String, String, String)>> {
	let mut tables = connection.prepare(
		"SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'Z\\_%' ESCAPE '\\'",
	)?;
	let names = tables
		.query_map([], |row| row.get::<_, String>(0))?
		.collect::<rusqlite::Result<Vec<_>>>()?;
	for table in names {
		let mut about =
			connection.prepare("SELECT name FROM pragma_table_info(?1)")?;
		let columns = about
			.query_map([&table], |row| row.get::<_, String>(0))?
			.collect::<rusqlite::Result<Vec<_>>>()?;
		let find = |word: &str| {
			columns
				.iter()
				.find(|column| {
					column
						.trim_end_matches(|c: char| c.is_ascii_digit())
						.ends_with(word)
				})
				.cloned()
		};
		if let (Some(a), Some(b)) = (find(first), find(second)) {
			return Ok(Some((table, a, b)));
		}
	}
	Ok(None)
}

/// What belongs to what, by the row numbers of the database.
fn links(
	connection: &Connection,
	of: &str,
	to: &str,
) -> rusqlite::Result<BTreeMap<i64, Vec<i64>>> {
	let mut links: BTreeMap<i64, Vec<i64>> = BTreeMap::new();
	let Some((table, of, to)) = link_table(connection, of, to)? else {
		return Ok(links);
	};
	let mut rows = connection
		.prepare(&format!("SELECT \"{of}\", \"{to}\" FROM \"{table}\""))?;
	let pairs = rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
	for pair in pairs {
		let (of, to) = pair?;
		links.entry(of).or_default().push(to);
	}
	Ok(links)
}

fn text(row: &Row, column: &str) -> String {
	row.get::<_, Option<String>>(column)
		.ok()
		.flatten()
		.map(|text| text.trim().to_owned())
		.unwrap_or_default()
}

fn time(row: &Row, column: &str) -> Option<i64> {
	let seconds: f64 = row.get::<_, Option<f64>>(column).ok()??;
	Some(((seconds + EPOCH_2001_S) * 1000.0).round() as i64)
}

fn id(row: &Row) -> Option<String> {
	let bytes: Vec<u8> = row.get("ZID").ok()?;
	uuid::Uuid::from_slice(&bytes)
		.ok()
		.map(|id| id.hyphenated().to_string())
}

/// Hookbook puts an emoji before each tag.
fn without_emoji(tag: &str) -> String {
	let plain = tag.trim_start_matches(|c: char| !c.is_alphanumeric());
	if plain.is_empty() { tag } else { plain }.trim().to_owned()
}

fn read_database(connection: &Connection, zip: &Zip) -> Outcome<Hookbook> {
	let has = |dir: &str, stem: &str| {
		!stem.is_empty() && zip.named(dir, stem).is_some()
	};

	let mut tags = BTreeMap::new();
	let mut groups: Vec<TagGroup> = Vec::new();
	let mut rows = connection
		.prepare("SELECT Z_PK, ZGROUP, ZNAME FROM ZACTIONTAG ORDER BY Z_PK")?;
	let mut rows = rows.query([])?;
	while let Some(row) = rows.next()? {
		let name = without_emoji(&text(row, "ZNAME"));
		let group = text(row, "ZGROUP");
		match groups.iter_mut().find(|known| known.name == group) {
			Some(known) => known.tags.push(name.clone()),
			None => groups.push(TagGroup {
				name: group,
				tags: vec![name.clone()],
			}),
		}
		tags.insert(row.get::<_, i64>("Z_PK")?, name);
	}

	let mut media = BTreeMap::new();
	let mut of_activity: BTreeMap<i64, Vec<String>> = BTreeMap::new();
	let mut rows =
		connection.prepare("SELECT Z_PK, ZACTIVITY, ZID FROM ZMEDIA")?;
	let mut rows = rows.query([])?;
	while let Some(row) = rows.next()? {
		let Some(id) = id(row).filter(|id| has(MEDIA, id)) else {
			continue;
		};
		let name = format!("{MEDIA}/{id}");
		if let Some(activity) = row.get::<_, Option<i64>>("ZACTIVITY")? {
			of_activity.entry(activity).or_default().push(name.clone());
		}
		media.insert(row.get::<_, i64>("Z_PK")?, name);
	}

	let their_media = links(connection, "COMPANIONS", "MEDIA")?;
	let mut partners = BTreeMap::new();
	let mut rows =
		connection.prepare("SELECT * FROM ZCOMPANION ORDER BY Z_PK")?;
	let mut rows = rows.query([])?;
	while let Some(row) = rows.next()? {
		let Some(id) = id(row) else { continue };
		let key: i64 = row.get("Z_PK")?;
		let avatar = text(row, "ZIMAGE");
		let avatar = Path::new(&avatar)
			.file_stem()
			.map(|stem| stem.to_string_lossy().into_owned())
			.filter(|stem| has(AVATARS, stem))
			.map(|stem| format!("{AVATARS}/{stem}"));
		let assets = avatar
			.into_iter()
			.chain(
				their_media
					.get(&key)
					.into_iter()
					.flatten()
					.filter_map(|media_key| media.get(media_key).cloned()),
			)
			.collect();
		let links = [
			("", "ZNOTE"),
			("Instagram: ", "ZINSTAGRAM"),
			("Snapchat: ", "ZSNAPCHAT"),
			("Twitter: ", "ZTWITTER"),
			("Facebook: ", "ZFACEBOOK"),
			("OnlyFans: ", "ZONLYFANS"),
			("", "ZLINK1"),
			("", "ZLINK2"),
			("", "ZLINK3"),
		];
		let note = links
			.iter()
			.map(|(label, column)| (label, text(row, column)))
			.filter(|(_, text)| !text.is_empty())
			.map(|(label, text)| format!("{label}{text}"))
			.collect::<Vec<_>>()
			.join("\n");
		partners.insert(
			key,
			Partner {
				id,
				name: text(row, "ZNAME"),
				phone: text(row, "ZPHONE"),
				address: text(row, "ZADDRESS"),
				note,
				archived: row
					.get::<_, Option<i64>>("ZISARCHIVED")?
					.unwrap_or(0)
					!= 0,
				added_at: time(row, "ZDATEADDED"),
				assets,
			},
		);
	}

	let who = links(connection, "ACTIVITIES", "PARTICIPANTS")?;
	let what = links(connection, "ACTIVITIES", "TAGS")?;
	let mut activities = Vec::new();
	let mut rows = connection.prepare(
		"SELECT a.*, p.ZNAME AS OWNPLACE FROM ZACTIVITY a \
		 LEFT JOIN ZPLACETAG p ON p.Z_PK = a.ZPLACETAG ORDER BY a.ZDATE",
	)?;
	let mut rows = rows.query([])?;
	while let Some(row) = rows.next()? {
		let (Some(id), Some(at)) = (id(row), time(row, "ZDATE")) else {
			continue;
		};
		let key: i64 = row.get("Z_PK")?;
		let there = who.get(&key).cloned().unwrap_or_default();
		if let Some(first) =
			there.first().and_then(|first| partners.get_mut(first))
		{
			for name in of_activity.remove(&key).unwrap_or_default() {
				if !first.assets.contains(&name) {
					first.assets.push(name);
				}
			}
		}
		let own_place = text(row, "OWNPLACE");
		let party: i64 = row.get::<_, Option<i64>>("ZPARTYSIZE")?.unwrap_or(1);
		let ids: Vec<String> = there
			.iter()
			.filter_map(|key| Some(partners.get(key)?.id.clone()))
			.collect();
		activities.push(Activity {
			id,
			at,
			unknown_partners: (party - ids.len() as i64).clamp(0, 99),
			partners: ids,
			protection: match row.get::<_, Option<i64>>("ZACTIVITYTYPENUM")? {
				Some(0) => Some("notNeeded"),
				Some(1) => Some("condom"),
				Some(2) => Some("none"),
				_ => None,
			},
			stars: row
				.get::<_, Option<i64>>("ZSCORE")?
				.unwrap_or(0)
				.clamp(0, 5),
			tags: what
				.get(&key)
				.into_iter()
				.flatten()
				.filter_map(|tag| tags.get(tag).cloned())
				.collect(),
			place: if own_place.is_empty() {
				text(row, "ZPLACE")
			} else {
				own_place
			},
			address: text(row, "ZLOCATION"),
			note: text(row, "ZNOTE"),
		});
	}

	Ok(Hookbook {
		partners: partners.into_values().collect(),
		activities,
		tag_groups: groups,
		missing_media: 0,
	})
}

#[cfg(test)]
mod tests {
	use super::super::zip::tests::zipped;
	use super::*;
	use crate::scratch_dir::ScratchDir;

	/// Invented people, in the structure of a real export.
	fn export(dir: &Path) -> PathBuf {
		let database = dir.join("made");
		let connection = Connection::open(&database).unwrap();
		connection
			.execute_batch(
				"CREATE TABLE ZACTIONTAG (Z_PK INTEGER PRIMARY KEY, ZGROUP VARCHAR, ZNAME VARCHAR);
				CREATE TABLE Z_1ACTIVITIES (Z_1TAGS INTEGER, Z_2ACTIVITIES INTEGER);
				CREATE TABLE ZACTIVITY (Z_PK INTEGER PRIMARY KEY, ZACTIVITYTYPENUM INTEGER, ZPARTYSIZE INTEGER, ZSCORE INTEGER, ZPLACETAG INTEGER, ZDATE TIMESTAMP, ZLOCATION VARCHAR, ZNOTE VARCHAR, ZPLACE VARCHAR, ZID BLOB);
				CREATE TABLE Z_2PARTICIPANTS (Z_2ACTIVITIES1 INTEGER, Z_3PARTICIPANTS INTEGER);
				CREATE TABLE ZCOMPANION (Z_PK INTEGER PRIMARY KEY, ZISARCHIVED INTEGER, ZDATEADDED TIMESTAMP, ZADDRESS VARCHAR, ZIMAGE VARCHAR, ZINSTAGRAM VARCHAR, ZNAME VARCHAR, ZNOTE VARCHAR, ZPHONE VARCHAR, ZID BLOB);
				CREATE TABLE Z_3MEDIA (Z_3COMPANIONS INTEGER, Z_5MEDIA INTEGER);
				CREATE TABLE ZMEDIA (Z_PK INTEGER PRIMARY KEY, ZACTIVITY INTEGER, ZID BLOB);
				CREATE TABLE ZPLACETAG (Z_PK INTEGER PRIMARY KEY, ZNAME VARCHAR);
				INSERT INTO ZACTIONTAG VALUES (1, 'Action', '🍆 Topping'), (2, 'Intimacy', '💋 Kiss');
				INSERT INTO ZPLACETAG VALUES (4, 'Boat');
				INSERT INTO ZCOMPANION VALUES (1, 0, 0, ' Street 1 ', 'AVATAR-1', 'ann_x', 'Alex', 'Tall', '123', x'00000000000000000000000000000001');
				INSERT INTO ZCOMPANION VALUES (2, 1, 86400.5, NULL, 'GONE', NULL, 'Bo', NULL, NULL, x'00000000000000000000000000000002');
				INSERT INTO ZACTIVITY VALUES (7, 2, 3, 5, 4, 86400, 'Harbour', 'Sunny', 'Other', x'000000000000000000000000000000A7');
				INSERT INTO ZACTIVITY VALUES (8, 1, 1, 0, NULL, 0, NULL, NULL, 'My Place', x'000000000000000000000000000000A8');
				INSERT INTO Z_2PARTICIPANTS VALUES (7, 1), (7, 2), (8, 2);
				INSERT INTO Z_1ACTIVITIES VALUES (1, 7), (2, 7);
				INSERT INTO ZMEDIA VALUES (5, NULL, x'000000000000000000000000000000B5'), (6, 7, x'000000000000000000000000000000B6'), (9, NULL, x'000000000000000000000000000000B9');
				INSERT INTO Z_3MEDIA VALUES (1, 5), (1, 9);",
			)
			.unwrap();
		connection.close().unwrap();
		let path = dir.join("export.hookbookarchive");
		let database = fs::read(database).unwrap();
		let zip = zipped(&[
			(
				"X/backup.json",
				b"{\"omittedAvatarCount\":2,\"omittedMediaCount\":1}",
			),
			("X/CoreData/HookBookDatabase.sqlite", &database),
			("X/Assets/Avatars/avatar-1.jpg", b"\xFF\xD8face"),
			(
				"X/Assets/Media/00000000-0000-0000-0000-0000000000b5.mov",
				b"video",
			),
			(
				"X/Assets/Media/00000000-0000-0000-0000-0000000000B6.jpg",
				b"\xFF\xD8two",
			),
		]);
		fs::write(&path, zip).unwrap();
		path
	}

	#[test]
	fn everything_worth_keeping_is_read() {
		let dir = ScratchDir::new();
		let path = export(&dir);
		assert!(is_hookbook(&path));
		let scratch = dir.join("scratch");
		let read = read(&path, &scratch).unwrap();
		assert!(!scratch.exists(), "the open database must go");

		assert_eq!(read.missing_media, 3);
		let [alex, bo] = &read.partners[..] else {
			panic!("two partners");
		};
		assert_eq!(alex.name, "Alex");
		assert_eq!(alex.address, "Street 1");
		assert_eq!(alex.note, "Tall\nInstagram: ann_x");
		assert_eq!(alex.added_at, Some(978_307_200_000));
		assert_eq!(
			alex.assets,
			[
				"Avatars/AVATAR-1",
				"Media/00000000-0000-0000-0000-0000000000b5",
				"Media/00000000-0000-0000-0000-0000000000b6",
			]
		);
		assert!(bo.archived);
		assert!(bo.assets.is_empty());

		let [home, boat] = &read.activities[..] else {
			panic!("two activities");
		};
		assert_eq!(home.place, "My Place");
		assert_eq!(home.protection, Some("condom"));
		assert_eq!(home.partners, [bo.id.clone()]);
		assert_eq!(boat.place, "Boat");
		assert_eq!(boat.at, 978_393_600_000);
		assert_eq!(boat.protection, Some("none"));
		assert_eq!(boat.partners.len(), 2);
		assert_eq!(boat.unknown_partners, 1);
		assert_eq!(boat.tags, ["Topping", "Kiss"]);
		assert_eq!(read.tag_groups[1].name, "Intimacy");

		assert_eq!(asset(&path, &alex.assets[0]).unwrap(), b"\xFF\xD8face");
		assert!(asset(&path, "Media/nobody").is_err());
	}

	#[test]
	fn other_zips_are_no_hookbook() {
		let dir = ScratchDir::new();
		let path = dir.join("other.zip");
		fs::write(&path, zipped(&[("a", b"b")])).unwrap();
		assert!(!is_hookbook(&path));
		assert!(read(&path, &dir.join("scratch")).is_err());
	}
}
