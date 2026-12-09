import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { _electron as electron } from '@playwright/test';

const [executablePath, profile, version, phase, architecture] = process.argv.slice(2);
assert.ok(phase === 'seed' || phase === 'verify');
const expectedFile = profile + '.expected.json';
const app = await electron.launch({
  executablePath, args: ['--test-mode', '--no-physical-dac', '--proxy-server=http://127.0.0.1:1'],
  env: { ...process.env, FIIO_TEST_DATA: profile },
});
try {
  const runtime = await app.evaluate(({app}) => [app.getVersion(), app.getPath('userData')]);
  assert.deepEqual(runtime, [version, profile]);
  if (architecture) assert.equal(await app.evaluate(() => process.arch), architecture);
  const matches = page => page.url().endsWith('/index.html');
  const page = app.windows().find(matches) ?? await app.waitForEvent('window', {predicate:matches});
  await page.locator('.shell').waitFor();
  const stored = await page.evaluate(async phase => {
    const {state} = await window.desktop.invoke({type:'state'});
    const id = 'qa-cross-version-preset';
    if (phase === 'verify') return state.presets.find(p => p.id === id);
    const preset = structuredClone(state.presets[0]);
    Object.assign(preset, {id, name:'Upgrade test', source:'local', preamp:-3.7});
    Object.assign(preset.bands[0], {frequency:67, gain:2.6, q:0.83});
    const saved = await window.desktop.invoke({type:'preset.save', value:preset});
    if (!saved.ok) throw new Error(saved.error);
    return saved.value;
  }, phase);
  assert.equal(stored?.preamp, -3.7);
  if (phase === 'seed') await writeFile(expectedFile, JSON.stringify(stored), {flag:'wx'});
  else assert.deepEqual(stored, JSON.parse(await readFile(expectedFile, 'utf8')));
  assert.ok(JSON.parse(await readFile(join(profile, 'presets.json'), 'utf8')).some(p => p.id === stored.id));
  console.log('PASS', phase, version, 'in isolated profile');
} finally { await app.close(); }
