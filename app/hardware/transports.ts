import type { Descriptor } from './registry';
import type { Transport } from './session';
import { decodeHid } from './protocols/hid';
export interface HidHandle extends EventTarget { opened: boolean; open(): Promise<void>; close(): Promise<void>; sendReport(reportId: number, data: Uint8Array<ArrayBuffer>): Promise<void> }
interface InputReport extends Event { reportId: number; data: DataView; device: HidHandle }
export class WebHidTransport implements Transport {
  constructor(readonly descriptor: Descriptor, private device: HidHandle, private bus: EventTarget, private responseCrcStart: 0 | 2 = 0) {}
  async open(signal: AbortSignal): Promise<void> {
    if (!this.device.opened) await this.device.open();
    if (signal.aborted) { await this.device.close(); throw new Error('cancelled'); }
  }
  async close(): Promise<void> { if (this.device.opened) await this.device.close(); }
  onDisconnect(callback: () => void): () => void {
    const listener = (e: Event) => { if ((e as InputReport).device === this.device) callback(); };
    this.bus.addEventListener('disconnect', listener); return () => this.bus.removeEventListener('disconnect', listener);
  }
  async send(packet: Uint8Array, signal: AbortSignal): Promise<void> {
    if (signal.aborted) throw new Error('cancelled');
    if (packet.length > this.descriptor.outputLength) throw new Error('report-too-large');
    const report = new Uint8Array(this.descriptor.outputLength);
    report.set(packet);
    await this.device.sendReport(this.descriptor.outputReportId, report);
  }
  exchange(packet: Uint8Array, signal: AbortSignal): Promise<Uint8Array> {
    const expected = decodeHid(packet);
    if (packet.length > this.descriptor.outputLength) return Promise.reject(new Error('report-too-large'));
    return new Promise((resolve, reject) => {
      const cleanup = () => { this.device.removeEventListener('inputreport', listener); signal.removeEventListener('abort', abort); };
      const abort = () => { cleanup(); reject(new Error('cancelled')); };
      const listener = (event: Event) => {
        const e = event as InputReport;
        if (e.device !== this.device || e.reportId !== this.descriptor.inputReportId) return;
        const bytes = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength).slice();
        if (bytes.length !== this.descriptor.inputLength) return;
        try { decodeHid(bytes, expected, this.responseCrcStart); cleanup(); resolve(bytes); } catch { /* ignore stale/foreign packets; bounded timeout remains */ }
      };
      if (signal.aborted) { abort(); return; }
      this.device.addEventListener('inputreport', listener); signal.addEventListener('abort', abort, { once: true });
      this.send(packet, signal).catch(error => { cleanup(); reject(error); });
    });
  }
}
export interface SerialPortHandle extends EventTarget { readable: ReadableStream<Uint8Array> | null; writable: WritableStream<Uint8Array> | null; open(options: { baudRate: number }): Promise<void>; close(): Promise<void> }
// Raw serial owner. Family adapter must validate framed responses and stop its heartbeat during writes.
export class WebSerialOwner {
  private reader?: ReadableStreamDefaultReader<Uint8Array>; private writer?: WritableStreamDefaultWriter<Uint8Array>;
  constructor(private port: SerialPortHandle) {}
  async open(): Promise<void> { await this.port.open({ baudRate: 57600 }); this.reader = this.port.readable?.getReader(); this.writer = this.port.writable?.getWriter(); }
  async write(bytes: Uint8Array): Promise<void> { if (!this.writer) throw new Error('serial-closed'); await this.writer.write(bytes); }
  async read(): Promise<Uint8Array> { if (!this.reader) throw new Error('serial-closed'); const r = await this.reader.read(); if (r.done || !r.value) throw new Error('serial-disconnected'); return r.value; }
  async close(): Promise<void> { await this.reader?.cancel(); this.reader?.releaseLock(); this.writer?.releaseLock(); this.reader = undefined; this.writer = undefined; await this.port.close(); }
}
