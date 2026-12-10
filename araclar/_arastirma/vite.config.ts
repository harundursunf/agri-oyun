import { resolve } from 'node:path';
import { defineConfig } from 'vite';
export default defineConfig({
  root: 'web',
  publicDir: resolve(import.meta.dirname, 'statik'),
  base: './',
  input: {
    harita: resolve(import.meta.dirname, 'web/index.html'),
    dunya: resolve(import.meta.dirname, 'web/dunya/index.html'),
  },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, target: 'es2022' },
});
