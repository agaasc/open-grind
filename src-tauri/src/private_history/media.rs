//! The private albums: photos and videos, sealed one by one like the records.
//!
//! They never reach the photo library, and the page gets them over the media
//! scheme only while the history is open.

use std::io::Read;
use std::path::PathBuf;

use grindr::Bytes;

use super::*;
use crate::upload::inspect::{inspect_bytes, MediaKind};
use crate::upload::picked::PickedFile;

const MEDIA: &str = "media";
/// Opening one takes its size in memory twice for a moment.
const MAX_BYTES: u64 = 100 * 1024 * 1024;
pub(super) const SMALL: &str = ".small";

/// A player asks for one video in many parts.
static LAST_VIDEO: Mutex<Option<(String, Bytes)>> = Mutex::new(None);

fn last_video() -> MutexGuard<'static, Option<(String, Bytes)>> {
	LAST_VIDEO.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn forget() {
	*last_video() = None;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddedMedia {
	kind: MediaKind,
	width: Option<u32>,
	height: Option<u32>,
}

impl Files {
	fn media(&self, secret: &Secret, id: &str) -> (PathBuf, String) {
		let name = secret.name_of(id);
		(self.root.join(MEDIA).join(&name), name)
	}

	pub(crate) fn write_media(
		&self,
		secret: &Secret,
		id: &str,
		content: &[u8],
	) -> io::Result<()> {
		let (path, name) = self.media(secret, id);
		fs::create_dir_all(self.root.join(MEDIA))?;
		replace(&path, &seal(&secret.key(), &name, content)?)
	}

	pub(super) fn has_media(&self, secret: &Secret, id: &str) -> bool {
		self.media(secret, id).0.is_file()
	}

	pub(crate) fn read_media(&self, secret: &Secret, id: &str) -> Option<Bytes> {
		let (path, name) = self.media(secret, id);
		open(&secret.key(), &name, &fs::read(path).ok()?).map(Bytes::from)
	}

	fn remove_media(&self, secret: &Secret, id: &str) -> io::Result<()> {
		remove_any(&self.media(secret, &format!("{id}{SMALL}")).0)?;
		remove_any(&self.media(secret, id).0)
	}
}

#[tauri::command]
pub async fn private_history_media_add(
	app: AppHandle,
	id: String,
	file: PickedFile,
) -> Outcome<AddedMedia> {
	let _single_use = file.single_use(&app);
	opened()?;
	let bytes = {
		let app = app.clone();
		tauri::async_runtime::spawn_blocking(move || {
			let file = file.open(&app)?;
			let size = file.metadata()?.len();
			if size > MAX_BYTES {
				return Err(PrivateHistoryError::TooLarge);
			}
			let mut bytes = Vec::with_capacity(size as usize);
			file.take(MAX_BYTES).read_to_end(&mut bytes)?;
			Ok(bytes)
		})
		.await??
	};
	add_media(&app, id, bytes).await
}

/// Seals a photo or video, with a small copy of a photo for lists.
pub(crate) async fn add_media(
	app: &AppHandle,
	id: String,
	bytes: Vec<u8>,
) -> Outcome<AddedMedia> {
	let files = Files::of(app)?;
	let inspection = inspect_bytes(&bytes)?;
	if inspection.kind == MediaKind::Unsupported {
		return Err(PrivateHistoryError::NotMedia);
	}
	let small = if inspection.kind == MediaKind::Photo {
		crate::photo::thumbnail(app, bytes.clone())
			.await
			.map_err(|_| PrivateHistoryError::NotMedia)?
	} else {
		None
	};
	blocking(move || {
		// Hidden in the meantime: then nothing of it may stay either.
		let secret = opened()?;
		if let Some(small) = &small {
			files.write_media(&secret, &format!("{id}{SMALL}"), &small.jpeg)?;
		}
		files.write_media(&secret, &id, &bytes)?;
		let shown = small.map(|small| (small.width, small.height));
		Ok(AddedMedia {
			kind: inspection.kind,
			width: inspection.width.or(shown.map(|(width, _)| width)),
			height: inspection.height.or(shown.map(|(_, height)| height)),
		})
	})
	.await
}

#[tauri::command]
pub async fn private_history_media_remove(
	app: AppHandle,
	id: String,
) -> Outcome<()> {
	let files = Files::of(&app)?;
	forget();
	blocking(move || Ok(files.remove_media(&opened()?, &id)?)).await
}

/// What the page asks for by its link, or nothing while it is hidden.
pub(crate) async fn read<R: Runtime>(
	app: &AppHandle<R>,
	id: String,
) -> Option<(&'static str, Bytes)> {
	let files = Files::of(app).ok()?;
	tauri::async_runtime::spawn_blocking(move || {
		let secret = opened().ok()?;
		if let Some((last, bytes)) = &*last_video() {
			if *last == id {
				return Some((content_type(bytes), bytes.clone()));
			}
		}
		let bytes = files.read_media(&secret, &id)?;
		let content_type = content_type(&bytes);
		if content_type.starts_with("video/") && is_unlocked() {
			*last_video() = Some((id, bytes.clone()));
		}
		Some((content_type, bytes))
	})
	.await
	.ok()?
}

fn content_type(bytes: &[u8]) -> &'static str {
	const HEIF: [&[u8]; 6] =
		[b"heic", b"heix", b"hevc", b"heif", b"mif1", b"msf1"];
	match bytes {
		[0xFF, 0xD8, ..] => "image/jpeg",
		[0x89, b'P', b'N', b'G', ..] => "image/png",
		[b'G', b'I', b'F', ..] => "image/gif",
		[b'R', b'I', b'F', b'F', ..] => "image/webp",
		[_, _, _, _, b'f', b't', b'y', b'p', brand @ ..] => {
			let brand = brand.get(..4).unwrap_or_default();
			if HEIF.contains(&brand) {
				"image/heic"
			} else if brand == b"avif" {
				"image/avif"
			} else {
				"video/mp4"
			}
		}
		_ => "video/mp4",
	}
}

