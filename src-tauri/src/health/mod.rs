//! Reminders for pills, which iOS shows by itself while the app is closed.
//!
//! Their buttons work without the app on the screen: what he answered waits
//! here in a small file until the app reads it. It only names the medicine by
//! the random id it has in the encrypted list, and the time.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::error::AppError;

#[cfg(target_os = "ios")]
pub mod ios;
#[cfg(any(target_os = "ios", test))]
mod siren;

/// One dose, with everything that iOS shows for it.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DoseNotices {
	/// The medicine and when it is due.
	group: String,
	title: String,
	body: String,
	/// In milliseconds since 1970, the first one and every one after it.
	times: Vec<f64>,
	/// The last of `times` is loud.
	loud_last: bool,
	/// Rings like an alarm then.
	alarm_at: Option<f64>,
	/// Null for one that only tells something, such as a test that is due.
	buttons: Option<Buttons>,
}

#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Buttons {
	taken: String,
	snooze: String,
	later: Option<String>,
	skip: String,
	/// On the cross of the alarm.
	quiet: String,
	snooze_minutes: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Answer {
	group: String,
	/// `taken`, `later` or `skip`.
	action: String,
	/// In milliseconds since 1970.
	at: f64,
}

static ANSWERS: Mutex<()> = Mutex::new(());
const ANSWERS_FILE: &str = "health-answers.json";

fn read(file: &Path) -> Vec<Answer> {
	std::fs::read(file)
		.ok()
		.and_then(|bytes| serde_json::from_slice(&bytes).ok())
		.unwrap_or_default()
}

#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
fn note(file: &Path, answer: Answer) -> std::io::Result<()> {
	let _turn = ANSWERS.lock().unwrap_or_else(PoisonError::into_inner);
	let mut answers = read(file);
	answers.push(answer);
	if let Some(folder) = file.parent() {
		std::fs::create_dir_all(folder)?;
	}
	// A half written file would lose the others as well.
	let next = file.with_extension("new");
	std::fs::write(&next, serde_json::to_vec(&answers)?)?;
	std::fs::rename(next, file)
}

/// Only those that were read are taken away.
fn forget(file: &Path, count: usize) -> std::io::Result<()> {
	let _turn = ANSWERS.lock().unwrap_or_else(PoisonError::into_inner);
	let answers = read(file);
	let left = answers.get(count..).unwrap_or_default();
	if left.is_empty() {
		return match std::fs::remove_file(file) {
			Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
				Err(error)
			}
			_ => Ok(()),
		};
	}
	std::fs::write(file, serde_json::to_vec(left)?)
}

fn answers_file(app: &AppHandle) -> Option<PathBuf> {
	Some(app.path().app_data_dir().ok()?.join(ANSWERS_FILE))
}

/// These and no others wait from now on.
#[tauri::command]
pub async fn health_notices_replace(
	app: AppHandle,
	doses: Vec<DoseNotices>,
) -> Result<(), AppError> {
	#[cfg(target_os = "ios")]
	ios::replace(&app, doses).await?;
	#[cfg(not(target_os = "ios"))]
	let _ = (app, doses);
	Ok(())
}

/// He answered in the app, so nothing more comes for this one.
#[tauri::command]
pub fn health_notices_drop(group: String) {
	#[cfg(target_os = "ios")]
	ios::drop_group(&group);
	#[cfg(not(target_os = "ios"))]
	let _ = group;
}

/// What he tapped on the notifications since the last time.
#[tauri::command]
pub fn health_answers(app: AppHandle) -> Vec<Answer> {
	answers_file(&app).map(|file| read(&file)).unwrap_or_default()
}

/// They are in the encrypted list now.
#[tauri::command]
pub fn health_answers_done(app: AppHandle, count: usize) {
	if let Some(Err(error)) =
		answers_file(&app).map(|file| forget(&file, count))
	{
		tracing::warn!("[health] the answers stay: {error}");
	}
}

/// Whether it may ring like an alarm, which iOS asks for once.
#[tauri::command]
pub async fn health_alarm_permission() -> bool {
	#[cfg(target_os = "ios")]
	return ios::alarm_permission().await;
	#[cfg(not(target_os = "ios"))]
	false
}

#[cfg(test)]
mod tests {
	use super::*;

	fn answer(group: &str) -> Answer {
		Answer {
			group: group.to_owned(),
			action: "taken".to_owned(),
			at: 1.0,
		}
	}

	#[test]
	fn an_answer_waits_until_the_app_has_it() {
		let folder = std::env::temp_dir()
			.join(format!("health-answers-{}", std::process::id()));
		let file = folder.join("deeper").join(ANSWERS_FILE);
		assert!(read(&file).is_empty());
		note(&file, answer("a")).unwrap();
		note(&file, answer("b")).unwrap();
		assert_eq!(read(&file), [answer("a"), answer("b")]);
		// One came in while the app wrote down the first two.
		note(&file, answer("c")).unwrap();
		forget(&file, 2).unwrap();
		assert_eq!(read(&file), [answer("c")]);
		forget(&file, 1).unwrap();
		assert!(!file.exists());
		forget(&file, 0).unwrap();
		std::fs::remove_dir_all(folder).ok();
	}
}
