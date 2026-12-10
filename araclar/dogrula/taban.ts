// 2B taban görüntüleri ve platforma göre seçim (MIMARI.md §10.2). P1.
//
// taban/*.png        Windows 11, Edge, GPU'lu; taşımadan önceki kodla (0950cbc) alındı. KATKI.md: değişmez.
// taban/linux/*.png  ubuntu-latest (GitHub Actions, 2 çekirdek), Microsoft Edge 158.0.4370.45, --gpu yazilim
//                    (SwiftShader), varsayılan sans-serif DejaVu Sans; S0 koduyla (main 6616779) uzakta alındı
//                    (2026-12-10, calistir koşusu 48643809805; ısınmış Vite sunucusunda ikinci çalıştırma).
//
// Neden ayrı taban: yazı tipi taraması ve yedek yazı tipleri (ok işaretleri) platforma bağlı. Aynı S0 kodu
// Linux'ta Windows tabanından atla 404.005, ilçe 388.812, sahne ≈ 186.535 piksel farklı çıkıyor; P1 ile S0
// aynı Linux sunucusunda 0 fark. Yani fark koddan değil platformdan. Her platform kendi tabanıyla karşılaştırılır:
// Linux'ta taban/linux/ varsa o, Windows'ta (ve tabanı olmayan platformlarda) taban/.
//
// Zamanlama: soğuk Vite sunucusunda (bağımlılıklar ilk kez hazırlanırken) atla sayfasının üst döşeme
// satırı (y < 256) ±14 düzeyle farklı taranabiliyor (ölçüldü: 5.879 piksel, aynı makinede ardışık iki
// çalıştırma). Bu yüzden her sayfa farklı çıkarsa yeniden yüklenip en çok `deneme` kez alınır; geçmek için
// bir denemenin TAM 0 fark vermesi gerekir (eşik yok). Gerçek bir gerileme hiçbir denemede 0 vermez.

import fs from 'node:fs';
import path from 'node:path';
import { TABAN } from '../yollar.ts';
import { karsilastir } from './karsilastir.ts';
import type { SenaryoBaglami } from './tipler.ts';

/** senaryolar/2b.ts ile aynı üç sayfa */
export const IKI_BOYUT_SAYFALARI = [
  { ad: 'atla', url: '?atla' },
  { ad: 'ilce-dogubayazit', url: '?atla&ilce=dogubayazit' },
  { ad: 'sahne-ishak-pasa-sarayi', url: '?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi' },
] as const;

/** Bu platformun taban klasörü: taban/<platform>/ varsa o (win32 hariç), yoksa taban/ */
export function tabanKlasoru(platform: string = process.platform): string {
  const ozel = path.join(TABAN, platform);
  return platform !== 'win32' && fs.existsSync(ozel) ? ozel : TABAN;
}

export interface IkiBoyutSonucu {
  taban: string;
  sayfalar: Record<string, { farkliPiksel: number; enBuyukFark: number; deneme: number; denemeler: number[] }>;
}

/**
 * Üç 2B sayfasını açar, görüntüsünü alır ve bu platformun tabanıyla karşılaştırır. Farklıysa sayfayı yeniden
 * yükleyip en çok `deneme` kez dener. Kanıt çağıranın: her sayfanın farkliPiksel'i 0 olmalı.
 */
export async function ikiBoyutKarsilastir(b: SenaryoBaglami, s: { deneme?: number } = {}): Promise<IkiBoyutSonucu> {
  const deneme = s.deneme ?? 3;
  const klasor = tabanKlasoru();
  const sonuc: IkiBoyutSonucu = { taban: path.relative(TABAN, klasor).replaceAll('\\', '/') || '.', sayfalar: {} };
  for (const sayfa of IKI_BOYUT_SAYFALARI) {
    const denemeler: number[] = [];
    let enBuyukFark = 0;
    for (let i = 1; i <= deneme; i++) {
      await b.ac(sayfa.url, { bekle: 'yukleme' });
      const yol = await b.goruntu(`2b-${sayfa.ad}`);
      const f = await karsilastir(path.join(klasor, `2b-${sayfa.ad}.png`), yol, path.join(b.cikti, `fark-${sayfa.ad}.png`));
      denemeler.push(f.farkliPiksel);
      enBuyukFark = f.enBuyukFark;
      if (f.farkliPiksel === 0) break;
    }
    sonuc.sayfalar[sayfa.ad] = { farkliPiksel: denemeler.at(-1)!, enBuyukFark, deneme: denemeler.length, denemeler };
  }
  return sonuc;
}
