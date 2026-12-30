import { newPreset, record, filterTypes, validatePreset, type Preset } from '../domain/preset';
import modelTypes from './model-types.json';
export function fromOfficial(value: unknown): Preset {
  const v = record(value); const raw = typeof v.eqParamsJson === 'string' ? JSON.parse(v.eqParamsJson) : v.eqParamsJson;
  if (!Array.isArray(raw)) throw new Error('invalid-preset');
  return validatePreset({ ...newPreset(), name: v.styleName, preamp: v.masterGain, source: 'FiiO cloud', model: Object.entries(modelTypes).find(([, type]) => type === v.deviceType)?.[0] ?? null, bands: raw.map(item => { const b = record(item); return { frequency: b.frequency, gain: b.gain, q: b.qValue, type: filterTypes[b.filterType as number], enabled: true }; }) });
}
export function toOfficial(preset: Preset, userId: string): Record<string, unknown> {
  const p = validatePreset(preset); const deviceType = modelTypes[p.model as keyof typeof modelTypes];
  if (deviceType === undefined || p.bands.some(b => !b.enabled)) throw new Error('cloud-model-required');
  return { styleName: p.name, description: '', userId, customOrNot: true, shareOrNot: false, id: -1, deviceType, masterGain: p.preamp, eqParamsJson: p.bands.map(b => ({ frequency: b.frequency, gain: b.gain, qValue: b.q, filterType: filterTypes.indexOf(b.type) })) };
}
