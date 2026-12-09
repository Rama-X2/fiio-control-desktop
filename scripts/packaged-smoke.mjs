import { verifyQuickDismiss } from './quick-dismiss-qa.mjs';
import { _electron as electron } from '@playwright/test';
import { resolve, join } from 'node:path';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const pkg = JSON.parse(await readFile('package.json', 'utf8')); const results = [];
const installed = process.argv[2] === '--portable' ? undefined : process.argv[2];
const onlyArch = process.argv[3];
if ((installed || onlyArch) && !['x64', 'ia32'].includes(onlyArch)) throw new Error('Supply x64 or ia32');
await mkdir('build/qa', { recursive: true });
process.env.ELECTRON_BUILDER_CACHE = resolve('build/builder-cache');
const { getPath7za } = createRequire(import.meta.url)('app-builder-lib/out/toolsets/7zip');
async function studio(instance) {
  const current = instance.windows().find(page => page.url().endsWith('/index.html'));
  return current ?? instance.waitForEvent('window', { predicate: page => page.url().endsWith('/index.html'), timeout: 20000 });
}
for (const arch of onlyArch ? [onlyArch] : ['x64']) {
  const run = await mkdtemp(resolve('build/qa', `${installed ? 'installed' : 'portable'}-${arch}-`));
  const name = `FiiO-Control-Portable-${pkg.version}-win-${arch}`;
  const root = installed ? resolve(installed) : join(run, name);
  if (!installed) {
    const extracted = spawnSync(await getPath7za(), ['x', resolve('dist', name + '.zip'), '-o' + run], { encoding: 'utf8' });
    if (extracted.status !== 0) throw new Error(extracted.stdout + extracted.stderr);
  }
  if (process.platform === 'win32') { const acl = spawnSync('icacls', [root, '/grant', '*S-1-15-2-1:(OI)(CI)(RX)', '/T', '/Q'], { encoding: 'utf8' }); if (acl.status !== 0) throw new Error(acl.stderr); }
  const packagedPaths = await readdir(root,{recursive:true});
  const privateEntry = /(?:^|[\\/])(?:data|session\.dpapi|Cookies|Local Storage|Network|settings\.json|presets\.json|wallpapers)(?:[\\/]|$)/i;
  assert.ok(packagedPaths.every(file=>!privateEntry.test(file)), 'Distributed files contain a user profile');
  const profile = installed ? join(run, 'profile') : join(root, 'data');
  const env = { ...process.env, FIIO_TEST_DATA: installed ? profile : '', NODE_USE_ENV_PROXY: '1', HTTPS_PROXY: 'http://127.0.0.1:1', HTTP_PROXY: 'http://127.0.0.1:1', NO_PROXY: '' };
  const executablePath = join(root, 'FiiO Control.exe'); let instance;
  const args = ['--test-mode', '--no-physical-dac', '--proxy-server=http://127.0.0.1:1'];
  try {
    instance = await electron.launch({ executablePath, args, env });
    const page = await studio(instance); await page.locator('.shell').waitFor();
    const fresh = await page.evaluate(async () => (await window.desktop.invoke({type:'state'})).state);
    assert.equal(fresh.account.status,'signed-out');
    assert.ok(fresh.presets.every(p=>p.id.startsWith('builtin-')));
    await verifyQuickDismiss(instance,page);
    const result = await page.evaluate(async () => {
      const initial = await window.desktop.invoke({ type: 'state' });
      const preset = structuredClone(initial.state.presets[0]); preset.id = 'qa-persisted'; preset.name = 'Packaged persistence check'; preset.source = 'local';
      const saved = await window.desktop.invoke({ type: 'preset.save', value: preset });
      const connection = await window.desktop.invoke({ type: 'device.simulator' }); const applied = await window.desktop.invoke({ type: 'preset.apply', value: preset.id });
      const gain = await window.desktop.invoke({ type: 'dac.gain-up' });
      const fitted = await window.desktop.invoke({ type: 'curves.fit', value: { measurementId: 4, targetId: 2, bands: 9 } });
      const library = await window.desktop.invoke({ type: 'curves.list', value: 'target' });
      await window.desktop.invoke({ type: 'device.disconnect' });
      return { mode: initial.state.dataMode, saved: saved.ok, connection: connection.ok, applied: applied.ok, gain: gain.ok, fit: fitted.ok, fitError: fitted.error, bands: fitted.value?.preset.bands.length, targets: library.value?.length };
    });
    assert.equal(result.mode, installed ? 'test' : 'portable'); for (const field of ['saved', 'connection', 'applied', 'gain', 'fit']) assert.equal(result[field], true, `${arch} ${field}: ${result.fitError}`); assert.equal(result.bands, 9); assert.equal(result.targets, 4578);
    const runtime = await instance.evaluate(({ app }) => ({ arch: process.arch, electron: process.versions.electron, userData: app.getPath('userData') })); assert.equal(runtime.arch, arch); assert.equal(runtime.electron, pkg.devDependencies.electron); assert.equal(runtime.userData, profile);
    const dpapi = await instance.evaluate(async ({ safeStorage }) => { const value = await safeStorage.encryptStringAsync('packaged-dpapi-check'); return (await safeStorage.decryptStringAsync(value)).result === 'packaged-dpapi-check'; }); assert.equal(dpapi, true);
    await page.screenshot({ path: `build/qa/packaged-${arch}.png` }); await instance.close(); instance = undefined;
    const local = JSON.parse(await readFile(join(profile, 'presets.json'), 'utf8')); assert.ok(local.some(p => p.id === 'qa-persisted'));
    instance = await electron.launch({ executablePath, args, env }); const restartedPage = await studio(instance); await restartedPage.locator('.shell').waitFor();
    const restarted = await restartedPage.evaluate(async () => (await window.desktop.invoke({ type: 'state' })).state); assert.equal(restarted.connection, 'absent'); assert.ok(restarted.presets.some(p => p.id === 'qa-persisted'));
    assert.equal(restarted.settings.studio.wallpaper,null);
    assert.equal(restarted.settings.quick.wallpaper,null);
    assert.ok(restarted.settings.hiddenQuickPresets.includes('builtin-neutral'));
    assert.ok(!restarted.presets.some(p=>p.id==='builtin-gentle-bass'));
    assert.deepEqual(restarted.settings.removedFactoryPresets,['builtin-gentle-bass']);
    assert.ok(restarted.presets.some(p=>p.name==='Quick QA copy'));
    assert.ok(!restarted.presets.some(p=>p.name==='Quick QA flat'));
    await restartedPage.locator('nav').getByRole('button',{name:'Preset library',exact:true}).click();
    await restartedPage.getByRole('button',{name:'Remove all factory presets',exact:true}).click();
    await restartedPage.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();
    const restore = restartedPage.getByRole('button',{name:/^Restore factory presets/});
    await restore.waitFor();
    await restartedPage.getByRole('heading',{name:'Neutral',exact:true}).waitFor({state:'detached'});
    await restartedPage.getByRole('heading',{name:'Quick QA copy',exact:true}).waitFor();
    await restore.click();
    await restartedPage.getByRole('heading',{name:'Gentle bass',exact:true}).waitFor();
    const profileCheck = installed ? 'isolated-installed-profile' : 'portable-data';
    results.push({ arch, passed: true, runtime, checks: [profileCheck, 'quick-dismiss-and-resize', 'factory-preset-removal-and-restore', 'offline-shell', 'persistence-restart', 'simulator-readback', 'gain', 'optimizer-worker', 'catalogue', 'dpapi'] }); console.log(`PASS ${arch}: ${profileCheck}, restart, simulator, worker, DPAPI`);
  } finally { await instance?.close(); }
}
const report = installed ? 'installed-results' : 'packaged-results';
await writeFile(`build/qa/${report}${onlyArch ? '-' + onlyArch : ''}.json`, JSON.stringify(results, null, 2));
