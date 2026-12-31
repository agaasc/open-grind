//! Open Grind and MyMeets side by side on one device: whether the other one
//! is here, opening it, and handing over the recovery code.

use std::sync::{Mutex, PoisonError};

use serde::Deserialize;
use tauri::AppHandle;

use crate::chat_cache::{open, seal, Key};
use crate::hex::hex;
use crate::private_history::{blocking, Outcome, PrivateHistoryError as Error};

const CODE: &str = "code";
const ASK_FOR_CODE: &str = "opengrind://share-code?key=";
const HAND_CODE: &str = "mymeets://code?sealed=";

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Neighbour {
	OpenGrind,
	MyMeets,
	Grindr,
}

impl Neighbour {
	#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
	fn scheme(self) -> &'static str {
		match self {
			Self::OpenGrind => "opengrind://",
			Self::MyMeets => "mymeets://",
			Self::Grindr => "grindr://",
		}
	}
}

#[tauri::command]
pub async fn neighbour_here(
	app: AppHandle,
	neighbour: Neighbour,
) -> Outcome<bool> {
	#[cfg(target_os = "ios")]
	return ios::can_open(&app, neighbour.scheme()).await;
	#[cfg(not(target_os = "ios"))]
	{
		let _ = (app, neighbour);
		Ok(false)
	}
}

/// Opens a link of one of the three, and of nobody else.
#[tauri::command]
pub async fn neighbour_open(app: AppHandle, url: String) -> Outcome<bool> {
	let known = [Neighbour::OpenGrind, Neighbour::MyMeets, Neighbour::Grindr]
		.iter()
		.any(|neighbour| url.starts_with(neighbour.scheme()));
	if !known {
		return Err(Error::Failed);
	}
	show(&app, url).await
}

async fn show(app: &AppHandle, url: String) -> Outcome<bool> {
	#[cfg(target_os = "ios")]
	return ios::open(app, url).await;
	#[cfg(not(target_os = "ios"))]
	{
		let _ = (app, url);
		Ok(false)
	}
}

/// What the answer is sealed with. It never leaves the two apps, so whoever
/// else gets hold of the answer cannot read it.
static ASKED: Mutex<Option<Key>> = Mutex::new(None);

fn ask() -> Outcome<String> {
	let mut key = [0u8; 32];
	getrandom::fill(&mut key).map_err(|_| Error::Failed)?;
	*ASKED.lock().unwrap_or_else(PoisonError::into_inner) = Some(key);
	Ok(format!("{ASK_FOR_CODE}{}", hex(&key)))
}

fn answer(key: &str, code: &str) -> Outcome<String> {
	let key: Key = unhex(key)
		.and_then(|key| key.try_into().ok())
		.ok_or(Error::Failed)?;
	Ok(format!(
		"{HAND_CODE}{}",
		hex(&seal(&key, CODE, code.as_bytes())?)
	))
}

fn take(sealed: &str) -> Outcome<String> {
	let key = ASKED
		.lock()
		.unwrap_or_else(PoisonError::into_inner)
		.take()
		.ok_or(Error::WrongCode)?;
	unhex(sealed)
		.and_then(|sealed| open(&key, CODE, &sealed))
		.and_then(|code| String::from_utf8(code).ok())
		.ok_or(Error::WrongCode)
}

fn unhex(text: &str) -> Option<Vec<u8>> {
	if !text.is_ascii() || !text.len().is_multiple_of(2) {
		return None;
	}
	(0..text.len())
		.step_by(2)
		.map(|at| u8::from_str_radix(text.get(at..at + 2)?, 16).ok())
		.collect()
}

/// MyMeets asks Open Grind for the recovery code.
#[tauri::command]
pub async fn neighbour_code_ask(app: AppHandle) -> Outcome<bool> {
	show(&app, ask()?).await
}

/// Open Grind hands it over, after the person said yes. Shows Face ID.
#[tauri::command]
pub async fn neighbour_code_give(app: AppHandle, key: String) -> Outcome<bool> {
	let files = crate::private_history::Files::of(&app)?;
	let url = blocking(move || {
		answer(&key, &crate::archive::own_secret(&files)?.code())
	})
	.await?;
	show(&app, url).await
}

/// The code, once, for the app that asked.
#[tauri::command]
pub fn neighbour_code_take(sealed: String) -> Outcome<String> {
	take(&sealed)
}

#[cfg(target_os = "ios")]
mod ios {
	use objc2::MainThreadMarker;
	use objc2_foundation::{NSDictionary, NSString, NSURL};
	use objc2_ui_kit::UIApplication;
	use tauri::AppHandle;
	use tokio::sync::oneshot;

	use crate::private_history::{Outcome, PrivateHistoryError as Error};

	async fn on_main<T: Send + 'static>(
		app: &AppHandle,
		work: impl FnOnce(MainThreadMarker) -> T + Send + 'static,
	) -> Outcome<T> {
		let (answer, answered) = oneshot::channel();
		app.run_on_main_thread(move || {
			if let Some(mtm) = MainThreadMarker::new() {
				let _ = answer.send(work(mtm));
			}
		})?;
		answered.await.map_err(|_| Error::Failed)
	}

	pub async fn can_open(
		app: &AppHandle,
		scheme: &'static str,
	) -> Outcome<bool> {
		on_main(app, move |mtm| {
			NSURL::URLWithString(&NSString::from_str(scheme)).is_some_and(
				|url| UIApplication::sharedApplication(mtm).canOpenURL(&url),
			)
		})
		.await
	}

	pub async fn open(app: &AppHandle, url: String) -> Outcome<bool> {
		on_main(app, move |mtm| {
			let Some(url) = NSURL::URLWithString(&NSString::from_str(&url))
			else {
				return false;
			};
			let application = UIApplication::sharedApplication(mtm);
			if !application.canOpenURL(&url) {
				return false;
			}
			unsafe {
				application.openURL_options_completionHandler(
					&url,
					&NSDictionary::new(),
					None,
				);
			}
			true
		})
		.await
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn only_the_app_that_asked_reads_the_code_and_only_once() {
		let url = ask().unwrap();
		let key = url.strip_prefix(ASK_FOR_CODE).unwrap().to_owned();
		let answer = answer(&key, "ABCD-EFGH").unwrap();
		let sealed = answer.strip_prefix(HAND_CODE).unwrap();
		assert!(!answer.contains("ABCD"));
		assert_eq!(take(sealed).unwrap(), "ABCD-EFGH");
		assert!(take(sealed).is_err());
		ask().unwrap();
		assert!(take(sealed).is_err());
	}
}
