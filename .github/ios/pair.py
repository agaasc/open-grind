#!/usr/bin/env python3
"""Gives a built app the name and icon of one pair, before it is signed.

usage: pair.py <path to .app> <pair id>
"""

import json
import plistlib
import shutil
import sys
from pathlib import Path

PAIRS = Path(__file__).parent / "pairs"
PHONE = ("60",)
PAD = ("60", "76", "83.5")


def main() -> None:
    app, wanted = Path(sys.argv[1]), sys.argv[2]
    names = {
        pair["id"]: pair["name"]
        for pair in json.loads((PAIRS / "pairs.json").read_text())
    }
    if wanted not in names:
        sys.exit(f"unknown pair {wanted}, known: {', '.join(names)}")
    plist = app / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    info["CFBundleDisplayName"] = names[wanted]
    for key, sizes in (("CFBundleIcons", PHONE), ("CFBundleIcons~ipad", PAD)):
        icons = info.setdefault(key, {})
        # Without a CFBundleIconName, iOS takes the files and not the catalog.
        icons["CFBundlePrimaryIcon"] = {
            "CFBundleIconFiles": [f"pair-{size}" for size in sizes]
        }
    info.pop("CFBundleIconName", None)
    info.pop("CFBundleIconFile", None)
    info.pop("CFBundleIconFiles", None)
    plist.write_bytes(plistlib.dumps(info, fmt=plistlib.FMT_BINARY))
    for picture in PAIRS.glob(f"{wanted}[0-9]*.png"):
        shutil.copyfile(picture, app / f"pair-{picture.name[len(wanted):]}")
    # A translated name would win over the one above.
    for strings in app.glob("*.lproj/InfoPlist.strings"):
        texts = plistlib.loads(strings.read_bytes())
        if texts.pop("CFBundleDisplayName", None) is not None:
            strings.write_bytes(plistlib.dumps(texts, fmt=plistlib.FMT_BINARY))
    print(f"{app.name} is now {names[wanted]}")


main()
