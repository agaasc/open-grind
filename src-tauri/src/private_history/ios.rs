//! The key in the keychain behind Face ID, the black screen in the app
//! switcher and the shake that hides everything.

use std::cell::RefCell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;

use objc2::ffi::class_replaceMethod;
use objc2::rc::{Retained, Weak};
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{
	class, msg_send, sel, ClassType, MainThreadMarker, MainThreadOnly,
};
use objc2_ui_kit::{
	UIApplicationDidBecomeActiveNotification,
	UIApplicationWillResignActiveNotification, UIColor, UIEventSubtype, UIView,
	UIWindow,
};
use security_framework::access_control::{ProtectionMode, SecAccessControl};
use security_framework::passwords::{
	delete_generic_password, generic_password, set_generic_password,
	set_generic_password_options, AccessControlOptions, PasswordOptions,
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use super::{is_unlocked, Outcome, PrivateHistoryError, Protection};
use crate::storage::per_copy;
use crate::uikit::{observe, with_webview, Observer};

const SERVICE: &str = per_copy(
	"org.opengrind.private-history",
	"org.opengrind.private-history.second",
);
const ACCOUNT: &str = if cfg!(demo) { "demo" } else { "secret" };
const SWITCH_SERVICE: &str = per_copy(
	"org.opengrind.account-switch",
	"org.opengrind.account-switch.second",
);
const HEALTH_SERVICE: &str =
	per_copy("org.opengrind.health", "org.opengrind.health.second");
const SHAKEN: &str = "private-history-shaken";

const ITEM_NOT_FOUND: i32 = -25300;
const AUTH_FAILED: i32 = -25293;
const USER_CANCELLED: i32 = -128;
const INTERACTION_NOT_ALLOWED: i32 = -25308;
const NOT_AVAILABLE: i32 = -25291;

fn refused(error: security_framework::base::Error) -> PrivateHistoryError {
	match error.code() {
		ITEM_NOT_FOUND => PrivateHistoryError::KeyLost,
		USER_CANCELLED | AUTH_FAILED | INTERACTION_NOT_ALLOWED => {
			PrivateHistoryError::Cancelled
		}
		NOT_AVAILABLE => PrivateHistoryError::NoDeviceLock,
		code => {
			tracing::warn!("[private-history] keychain answered {code}");
			PrivateHistoryError::Failed
		}
	}
}

/// Shows Face ID, so it must not run on the main thread.
pub fn load() -> Outcome<Vec<u8>> {
	load_of(SERVICE)
}

pub fn save(secret: &[u8], protection: Protection) -> Outcome<()> {
	save_of(SERVICE, secret, protection)
}

pub fn delete() -> Outcome<()> {
	delete_of(SERVICE)
}

/// Asks before switching to another account. Nothing in it is a secret.
pub fn guard_switching(enabled: bool) -> Outcome<()> {
	if !enabled {
		return delete_of(SWITCH_SERVICE);
	}
	let protection = Protection {
		current_biometrics_only: false,
		passcode: true,
	};
	save_of(SWITCH_SERVICE, b"asked", protection)
}

pub fn confirm_switching() -> Outcome<()> {
	load_of(SWITCH_SERVICE).map(drop)
}

/// Asks who it is before the health data show. Nothing in it is a secret, and
/// it is only there from the first time on.
pub fn confirm_health() -> Outcome<()> {
	if gate::IS_USED {
		return gate::pass();
	}
	ask_who()
}

/// Always asks, whatever is open.
pub(crate) fn ask_who() -> Outcome<()> {
	match load_of(HEALTH_SERVICE) {
		Err(PrivateHistoryError::KeyLost) => {
			let protection = Protection {
				current_biometrics_only: false,
				passcode: true,
			};
			save_of(HEALTH_SERVICE, b"asked", protection)?;
			load_of(HEALTH_SERVICE).map(drop)
		}
		answer => answer.map(drop),
	}
}

/// MyMeets asks once for the whole app. Its keys lie in the keychain without a
/// question of their own, and nothing hands them out before the one was
/// answered.
pub(crate) mod gate {
	use super::{ask_who, AtomicBool, Ordering, Outcome};

	pub const IS_USED: bool = cfg!(feature = "mymeets");
	static OPEN: AtomicBool = AtomicBool::new(false);

	pub fn pass() -> Outcome<()> {
		if !OPEN.load(Ordering::Acquire) {
			ask_who()?;
			OPEN.store(true, Ordering::Release);
		}
		Ok(())
	}

	pub fn close() {
		OPEN.store(false, Ordering::Release);
	}
}

pub(crate) fn load_of(service: &str) -> Outcome<Vec<u8>> {
	if gate::IS_USED && service != HEALTH_SERVICE {
		gate::pass()?;
	}
	generic_password(PasswordOptions::new_generic_password(service, ACCOUNT))
		.map_err(refused)
}

pub(crate) fn save_of(
	service: &str,
	secret: &[u8],
	protection: Protection,
) -> Outcome<()> {
	if gate::IS_USED && service != HEALTH_SERVICE {
		delete_of(service)?;
		return set_generic_password(service, ACCOUNT, secret).map_err(refused);
	}
	let mut guard = if protection.current_biometrics_only {
		AccessControlOptions::BIOMETRY_CURRENT_SET
	} else {
		AccessControlOptions::BIOMETRY_ANY
	};
	if protection.passcode {
		guard |=
			AccessControlOptions::OR | AccessControlOptions::DEVICE_PASSCODE;
	}
	let guard = SecAccessControl::create_with_protection(
		Some(ProtectionMode::AccessibleWhenPasscodeSetThisDeviceOnly),
		guard.bits(),
	)
	.map_err(|_| PrivateHistoryError::NoDeviceLock)?;
	// An item keeps the guard it was made with, so it is made anew.
	delete_of(service)?;
	let mut options = PasswordOptions::new_generic_password(service, ACCOUNT);
	options.set_access_control(guard);
	set_generic_password_options(secret, options).map_err(refused)
}

fn delete_of(service: &str) -> Outcome<()> {
	match delete_generic_password(service, ACCOUNT) {
		Err(error) if error.code() != ITEM_NOT_FOUND => Err(refused(error)),
		_ => Ok(()),
	}
}

static COVERS: AtomicBool = AtomicBool::new(true);

pub fn set_cover(enabled: bool) {
	COVERS.store(enabled, Ordering::Relaxed);
}

thread_local! {
	static WATCH: RefCell<Option<[Observer; 2]>> = const { RefCell::new(None) };
	static COVER: RefCell<Option<Retained<UIView>>> = const { RefCell::new(None) };
}

fn uncover() {
	if let Some(cover) = COVER.take() {
		cover.removeFromSuperview();
	}
}

fn cover(mtm: MainThreadMarker, webview: &UIView) {
	uncover();
	let history = COVERS.load(Ordering::Relaxed) && is_unlocked();
	if !history && !crate::photo_vault::covers() {
		return;
	}
	let Some(window) = webview.window() else {
		return;
	};
	let cover = UIView::initWithFrame(UIView::alloc(mtm), window.bounds());
	cover.setBackgroundColor(Some(&UIColor::blackColor()));
	window.addSubview(&cover);
	COVER.set(Some(cover));
}

static APP: OnceLock<AppHandle> = OnceLock::new();
static MOTION_ENDED: OnceLock<Option<Imp>> = OnceLock::new();

type MotionEnded = unsafe extern "C-unwind" fn(
	&AnyObject,
	Sel,
	UIEventSubtype,
	*mut AnyObject,
);

unsafe extern "C-unwind" fn motion_ended(
	this: &AnyObject,
	selector: Sel,
	motion: UIEventSubtype,
	event: *mut AnyObject,
) {
	if motion == UIEventSubtype::MotionShake && is_unlocked() {
		if let Some(app) = APP.get() {
			app.emit(SHAKEN, ()).ok();
		}
	}
	match MOTION_ENDED.get().copied().flatten() {
		Some(original) => unsafe {
			let original: MotionEnded = std::mem::transmute(original);
			original(this, selector, motion, event);
		},
		None => unsafe {
			let _: () = msg_send![
				super(this, class!(UIView)),
				motionEnded: motion,
				withEvent: event
			];
		},
	}
}

/// Shakes travel up to the window, whatever had the focus.
fn listen_for_shakes() {
	MOTION_ENDED.get_or_init(|| unsafe {
		class_replaceMethod(
			std::ptr::from_ref::<AnyClass>(UIWindow::class()).cast_mut(),
			sel!(motionEnded:withEvent:),
			std::mem::transmute::<MotionEnded, Imp>(motion_ended),
			c"v@:q@".as_ptr(),
		)
	});
}

pub fn install(window: &WebviewWindow) {
	APP.set(window.app_handle().clone()).ok();
	with_webview(window, "private-history", |_, webview| {
		listen_for_shakes();
		let webview = Weak::new(&*webview);
		let leaving = observe(
			unsafe { UIApplicationWillResignActiveNotification },
			move |mtm, _| {
				if let Some(webview) = webview.load() {
					cover(mtm, &webview);
				}
			},
		);
		let returning = observe(
			unsafe { UIApplicationDidBecomeActiveNotification },
			|_, _| uncover(),
		);
		WATCH.set(Some([leaving, returning]));
	});
}
