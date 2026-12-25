use std::cell::RefCell;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, NSObject, NSObjectProtocol};
use objc2::{define_class, msg_send, MainThreadMarker, MainThreadOnly};
use objc2_foundation::{NSArray, NSBundle, NSString};
use tauri::{AppHandle, Manager};

use crate::uikit::{evaluate, on_main_thread, with_webview};
use crate::MAIN_WINDOW_LABEL;

const TAG: &str = "keep-alive";
const MODE: &str = "location";
const THREE_KILOMETERS: f64 = 3000.0;
/// iOS puts the page to sleep on its own. Each call wakes it, so that its
/// timers go on.
const WAKE_EVERY: Duration = Duration::from_secs(2);

/// Goes up with every change, which ends the waking of the one before.
static CHANGE: AtomicU64 = AtomicU64::new(0);

define_class!(
	#[unsafe(super(NSObject))]
	#[thread_kind = MainThreadOnly]
	struct Unread;

	unsafe impl NSObjectProtocol for Unread {}

	impl Unread {
		#[unsafe(method(locationManager:didUpdateLocations:))]
		fn updated(&self, _manager: &AnyObject, _locations: &AnyObject) {}

		#[unsafe(method(locationManager:didFailWithError:))]
		fn failed(&self, _manager: &AnyObject, _error: &AnyObject) {
			tracing::warn!("[{TAG}] no location to follow");
		}
	}
);

struct Following {
	manager: Retained<AnyObject>,
	/// The manager only borrows it.
	_delegate: Retained<Unread>,
}

impl Drop for Following {
	fn drop(&mut self) {
		let _: () = unsafe { msg_send![&*self.manager, stopUpdatingLocation] };
	}
}

thread_local! {
	static FOLLOWING: RefCell<Option<Following>> = const { RefCell::new(None) };
}

/// Asking for it without the mode in Info.plist would end the app.
fn permitted() -> bool {
	let key = NSString::from_str("UIBackgroundModes");
	let modes: Option<Retained<NSArray<NSString>>> = unsafe {
		msg_send![&*NSBundle::mainBundle(), objectForInfoDictionaryKey: &*key]
	};
	modes.is_some_and(|modes| {
		modes.to_vec().iter().any(|mode| mode.to_string() == MODE)
	})
}

fn follow(mtm: MainThreadMarker) -> Option<Following> {
	if !permitted() {
		tracing::warn!("[{TAG}] this build may not run in the background");
		return None;
	}
	let class = AnyClass::get(c"CLLocationManager")?;
	unsafe {
		let manager: Retained<AnyObject> = msg_send![class, new];
		let delegate: Retained<Unread> = msg_send![Unread::alloc(mtm), init];
		let _: () = msg_send![&*manager, setDelegate: &*delegate];
		let _: () = msg_send![&*manager, setDesiredAccuracy: THREE_KILOMETERS];
		let _: () = msg_send![&*manager, setDistanceFilter: THREE_KILOMETERS];
		let _: () = msg_send![
			&*manager,
			setPausesLocationUpdatesAutomatically: false
		];
		let _: () = msg_send![
			&*manager,
			setAllowsBackgroundLocationUpdates: true
		];
		let _: () = msg_send![&*manager, startUpdatingLocation];
		Some(Following {
			manager,
			_delegate: delegate,
		})
	}
}

pub fn set(app: &AppHandle, active: bool) {
	let change = CHANGE.fetch_add(1, Ordering::SeqCst) + 1;
	on_main_thread(app, TAG, move |mtm| {
		FOLLOWING.with_borrow_mut(|following| {
			if !active {
				*following = None;
			} else if following.is_none() {
				*following = follow(mtm);
			}
		});
	});
	if active {
		tauri::async_runtime::spawn(wake(app.clone(), change));
	}
}

async fn wake(app: AppHandle, change: u64) {
	while CHANGE.load(Ordering::SeqCst) == change {
		tokio::time::sleep(WAKE_EVERY).await;
		if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
			with_webview(&window, TAG, |_, page| evaluate(&page, "void 0"));
		}
	}
}
