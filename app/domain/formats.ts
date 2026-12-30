import { filterTypes, newPreset, record, validatePreset, type FilterType, type Preset } from './preset';
import { logGrid, response } from './biquad';
import { validateCurve, type Curve } from './curves';
import { fromOfficial } from '../cloud/preset-map';
export type PresetFormat = 'json' | 'apo' | 'peace' | 'wavelet' | 'squiglink';
export type ImportResult = { kind: 'preset'; preset: Preset } | { kind: 'curve'; curve: Curve; approximate: true };
const apoTypes: Record<string, FilterType> = { PK: 'peak', LSC: 'lowShelf', HSC: 'highShelf', LP: 'lowPass', LPQ: 'lowPass', HP: 'highPass', HPQ: 'highPass', BP: 'bandPass', AP: 'allPass' };
const peaceTypes: Record<number, FilterType> = { 0: 'peak', 1: 'lowPass', 2: 'highPass', 3: 'bandPass', 7: 'allPass', 14: 'lowShelf', 15: 'highShelf' };
export function importPreset(text: string, format: PresetFormat, name = 'Imported preset'): ImportResult {
  if (text.length > 2000000) throw new Error('file-too-large');
  const p = newPreset(); p.name = name.slice(0, 120); p.source = `Import / ${format}`;
  if (format === 'json') {
    const data = record(JSON.parse(text));
    return { kind: 'preset', preset: data.version === 1 ? validatePreset({ ...data, id: p.id }) : fromOfficial(Array.isArray(data.bands) && typeof data.name === 'string' ? { styleName: data.name, masterGain: data.globalGain, eqParamsJson: data.bands } : data) };
  }
  if (/^\s*GraphicEQ:/im.test(text) || format === 'wavelet') {
    const line = text.split(/\r?\n/).find(l => /^\s*GraphicEQ:/i.test(l)); if (!line) throw new Error('invalid-graphic-eq');
    const curve = validateCurve(line.replace(/^\s*GraphicEQ:/i, '').split(';').map(pair => pair.trim().split(/\s+/).map(Number)));
    return { kind: 'curve', curve, approximate: true };
  }
  if (format === 'peace') {
    const sections: Record<string, Record<string, string>> = {}; let section = '';
    for (const line of text.split(/[\r\n]+/)) { const header = line.trim().match(/^\[([^\]]+)\]$/); if (header) { section = header[1]!.toLowerCase(); sections[section] = {}; continue; } const pair = line.match(/^\s*([^=]+)=(.*)$/); if (pair && section) sections[section]![pair[1]!.trim().toLowerCase()] = pair[2]!.trim(); }
    if (Object.keys(sections).some(s => /^(frequencies|gains|qualities|filters)\d+$/.test(s))) throw new Error('multichannel-preset-unsupported');
    const frequencies = sections.frequencies; if (!frequencies) throw new Error('invalid-peace');
    const indices = Object.keys(frequencies).map(k => Number(k.replace('frequency', ''))).sort((a, b) => a - b);
    p.preamp = Number(sections.general?.preamp ?? sections.preamp?.preamp ?? 0);
    p.bands = indices.map(i => { const type = peaceTypes[Number(sections.filters?.[`filter${i}`] ?? 0)]; if (!type) throw new Error('unsupported-filter'); return { frequency: Number(frequencies[`frequency${i}`]), gain: Number(sections.gains?.[`gain${i}`] ?? 0), q: Number(sections.qualities?.[`quality${i}`] ?? Math.SQRT1_2), type, enabled: sections.enabled?.[`enabled${i}`] !== '0' }; });
    return { kind: 'preset', preset: validatePreset(p) };
  }
  // Squiglink exports Equalizer APO text. Frequency/level files are explicit response curves.
  if (format === 'squiglink' && !/^Filter\s/im.test(text)) {
    const rows = text.split(/[\r\n]+/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    if (/frequency/i.test(rows[0] ?? '')) rows.shift();
    return { kind: 'curve', curve: validateCurve(rows.map(s => s.split(/[\s,;]+/).map(Number))), approximate: true };
  }
  p.bands = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const preamp = line.match(/^Preamp:\s*([-+\d.e]+)\s*dB$/i); if (preamp) { p.preamp = Number(preamp[1]); continue; }
    const band = line.match(/^Filter\s+\d+:\s*(ON|OFF)\s+(\w+)\s+Fc\s+([-+\d.e]+)\s*Hz(?:\s+Gain\s+([-+\d.e]+)\s*dB)?(?:\s+Q\s+([-+\d.e]+))?$/i);
    if (!band) throw new Error('unsupported-apo-directive'); const type = apoTypes[band[2]!.toUpperCase()]; if (!type) throw new Error('unsupported-filter');
    p.bands.push({ frequency: Number(band[3]), gain: Number(band[4] ?? 0), q: Number(band[5] ?? Math.SQRT1_2), type, enabled: band[1]!.toUpperCase() === 'ON' });
  }
  return { kind: 'preset', preset: validatePreset(p) };
}
export function exportPreset(input: Preset, format: PresetFormat): string {
  const p = validatePreset(input);
  if (format === 'json') return JSON.stringify(p, null, 2);
  if (format === 'wavelet') return `# Sampled response including preamp; approximate when fitted back to PEQ\nGraphicEQ: ${logGrid(127).map(f => `${f.toFixed(2)} ${(response(p.bands, f) + p.preamp).toFixed(3)}`).join('; ')}\n`;
  if (format === 'peace') {
    if (p.bands.some(b => !b.enabled)) throw new Error('peace-bypass-unsupported');
    const typeIds = { peak: 0, lowPass: 1, highPass: 2, bandPass: 3, allPass: 7, lowShelf: 14, highShelf: 15 };
    return `[General]\nPreamp=${p.preamp}\n[Speakers]\nSpeakerId0=0\nSpeakerTargets0=all\nSpeakerName0=All\n` + [['Frequencies', 'Frequency', (i: number) => p.bands[i]!.frequency], ['Gains', 'Gain', (i: number) => p.bands[i]!.gain], ['Qualities', 'Quality', (i: number) => p.bands[i]!.q], ['Filters', 'Filter', (i: number) => typeIds[p.bands[i]!.type]]].map(([section, key, get]) => `[${section}]\n${p.bands.map((_, i) => `${key}${i + 1}=${(get as (i: number) => number)(i)}`).join('\n')}\n`).join('');
  }
  const codes: Record<FilterType, string> = { peak: 'PK', lowShelf: 'LSC', highShelf: 'HSC', lowPass: 'LPQ', highPass: 'HPQ', bandPass: 'BP', allPass: 'AP' };
  return `Preamp: ${p.preamp} dB\n` + p.bands.map((b, i) => `Filter ${i + 1}: ${b.enabled ? 'ON' : 'OFF'} ${codes[b.type]} Fc ${b.frequency} Hz${['peak', 'lowShelf', 'highShelf'].includes(b.type) ? ` Gain ${b.gain} dB` : ''} Q ${b.q}`).join('\n') + '\n';
}
