import { finite, filterTypes, type Band } from '../../domain/preset';
export function crc8(data: Uint8Array): number {
  let crc = 0;
  for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc & 1) ? (crc >>> 1) ^ 0x8c : crc >>> 1; }
  return crc;
}
export function integer(n: number, max: number): number { finite(n, 0, max); if (!Number.isInteger(n)) throw new Error('invalid-integer'); return n; }
export function encodeHid(mode: 'read' | 'write', sequence: number, command: number, payload: Uint8Array = new Uint8Array()): Uint8Array {
  integer(sequence, 65535); integer(command, 255); integer(payload.length, 255);
  const bytes = new Uint8Array(8 + payload.length);
  bytes.set([mode === 'read' ? 0xbb : 0xaa, mode === 'read' ? 0x0b : 0x0a, sequence >> 8, sequence & 255, command, payload.length]);
  bytes.set(payload, 6); bytes[bytes.length - 2] = crc8(bytes.subarray(0, -2)); bytes[bytes.length - 1] = 0xee;
  return bytes;
}
export interface HidFrame { mode: 'read' | 'write'; sequence: number; command: number; payload: Uint8Array }
export function decodeHid(data: Uint8Array, expected?: { sequence: number; command: number; mode?: 'read' | 'write' }, crcStart: 0 | 2 = 0): HidFrame {
  if (data.length < 8) throw new Error('short-frame');
  const length = data[5]! + 8;
  if (data.length < length || data[length - 1] !== 0xee || data.subarray(length).some(b => b !== 0)) throw new Error('invalid-length');
  const mode = data[0] === 0xbb && data[1] === 0x0b ? 'read' : data[0] === 0xaa && data[1] === 0x0a ? 'write' : null;
  if (!mode || crc8(data.subarray(crcStart, length - 2)) !== data[length - 2]) throw new Error('invalid-frame');
  const frame: HidFrame = { mode, sequence: data[2]! * 256 + data[3]!, command: data[4]!, payload: data.slice(6, length - 2) };
  if (expected && (frame.sequence !== expected.sequence || frame.command !== expected.command || (expected.mode && frame.mode !== expected.mode))) throw new Error('unrelated-response');
  return frame;
}
export function encodeGain(gain: number): Uint8Array { finite(gain, -3276.8, 3276.7); const b = new Uint8Array(2); new DataView(b.buffer).setInt16(0, Math.round(gain * 10)); return b; }
export function decodeGain(data: Uint8Array): number { if (data.length !== 2) throw new Error('invalid-gain'); return new DataView(data.buffer, data.byteOffset, 2).getInt16(0) / 10; }
export function encodeBand(index: number, band: Band): Uint8Array {
  integer(index, 254); finite(band.frequency, 20, 20000); finite(band.q, .1, 128); finite(band.gain, -24, 12);
  const type = filterTypes.indexOf(band.type); if (type < 0) throw new Error('unsupported-filter');
  if (!band.enabled) throw new Error('bypass-needs-explicit-policy');
  const b = new Uint8Array(8); const v = new DataView(b.buffer);
  b[0] = index; b.set(encodeGain(band.gain), 1); v.setUint16(3, Math.round(band.frequency)); v.setUint16(5, Math.round(band.q * 100)); b[7] = type; return b;
}
export function decodeBand(data: Uint8Array): { index: number; band: Band } {
  if (data.length !== 8 || !filterTypes[data[7]!]) throw new Error('invalid-band');
  const v = new DataView(data.buffer, data.byteOffset, 8);
  const band: Band = { gain: v.getInt16(1) / 10, frequency: v.getUint16(3), q: v.getUint16(5) / 100, type: filterTypes[data[7]!]!, enabled: true };
  encodeBand(data[0]!, band); return { index: data[0]!, band };
}
