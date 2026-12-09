import test from 'node:test';
import assert from 'node:assert/strict';
import { response, safePreamp, logGrid } from '../app/domain/biquad';
import { validateCurve } from '../app/domain/curves';
import { fitCurve, defaultFit } from '../app/domain/optimizer';
import { newPreset } from '../app/domain/preset';
import { exportPreset, importPreset } from '../app/domain/formats';
import official from './fixtures/official-optimizer.json';
test('RBJ peak center, reciprocal boost/cut and stacked anti-clipping', () => {
  const band = { frequency: 1000, gain: 6, q: 1, type: 'peak' as const, enabled: true };
  for (const fs of [44100, 48000, 96000]) { assert.ok(Math.abs(response([band], 1000, fs) - 6) < 1e-8); assert.ok(Math.abs(response([band, { ...band, gain: -6 }], 1000, fs)) < 1e-8); }
  const p = newPreset(); p.bands = [band, band]; assert.ok(safePreamp(p) <= -13); assert.equal(p.preamp, 0);
});
test('optimizer recovers a nonflat known response; missing curves rejected', () => {
  const original = [{ frequency: 250, gain: 5, q: .8, type: 'peak' as const, enabled: true }, { frequency: 3500, gain: -4, q: 2, type: 'peak' as const, enabled: true }];
  const desired = logGrid(512).map(f => [f, response(original, f)]); const fit = fitCurve(desired, { ...defaultFit, bands: 3 });
  assert.ok(fit.rmsAfter < .4, `rms=${fit.rmsAfter}`); assert.ok(fit.rmsAfter < fit.rmsBefore / 3); assert.throws(() => validateCurve(null)); assert.throws(() => validateCurve([[100, 0], [50, 1]]));
});
test('local fit compared against a real official optimizer fixture', () => {
  const fr = official.response.fr;
  const desired = fr.frequency.map((f, i) => [f, fr.equalization[i]!]);
  const fit = fitCurve(desired);
  const serverBands = official.response.parametric_eq.filters.map(b => ({ frequency: b.fc, gain: b.gain, q: b.q, type: 'peak' as const, enabled: true }));
  const samples = fr.frequency.map((f, i) => ({ f, y: fr.equalization[i]! })).filter(p => p.f >= 20 && p.f <= 20000);
  const serverRms = Math.sqrt(samples.reduce((sum, p) => sum + (response(serverBands, p.f) - p.y) ** 2, 0) / samples.length);
  console.log(`Official fixture: local RMS=${fit.rmsAfter.toFixed(3)} dB; server RMS=${serverRms.toFixed(3)} dB`);
  assert.ok(fit.rmsAfter < fit.rmsBefore * .6); assert.ok(fit.rmsAfter < serverRms + 1.5);
});
test('JSON/APO/Peace/Squiglink round trips; Wavelet explicitly requires fitting; reject unsupported directives', () => {
  const p = newPreset(); p.preamp = -4; p.bands[2]!.gain = 3;
  for (const format of ['json', 'apo', 'peace', 'squiglink'] as const) { const imported = importPreset(exportPreset(p, format), format); assert.equal(imported.kind, 'preset'); if (imported.kind === 'preset') { assert.deepEqual(imported.preset.bands, p.bands); assert.equal(imported.preset.preamp, -4); } }
  const graphic = importPreset(exportPreset(p, 'wavelet'), 'wavelet'); assert.equal(graphic.kind, 'curve');
  assert.throws(() => importPreset('Include: arbitrary.txt', 'apo'));
  assert.throws(() => importPreset('Filter 1: ON NOTCH Fc 100 Hz Q 1', 'apo'));
  assert.throws(() => importPreset(exportPreset({ ...p, bands: Array(31).fill(p.bands[0]) }, 'apo') + 'Filter 32: ON PK Fc 1000 Hz Gain 0 dB Q 1', 'apo'));
});
