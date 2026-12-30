import { integer } from './hid';
export function encodeBt11(feature: number, command: number, payload: Uint8Array = new Uint8Array()): Uint8Array { integer(feature, 127); integer(command, 255); integer(payload.length, 255); return Uint8Array.from([0xff, 3, 0, payload.length, 0, 29, feature << 1, command, ...payload]); }
export function decodeBt11(bytes: Uint8Array, expected: { feature: number; command: number }): Uint8Array {
  if (bytes.length < 8 || bytes[0] !== 0xff || bytes[1] !== 3 || bytes[2] !== 0 || bytes[4] !== 0 || bytes[5] !== 29 || bytes[6]! >> 1 !== expected.feature || bytes[7] !== expected.command) throw new Error('invalid-bt11-response');
  const end = 8 + bytes[3]!; if (bytes.length < end || bytes.subarray(end).some(v => v !== 0)) throw new Error('invalid-bt11-length'); return bytes.slice(8, end);
}
export const bt11FirmwareProbe = () => encodeBt11(0, 5);
export const bt11ReadCodecs = () => encodeBt11(24, 6);
export function bt11SetCodecs(codecs: number[]): Uint8Array { if (codecs.some(c => ![3, 5, 6, 7, 8].includes(c)) || new Set(codecs).size !== codecs.length) throw new Error('invalid-codec'); return encodeBt11(24, 7, Uint8Array.from([...codecs, 1, 0])); }
