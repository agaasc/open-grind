use std::path::PathBuf;
use std::ptr::NonNull;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::Bool;
use objc2_foundation::{NSArray, NSError, NSString, NSURL};
use objc2_user_notifications::{
	UNAuthorizationOptions, UNMutableNotificationContent, UNNotification,
	UNNotificationAttachment, UNNotificationRequest, UNNotificationResponse,
	UNNotificationSound, UNUserNotificationCenter,
};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

use super::LocalNotice;
use crate::api::push::taps::{self, Tapped};
use crate::api::push::{direct, PushError};
use crate::state::AppState;

/// Tells them from those that Grindr or the helper sent.
const PREFIX: &str = "local|";
const CHAT_THREAD_PREFIX: &str = "chat:";

static ACCOUNT: Mutex<Option<String>> = Mutex::new(None);

type Shown = (String, String);

fn center() -> Retained<UNUserNotificationCenter> {
	UNUserNotificationCenter::currentNotificationCenter()
}

fn identifier(thread: &str, id: &str) -> String {
	format!("{PREFIX}{thread}|{id}")
}

fn request_of(notification: &UNNotification) -> Shown {
	let request = notification.request();
	(
		request.identifier().to_string(),
		request.content().threadIdentifier().to_string(),
	)
}

pub fn is_ours(notification: &UNNotification) -> bool {
	request_of(notification).0.starts_with(PREFIX)
}

fn signed_in(app: &AppHandle) -> Option<String> {
	let state = app.try_state::<AppState>()?;
	let sessions = state.client().ok()?.session_receiver();
	let profile_id = sessions.borrow().as_ref()?.credentials.profile_id.clone();
	profile_id
}

/// iOS takes the file over, so it is gone from here right after.
fn picture_file(picture: &str) -> Option<PathBuf> {
	static NEXT: AtomicU64 = AtomicU64::new(0);
	let bytes = STANDARD.decode(picture).ok()?;
	let number = NEXT.fetch_add(1, Ordering::Relaxed);
	let path = std::env::temp_dir().join(format!("notice-{number}.jpg"));
	std::fs::write(&path, bytes).ok()?;
	Some(path)
}

fn attachment(
	path: &std::path::Path,
) -> Option<Retained<UNNotificationAttachment>> {
	let url = NSURL::fileURLWithPath(&NSString::from_str(path.to_str()?));
	// SAFETY: without options there is nothing of a wrong type in them.
	let made = unsafe {
		UNNotificationAttachment::attachmentWithIdentifier_URL_options_error(
			&NSString::from_str("picture"),
			&url,
			None,
		)
	};
	made.map_err(|error| {
		tracing::warn!(
			"[local-notice] no picture: {}",
			error.localizedDescription()
		);
	})
	.ok()
}

fn deliver(notice: &LocalNotice) -> oneshot::Receiver<bool> {
	let content = UNMutableNotificationContent::new();
	content.setTitle(&NSString::from_str(&notice.title));
	content.setBody(&NSString::from_str(&notice.body));
	content.setSound(Some(&UNNotificationSound::defaultSound()));
	content.setThreadIdentifier(&NSString::from_str(&notice.thread));
	let file = notice.picture.as_deref().and_then(picture_file);
	if let Some(attachment) = file.as_deref().and_then(attachment) {
		content.setAttachments(&NSArray::from_retained_slice(&[attachment]));
	}
	let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
		&NSString::from_str(&identifier(&notice.thread, &notice.id)),
		&content,
		None,
	);
	let (sender, receiver) = oneshot::channel();
	let sender = Mutex::new(Some(sender));
	let completion = RcBlock::new(move |error: *mut NSError| {
		if let Some(file) = &file {
			std::fs::remove_file(file).ok();
		}
		if let Some(sender) = taken(&sender) {
			sender.send(error.is_null()).ok();
		}
	});
	center().addNotificationRequest_withCompletionHandler(
		&request,
		Some(&completion),
	);
	receiver
}

