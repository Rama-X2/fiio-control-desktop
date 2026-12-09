import assert from 'node:assert/strict';
import test from 'node:test';
import { ja11Slot } from '../app/hardware/ja11';
import { ja11 } from '../app/hardware/registry';
import type { DeviceSession } from '../app/hardware/session';
import { neutralShape, shapedTarget } from '../app/domain/optimizer';
import { classicProfiles } from '../app/domain/classic-profiles';
import original from '../presets/presets_index.json';

function slotFixture(initial: number, acknowledge = true) {
  let slot = initial;
  const written: number[] = [];
  const session = {
    entry: ja11,
    execute: (operation: Parameters<DeviceSession['execute']>[0]) =>
      operation(async (command, payload, mode) => {
        assert.equal(command, 0x16);
        if (mode === 'write') {
          assert.equal(payload?.length, 1);
          written.push(payload![0]!);
          if (acknowledge) slot = payload![0]!;
          return new Uint8Array();
        }
        return Uint8Array.of(slot);
      }),
  } as unknown as DeviceSession;
  return { session, written };
}

test('JA11 slot selection reads first and verifies changes', async () => {
  const { session, written } = slotFixture(3);
  assert.equal(await ja11Slot(session), 3);
  assert.equal(await ja11Slot(session, 3), 3);
  assert.deepEqual(written, []);
  assert.equal(await ja11Slot(session, 4), 4);
  assert.deepEqual(written, [4]);
});

test('JA11 rejects invalid slots and unconfirmed writes', async () => {
  const fixture = slotFixture(3, false);
  await assert.rejects(ja11Slot(fixture.session, 5), /invalid-slot/);
  assert.deepEqual(fixture.written, []);
  await assert.rejects(ja11Slot(fixture.session, 1), /readback-failed/);
  await assert.rejects(ja11Slot(slotFixture(255).session), /invalid-slot-response/);
});

test('target tuning uses shelves and tilt in dB per octave', () => {
  const curve: [number, number][] = [[20, 1], [1000, 2], [2000, 3], [18000, 4]];
  assert.deepEqual(shapedTarget(curve, neutralShape), curve);
  const tilted = shapedTarget(curve, { ...neutralShape, tilt: 2 });
  assert.equal(tilted[1]![1], 2);
  assert.equal(tilted[2]![1], 5);
  const shelves = shapedTarget(curve, { ...neutralShape, bassGain: 5, trebleGain: -4 });
  assert.ok(shelves[0]![1] > 5);
  assert.ok(shelves[3]![1] < 1);
  assert.throws(() => shapedTarget(curve, { ...neutralShape, tilt: Infinity }));
});

test('v1 profiles retain their original gains and band settings', () => {
  assert.equal(classicProfiles.length, 9);
  for (const item of Object.values(original)) {
    const profile = classicProfiles.find(preset => preset.name === item.name)!;
    assert.equal(profile.preamp, item.globalGain);
    assert.deepEqual(profile.bands.map(b => [b.frequency, b.gain, b.q]),
      item.bands.map(b => [b.frequency, b.gain, b.qValue]));
  }
});
