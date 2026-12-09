import { readFile, writeFile, mkdir, cp, rm, readdir } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { compactCurves } from './compact-curves.mjs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = process.cwd(); const pkg = JSON.parse(await readFile('package.json', 'utf8'));
process.env.ELECTRON_BUILDER_CACHE = resolve('build/builder-cache');
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
const { build, Platform, Arch } = await import('electron-builder');
const electronRequire = createRequire(resolve('node_modules/electron/package.json'));
const { downloadArtifact } = await import(pathToFileURL(electronRequire.resolve('@electron/get')).href);
const { extract } = electronRequire('@electron-internal/extract-zip');
const checksums = JSON.parse(await readFile('node_modules/electron/checksums.json', 'utf8'));
const sha = data => createHash('sha256').update(data).digest('hex');
async function clean(relative) { const path = resolve(relative); if (!path.startsWith(join(root, 'build') + sep) && !path.startsWith(join(root, 'dist') + sep)) throw new Error('Unsafe cleanup path'); await rm(path, { recursive: true, force: true }); await mkdir(path, { recursive: true }); }
function command(args) { const result = spawnSync(process.execPath, args, { stdio: 'inherit' }); if (result.status !== 0) throw new Error(`Command failed: ${args.join(' ')}`); }
const arch = 'x64';
const requestedArch = process.argv.find(arg => arg.startsWith('--arch='));
if (requestedArch && requestedArch !== '--arch=x64') throw new Error('This release targets Windows x64');
command(['scripts/build.mjs']);
await clean('build/package'); await mkdir('build/package/assets', { recursive: true });
await cp('build/app', 'build/package/app', { recursive: true }); await cp('assets/app_icon.ico', 'build/package/assets/app_icon.ico');
for (const file of ['LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.txt']) await cp(file, `build/package/${file}`);
await writeFile('build/package/package.json', JSON.stringify({ name: pkg.name, version: pkg.version, description: pkg.description, main: 'app/main.cjs', author: pkg.author, homepage: pkg.homepage, repository: pkg.repository, license: pkg.license, dependencies: {} }, null, 2));
const release = [];
await clean('build/release-curves');
await compactCurves('resources/curves','build/release-curves');
const filename = `electron-v${pkg.devDependencies.electron}-win32-${arch}.zip`; if (!checksums[filename]) throw new Error('Runtime architecture not published');
console.log(`Verifying runtime ${filename}`);
const zip = await downloadArtifact({ version: pkg.devDependencies.electron, artifactName: 'electron', platform: 'win32', arch, cacheRoot: resolve('build/electron-cache'), checksums });
if (sha(await readFile(zip)) !== checksums[filename]) throw new Error('Electron SHA-256 mismatch');
const runtime = resolve(`build/runtime/${arch}`); await clean(`build/runtime/${arch}`); await extract(zip, { dir: runtime });
const runtimeExe = await readFile(join(runtime, 'electron.exe')); const machine = runtimeExe.readUInt16LE(runtimeExe.readUInt32LE(0x3c) + 4); if (machine !== (0x8664)) throw new Error('Wrong runtime machine');
const output = `build/release-${arch}`; await clean(output);
await build({ targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64), publish: 'never', config: {
  appId: 'com.ramax2.fiiocontrol', productName: 'FiiO Control', electronVersion: pkg.devDependencies.electron, electronDist: runtime,
  electronLanguages: ['en-US', 'id'], compression: 'maximum',
  directories: { app: 'build/package', output, buildResources: 'assets' }, asar: true, asarUnpack: ['app/optimizer-worker.cjs'], npmRebuild: false,
  files: ['app/**', 'assets/app_icon.ico', 'package.json', 'LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.txt', '!node_modules/**'],
  extraResources: [{ from: 'build/release-curves', to: 'curves', filter: ['index.json.gz', 'snapshot-manifest.json', 'ATTRIBUTION.txt', 'pack/**'] }],
  win: { icon: 'assets/app_icon.ico', signAndEditExecutable: true, artifactName: `FiiO-Control-Setup-${pkg.version}-${arch}.exe` },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'FiiO Control', deleteAppDataOnUninstall: false, runAfterFinish: false, installerIcon: 'assets/app_icon.ico', uninstallerIcon: 'assets/app_icon.ico', differentialPackage: false, warningsAsErrors: true },
} });
const unpacked = join(output, 'win-unpacked');
const portableName = `FiiO-Control-Portable-${pkg.version}-win-${arch}`; const stage = join('build','portable-stage');
await clean(stage);
const portable = join(stage, portableName); await cp(unpacked, portable, { recursive: true });
await writeFile(join(portable, 'portable.json'), JSON.stringify({ version: 1, dataDirectory: 'data', architecture: arch, applicationVersion: pkg.version }));
const exe = await readFile(join(portable, 'FiiO Control.exe')); if (exe.readUInt16LE(exe.readUInt32LE(0x3c) + 4) !== machine) throw new Error('Packaged PE architecture mismatch');
const { getPath7za } = createRequire(import.meta.url)('app-builder-lib/out/toolsets/7zip');
const seven = await getPath7za();
await mkdir('dist', {recursive:true});
const zipFile = resolve(`dist/${portableName}.zip`); await rm(zipFile, { force: true });
const zipped = spawnSync(seven, ['a', '-tzip', '-mx=9', zipFile, portableName], { cwd: resolve(stage), stdio: 'inherit' }); if (zipped.status !== 0) throw new Error('ZIP failed');
// A previously launched portable copy can contain the user's profiles and session.
const existing = await readdir(join('dist', portableName)).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
if (!existing.some(name => name.toLowerCase() === 'data')) {
  const destination = join('dist', portableName);
  await clean(destination);
  await cp(portable, destination, {recursive:true});
} else console.log('Existing portable user data preserved. Extract the new ZIP to use this build.');
const installerName = `FiiO-Control-Setup-${pkg.version}-${arch}.exe`; await cp(join(output, installerName), join('dist', installerName));
for (const file of [`${portableName}.zip`, installerName]) { const bytes = await readFile(join('dist', file)); release.push({ file, arch, bytes: bytes.length, sha256: sha(bytes), electron: pkg.devDependencies.electron, runtimeSha256: checksums[filename] }); }
console.log(`Built and hashed ${arch}`);
await writeFile('dist/release-manifest.json', JSON.stringify({ version: pkg.version, builtAt: new Date().toISOString(), artifacts: release }, null, 2));
await writeFile('dist/SHA256SUMS.txt', release.map(r => `${r.sha256}  ${r.file}`).join('\n') + '\n');
console.log('All requested artifacts built. Run packaged smoke and installer acceptance before release.');
