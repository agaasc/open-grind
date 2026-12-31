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
pub(crate) const MAX_BYTES: u64 = 100 * 1024 * 1024;
pub(super) const SMALL: &str = ".small";

/// The last opened video: a player asks for one video in many parts.
pub(crate) struct LastVideo(Mutex<Option<(String, Bytes)>>);

static LAST_VIDEO: LastVideo = LastVideo::new();

impl LastVideo {
	pub(crate) const fn new() -> Self {
		Self(Mutex::new(None))
	}

	fn held(&self) -> MutexGuard<'_, Option<(String, Bytes)>> {
		self.0.lock().unwrap_or_else(PoisonError::into_inner)
	}

	pub(crate) fn forget(&self) {
		*self.held() = None;
	}

	/// Opens one item, unless everything was locked in the meantime.
	pub(crate) fn read(
		&self,
		files: &Files,
		id: String,
		opened: fn() -> Outcome<Secret>,
		elsewhere: impl FnOnce(&Secret, &str) -> Option<Bytes>,
	) -> Option<(&'static str, Bytes)> {
		let secret = opened().ok()?;
		if let Some((last, bytes)) = &*self.held() {
			if *last == id {
				return Some((content_type(bytes), bytes.clone()));
			}
		}
		let bytes = files
			.read_media(&secret, &id)
			.or_else(|| elsewhere(&secret, &id))?;
		let content_type = content_type(&bytes);
		if content_type.starts_with("video/") && opened().is_ok() {
			*self.held() = Some((id, bytes.clone()));
		}
		Some((content_type, bytes))
	}
}

pub(super) fn forget() {
	LAST_VIDEO.forget();
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddedMedia {
	kind: MediaKind,
	width: Option<u32>,
	height: Option<u32>,
}

/// A photo or video that was looked at and can be sealed.
pub(crate) struct Ready {
	bytes: Vec<u8>,
	small: Option<Vec<u8>>,
	about: AddedMedia,
}

/// Looks at it and makes the small copy of a photo for lists.
pub(crate) async fn ready(app: &AppHandle, bytes: Vec<u8>) -> Outcome<Ready> {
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
	let shown = small.as_ref().map(|small| (small.width, small.height));
	Ok(Ready {
		bytes,
		about: AddedMedia {
			kind: inspection.kind,
			width: inspection.width.or(shown.map(|(width, _)| width)),
			height: inspection.height.or(shown.map(|(_, height)| height)),
		},
		small: small.map(|small| small.jpeg),
	})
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

	pub(crate) fn keep(
		&self,
		secret: &Secret,
		id: &str,
		ready: &Ready,
	) -> io::Result<AddedMedia> {
		if let Some(small) = &ready.small {
			self.write_media(secret, &format!("{id}{SMALL}"), small)?;
		}
		self.write_media(secret, id, &ready.bytes)?;
		Ok(ready.about)
	}

	pub(crate) fn has_media(&self, secret: &Secret, id: &str) -> bool {
		self.media(secret, id).0.is_file()
	}

	pub(crate) fn read_media(
		&self,
		secret: &Secret,
		id: &str,
	) -> Option<Bytes> {
		let (path, name) = self.media(secret, id);
		open(&secret.key(), &name, &fs::read(path).ok()?).map(Bytes::from)
	}

	pub(crate) fn remove_media(
		&self,
		secret: &Secret,
		id: &str,
	) -> io::Result<()> {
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
	opened()?;
	let bytes = read_picked(&app, file).await?;
	add_media(&app, id, bytes).await
}

/// What the person picked, which is gone from the way in after this.
pub(crate) async fn read_picked(
	app: &AppHandle,
	file: PickedFile,
) -> Outcome<Vec<u8>> {
	let _single_use = file.single_use(app);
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
	.await?
}

/// Seals a photo or video.
pub(crate) async fn add_media(
	app: &AppHandle,
	id: String,
	bytes: Vec<u8>,
) -> Outcome<AddedMedia> {
	let files = Files::of(app)?;
	let ready = ready(app, bytes).await?;
	// Hidden in the meantime: then nothing of it may stay either.
	blocking(move || Ok(files.keep(&opened()?, &id, &ready)?)).await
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
	let app = app.clone();
	tauri::async_runtime::spawn_blocking(move || {
		LAST_VIDEO.read(&files, id, opened, |secret, id| {
			crate::archive::media_in_folder(&app, secret, id, false)
		})
	})
	.await
	.ok()?
}

pub(crate) fn content_type(bytes: &[u8]) -> &'static str {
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
		files
			.write_media(&secret(1), "a", b"\xFF\xD8photo")
			.unwrap();
		files
			.write_media(&secret(1), "a.small", b"\xFF\xD8")
			.unwrap();
		let read = files.read_media(&secret(1), "a").unwrap();
		assert_eq!(read.as_ref(), b"\xFF\xD8photo");
		assert!(files.read_media(&secret(2), "a").is_none());
		files.remove_media(&secret(1), "a").unwrap();
		assert!(entries(&files.root.join(MEDIA)).unwrap().is_empty());
	}

	#[test]
	fn media_is_not_readable_on_disk() {
		let (_dir, files) = files();
		files
			.write_media(&secret(1), "a", b"\xFF\xD8photo")
			.unwrap();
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
