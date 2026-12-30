import '../desktop/contracts';
import { DeviceSession } from './session';
import { ja11, simulatorEntry } from './registry';
import { SimulatorTransport } from './simulator';
import { GenericAdapter } from './generic-adapter';
import { validatePreset, record } from '../domain/preset';
import { WebHidTransport } from './transports';
import { applyJa11, ja11Descriptor, ja11Slot, readJa11Preset, type HidBus, type AttachedHid } from './ja11';

const hid = (navigator as Navigator & { hid?: HidBus }).hid;
const physical = new DeviceSession([ja11], connection => {
  if (connection !== 'ready') window.hardware.state(connection, physical.entry?.model ?? (connection === 'failed' ? ja11.model : null));
});
const simulator = new DeviceSession([simulatorEntry], connection => window.hardware.state(connection, simulator.entry?.model ?? null));
let active = physical;
let officialOwnsDevice = false;
let lastEnabledSlot = 3;
let bound: AttachedHid | undefined;
let dismissed: AttachedHid | undefined;
let tail = Promise.resolve();
function serialized<T>(operation: () => Promise<T>) {
  const result = tail.then(operation);
  tail = result.then(() => {}, () => {});
  return result;
}
async function discover() {
  if (officialOwnsDevice || !hid || active !== physical) return [];
  const candidates = (await hid.getDevices()).flatMap(device => {
    const descriptor = ja11Descriptor(device);
    return descriptor ? [{ device, transport: new WebHidTransport(descriptor, device, hid, ja11.responseCrcStart) }] : [];
  });
  const single = candidates.length === 1 ? candidates[0]!.device : undefined;
  if (dismissed && !candidates.some(c => c.device === dismissed)) dismissed = undefined;
  if (single && single === dismissed) return [];
  if (!single && !bound && physical.state === (candidates.length ? 'ambiguous' : 'absent')) return [];
  if (bound !== single || physical.state !== 'ready') {
    lastEnabledSlot = 3; bound = single;
    await physical.connect(candidates.map(c => c.transport));
    if (physical.entry === ja11 && physical.state === 'ready') {
      try {
        const generation = physical.generation;
        const slot = await ja11Slot(physical);
        const preset = await readJa11Preset(physical);
        if (physical.generation === generation) window.hardware.state('ready', ja11.model, {slot, preset});
      } catch (error) {
        await physical.disconnect();
        throw error;
      }
    }
  }
  return candidates.map(c => c.device.productName);
}
let scheduled = false;
function onChange() {
  if (scheduled) return;
  scheduled = true;
  void serialized(async () => { scheduled = false; await discover(); }).catch(() => {});
}
hid?.addEventListener('connect', onChange);
hid?.addEventListener('disconnect', event => {
  if ((event as Event & {device: AttachedHid}).device === dismissed) dismissed = undefined;
  onChange();
});
// Windows can expose an interface after the initial HID event or firmware probe.
if (hid) setInterval(onChange, 2500);
onChange();

window.hardware.receive(async (id, command) => {
  try {
    const value = await serialized(async () => {
      switch (command.type) {
        case 'device.handoff':
          officialOwnsDevice=true; await active.disconnect(); bound=undefined; active=physical; return;
        case 'device.resume':
          officialOwnsDevice=false; return discover();
        case 'device.simulator':
          await active.disconnect(); bound = undefined; active = simulator;
          await simulator.connect([new SimulatorTransport()]); return;
        case 'device.disconnect':
          dismissed = bound;
          await active.disconnect(); active = physical; bound = undefined; return;
        case 'device.scan':
          dismissed = undefined;
          if (active === simulator) await simulator.disconnect();
          active = physical; return discover();
        case 'device.slot': return ja11Slot(active);
        case 'device.select-slot':
          if (typeof command.value !== 'number') throw new Error('invalid-slot');
          { const chosen=await ja11Slot(active, command.value); if (chosen !== 4) lastEnabledSlot=chosen; return chosen; }
        case 'device.read-preset': return readJa11Preset(active);
        case 'device.read-active-user1': {
          const generation = active.generation;
          const originalSlot = await ja11Slot(active);
          if (originalSlot !== 3 && command.value !== true) return null;
          try {
            if (originalSlot !== 3) await ja11Slot(active, 3);
            const preset = await readJa11Preset(active);
            if (await ja11Slot(active) !== 3) throw new Error('readback-failed');
            return preset;
          } finally {
            if (originalSlot !== 3 && active.generation === generation) await ja11Slot(active, originalSlot);
          }
        }
      }
      if (active === physical) {
        if (command.type === 'preset.apply') return applyJa11(physical, command.value);
        if (command.type === 'device.preview') {
          const value = record(command.value);
          if (value.part === undefined) throw new Error('invalid-field');
          return applyJa11(physical, value.preset, value.part);
        }
        if (command.type === 'eq.toggle') {
          const current = await ja11Slot(physical);
          if (current !== 4) lastEnabledSlot = current;
          return (await ja11Slot(physical, current === 4 ? lastEnabledSlot : 4)) !== 4;
        }
        if (command.type === 'dac.gain-up' || command.type === 'dac.gain-down') {
          const p = await readJa11Preset(physical);
          p.preamp = Math.max(-12, Math.min(12, p.preamp + (command.type === 'dac.gain-up' ? 1 : -1)));
          await applyJa11(physical, p, 5);
          return p.preamp;
        }
        throw new Error('capability-unavailable');
      }
      const adapter = new GenericAdapter(active);
      switch (command.type) {
        case 'preset.apply': return adapter.apply(validatePreset(command.value));
        case 'eq.toggle': return adapter.toggleEq();
        case 'dac.gain-up': return adapter.adjustGain(1);
        case 'dac.gain-down': return adapter.adjustGain(-1);
        default: throw new Error('unsupported-command');
      }
    });
    window.hardware.reply(id, { ok: true, value });
  } catch (error) { window.hardware.reply(id, { ok: false, error: error instanceof Error ? error.message : 'hardware-error' }); }
});
