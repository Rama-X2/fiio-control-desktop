import test from 'node:test';
import assert from 'node:assert/strict';
import { DeviceSession } from '../app/hardware/session';
import { SimulatorTransport } from '../app/hardware/simulator';
import { simulatorEntry } from '../app/hardware/registry';
import { GenericAdapter } from '../app/hardware/generic-adapter';
import { newPreset } from '../app/domain/preset';
test('absent and multiple devices never send probes; explicit simulator reaches ready after probe', async () => {
  const states: string[] = []; const s = new DeviceSession([simulatorEntry], state => states.push(state)); const t = new SimulatorTransport();
  await s.connect([]); await assert.rejects(s.execute(async r => r(0xb))); assert.equal(t.requests.length, 0);
  await s.connect([t, new SimulatorTransport()]); assert.equal(s.state, 'ambiguous'); assert.equal(t.requests.length, 0);
  await s.connect([t]); assert.deepEqual(states.slice(-4), ['discovered', 'opening', 'probing', 'ready']); await s.disconnect();
});
test('unplug cancels active and queued work; replug does not accept stale response', async () => {
  const s = new DeviceSession([simulatorEntry]); const t = new SimulatorTransport(); await s.connect([t]); t.delayMs = 80;
  const a = s.execute(r => r(0x1a)); const b = s.execute(r => r(0x1a));
  const rejected = Promise.all([assert.rejects(a), assert.rejects(b)]); setTimeout(() => t.unplug(), 5); await rejected;
  assert.equal(s.state, 'absent'); const next = new SimulatorTransport(); await s.connect([next]); assert.equal(s.state, 'ready'); await s.disconnect();
});
test('bad probe and timeouts never reach ready', async () => {
  const t = new SimulatorTransport(); t.corrupt = true; const s = new DeviceSession([simulatorEntry], undefined, 10);
  await assert.rejects(s.connect([t])); assert.equal(s.state, 'failed'); assert.equal(t.opened, false);
  t.corrupt = false; t.delayMs = 30; await assert.rejects(s.connect([t])); assert.equal(s.state, 'failed');
});
test('single-flight transactions and readback confirmed apply; failed write never reports success', async () => {
  const t = new SimulatorTransport(); const s = new DeviceSession([simulatorEntry]); await s.connect([t]);
  const order: number[] = []; await Promise.all([s.execute(async r => { order.push(1); await r(0x1a); order.push(2); }), s.execute(async r => { order.push(3); await r(0x1a); order.push(4); })]); assert.deepEqual(order, [1, 2, 3, 4]);
  const adapter = new GenericAdapter(s); await adapter.apply(newPreset()); assert.equal(await adapter.toggleEq(), false);
  t.failWrite = true; await assert.rejects(adapter.apply(newPreset())); await s.disconnect();
});
