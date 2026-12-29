//! Notifications that the app makes itself, while it goes on in the background.
//!
//! Nothing leaves the device for them. So they can show the name and the
//! picture that are only known here. iOS keeps a copy of the picture for as
//! long as the notification is there.

use serde::Deserialize;
use tauri::AppHandle;

use crate::error::AppError;

#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalNotice {
	/// `chat:` with the conversation, or `taps`.
	thread: String,
	/// Of the message, so that each one shows.
	id: String,
	title: String,
	body: String,
	/// A JPEG in base64.
	picture: Option<String>,
}

#[tauri::command]
pub async fn local_notice_show(
	app: AppHandle,
	notice: LocalNotice,
) -> Result<(), AppError> {
	#[cfg(target_os = "ios")]
	ios::show(&app, notice).await?;
	#[cfg(not(target_os = "ios"))]
	let _ = (app, notice);
	Ok(())
}

/// One that iOS shows at its time, also while the app is closed.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
#[derive(Debug, Deserialize)]
pub struct ScheduledNotice {
	/// The same for a changed one, so that it takes the place of the old.
	id: String,
	/// In milliseconds since 1970.
	at: f64,
	title: String,
	body: String,
	/// A JPEG in base64.
	picture: Option<String>,
}

/// These and no others wait from now on.
#[tauri::command]
pub async fn local_notice_schedule(
	notices: Vec<ScheduledNotice>,
) -> Result<(), AppError> {
	#[cfg(target_os = "ios")]
	ios::schedule(notices).await?;
	#[cfg(not(target_os = "ios"))]
	let _ = notices;
	Ok(())
}

/// Takes back those of one thread, or only the one of a message.
#[tauri::command]
pub fn local_notice_withdraw(thread: String, id: Option<String>) {
	#[cfg(target_os = "ios")]
	ios::withdraw(thread, id);
	#[cfg(not(target_os = "ios"))]
	let _ = (thread, id);
}

/// The threads that still have one.
#[tauri::command]
pub async fn local_notice_threads() -> Vec<String> {
	#[cfg(target_os = "ios")]
	return ios::threads().await;
	#[cfg(not(target_os = "ios"))]
	Vec::new()
}

/// Whether they may show, after asking for it when nobody did yet.
#[tauri::command]
pub async fn local_notice_permission() -> Result<bool, AppError> {
	#[cfg(target_os = "ios")]
	return Ok(ios::permission().await?);
	#[cfg(not(target_os = "ios"))]
	Ok(false)
}

#[cfg(target_os = "ios")]
pub mod ios;
