//! The camera, only to read the QR code another device shows. Nothing is
//! recorded or kept.

use std::cell::{Cell, RefCell};

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, NSObjectProtocol};
use objc2::{
	define_class, msg_send, sel, DefinedClass, MainThreadMarker, MainThreadOnly,
};
use objc2_core_foundation::CGRect;
use objc2_foundation::{NSArray, NSString};
use objc2_ui_kit::{UIColor, UIViewController};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use crate::presenting::{present_on_top, Presentation};
use crate::private_history::{Outcome, PrivateHistoryError};
use crate::MAIN_WINDOW_LABEL;

#[link(name = "AVFoundation", kind = "framework")]
extern "C" {}

const VIDEO: &str = "vide";
const QR: &str = "org.iso.QRCode";
const FILL: &str = "AVLayerVideoGravityResizeAspectFill";

const NO_CAMERA: &str = "no camera may be used";
const ALREADY_OPEN: &str = "the scanner is already open";

type Answer = Result<Option<String>, &'static str>;

struct Scanning {
	answer: Cell<Option<oneshot::Sender<Answer>>>,
	session: Retained<AnyObject>,
	preview: Retained<AnyObject>,
}

thread_local! {
	static SCANNING: RefCell<Option<Retained<Scanner>>> =
		const { RefCell::new(None) };
}

define_class!(
	#[unsafe(super(UIViewController))]
	#[thread_kind = MainThreadOnly]
	#[ivars = Scanning]
	struct Scanner;

	unsafe impl NSObjectProtocol for Scanner {}

	impl Scanner {
		#[unsafe(method(viewDidLayoutSubviews))]
		fn view_did_layout_subviews(&self) {
			let _: () =
				unsafe { msg_send![super(self), viewDidLayoutSubviews] };
			if let Some(view) = self.view() {
				let bounds: CGRect = view.bounds();
				let _: () = unsafe {
					msg_send![&*self.ivars().preview, setFrame: bounds]
				};
			}
		}

		#[unsafe(method(viewDidDisappear:))]
		fn view_did_disappear(&self, animated: bool) {
			let _: () =
				unsafe { msg_send![super(self), viewDidDisappear: animated] };
			self.finish(Ok(None));
		}

		#[unsafe(method(captureOutput:didOutputMetadataObjects:fromConnection:))]
		fn did_output(
			&self,
			_output: &AnyObject,
			objects: &NSArray<AnyObject>,
			_connection: &AnyObject,
		) {
			let read = (0..objects.count()).find_map(|index| {
				let object = objects.objectAtIndex(index);
				let text: Option<Retained<NSString>> =
					unsafe { msg_send![&*object, stringValue] };
				text.map(|text| text.to_string())
			});
			if let Some(text) = read {
				self.finish(Ok(Some(text)));
				self.dismissViewControllerAnimated_completion(true, None);
			}
		}
	}
);

impl Scanner {
	fn finish(&self, answer: Answer) {
		if let Some(sender) = self.ivars().answer.take() {
			let _ = sender.send(answer);
			let _: () =
				unsafe { msg_send![&*self.ivars().session, stopRunning] };
		}
		let current = SCANNING.take();
		drop(current.map(Retained::autorelease_ptr));
	}
}

fn new_object(class: &AnyClass) -> Retained<AnyObject> {
	unsafe { msg_send![class, new] }
}

/// A session that reads QR codes, and the picture of the camera.
fn capture() -> Option<(
	Retained<AnyObject>,
	Retained<AnyObject>,
	Retained<AnyObject>,
)> {
	let session = new_object(AnyClass::get(c"AVCaptureSession")?);
	let device: Option<Retained<AnyObject>> = unsafe {
		msg_send![
			AnyClass::get(c"AVCaptureDevice")?,
			defaultDeviceWithMediaType: &*NSString::from_str(VIDEO)
		]
	};
	let input: Option<Retained<AnyObject>> = unsafe {
		msg_send![
			AnyClass::get(c"AVCaptureDeviceInput")?,
			deviceInputWithDevice: &*device?,
			error: std::ptr::null_mut::<*mut AnyObject>()
		]
	};
	let input = input?;
	let output = new_object(AnyClass::get(c"AVCaptureMetadataOutput")?);
	unsafe {
		let takes: bool = msg_send![&*session, canAddInput: &*input];
		if !takes {
			return None;
		}
		let _: () = msg_send![&*session, addInput: &*input];
		let gives: bool = msg_send![&*session, canAddOutput: &*output];
		if !gives {
			return None;
		}
		let _: () = msg_send![&*session, addOutput: &*output];
		let preview: Retained<AnyObject> = msg_send![
			AnyClass::get(c"AVCaptureVideoPreviewLayer")?,
			layerWithSession: &*session
		];
		let _: () = msg_send![
			&*preview,
			setVideoGravity: &*NSString::from_str(FILL)
		];
		Some((session, output, preview))
	}
}

