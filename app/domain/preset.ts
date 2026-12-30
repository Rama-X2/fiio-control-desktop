export const filterTypes = ['peak', 'lowShelf', 'highShelf', 'bandPass', 'lowPass', 'highPass', 'allPass'] as const;
export type FilterType = typeof filterTypes[number];
export interface Band { frequency: number; gain: number; q: number; type: FilterType; enabled: boolean }
export interface Preset { version: 1; id: string; name: string; preamp: number; bands: Band[]; source: string; updatedAt: string; model: string | null }
export interface Range { min: number; max: number; step: number }
export interface Capabilities { bandCount: number; frequency: Range; gain: Range; q: Range; preamp: Range; filters: readonly FilterType[]; eq: boolean; mute: boolean; volume: Range | null; gainModes: readonly string[] }
export const offlineCapabilities: Capabilities = { bandCount: 31, frequency: { min: 20, max: 20000, step: 1 }, gain: { min: -24, max: 12, step: .1 }, q: { min: .1, max: 128, step: .01 }, preamp: { min: -24, max: 12, step: .1 }, filters: filterTypes, eq: true, mute: false, volume: null, gainModes: [] };
export function finite(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error('invalid-range');
  return value;
}
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-object');
  return value as Record<string, unknown>;
}
export function label(value: unknown, max = 120): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f]/.test(value)) throw new Error('invalid-text');
  return value.trim();
}
export function validatePreset(value: unknown, caps = offlineCapabilities): Preset {
  const v = record(value);
  if (v.version !== 1 || !Array.isArray(v.bands) || v.bands.length < 1 || v.bands.length > caps.bandCount) throw new Error('invalid-preset');
  const bands = v.bands.map(item => {
    const b = record(item);
    if (!caps.filters.includes(b.type as FilterType) || typeof b.enabled !== 'boolean') throw new Error('unsupported-filter');
    return { frequency: finite(b.frequency, caps.frequency.min, caps.frequency.max), gain: finite(b.gain, caps.gain.min, caps.gain.max), q: finite(b.q, caps.q.min, caps.q.max), type: b.type as FilterType, enabled: b.enabled };
  });
  const id = label(v.id, 80);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('invalid-id');
  const updatedAt = label(v.updatedAt, 40);
  if (!Number.isFinite(Date.parse(updatedAt))) throw new Error('invalid-date');
  return { version: 1, id, name: label(v.name), preamp: finite(v.preamp, caps.preamp.min, caps.preamp.max), bands, source: label(v.source), updatedAt, model: v.model === null ? null : label(v.model) };
}
export function localProfileId(number: number): string {
  if (!Number.isInteger(number) || number < 1 || number > 5) throw new Error('invalid-profile');
  return 'ja11-local-user-' + number;
}
export function samePresetEdits(first: Preset, second: Preset | undefined): boolean {
  return !!second && first.id === second.id && first.name === second.name && first.model === second.model
    && first.preamp === second.preamp && first.bands.length === second.bands.length
    && first.bands.every((band, index) => {
      const other = second.bands[index]!;
      return band.frequency === other.frequency && band.gain === other.gain && band.q === other.q
        && band.type === other.type && band.enabled === other.enabled;
    });
}
export function newLocalProfile(number: number): Preset {
  return {...newPreset(), id:localProfileId(number), name:'USER' + number, model:'JadeAudio JA11',
    bands:[60,250,1000,4000,12000].map(frequency => ({frequency,gain:0,q:1,type:'peak',enabled:true}))};
}
export function newPreset(): Preset {
  return { version: 1, id: crypto.randomUUID(), name: 'New preset', preamp: 0, bands: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map(frequency => ({ frequency, gain: 0, q: 1, type: 'peak', enabled: true })), source: 'local', updatedAt: new Date().toISOString(), model: null };
}
