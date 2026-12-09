import { _electron as electron } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

await mkdir('build/qa', { recursive:true });
const profile = await mkdtemp(resolve('build/qa/ja11-live-'));
const executablePath = process.argv[2];
const application = await electron.launch({ executablePath, args: [...(executablePath ? [] : ['.']), '--test-mode'], env: { ...process.env, FIIO_TEST_DATA: profile } });
try {
  const page = application.windows().find(p => p.url().endsWith('/index.html')) ?? await application.waitForEvent('window', { predicate: p => p.url().endsWith('/index.html') });
  const current = () => page.evaluate(async () => (await window.desktop.invoke({type:'state'})).state);
  try {
    await page.getByRole('button', { name:'Read EQ from DAC' }).waitFor({timeout:12000});
  } catch(error) {
    const s = await current();
    console.error('Scan:', await page.evaluate(async () => (await window.desktop.invoke({type:'device.scan'})).error)); console.error('Device state:', s.connection, s.model, 'network:', s.network);
    throw error;
  }
  await page.getByRole('button', { name:'Read EQ from DAC' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.band').length === 5);
  await page.getByRole('button', { name: 'FiiO online' }).waitFor({timeout:15000});
  const s = await current();
  assert.equal(s.model, 'JadeAudio JA11'); assert.equal(s.connection, 'ready');
  assert.equal(s.settings.studio.accent, '#d32d4f');
  await page.screenshot({path:'build/qa/ja11-studio.png'});
  await page.locator('nav').getByRole('button',{ name:'Devices' }).click();
  await page.getByPlaceholder('Search devices').fill('JA11');
  await page.screenshot({path:'build/qa/ja11-devices.png'});
  await application.evaluate(async ({session}) => {
    await session.defaultSession.setProxy({proxyRules:'127.0.0.1:1'});
    await session.defaultSession.closeAllConnections();
  });
  await page.locator('.net-status').click();
  await page.getByRole('button', { name:'FiiO service unreachable' }).waitFor({timeout:12000});
  assert.equal((await current()).connection, 'ready');
  await application.evaluate(async ({session}) => {
    await session.defaultSession.setProxy({mode:'system'});
    await session.defaultSession.closeAllConnections();
  });
  await page.locator('.net-status').click();
  await page.getByRole('button', { name:'FiiO online' }).waitFor({timeout:15000});
  console.log('PASS service unavailable and online recovery with JA11 connected');
  console.log('PASS physical JA11 firmware handshake, five-band readback in Studio, online service and crimson default');
} finally { await application.close(); }
