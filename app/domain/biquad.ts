import { finite, type Band, type Preset } from './preset';
// RBJ Audio EQ Cookbook coefficients; Q convention matches audited FiiO aBe call site.
export function coefficients(band: Band, sampleRate = 48000): number[] {
  finite(sampleRate, 40000, 384000); finite(band.frequency, 1, sampleRate / 2 - 1); finite(band.q, .01, 128); finite(band.gain, -120, 120);
  const w = 2 * Math.PI * band.frequency / sampleRate, c = Math.cos(w), a = Math.sin(w) / (2 * band.q), A = 10 ** (band.gain / 40), s = 2 * Math.sqrt(A) * a;
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  a0 = 1 + a; a1 = -2 * c; a2 = 1 - a;
  switch (band.type) {
    case 'peak': b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a2 = 1 - a / A; break;
    case 'lowShelf': b0 = A * (A + 1 - (A - 1) * c + s); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - s); a0 = A + 1 + (A - 1) * c + s; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - s; break;
    case 'highShelf': b0 = A * (A + 1 + (A - 1) * c + s); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - s); a0 = A + 1 - (A - 1) * c + s; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - s; break;
    case 'lowPass': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; break;
    case 'highPass': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; break;
    case 'bandPass': b0 = a; b1 = 0; b2 = -a; break;
    case 'allPass': b0 = 1 - a; b1 = -2 * c; b2 = 1 + a; break;
    default: throw new Error('unsupported-filter');
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function responseAt(coef: number[], frequency: number, sampleRate = 48000): number {
  const w = 2 * Math.PI * frequency / sampleRate, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = coef[0]! + coef[1]! * c + coef[2]! * c2, ni = -coef[1]! * s - coef[2]! * s2;
  const dr = 1 + coef[3]! * c + coef[4]! * c2, di = -coef[3]! * s - coef[4]! * s2;
  return 10 * Math.log10(Math.max(1e-24, (nr * nr + ni * ni) / Math.max(1e-24, dr * dr + di * di)));
}
export function response(bands: Band[], frequency: number, sampleRate = 48000): number { return bands.filter(b => b.enabled).reduce((sum, b) => sum + responseAt(coefficients(b, sampleRate), frequency, sampleRate), 0); }
export function logGrid(count = 256, min = 20, max = 20000): number[] {
  return Array.from({ length: count }, (_, i) => i === count - 1 ? max : min * (max / min) ** (i / (count - 1)));
}
export function safePreamp(preset: Preset, headroom = 1, sampleRate = 48000): number {
  finite(headroom, 0, 12);
  const filters = preset.bands.filter(b => b.enabled).map(b => coefficients(b, sampleRate));
  const points = [...logGrid(8192), ...preset.bands.map(b => b.frequency)];
  const peak = Math.max(0, ...points.map(f => filters.reduce((sum, c) => sum + responseAt(c, f, sampleRate), 0)));
  const required = Math.min(preset.preamp, -Math.ceil((peak + headroom) * 10) / 10);
  if (required < -24) throw new Error('headroom-out-of-range'); return required;
}
