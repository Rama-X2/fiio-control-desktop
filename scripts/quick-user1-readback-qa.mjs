import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron, expect } from '@playwright/test';

const profile = await mkdtemp(resolve('build/qa/user1-readback-'));
const app = await electron.launch({
  executablePath: resolve(process.argv[2]),
  args: ['--test-mode'],
  env: { ...process.env, FIIO_TEST_DATA: profile },
});
async function windowFor(file) {
  const predicate = page => page.url().endsWith('/' + file);
  return app.windows().find(predicate) ?? app.waitForEvent('window', {predicate});
}
let restoreOnFailure;
try {
  const studio = await windowFor('index.html');
  const host = await windowFor('hardware.html');
  const state = () => studio.evaluate(async () => (await window.desktop.invoke({type:'state'})).state);
  await expect.poll(async () => (await state()).connection, {timeout:20000}).toBe('ready');
  const initial = await state();
  assert.equal(initial.model, 'JadeAudio JA11');
  assert.equal(initial.slot, 3, 'This switch-and-restore test requires the DAC to already be using USER1');
  const original = initial.attachedPreset;
  await host.evaluate(() => {
    window.eqWrites = 0;
    const send = HIDDevice.prototype.sendReport;
    HIDDevice.prototype.sendReport = function(id, data) {
      if (data[0] === 0xaa) window.eqWrites++;
      return send.call(this,id,data);
    };
  });
  const opened = app.waitForEvent('window');
  await studio.evaluate(() => window.desktop.invoke({type:'window.quick'}));
  const quick = await opened;
  const bank = quick.locator('.profile-grid');
  restoreOnFailure = async () => {
    const reply = await studio.evaluate(p => window.desktop.invoke({type:'preset.apply',value:p}),original);
    assert.ok(reply.ok,'Could not restore the original USER1: '+reply.error);
  };
  const readDevice = () => studio.evaluate(async () => (await window.desktop.invoke({type:'device.read-preset'})).value);
  for (const number of [2, 3, 4, 5]) {
    await bank.getByRole('button',{name:'USER'+number,exact:true}).click();
    await expect(quick.locator('.scope-meta strong')).toHaveText('0 dB');
    const flat = await readDevice();
    assert.equal(flat.preamp,0);
    assert.ok(flat.bands.every(b => b.gain === 0));
    if (number === 2) {
      const gain = studio.locator('.master-strip input[type=number]');
      await gain.fill('-2');
      await gain.press('Tab');
      await expect.poll(async () => (await readDevice()).preamp).toBe(-2);
    }
    await bank.getByRole('button',{name:'USER1',exact:true}).click();
    await expect(quick.locator('.scope-meta strong')).toHaveText(original.preamp + ' dB');
    await expect(studio.locator('.master-strip input[type=number]')).toHaveValue(String(original.preamp));
    const current = await state();
    assert.equal(current.workspacePreset.id, 'ja11-local-user-1');
    assert.deepEqual(current.workspacePreset.bands, original.bands);
    assert.equal(current.slot, 3);
  }
  await bank.getByRole('button',{name:'USER2',exact:true}).click();
  await expect(quick.locator('.scope-meta strong')).toHaveText('-2 dB');
  assert.equal((await readDevice()).preamp,-2);
  await studio.locator('nav').getByRole('button',{name:'Devices',exact:true}).click();
  const profiles = studio.locator('.local-profiles');
  await profiles.getByRole('button',{name:'USER1',exact:true}).click();
  await profiles.getByRole('button',{name:'Edit in Studio'}).click();
  await expect(studio.locator('.master-strip input[type=number]')).toHaveValue(String(original.preamp));
  await expect(quick.locator('.scope-meta strong')).toHaveText(original.preamp + ' dB');
  assert.deepEqual((await state()).workspacePreset.bands, original.bands);
  assert.ok(await host.evaluate(() => window.eqWrites) > 0);
  const readback = await studio.evaluate(async () => (await window.desktop.invoke({type:'device.read-preset'})).value);
  assert.deepEqual(readback.bands,original.bands);
  assert.equal(readback.preamp,original.preamp);
  restoreOnFailure = undefined;
  console.log('PASS hardware USER2 through USER5 to USER1: Quick Control and Studio match all five DAC bands and preamp (' + original.preamp + ' dB), verified hardware restore');
} finally {
  try { await restoreOnFailure?.(); } finally { await app.close(); }
}
