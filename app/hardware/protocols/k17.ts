import tables from './k17-tables.json';
import { finite, filterTypes, type Band } from '../../domain/preset';
import { integer } from './hid';
import { encodeSerial } from './serial';
function nearest(value: number, table: number[]): number { finite(value, table[0]!, table.at(-1)!); let result = 0; for (let i = 1; i < table.length; i++) if (Math.abs(table[i]! - value) < Math.abs(table[result]! - value)) result = i; return result; }
export function encodeK17Band(index: number, band: Band): { packet: Uint8Array; quantized: Band } {
  integer(index, 30); const type = filterTypes.indexOf(band.type); if (type < 0 || !band.enabled) throw new Error('unsupported-filter');
  const f = nearest(band.frequency, tables.aX), g = nearest(band.gain, tables.iX), q = nearest(band.type === 'peak' ? band.q : 1, tables.xw), s = nearest(band.type === 'peak' ? 1 : band.q, tables.xw);
  const payload = new Uint8Array(12); const view = new DataView(payload.buffer); [index, type, f, g, q, s].forEach((v, i) => view.setUint16(i * 2, v, true));
  return { packet: encodeSerial({ operation: 0xa7, index: 1, address: 0, payload }), quantized: { ...band, frequency: tables.aX[f]!, gain: tables.iX[g]!, q: tables.xw[band.type === 'peak' ? q : s]! } };
}
export function decodeK17Bands(bytes: Uint8Array): Band[] {
  if (bytes.length !== 310) throw new Error('invalid-k17-band-count'); const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return Array.from({ length: 31 }, (_, i) => { const offset = i * 10, type = filterTypes[v.getUint16(offset, true)], frequency = tables.aX[v.getUint16(offset + 2, true)], gain = tables.iX[v.getUint16(offset + 4, true)], q = tables.xw[v.getUint16(offset + (type === 'peak' ? 6 : 8), true)]; if (!type || frequency === undefined || gain === undefined || q === undefined) throw new Error('invalid-k17-index'); return { frequency, gain, q, type, enabled: true }; });
}
export const k17Lifecycle = (state: 'connect' | 'heartbeat' | 'disconnect') => encodeSerial({ operation: 0xa7, index: 0, address: 0x30, payload: Uint8Array.of({ connect: 0x11, heartbeat: 0x66, disconnect: 0xaa }[state], 0) });
