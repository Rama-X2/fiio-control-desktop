import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
export interface EncryptionProvider { available(): Promise<boolean>; encrypt(value: string): Promise<Buffer>; decrypt(value: Buffer): Promise<string> }
export class AuthVault {
  constructor(private path: string, private provider: EncryptionProvider) {}
  async read(): Promise<unknown | null> { try { if (!await this.provider.available()) return null; return JSON.parse(await this.provider.decrypt(await readFile(this.path))); } catch { return null; } }
  async write(value: unknown): Promise<void> {
    if (!await this.provider.available()) throw new Error('secure-storage-unavailable');
    const encrypted = await this.provider.encrypt(JSON.stringify(value)); const temp = `${this.path}.${randomUUID()}.tmp`;
    try { await writeFile(temp, encrypted, { mode: 0o600, flush: true }); await rename(temp, this.path); } finally { await unlink(temp).catch(() => {}); }
  }
  async clear(): Promise<void> { await unlink(this.path).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
