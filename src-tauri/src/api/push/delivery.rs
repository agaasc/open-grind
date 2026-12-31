#[cfg(target_os = "ios")]
use std::sync::OnceLock;

#[cfg(target_os = "ios")]
use objc2_foundation::NSBundle;
use serde::Serialize;

#[cfg_attr(not(any(target_os = "ios", test)), allow(dead_code))]
pub const BUILT_BUNDLE_IDENTIFIER: &str = env!("OPEN_GRIND_BUNDLE_ID");

#[cfg_attr(not(any(target_os = "ios", test)), allow(dead_code))]
const SERVICE_EXTENSION: &str = "PlugIns/NotificationService.appex";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum IosDelivery {
	Direct,
	Helper,
}

/// Only a build signed by the project gets pushes itself, and only that one
/// carries the notification service extension. A copy that someone signs
/// themselves may well keep the bundle identifier, but it has no extension.
#[cfg_attr(not(any(target_os = "ios", test)), allow(dead_code))]
pub fn ios_delivery(
	bundle_identifier: Option<&str>,
	carries_extension: bool,
) -> Option<IosDelivery> {
	if bundle_identifier? == BUILT_BUNDLE_IDENTIFIER && carries_extension {
		Some(IosDelivery::Direct)
	} else {
		Some(IosDelivery::Helper)
	}
}

#[cfg(target_os = "ios")]
pub fn this_build() -> Option<IosDelivery> {
	static DELIVERY: OnceLock<Option<IosDelivery>> = OnceLock::new();
	*DELIVERY.get_or_init(|| {
		if cfg!(demo) {
			return None;
		}
		let bundle = NSBundle::mainBundle();
		let bundle_identifier = bundle
			.bundleIdentifier()
			.map(|identifier| identifier.to_string());
		let app = std::path::PathBuf::from(bundle.bundlePath().to_string());
		ios_delivery(
			bundle_identifier.as_deref(),
			// He wants it as the original decides it, by the name alone.
			app.join(SERVICE_EXTENSION).is_dir()
				|| by_name_alone().is_some_and(|mark| mark.exists()),
		)
	})
}

/// Read before the app has a handle, so it is a file at a fixed place.
#[cfg(target_os = "ios")]
fn by_name_alone() -> Option<std::path::PathBuf> {
	let home = std::path::PathBuf::from(std::env::var_os("HOME")?);
	Some(home.join("Library").join("delivery-by-name-alone"))
}

/// Whether a copy with a signature of its own gets its pushes through the
/// helper. Counts from the next start on.
#[cfg_attr(not(target_os = "ios"), allow(unused_variables))]
#[tauri::command]
pub fn push_any_signature(on: bool) -> Result<(), String> {
	#[cfg(target_os = "ios")]
	{
		let mark = by_name_alone().ok_or("no home")?;
		let done = if on {
			match std::fs::remove_file(mark) {
				Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
					Err(error)
				}
				_ => Ok(()),
			}
		} else {
			std::fs::write(mark, [])
		};
		done.map_err(|error| error.to_string())?;
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;

	const TAURI_IOS_CONF: &str = include_str!("../../../tauri.ios.conf.json");

	#[test]
	fn the_built_bundle_identifier_is_the_one_the_ios_build_signs() {
		let conf: serde_json::Value =
			serde_json::from_str(TAURI_IOS_CONF).unwrap();
		assert_eq!(conf["identifier"], BUILT_BUNDLE_IDENTIFIER);
	}

	#[test]
	fn the_built_bundle_delivers_directly_and_a_resigned_one_through_the_helper(
	) {
		assert_eq!(
			ios_delivery(Some(BUILT_BUNDLE_IDENTIFIER), true),
			Some(IosDelivery::Direct)
		);
		assert_eq!(
			ios_delivery(Some(BUILT_BUNDLE_IDENTIFIER), false),
			Some(IosDelivery::Helper)
		);
		let resigned = format!("{BUILT_BUNDLE_IDENTIFIER}.ABCDE12345");
		for other in ["com.example.opengrind", resigned.as_str()] {
			for carries_extension in [true, false] {
				assert_eq!(
					ios_delivery(Some(other), carries_extension),
					Some(IosDelivery::Helper)
				);
			}
		}
		assert_eq!(ios_delivery(None, true), None);
	}

	#[test]
	fn the_extension_is_named_as_the_project_builds_it() {
		let project = include_str!(
			"../../../gen/apple/open-grind.xcodeproj/project.pbxproj"
		);
		let name = SERVICE_EXTENSION.rsplit('/').next().unwrap();
		assert!(project.contains(name));
	}

	#[test]
	fn the_app_group_follows_the_built_bundle_identifier() {
		assert_eq!(
			push_store::APP_GROUP,
			format!("group.{BUILT_BUNDLE_IDENTIFIER}")
		);
	}

	#[test]
	fn the_frontend_reads_each_delivery_by_its_camel_case_name() {
		assert_eq!(
			serde_json::to_value(IosDelivery::Direct).unwrap(),
			"direct"
		);
		assert_eq!(
			serde_json::to_value(IosDelivery::Helper).unwrap(),
			"helper"
		);
	}
}
