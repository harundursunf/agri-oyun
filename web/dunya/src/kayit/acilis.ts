// Sayfa açılışındaki kayıt (MIMARI.md §6.8, §6.9). P6.
//
// - ?sifirla: açılışta YALNIZ 'agri-dunya-1' silinir (2B'nin 'agri-kayit-1'ine dokunulmaz).
// - Kayıt bir kez okunur ve sayfa boyunca paylaşılır: arayuzKur (konumu geri yüklemek için) ve kayitKur
//   (servisin ilk durumu için) aynı depoyu ve aynı ilk kaydı görür.
//
// Konumun geri yüklenmesi: ana.ts (P1) oyuncuyu bolge.baslangic'a ışınlar ve kayitKur'u ondan SONRA çağırır;
// sözleşmede kayıtlı konumu oyuncuya veren bir adım yok. P6'nın oyuncu ışınlanmadan önce çalışan tek giriş
// noktası arayuzKur olduğu için kayıtlı konum oradan bolge.baslangic'a yazılır (baslangiciGeriYukle). Böylece
// arazi de kayıtlı konumun çevresinde hazırlanır ve kamera kayıtlı yöne bakar. Bütünleştirmede ana.ts'e
// "kayit.dunyaOku(bolge.id) → oyuncu.isinla" adımı eklenirse bu dolaylı yol kaldırılabilir (sonuç raporunda
// sözleşme isteği olarak yazıldı).
//
// ?test kipinde kayıtlı konum yalnız sayfa YENİLENİNCE (gezinti türü 'reload') geri yüklenir: senaryoların
// her yeni açılışı belirleyici kalır (aynı bağlamda yeniden açılan sayfa başlangıçtan başlar).

import { KAYIT_ANAHTARI, type BolgeTanimi, type DunyaKaydi } from '../../../../ortak/sozlesme.ts';
import { dunyaKaydiCoz } from '../../../../ortak/kayit/kayit.ts';
import { cokgenIcinde } from '../etkilesim/cokgen.ts';
import { yerelKayitDeposuKur, type DepolamaAlani, type YerelKayitDeposu } from './depo.ts';

export interface AcilisKaydi {
  depo: YerelKayitDeposu;
  /** Açılışta okunan dünya kaydı (bozuksa ya da yoksa null) */
  kayit: DunyaKaydi | null;
  /** ?sifirla ile silindi mi */
  sifirlandi: boolean;
}

/** Depodan açılış kaydını okur; arama '?sifirla' içeriyorsa önce agri-dunya-1'i siler. */
export function acilisKaydiOku(depo: YerelKayitDeposu, arama: string): AcilisKaydi {
  const sifirlandi = new URLSearchParams(arama).has('sifirla');
  if (sifirlandi) depo.silHemen(KAYIT_ANAHTARI.dunya);
  return { depo, kayit: dunyaKaydiCoz(depo.okuHemen(KAYIT_ANAHTARI.dunya)), sifirlandi };
}

/** Kayıtlı konum bu açılışta geri yüklensin mi: oyun kipinde her zaman, ?test kipinde yalnız yenilemede */
export function geriYuklensinMi(test: boolean, gezinti: string | undefined): boolean {
  return !test || gezinti === 'reload';
}

/**
 * Kayıt bu bölgeninse ve konumu oynanabilir alandaysa bolge.baslangic'ı kayıtlı konum ve yönle değiştirir.
 * Döner: geri yüklendi mi.
 */
export function baslangiciGeriYukle(bolge: BolgeTanimi, kayit: DunyaKaydi | null): boolean {
  if (!kayit || kayit.bolge !== bolge.id) return false;
  const { e, n, h } = kayit.konum;
  if (![e, n, h, kayit.yon].every(Number.isFinite)) return false;
  if (bolge.oynanabilir.length >= 3 && !cokgenIcinde(bolge.oynanabilir, e, n)) return false;
  bolge.baslangic.e = e;
  bolge.baslangic.n = n;
  bolge.baslangic.h = h;
  bolge.baslangic.yon = kayit.yon;
  return true;
}

function depolamaAlani(): DepolamaAlani | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Engelli çerezlerde localStorage'a erişmek bile SecurityError fırlatır
    return null;
  }
}

let onbellek: AcilisKaydi | null = null;

/** Sayfanın açılış kaydı (bir kez okunur; ?sifirla bir kez uygulanır) */
export function acilisKaydi(): AcilisKaydi {
  onbellek ??= acilisKaydiOku(
    yerelKayitDeposuKur(depolamaAlani(), (ileti) => console.warn(ileti)),
    globalThis.location?.search ?? '',
  );
  return onbellek;
}

/** Açılış kaydındaki konumu (koşullar uygunsa) bolge.baslangic'a uygular. Sayfada bir kez etkilidir. */
let uygulandi = false;
export function acilisKonumunuUygula(bolge: BolgeTanimi, test: boolean): boolean {
  if (uygulandi) return false;
  uygulandi = true;
  const gezinti = (globalThis.performance?.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
  if (!geriYuklensinMi(test, gezinti)) return false;
  return baslangiciGeriYukle(bolge, acilisKaydi().kayit);
}
