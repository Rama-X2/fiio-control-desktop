import { finite } from './preset';
export type Curve = [number, number][];
export function validateCurve(value: unknown): Curve {
  if (!Array.isArray(value) || value.length < 2 || value.length > 50000) throw new Error('curve-unavailable');
  let previous = 0;
  return value.map(point => { if (!Array.isArray(point) || point.length !== 2) throw new Error('invalid-curve'); const f = finite(point[0], 1, 200000), db = finite(point[1], -200, 200); if (f <= previous) throw new Error('invalid-curve-order'); previous = f; return [f, db]; });
}
export function interpolate(curve: Curve, frequency: number): number {
  if (frequency < curve[0]![0] || frequency > curve[curve.length - 1]![0]) throw new Error('curve-coverage');
  let low = 0, high = curve.length - 1;
  while (high - low > 1) { const mid = (low + high) >> 1; if (curve[mid]![0] <= frequency) low = mid; else high = mid; }
  const a = curve[low]!, b = curve[high]!; return a[1] + (b[1] - a[1]) * Math.log(frequency / a[0]) / Math.log(b[0] / a[0]);
}
