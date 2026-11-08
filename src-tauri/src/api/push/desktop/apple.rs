use std::ptr::NonNull;
use std::sync::{Mutex, OnceLock};

use block2::{DynBlock, RcBlock};
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, Bool, NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, AllocAnyThread, DefinedClass};
use objc2_foundation::{NSArray, NSBundle, NSDictionary, NSError, NSString};
use objc2_user_notifications::{
	UNAuthorizationOptions, UNAuthorizationStatus,
	UNMutableNotificationContent, UNNotification,
	UNNotificationDefaultActionIdentifier, UNNotificationPresentationOptions,
	UNNotificationRequest, UNNotificationResponse, UNNotificationSettings,
	UNNotificationSound, UNUserNotificationCenter,
	UNUserNotificationCenterDelegate,
};
use tauri::AppHandle;
use tokio::sync::oneshot;

use super::super::{
	Announcement, NotificationPermission, NotificationPermissionState,
	PushError,
};

#[cfg(target_os = "macos")]
const SETTINGS_PANE: &str =
	"x-apple.systempreferences:com.apple.Notifications-Settings.extension";

#[cfg(target_os = "macos")]
pub fn settings_url(app: &AppHandle) -> Option<String> {
	Some(format!("{SETTINGS_PANE}?id={}", app.config().identifier))
}

// UIApplicationOpenSettingsURLString: the app's own page in Settings, which
// carries its Notifications switch
#[cfg(target_os = "ios")]
pub fn settings_url(_app: &AppHandle) -> Option<String> {
	Some("app-settings:".to_owned())
}

// iOS shows no banner for an app that is on screen, and the chat already
// displays what arrived, so only an app that left the foreground announces
#[cfg(target_os = "ios")]
pub async fn app_active(app: &AppHandle) -> bool {
	use objc2::MainThreadMarker;
	use objc2_ui_kit::{UIApplication, UIApplicationState};

	let (sent, active) = oneshot::channel();
	let asked = app.run_on_main_thread(move || {
		let state = MainThreadMarker::new().map(|main| {
			UIApplication::sharedApplication(main).applicationState()
		});
		let _ = sent.send(state == Some(UIApplicationState::Active));
	});
	asked.is_ok() && active.await.unwrap_or(false)
}

define_class!(
	#[unsafe(super(NSObject))]
	#[name = "OpenGrindNotificationDelegate"]
	#[ivars = AppHandle]
	struct Delegate;

	unsafe impl NSObjectProtocol for Delegate {}

	unsafe impl UNUserNotificationCenterDelegate for Delegate {
		#[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
		fn will_present(
			&self,
			_center: &UNUserNotificationCenter,
			_notification: &UNNotification,
			completion: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
		) {
			completion.call((UNNotificationPresentationOptions::Banner
				| UNNotificationPresentationOptions::List
				| UNNotificationPresentationOptions::Sound,));
		}

		#[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
		fn did_receive(
			&self,
			_center: &UNUserNotificationCenter,
			response: &UNNotificationResponse,
			completion: &DynBlock<dyn Fn()>,
		) {
			let opened = response.actionIdentifier().isEqualToString(unsafe {
				UNNotificationDefaultActionIdentifier
			});
			if opened {
				let request = response.notification().request();
				let tag = request.identifier().to_string();
				super::open(self.ivars(), &tag, carried_deeplink(&request));
			}
			refresh_badge();
			completion.call(());
		}
	}
);

const DEEPLINK_KEY: &str = "deeplink";

// Each message gets a notification of its own, so a sender's earlier ones are
// not replaced by the latest. The identifier is the conversation, a separator
// and the message, and the conversation doubles as the thread that groups them.
const MESSAGE_SEPARATOR: char = '#';

fn identifier_of(announcement: &Announcement) -> String {
	match &announcement.message_id {
		Some(message_id) => {
			format!("{}{MESSAGE_SEPARATOR}{message_id}", announcement.tag)
		}
		None => announcement.tag.clone(),
	}
}

fn conversation_of(identifier: &str) -> &str {
	identifier
		.split_once(MESSAGE_SEPARATOR)
		.map_or(identifier, |(conversation, _)| conversation)
}

fn belongs_to(identifier: &str, tag: &str) -> bool {
	identifier == tag || conversation_of(identifier) == tag
}

// The destination travels inside the notification itself, so tapping one that
// was shown before the app last started still opens the right screen.
fn carried_deeplink(request: &UNNotificationRequest) -> Option<String> {
	let key = NSString::from_str(DEEPLINK_KEY);
	let info = request.content().userInfo();
	let value = info.objectForKey(&key)?;
	value
		.downcast_ref::<NSString>()
		.map(|deeplink| deeplink.to_string())
}

