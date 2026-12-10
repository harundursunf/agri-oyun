// Vite 8 yapılandırması (MIMARI.md §3.2). Kök web/, publicDir statik/, çıktı dist/.
// Dört sayfa: 2B harita (web/index.html), 3B dünya, model önizleme, çizici ölçümü.
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const kok = (yol: string) => resolve(import.meta.dirname, yol);

export default defineConfig({
  root: kok('web'),
  publicDir: kok('statik'),
  base: './', // Capacitor için göreli yollar
  // Vite 8.4.2: çok sayfa girişleri en üst düzeyde (araştırmada denendi)
  input: {
    harita: kok('web/index.html'),
    dunya: kok('web/dunya/index.html'),
    model: kok('web/deneme/model.html'),
    renderer: kok('web/test/renderer.html'),
  },
  build: {
    outDir: kok('dist'),
    emptyOutDir: true,
    target: 'es2022',
  },
  worker: { format: 'es' },
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});
