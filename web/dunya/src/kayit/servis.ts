// Kayıt servisi (MIMARI.md §6.8): KayitServisi'nin yerel öncelikli gerçeklemesi. P6.
//
// - Okumalar bellekten ve eşzamanlı. Açılıştaki kayıt (agri-dunya-1) dışarıdan verilir.
// - dunyaYaz konumu belleğe alır ve diske GECİKMELİ yazar: ilk değişiklikten en az 2 s sonra, iki yazma
//   arasında en az 10 s (sürekli yürürken 10 s'de bir). Her karede çağrılabilir; zamanlayıcı yalnız bekleyen
//   yazma yokken kurulur, bellek ayrılmaz.
// - ziyaretEt ilk tarihi korur ve kaydı HEMEN yazar (yeni ziyaretse).
// - bosalt bekleyen kaydı hemen yazar (visibilitychange → gizli, pagehide); çağrı anında eşzamanlı yazar.
//
// DOM'a bağlı değildir: depo, zamanlayıcı ve saat dışarıdan verilir (testte sahteleri).

import { KAYIT_ANAHTARI, type DunyaKaydi } from '../../../../ortak/sozlesme.ts';
import type { KayitDeposu, KayitServisi } from '../cekirdek/arayuzler.ts';

export const KAYIT_ZAMANI = {
  /** dunyaYaz'dan sonra en az bu kadar beklenir (ms) */
  gecikmeMs: 2_000,
  /** İki konum yazması arasında en az (ms) */
  aralikMs: 10_000,
} as const;

export interface Zamanlayici {
  kur(f: () => void, ms: number): unknown;
  iptal(k: unknown): void;
  /** Tekdüze saat (ms) */
  simdi(): number;
}

export const TARAYICI_ZAMANLAYICISI: Zamanlayici = {
  kur: (f, ms) => setTimeout(f, ms),
  iptal: (k) => clearTimeout(k as ReturnType<typeof setTimeout>),
  simdi: () => performance.now(),
};

export interface KayitServisiSecenekleri {
  zamanlayici?: Zamanlayici;
  /** ISO tarih (ziyaret anı) */
  tarih?: () => string;
  gecikmeMs?: number;
  aralikMs?: number;
}

export interface YerelKayitServisi extends KayitServisi {
  /** Diske yazılmamış değişiklik var mı */
  readonly bekleyen: boolean;
  /** Şimdiye dek yapılan disk yazması sayısı (test ve ölçüm) */
  readonly yazmaSayisi: number;
}

type DunyaKonumu = Omit<DunyaKaydi, 'ziyaretler'>;

const sonluMu = (x: number) => Number.isFinite(x);

export function kayitServisiKur(depo: KayitDeposu, ilk: DunyaKaydi | null, s: KayitServisiSecenekleri = {}): YerelKayitServisi {
  const zaman = s.zamanlayici ?? TARAYICI_ZAMANLAYICISI;
  const tarih = s.tarih ?? (() => new Date().toISOString());
  const gecikme = s.gecikmeMs ?? KAYIT_ZAMANI.gecikmeMs;
  const aralik = s.aralikMs ?? KAYIT_ZAMANI.aralikMs;

  /** Bellekteki konum kaydı; dunyaYaz alanlarını buna kopyalar (yeni nesne ayırmaz) */
  let dunya: DunyaKonumu | null = ilk
    ? { surum: 1, bolge: ilk.bolge, konum: { ...ilk.konum }, yon: ilk.yon, zaman: ilk.zaman }
    : null;
  const ziyaretler: Record<string, string> = { ...(ilk?.ziyaretler ?? {}) };
  let kirli = false;
  let zamanlayici: unknown = null;
  let sonYazma = Number.NEGATIVE_INFINITY;
  let yazmaSayisi = 0;

  function yaz(): void {
    if (zamanlayici !== null) {
      zaman.iptal(zamanlayici);
      zamanlayici = null;
    }
    // Konum bilinmeden geçerli bir DunyaKaydi yazılamaz; ilk dunyaYaz'da yazılır
    if (!dunya) return;
    const kayit: DunyaKaydi = { ...dunya, ziyaretler };
    void depo.yaz(KAYIT_ANAHTARI.dunya, JSON.stringify(kayit));
    kirli = false;
    sonYazma = zaman.simdi();
    yazmaSayisi++;
  }

  function planla(): void {
    if (zamanlayici !== null) return;
    const bekle = Math.max(gecikme, aralik - (zaman.simdi() - sonYazma));
    zamanlayici = zaman.kur(() => {
      zamanlayici = null;
      if (kirli) yaz();
    }, bekle);
  }

  return {
    get bekleyen() {
      return kirli;
    },
    get yazmaSayisi() {
      return yazmaSayisi;
    },
    dunyaOku(bolge) {
      if (!dunya || dunya.bolge !== bolge) return null;
      return { ...dunya, konum: { ...dunya.konum }, ziyaretler: { ...ziyaretler } };
    },
    dunyaYaz(k) {
      if (!sonluMu(k.konum.e) || !sonluMu(k.konum.n) || !sonluMu(k.konum.h) || !sonluMu(k.yon)) return;
      const ilkKonum = dunya === null;
      if (dunya === null) {
        dunya = { surum: 1, bolge: k.bolge, konum: { e: k.konum.e, n: k.konum.n, h: k.konum.h }, yon: k.yon, zaman: k.zaman };
      } else {
        dunya.bolge = k.bolge;
        dunya.konum.e = k.konum.e;
        dunya.konum.n = k.konum.n;
        dunya.konum.h = k.konum.h;
        dunya.yon = k.yon;
        dunya.zaman = k.zaman;
      }
      // Konum gelmeden önce kaydedilen bir ziyaret bekliyorsa hemen yaz
      if (ilkKonum && kirli) {
        yaz();
        return;
      }
      kirli = true;
      planla();
    },
    ziyaretler: () => ziyaretler,
    ziyaretEt(yerId) {
      if (Object.hasOwn(ziyaretler, yerId)) return; // ilk tarih korunur
      ziyaretler[yerId] = tarih();
      kirli = true;
      yaz();
    },
    bosalt() {
      if (kirli) yaz();
      return Promise.resolve();
    },
  };
}
