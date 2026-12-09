import { readFile, readdir, stat, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
const require = createRequire(import.meta.url); const asar = require('@electron/asar');
const manifest = JSON.parse(await readFile('dist/release-manifest.json', 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
assert.equal(manifest.version, pkg.version);
const official = require('electron/checksums.json');
const expected = [
  `FiiO-Control-Portable-${pkg.version}-win-x64.zip`,
  `FiiO-Control-Setup-${pkg.version}-x64.exe`,
];
assert.deepEqual(manifest.artifacts.map(item => item.file).sort(), expected.sort());
const sums = [];
for (const artifact of manifest.artifacts) {
  const bytes = await readFile(join('dist', artifact.file));
  assert.equal(sha(bytes), artifact.sha256);
  assert.equal(bytes.length, artifact.bytes);
  assert.ok(artifact.file.endsWith(artifact.arch + (artifact.file.endsWith('.exe') ? '.exe' : '.zip')));
  assert.equal(artifact.electron, pkg.devDependencies.electron);
  assert.equal(artifact.runtimeSha256, official[`electron-v${artifact.electron}-win32-${artifact.arch}.zip`]);
  sums.push(`${artifact.sha256}  ${artifact.file}`);
}
assert.deepEqual((await readFile('dist/SHA256SUMS.txt', 'utf8')).trim().split(/\r?\n/), sums);
// Inspect the actual distribution archive before the portable app creates its data folder.
process.env.ELECTRON_BUILDER_CACHE = join(process.cwd(),'build/builder-cache');
const sevenZip = await require('app-builder-lib/out/toolsets/7zip').getPath7za();
const portableZip = manifest.artifacts.find(item=>item.file.endsWith('.zip')).file;
const listing = execFileSync(sevenZip,['l','-slt','-ba',join('dist',portableZip)],{encoding:'utf8'});
const paths = [...listing.matchAll(/^Path = (.+)$/gm)].map(match=>match[1].trim().replaceAll('\\','/'));
assert.ok(paths.some(path=>path.endsWith('/FiiO Control.exe')));
assert.ok(paths.every(path=>!/(?:^|\/)(?:data|session\.dpapi|Cookies|Local Storage|Network|settings\.json|presets\.json|wallpapers)(?:\/|$)/i.test(path)), 'Personal data in portable ZIP');
console.log('PASS original ZIP contains no portable user profile, session vault or personal settings');
async function verifyPortable(root) {
  assert.deepEqual((await readdir(join(root, 'locales'))).filter(f => f.endsWith('.pak')).sort(), ['en-US.pak','id.pak']);
  const exe = await readFile(join(root, 'FiiO Control.exe')); assert.equal(exe.readUInt16LE(exe.readUInt32LE(0x3c) + 4), 0x8664);
  const archive = join(root, 'resources/app.asar'); const files = asar.listPackage(archive);
  assert.ok(files.some(f => /[\\/]app[\\/]main.cjs$/.test(f)));
  assert.ok((await stat(join(root, 'resources/app.asar.unpacked/app/optimizer-worker.cjs'))).isFile());
  assert.ok(files.every(f => !/(web_offline|node_modules|session\.dpapi|\.apk$|audit|\.git|user_presets)/i.test(f)));
  const packageJson = JSON.parse(asar.extractFile(archive, 'package.json').toString()); assert.equal(packageJson.version, manifest.version); assert.equal(packageJson.license, 'GPL-3.0-or-later'); assert.match(packageJson.author, /Rama Armytha/);
  const snapshot = JSON.parse(await readFile(join(root, 'resources/curves/snapshot-manifest.json'), 'utf8'));
  assert.equal(snapshot.measurements, 4544); assert.equal(snapshot.targets, 4578); assert.equal(sha(await readFile(join(root, 'resources/curves/index.json.gz'))), snapshot.sha256);
  for (const [file, digest] of Object.entries(snapshot.files)) assert.equal(sha(await readFile(join(root, 'resources/curves/pack', file))), digest);
  const original = JSON.parse(gunzipSync(await readFile('resources/curves/index.json.gz')));
  const index = JSON.parse(gunzipSync(await readFile(join(root,'resources/curves/index.json.gz'))));
  const measurements = new Map();
  for (const kind of ['measurement','target']) {
    assert.deepEqual(index[kind+'List'],original[kind+'List']);
    const checked = new Set();
    for (const file of Object.keys(snapshot.files).filter(name=>name.startsWith(kind+'-'))) {
      const rows = JSON.parse(gunzipSync(await readFile(join(root,'resources/curves/pack',file))));
      for (const [id,row] of Object.entries(rows)) {
        assert.equal(index[kind][id].file,file);
        if (kind === 'measurement') measurements.set(Number(id),row.frData);
        else if (typeof row.fr === 'number') {
          assert.ok(measurements.has(row.fr));
          row.fr = measurements.get(row.fr);
        }
        const digest = sha(JSON.stringify(row));
        assert.equal(digest,original[kind][id].sha256);
        assert.equal(digest,index[kind][id].sha256);
        checked.add(id);
      }
    }
    assert.equal(checked.size,Object.keys(original[kind]).length);
  }
  const marker = JSON.parse(await readFile(join(root, 'portable.json'), 'utf8')); assert.equal(marker.architecture, 'x64');
  console.log('PASS x64: PE architecture, ASAR allowlist, attribution, marker and all 9,122 original curve record checksums');
}
const scratch = await mkdtemp(join('build','verify-portable-'));
try {
  execFileSync(sevenZip,['x','-y','-o'+scratch,join('dist',portableZip)],{stdio:'pipe'});
  await verifyPortable(join(scratch,portableZip.slice(0,-4)));
} finally {
  await rm(scratch,{recursive:true,force:true});
}
console.log('PASS both x64 artifact SHA-256 checksums');
