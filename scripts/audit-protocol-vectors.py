"""Verify the reference CRC table and record static wire examples.

This script never opens USB, HID, Serial or network connections.
Author: Rama Armytha (Rama-X2). License: GPLv3.
"""
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "FiiO-Control-Portable-v1.0.0-win-x64/resources/app/web_offline/static/js/index-B2F-4JxN.js").read_text(encoding="utf-8")
match = re.search(r"j6e=\[([\d,]+)\]", source)
assert match, "Reference CRC table missing"
table = [int(x) for x in match[1].split(",")]


def crc8(data):
    crc = 0
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = (crc >> 1) ^ (0x8C if crc & 1 else 0)
    return crc


assert len(table) == 256
assert all(crc8([i]) == table[i] for i in range(256)), "Polynomial does not match reference table"
assert crc8(b"123456789") == 0xA1


def frame(write, command, payload=(), sequence=0):
    data = [0xAA, 0x0A] if write else [0xBB, 0x0B]
    data += [sequence >> 8, sequence & 255, command, len(payload), *payload]
    return bytes([*data, crc8(data), 0xEE]).hex(" ").upper()


def serial_frame(write, index, address, payload):
    operation = 0xA7 if write else 0xA0
    length = len(payload) + 4
    checksum = ((0xFC + operation + index + address + sum(payload)) & 255) ^ 0xFA
    return bytes([0xFC, 0xFA, length & 255, length >> 8, operation, index, address, *payload, checksum]).hex(" ").upper()


result = {"source": "portable/web_offline/static/js/index-B2F-4JxN.js",
          "status": "static code-derived fixtures; not hardware captures",
          "crc": {"width": 8, "reflectedPolynomial": "0x8C", "initial": 0,
                  "xorOut": 0, "check123456789": "0xA1", "matchedReferenceTableEntries": 256},
          "hidExamples": {
              "getEqSwitchSequence0": frame(False, 0x1A),
              "getBand0Sequence0": frame(False, 0x15, [0]),
              "getFirmwareSequence0": frame(False, 0x0B),
              "setGlobalGainMinus3Sequence0": frame(True, 0x17, [0xFF, 0xE2]),
              "setBand0Peak1000HzPlus3dBQ1Sequence0": frame(True, 0x15, [0, 0, 30, 3, 232, 0, 100, 0])},
          "serialExamples": {
              "connect": serial_frame(True, 0, 0x30, [0x11, 0]),
              "keepalive": serial_frame(True, 0, 0x30, [0x66, 0]),
              "disconnect": serial_frame(True, 0, 0x30, [0xAA, 0])}}
out = ROOT / "docs/audit/protocol-vectors.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
print(json.dumps(result, indent=2))
