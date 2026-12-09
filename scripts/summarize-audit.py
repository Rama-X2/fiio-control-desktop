"""Summarize collected reference evidence, without touching application code.

Author: Rama Armytha (Rama-X2). License: GPLv3.
Requires audit-reference.py and the optional JADX resource/source outputs.
"""
from pathlib import Path
import hashlib
import json
import re
import shutil
import struct

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "build/audit"
OUT = ROOT / "docs/audit"
OUT.mkdir(parents=True, exist_ok=True)


def read(name):
    return json.loads((RAW / name).read_text(encoding="utf-8"))


def write(name, value):
    (OUT / name).write_text(json.dumps(value, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


comparison = read("baseline-comparison.json")
portable = ROOT / "FiiO-Control-Portable-v1.0.0-win-x64/resources/app"
web = (portable / "web_offline/static/js/index-B2F-4JxN.js").read_text(encoding="utf-8")
sources = RAW / "jadx/sources"
catalog_source = sources / "hg/f.java"
android_catalog = []
if catalog_source.exists():
    for match in re.finditer(r'String\[\]\s+(\w+)\s*=\s*\{([^}]+)\}', catalog_source.read_text(encoding="utf-8")):
        android_catalog.append({"field": match[1], "models": re.findall(r'"([^"]+)"', match[2]),
                                "source": "jadx/sources/hg/f.java"})
enum = re.search(r'var Z=\(e=>\((.*?)\)\)\(Z\|\|\{\}\)', web)
assert enum, "Expected reference device enumeration is missing"
web_models = [{"key": m[1], "name": m[2], "vid": None, "pid": None,
               "usagePage": None, "usage": None, "verifiedOnHardware": False}
              for m in re.finditer(r'e\.(\w+)="([^"]+)"', enum[1])]
filter_match = re.search(r'k8e=\[(.*?)\],fS=', web)
assert filter_match, "Expected HID discovery filters are missing"
filters = []
for body in re.findall(r'\{([^}]+)\}', filter_match[1]):
    row = {k: int(v) for k, v in re.findall(r'(vendorId|productId):(\d+)', body)}
    row.update({k + "Hex": f"0x{v:04X}" for k, v in list(row.items())})
    row["scope"] = "discovery-filter-only; not a verified per-model identity"
    filters.append(row)
write("devices.json", {"androidCatalog": android_catalog, "webEnumeration": web_models,
                       "webDiscoveryFilters": filters,
                       "warning": "Catalog entries, deviceType integers and report IDs are not USB PIDs. Null means not established by this audit."})

apk = read("apk-inventory.json")
endpoints = []
for name in ["classes.dex", "classes2.dex", "lib_arm64-v8a_libapp.so"]:
    for row in read(name + ".strings.json"):
        value = row["text"]
        if (re.match(r"^https?://[^ /]*fiio[^ /]*(?:[:/]|$)", value, re.I)
                or value.startswith("api/portal/")
                or re.fullmatch(r"(?:get|add|update|delete|search|set)-[a-z-]+|oauth/token", value)):
            endpoints.append({"source": name, "offset": row["offset"], "value": value,
                              "status": "static-string; method and request schema require call-site evidence"})
web_routes = []
for file in sorted((portable / "web_offline/static/js").glob("*.js")):
    text = file.read_text(encoding="utf-8")
    for m in re.finditer(r'\.(get|post|put|delete)\("(/[^"\s]+)"', text):
        web_routes.append({"source": file.name, "charOffset": m.start(), "method": m[1].upper(), "path": m[2]})
write("endpoints.json", {"apkCandidates": endpoints, "webLiteralCalls": web_routes,
                         "onlineReadOnlyProbes": read("online-readonly-probes.json")})

by_hash = {e.get("sha256"): e["path"] for e in apk["entries"] if e.get("sha256")}
assets = []
resource_root = RAW / "apk-resources/resources"
asset_out = RAW / "device-assets"
asset_out.mkdir(exist_ok=True)
for p in sorted(resource_root.rglob("*.png")):
    if not re.search(r"(?:img_|icon_|state|list).*(?:adapter|btr|ka\d|k13|k17|k19|ja11|fp3|fx17|qx13|dsp|tiny|melody|nano|jiezi)|(?:k13|k17|k19).*state", p.name, re.I):
        continue
    data = p.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        continue
    width, height = struct.unpack_from(">II", data, 16)
    digest = hashlib.sha256(data).hexdigest()
    target = asset_out / (digest[:12] + "-" + p.name)
    shutil.copyfile(p, target)
    assets.append({"decodedPath": p.relative_to(resource_root).as_posix(), "apkPath": by_hash.get(digest),
                   "auditCopy": target.relative_to(ROOT).as_posix(), "sha256": digest,
                   "width": width, "height": height, "bytes": len(data)})
write("device-assets.json", assets)

reference = comparison["referenceTrees"]["2e08d80"]
portable_web = {k: v for k, v in comparison["portableFiles"].items() if k.startswith("web_offline/")}
web_matches = sum(reference.get(k, {}).get("blob") == v["blob"] for k, v in portable_web.items())
jadx_log = (RAW / "jadx.log").read_text(encoding="utf-8", errors="replace")
error_count = re.search(r"finished with errors, count: (\d+)", jadx_log)
resource_log = (RAW / "jadx-resources.log").read_text(encoding="utf-8", errors="replace")
summary = {"auditDate": "2026-11-21", "timezone": "Asia/Jakarta",
           "backupRef": "backup/legacy-local-9a6b421", "workRef": "codex/clean-desktop-rebuild",
           "gitRefs": comparison["refs"], "sourceComparison": comparison["sourceComparison"],
           "apk": apk["apk"], "apkEntryCount": len(apk["entries"]),
           "portableFileCount": len(comparison["portableFiles"]),
           "portableWebFiles": len(portable_web), "portableWebMatchesEarlyCommit": web_matches,
           "invalidPortableImages": read("invalid-portable-images.json"),
           "binaries": [e for e in apk["entries"] if e["path"].endswith((".dex", "libapp.so"))],
           "decompiler": {"name": "JADX", "version": "1.5.7",
                          "archiveSha256": hashlib.sha256((RAW / "tools/jadx.zip").read_bytes()).hexdigest(),
                          "sourceErrorCount": int(error_count[1]) if error_count else None,
                          "resourcesSucceeded": "INFO  - done" in resource_log},
           "runtimeChanged": False, "hardwareCommandsSent": 0}
write("provenance.json", summary)
print(json.dumps({"androidCatalogModels": sum(len(g["models"]) for g in android_catalog),
                  "webEnumEntries": len(web_models), "apkEndpointCandidates": len(endpoints),
                  "deviceAssetFiles": len(assets), "portableWebFiles": len(portable_web),
                  "portableWebExactMatches": web_matches}, indent=2))
