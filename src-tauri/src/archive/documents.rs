//! The Files sheets of iOS: open a file, put a copy somewhere, pick a folder.

use std::cell::{Cell, RefCell};
use std::io;
use std::path::{Path, PathBuf};
use std::ptr::NonNull;

use block2::{DynBlock, StackBlock};
use objc2::rc::{Allocated, Retained};
use objc2::runtime::{
	AnyClass, AnyObject, Bool, NSObject, NSObjectProtocol,
};
use objc2::{
	define_class, extern_class, extern_methods, msg_send, DefinedClass, Message,
	MainThreadMarker, MainThreadOnly,
};
use objc2_foundation::{
	NSArray, NSData, NSError, NSFileCoordinator,
	NSFileCoordinatorReadingOptions, NSFileCoordinatorWritingOptions, NSString,
	NSURL,
};
use objc2_ui_kit::{UIResponder, UIViewController};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use super::folder::Reach;
use crate::presenting::{present_on_top, Presentation};
use crate::private_history::{Outcome, PrivateHistoryError};
use crate::MAIN_WINDOW_LABEL;

const ANY_FILE: &str = "public.data";
const FOLDER: &str = "public.folder";

thread_local! {
	static PICKING: RefCell<Option<Retained<PickerDelegate>>> =
		const { RefCell::new(None) };
}

enum Sheet {
	File,
	Export(PathBuf),
	Folder,
}

/// What came of it, or None when the person closed the sheet.
type Picked = Option<Choice>;

pub enum Choice {
	File(PathBuf),
	/// Opens the folder again later, also after a restart.
	Folder {
		bookmark: Vec<u8>,
		name: String,
	},
}

type Answer = Result<Picked, &'static str>;

struct Picking {
	folder: bool,
	answer: Cell<Option<oneshot::Sender<Answer>>>,
}

extern_class!(
	#[unsafe(super(UIViewController, UIResponder, NSObject))]
	#[thread_kind = MainThreadOnly]
	struct UIDocumentPickerViewController;
);

impl UIDocumentPickerViewController {
	extern_methods!(
		#[unsafe(method(initForOpeningContentTypes:asCopy:))]
		fn init_for_opening(
			this: Allocated<Self>,
			types: &NSArray<AnyObject>,
			as_copy: bool,
		) -> Retained<Self>;

		#[unsafe(method(initForExportingURLs:asCopy:))]
		fn init_for_exporting(
			this: Allocated<Self>,
			urls: &NSArray<NSURL>,
			as_copy: bool,
		) -> Retained<Self>;

		#[unsafe(method(setDelegate:))]
		fn set_delegate(&self, delegate: Option<&AnyObject>);
	);
}

define_class!(
	#[unsafe(super(NSObject))]
	#[thread_kind = MainThreadOnly]
	#[ivars = Picking]
	struct PickerDelegate;

	unsafe impl NSObjectProtocol for PickerDelegate {}

	impl PickerDelegate {
		#[unsafe(method(documentPicker:didPickDocumentsAtURLs:))]
		fn did_pick(&self, _picker: &AnyObject, urls: &NSArray<NSURL>) {
			let picking = self.ivars();
			let choice = urls.firstObject().map(|url| {
				if picking.folder {
					remember_folder(&url)
				} else {
					url.to_file_path().map(Choice::File).ok_or(NO_PATH)
				}
			});
			self.answer(choice.transpose());
		}

		#[unsafe(method(documentPickerWasCancelled:))]
		fn was_cancelled(&self, _picker: &AnyObject) {
			self.answer(Ok(None));
		}
	}
);

const NO_PATH: &str = "the picked item has no path";
const NO_BOOKMARK: &str = "the folder can not be remembered";
const NO_TYPE: &str = "the file type is unknown";
const ALREADY_OPEN: &str = "a sheet is already open";

impl PickerDelegate {
	fn new(mtm: MainThreadMarker, picking: Picking) -> Retained<Self> {
		let this = Self::alloc(mtm).set_ivars(picking);
		unsafe { msg_send![super(this), init] }
	}

	fn answer(&self, answer: Answer) {
		if let Some(sender) = self.ivars().answer.take() {
			let _ = sender.send(answer);
		}
		// UIKit is still calling this very object.
		let current = PICKING.take();
		drop(current.map(Retained::autorelease_ptr));
	}
}

