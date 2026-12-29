use std::ffi::{c_char, CStr};
use std::path::PathBuf;
use std::ptr::NonNull;
use std::sync::{Mutex, OnceLock, PoisonError};

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::msg_send;
use objc2::runtime::AnyClass;
use objc2_foundation::{NSArray, NSError, NSSet, NSString};
use objc2_user_notifications::{
	UNMutableNotificationContent, UNNotification, UNNotificationAction,
	UNNotificationContent,
	UNNotificationActionOptions, UNNotificationCategory,
	UNNotificationCategoryOptions, UNNotificationRequest,
	UNNotificationResponse, UNNotificationSound,
	UNTimeIntervalNotificationTrigger, UNUserNotificationCenter,
};
use tauri::AppHandle;
use tokio::sync::oneshot;

use super::{answers_file, note, siren, Answer, DoseNotices};
use crate::api::push::{taps, PushError};

/// `health|` with the dose and which one of its reminders it is.
const PREFIX: &str = "health|";
const SOUND: &str = "health-alert.wav";
/// Known to `src/lib/push/own-deeplinks.ts`.
const DEEPLINK: &str = "opengrind://health";
/// How many come after "Snooze", at the same distance.
const AFTER_SNOOZE: u32 = 6;
const AGAIN: &str = "|again";

static FILE: OnceLock<PathBuf> = OnceLock::new();
static ASKED: Mutex<Option<oneshot::Sender<bool>>> = Mutex::new(None);

fn center() -> Retained<UNUserNotificationCenter> {
	UNUserNotificationCenter::currentNotificationCenter()
}

fn now() -> f64 {
	std::time::SystemTime::now()
		.duration_since(std::time::UNIX_EPOCH)
		.map(|since| since.as_secs_f64() * 1000.0)
		.unwrap_or_default()
}

fn prefix_of(group: &str) -> String {
	format!("{PREFIX}{group}|")
}

/// At the start, because a button can wake the app with nothing else ready.
pub fn prepare(app: &AppHandle) {
	if let Some(file) = answers_file(app) {
		FILE.set(file).ok();
	}
}

pub fn is_ours(notification: &UNNotification) -> bool {
	notification
		.request()
		.identifier()
		.to_string()
		.starts_with(PREFIX)
}

fn action(
	id: &str,
	title: &str,
	options: UNNotificationActionOptions,
) -> Retained<UNNotificationAction> {
	UNNotificationAction::actionWithIdentifier_title_options(
		&NSString::from_str(id),
		&NSString::from_str(title),
		options,
	)
}

/// Holds how long "Snooze" is as well, for when the app is not running.
fn category_id(group: &str, snooze: f64) -> String {
	format!("{}{snooze}", prefix_of(group))
}

/// The words on the buttons are different for each medicine.
fn category(dose: &DoseNotices) -> Option<Retained<UNNotificationCategory>> {
	let buttons = dose.buttons.as_ref()?;
	let none = UNNotificationActionOptions::empty();
	let mut actions = vec![
		action("taken", &buttons.taken, none),
		action("snooze", &buttons.snooze, none),
	];
	if let Some(later) = &buttons.later {
		let opens = UNNotificationActionOptions::Foreground;
		actions.push(action("later", later, opens));
	}
	actions.push(action("skip", &buttons.skip, none));
	Some(
		UNNotificationCategory::categoryWithIdentifier_actions_intentIdentifiers_options(
			&NSString::from_str(&category_id(
				&dose.group,
				buttons.snooze_minutes,
			)),
			&NSArray::from_retained_slice(&actions),
			&NSArray::new(),
			UNNotificationCategoryOptions::empty(),
		),
	)
}

fn loud() -> Retained<UNNotificationSound> {
	UNNotificationSound::soundNamed(&NSString::from_str(SOUND))
}

fn content(dose: &DoseNotices, loudly: bool) -> Retained<UNMutableNotificationContent> {
	let content = UNMutableNotificationContent::new();
	content.setTitle(&NSString::from_str(&dose.title));
	content.setBody(&NSString::from_str(&dose.body));
	content.setThreadIdentifier(&NSString::from_str(PREFIX));
	if let Some(buttons) = &dose.buttons {
		content.setCategoryIdentifier(&NSString::from_str(&category_id(
			&dose.group,
			buttons.snooze_minutes,
		)));
	}
	let sound = if loudly {
		loud()
	} else {
		UNNotificationSound::defaultSound()
	};
	content.setSound(Some(&sound));
	content
}

fn request(
	identifier: &str,
	content: &UNNotificationContent,
	seconds: f64,
) -> Retained<UNNotificationRequest> {
	let trigger =
		UNTimeIntervalNotificationTrigger::triggerWithTimeInterval_repeats(
			seconds.max(1.0),
			false,
		);
	UNNotificationRequest::requestWithIdentifier_content_trigger(
		&NSString::from_str(identifier),
		content,
		Some(&trigger),
	)
}

