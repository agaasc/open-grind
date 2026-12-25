use base64::{engine::general_purpose::STANDARD, Engine as _};

/// The same for every icon, so that a new one replaces the one before.
const IDENTIFIER: &str = "local.home-screen-icon";
const OPENS: &str = "opengrind://open";

fn escaped(text: &str) -> String {
	text.chars()
		.filter(|character| !character.is_control())
		.fold(String::new(), |mut escaped, character| {
			match character {
				'&' => escaped.push_str("&amp;"),
				'<' => escaped.push_str("&lt;"),
				'>' => escaped.push_str("&gt;"),
				other => escaped.push(other),
			}
			escaped
		})
}

fn uuid() -> Result<String, getrandom::Error> {
	let mut bytes = [0u8; 16];
	getrandom::fill(&mut bytes)?;
	bytes[6] = (bytes[6] & 0x0F) | 0x40;
	bytes[8] = (bytes[8] & 0x3F) | 0x80;
	let hex = bytes.map(|byte| format!("{byte:02X}")).concat();
	Ok(format!(
		"{}-{}-{}-{}-{}",
		&hex[..8],
		&hex[8..12],
		&hex[12..16],
		&hex[16..20],
		&hex[20..]
	))
}

pub fn web_clip(name: &str, png: &[u8]) -> Result<String, getrandom::Error> {
	let name = escaped(name);
	let picture = STANDARD.encode(png);
	let (clip, profile) = (uuid()?, uuid()?);
	Ok(format!(
		r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>PayloadContent</key>
	<array>
		<dict>
			<key>FullScreen</key>
			<true/>
			<key>Icon</key>
			<data>{picture}</data>
			<key>IsRemovable</key>
			<true/>
			<key>Label</key>
			<string>{name}</string>
			<key>PayloadDisplayName</key>
			<string>{name}</string>
			<key>PayloadIdentifier</key>
			<string>{IDENTIFIER}.clip</string>
			<key>PayloadType</key>
			<string>com.apple.webClip.managed</string>
			<key>PayloadUUID</key>
			<string>{clip}</string>
			<key>PayloadVersion</key>
			<integer>1</integer>
			<key>Precomposed</key>
			<true/>
			<key>URL</key>
			<string>{OPENS}</string>
		</dict>
	</array>
	<key>PayloadDescription</key>
	<string>Adds one icon to the Home Screen. Remove this profile to remove the icon.</string>
	<key>PayloadDisplayName</key>
	<string>{name}</string>
	<key>PayloadIdentifier</key>
	<string>{IDENTIFIER}</string>
	<key>PayloadRemovalDisallowed</key>
	<false/>
	<key>PayloadType</key>
	<string>Configuration</string>
	<key>PayloadUUID</key>
	<string>{profile}</string>
	<key>PayloadVersion</key>
	<integer>1</integer>
</dict>
</plist>
"#
	))
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn a_name_cannot_break_out_of_its_place() {
		let made = web_clip("A</string>&\n<b>", b"png").unwrap();
		assert!(
			made.contains("<string>A&lt;/string&gt;&amp;&lt;b&gt;</string>")
		);
		assert!(made.contains(&STANDARD.encode(b"png")));
	}

	#[test]
	fn a_new_icon_replaces_the_one_before() {
		let one = web_clip("One", b"1").unwrap();
		let other = web_clip("Other", b"2").unwrap();
		for made in [&one, &other] {
			assert_eq!(
				made.matches("<string>local.home-screen-icon").count(),
				2
			);
		}
		assert_ne!(one, other);
	}

	#[test]
	fn an_identifier_is_a_random_uuid() {
		let made = uuid().unwrap();
		let lengths: Vec<_> = made.split('-').map(str::len).collect();
		assert_eq!(lengths, [8, 4, 4, 4, 12]);
		assert_eq!(made.as_bytes()[14], b'4');
		assert_ne!(made, uuid().unwrap());
	}
}
