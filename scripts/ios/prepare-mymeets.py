"""Turns a checkout into MyMeets, right before its build for the iPhone.

MyMeets has the same source and the same Xcode project. What differs is what
iOS reads from the outside: the name, the id, the links, the texts and the
icon. Run it on a copy that is thrown away afterwards, never on a branch.

usage: python3 scripts/ios/prepare-mymeets.py [--icon] [<root of the checkout>]
	--icon	also compiles the icon, which needs Xcode
"""

import json
import plistlib
import subprocess
import sys
import tempfile
from pathlib import Path

NAME = "MyMeets"
IDENTIFIER = "app.mymeets"
APPLE = Path("src-tauri/gen/apple")
PLISTS = [Path("src-tauri/Info.ios.plist"), APPLE / "open-grind_iOS/Info.plist"]
#: What the app never does, so iOS must not offer it either.
UNUSED = [
	"NSLocationWhenInUseUsageDescription",
	"NSMicrophoneUsageDescription",
	"BGTaskSchedulerPermittedIdentifiers",
]
#: Files it cannot open.
OTHER_FILES = {"org.opengrind.favorites", "org.opengrind.chats"}
#: The apps it asks for, see `src-tauri/src/neighbours.rs`.
NEIGHBOURS = ["opengrind", "grindr"]


def rename(value):
	if isinstance(value, str):
		return value.replace("Open Grind", NAME)
	if isinstance(value, list):
		return [rename(one) for one in value]
	if isinstance(value, dict):
		return {key: rename(one) for key, one in value.items()}
	return value


def change_plist(path: Path) -> None:
	plist = rename(plistlib.loads(path.read_bytes()))
	for key in UNUSED:
		plist.pop(key, None)
	plist.get("CFBundleIcons", {}).pop("CFBundleAlternateIcons", None)
	plist["CFBundleDisplayName"] = NAME
	if "CFBundleURLTypes" in plist:
		plist["CFBundleURLTypes"] = [
			{"CFBundleURLName": IDENTIFIER, "CFBundleURLSchemes": ["mymeets"]}
		]
	for one in plist.get("CFBundleDocumentTypes", []):
		one["LSItemContentTypes"] = [
			kind for kind in one["LSItemContentTypes"] if kind not in OTHER_FILES
		]
	if "UTExportedTypeDeclarations" in plist:
		plist["UTExportedTypeDeclarations"] = [
			one
			for one in plist["UTExportedTypeDeclarations"]
			if one["UTTypeIdentifier"] not in OTHER_FILES
		]
	plist["LSApplicationQueriesSchemes"] = NEIGHBOURS
	modes = [m for m in plist.get("UIBackgroundModes", []) if m == "audio"]
	if modes:
		plist["UIBackgroundModes"] = modes
	else:
		plist.pop("UIBackgroundModes", None)
	path.write_bytes(plistlib.dumps(plist))


def change_project(path: Path) -> None:
	text = path.read_text()
	for old, new in (
		('PRODUCT_NAME = "Open Grind";', f"PRODUCT_NAME = {NAME};"),
		(
			"PRODUCT_BUNDLE_IDENTIFIER = org.opengrind.app",
			f"PRODUCT_BUNDLE_IDENTIFIER = {IDENTIFIER}",
		),
	):
		if old not in text:
			sys.exit(f"{path} has no {old}")
		text = text.replace(old, new)
	path.write_text(text)


def change_config(path: Path) -> None:
	config = json.loads(path.read_text())
	config["identifier"] = IDENTIFIER
	# Tauri writes this one into the Xcode project again before it builds.
	config["productName"] = NAME
	path.write_text(json.dumps(config, indent="\t") + "\n")


def compile_icon(root: Path) -> None:
	"""One picture of 1024 pixels is enough, Xcode makes the sizes."""
	with tempfile.TemporaryDirectory() as folder:
		icons = Path(folder) / "Icons.xcassets"
		icon = icons / "AppIcon.appiconset"
		icon.mkdir(parents=True)
		info = {"author": "xcode", "version": 1}
		(icons / "Contents.json").write_text(json.dumps({"info": info}))
		(icon / "icon.png").write_bytes(
			(root / "src-tauri/mymeets/icon.png").read_bytes()
		)
		image = {
			"filename": "icon.png",
			"idiom": "universal",
			"platform": "ios",
			"size": "1024x1024",
		}
		(icon / "Contents.json").write_text(
			json.dumps({"images": [image], "info": info})
		)
		out = Path(folder) / "out"
		out.mkdir()
		subprocess.run(
			["xcrun", "actool", str(icons), "--compile", str(out)]
			+ ["--output-format", "human-readable-text", "--errors"]
			+ ["--output-partial-info-plist", str(out / "Info.plist")]
			+ ["--app-icon", "AppIcon", "--platform", "iphoneos"]
			+ ["--target-device", "iphone", "--target-device", "ipad"]
			+ ["--minimum-deployment-target", "16.4"],
			check=True,
		)
		target = root / APPLE / "AppIcon"
		for name in ("Assets.car", "AppIcon60x60@2x.png"):
			(target / name).write_bytes((out / name).read_bytes())


def main() -> None:
	given = sys.argv[1:]
	with_icon = "--icon" in given
	rest = [one for one in given if one != "--icon"]
	root = Path(rest[0] if rest else ".")
	for path in PLISTS:
		change_plist(root / path)
	change_project(root / APPLE / "open-grind.xcodeproj/project.pbxproj")
	change_config(root / "src-tauri/tauri.ios.conf.json")
	if with_icon:
		compile_icon(root)


if __name__ == "__main__":
	main()
