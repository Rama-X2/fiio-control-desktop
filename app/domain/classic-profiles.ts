import { filterTypes, validatePreset } from './preset';
import original from '../../presets/presets_index.json';

export const classicProfiles = Object.entries(original).map(([key, item]) => validatePreset({
  version: 1, id: 'builtin-v1-' + key, name: item.name, model: null,
  updatedAt: '2026-09-16T00:00:00.000Z', source: 'builtin', preamp: item.globalGain,
  bands: item.bands.map(band => ({ frequency: band.frequency, gain: band.gain,
    q: band.qValue, type: filterTypes[band.filterType], enabled: true })),
}));
