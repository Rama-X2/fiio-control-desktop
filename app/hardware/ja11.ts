import { ja11, type Descriptor } from './registry';
import type { HidHandle } from './transports';
import { decodeBand, decodeGain, encodeBand, encodeGain } from './protocols/hid';
import type { DeviceSession } from './session';
import { newPreset, validatePreset } from '../domain/preset';

interface Report { reportId: number; items: { reportSize: number; reportCount: number }[] }
interface Collection { usage: number; usagePage: number; inputReports: Report[]; outputReports: Report[] }
export interface AttachedHid extends HidHandle { productName: string; vendorId: number; productId: number; collections: Collection[] }
export interface HidBus extends EventTarget { getDevices(): Promise<AttachedHid[]> }

function reportLength(reports: Report[]): number {
  const matched = reports.filter(r => r.reportId === 2);
  if (matched.length !== 1) return 0;
  return matched[0]!.items.reduce((bits, item) => bits + item.reportSize * item.reportCount, 0) / 8;
}
export function ja11Descriptor(device: Pick<AttachedHid, 'productName' | 'vendorId' | 'productId' | 'collections'>): Descriptor | null {
  const profile = ja11.identity;
  if (device.vendorId !== profile.vendorId || device.productId !== profile.productId || device.productName !== ja11.model) return null;
  const collections = device.collections.filter(c => c.usagePage === profile.usagePage && c.usage === profile.usage &&
    reportLength(c.inputReports) === profile.inputLength && reportLength(c.outputReports) === profile.outputLength);
  if (collections.length !== 1) return null;
  return { vendorId: device.vendorId, productId: device.productId, productName: device.productName,
    usagePage: 12, usage: 1, inputReportId: 2, outputReportId: 2, inputLength: 20, outputLength: 20 };
}
export async function readJa11Preset(session: DeviceSession) {
  if (session.entry !== ja11) throw new Error('device-not-ready');
  return session.execute(async read => {
    const preamp = decodeGain(await read(0x17));
    const bands = [];
    for (let index = 0; index < 5; index++) {
      const result = decodeBand(await read(0x15, Uint8Array.of(index)));
      if (result.index !== index) throw new Error('unrelated-response');
      bands.push(result.band);
    }
    return validatePreset({ ...newPreset(), model: ja11.model, name: ja11.model, preamp, bands }, ja11.capabilities!);
  });
}


type Request = Parameters<Parameters<DeviceSession['execute']>[0]>[0];

async function getSlot(request: Request) {
  const bytes = await request(0x16);
  if (bytes.length !== 1 || bytes[0]! > 4) throw new Error('invalid-slot-response');
  return bytes[0]!;
}
async function changeSlot(request: Request, slot: number) {
  await request(0x16, Uint8Array.of(slot), 'write');
  if (await getSlot(request) !== slot) throw new Error('readback-failed');
}
export async function ja11Slot(session: DeviceSession, requested?: number): Promise<number> {
  if (session.entry !== ja11) throw new Error('device-not-ready');
  if (requested !== undefined && (!Number.isInteger(requested) || requested < 0 || requested > 4)) throw new Error('invalid-slot');
  return session.execute(async request => {
    const current = await getSlot(request);
    if (requested === undefined || current === requested) return current;
    await changeSlot(request, requested);
    return requested;
  });
}
function equalBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((v,i) => v === b[i]);
}
interface Field { command: number; selector: Uint8Array; value: Uint8Array }
async function readField(request: Request, field: Field) {
  const bytes = await request(field.command, field.selector);
  if (field.command === 0x15) {
    if (decodeBand(bytes).index !== field.selector[0]) throw new Error('unrelated-response');
  } else decodeGain(bytes);
  return bytes;
}
export async function applyJa11(session: DeviceSession, input: unknown, part?: unknown) {
  if (session.entry !== ja11) throw new Error('device-not-ready');
  const preset = validatePreset(input, ja11.capabilities!);
  if (preset.bands.length !== 5 || preset.bands.some(b => !b.enabled)) throw new Error('unsupported-band-layout');
  const fields: Field[] = preset.bands.map((band,i) => ({command:0x15, selector:Uint8Array.of(i), value:encodeBand(i,band)}));
  fields.push({command:0x17, selector:new Uint8Array(), value:encodeGain(preset.preamp)});
  const explicitApply = part === undefined;
  if (!explicitApply && part !== 'all' && !(typeof part === 'number' && Number.isInteger(part) && part >= 0 && part < fields.length)) throw new Error('invalid-field');
  await session.execute(async request => {
    const originalSlot = await getSlot(request);
    const restore: Field[] = [];
    try {
      if (originalSlot !== 3) await changeSlot(request, 3);
      const selected = originalSlot === 3 && typeof part === 'number' ? [fields[part]!] : fields;
      const pending = [];
      for (const field of selected) {
        const original = await readField(request, field);
        // Stored values can survive USB reconnection while the audible EQ changes.
        if (explicitApply || !equalBytes(field.value, original)) pending.push({field, original});
      }
      for (const {field, original} of pending) {
        restore.push({...field, value:original});
        await request(field.command, field.value, 'write');
      }
      for (const {field} of pending) {
        if (!equalBytes(await readField(request, field), field.value)) throw new Error('readback-failed');
      }
      if (explicitApply && await getSlot(request) !== 3) throw new Error('readback-failed');
    } catch (error) {
      let restored = true;
      try {
        if (restore.length && await getSlot(request) !== 3) await changeSlot(request, 3);
        for (const field of restore) {
          try {
            await request(field.command, field.value, 'write');
            if (!equalBytes(await readField(request, field), field.value)) restored = false;
          } catch { restored = false; }
        }
      } catch { restored = false; }
      if (originalSlot !== 3) {
        try { await changeSlot(request, originalSlot); } catch { restored = false; }
      }
      if (!restored) throw new Error('restore-unconfirmed');
      throw error;
    }
  });
  return preset;
}