fn taken<T>(sender: &Mutex<Option<T>>) -> Option<T> {
	sender.lock().unwrap_or_else(PoisonError::into_inner).take()
}

fn waiting() -> oneshot::Receiver<Vec<String>> {
	let (sender, receiver) = oneshot::channel();
	let sender = Mutex::new(Some(sender));
	let completion = RcBlock::new(
		move |pending: NonNull<NSArray<UNNotificationRequest>>| {
			// SAFETY: iOS hands over a list that lives during this call.
			let found = unsafe { pending.as_ref() }
				.iter()
				.map(|request| request.identifier().to_string())
				.filter(|identifier| identifier.starts_with(PREFIX))
				.collect();
			if let Some(sender) = taken(&sender) {
				sender.send(found).ok();
			}
		},
	);
	center().getPendingNotificationRequestsWithCompletionHandler(&completion);
	receiver
}

fn names(identifiers: &[String]) -> Retained<NSArray<NSString>> {
	let names: Vec<Retained<NSString>> = identifiers
		.iter()
		.map(|identifier| NSString::from_str(identifier))
		.collect();
	NSArray::from_retained_slice(&names)
}

fn add(request: &UNNotificationRequest) -> oneshot::Receiver<bool> {
	let (sender, receiver) = oneshot::channel();
	let sender = Mutex::new(Some(sender));
	let completion = RcBlock::new(move |error: *mut NSError| {
		if let Some(sender) = taken(&sender) {
			sender.send(error.is_null()).ok();
		}
	});
	center().addNotificationRequest_withCompletionHandler(
		request,
		Some(&completion),
	);
	receiver
}

fn write_sound() -> std::io::Result<()> {
	let Some(home) = std::env::var_os("HOME") else {
		return Err(std::io::ErrorKind::NotFound.into());
	};
	let folder = PathBuf::from(home).join("Library/Sounds");
	let file = folder.join(SOUND);
	if file.exists() {
		return Ok(());
	}
	std::fs::create_dir_all(&folder)?;
	std::fs::write(file, siren::wav())
}

/// The part in Swift, which is there since it is in the same app.
fn alarm() -> Option<&'static AnyClass> {
	AnyClass::get(c"OGHealthAlarm")
}

fn alarms_available() -> bool {
	alarm().is_some_and(|class| {
		// SAFETY: declared so in HealthAlarm.swift.
		unsafe { msg_send![class, isAvailable] }
	})
}

fn replace_alarms(doses: &[DoseNotices]) {
	let Some(class) = alarm() else { return };
	let rings: Vec<serde_json::Value> = doses
		.iter()
		.filter_map(|dose| {
			let buttons = dose.buttons.as_ref()?;
			Some(serde_json::json!({
				"group": dose.group,
				"at": dose.alarm_at?,
				"title": dose.title,
				"taken": buttons.taken,
				"stop": buttons.quiet,
				"snoozeMinutes": buttons.snooze_minutes,
				"sound": SOUND,
			}))
		})
		.collect();
	let text = NSString::from_str(&serde_json::Value::from(rings).to_string());
	// SAFETY: it takes one string, declared so in HealthAlarm.swift.
	unsafe {
		let _: () = msg_send![class, replace: &*text];
	}
}

pub async fn replace(
	app: &AppHandle,
	doses: Vec<DoseNotices>,
) -> Result<(), PushError> {
	prepare(app);
	if let Err(error) = write_sound() {
		tracing::warn!("[health] no sound of its own: {error}");
	}
	let planned: Vec<(String, f64, bool, usize)> = doses
		.iter()
		.enumerate()
		.flat_map(|(index, dose)| {
			let last = dose.times.len().saturating_sub(1);
			dose.times.iter().enumerate().map(move |(number, at)| {
				(
					format!("{}{number}", prefix_of(&dose.group)),
					*at,
					dose.loud_last && number == last,
					index,
				)
			})
		})
		.filter(|(_, at, ..)| *at > now() + 1000.0)
		.collect();
	{
		let categories: Vec<_> = doses.iter().filter_map(category).collect();
		center().setNotificationCategories(&NSSet::from_retained_slice(
			&categories,
		));
	}
	let snoozed = |identifier: &String| {
		// Those after "Snooze" stay as long as the dose is still open.
		identifier.contains(AGAIN)
			&& doses
				.iter()
				.any(|dose| identifier.starts_with(&prefix_of(&dose.group)))
	};
	let gone: Vec<String> = waiting()
		.await
		.map_err(|_| PushError::Failed)?
		.into_iter()
		.filter(|identifier| {
			!planned.iter().any(|(wanted, ..)| wanted == identifier)
				&& !snoozed(identifier)
		})
		.collect();
	if !gone.is_empty() {
		center().removePendingNotificationRequestsWithIdentifiers(&names(&gone));
	}
	for (identifier, at, loudly, index) in planned {
		let done = {
			let content = content(&doses[index], loudly);
			add(&request(&identifier, &content, (at - now()) / 1000.0))
		};
		if !done.await.unwrap_or(false) {
			return Err(PushError::Failed);
		}
	}
	replace_alarms(&doses);
	Ok(())
}

