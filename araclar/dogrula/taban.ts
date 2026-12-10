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
// Tarayıcı: taban hangi koşulda alındıysa karşılaştırma da öyle yapılır: senaryonun tarayıcısı değil, YENİ bir
// tarayıcı (yalnız 2B sayfaları) ve platformun kipi (Windows 'yerel' GPU, Linux 'yazilim' SwiftShader).
// Kabul ölçütü:
//   - Windows (asıl kabul, GPU'lu): TAM 0 fark, eşik yok.
//   - Linux (CI, uzak koşu; SwiftShader): 0 fark ya da yalnız tarama gürültüsü: en büyük kanal farkı ≤ 2 düzey VE
//     farklı piksel ≤ %0,5 (4.608). Neden [ölçüldü, uzak koşular 2026-12-10/11]: sahne sayfası kimi makine ve
//     oturumlarda tek bir satırda (y = 701, sayfa kenarının hemen altı; kenar alt-piksel konumda) ±1–2 düzey
//     farklı taranıyor: 1.236 piksel (bir oturumda 1.256 ve 1.490). Bir koşuda 22 oturumun hepsinde, başka
//     bir koşuda iki oturumdan birinde görüldü (iki ayrı EPYC makinesinde de); aynı makinede yeni tarayıcı açmak
//     düzeltmiyor, CSS animasyonlarını tamamen kapatmak da (animation: none → 1.265 piksel, ±2) [denendi]. 2B
//     dosyalarına dokunulamadığı için ölçüt bu gürültüye göre konur. Gerçek bir gerileme (eksik yazı tipi, CSS,
//     yanlış MIME, kayan öğe) birkaç düzeyden büyük fark verir.
//   - Soğuk Vite sunucusunda (bağımlılıklar ilk kez hazırlanırken) atla sayfasının üst döşeme satırı (y < 256)
//     ±14 düzeyle farklı taranabiliyor (5.879 piksel). Bu yüzden ölçütü geçemeyen sayfa YENİ bir tarayıcıda en
//     çok `deneme` tura kadar yeniden alınır.

import fs from 'node:fs';
import path from 'node:path';
import { TABAN } from '../yollar.ts';
import { karsilastir } from './karsilastir.ts';
import { acVeBekle, adres, sayfaAc, tarayiciAc, type GpuKipi } from './tarayici.ts';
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

export interface FarkSiniri {
  /** Kabul edilen en büyük kanal farkı (0–255) */
  enBuyukFark: number;
  /** Kabul edilen en çok farklı piksel */
  enCokPiksel: number;
}

/** Platformun kabul ölçütü (yukarıda): Windows tam 0; Linux ±2 düzeylik tarama gürültüsü, ≤ %0,5 piksel */
export function farkSiniri(platform: string = process.platform): FarkSiniri {
  return platform === 'linux' ? { enBuyukFark: 2, enCokPiksel: Math.round(1280 * 720 * 0.005) } : { enBuyukFark: 0, enCokPiksel: 0 };
}

export function farkKabulMu(f: { farkliPiksel: number; enBuyukFark: number }, s: FarkSiniri = farkSiniri()): boolean {
  return f.farkliPiksel === 0 || (f.enBuyukFark <= s.enBuyukFark && f.farkliPiksel <= s.enCokPiksel);
}

/** Tabanın alındığı tarayıcı kipi: Linux tabanı SwiftShader ile, Windows tabanı GPU ile alındı */
export function tabanGpuKipi(platform: string = process.platform): GpuKipi {
  return platform === 'linux' ? 'yazilim' : 'yerel';
}

/**
 * Bir tur: yeni bir tarayıcıda verilen 2B sayfalarının görüntüsünü alır (<cikti>/2b-<ad>.png) ve tabanla
 * karşılaştırır. Sayfa hataları (konsol, pageerror) hatalar'a eklenir. Döner: sayfa adı → farklı piksel ve
 * en büyük kanal farkı.
 */
export async function ikiBoyutTuru(
  kok: string, cikti: string, sayfalar: readonly { ad: string; url: string }[], hatalar: string[],
): Promise<Record<string, { farkliPiksel: number; enBuyukFark: number }>> {
  const klasor = tabanKlasoru();
  const sonuc: Record<string, { farkliPiksel: number; enBuyukFark: number }> = {};
  const tarayici = await tarayiciAc(tabanGpuKipi());
  try {
    const sayfa = await sayfaAc(tarayici, hatalar);
    for (const s of sayfalar) {
      await acVeBekle(sayfa, adres(kok, s.url), { bekle: 'yukleme' });
      const yol = path.join(cikti, `2b-${s.ad}.png`);
      await sayfa.screenshot({ path: yol });
      const f = await karsilastir(path.join(klasor, `2b-${s.ad}.png`), yol, path.join(cikti, `fark-${s.ad}.png`));
      sonuc[s.ad] = { farkliPiksel: f.farkliPiksel, enBuyukFark: f.enBuyukFark };
    }
  } finally {
    await tarayici.close();
  }
  return sonuc;
}

export interface IkiBoyutSonucu {
  taban: string;
  gpu: GpuKipi;
  sinir: FarkSiniri;
  sayfalar: Record<string, { gecti: boolean; farkliPiksel: number; enBuyukFark: number; deneme: number; denemeler: number[] }>;
}

/**
 * Üç 2B sayfasını yeni bir tarayıcıda açar, görüntüsünü alır ve bu platformun tabanıyla karşılaştırır. Ölçütü
 * geçemeyen sayfalar yeni bir tarayıcıda en çok `deneme` tura kadar yeniden alınır. Kanıt çağıranın: her
 * sayfanın gecti'si doğru olmalı.
 */
export async function ikiBoyutKarsilastir(b: SenaryoBaglami, s: { deneme?: number } = {}): Promise<IkiBoyutSonucu> {
  const deneme = s.deneme ?? 3;
  const sinir = farkSiniri();
  const sonuc: IkiBoyutSonucu = {
    taban: path.relative(TABAN, tabanKlasoru()).replaceAll('\\', '/') || '.',
    gpu: tabanGpuKipi(),
    sinir,
    sayfalar: {},
  };
  for (const sy of IKI_BOYUT_SAYFALARI) {
    sonuc.sayfalar[sy.ad] = { gecti: false, farkliPiksel: Infinity, enBuyukFark: 0, deneme: 0, denemeler: [] };
  }
  for (let tur = 1; tur <= deneme; tur++) {
    const kalan = IKI_BOYUT_SAYFALARI.filter((sy) => !sonuc.sayfalar[sy.ad].gecti);
    if (kalan.length === 0) break;
    const t = await ikiBoyutTuru(b.kok, b.cikti, kalan, b.hatalar as string[]);
    for (const [ad, f] of Object.entries(t)) {
      const k = sonuc.sayfalar[ad];
      k.gecti = farkKabulMu(f, sinir);
      k.farkliPiksel = f.farkliPiksel;
      k.enBuyukFark = f.enBuyukFark;
      k.deneme = tur;
      k.denemeler.push(f.farkliPiksel);
    }
  }
  return sonuc;
}