fn remember_folder(url: &NSURL) -> Result<Choice, &'static str> {
	let _access = Access::start(url);
	let bookmark: Option<Retained<NSData>> = unsafe {
		msg_send![
			url,
			bookmarkDataWithOptions: 0usize,
			includingResourceValuesForKeys: std::ptr::null::<AnyObject>(),
			relativeToURL: std::ptr::null::<AnyObject>(),
			error: std::ptr::null_mut::<*mut AnyObject>()
		]
	};
	let bookmark = bookmark.ok_or(NO_BOOKMARK)?.to_vec();
	let name = url
		.to_file_path()
		.as_deref()
		.and_then(Path::file_name)
		.map(|name| name.to_string_lossy().into_owned())
		.unwrap_or_default();
	Ok(Choice::Folder { bookmark, name })
}

/// Files outside the app only open between these two calls.
pub struct Access(Retained<NSURL>, bool);

impl Access {
	pub fn start(url: &NSURL) -> Self {
		let started: bool =
			unsafe { msg_send![url, startAccessingSecurityScopedResource] };
		Self(url.retain(), started)
	}
}

impl Drop for Access {
	fn drop(&mut self) {
		if self.1 {
			let _: () = unsafe {
				msg_send![&*self.0, stopAccessingSecurityScopedResource]
			};
		}
	}
}

fn content_type(identifier: &str) -> Option<Retained<AnyObject>> {
	let class = AnyClass::get(c"UTType")?;
	let identifier = NSString::from_str(identifier);
	unsafe { msg_send![class, typeWithIdentifier: &*identifier] }
}

fn picker(
	mtm: MainThreadMarker,
	sheet: &Sheet,
) -> Result<Retained<UIDocumentPickerViewController>, &'static str> {
	let new = UIDocumentPickerViewController::alloc(mtm);
	let opening = |new, identifier, as_copy| {
		let kind = content_type(identifier).ok_or(NO_TYPE)?;
		let types = NSArray::from_retained_slice(&[kind]);
		Ok(UIDocumentPickerViewController::init_for_opening(
			new, &types, as_copy,
		))
	};
	match sheet {
		Sheet::File => opening(new, ANY_FILE, true),
		Sheet::Folder => opening(new, FOLDER, false),
		Sheet::Export(path) => {
			let url = NSURL::from_file_path(path).ok_or(NO_PATH)?;
			let urls = NSArray::from_retained_slice(&[url]);
			Ok(UIDocumentPickerViewController::init_for_exporting(
				new, &urls, true,
			))
		}
	}
}

fn present(
	mtm: MainThreadMarker,
	host: Retained<UIViewController>,
	sheet: Sheet,
	answer: oneshot::Sender<Answer>,
) {
	if PICKING.with(|current| current.borrow().is_some()) {
		let _ = answer.send(Err(ALREADY_OPEN));
		return;
	}
	let picker = match picker(mtm, &sheet) {
		Ok(picker) => picker,
		Err(error) => {
			let _ = answer.send(Err(error));
			return;
		}
	};
	let delegate = PickerDelegate::new(
		mtm,
		Picking {
			folder: matches!(sheet, Sheet::Folder),
			answer: Cell::new(Some(answer)),
		},
	);
	picker.set_delegate(Some(&delegate));
	PICKING.set(Some(delegate.clone()));
	present_on_top(Presentation {
		host,
		controller: Retained::into_super(picker),
		shown: move |shown| {
			if let Err(message) = shown {
				delegate.answer(Err(message));
			}
		},
	});
}

async fn ask(app: &AppHandle, sheet: Sheet) -> Outcome<Picked> {
	let main = app
		.get_webview_window(MAIN_WINDOW_LABEL)
		.ok_or(PrivateHistoryError::Failed)?;
	let (answer, answered) = oneshot::channel();
	main.with_webview(move |webview| {
		let host = webview.view_controller().cast::<UIViewController>();
		let host = unsafe { Retained::retain(host) };
		if let (Some(mtm), Some(host)) = (MainThreadMarker::new(), host) {
			present(mtm, host, sheet, answer);
		}
	})?;
	answered
		.await
		.map_err(|_| PrivateHistoryError::Failed)?
		.map_err(|message| {
			tracing::warn!("[archive] files sheet: {message}");
			PrivateHistoryError::Failed
		})
}

