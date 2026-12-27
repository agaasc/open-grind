//! Whether iOS lets this installation keep a folder. A signing app can put a
//! certificate on it that is made for another name. The Files window then
//! opens, but iOS never hands over the folder.

const KEY: &str = "<key>application-identifier</key>";

/// The name a provisioning profile is made for. None for one that fits any.
fn name_in(profile: &[u8]) -> Option<String> {
	// The readable part lies inside a signed envelope.
	let text = String::from_utf8_lossy(profile);
	let (_, rest) = text.split_once(KEY)?;
	let value = rest
		.trim_start()
		.strip_prefix("<string>")?
		.split_once("</string>")?
		.0;
	let (_team, name) = value.split_once('.')?;
	(!name.is_empty() && !name.contains('*')).then(|| name.to_owned())
}

/// The name of the certificate, when it is not the one of this app.
fn other_name(profile: &[u8], own: &str) -> Option<String> {
	name_in(profile).filter(|name| name != own)
}

#[cfg(target_os = "ios")]
pub fn signed_as_other() -> Option<String> {
	use objc2_foundation::NSBundle;
	let own = NSBundle::mainBundle().bundleIdentifier()?.to_string();
	let app = std::env::current_exe().ok()?;
	let profile =
		std::fs::read(app.with_file_name("embedded.mobileprovision")).ok()?;
	other_name(&profile, &own)
}

#[cfg(not(target_os = "ios"))]
pub const fn signed_as_other() -> Option<String> {
	None
}

#[cfg(test)]
mod tests {
	use super::other_name;

	fn profile(name: &str) -> Vec<u8> {
		let mut bytes = vec![0x30, 0x82, 0xff, 0xfe];
		bytes.extend(
			format!(
				"<dict><key>Entitlements</key><dict>\n\t\
				 <key>application-identifier</key>\n\t\
				 <string>{name}</string></dict></dict>"
			)
			.bytes(),
		);
		bytes.extend([0x00, 0xc3, 0x28]);
		bytes
	}

	#[test]
	fn tells_a_certificate_of_another_name() {
		assert_eq!(
			other_name(&profile("TEAM123456.com.example.other"), "org.app"),
			Some("com.example.other".to_owned())
		);
	}

	#[test]
	fn says_nothing_when_the_name_fits_or_is_unknown() {
		for fine in ["TEAM123456.org.app", "TEAM123456.*", "TEAM123456.org.*"] {
			assert_eq!(other_name(&profile(fine), "org.app"), None);
		}
		assert_eq!(other_name(b"nothing", "org.app"), None);
	}
}
