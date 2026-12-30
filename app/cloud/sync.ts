import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { AtomicJson } from '../desktop/repository';
import { record } from '../domain/preset';
import type { PeqClient, PeqOperation } from './peq';
export interface OutboxItem { id: string; operation: 'create' | 'update' | 'delete'; payload: unknown; status: 'queued' | 'sending' | 'reconcile-required' | 'conflict' | 'done'; attempts: number }
interface Cache { version: 1; entries: Record<string, { data: unknown; updatedAt: string }>; outbox: OutboxItem[] }
function validate(value: unknown): Cache { const v = record(value); if (v.version !== 1 || !Array.isArray(v.outbox)) throw new Error('invalid-cache'); record(v.entries); return v as unknown as Cache; }
export class SyncService {
  private store: AtomicJson<Cache>; private pending = new Map<string, Promise<unknown>>(); private tail = Promise.resolve();
  constructor(directory: string, accountId: string, private client: PeqClient) { const account = createHash('sha256').update(accountId).digest('hex'); this.store = new AtomicJson(join(directory, `cloud-${account}.json`), validate, () => ({ version: 1, entries: {}, outbox: [] })); }
  async cached(operation: PeqOperation, payload: unknown): Promise<unknown | null> { const cache = await this.store.read(); return cache.entries[this.key(operation, payload)]?.data ?? null; }
  private key(operation: string, payload: unknown): string { return createHash('sha256').update(operation + JSON.stringify(payload)).digest('hex'); }
  refresh(operation: PeqOperation, payload: unknown): Promise<unknown> {
    const key = this.key(operation, payload); const running = this.pending.get(key); if (running) return running;
    const request = (async () => {
      let data: unknown;
      for (let attempt = 0; ; attempt++) { try { data = await this.client.request(operation, payload); break; } catch (error) { if (attempt >= 2 || !(error instanceof Error) || !['network-unavailable', 'service-unavailable'].includes(error.message)) throw error; await new Promise(resolve => setTimeout(resolve, 250 * 2 ** attempt + Math.random() * 100)); } }
      const save = this.tail.then(async () => { const cache = await this.store.read(); cache.entries[key] = { data, updatedAt: new Date().toISOString() }; await this.store.write(cache); }); this.tail = save.catch(() => {}); await save; return data;
    })();
    this.pending.set(key, request); request.finally(() => this.pending.delete(key)).catch(() => {}); return request;
  }
  async enqueue(operation: OutboxItem['operation'], payload: unknown): Promise<string> { const cache = await this.store.read(); const id = randomUUID(); cache.outbox.push({ id, operation, payload, status: 'queued', attempts: 0 }); await this.store.write(cache); return id; }
  async flush(): Promise<OutboxItem[]> {
    const cache = await this.store.read();
    for (const item of cache.outbox) {
      if (item.status === 'sending') item.status = 'reconcile-required';
      if (item.status !== 'queued') continue;
      item.status = 'sending'; item.attempts++; await this.store.write(cache);
      try { await this.client.request(item.operation, item.payload); item.status = 'done'; }
      catch (error) { item.status = error instanceof Error && error.message === 'cloud-rejected' ? 'conflict' : 'reconcile-required'; }
      await this.store.write(cache);
    }
    return cache.outbox;
  }
  async listOutbox(): Promise<OutboxItem[]> { return (await this.store.read()).outbox; }
}
