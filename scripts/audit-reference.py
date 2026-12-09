"""Read-only reference audit. Author: Rama Armytha (Rama-X2), GPLv3.

Writes evidence only to build/audit; never executes APK or vendor JavaScript.
Run from the repository: python scripts/audit-reference.py
"""
from pathlib import Path
import hashlib
import json
import re
import struct
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "build" / "audit"
PORTABLE = ROOT / "FiiO-Control-Portable-v1.0.0-win-x64/resources/app"
OUT.mkdir(parents=True, exist_ok=True)


def write(name, value):
    (OUT / name).write_text(json.dumps(value, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def tree(ref):
    entries = {}
    for row in git("ls-tree", "-rl", "-z", ref).split(b"\0"):
        if not row:
            continue
        meta, name = row.split(b"\t", 1)
        mode, kind, oid, size = meta.split()
        if kind == b"blob":
            entries[name.decode()] = {"blob": oid.decode(), "bytes": int(size)}
    return entries


def fingerprint(data):
    return {"bytes": len(data), "sha256": sha(data),
            "blob": hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest(),
            "lfSha256": sha(data.replace(b"\r\n", b"\n"))}


def uleb(data, offset):
    result = 0
    shift = 0
    while True:
        byte = data[offset]
        offset += 1
        result |= (byte & 127) << shift
        if byte < 128:
            return result, offset
        shift += 7


def dex_strings(data):
    count, offset = struct.unpack_from("<II", data, 56)
    result = []
    for idx in range(count):
        string_offset = struct.unpack_from("<I", data, offset + idx * 4)[0]
        _, start = uleb(data, string_offset)
        end = data.index(0, start)
        result.append({"index": idx, "offset": hex(start),
                       "text": data[start:end].decode("utf-8", errors="replace")})
    return result


refs = ["ee933a9", "2e08d80", "9a6b421", "origin/main"]
trees = {ref: tree(ref) for ref in refs}
portable = {p.relative_to(PORTABLE).as_posix(): fingerprint(p.read_bytes())
            for p in sorted(PORTABLE.rglob("*")) if p.is_file()}
comparison = {"refs": {r: git("rev-parse", r).decode().strip() for r in refs},
              "portableFiles": portable, "referenceTrees": trees, "sourceComparison": []}
for name in sorted(set().union(*(set(t) for t in trees.values()), set(portable))):
    if not (name.startswith("src/") or name in ("package.json", "LICENSE")):
        continue
    item = {"path": name, "portable": portable.get(name)}
    item["refs"] = {r: fingerprint(git("show", f"{r}:{name}")) if name in trees[r] else None for r in refs}
    comparison["sourceComparison"].append(item)
write("baseline-comparison.json", comparison)

apk = ROOT / "fioo-control.apk"
inventory = {"apk": {"bytes": apk.stat().st_size, "sha256": sha(apk.read_bytes())}, "entries": []}
interesting = re.compile(r"fiio|jade|ka1[1357]|btr|retro|snow|ls.tc2|hid|usb|serial|equaliz|peq|geq|gain|dre|spdif|firmware|captcha|oauth|ucenter|usersystem|auto.?eq|handpick|/api/", re.I)
with zipfile.ZipFile(apk) as archive:
    for entry in archive.infolist():
        if entry.is_dir():
            continue
        name = entry.filename
        row = {"path": name, "bytes": entry.file_size, "crc32": f"{entry.CRC:08x}"}
        if (name.endswith(".dex") or name.endswith("libapp.so")
                or name.endswith("AndroidManifest.xml") or "/flutter_assets/" in name
                or (name.startswith("res/") and name.endswith(".png"))):
            data = archive.read(name)
            row["sha256"] = sha(data)
            if data.startswith(b"\x89PNG\r\n\x1a\n"):
                row["width"], row["height"] = struct.unpack_from(">II", data, 16)
            if name.endswith(".dex") or name.endswith("libapp.so") or name == "AndroidManifest.xml":
                dest = OUT / "apk" / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(data)
                if name.endswith(".dex"):
                    strings = dex_strings(data)
                elif name.endswith("libapp.so"):
                    strings = [{"offset": hex(m.start()), "text": m.group().decode("ascii")}
                               for m in re.finditer(rb"[\x20-\x7e]{4,}", data)]
                else:
                    strings = []
                write(name.replace("/", "_") + ".strings.json", strings)
                write(name.replace("/", "_") + ".interesting.json",
                      [s for s in strings if interesting.search(s["text"])])
        inventory["entries"].append(row)
write("apk-inventory.json", inventory)

web = PORTABLE / "web_offline"
patterns = {"usb": r"vendorId|productId|usagePage|usage:|sendReport\(|sendFeatureReport\(|receiveFeatureReport\(|baudRate",
            "api": r"https?://[^\s\"'<>`]+|(?:usersystem-api|ucenter-api|fasthub)/[^\s\"'<>`]+",
            "protocol": r"getFirmwareVersion|setGlobalGain|setEq|setGain|setVolume|setBalance|setFilter|class \w+"}
evidence = {key: [] for key in patterns}
for p in sorted(web.rglob("*.js")):
    data = p.read_text(encoding="utf-8")
    for key, pattern in patterns.items():
        for match in re.finditer(pattern, data):
            evidence[key].append({"file": p.relative_to(PORTABLE).as_posix(),
                                  "charOffset": match.start(), "match": match.group(),
                                  "context": data[max(0, match.start()-180):match.end()+380]})
for key, rows in evidence.items():
    write("web-" + key + ".json", rows)
invalid = []
for p in web.rglob("*.png"):
    data = p.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        invalid.append({"path": p.relative_to(PORTABLE).as_posix(), "bytes": len(data),
                        "prefix": data[:60].decode(errors="replace")})
write("invalid-portable-images.json", invalid)
print(json.dumps({"output": str(OUT), "apkEntries": len(inventory["entries"]),
                  "portableFiles": len(portable), "invalidPortablePng": len(invalid),
                  "webEvidence": {k: len(v) for k,v in evidence.items()}}, indent=2))
