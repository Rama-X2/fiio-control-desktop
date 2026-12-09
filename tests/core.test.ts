import test from 'node:test';
import assert from 'node:assert/strict';
import vectors from '../docs/audit/protocol-vectors.json';
import { crc8, encodeHid, decodeHid, encodeGain, decodeGain, encodeBand, decodeBand } from '../app/hardware/protocols/hid';
import { encodeSerial, decodeSerial, SerialParser } from '../app/hardware/protocols/serial';
import { identify, simulatorEntry, type Descriptor } from '../app/hardware/registry';
import { newPreset, validatePreset } from '../app/domain/preset';
import { encodeK17Band, decodeK17Bands } from '../app/hardware/protocols/k17';
import { bt11FirmwareProbe, encodeBt11, decodeBt11 } from '../app/hardware/protocols/bt11';
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').toUpperCase().match(/../g)!.join(' ');
test('family adapters preserve K17 table quantization and BT11 framing isolation', () => {
  const result = encodeK17Band(0, { frequency: 1000, gain: 3, q: 1, type: 'peak', enabled: true }); const frame = decodeSerial(result.packet); assert.equal(frame.index, 1); assert.equal(frame.payload.length, 12); assert.equal(result.quantized.frequency, 1000);
  const table = new Uint8Array(310); for (let i = 0; i < 31; i++) table.set(frame.payload.slice(2), i * 10); assert.equal(decodeK17Bands(table)[30]!.gain, 3);
  assert.throws(() => decodeK17Bands(table.slice(1)));
  assert.equal(hex(bt11FirmwareProbe()), 'FF 03 00 00 00 1D 00 05');
  assert.deepEqual([...decodeBt11(encodeBt11(24, 6, Uint8Array.of(8)), { feature: 24, command: 6 })], [8]); assert.throws(() => decodeBt11(bt11FirmwareProbe(), { feature: 24, command: 6 }));
});
test('reference CRC and five independent HID golden frames', () => {
  assert.equal(crc8(new TextEncoder().encode('123456789')), 0xa1);
  const frames = [encodeHid('read', 0, 0x1a), encodeHid('read', 0, 0x15, Uint8Array.of(0)), encodeHid('read', 0, 0xb), encodeHid('write', 0, 0x17, encodeGain(-3)), encodeHid('write', 0, 0x15, encodeBand(0, { frequency: 1000, gain: 3, q: 1, type: 'peak', enabled: true }))];
  assert.deepEqual(frames.map(hex), Object.values(vectors.hidExamples));
});
test('HID validates CRC, sequence, command, padding and embedded terminator', () => {
  const b = encodeHid('read', 65535, 0x15, Uint8Array.of(0xee, 0));
  assert.deepEqual([...decodeHid(b).payload], [0xee, 0]);
  assert.throws(() => decodeHid(b, { sequence: 0, command: 0x15 }));
  assert.throws(() => decodeHid(b, { sequence: 65535, command: 0x16 }));
  for (let i = 0; i < b.length; i++) { const bad = b.slice(); bad[i]! ^= 1; assert.throws(() => decodeHid(bad)); }
  const padded = new Uint8Array(64); padded.set(b); assert.equal(decodeHid(padded).sequence, 65535); padded[63] = 1; assert.throws(() => decodeHid(padded));
});
test('signed gain and band round trip; invalid values rejected', () => {
  for (const gain of [-24, -3, 0, 12]) assert.equal(decodeGain(encodeGain(gain)), gain);
  const band = { frequency: 1000, gain: -3, q: 1.25, type: 'peak' as const, enabled: true };
  assert.deepEqual(decodeBand(encodeBand(9, band)), { index: 9, band });
  assert.throws(() => encodeBand(0, { ...band, q: NaN })); assert.throws(() => encodeBand(0, { ...band, enabled: false }));
});
test('three reference serial frames and fragmented/coalesced input', () => {
  const frames = [0x11, 0x66, 0xaa].map(n => encodeSerial({ operation: 0xa7, index: 0, address: 0x30, payload: Uint8Array.of(n, 0) }));
  assert.deepEqual(frames.map(hex), Object.values(vectors.serialExamples));
  const parser = new SerialParser(); assert.deepEqual(parser.push(frames[0]!.slice(0, 5)), []);
  assert.equal(parser.push(Buffer.concat([frames[0]!.slice(5), frames[1]!])).length, 2);
  const bad = frames[2]!.slice(); bad[9]! ^= 1; assert.throws(() => decodeSerial(bad));
});
test('names/vendor filters never grant access; ambiguous entries rejected', () => {
  const d = { ...simulatorEntry.identity, productName: 'Protocol simulator' } as Descriptor;
  assert.equal(identify(d).state, 'unsupported');
  assert.equal(identify(d, [simulatorEntry]).state, 'discovered');
  assert.equal(identify(d, [simulatorEntry, simulatorEntry]).state, 'ambiguous');
  assert.equal(identify({ ...d, inputLength: 63 }, [simulatorEntry]).state, 'unsupported');
  assert.equal(identify({ ...d, productName: 'FiiO KA17', vendorId: 10610 }).state, 'unsupported');
});
test('preset finite values, no silent truncation, immutable normalized copy', () => {
  const p = newPreset(); assert.deepEqual(validatePreset(p), p);
  assert.throws(() => validatePreset({ ...p, preamp: Infinity }));
  assert.throws(() => validatePreset({ ...p, bands: Array(32).fill(p.bands[0]) }));
  assert.throws(() => validatePreset({ ...p, id: '../secret' }));
  const copy = validatePreset(p); copy.bands[0]!.gain = 2; assert.equal(p.bands[0]!.gain, 0);
});