fn taken<T>(sender: &Mutex<Option<T>>) -> Option<T> {
	sender.lock().unwrap_or_else(PoisonError::into_inner).take()
}

pub async fn show(
	app: &AppHandle,
	notice: LocalNotice,
) -> Result<(), PushError> {
	*ACCOUNT.lock().unwrap_or_else(PoisonError::into_inner) = signed_in(app);
	let shown = deliver(&notice).await.unwrap_or(false);
	count();
	if shown {
		Ok(())
	} else {
		Err(PushError::Failed)
	}
}

/// Hands over those of ours that are on the screen now.
fn with_shown(then: impl Fn(Vec<Shown>) + Send + Sync + 'static) {
	let completion =
		RcBlock::new(move |delivered: NonNull<NSArray<UNNotification>>| {
			then(
				unsafe { delivered.as_ref() }
					.iter()
					.map(|notification| request_of(&notification))
					.filter(|(identifier, _)| identifier.starts_with(PREFIX))
					.collect(),
			);
		});
	center().getDeliveredNotificationsWithCompletionHandler(&completion);
}

fn set_badge(waiting: usize) {
	center().setBadgeCount_withCompletionHandler(
		isize::try_from(waiting).unwrap_or(0),
		None,
	);
}

/// The number on the icon is how many of them wait.
fn count() {
	with_shown(|shown| set_badge(shown.len()));
}

pub fn withdraw(thread: String, id: Option<String>) {
	with_shown(move |shown| {
		let only = id.as_ref().map(|id| identifier(&thread, id));
		let gone: Vec<Retained<NSString>> = shown
			.iter()
			.filter(|(identifier, of)| match &only {
				Some(only) => identifier == only,
				None => *of == thread,
			})
			.map(|(identifier, _)| NSString::from_str(identifier))
			.collect();
		if !gone.is_empty() {
			center().removeDeliveredNotificationsWithIdentifiers(
				&NSArray::from_retained_slice(&gone),
			);
		}
		set_badge(shown.len() - gone.len());
	});
}

fn listed() -> oneshot::Receiver<Vec<String>> {
	let (sender, receiver) = oneshot::channel();
	let sender = Mutex::new(Some(sender));
	with_shown(move |shown| {
		// Some may have been swiped away since.
		set_badge(shown.len());
		if let Some(sender) = taken(&sender) {
			sender
				.send(shown.into_iter().map(|(_, thread)| thread).collect())
				.ok();
		}
	});
	receiver
}

pub async fn threads() -> Vec<String> {
	listed().await.unwrap_or_default()
}

fn ask() -> oneshot::Receiver<()> {
	let (sender, receiver) = oneshot::channel();
	let sender = Mutex::new(Some(sender));
	let completion = RcBlock::new(move |_: Bool, _: *mut NSError| {
		if let Some(sender) = taken(&sender) {
			sender.send(()).ok();
		}
	});
	center().requestAuthorizationWithOptions_completionHandler(
		UNAuthorizationOptions::Alert
			| UNAuthorizationOptions::Badge
			| UNAuthorizationOptions::Sound,
		&completion,
	);
	receiver
}

pub async fn permission() -> Result<bool, PushError> {
	ask().await.map_err(|_| PushError::Failed)?;
	Ok(direct::notification_permission().await?.granted)
}

/// Whether it was one of ours, which then opens its chat.
pub fn tapped(response: &UNNotificationResponse) -> bool {
	let (identifier, thread) = request_of(&response.notification());
	if !identifier.starts_with(PREFIX) {
		return false;
	}
	let account = ACCOUNT
		.lock()
		.unwrap_or_else(PoisonError::into_inner)
		.clone()
		// The tap itself started the app, and nobody is known yet.
		.or_else(|| {
			let chat = thread.strip_prefix(CHAT_THREAD_PREFIX)?;
			Some(chat.split_once(':')?.0.to_owned())
		});
	if let Some(deeplink) = taps::tapped_deeplink(Tapped {
		thread: &thread,
		signed_in_profile: account.as_deref(),
	}) {
		taps::leave(deeplink);
	}
	count();
	true
}
