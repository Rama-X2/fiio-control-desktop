import { simulatorEntry, type Descriptor } from './registry';
import { decodeHid, encodeHid, encodeBand, encodeGain } from './protocols/hid';
import { newPreset } from '../domain/preset';
import { pause, type Transport } from './session';
export class SimulatorTransport implements Transport {
  readonly descriptor = { ...simulatorEntry.identity, productName: 'Protocol simulator' } as Descriptor;
  opened = false; requests: Uint8Array[] = []; delayMs = 1; corrupt = false; failWrite = false;
  private callbacks = new Set<() => void>();
  private values = new Map<number, Uint8Array>([[0x0b, new TextEncoder().encode('SIM1')], [0x1a, Uint8Array.of(1)], [0x17, encodeGain(0)]]);
  private bands = newPreset().bands.map((b, i) => encodeBand(i, b));
  async open(signal: AbortSignal): Promise<void> { await pause(this.delayMs, signal); this.opened = true; }
  async close(): Promise<void> { this.opened = false; }
  onDisconnect(callback: () => void): () => void { this.callbacks.add(callback); return () => this.callbacks.delete(callback); }
  unplug(): void { this.opened = false; this.callbacks.forEach(cb => cb()); }
  async exchange(packet: Uint8Array, signal: AbortSignal): Promise<Uint8Array> {
    if (!this.opened) throw new Error('device-absent');
    this.requests.push(packet.slice()); await pause(this.delayMs, signal);
    const f = decodeHid(packet);
    if (f.mode === 'write') {
      if (this.failWrite) throw new Error('write-failed');
      if (f.command === 0x15) this.bands[f.payload[0]!] = f.payload.slice(); else this.values.set(f.command, f.payload.slice());
    }
    const payload = f.command === 0x15 ? this.bands[f.payload[0]!] : this.values.get(f.command);
    if (!payload) throw new Error('unsupported-command');
    const response = encodeHid(f.mode, f.sequence, f.command, payload);
    if (this.corrupt) response[response.length - 2]! ^= 1;
    return response;
  }
}
