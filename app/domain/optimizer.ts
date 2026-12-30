import { coefficients, logGrid, response, responseAt, safePreamp } from './biquad';
import { interpolate, validateCurve, type Curve } from './curves';
import { finite, newPreset, type Band, type Preset } from './preset';
export const SOLVER_VERSION = 'coordinate-rbj-2';
export interface FitOptions { bands: number; sampleRate: number; minGain: number; maxGain: number; minQ: number; maxQ: number; minFrequency: number; maxFrequency: number; headroom: number }
export const defaultFit: FitOptions = { bands: 10, sampleRate: 48000, minGain: -12, maxGain: 12, minQ: .25, maxQ: 8, minFrequency: 20, maxFrequency: 20000, headroom: 1 };
export interface FitResult { preset: Preset; rmsBefore: number; rmsAfter: number; maxError: number; solver: string; approximate: true; sampleRate: number }
export function fitCurve(desiredInput: unknown, options: FitOptions = defaultFit): FitResult {
  const desired = validateCurve(desiredInput); finite(options.bands, 1, 31); if (!Number.isInteger(options.bands)) throw new Error('invalid-band-count'); finite(options.sampleRate, 44100, 192000);
  finite(options.minGain, -24, 0); finite(options.maxGain, 0, 12); finite(options.minQ, .1, 128); finite(options.maxQ, options.minQ, 128);
  const min = Math.max(options.minFrequency, desired[0]![0]), max = Math.min(options.maxFrequency, desired.at(-1)![0], options.sampleRate / 2 - 1);
  finite(min, 20, 19999); finite(max, min + 1, 20000);
  const grid = logGrid(256, min, max); const target = grid.map(f => interpolate(desired, f)); let total = grid.map(() => 0);
  const bands: Band[] = []; const curves: number[][] = [];
  const cost = (curve: number[]) => curve.reduce((sum, value, i) => sum + (value - target[i]!) ** 2, 0) / curve.length;
  const bandCurve = (band: Band) => { const coef = coefficients(band, options.sampleRate); return grid.map(f => responseAt(coef, f, options.sampleRate)); };
  for (let index = 0; index < options.bands; index++) {
    const residual = target.map((v, i) => v - total[i]!); let peak = 0;
    residual.forEach((v, i) => { if (Math.abs(v) > Math.abs(residual[peak]!)) peak = i; });
    const band: Band = { frequency: grid[peak]!, gain: Math.max(options.minGain, Math.min(options.maxGain, residual[peak]!)), q: 1.4, type: 'peak', enabled: true };
    band.q = Math.min(options.maxQ, Math.max(options.minQ, band.q)); bands.push(band); const curve = bandCurve(band); curves.push(curve); total = total.map((v, i) => v + curve[i]!);
  }
  let step = [Math.log(2) * .4, 2, Math.log(2) * .5];
  for (let iteration = 0; iteration < 90; iteration++) {
    let improved = false;
    for (let index = 0; index < bands.length; index++) {
      const current = bands[index]!; const base = total.map((v, i) => v - curves[index]![i]!); let bestCost = cost(total); let best = current, bestCurve = curves[index]!;
      for (let dimension = 0; dimension < 3; dimension++) for (const direction of [-1, 1]) {
        const trial = { ...current };
        if (dimension === 0) trial.frequency = Math.min(max, Math.max(min, current.frequency * Math.exp(step[0]! * direction)));
        if (dimension === 1) trial.gain = Math.min(options.maxGain, Math.max(options.minGain, current.gain + step[1]! * direction));
        if (dimension === 2) trial.q = Math.min(options.maxQ, Math.max(options.minQ, current.q * Math.exp(step[2]! * direction)));
        const curve = bandCurve(trial); const value = cost(base.map((v, i) => v + curve[i]!));
        if (value + 1e-8 < bestCost) { bestCost = value; best = trial; bestCurve = curve; improved = true; }
      }
      bands[index] = best; curves[index] = bestCurve; total = base.map((v, i) => v + bestCurve[i]!);
    }
    if (!improved || iteration % 15 === 14) step = step.map(s => s * .6);
    if (step[1]! < .015) break;
  }
  const preset = newPreset(); preset.bands = bands.map(b => ({ ...b, frequency: Math.round(b.frequency), gain: Math.round(b.gain * 10) / 10, q: Math.round(b.q * 100) / 100 })); preset.source = `Auto-EQ / ${SOLVER_VERSION}`;
  const quantized = preset.bands.map(bandCurve); total = grid.map((_, i) => quantized.reduce((sum, c) => sum + c[i]!, 0));
  preset.preamp = safePreamp(preset, options.headroom, options.sampleRate);
  return { preset, rmsBefore: Math.sqrt(cost(grid.map(() => 0))), rmsAfter: Math.sqrt(cost(total)), maxError: Math.max(...target.map((v, i) => Math.abs(v - total[i]!))), solver: SOLVER_VERSION, approximate: true, sampleRate: options.sampleRate };
}
export function equalize(measurementInput: unknown, targetInput: unknown, options = defaultFit, tuning?: CorrectionTuning): FitResult {
  const measurement = validateCurve(measurementInput), target = validateCurve(targetInput);
  const min = Math.max(20, measurement[0]![0], target[0]![0]), max = Math.min(20000, measurement.at(-1)![0], target.at(-1)![0]);
  const offset = interpolate(target, 1000) - interpolate(measurement, 1000);
  // Bound the requested correction as well as each individual filter. Deep measurement
  // nulls must not produce an unbounded boost by stacking individually legal filters.
  const desired: Curve = logGrid(512, min, max).map(f => [f, Math.max(options.minGain, Math.min(options.maxGain, interpolate(target, f) - interpolate(measurement, f) - offset))]);
  const correction:Curve=tuning ? tuneCorrection(desired,tuning).map(([f,db])=>[f,Math.max(options.minGain,Math.min(options.maxGain,db))]) : desired;
  return fitCurve(correction, options);
}

