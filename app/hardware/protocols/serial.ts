import { integer } from './hid';
export interface SerialFrame { operation: number; index: number; address: number; payload: Uint8Array }
export function serialChecksum(f: SerialFrame): number { return ((0xfc + f.operation + f.index + f.address + f.payload.reduce((a, b) => a + b, 0)) & 255) ^ 0xfa; }
export function encodeSerial(f: SerialFrame): Uint8Array {
  integer(f.operation, 255); integer(f.index, 255); integer(f.address, 255); integer(f.payload.length, 1020);
  const b = new Uint8Array(f.payload.length + 8); b.set([0xfc, 0xfa, (f.payload.length + 4) & 255, (f.payload.length + 4) >> 8, f.operation, f.index, f.address]); b.set(f.payload, 7); b[b.length - 1] = serialChecksum(f); return b;
}
export function decodeSerial(b: Uint8Array): SerialFrame {
  if (b.length < 8 || b[0] !== 0xfc || b[1] !== 0xfa || b[2]! + b[3]! * 256 + 4 !== b.length || b.length > 1028) throw new Error('invalid-serial-frame');
  const f = { operation: b[4]!, index: b[5]!, address: b[6]!, payload: b.slice(7, -1) };
  if (serialChecksum(f) !== b[b.length - 1]) throw new Error('invalid-checksum'); return f;
}
export class SerialParser {
  private pending = new Uint8Array();
  push(chunk: Uint8Array): SerialFrame[] {
    if (chunk.length + this.pending.length > 65536) { this.pending = new Uint8Array(); throw new Error('serial-overflow'); }
    const joined = new Uint8Array(this.pending.length + chunk.length); joined.set(this.pending); joined.set(chunk, this.pending.length); this.pending = joined;
    const frames: SerialFrame[] = [];
    while (this.pending.length >= 4) {
      if (this.pending[0] !== 0xfc || this.pending[1] !== 0xfa) { this.pending = this.pending.slice(1); continue; }
      const length = this.pending[2]! + this.pending[3]! * 256 + 4;
      if (length < 8 || length > 1028) { this.pending = this.pending.slice(2); continue; }
      if (this.pending.length < length) break;
      const candidate = this.pending.slice(0, length); this.pending = this.pending.slice(length); frames.push(decodeSerial(candidate));
    }
    return frames;
  }
  reset(): void { this.pending = new Uint8Array(); }
}
