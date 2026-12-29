//! The key behind Face ID, the Photos app and the share sheet.

use std::cell::Cell;
use std::path::Path;

use block2::RcBlock;
use objc2::rc::{Allocated, Retained};
use objc2::runtime::{AnyClass, AnyObject, Bool, NSObject};
use objc2::{
	extern_class, extern_methods, msg_send, MainThreadMarker, MainThreadOnly,
};
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_foundation::{NSArray, NSString, NSURL};
use objc2_ui_kit::{UIResponder, UIViewController};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use super::Copy;
use crate::presenting::{present_on_top, Presentation};
use crate::private_history::ios::{load_of, save_of};
use crate::private_history::{Outcome, PrivateHistoryError, Protection};
use crate::storage::per_copy;
use crate::MAIN_WINDOW_LABEL;

const SERVICE: &str = per_copy(
	"org.opengrind.photo-vault",
	"org.opengrind.photo-vault.second",
);

const ADD_ONLY: isize = 1;
const AUTHORIZED: isize = 3;
const LIMITED: isize = 4;

pub fn load_key() -> Outcome<Vec<u8>> {
	load_of(SERVICE)
}

/// Any enrolled face opens it, and the passcode when Face ID does not work:
/// nothing here has a recovery code that could bring a lost key back.
pub fn save_key(secret: &[u8]) -> Outcome<()> {
	let protection = Protection {
		passcode: true,
		current_biometrics_only: false,
	};
	save_of(SERVICE, secret, protection)
}

fn url_of(path: &Path) -> Outcome<Retained<NSURL>> {
	NSURL::from_file_path(path).ok_or(PrivateHistoryError::Failed)
}

fn photos_class(name: &std::ffi::CStr) -> Outcome<&'static AnyClass> {
	AnyClass::get(name).ok_or(PrivateHistoryError::NoPhotos)
}

/// Asks only to add, so the app never sees what is in the library.
fn ask_to_add(answer: oneshot::Sender<bool>) -> Outcome<()> {
	let library = photos_class(c"PHPhotoLibrary")?;
	let answer = Cell::new(Some(answer));
	let asked = RcBlock::new(move |status: isize| {
		if let Some(answer) = answer.take() {
			let _ = answer.send(matches!(status, AUTHORIZED | LIMITED));
		}
	});
	let _: () = unsafe {
		msg_send![
			library,
			requestAuthorizationForAccessLevel: ADD_ONLY,
			handler: &*asked
		]
	};
	Ok(())
}

fn add(copies: Vec<Copy>, answer: oneshot::Sender<bool>) -> Outcome<()> {
	let library = photos_class(c"PHPhotoLibrary")?;
	let request = photos_class(c"PHAssetChangeRequest")?;
	let urls = copies
		.iter()
		.map(|copy| Ok((url_of(&copy.path)?, copy.video)))
		.collect::<Outcome<Vec<_>>>()?;
	let changes = RcBlock::new(move || {
		for (url, video) in &urls {
			let _: Option<Retained<AnyObject>> = unsafe {
				if *video {
					msg_send![
						request,
						creationRequestForAssetFromVideoAtFileURL: &**url
					]
				} else {
					msg_send![
						request,
						creationRequestForAssetFromImageAtFileURL: &**url
					]
				}
			};
		}
	});
	let answer = Cell::new(Some(answer));
	let done = RcBlock::new(move |saved: Bool, _error: *mut AnyObject| {
		if let Some(answer) = answer.take() {
			let _ = answer.send(saved.as_bool());
		}
	});
	unsafe {
		let shared: Retained<AnyObject> =
			msg_send![library, sharedPhotoLibrary];
		let _: () = msg_send![
			&*shared,
			performChanges: &*changes,
			completionHandler: &*done
		];
	}
	Ok(())
}

pub async fn save_to_photos(copies: Vec<Copy>) -> Outcome<()> {
	let (answer, answered) = oneshot::channel();
	ask_to_add(answer)?;
	if !answered.await.unwrap_or(false) {
		return Err(PrivateHistoryError::NoPhotos);
	}
	let (answer, answered) = oneshot::channel();
	add(copies, answer)?;
	if answered.await.unwrap_or(false) {
		Ok(())
	} else {
		Err(PrivateHistoryError::Failed)
	}
}

extern_class!(
	#[unsafe(super(UIViewController, UIResponder, NSObject))]
	#[thread_kind = MainThreadOnly]
	struct UIActivityViewController;
);

impl UIActivityViewController {
	extern_methods!(
		#[unsafe(method(initWithActivityItems:applicationActivities:))]
		fn init_with_items(
			this: Allocated<Self>,
			items: &NSArray<NSURL>,
			activities: Option<&NSArray<AnyObject>>,
		) -> Retained<Self>;
	);
}

type Answer = Cell<Option<oneshot::Sender<bool>>>;

fn present(
	mtm: MainThreadMarker,
	host: Retained<UIViewController>,
	copies: &[Copy],
	answer: oneshot::Sender<bool>,
) {
	let urls: Vec<_> = copies
		.iter()
		.filter_map(|copy| NSURL::from_file_path(&copy.path))
		.collect();
	let sheet = UIActivityViewController::init_with_items(
		UIActivityViewController::alloc(mtm),
		&NSArray::from_retained_slice(&urls),
		None,
	);
	let answer: std::rc::Rc<Answer> = std::rc::Rc::new(Cell::new(Some(answer)));
	let closed = answer.clone();
	let finished = RcBlock::new(
		move |_: *mut NSString,
		      completed: Bool,
		      _: *mut AnyObject,
		      _: *mut AnyObject| {
			if let Some(answer) = closed.take() {
				let _ = answer.send(completed.as_bool());
			}
		},
	);
	unsafe {
		let _: () = msg_send![
			&*sheet,
			setCompletionWithItemsHandler: &*finished
		];
		// An iPad shows it as a bubble, which has to point at something.
		let bubble: Option<Retained<AnyObject>> =
			msg_send![&*sheet, popoverPresentationController];
		if let (Some(bubble), Some(view)) = (bubble, host.view()) {
			let bounds = view.bounds();
			let middle = CGRect::new(
				CGPoint::new(
					bounds.size.width / 2.0,
					bounds.size.height - 60.0,
				),
				CGSize::new(1.0, 1.0),
			);
			let _: () = msg_send![&*bubble, setSourceView: &*view];
			let _: () = msg_send![&*bubble, setSourceRect: middle];
		}
	}
	present_on_top(Presentation {
		host,
		controller: Retained::into_super(sheet),
		shown: move |shown: Result<(), &'static str>| {
			// Dropped without an answer, which reads as a failure.
			if shown.is_err() {
				drop(answer.take());
			}
		},
	});
}

/// False when the person closed the sheet.
pub async fn share(app: &AppHandle, copies: Vec<Copy>) -> Outcome<bool> {
	let main = app
		.get_webview_window(MAIN_WINDOW_LABEL)
		.ok_or(PrivateHistoryError::Failed)?;
	let (answer, answered) = oneshot::channel();
	main.with_webview(move |webview| {
		let host = webview.view_controller().cast::<UIViewController>();
		let host = unsafe { Retained::retain(host) };
		if let (Some(mtm), Some(host)) = (MainThreadMarker::new(), host) {
			present(mtm, host, &copies, answer);
		}
	})?;
	answered.await.map_err(|_| PrivateHistoryError::Failed)
}
