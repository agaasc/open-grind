#!/usr/bin/env python3
"""Refuses an IPA that breaks the standing release rule.

usage: check_ipa.py list <app folder> <list file>
       check_ipa.py verify <ipa> <list file>

`list` notes every entry and its file mode before signing. `verify` checks that
each Mach-O slice in the IPA has an ad-hoc LC_CODE_SIGNATURE without identity
or team, that nothing is encrypted, that no _CodeSignature folder or
provisioning profile is left, and that entries and modes are the same as before.
"""

import json
import os
import stat
import struct
import sys
import zipfile

FAT = {0xCAFEBABE: (">IIIII", 20), 0xCAFEBABF: (">IIQQII", 32)}
THIN = {0xFEEDFACE: 28, 0xFEEDFACF: 32}
LC_CODE_SIGNATURE = 0x1D
LC_ENCRYPTION_INFO = (0x21, 0x2C)
SUPERBLOB, DIRECTORY = 0xFADE0CC0, 0xFADE0C02
CMS_SLOT = 0x10000
CS_ADHOC = 0x2
REMOVED = ("_CodeSignature", "embedded.mobileprovision")


def slices(data):
    if len(data) < 8:
        return
    magic, count = struct.unpack(">II", data[:8])
    if magic in FAT and count < 32:
        layout, size = FAT[magic]
        for index in range(count):
            arch = struct.unpack_from(layout, data, 8 + index * size)
            yield data[arch[2] : arch[2] + arch[3]]
    elif struct.unpack("<I", data[:4])[0] in THIN:
        yield data


def signature_problems(blob):
    if len(blob) < 12:
        return ["the signature is empty"]
    magic, _, count = struct.unpack(">III", blob[:12])
    if magic != SUPERBLOB:
        return ["the signature is not readable"]
    problems, directories = [], 0
    for index in range(count):
        slot, offset = struct.unpack_from(">II", blob, 12 + index * 8)
        kind, length = struct.unpack_from(">II", blob, offset)
        if slot == CMS_SLOT and length > 8:
            problems.append("signed with an identity")
        if kind != DIRECTORY:
            continue
        directories += 1
        version, flags = struct.unpack_from(">II", blob, offset + 8)
        if not flags & CS_ADHOC:
            problems.append("the signature is not ad-hoc")
        if version >= 0x20200 and struct.unpack_from(">I", blob, offset + 48)[0]:
            problems.append("the signature names a team")
    if directories == 0:
        problems.append("the signature has no code directory")
    return problems


def slice_problems(data):
    header = THIN[struct.unpack("<I", data[:4])[0]]
    commands = struct.unpack_from("<I", data, 16)[0]
    problems, signed, at = [], False, header
    for _ in range(commands):
        command, size = struct.unpack_from("<II", data, at)
        if command == LC_CODE_SIGNATURE:
            signed = True
            offset, length = struct.unpack_from("<II", data, at + 8)
            problems += signature_problems(data[offset : offset + length])
        if command in LC_ENCRYPTION_INFO:
            if struct.unpack_from("<I", data, at + 16)[0] != 0:
                problems.append("encrypted")
        at += size
    if not signed:
        problems.append("no LC_CODE_SIGNATURE")
    return problems


def kept(path):
    return not any(part in REMOVED for part in path.split("/"))


def listing(app):
    root = os.path.dirname(os.path.abspath(app))
    entries = {}
    for folder, folders, files in os.walk(app):
        for name in ["."] + folders + files:
            path = os.path.normpath(os.path.join(folder, name))
            relative = os.path.relpath(path, root)
            if kept(relative):
                entries[relative] = stat.filemode(os.lstat(path).st_mode)
    return entries


def verify(ipa, before):
    problems, found, binaries = [], {}, 0
    with zipfile.ZipFile(ipa) as archive:
        for entry in archive.infolist():
            if entry.flag_bits & 1:
                problems.append(f"{entry.filename}: password protected")
                continue
            path = entry.filename.rstrip("/")
            if not kept(path):
                problems.append(f"{path}: must not be in the IPA")
            if path.startswith("Payload/"):
                found[path.removeprefix("Payload/")] = stat.filemode(
                    entry.external_attr >> 16
                )
            if entry.is_dir():
                continue
            for part in slices(archive.read(entry)):
                binaries += 1
                problems += [f"{path}: {p}" for p in slice_problems(part)]
    if binaries == 0:
        problems.append("no Mach-O found")
    for path in sorted(before.keys() | found.keys()):
        if before.get(path) != found.get(path):
            problems.append(
                f"{path}: was {before.get(path)}, now {found.get(path)}"
            )
    return binaries, problems


def main(action, target, list_file):
    if action == "list":
        with open(list_file, "w") as out:
            json.dump(listing(target), out)
        return 0
    with open(list_file) as noted:
        binaries, problems = verify(target, json.load(noted))
    for problem in problems:
        print(f"::error::{problem}")
    if not problems:
        print(f"{binaries} Mach-O slices, all with a plain ad-hoc signature")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
