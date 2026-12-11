// Vite 8 yapılandırması (MIMARI.md §3.2). Kök web/, publicDir statik/, çıktı dist/.
// Derlenen üç sayfa: 2B harita (web/index.html), 3B dünya, model önizleme. Çizici ölçümü
// (web/test/renderer.html) yalnız geliştirme sunucusunda açılır: three/webgpu'yu içe aktarıyor ve aynı
// derlemeye girince ortak three.core parçası WebGPU'nun kullandıklarıyla şişiyor (dunya'nın ilk yüklemesi
// 58,8 → 102,6 KB gz [ölçüldü, 2026-12-10]). Ölçüm: npm run goruntu -- --sayfa "test/renderer.html".
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const kok = (yol: string) => resolve(import.meta.dirname, yol);

/**
 * Parçalara bölme (Rolldown codeSplitting.groups). three tek parça olunca dunya sayfası 597 kB'lık tek dosya
 * oluyordu (S0 build uyarısı). three'nin iki yapı dosyası ayrı parçalara alınır: three.core (ortak çekirdek)
 * ve three.module (WebGLRenderer ve yardımcıları). Böylece:
 *   - hiçbir parça 500 kB'ı aşmaz,
 *   - dunya ve model sayfaları aynı three parçalarını paylaşır (tarayıcı önbelleği),
 *   - oyun kodu değişince three parçalarının hash'i değişmez.
 * Rapier (@dimforge) yalnız dinamik içe aktarılır (MIMARI.md §6.7) ve adı sabit 'rapier' parçasına düşer;
 * araclar/dogrula/boyut.ts onu ayrı raporlar ve ilk yüklemeye girerse hata verir. Bütçe gzip'li toplam
 * üzerinden boyut.ts'te denetlenir.
 */
/**
 * Vite'nin parça boyutu uyarı sınırı (kB). Varsayılan 500; yalnız Rapier için yükseltildi: rapier3d-compat
 * wasm'ı base64 olarak JS'e gömüyor, parçası 4.332 kB [ölçüldü, 2026-12-10, uzak derleme, 0.21.0]. Bu
 * parçayı bölmek mümkün değil (tek modül) ve yalnız dinamik iner. Rapier dışındaki parçaların 500 kB sınırını
 * araclar/dogrula/boyut.ts korur (aşan parça çıkış 1; CI'da dogrula.yml).
 */
const PARCA_UYARI_SINIRI_KB = 4_600;

const PARCALAR = [
  // Öncelik önemli: grup bağımlılıklarını da içine alır (includeDependenciesRecursively); three.core önce
  // kendi parçasına alınmazsa three.module'ün parçasına düşer.
  { name: 'rapier', test: /[\\/]node_modules[\\/]@dimforge[\\/]/, priority: 30 },
  { name: 'three-core', test: /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.core/, priority: 20 },
  { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.module/, priority: 10 },
];

export default defineConfig({
  root: kok('web'),
  publicDir: kok('statik'),
  base: './', // Capacitor için göreli yollar
  // Vite 8.4.2: çok sayfa girişleri en üst düzeyde (araştırmada denendi)
  input: {
    harita: kok('web/index.html'),
    dunya: kok('web/dunya/index.html'),
    model: kok('web/deneme/model.html'),
  },
  build: {
    outDir: kok('dist'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: PARCA_UYARI_SINIRI_KB,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: PARCALAR },
      },
    },
  },
  worker: { format: 'es' },
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});
