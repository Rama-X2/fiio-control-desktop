import assert from 'node:assert/strict';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron } from '@playwright/test';

// Replay the existing USER1 settings. Observe writes at the actual WebHID boundary.
const executablePath = process.argv[2];
await mkdir('build/qa', { recursive: true });
const app = await electron.launch({
  executablePath, args: [...(executablePath ? [] : ['.']), '--test-mode'],
  env: { ...process.env, FIIO_TEST_DATA: await mkdtemp(resolve('build/qa/ja11-reapply-')) },
});
async function findPage(name) {
  const matches = page => page.url().endsWith('/' + name);
  return app.windows().find(matches) ?? app.waitForEvent('window', { predicate: matches });
}
try {
  const studio = await findPage('index.html');
  const host = await findPage('hardware.html');
  async function command(type, value) {
    const reply = await studio.evaluate(c => window.desktop.invoke(c), {type, value});
    assert.ok(reply.ok, type + ' ' + reply.error);
    return reply.value;
  }
  await studio.getByRole('button', {name:'Read EQ from DAC'}).first().waitFor({timeout:15000});
  const originalSlot = await command('device.slot');
  try {
    await command('device.select-slot', 3);
    const saved = await command('device.read-preset');
    await host.evaluate(() => {
      window.observedWrites = [];
      const send = HIDDevice.prototype.sendReport;
      HIDDevice.prototype.sendReport = async function(id, bytes) {
        await send.call(this, id, bytes);
        if (id === 2 && bytes[0] === 0xaa) {
          window.observedWrites.push([bytes[4], ...bytes.slice(6, 6 + bytes[5])]);
        }
      };
    });
    const word = n => [(n >> 8) & 255, n & 255];
    const expected = saved.bands.map((b, i) => [
      0x15, i, ...word(Math.round(b.gain * 10)), ...word(b.frequency),
      ...word(Math.round(b.q * 100)), ['peak','lowShelf','highShelf'].indexOf(b.type),
    ]);
    expected.push([0x17, ...word(Math.round(saved.preamp * 10))]);
    for (let pass = 1; pass <= 2; pass++) {
      await command('preset.apply', saved);
      assert.deepEqual(await host.evaluate(() => window.observedWrites.splice(0)), expected);
      const after = await command('device.read-preset');
      assert.deepEqual(after.bands, saved.bands);
      assert.equal(after.preamp, saved.preamp);
      assert.equal(await command('device.slot'), 3);
      console.log('PASS physical repeat', pass, 'five HID band writes, global gain, USER1 and independent readback');
    }
  } finally {
    await command('device.select-slot', originalSlot);
    assert.equal(await command('device.slot'), originalSlot);
  }
} finally { await app.close(); }
