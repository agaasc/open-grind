use super::*;
use crate::scratch_dir::ScratchDir;

pub(super) fn files() -> (ScratchDir, Files) {
	let dir = ScratchDir::new();
	let files = Files {
		root: dir.join(DIR),
	};
	(dir, files)
}

pub(super) fn secret(byte: u8) -> Secret {
	Secret::from_bytes(&[byte; 15]).unwrap()
}

#[test]
fn a_code_brings_the_same_secret_back() {
	for _ in 0..200 {
		let secret = Secret::generate().unwrap();
		let code = secret.code();
		assert_eq!(code.len(), 29);
		assert_eq!(Secret::from_code(&code), Some(secret));
	}
}

#[test]
fn a_code_may_be_typed_carelessly() {
	let secret = Secret::from_code("0110-ABCD-EFGH-JKMN-PQRS-TVWX").unwrap();
	assert_eq!(
		Secret::from_code(" oiLo abcd EFGH jkmn-pqrs tvwx\n"),
		Some(secret)
	);
}

#[test]
fn a_code_with_a_wrong_length_or_letter_is_refused() {
	for code in [
		"",
		"0110-ABCD-EFGH-JKMN-PQRS-TVW",
		"0110-ABCD-EFGH-JKMN-PQRS-TVWX-0",
		"0110-ABCD-EFGH-JKMN-PQRS-TVWU",
		"0110-ABCD-EFGH-JKMN-PQRS-TVWé",
	] {
		assert_eq!(Secret::from_code(code), None, "{code}");
	}
}

#[test]
fn only_the_right_secret_opens_it() {
	let (_dir, files) = files();
	assert!(!files.set_up());
	files.start(&secret(1)).unwrap();
	assert!(files.set_up());
	assert!(files.opens_with(&secret(1)).unwrap());
	assert!(!files.opens_with(&secret(2)).unwrap());
}

#[test]
fn records_come_back_and_can_be_replaced_and_removed() {
	let (_dir, files) = files();
	files.start(&secret(1)).unwrap();
	assert_eq!(files.load(&secret(1)).unwrap(), b"[]");
	files.write(&secret(1), "person:1", b"{\"a\":1}").unwrap();
	files.write(&secret(1), "person:1", b"{\"a\":2}").unwrap();
	assert_eq!(files.load(&secret(1)).unwrap(), b"[{\"a\":2}]");
	files.remove(&secret(1), "person:1").unwrap();
	files.remove(&secret(1), "person:1").unwrap();
	assert_eq!(files.load(&secret(1)).unwrap(), b"[]");
}

#[test]
fn files_tell_neither_what_nor_who() {
	let (_dir, files) = files();
	files.start(&secret(1)).unwrap();
	files.write(&secret(1), "person:4711", b"Theo").unwrap();
	for path in entries(&files.root.join(RECORDS)).unwrap() {
		assert!(!file_name(&path).contains("4711"));
		let bytes = fs::read(path).unwrap();
		assert!(!bytes.windows(4).any(|part| part == b"Theo"));
	}
}

#[test]
fn a_record_that_does_not_open_is_kept() {
	let (_dir, files) = files();
	files.start(&secret(1)).unwrap();
	files.write(&secret(2), "person:1", b"{}").unwrap();
	assert_eq!(files.load(&secret(1)).unwrap(), b"[]");
	assert_eq!(files.load(&secret(2)).unwrap(), b"[{}]");
}

#[test]
fn erasing_leaves_nothing() {
	let (_dir, files) = files();
	files.start(&secret(1)).unwrap();
	files.write(&secret(1), "person:1", b"{}").unwrap();
	files.erase().unwrap();
	assert!(!files.root.exists());
}
