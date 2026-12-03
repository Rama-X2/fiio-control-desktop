"use strict";

// app/desktop/optimizer-worker.ts
var import_node_worker_threads = require("node:worker_threads");

// app/domain/preset.ts
function finite(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error("invalid-range");
  return value;
}
function newPreset() {
  return { version: 1, id: crypto.randomUUID(), name: "New preset", preamp: 0, bands: [31, 62, 125, 250, 500, 1e3, 2e3, 4e3, 8e3, 16e3].map((frequency) => ({ frequency, gain: 0, q: 1, type: "peak", enabled: true })), source: "local", updatedAt: (/* @__PURE__ */ new Date()).toISOString(), model: null };
}

// app/domain/biquad.ts
function coefficients(band, sampleRate = 48e3) {
  finite(sampleRate, 4e4, 384e3);
  finite(band.frequency, 1, sampleRate / 2 - 1);
  finite(band.q, 0.01, 128);
  finite(band.gain, -120, 120);
  const w = 2 * Math.PI * band.frequency / sampleRate, c = Math.cos(w), a = Math.sin(w) / (2 * band.q), A = 10 ** (band.gain / 40), s = 2 * Math.sqrt(A) * a;
  let b0, b1, b2, a0, a1, a2;
  a0 = 1 + a;
  a1 = -2 * c;
  a2 = 1 - a;
  switch (band.type) {
    case "peak":
      b0 = 1 + a * A;
      b1 = -2 * c;
      b2 = 1 - a * A;
      a0 = 1 + a / A;
      a2 = 1 - a / A;
      break;
    case "lowShelf":
      b0 = A * (A + 1 - (A - 1) * c + s);
      b1 = 2 * A * (A - 1 - (A + 1) * c);
      b2 = A * (A + 1 - (A - 1) * c - s);
      a0 = A + 1 + (A - 1) * c + s;
      a1 = -2 * (A - 1 + (A + 1) * c);
      a2 = A + 1 + (A - 1) * c - s;
      break;
    case "highShelf":
      b0 = A * (A + 1 + (A - 1) * c + s);
      b1 = -2 * A * (A - 1 + (A + 1) * c);
      b2 = A * (A + 1 + (A - 1) * c - s);
      a0 = A + 1 - (A - 1) * c + s;
      a1 = 2 * (A - 1 - (A + 1) * c);
      a2 = A + 1 - (A - 1) * c - s;
      break;
    case "lowPass":
      b0 = (1 - c) / 2;
      b1 = 1 - c;
      b2 = b0;
      break;
    case "highPass":
      b0 = (1 + c) / 2;
      b1 = -(1 + c);
      b2 = b0;
      break;
    case "bandPass":
      b0 = a;
      b1 = 0;
      b2 = -a;
      break;
    case "allPass":
      b0 = 1 - a;
      b1 = -2 * c;
      b2 = 1 + a;
      break;
    default:
      throw new Error("unsupported-filter");
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
function responseAt(coef, frequency, sampleRate = 48e3) {
  const w = 2 * Math.PI * frequency / sampleRate, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = coef[0] + coef[1] * c + coef[2] * c2, ni = -coef[1] * s - coef[2] * s2;
  const dr = 1 + coef[3] * c + coef[4] * c2, di = -coef[3] * s - coef[4] * s2;
  return 10 * Math.log10(Math.max(1e-24, (nr * nr + ni * ni) / Math.max(1e-24, dr * dr + di * di)));
}
function logGrid(count = 256, min = 20, max = 2e4) {
  return Array.from({ length: count }, (_, i) => i === count - 1 ? max : min * (max / min) ** (i / (count - 1)));
}
function safePreamp(preset, headroom = 1, sampleRate = 48e3) {
  finite(headroom, 0, 12);
  const filters = preset.bands.filter((b) => b.enabled).map((b) => coefficients(b, sampleRate));
  const points = [...logGrid(8192), ...preset.bands.map((b) => b.frequency)];
  const peak = Math.max(0, ...points.map((f) => filters.reduce((sum, c) => sum + responseAt(c, f, sampleRate), 0)));
  const required = Math.min(preset.preamp, -Math.ceil((peak + headroom) * 10) / 10);
  if (required < -24) throw new Error("headroom-out-of-range");
  return required;
}

// app/domain/curves.ts
function validateCurve(value) {
  if (!Array.isArray(value) || value.length < 2 || value.length > 5e4) throw new Error("curve-unavailable");
  let previous = 0;
  return value.map((point) => {
    if (!Array.isArray(point) || point.length !== 2) throw new Error("invalid-curve");
    const f = finite(point[0], 1, 2e5), db = finite(point[1], -200, 200);
    if (f <= previous) throw new Error("invalid-curve-order");
    previous = f;
    return [f, db];
  });
}
function interpolate(curve, frequency) {
  if (frequency < curve[0][0] || frequency > curve[curve.length - 1][0]) throw new Error("curve-coverage");
  let low = 0, high = curve.length - 1;
  while (high - low > 1) {
    const mid = low + high >> 1;
    if (curve[mid][0] <= frequency) low = mid;
    else high = mid;
  }
  const a = curve[low], b = curve[high];
  return a[1] + (b[1] - a[1]) * Math.log(frequency / a[0]) / Math.log(b[0] / a[0]);
}

// app/domain/optimizer.ts
var SOLVER_VERSION = "coordinate-rbj-2";
var defaultFit = { bands: 10, sampleRate: 48e3, minGain: -12, maxGain: 12, minQ: 0.25, maxQ: 8, minFrequency: 20, maxFrequency: 2e4, headroom: 1 };
function fitCurve(desiredInput, options = defaultFit) {
  const desired = validateCurve(desiredInput);
  finite(options.bands, 1, 31);
  if (!Number.isInteger(options.bands)) throw new Error("invalid-band-count");
  finite(options.sampleRate, 44100, 192e3);
  finite(options.minGain, -24, 0);
  finite(options.maxGain, 0, 12);
  finite(options.minQ, 0.1, 128);
  finite(options.maxQ, options.minQ, 128);
  const min = Math.max(options.minFrequency, desired[0][0]), max = Math.min(options.maxFrequency, desired.at(-1)[0], options.sampleRate / 2 - 1);
  finite(min, 20, 19999);
  finite(max, min + 1, 2e4);
  const grid = logGrid(256, min, max);
  const target = grid.map((f) => interpolate(desired, f));
  let total = grid.map(() => 0);
  const bands = [];
  const curves = [];
  const cost = (curve) => curve.reduce((sum, value, i) => sum + (value - target[i]) ** 2, 0) / curve.length;
  const bandCurve = (band) => {
    const coef = coefficients(band, options.sampleRate);
    return grid.map((f) => responseAt(coef, f, options.sampleRate));
  };
  for (let index = 0; index < options.bands; index++) {
    const residual = target.map((v, i) => v - total[i]);
    let peak = 0;
    residual.forEach((v, i) => {
      if (Math.abs(v) > Math.abs(residual[peak])) peak = i;
    });
    const band = { frequency: grid[peak], gain: Math.max(options.minGain, Math.min(options.maxGain, residual[peak])), q: 1.4, type: "peak", enabled: true };
    band.q = Math.min(options.maxQ, Math.max(options.minQ, band.q));
    bands.push(band);
    const curve = bandCurve(band);
    curves.push(curve);
    total = total.map((v, i) => v + curve[i]);
  }
  let step = [Math.log(2) * 0.4, 2, Math.log(2) * 0.5];
  for (let iteration = 0; iteration < 90; iteration++) {
    let improved = false;
    for (let index = 0; index < bands.length; index++) {
      const current = bands[index];
      const base = total.map((v, i) => v - curves[index][i]);
      let bestCost = cost(total);
      let best = current, bestCurve = curves[index];
      for (let dimension = 0; dimension < 3; dimension++) for (const direction of [-1, 1]) {
        const trial = { ...current };
        if (dimension === 0) trial.frequency = Math.min(max, Math.max(min, current.frequency * Math.exp(step[0] * direction)));
        if (dimension === 1) trial.gain = Math.min(options.maxGain, Math.max(options.minGain, current.gain + step[1] * direction));
        if (dimension === 2) trial.q = Math.min(options.maxQ, Math.max(options.minQ, current.q * Math.exp(step[2] * direction)));
        const curve = bandCurve(trial);
        const value = cost(base.map((v, i) => v + curve[i]));
        if (value + 1e-8 < bestCost) {
          bestCost = value;
          best = trial;
          bestCurve = curve;
          improved = true;
        }
      }
      bands[index] = best;
      curves[index] = bestCurve;
      total = base.map((v, i) => v + bestCurve[i]);
    }
    if (!improved || iteration % 15 === 14) step = step.map((s) => s * 0.6);
    if (step[1] < 0.015) break;
  }
  const preset = newPreset();
  preset.bands = bands.map((b) => ({ ...b, frequency: Math.round(b.frequency), gain: Math.round(b.gain * 10) / 10, q: Math.round(b.q * 100) / 100 }));
  preset.source = `Auto-EQ / ${SOLVER_VERSION}`;
  const quantized = preset.bands.map(bandCurve);
  total = grid.map((_, i) => quantized.reduce((sum, c) => sum + c[i], 0));
  preset.preamp = safePreamp(preset, options.headroom, options.sampleRate);
  return { preset, rmsBefore: Math.sqrt(cost(grid.map(() => 0))), rmsAfter: Math.sqrt(cost(total)), maxError: Math.max(...target.map((v, i) => Math.abs(v - total[i]))), solver: SOLVER_VERSION, approximate: true, sampleRate: options.sampleRate };
}
function equalize(measurementInput, targetInput, options = defaultFit, tuning) {
  const measurement = validateCurve(measurementInput), target = validateCurve(targetInput);
  const min = Math.max(20, measurement[0][0], target[0][0]), max = Math.min(2e4, measurement.at(-1)[0], target.at(-1)[0]);
  const offset = interpolate(target, 1e3) - interpolate(measurement, 1e3);
  const desired = logGrid(512, min, max).map((f) => [f, Math.max(options.minGain, Math.min(options.maxGain, interpolate(target, f) - interpolate(measurement, f) - offset))]);
  const correction = tuning ? tuneCorrection(desired, tuning).map(([f, db]) => [f, Math.max(options.minGain, Math.min(options.maxGain, db))]) : desired;
  return fitCurve(correction, options);
}
function tuneCorrection(curve, t) {
  finite(t.smoothing, 0, 4);
  finite(t.trebleSmoothing, 0, 4);
  finite(t.trebleMultiplier, 0, 4);
  finite(t.maxSlope, 0.1, 100);
  finite(t.transitionStart, 20, 19999);
  finite(t.transitionEnd, t.transitionStart + 1, 2e4);
  const step = Math.log2(curve.at(-1)[0] / curve[0][0]) / (curve.length - 1);
  const prefix = [0];
  for (const [, db] of curve) prefix.push(prefix.at(-1) + db);
  const mean = (index, width) => {
    const radius = Math.round(width / (2 * step)), a = Math.max(0, index - radius), b = Math.min(curve.length, index + radius + 1);
    return (prefix[b] - prefix[a]) / (b - a);
  };
  const result = curve.map(([f], i) => {
    const w = Math.max(0, Math.min(1, Math.log2(f / t.transitionStart) / Math.log2(t.transitionEnd / t.transitionStart)));
    return [f, (1 - w) * mean(i, t.smoothing) + w * t.trebleMultiplier * mean(i, t.trebleSmoothing)];
  });
  const limit = step * t.maxSlope;
  for (let i = 1; i < result.length; i++) result[i][1] = Math.min(result[i][1], result[i - 1][1] + limit);
  for (let i = result.length - 2; i >= 0; i--) result[i][1] = Math.min(result[i][1], result[i + 1][1] + limit);
  return result;
}

// app/desktop/optimizer-worker.ts
try {
  const result = import_node_worker_threads.workerData.mode === "graphic" ? fitCurve(import_node_worker_threads.workerData.curve, import_node_worker_threads.workerData.options) : equalize(import_node_worker_threads.workerData.measurement, import_node_worker_threads.workerData.target, import_node_worker_threads.workerData.options, import_node_worker_threads.workerData.tuning);
  import_node_worker_threads.parentPort?.postMessage({ ok: true, result });
} catch (error) {
  import_node_worker_threads.parentPort?.postMessage({ ok: false, error: error instanceof Error ? error.message : "fit-failed" });
}
