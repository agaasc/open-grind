//! A second icon for the Home Screen, with a name and picture of its own.
//!
//! iOS never lets an app rename itself, but a configuration profile may add a
//! web clip: an icon that opens a link, here the app itself. The profile is
//! made on the device and handed to Safari over 127.0.0.1, nothing else.

mod profile;
mod serve;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Deserialize;
use tauri::AppHandle;

use crate::error::AppError;

const PICTURES: [(&str, &[u8]); 8] = [
	(
		"planner",
		include_bytes!("../../../src/lib/assets/home-screen/planner.png"),
	),
	(
		"checklist",
		include_bytes!("../../../src/lib/assets/home-screen/checklist.png"),
	),
	(
		"notebook",
		include_bytes!("../../../src/lib/assets/home-screen/notebook.png"),
	),
	(
		"converter",
		include_bytes!("../../../src/lib/assets/home-screen/converter.png"),
	),
	(
		"budget",
		include_bytes!("../../../src/lib/assets/home-screen/budget.png"),
	),
	(
		"timer",
		include_bytes!("../../../src/lib/assets/home-screen/timer.png"),
	),
	(
		"forecast",
		include_bytes!("../../../src/lib/assets/home-screen/forecast.png"),
	),
	(
		"scanner",
		include_bytes!("../../../src/lib/assets/home-screen/scanner.png"),
	),
];
const LONGEST_NAME: usize = 30;
const LARGEST_PICTURE: usize = 1024 * 1024;
const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Picture {
	Preset(String),
	/// A PNG in base64.
	Own(String),
}

impl Picture {
	fn bytes(&self) -> Option<Vec<u8>> {
		match self {
			Self::Preset(id) => PICTURES
				.iter()
				.find(|(known, _)| known == id)
				.map(|(_, bytes)| bytes.to_vec()),
			Self::Own(text) => STANDARD.decode(text).ok().filter(|bytes| {
				bytes.starts_with(PNG) && bytes.len() <= LARGEST_PICTURE
			}),
		}
	}
}

fn refused(reason: &str) -> AppError {
	AppError::Http(format!("home screen icon: {reason}"))
}

/// Opens Safari, which offers to load the profile with this name and picture.
#[tauri::command]
pub async fn home_screen_icon_add(
	app: AppHandle,
	name: String,
	picture: Picture,
) -> Result<(), AppError> {
	let name = name.trim();
	if name.is_empty() || name.chars().count() > LONGEST_NAME {
		return Err(refused("the name is empty or too long"));
	}
	let picture = picture
		.bytes()
		.ok_or_else(|| refused("the picture cannot be used"))?;
	let content = profile::web_clip(name, &picture)
		.map_err(|error| refused(&error.to_string()))?;
	offer(app, content).await
}

#[cfg(target_os = "ios")]
async fn offer(app: AppHandle, content: String) -> Result<(), AppError> {
	use tauri_plugin_opener::OpenerExt;

	let offered = serve::Offer::new(content)
		.map_err(|error| refused(&error.to_string()))?;
	let address = offered.address().to_owned();
	// The app is behind Safari while it loads the profile.
	let hold = crate::background_task::background_hold(&app).await;
	std::thread::spawn(move || {
		offered.until_taken();
		drop(hold);
	});
	app.opener()
		.open_url(address, None::<&str>)
		.map_err(|error| refused(&error.to_string()))
}

#[cfg(not(target_os = "ios"))]
async fn offer(_app: AppHandle, content: String) -> Result<(), AppError> {
	drop(serve::Offer::new(content));
	Err(refused("only iOS has this"))
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn every_preset_has_a_picture_that_fits() {
		for (id, _) in PICTURES {
			let bytes = Picture::Preset(id.to_owned()).bytes().expect(id);
			assert!(bytes.starts_with(PNG));
			assert!(bytes.len() < LARGEST_PICTURE);
		}
		assert!(Picture::Preset("unknown".to_owned()).bytes().is_none());
	}

	#[test]
	fn an_own_picture_has_to_be_a_png() {
		let own = |bytes: &[u8]| Picture::Own(STANDARD.encode(bytes)).bytes();
		assert!(own(PNG).is_some());
		assert!(own(b"<svg/>").is_none());
		assert!(Picture::Own("not base64!".to_owned()).bytes().is_none());
	}
}
