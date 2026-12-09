import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron, expect } from '@playwright/test';

const executablePath = process.argv[2];
await mkdir('build/qa', {recursive:true});
const profile = await mkdtemp(resolve('build/qa/auto-sync-'));
async function launch(offline) {
  return electron.launch({
    executablePath, args:[...(executablePath ? [] : ['.']), '--test-mode', ...(offline ? ['--no-physical-dac'] : [])],
    env:{...process.env, FIIO_TEST_DATA:profile},
  });
}
async function windowFor(app, file) {
  const predicate = p => p.url().endsWith('/' + file);
  return app.windows().find(predicate) ?? app.waitForEvent('window', {predicate});
}
async function devices(page) {
  await page.locator('nav').getByRole('button', {name:'Devices',exact:true}).click();
}
let app = await launch(true);
try {
  const page = await windowFor(app,'index.html');
  for (let n = 1; n <= 5; n++) {
    await devices(page);
    const profiles = page.locator('.local-profiles');
    await profiles.getByRole('button',{name:'USER'+n,exact:true}).click();
    await profiles.getByRole('button',{name:'Edit in Studio'}).click();
    const gain = page.locator('.master-strip input[type=number]');
    await gain.fill(String(-n));
    await gain.press('Tab');
    await expect.poll(() => page.evaluate(async n => (await window.desktop.invoke({type:'state'})).state
      .presets.find(p => p.id === 'ja11-local-user-'+n)?.preamp, n)).toBe(-n);
  }
} finally { await app.close(); }
app = await launch(false);
try {
  const page = await windowFor(app,'index.html');
  const host = await windowFor(app,'hardware.html');
  const state = () => page.evaluate(async () => (await window.desktop.invoke({type:'state'})).state);
  const waitConnection = status => expect.poll(async () => (await state()).connection, {timeout:20000}).toBe(status);
  await waitConnection('ready');
  const initial = await state();
  assert.equal(initial.model,'JadeAudio JA11');
  for (let n = 1; n <= 5; n++) assert.equal(initial.presets.find(p=>p.id==='ja11-local-user-'+n)?.preamp,-n);
  // Hide then reveal the real HID interface without dispatching a connect event.
  await host.evaluate(() => {
    const getDevices = navigator.hid.getDevices.bind(navigator.hid);
    window.ja11Visible = false;
    navigator.hid.getDevices = () => window.ja11Visible ? getDevices() : Promise.resolve([]);
    const send = HIDDevice.prototype.sendReport;
    window.eqWrites = 0;
    HIDDevice.prototype.sendReport = function(id, data) {
      if (data[0] === 0xaa) window.eqWrites++;
      return send.call(this,id,data);
    };
  });
  await devices(page);
  await waitConnection('absent');
  assert.match((await state()).osd,/USB disconnected/);
  assert.equal((await state()).globalGain,undefined);
  await host.evaluate(() => {window.ja11Visible = true;});
  await waitConnection('ready');
  const attached = await state();
  assert.match(attached.osd,/USB connected/);
  assert.notEqual(attached.attachedPreset.id,initial.attachedPreset.id);
  assert.deepEqual(attached.attachedPreset.bands,initial.attachedPreset.bands);
  assert.equal(attached.globalGain,initial.globalGain);
  assert.equal(attached.slot,initial.slot);
  const selected = page.locator('.scene-panel:not(.local-profiles) [aria-pressed=true]');
  assert.equal(await selected.textContent(), ['Vocal','Classic','Bass','USER1','EQ Off'][attached.slot]);
  await page.locator('nav').getByRole('button',{name:'Studio',exact:true}).click();
  assert.equal(Number(await page.locator('.master-strip input[type=number]').inputValue()),attached.globalGain);
  assert.equal(await page.locator('.band-fields').count(),5);
  assert.equal(await host.evaluate(()=>window.eqWrites),0);
  assert.equal(await app.evaluate(()=>process.arch),'x64');
  console.log('PASS five autosaved profiles after restart, USB connection notifications, real USB automatic startup and rediscovery, active scene, Studio EQ, zero writes, x64 process');
} finally { await app.close(); }
