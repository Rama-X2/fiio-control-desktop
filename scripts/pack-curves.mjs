import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
const root = 'resources/curves'; const manifest = JSON.parse(await readFile(`${root}/manifest.json`, 'utf8'));
if (manifest.records.some(r => r.status === 'download-failed')) throw new Error('Incomplete download; resume snapshot first');
const snapshot = { version: 1, retrievedAt: manifest.retrievedAt, origin: manifest.origin };
await mkdir(`${root}/pack`, { recursive: true });
const files = {};
for (const kind of ['measurement', 'target']) {
  snapshot[`${kind}List`] = JSON.parse(await readFile(`${root}/${kind}-list.json`, 'utf8')); snapshot[kind] = {};
  let chunk = {}; let count = 0; let chunkIndex = 0;
  for (const item of snapshot[`${kind}List`]) {
    const raw = await readFile(`${root}/${kind}/${item.id}.json`); const record = manifest.records.find(r => r.kind === kind && r.id === item.id);
    if (!record || createHash('sha256').update(raw).digest('hex') !== record.sha256) throw new Error(`Snapshot checksum mismatch ${kind}/${item.id}`);
    const data = JSON.parse(raw); const points = data[kind === 'measurement' ? 'frData' : 'fr'];
    let last = 0; if (points) for (const [frequency, gain] of points) { if (!Number.isFinite(frequency) || !Number.isFinite(gain) || frequency <= last) throw new Error(`Curve order ${kind}/${item.id}`); last = frequency; }
    const file = `${kind}-${chunkIndex}.json.gz`;
    snapshot[kind][item.id] = { file, sha256: createHash('sha256').update(JSON.stringify(data)).digest('hex') }; chunk[item.id] = data; count++;
    if (count === 100 || item === snapshot[`${kind}List`].at(-1)) { const bytes = gzipSync(JSON.stringify(chunk), { level: 9 }); await writeFile(`${root}/pack/${file}`, bytes); files[file] = createHash('sha256').update(bytes).digest('hex'); chunk = {}; count = 0; chunkIndex++; }
  }
}
snapshot.files = files;
const compressed = gzipSync(JSON.stringify(snapshot), { level: 9 }); await writeFile(`${root}/index.json.gz`, compressed);
const summary = { version: 1, origin: manifest.origin, retrievedAt: manifest.retrievedAt, measurements: snapshot.measurementList.length, targets: snapshot.targetList.length, sourceUnavailable: manifest.records.filter(r => r.status !== 'available').map(({kind,id,status}) => ({kind,id,status})), sha256: createHash('sha256').update(compressed).digest('hex'), indexBytes: compressed.length, files };
await writeFile(`${root}/snapshot-manifest.json`, JSON.stringify(summary, null, 2)); console.log({ measurements: summary.measurements, targets: summary.targets, shards: Object.keys(files).length, indexBytes: compressed.length });
