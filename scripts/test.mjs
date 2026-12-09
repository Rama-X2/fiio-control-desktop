import { build } from 'esbuild';
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const entries = (await readdir('tests')).filter(f => f.endsWith('.test.ts')).map(f => `tests/${f}`);
await build({ entryPoints: entries, bundle: true, platform: 'node', format: 'cjs', outdir: 'build/tests', outExtension: { '.js': '.cjs' } });
const result = spawnSync(process.execPath, ['--test', ...entries.map(f => f.replace('tests/', 'build/tests/').replace('.ts', '.cjs'))], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