fn present(
	mtm: MainThreadMarker,
	host: Retained<UIViewController>,
	answer: oneshot::Sender<Answer>,
) {
	if SCANNING.with(|current| current.borrow().is_some()) {
		let _ = answer.send(Err(ALREADY_OPEN));
		return;
	}
	let Some((session, output, preview)) = capture() else {
		let _ = answer.send(Err(NO_CAMERA));
		return;
	};
	let scanner: Retained<Scanner> = {
		let this = Scanner::alloc(mtm).set_ivars(Scanning {
			answer: Cell::new(Some(answer)),
			session: session.clone(),
			preview: preview.clone(),
		});
		unsafe { msg_send![super(this), init] }
	};
	if let Some(view) = scanner.view() {
		view.setBackgroundColor(Some(&UIColor::blackColor()));
		unsafe {
			let layer: Retained<AnyObject> = msg_send![&*view, layer];
			let _: () = msg_send![&*layer, addSublayer: &*preview];
		}
	}
	unsafe {
		let _: () = msg_send![
			&*output,
			setMetadataObjectsDelegate: &*scanner,
			queue: main_queue()
		];
		// Only offered once the output belongs to a session with a camera.
		let codes = NSArray::from_retained_slice(&[NSString::from_str(QR)]);
		let _: () = msg_send![&*output, setMetadataObjectTypes: &*codes];
		// Starting blocks for a moment, so it leaves the main thread.
		let _: () = msg_send![
			&*session,
			performSelectorInBackground: sel!(startRunning),
			withObject: std::ptr::null::<AnyObject>()
		];
	}
	SCANNING.set(Some(scanner.clone()));
	present_on_top(Presentation {
		host,
		controller: Retained::into_super(scanner.clone()),
		shown: move |shown| {
			if let Err(message) = shown {
				scanner.finish(Err(message));
			}
		},
	});
}

fn main_queue() -> *mut AnyObject {
	extern "C" {
		static mut _dispatch_main_q: AnyObject;
	}
	&raw mut _dispatch_main_q
}

/// What the QR code says, or None when the person closed the camera.
pub async fn scan(app: &AppHandle) -> Outcome<Option<String>> {
	if !may_use_camera().await {
		return Err(PrivateHistoryError::NoCamera);
	}
	let main = app
		.get_webview_window(MAIN_WINDOW_LABEL)
		.ok_or(PrivateHistoryError::Failed)?;
	let (answer, answered) = oneshot::channel();
	main.with_webview(move |webview| {
		let host = webview.view_controller().cast::<UIViewController>();
		let host = unsafe { Retained::retain(host) };
		if let (Some(mtm), Some(host)) = (MainThreadMarker::new(), host) {
			present(mtm, host, answer);
		}
	})?;
	answered
		.await
		.map_err(|_| PrivateHistoryError::Failed)?
		.map_err(|message| {
			tracing::warn!("[archive] scanner: {message}");
			PrivateHistoryError::NoCamera
		})
}

async fn may_use_camera() -> bool {
	let (answer, answered) = oneshot::channel();
	{
		let Some(class) = AnyClass::get(c"AVCaptureDevice") else {
			return false;
		};
		let answer = std::sync::Mutex::new(Some(answer));
		let block =
			block2::RcBlock::new(move |granted: objc2::runtime::Bool| {
				let sender =
					answer.lock().ok().and_then(|mut sender| sender.take());
				if let Some(sender) = sender {
					let _ = sender.send(granted.as_bool());
				}
			});
		let _: () = unsafe {
			msg_send![
				class,
				requestAccessForMediaType: &*NSString::from_str(VIDEO),
				completionHandler: &*block
			]
		};
	}
	answered.await.unwrap_or(false)
}
