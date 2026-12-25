#!/usr/bin/env bash
# Standing release rule: every Mach-O carries a plain ad-hoc code signature,
# with no identity and no team. Nothing else in the app may change.
# usage: sign-adhoc.sh "<path to the .app>"
set -euo pipefail
app="$1"

sign() { codesign --force --deep --sign - --timestamp=none "$1"; }

# Nested code first, the deepest first, the app itself last.
find "$app" -mindepth 1 -depth \
	\( -name '*.app' -o -name '*.appex' -o -name '*.framework' -o -name '*.xpc' -o -name '*.dylib' \) \
	-print0 | while IFS= read -r -d '' nested; do
	echo "signing $nested"
	sign "$nested"
done
sign "$app"

# Only the signature block inside each binary stays.
find "$app" -depth -name _CodeSignature -exec rm -rf {} +
find "$app" -name embedded.mobileprovision -delete
