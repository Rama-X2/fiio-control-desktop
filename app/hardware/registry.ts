import catalogue from '../../docs/audit/devices.json';
import { offlineCapabilities, type Capabilities } from '../domain/preset';
export type Family = 'generic-hid' | 'k17-serial' | 'bt11' | 'legacy-usb' | 'bluetooth' | 'firmware';
export interface Descriptor { vendorId: number; productId: number; usagePage: number; usage: number; inputReportId: number; outputReportId: number; inputLength: number; outputLength: number; productName: string; serialNumber?: string }
export interface Identity { vendorId: number | null; productId: number | null; usagePage: number | null; usage: number | null; inputReportId: number | null; outputReportId: number | null; inputLength: number | null; outputLength: number | null }
export interface DeviceEntry { responseCrcStart?: 0 | 2; model: string; aliases: string[]; family: Family; identity: Identity; capabilities: Capabilities | null; pacingMs: number; evidence: string; validation: 'unverified' | 'fixture' | 'hardware'; probe: null | { command: number; expectedPayloadHex: string } }
export const ja11: DeviceEntry = {
  model: 'JadeAudio JA11', aliases: ['JadeAudio JA11'], family: 'generic-hid',
  identity: { vendorId: 0x2972, productId: 0x0102, usagePage: 12, usage: 1, inputReportId: 2, outputReportId: 2, inputLength: 20, outputLength: 20 },
  capabilities: { ...offlineCapabilities, bandCount: 5, filters: ['peak','lowShelf','highShelf'], gain: {min:-12,max:12,step:.1}, preamp: {min:-12,max:12,step:.1}, eq: true },
  responseCrcStart: 2, pacingMs: 100, evidence: 'docs/audit/JA11.md', validation: 'hardware',
  probe: { command: 0x0b, expectedPayloadHex: '0214' },
};
const unknownIdentity: Identity = { vendorId: null, productId: null, usagePage: null, usage: null, inputReportId: null, outputReportId: null, inputLength: null, outputLength: null };
const names = new Set([...catalogue.androidCatalog.flatMap(g => g.models), ...catalogue.webEnumeration.map(g => g.name)]);
export const registry: DeviceEntry[] = [...names].filter(n => !/unknown/i.test(n)).map(model => model === ja11.model ? ja11 : ({ model, aliases: [model], family: /K17|K19/i.test(model) ? 'k17-serial' : /BT11|Air.?Link/i.test(model) ? 'bt11' : /KA11|KA13|Q11/i.test(model) ? 'legacy-usb' : /UTWS|LC-BT|BTR3|BTR5|BTR7|FW[35]|EH[13]/i.test(model) ? 'bluetooth' : 'generic-hid', identity: { ...unknownIdentity }, capabilities: null, pacingMs: /BT11|Air.?Link/i.test(model) ? 300 : /KA17|K13/i.test(model) ? 200 : 100, evidence: 'docs/audit/devices.json; no complete model descriptor captured', validation: 'unverified', probe: null }));
export const simulatorEntry: DeviceEntry = { model: 'Protocol simulator', aliases: ['Protocol simulator'], family: 'generic-hid', identity: { vendorId: 0, productId: 0, usagePage: 0xff00, usage: 1, inputReportId: 7, outputReportId: 7, inputLength: 64, outputLength: 64 }, capabilities: { ...offlineCapabilities, bandCount: 10 }, pacingMs: 0, evidence: 'docs/audit/protocol-vectors.json; test transport only', validation: 'fixture', probe: { command: 0x0b, expectedPayloadHex: '53494d31' } };
export function matches(d: Descriptor, e: DeviceEntry): boolean {
  if (e === ja11 && d.productName !== ja11.model) return false;
  if (!e.probe || !e.capabilities || e.validation === 'unverified') return false;
  return (Object.keys(e.identity) as (keyof Identity)[]).every(key => e.identity[key] !== null && d[key] === e.identity[key]);
}
export function identify(d: Descriptor, entries = registry): { state: 'discovered' | 'ambiguous' | 'unsupported'; entry?: DeviceEntry } {
  const candidates = entries.filter(e => matches(d, e));
  return candidates.length === 1 ? { state: 'discovered', entry: candidates[0]! } : { state: candidates.length ? 'ambiguous' : 'unsupported' };
}
