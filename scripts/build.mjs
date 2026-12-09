import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
await build({ entryPoints: ['app/desktop/main.ts', 'app/desktop/preload.ts', 'app/desktop/hardware-preload.ts', 'app/desktop/optimizer-worker.ts'], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outdir: 'build/app', outExtension: { '.js': '.cjs' }, sourcemap: false });
await viteBuild();
