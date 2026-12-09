import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';
export default defineConfig({ root: 'app/ui', base: './', plugins: [vue()], build: { outDir: '../../build/app/ui', emptyOutDir: true, rollupOptions: { input: { main: resolve('app/ui/index.html'), hardware: resolve('app/ui/hardware.html') } } } });