#[cfg(test)]
mod tests {
	use super::super::tests::{files, secret};
	use super::*;

	#[test]
	fn media_comes_back_and_goes_with_its_small_copy() {
		let (_dir, files) = files();
		files.write_media(&secret(1), "a", b"\xFF\xD8photo").unwrap();
		files.write_media(&secret(1), "a.small", b"\xFF\xD8").unwrap();
		let read = files.read_media(&secret(1), "a").unwrap();
		assert_eq!(read.as_ref(), b"\xFF\xD8photo");
		assert!(files.read_media(&secret(2), "a").is_none());
		files.remove_media(&secret(1), "a").unwrap();
		assert!(entries(&files.root.join(MEDIA)).unwrap().is_empty());
	}

	#[test]
	fn media_is_not_readable_on_disk() {
		let (_dir, files) = files();
		files.write_media(&secret(1), "a", b"\xFF\xD8photo").unwrap();
		let [path] = &entries(&files.root.join(MEDIA)).unwrap()[..] else {
			panic!("one file");
		};
		assert_ne!(file_name(path), "a");
		let sealed = fs::read(path).unwrap();
		assert!(!sealed.windows(5).any(|part| part == b"photo"));
	}

	#[test]
	fn media_is_not_mistaken_for_a_record() {
		let (_dir, files) = files();
		files.write_media(&secret(1), "a", b"\xFF\xD8").unwrap();
		assert_eq!(files.load(&secret(1)).unwrap(), b"[]");
		files.erase().unwrap();
		assert!(!files.root.exists());
	}

	#[test]
	fn the_first_bytes_tell_what_it_is() {
		for (bytes, expected) in [
			(&b"\xFF\xD8\xFF"[..], "image/jpeg"),
			(b"\x89PNG", "image/png"),
			(b"\0\0\0\x18ftypheic", "image/heic"),
			(b"\0\0\0\x18ftypqt  ", "video/mp4"),
			(b"\0\0\0\x18ftypisom", "video/mp4"),
			(b"\0\0\0\x18ftyp", "video/mp4"),
			(b"", "video/mp4"),
		] {
			assert_eq!(content_type(bytes), expected);
		}
	}
}