/// Takes back what waits and what is on the screen.
pub fn drop_group(group: &str) {
	drop_notices(group, |_| true);
	if let Some(class) = alarm() {
		let group = NSString::from_str(group);
		// SAFETY: it takes one string, declared so in HealthAlarm.swift.
		unsafe {
			let _: () = msg_send![class, drop: &*group];
		}
	}
}

fn drop_notices(group: &str, also: fn(&str) -> bool) {
	let prefix = prefix_of(group);
	let is_mine = move |identifier: &String| {
		identifier.starts_with(&prefix) && also(identifier)
	};
	let of_these = is_mine.clone();
	let pending = RcBlock::new(
		move |pending: NonNull<NSArray<UNNotificationRequest>>| {
			// SAFETY: iOS hands over a list that lives during this call.
			let found: Vec<String> = unsafe { pending.as_ref() }
				.iter()
				.map(|request| request.identifier().to_string())
				.filter(&of_these)
				.collect();
			center().removePendingNotificationRequestsWithIdentifiers(&names(
				&found,
			));
		},
	);
	center().getPendingNotificationRequestsWithCompletionHandler(&pending);
	let shown =
		RcBlock::new(move |delivered: NonNull<NSArray<UNNotification>>| {
			// SAFETY: as above.
			let found: Vec<String> = unsafe { delivered.as_ref() }
				.iter()
				.map(|shown| shown.request().identifier().to_string())
				.filter(&is_mine)
				.collect();
			center()
				.removeDeliveredNotificationsWithIdentifiers(&names(&found));
		});
	center().getDeliveredNotificationsWithCompletionHandler(&shown);
}

fn answered(group: &str, action: &str) {
	let Some(file) = FILE.get() else {
		tracing::warn!("[health] an answer came before the app was ready");
		return;
	};
	let answer = Answer {
		group: group.to_owned(),
		action: action.to_owned(),
		at: now(),
	};
	if let Err(error) = note(file, answer) {
		tracing::warn!("[health] an answer is lost: {error}");
		return;
	}
	if action != "later" {
		drop_group(group);
	}
	taps::leave(DEEPLINK.to_owned() + "?answer");
}

/// The same words again, after the time that the button says. The loud one
/// keeps its time.
fn snooze(group: &str, notification: &UNNotification) {
	let content = notification.request().content();
	let minutes = content
		.categoryIdentifier()
		.to_string()
		.rsplit_once('|')
		.and_then(|(_, minutes)| minutes.parse().ok())
		.unwrap_or(10.0_f64);
	// They are found only later, when the new ones are there already.
	drop_notices(group, |identifier| !identifier.contains(AGAIN));
	for number in 1..=AFTER_SNOOZE {
		let identifier = format!("{PREFIX}{group}{AGAIN}{number}");
		let seconds = minutes * 60.0 * f64::from(number);
		drop(add(&request(&identifier, &content, seconds)));
	}
}

/// Whether it was one of these, with one of its buttons or a tap on it.
pub fn tapped(response: &UNNotificationResponse) -> bool {
	let notification = response.notification();
	if !is_ours(&notification) {
		return false;
	}
	let identifier = notification.request().identifier().to_string();
	let Some((group, _)) = identifier
		.strip_prefix(PREFIX)
		.and_then(|rest| rest.rsplit_once('|'))
	else {
		return true;
	};
	match response.actionIdentifier().to_string().as_str() {
		"snooze" => snooze(group, &notification),
		action @ ("taken" | "skip" | "later") => answered(group, action),
		"com.apple.UNNotificationDismissActionIdentifier" => {}
		_ => taps::leave(DEEPLINK.to_owned()),
	}
	true
}

pub async fn alarm_permission() -> bool {
	if !alarms_available() {
		return false;
	}
	let (sender, receiver) = oneshot::channel();
	*ASKED.lock().unwrap_or_else(PoisonError::into_inner) = Some(sender);
	if let Some(class) = alarm() {
		// SAFETY: declared so in HealthAlarm.swift.
		unsafe {
			let _: () = msg_send![class, ask];
		}
	}
	receiver.await.unwrap_or(false)
}

/// From the check mark of the alarm, in HealthAlarm.swift.
///
/// # Safety
/// Both are texts that end with a zero.
#[no_mangle]
pub unsafe extern "C" fn og_health_answer(
	group: *const c_char,
	action: *const c_char,
) {
	let text = |text| unsafe { CStr::from_ptr(text) }.to_string_lossy();
	answered(&text(group), &text(action));
}

#[no_mangle]
pub extern "C" fn og_health_alarm_allowed(yes: bool) {
	if let Some(sender) = taken(&ASKED) {
		sender.send(yes).ok();
	}
}
