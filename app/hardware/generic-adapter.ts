import { validatePreset, type Preset } from '../domain/preset';
import { encodeBand, encodeGain, decodeGain } from './protocols/hid';
import type { DeviceSession } from './session';
export class GenericAdapter {
  constructor(private session: DeviceSession) {}
  async apply(preset: Preset): Promise<void> {
    const caps = this.session.entry?.capabilities; if (!caps) throw new Error('device-not-ready');
    const p = validatePreset(preset, caps);
    if (p.bands.length !== caps.bandCount || p.bands.some(b => !b.enabled)) throw new Error('unsupported-band-layout');
    await this.session.execute(async request => {
      // Disable EQ until every parameter has been written and read back. A partial failure stays bypassed.
      await request(0x1a, Uint8Array.of(0), 'write');
      if ((await request(0x1a))[0] !== 0) throw new Error('readback-failed');
      for (let index = 0; index < p.bands.length; index++) {
        const expected = encodeBand(index, p.bands[index]!);
        await request(0x15, expected, 'write'); const actual = await request(0x15, Uint8Array.of(index));
        if (actual.length !== expected.length || expected.some((v, i) => actual[i] !== v)) throw new Error('readback-failed');
      }
      await request(0x17, encodeGain(p.preamp), 'write');
      if (decodeGain(await request(0x17)) !== Math.round(p.preamp * 10) / 10) throw new Error('readback-failed');
      await request(0x1a, Uint8Array.of(1), 'write'); if ((await request(0x1a))[0] !== 1) throw new Error('readback-failed');
    });
  }
  async toggleEq(): Promise<boolean> { return this.session.execute(async request => { const current = await request(0x1a); if (current.length !== 1 || current[0]! > 1) throw new Error('invalid-eq-state'); const next = current[0] === 0 ? 1 : 0; await request(0x1a, Uint8Array.of(next), 'write'); if ((await request(0x1a))[0] !== next) throw new Error('readback-failed'); return next === 1; }); }
  async adjustGain(delta: number): Promise<number> { const range = this.session.entry?.capabilities?.preamp; if (!range) throw new Error('capability-unavailable'); return this.session.execute(async request => { const current = decodeGain(await request(0x17)); const next = Math.min(range.max, Math.max(range.min, Math.round((current + delta) * 10) / 10)); await request(0x17, encodeGain(next), 'write'); const actual = decodeGain(await request(0x17)); if (actual !== next) throw new Error('readback-failed'); return actual; }); }
}
