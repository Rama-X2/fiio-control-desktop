import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => gzipSync(JSON.stringify(value), {level:9});

// The official target and measurement lists often contain identical point arrays.
// Keep each target's metadata and original record checksum for readback verification.
export async function compactCurves(source, destination) {
  await mkdir(join(destination,'pack'), {recursive:true});
  const manifest = JSON.parse(await readFile(join(source,'snapshot-manifest.json')));
  const original = await readFile(join(source,'index.json.gz'));
  assert.equal(hash(original),manifest.sha256);
  const index = JSON.parse(gunzipSync(original));
  const measurements = new Map();
  let references = 0;
  for (const kind of ['measurement','target']) {
    for (const file of Object.keys(index.files).filter(name => name.startsWith(kind+'-'))) {
      assert.match(file,/^(measurement|target)-\d+\.json\.gz$/);
      const bytes = await readFile(join(source,'pack',file));
      assert.equal(hash(bytes),index.files[file]);
      const rows = JSON.parse(gunzipSync(bytes));
      for (const [id, row] of Object.entries(rows)) {
        assert.equal(hash(JSON.stringify(row)),index[kind][id].sha256);
        if (kind === 'measurement') {
          if (Array.isArray(row.frData)) measurements.set(hash(JSON.stringify(row.frData)),Number(id));
        } else if (Array.isArray(row.fr)) {
          const reference = measurements.get(hash(JSON.stringify(row.fr)));
          if (reference !== undefined) { row.fr = reference; references++; }
        }
      }
      const packed = kind === 'measurement' ? bytes : encode(rows);
      await writeFile(join(destination,'pack',file),packed);
      index.files[file] = hash(packed);
    }
  }
  index.version = 2;
  const packedIndex = encode(index);
  await writeFile(join(destination,'index.json.gz'),packedIndex);
  await writeFile(join(destination,'snapshot-manifest.json'),JSON.stringify({
    ...manifest, version:2, files:index.files, sha256:hash(packedIndex), indexBytes:packedIndex.length,
  },null,2));
  await copyFile(join(source,'ATTRIBUTION.txt'),join(destination,'ATTRIBUTION.txt'));
  console.log('Offline targets sharing identical measurement points:',references);
}