// The icon's number is how many notifications are waiting in the Notification
// Center, so it rises with each one that arrives and falls as they are read,
// withdrawn or dismissed.
#[cfg(target_os = "ios")]
fn set_badge(count: usize) {
	if let Some(center) = bundled_center() {
		center.setBadgeCount_withCompletionHandler(count as isize, None);
	}
}

#[cfg(target_os = "ios")]
fn refresh_badge() {
	let Some(center) = bundled_center() else {
		return;
	};
	let completion =
		RcBlock::new(move |delivered: NonNull<NSArray<UNNotification>>| {
			set_badge(unsafe { delivered.as_ref() }.count());
		});
	center.getDeliveredNotificationsWithCompletionHandler(&completion);
}

// Setting the badge from the app needs iOS 16, and macOS keeps its Dock icon
// as it is.
#[cfg(not(target_os = "ios"))]
fn set_badge(_count: usize) {}

#[cfg(not(target_os = "ios"))]
fn refresh_badge() {}

fn bundled_center() -> Option<Retained<UNUserNotificationCenter>> {
	NSBundle::mainBundle().bundleIdentifier()?;
	Some(UNUserNotificationCenter::currentNotificationCenter())
}

fn once<T: Send + 'static>(
	sent: oneshot::Sender<T>,
) -> impl Fn(T) + Send + Sync + 'static {
	let sent = Mutex::new(Some(sent));
	move |value| {
		if let Some(sent) = sent.lock().unwrap().take() {
			let _ = sent.send(value);
		}
	}
}

pub fn install(app: &AppHandle) {
	static DELEGATE: OnceLock<Retained<Delegate>> = OnceLock::new();
	let Some(center) = bundled_center() else {
		tracing::warn!("[push] no bundle identifier, notifications are off");
		return;
	};
	let delegate = DELEGATE.get_or_init(|| {
		let delegate = Delegate::alloc().set_ivars(app.clone());
		unsafe { msg_send![super(delegate), init] }
	});
	center.setDelegate(Some(ProtocolObject::from_ref(&**delegate)));
}

fn deliver(
	announcement: &Announcement,
) -> Result<oneshot::Receiver<bool>, PushError> {
	let center = bundled_center().ok_or(PushError::UnsupportedPlatform)?;
	let content = UNMutableNotificationContent::new();
	content.setTitle(&NSString::from_str(&announcement.title));
	content.setBody(&NSString::from_str(&announcement.body));
	content.setSound(Some(&UNNotificationSound::defaultSound()));
	let key = NSString::from_str(DEEPLINK_KEY);
	let deeplink = NSString::from_str(&announcement.deeplink);
	let info: Retained<NSDictionary<NSString, NSString>> =
		NSDictionary::from_retained_objects(&[&*key], &[deeplink]);
	// SAFETY: the dictionary holds only strings and the types are phantom.
	let info = unsafe {
		&*(Retained::as_ptr(&info) as *const NSDictionary<AnyObject, AnyObject>)
	};
	// SAFETY: a property list of one string, as the setter requires.
	unsafe { content.setUserInfo(info) };
	content.setThreadIdentifier(&NSString::from_str(&announcement.tag));
	let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
		&NSString::from_str(&identifier_of(announcement)),
		&content,
		None,
	);
	let (sent, delivered) = oneshot::channel();
	let send = once(sent);
	let completion =
		RcBlock::new(move |error: *mut NSError| send(error.is_null()));
	center.addNotificationRequest_withCompletionHandler(
		&request,
		Some(&completion),
	);
	Ok(delivered)
}

pub async fn show(
	_app: &AppHandle,
	announcement: &Announcement,
) -> Result<(), PushError> {
	match deliver(announcement)?.await {
		Ok(true) => {
			refresh_badge();
			Ok(())
		}
		_ => Err(PushError::Failed),
	}
}

pub fn withdraw(_app: &AppHandle, tags: &[String]) {
	let Some(center) = bundled_center() else {
		return;
	};
	let identifiers: Vec<Retained<NSString>> =
		tags.iter().map(|tag| NSString::from_str(tag)).collect();
	center.removeDeliveredNotificationsWithIdentifiers(
		&NSArray::from_retained_slice(&identifiers),
	);
	// The notifications of a conversation carry their message in the
	// identifier, so the rest are found among what is delivered.
	let tags = tags.to_vec();
	let completion =
		RcBlock::new(move |delivered: NonNull<NSArray<UNNotification>>| {
			let Some(center) = bundled_center() else {
				return;
			};
			let waiting = unsafe { delivered.as_ref() }.count();
			let identifiers: Vec<Retained<NSString>> =
				unsafe { delivered.as_ref() }
					.to_vec()
					.iter()
					.map(|notification| notification.request().identifier())
					.filter(|identifier| {
						let identifier = identifier.to_string();
						tags.iter().any(|tag| belongs_to(&identifier, tag))
					})
					.collect();
			if !identifiers.is_empty() {
				center.removeDeliveredNotificationsWithIdentifiers(
					&NSArray::from_retained_slice(&identifiers),
				);
			}
			set_badge(waiting.saturating_sub(identifiers.len()));
		});
	center.getDeliveredNotificationsWithCompletionHandler(&completion);
}

