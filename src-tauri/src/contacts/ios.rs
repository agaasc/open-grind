use std::cell::{Cell, RefCell};

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, NSObject, NSObjectProtocol};
use objc2::{
	define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly,
};
use objc2_foundation::{NSArray, NSString};
use objc2_ui_kit::UIViewController;
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use crate::presenting::{present_on_top, Presentation};
use crate::private_history::{Outcome, PrivateHistoryError};
use crate::MAIN_WINDOW_LABEL;

#[link(name = "ContactsUI", kind = "framework")]
extern "C" {}

/// The value of CNContactPhoneNumbersKey.
const PHONE_NUMBERS: &str = "phoneNumbers";
const HAS_ONE: &str = "phoneNumbers.@count > 0";
/// With more than one the person chooses which.
const HAS_ONLY_ONE: &str = "phoneNumbers.@count == 1";

const ALREADY_OPEN: &str = "the contacts are already open";
const NO_PICKER: &str = "there is no contact picker";

type Answer = Result<Option<String>, &'static str>;

struct Choosing {
	answer: Cell<Option<oneshot::Sender<Answer>>>,
}

thread_local! {
	static CHOOSING: RefCell<Option<Retained<Chooser>>> =
		const { RefCell::new(None) };
}

define_class!(
	#[unsafe(super(NSObject))]
	#[thread_kind = MainThreadOnly]
	#[ivars = Choosing]
	struct Chooser;

	unsafe impl NSObjectProtocol for Chooser {}

	impl Chooser {
		#[unsafe(method(contactPicker:didSelectContact:))]
		fn did_select_contact(&self, _picker: &AnyObject, contact: &AnyObject) {
			let numbers: Option<Retained<NSArray<AnyObject>>> =
				unsafe { msg_send![contact, phoneNumbers] };
			let number = numbers
				.and_then(|numbers| numbers.firstObject())
				.and_then(|labeled| unsafe { msg_send![&*labeled, value] })
				.and_then(|number: Retained<AnyObject>| digits(&number));
			self.answer(Ok(number));
		}

		#[unsafe(method(contactPicker:didSelectContactProperty:))]
		fn did_select_property(
			&self,
			_picker: &AnyObject,
			property: &AnyObject,
		) {
			let number: Option<Retained<AnyObject>> =
				unsafe { msg_send![property, value] };
			self.answer(Ok(number.and_then(|number| digits(&number))));
		}

		#[unsafe(method(contactPickerDidCancel:))]
		fn did_cancel(&self, _picker: &AnyObject) {
			self.answer(Ok(None));
		}
	}
);

/// The text of a CNPhoneNumber.
fn digits(number: &AnyObject) -> Option<String> {
	let class = AnyClass::get(c"CNPhoneNumber")?;
	let is_number: bool = unsafe { msg_send![number, isKindOfClass: class] };
	if !is_number {
		return None;
	}
	let text: Option<Retained<NSString>> =
		unsafe { msg_send![number, stringValue] };
	text.map(|text| text.to_string())
}

impl Chooser {
	fn new(mtm: MainThreadMarker, choosing: Choosing) -> Retained<Self> {
		let this = Self::alloc(mtm).set_ivars(choosing);
		unsafe { msg_send![super(this), init] }
	}

	fn answer(&self, answer: Answer) {
		if let Some(sender) = self.ivars().answer.take() {
			let _ = sender.send(answer);
		}
		// UIKit is still calling this very object.
		let _ = CHOOSING.take().map(Retained::autorelease_ptr);
	}
}

fn predicate(format: &str) -> Option<Retained<AnyObject>> {
	let class = AnyClass::get(c"NSPredicate")?;
	let format = NSString::from_str(format);
	unsafe {
		msg_send![
			class,
			predicateWithFormat: &*format,
			argumentArray: std::ptr::null::<AnyObject>()
		]
	}
}

fn picker(chooser: &Chooser) -> Option<Retained<UIViewController>> {
	let class = AnyClass::get(c"CNContactPickerViewController")?;
	let picker: Option<Retained<UIViewController>> =
		unsafe { msg_send![class, new] };
	let picker = picker?;
	let keys =
		NSArray::from_retained_slice(&[NSString::from_str(PHONE_NUMBERS)]);
	let (has_one, only_one) = (predicate(HAS_ONE)?, predicate(HAS_ONLY_ONE)?);
	unsafe {
		let _: () = msg_send![&*picker, setDisplayedPropertyKeys: &*keys];
		let _: () =
			msg_send![&*picker, setPredicateForEnablingContact: &*has_one];
		let _: () = msg_send![
			&*picker,
			setPredicateForSelectionOfContact: &*only_one
		];
		let _: () = msg_send![&*picker, setDelegate: chooser];
	}
	Some(picker)
}

fn present(
	mtm: MainThreadMarker,
	host: Retained<UIViewController>,
	answer: oneshot::Sender<Answer>,
) {
	if CHOOSING.with(|current| current.borrow().is_some()) {
		let _ = answer.send(Err(ALREADY_OPEN));
		return;
	}
	let chooser = Chooser::new(
		mtm,
		Choosing {
			answer: Cell::new(Some(answer)),
		},
	);
	let Some(controller) = picker(&chooser) else {
		chooser.answer(Err(NO_PICKER));
		return;
	};
	CHOOSING.set(Some(chooser.clone()));
	present_on_top(Presentation {
		host,
		controller,
		shown: move |shown| {
			if let Err(message) = shown {
				chooser.answer(Err(message));
			}
		},
	});
}

pub async fn pick(app: &AppHandle) -> Outcome<Option<String>> {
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
			tracing::warn!("[contacts] {message}");
			PrivateHistoryError::Failed
		})
}
