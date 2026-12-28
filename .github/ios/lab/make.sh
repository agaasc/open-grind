#!/bin/bash
# make.sh <name> <application-identifier or none> [name to give the picker]
set -euo pipefail
cd "$(dirname "$0")"
id="org.example.lab.$1"; app="build/$1.app"; mkdir -p "$app"
plutil -create xml1 "$app/Info.plist"
for pair in CFBundleIdentifier="$id" CFBundleExecutable=lab CFBundleName="$1" CFBundlePackageType=APPL CFBundleVersion=1 CFBundleShortVersionString=1 MinimumOSVersion=16.0; do
	plutil -insert "${pair%%=*}" -string "${pair#*=}" "$app/Info.plist"
done
plutil -insert UILaunchScreen -dictionary "$app/Info.plist"
plutil -insert UIFileSharingEnabled -bool true "$app/Info.plist"
plutil -insert LSSupportsOpeningDocumentsInPlace -bool true "$app/Info.plist"
extra=()
if [ "$2" != none ]; then
	plutil -create xml1 "build/$1.ent"
	plutil -insert application-identifier -string "$2" "build/$1.ent"
	extra+=(-Xlinker -sectcreate -Xlinker __TEXT -Xlinker __entitlements -Xlinker "build/$1.ent")
fi
[ -n "${3:-}" ] && extra+=("-DHOST=@\"$3\"")
xcrun -sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=16.0 -fobjc-arc -Wno-everything \
	-framework UIKit -framework Foundation -framework Security -framework UniformTypeIdentifiers \
	${extra[@]+"${extra[@]}"} main.m -o "$app/lab"
codesign -f -s - "$app"
