use super::*;
use crate::private_history::tests::{files, secret};
use crate::scratch_dir::ScratchDir;

const RECORD: &str = "{\"kind\":\"person\",\"id\":\"x\",\"updatedAt\":5}";

fn backup(dir: &ScratchDir, files: &Files, by: u8) -> PathBuf {
	let path = dir.join("backup");
	let key = secret(by).archive_key();
	write_backup(&path, files, &key, Some("{\"units\":1}"), true).unwrap();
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
	assert!(!fs::read(&path).unwrap().windows(3).any(|part| part == b"[7]"));
	let (_a, there) = files();
	let mut other = open_bundle(&backup(&dir, &there, 1)).unwrap();
	assert!(other.part(FAVORITES).unwrap().is_none());
}