/// A copy inside the app, which belongs to the caller.
pub async fn pick_file(app: &AppHandle) -> Outcome<Option<PathBuf>> {
	Ok(match ask(app, Sheet::File).await? {
		Some(Choice::File(path)) => Some(path),
		_ => None,
	})
}

pub async fn export_file(app: &AppHandle, path: PathBuf) -> Outcome<bool> {
	Ok(ask(app, Sheet::Export(path)).await?.is_some())
}

pub async fn pick_folder(
	app: &AppHandle,
) -> Outcome<Option<(Vec<u8>, String)>> {
	Ok(match ask(app, Sheet::Folder).await? {
		Some(Choice::Folder { bookmark, name }) => Some((bookmark, name)),
		_ => None,
	})
}

pub struct SharedFolder {
	pub path: PathBuf,
	/// Made anew when the folder was moved or renamed.
	pub renewed: Option<Vec<u8>>,
	_access: Access,
}

/// None when the folder is gone or may no longer be opened.
pub fn open_folder(bookmark: &[u8]) -> Option<SharedFolder> {
	let data = NSData::with_bytes(bookmark);
	let class = AnyClass::get(c"NSURL")?;
	let mut stale = Bool::NO;
	let url: Option<Retained<NSURL>> = unsafe {
		msg_send![
			class,
			URLByResolvingBookmarkData: &*data,
			options: 0usize,
			relativeToURL: std::ptr::null::<AnyObject>(),
			bookmarkDataIsStale: &mut stale,
			error: std::ptr::null_mut::<*mut AnyObject>()
		]
	};
	let url = url?;
	let access = Access::start(&url);
	let renewed = if stale.as_bool() {
		match remember_folder(&url) {
			Ok(Choice::Folder { bookmark, .. }) => Some(bookmark),
			_ => None,
		}
	} else {
		None
	};
	Some(SharedFolder {
		path: url.to_file_path()?,
		renewed,
		_access: access,
	})
}

/// Through the coordinator, which downloads from iCloud and keeps apart what
/// several apps do with one file.
impl Reach for SharedFolder {
	fn reading<T>(
		&self,
		path: &Path,
		read: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T> {
		coordinated(path, read, |coordinator, url, error, block| {
			coordinator.coordinateReadingItemAtURL_options_error_byAccessor(
				url,
				NSFileCoordinatorReadingOptions(0),
				Some(error),
				block,
			);
		})
	}

	fn writing<T>(
		&self,
		path: &Path,
		write: impl FnOnce(&Path) -> io::Result<T>,
	) -> io::Result<T> {
		coordinated(path, write, |coordinator, url, error, block| {
			coordinator.coordinateWritingItemAtURL_options_error_byAccessor(
				url,
				NSFileCoordinatorWritingOptions::ForReplacing,
				Some(error),
				block,
			);
		})
	}
}

type Accessor<'a> = DynBlock<dyn Fn(NonNull<NSURL>) + 'a>;

fn coordinated<T>(
	path: &Path,
	work: impl FnOnce(&Path) -> io::Result<T>,
	coordinate: impl FnOnce(
		&NSFileCoordinator,
		&NSURL,
		&mut Option<Retained<NSError>>,
		&Accessor<'_>,
	),
) -> io::Result<T> {
	let url = NSURL::from_file_path(path)
		.ok_or_else(|| io::Error::other(NO_PATH))?;
	let work = Cell::new(Some(work));
	let done = Cell::new(None);
	let mut error = None;
	{
		let block = StackBlock::new(|url: NonNull<NSURL>| {
			let path = unsafe { url.as_ref() }.to_file_path();
			if let (Some(work), Some(path)) = (work.take(), path) {
				done.set(Some(work(&path)));
			}
		});
		let coordinator = NSFileCoordinator::new();
		coordinate(&coordinator, &url, &mut error, &block);
	}
	done.take().unwrap_or_else(|| {
		if let Some(error) = error {
			tracing::warn!("[archive] shared folder: {}", error.code());
		}
		Err(io::Error::other("the shared file could not be reached"))
	})
}
