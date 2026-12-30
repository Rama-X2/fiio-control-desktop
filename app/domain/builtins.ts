import { classicProfiles } from './classic-profiles';
import type { Preset } from './preset';
const frequencies = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const basePresets: Preset[] = [
  { id: 'builtin-neutral', name: 'Neutral', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0 },
  { id: 'builtin-gentle-bass', name: 'Gentle bass', gains: [2, 2, 1.5, .5, 0, 0, 0, 0, 0, 0], preamp: -5 },
  { id: 'builtin-vocal', name: 'Vocal presence', gains: [0, 0, 0, -.5, 0, 1, 1.5, 1, 0, 0], preamp: -4 },
].map(p => ({ version: 1, id: p.id, name: p.name, preamp: p.preamp, source: 'builtin', model: null, updatedAt: '2026-11-21T00:00:00.000Z', bands: frequencies.map((frequency, i) => ({ frequency, gain: p.gains[i]!, q: 1, type: 'peak', enabled: true })) }));

export const builtinPresets = [...basePresets, ...classicProfiles];

export function loadLibrary(personal: Preset[], removedFactoryIds: readonly string[]): Preset[] {
  const removed = new Set(removedFactoryIds);
  return [...builtinPresets.filter(p => !removed.has(p.id)), ...personal.filter(p => !p.id.startsWith('builtin-'))];
}
