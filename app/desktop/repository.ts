import { mkdir, readFile, rename, writeFile, copyFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validatePreset, type Preset } from '../domain/preset';
import { defaultSettings, validateSettings, type Settings } from '../domain/settings';
export class AtomicJson<T> {
  private tail = Promise.resolve();
  constructor(readonly path: string, private validate: (value: unknown) => T, private fallback: () => T) {}
  async read(): Promise<T> {
    for (const path of [this.path, `${this.path}.bak`]) { try { return this.validate(JSON.parse(await readFile(path, 'utf8'))); } catch { /* try last valid snapshot */ } }
    return this.fallback();
  }
  write(value: T): Promise<void> {
    const normalized = this.validate(value);
    const operation = this.tail.then(async () => {
      const temp = `${this.path}.${randomUUID()}.tmp`;
      try {
        await writeFile(temp, JSON.stringify(normalized, null, 2), { encoding: 'utf8', mode: 0o600, flush: true });
        try { this.validate(JSON.parse(await readFile(this.path, 'utf8'))); await copyFile(this.path, `${this.path}.bak`); } catch { /* never replace valid backup with corrupt data */ }
        await rename(temp, this.path);
      } finally { await unlink(temp).catch(() => {}); }
    });
    this.tail = operation.catch(() => {}); return operation;
  }
}
export function validateLibrary(value: unknown): Preset[] { if (!Array.isArray(value) || value.length > 10000) throw new Error('invalid-library'); const presets = value.map(v => validatePreset(v)); if (new Set(presets.map(p => p.id)).size !== presets.length) throw new Error('duplicate-id'); return presets; }
export class Repository {
  readonly presets: AtomicJson<Preset[]>; readonly settings: AtomicJson<Settings>;
  constructor(readonly directory: string) { this.presets = new AtomicJson(join(directory, 'presets.json'), validateLibrary, () => []); this.settings = new AtomicJson(join(directory, 'settings.json'), validateSettings, defaultSettings); }
  async initialize(): Promise<void> { await mkdir(this.directory, { recursive: true }); }
  async migrate(files: string[]): Promise<number> {
    const current = await this.presets.read(); let count = 0;
    for (const file of files) {
      try { const candidates = validateLibrary(JSON.parse(await readFile(file, 'utf8'))); for (const preset of candidates) if (!current.some(p => p.id === preset.id)) { current.push(preset); count++; } } catch { /* legacy tokens, mock records and unknown schemas are never imported */ }
    }
    if (count) await this.presets.write(current); return count;
  }
}
