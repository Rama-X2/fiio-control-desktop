import { _electron as electron } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
await mkdir('build/qa', { recursive: true });
const app = await electron.launch({ args: ['.', '--test-mode', '--no-physical-dac'], env: { ...process.env, FIIO_TEST_DATA: resolve('build/qa/profile'), ELECTRON_ENABLE_LOGGING: '1' } });
try {
  const page = await app.waitForEvent('window', { predicate: p => p.url().endsWith('index.html'), timeout: 20000 }).catch(async () => (await app.windows()).find(p => p.url().endsWith('index.html')));
  if (!page) throw new Error('Studio window not found');
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.getByRole('heading', { name: 'Studio', exact: true }).waitFor();
  assert.equal(await page.locator('body').innerText().then(t => t.includes('No device connected')), true);
  await page.getByRole('button', { name: 'Save preset', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Saved locally' }).waitFor();
  await page.screenshot({ path: 'build/qa/studio-dark.png', fullPage: true });
  await page.locator('nav').getByRole('button', { name: 'Devices' }).click();
  await page.getByRole('button', { name: 'Start protocol simulator' }).click();
  await page.getByRole('main').getByText('Protocol simulator', { exact: true }).waitFor();
  await page.locator('nav').getByRole('button', { name: 'Studio' }).click();
  await page.getByRole('button', { name: 'Apply to device', exact: true }).click();
  await page.waitForFunction(async () => (await window.desktop.invoke({ type: 'state' })).state.activePreset !== null);
  await page.getByRole('button', { name: 'Quick Control' }).click(); let quick;
  for (let attempt = 0; attempt < 100 && !quick; attempt++) { for (const window of app.windows()) if (await window.evaluate(() => window.desktop?.view).catch(() => '') === 'quick') quick = window; if (!quick) await new Promise(resolve => setTimeout(resolve, 50)); }
  assert.ok(quick);
  await quick.getByRole('heading', { name: 'Quick Control', exact: true }).waitFor();
  await quick.getByText('Protocol simulator', { exact: true }).waitFor(); await quick.screenshot({ path: 'build/qa/quick-dark.png' });
  const state = await page.evaluate(async () => (await window.desktop.invoke({ type: 'state' })).state);
  assert.equal(state.presets.length > 0, true); assert.equal(state.connection, 'ready');
  const security = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => w.webContents.getLastWebPreferences()));
  assert.ok(security.every(p => p.contextIsolation && p.sandbox && !p.nodeIntegration && p.webSecurity));
  const vaultCheck = await app.evaluate(async ({ safeStorage }) => { const available = await safeStorage.isAsyncEncryptionAvailable(); if (!available) return false; const plain = 'non-secret-dpapi-test'; const encrypted = await safeStorage.encryptStringAsync(plain); const decrypted = await safeStorage.decryptStringAsync(encrypted); return decrypted.result === plain && !encrypted.includes(Buffer.from(plain)); });
  assert.equal(vaultCheck, true);
  const autoEq = await page.evaluate(async () => { const measurements = await window.desktop.invoke({ type: 'curves.list', value: 'measurement' }); const targets = await window.desktop.invoke({ type: 'curves.list', value: 'target' }); const fit = await window.desktop.invoke({ type: 'curves.fit', value: { measurementId: 4, targetId: 2, bands: 10 } }); return { measurements: measurements.value.length, targets: targets.value.length, fit: fit.ok, error: fit.error, bands: fit.value?.preset.bands.length, rms: fit.value?.rmsAfter }; });
  console.log('Auto-EQ smoke:', autoEq); assert.equal(autoEq.measurements, 4544); assert.equal(autoEq.targets, 4578); assert.equal(autoEq.fit, true); assert.equal(autoEq.bands, 10); assert.ok(Number.isFinite(autoEq.rms));
  assert.deepEqual(errors, []); console.log('PASS offline shell, save, simulator apply/readback, shared Quick Control, sandbox boundaries');
} finally { await app.close(); }
