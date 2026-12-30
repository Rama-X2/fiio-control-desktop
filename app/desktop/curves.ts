import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { standardTuning } from '../domain/optimizer';
import { Worker } from 'node:worker_threads';
import { validateCurve } from '../domain/curves';
import { record } from '../domain/preset';
import { defaultFit, neutralShape, shapedTarget, SOLVER_VERSION, type FitResult } from '../domain/optimizer';
import { AtomicJson } from './repository';
export class CurveRepository {
  private snapshot?: Record<string, unknown>;
  constructor(private root: string, private cacheDirectory: string) {}
  private async load(): Promise<Record<string, unknown>> { if (!this.snapshot) { const bytes = await readFile(join(this.root, 'index.json.gz')); const manifest = JSON.parse(await readFile(join(this.root, 'snapshot-manifest.json'), 'utf8')); if (createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) throw new Error('curve-checksum'); this.snapshot = JSON.parse(gunzipSync(bytes).toString()); } return this.snapshot!; }
  async list(kind: 'measurement' | 'target'): Promise<unknown> { const snapshot = await this.load(); return snapshot[`${kind}List`]; }
  async detail(kind: 'measurement' | 'target', id: number): Promise<Record<string, unknown>> {
    const snapshot = await this.load();
    const entry = record(record(snapshot[kind])[String(id)]);
    if (typeof entry.file !== 'string' || !/^(measurement|target)-\d+\.json\.gz$/.test(entry.file)) throw new Error('invalid-curve');
    const bytes = await readFile(join(this.root, 'pack', entry.file));
    if (createHash('sha256').update(bytes).digest('hex') !== record(snapshot.files)[entry.file]) throw new Error('curve-checksum');
    const data = record(record(JSON.parse(gunzipSync(bytes).toString()))[String(id)]);
    if (kind === 'target' && snapshot.version === 2 && typeof data.fr === 'number') {
      data.fr = (await this.detail('measurement', data.fr)).frData;
    }
    if (entry.sha256 !== createHash('sha256').update(JSON.stringify(data)).digest('hex')) throw new Error('curve-checksum');
    return data;
  }
  async fit(measurementId: number, targetId: number, bands: number, maxGain = 12, headroom = 1, shape = neutralShape, tuning = standardTuning, custom?: {measurement?: unknown; target?: unknown}): Promise<FitResult> {
    const measurement = custom?.measurement ? {frData:custom.measurement,productName:'Imported measurement'} : await this.detail('measurement', measurementId);
    const target = custom?.target ? {fr:custom.target,label:'Imported target'} : await this.detail('target', targetId);
    const m = validateCurve(measurement.frData), t = shapedTarget(validateCurve(target.fr),shape); const options = { ...defaultFit, bands, maxGain, headroom };
    const key = createHash('sha256').update(JSON.stringify({ m, t, options, tuning, version: SOLVER_VERSION })).digest('hex');
    const cache = new AtomicJson<FitResult | null>(join(this.cacheDirectory, `fit-${key}.json`), v => v as FitResult | null, () => null); const saved = await cache.read(); if (saved) return saved;
    const result = await runOptimizer({ measurement: m, target: t, options,tuning }); result.preset.name = `${measurement.productName} / ${target.label}`.slice(0, 120); await cache.write(result); return result;
  }
}
export function runOptimizer(input: unknown): Promise<FitResult> {
  return new Promise((resolve, reject) => { const worker = new Worker(join(__dirname.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked'), 'optimizer-worker.cjs'), { workerData: input }); const timer = setTimeout(() => { void worker.terminate(); reject(new Error('optimizer-timeout')); }, 60000); worker.once('message', message => { clearTimeout(timer); void worker.terminate(); if (message.ok) resolve(message.result); else reject(new Error(message.error)); }); worker.once('error', error => { clearTimeout(timer); reject(error); }); worker.once('exit', code => { clearTimeout(timer); if (code !== 0) reject(new Error('optimizer-stopped')); }); });
}
