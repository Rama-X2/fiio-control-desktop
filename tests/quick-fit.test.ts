import test from 'node:test';
import assert from 'node:assert/strict';
import { canApplyPreset } from '../app/hardware/compatible';
import { ja11, simulatorEntry } from '../app/hardware/registry';
import { newPreset } from '../app/domain/preset';
import { classicProfiles } from '../app/domain/classic-profiles';
import { logGrid } from '../app/domain/biquad';
import { standardTuning, tuneCorrection } from '../app/domain/optimizer';
import type { Curve } from '../app/domain/curves';

test('the JA11 picker excludes 10-band and out-of-range profiles', () => {
  const ten = newPreset();
  assert.equal(canApplyPreset(ten, ja11.model), false);
  assert.equal(canApplyPreset(ten, simulatorEntry.model), true);
  const five = classicProfiles[0]!;
  assert.equal(canApplyPreset(five, ja11.model), true);
  assert.equal(canApplyPreset({...five, preamp: -18}, ja11.model), false);
  assert.equal(canApplyPreset(five, null), false);
});

test('correction tuning respects the octave slope, treble transition and endpoint', () => {
  const grid = logGrid(256, 27, 19991);
  assert.equal(grid.at(-1), 19991);
  const curve: Curve = grid.map(f => [f, f < 1000 ? -6 : 6]);
  const t = {...standardTuning, smoothing: 0, trebleSmoothing: 0, maxSlope: 5, trebleMultiplier: 0};
  const tuned = tuneCorrection(curve, t);
  assert.equal(tuned.at(-1)![1], 0);
  assert.equal(tuned[0]![1], -6);
  for (let i = 1; i < tuned.length; i++) {
    const [f, db] = tuned[i]!, [previousF, previousDb] = tuned[i-1]!;
    assert.ok(Math.abs(db-previousDb) <= t.maxSlope * Math.log2(f/previousF) + 1e-8);
  }
  assert.throws(() => tuneCorrection(curve, {...t, transitionEnd: t.transitionStart}));
});