pub fn withdraw_message(
	_app: &AppHandle,
	conversation_id: &str,
	message_id: &str,
) {
	let Some(center) = bundled_center() else {
		return;
	};
	let identifier = NSString::from_str(&format!(
		"{conversation_id}{MESSAGE_SEPARATOR}{message_id}"
	));
	center.removeDeliveredNotificationsWithIdentifiers(
		&NSArray::from_retained_slice(&[identifier]),
	);
	refresh_badge();
}

fn list_delivered() -> Option<oneshot::Receiver<Vec<String>>> {
	let center = bundled_center()?;
	let (sent, listed) = oneshot::channel();
	let send = once(sent);
	let completion =
		RcBlock::new(move |delivered: NonNull<NSArray<UNNotification>>| {
			let tags = unsafe { delivered.as_ref() }
				.to_vec()
				.iter()
				.map(|notification| {
					notification.request().identifier().to_string()
				})
				.collect();
			send(tags);
		});
	center.getDeliveredNotificationsWithCompletionHandler(&completion);
	Some(listed)
}

pub async fn delivered(_app: &AppHandle) -> Option<Vec<String>> {
	// Whatever was dismissed while the app was away is only noticed here
	refresh_badge();
	let mut conversations: Vec<String> = list_delivered()?
		.await
		.ok()?
		.iter()
		.map(|identifier| conversation_of(identifier).to_owned())
		.collect();
	conversations.sort();
	conversations.dedup();
	Some(conversations)
}

fn permission_of(status: UNAuthorizationStatus) -> NotificationPermission {
	match status {
		UNAuthorizationStatus::NotDetermined => NotificationPermission {
			granted: false,
			state: NotificationPermissionState::Prompt,
		},
		UNAuthorizationStatus::Denied => NotificationPermission::settled(false),
		_ => NotificationPermission::settled(true),
	}
}

fn read_settings() -> Result<oneshot::Receiver<UNAuthorizationStatus>, PushError>
{
	let center = bundled_center().ok_or(PushError::UnsupportedPlatform)?;
	let (sent, read) = oneshot::channel();
	let send = once(sent);
	let completion =
		RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
			send(unsafe { settings.as_ref() }.authorizationStatus());
		});
	center.getNotificationSettingsWithCompletionHandler(&completion);
	Ok(read)
}

pub async fn permission(
	_app: &AppHandle,
) -> Result<NotificationPermission, PushError> {
	let status = read_settings()?.await.map_err(|_| PushError::Failed)?;
	Ok(permission_of(status))
}

fn ask() -> Result<oneshot::Receiver<bool>, PushError> {
	let center = bundled_center().ok_or(PushError::UnsupportedPlatform)?;
	let (sent, answered) = oneshot::channel();
	let send = once(sent);
	let completion =
		RcBlock::new(move |granted: Bool, _error: *mut NSError| {
			send(granted.as_bool());
		});
	center.requestAuthorizationWithOptions_completionHandler(
		UNAuthorizationOptions::Alert
			| UNAuthorizationOptions::Badge
			| UNAuthorizationOptions::Sound,
		&completion,
	);
	Ok(answered)
}

pub async fn request_permission(
	app: &AppHandle,
) -> Result<NotificationPermission, PushError> {
	let _ = ask()?.await;
	permission(app).await
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn a_conversation_is_read_back_from_a_message_identifier() {
		assert_eq!(conversation_of("12:34#msg-9"), "12:34");
		assert_eq!(conversation_of("12:34"), "12:34");
		assert_eq!(conversation_of("tap:56"), "tap:56");
	}

	#[test]
	fn a_conversation_owns_its_messages_and_nothing_else() {
		assert!(belongs_to("12:34#msg-9", "12:34"));
		assert!(belongs_to("12:34", "12:34"));
		assert!(!belongs_to("12:345#msg-9", "12:34"));
		assert!(!belongs_to("12:34#msg-9", "12:3"));
		assert!(belongs_to("tap:56", "tap:56"));
	}
}