export interface TargetShape { bassGain:number; bassHz:number; trebleGain:number; trebleHz:number; bassQ?:number; trebleQ?:number; tilt:number }
export const neutralShape:TargetShape = { bassGain:0, bassHz:105, trebleGain:0, trebleHz:10000, bassQ:.7,trebleQ:.7, tilt:0 };
export function shapedTarget(curve:Curve, shape:TargetShape):Curve {
  const shelf = (type:'lowShelf'|'highShelf', frequency:number, gain:number): Band => ({type, frequency, gain, q:finite((type==='lowShelf'?shape.bassQ:shape.trebleQ) ?? .7,.1,10), enabled:true});
  const filters = [shelf('lowShelf',finite(shape.bassHz,20,1000),finite(shape.bassGain,-12,12)),
    shelf('highShelf',finite(shape.trebleHz,1000,20000),finite(shape.trebleGain,-12,12))];
  const tilt = finite(shape.tilt,-6,6);
  if (!tilt && filters.every(b=>b.gain===0)) return curve;
  return curve.map(([f,db]) => [f, db + response(filters,Math.min(20000,f)) + tilt*Math.log2(f/1000)]);
}

export interface CorrectionTuning { smoothing:number; trebleSmoothing:number; trebleMultiplier:number; maxSlope:number; transitionStart:number; transitionEnd:number }
export const standardTuning:CorrectionTuning = {smoothing:.08,trebleSmoothing:2,trebleMultiplier:1,maxSlope:18,transitionStart:6000,transitionEnd:8000};
// The optimizer samples a uniform log-frequency grid. Window widths and slew limits are expressed in octaves.
export function tuneCorrection(curve:Curve,t:CorrectionTuning):Curve {
  finite(t.smoothing,0,4); finite(t.trebleSmoothing,0,4); finite(t.trebleMultiplier,0,4);
  finite(t.maxSlope,.1,100); finite(t.transitionStart,20,19999); finite(t.transitionEnd,t.transitionStart+1,20000);
  const step=Math.log2(curve.at(-1)![0]/curve[0]![0])/(curve.length-1);
  const prefix=[0];
  for(const [,db] of curve) prefix.push(prefix.at(-1)!+db);
  const mean=(index:number,width:number)=>{
    const radius=Math.round(width/(2*step)), a=Math.max(0,index-radius), b=Math.min(curve.length,index+radius+1);
    return (prefix[b]!-prefix[a]!)/(b-a);
  };
  const result:Curve=curve.map(([f],i)=>{
    const w=Math.max(0,Math.min(1,Math.log2(f/t.transitionStart)/Math.log2(t.transitionEnd/t.transitionStart)));
    return [f,(1-w)*mean(i,t.smoothing)+w*t.trebleMultiplier*mean(i,t.trebleSmoothing)];
  });
  const limit=step*t.maxSlope;
  for(let i=1;i<result.length;i++) result[i]![1]=Math.min(result[i]![1],result[i-1]![1]+limit);
  for(let i=result.length-2;i>=0;i--) result[i]![1]=Math.min(result[i]![1],result[i+1]![1]+limit);
  return result;
}
