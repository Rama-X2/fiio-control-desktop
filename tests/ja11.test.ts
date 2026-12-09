import test from 'node:test';
import assert from 'node:assert/strict';
import { ja11Descriptor } from '../app/hardware/ja11';
import { decodeHid } from '../app/hardware/protocols/hid';
import { defaultSettings, validateSettings } from '../app/domain/settings';

test('JA11 requires its exact control interface, product and report dimensions', () => {
  const report = { reportId: 2, items: [{ reportSize: 8, reportCount: 20 }] };
  const collection = { usagePage: 12, usage: 1, inputReports: [report], outputReports: [report] };
  const device = { vendorId: 0x2972, productId: 0x0102, productName: 'JadeAudio JA11', collections: [collection] };
  assert.equal(ja11Descriptor(device)?.outputLength, 20);
  assert.equal(ja11Descriptor({ ...device, productId: 0x0103 }), null);
  assert.equal(ja11Descriptor({ ...device, productName: 'USB Audio' }), null);
  assert.equal(ja11Descriptor({ ...device, collections: [{ ...collection, outputReports: [] }] }), null);
});
test('JA11 physical firmware response uses CRC from sequence through payload', () => {
  const bytes = Buffer.from('bb0b00000b020214b6ee00000000000000000000','hex');
  const expected = { sequence: 0, command: 0x0b, mode: 'read' as const };
  assert.deepEqual(Array.from(decodeHid(bytes,expected,2).payload), [2,20]);
  assert.throws(() => decodeHid(bytes,expected));
  bytes[7] = bytes[7]! ^ 1;
  assert.throws(() => decodeHid(bytes,expected,2));
});
test('new profiles start crimson and arbitrary valid accents survive each window independently', () => {
  const settings = defaultSettings();
  assert.equal(settings.studio.accent,'#d32d4f');
  assert.equal(settings.studio.theme, 'light');
  assert.equal(settings.quick.theme, 'light');
  settings.quick.theme = 'dark';
  settings.quick.accent = '#4A67C1';
  settings.studio.accent = '#b7e46b';
  assert.deepEqual(validateSettings(settings),settings);
  settings.studio.accent = 'red; background:url(test)';
  assert.throws(() => validateSettings(settings));
});
