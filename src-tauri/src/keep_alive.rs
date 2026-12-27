//! Lets the app go on while it is not in front, for long work.
//!
//! iOS stops an app soon after it was left, unless it follows the location.
//! So this asks for the roughest one there is. Nothing ever reads, keeps or
//! sends it: the delegate has no method that would receive one.

use tauri::AppHandle;

/// Off iOS nothing stops the app.
#[tauri::command]
pub fn keep_alive(app: AppHandle, active: bool) {
	#[cfg(target_os = "ios")]
	ios::set(&app, active);
	#[cfg(not(target_os = "ios"))]
	let _ = (app, active);
}

#[cfg(target_os = "ios")]
pub mod ios;
