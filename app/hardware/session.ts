import { ja11, identify, type Descriptor, type DeviceEntry } from './registry';
import { decodeHid, encodeHid } from './protocols/hid';
export type ConnectionState = 'absent' | 'discovered' | 'opening' | 'probing' | 'ready' | 'ambiguous' | 'unsupported' | 'failed' | 'disconnecting';
export interface Transport { readonly descriptor: Descriptor; open(signal: AbortSignal): Promise<void>; close(): Promise<void>; send?(packet: Uint8Array, signal: AbortSignal): Promise<void>; exchange(packet: Uint8Array, signal: AbortSignal): Promise<Uint8Array>; onDisconnect(callback: () => void): () => void }
export function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Error('cancelled')); return; }
    const done = () => { signal.removeEventListener('abort', abort); resolve(); };
    const timer = setTimeout(done, ms);
    const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(new Error('cancelled')); };
    signal.addEventListener('abort', abort, { once: true });
  });
}
export class DeviceSession {
  state: ConnectionState = 'absent'; generation = 0; entry: DeviceEntry | null = null;
  private transport: Transport | null = null;
  private controller = new AbortController(); private tail = Promise.resolve(); private sequence = 0;
  private unsubscribe?: () => void;
  constructor(private readonly entries: DeviceEntry[], private readonly changed: (state: ConnectionState) => void = () => {}, private readonly timeoutMs = 2000) {}
  private set(state: ConnectionState): void { this.state = state; this.changed(state); }
  async connect(transports: Transport[], selected?: number): Promise<void> {
    await this.disconnect();
    if (!transports.length) return;
    if (transports.length > 1 && selected === undefined) { this.set('ambiguous'); return; }
    const transport = transports[selected ?? 0]; if (!transport) throw new Error('invalid-selection');
    const identity = identify(transport.descriptor, this.entries);
    if (!identity.entry) { this.set(identity.state); return; }
    this.entry = identity.entry; this.transport = transport;
    const generation = ++this.generation; this.controller = new AbortController(); const signal = this.controller.signal;
    this.set('discovered'); this.unsubscribe = transport.onDisconnect(() => { void this.disconnect(); });
    try {
      this.set('opening'); await this.bounded(s => transport.open(s), signal);
      this.check(generation); this.set('probing');
      const probe = this.entry.probe!;
      const response = await this.request(probe.command, new Uint8Array(), 'read', generation);
      const hex = Array.from(response).map(n => n.toString(16).padStart(2, '0')).join('');
      if (hex !== probe.expectedPayloadHex.toLowerCase()) throw new Error('identity-probe-failed');
      this.check(generation); this.set('ready');
    } catch (error) {
      if (this.generation === generation) { await this.disconnect(); this.set('failed'); }
      throw error;
    }
  }
  private check(generation: number): void { if (generation !== this.generation || this.controller.signal.aborted) throw new Error('cancelled'); }
  private async bounded<T>(work: (signal: AbortSignal) => Promise<T>, parent: AbortSignal): Promise<T> {
    const controller = new AbortController(); const abort = () => controller.abort();
    if (parent.aborted) controller.abort(); else parent.addEventListener('abort', abort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error(parent.aborted ? 'cancelled' : 'device-timeout')), { once: true });
      if (controller.signal.aborted) reject(new Error('cancelled'));
      timer = setTimeout(abort, this.timeoutMs);
    });
    try { return await Promise.race([work(controller.signal), stopped]); }
    finally { clearTimeout(timer); parent.removeEventListener('abort', abort); controller.abort(); }
  }
  private async request(command: number, payload: Uint8Array, mode: 'read' | 'write', generation: number): Promise<Uint8Array> {
    this.check(generation); const transport = this.transport; if (!transport) throw new Error('device-absent');
    const sequence = this.sequence; this.sequence = (this.sequence + 1) & 65535;
    const packet = encodeHid(mode, sequence, command, payload);
    // JA11 sends no input report for these writes. Each JA11 caller confirms with an independent read.
    if (mode === 'write' && this.entry === ja11 && transport.send && [0x15, 0x16, 0x17].includes(command)) {
      await this.bounded(signal => transport.send!(packet, signal), this.controller.signal);
      this.check(generation);
      return new Uint8Array();
    }
    const result = await this.bounded(signal => transport.exchange(packet, signal), this.controller.signal);
    this.check(generation); return decodeHid(result, { sequence, command, mode }, this.entry?.responseCrcStart).payload;
  }
  execute<T>(operation: (request: (command: number, payload?: Uint8Array, mode?: 'read' | 'write') => Promise<Uint8Array>) => Promise<T>): Promise<T> {
    if (this.state !== 'ready') return Promise.reject(new Error('device-not-ready'));
    const generation = this.generation;
    const result = this.tail.then(async () => {
      this.check(generation);
      return operation(async (command, payload = new Uint8Array(), mode = 'read') => {
        this.check(generation); await pause(this.entry!.pacingMs, this.controller.signal);
        return this.request(command, payload, mode, generation);
      });
    });
    this.tail = result.then(() => {}, () => {}); return result;
  }
  async disconnect(): Promise<void> {
    ++this.generation; this.controller.abort(); this.unsubscribe?.(); this.unsubscribe = undefined;
    const transport = this.transport; this.transport = null; this.entry = null; this.tail = Promise.resolve();
    if (transport) { this.set('disconnecting'); try { await transport.close(); } catch { /* unplug already closes handles */ } }
    this.set('absent');
  }
}
