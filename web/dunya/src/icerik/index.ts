// İçerik: yapı yerleştirme ve yer bilgileri (MIMARI.md §6.8). P6.
//
// - bolge.yapilar okunur. Modeli statik/ altında varsa (modeller.ts) varlik.gltf ile yüklenir; carp_*
//   düğümleri gizlenip fizik.yapiEkle'ye kutu olarak verilir (yapilar.ts).
// - Model yoksa (ya da yüklenemezse) yalnız geliştirmede taban ölçüsünde tel kafes kutu ve kutu çarpıştırıcısı;
//   sürümde yer tutucu çizilmez.
// - Yer bilgileri (yerler.json) etkileşim modülünün panelinde gösterilir (YERLER, yerler.ts).

import { siteAdresi } from '../cekirdek/adres.ts';
import type { AraziSistemi, DunyaBaglami, FizikDunyasi } from '../cekirdek/arayuzler.ts';
import { YAPI_MODELLERI } from './modeller.ts';
import { telKafesYerlestir, yapiYerlestir } from './yapilar.ts';

export async function icerikKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): Promise<void> {
  const kullanilan = new Set<string>();
  // Yapı kesme düzlemleri (yapilar.ts) yerel kırpma ister
  if (b.bolge.yapilar.some((y) => y.kes?.length)) b.renderer.localClippingEnabled = true;
  for (const y of b.bolge.yapilar) {
    if (y.gizli) continue;
    const zemin = arazi.yukseklik(y.konum.e, y.konum.n) ?? y.konum.h;
    if (YAPI_MODELLERI.includes(y.model)) {
      try {
        const gltf = await b.varlik.gltf(siteAdresi(y.model));
        // Aynı model ikinci kez yerleşirse kopyası (varlık yükleyici her adresi bir kez yükler)
        const kok = kullanilan.has(y.model) ? gltf.scene.clone(true) : gltf.scene;
        kullanilan.add(y.model);
        yapiYerlestir(b, fizik, y, zemin, kok);
        continue;
      } catch (h) {
        console.warn(`${y.model} yüklenemedi; yer tutucu kullanılıyor:`, h);
      }
    }
    if (import.meta.env.DEV) telKafesYerlestir(b, fizik, y, zemin);
  }
}
