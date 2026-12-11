// Kare döngüsünün zamanlaması ve duraklatma denetimi (MIMARI.md §6.2, §6.10). P1.
//
// - Sabit adım 1/60 s; karede en çok 5 adım; gerçek dt en çok 0,1 s (adimPlanla).
// - Duraklatma: 'gizli' (visibilitychange, cekirdek/guc.ts yönetir) ya da 'menu'. Herhangi biri etkinse
//   çizim tamamen durur; son kare ekranda kalır.
// - Kare hızı sınırı (kareZamanlayiciKur): kademenin kareSiniri, mobilde (pointer: coarse) en çok 30 fps,
//   10 s girdi ve hareket yoksa 15 fps.
//
// Bu dosyadaki saf fonksiyonlar Node'da test edilir (dongu.test.ts); DOM'a dokunmaz.
// Döngü içinde bellek ayrılmaz: durum nesneleri yerinde güncellenir.

import type { DonguDenetimi, DuraklamaNedeni } from './arayuzler.ts';

/** Sabit adım (s): 60 Hz */
export const ADIM = 1 / 60;
/** Bir karede en çok bu kadar sabit adım (geri kalırsa yetişmeye çalışılmaz) */
export const EN_COK_ADIM = 5;
/** Gerçek kare süresi bu kadarla sınırlanır (s): sekme uyanınca ya da takılmada sıçrama olmasın */
export const EN_BUYUK_DT = 0.1;
/** Bu kadar süre girdi ve hareket yoksa seyreltilir (ms) */
export const BOSTA_SURE_MS = 10_000;
export const BOSTA_FPS = 15;
/** Mobilde (pointer: coarse) en çok bu kare hızı */
export const DOKUNMATIK_FPS = 30;

export interface AdimDurumu {
  /** Henüz adıma dönüşmemiş süre (s); 0 ≤ biriken < ADIM olarak kalır */
  biriken: number;
  /** Bu karede atılacak sabit adım sayısı (0–EN_COK_ADIM) */
  adim: number;
  /** Bu karenin kullanılan dt'si (s, sınırlanmış) */
  dt: number;
}

/**
 * Bir karede kaç sabit adım atılacağını hesaplar ve durumu YERİNDE günceller (bellek ayırmaz).
 * EN_COK_ADIM'a varılırsa kalan süre atılır (yalnız bir adımdan küçük kısım kalır), böylece yavaş bir
 * makine sonsuz yetişme sarmalına girmez.
 */
export function adimPlanla(d: AdimDurumu, gercekDt: number): AdimDurumu {
  const dt = Math.min(Math.max(gercekDt, 0), EN_BUYUK_DT);
  d.dt = dt;
  d.biriken += dt;
  // Kayan nokta birikimi 1/60'ı 0,0166666…7 ya da …5 yapabilir; çok küçük pay tanınır
  let adim = Math.floor((d.biriken + 1e-9) / ADIM);
  if (adim > EN_COK_ADIM) adim = EN_COK_ADIM;
  d.biriken -= adim * ADIM;
  if (d.biriken < 0) d.biriken = 0;
  if (d.biriken >= ADIM) d.biriken %= ADIM;
  d.adim = adim;
  return d;
}

/** Test kipinde saat sabittir: her karede tam bir adım, biriken 0 (MIMARI.md §6.9). */
export function sabitSaatAdimi(d: AdimDurumu): AdimDurumu {
  d.dt = ADIM;
  d.biriken = 0;
  d.adim = 1;
  return d;
}

export interface KareZamanlayici {
  /** Kare çizilsin mi? Çizilecekse son çizim zamanını günceller. simdi: RAF zaman damgası (ms) */
  cizilsinMi(simdi: number): boolean;
  /** Girdi ya da hareket oldu (ms) */
  etkinlik(simdi: number): void;
  /** Şu anki hedef kare hızı; 0 = sınırsız (ekran hızı) */
  hedefFps(simdi: number): number;
}

/**
 * kareSiniri: kademenin sınırı (0 = sınırsız). dokunmatik: pointer: coarse.
 * Hedef = en küçüğü: kareSiniri, dokunmatikte 30, 10 s boşta kalınca 15.
 */
export function kareZamanlayiciKur(s: { kareSiniri: number; dokunmatik: boolean; seyreltme?: boolean }): KareZamanlayici {
  let sonCizim = -Infinity;
  let sonEtkinlik = -Infinity;
  const seyreltme = s.seyreltme ?? true;

  function hedefFps(simdi: number): number {
    let fps = s.kareSiniri > 0 ? s.kareSiniri : Infinity;
    if (s.dokunmatik && DOKUNMATIK_FPS < fps) fps = DOKUNMATIK_FPS;
    if (seyreltme && simdi - sonEtkinlik >= BOSTA_SURE_MS && BOSTA_FPS < fps) fps = BOSTA_FPS;
    return Number.isFinite(fps) ? fps : 0;
  }

  return {
    hedefFps,
    etkinlik(simdi) {
      sonEtkinlik = simdi;
    },
    cizilsinMi(simdi) {
      if (sonEtkinlik === -Infinity) sonEtkinlik = simdi;
      const fps = hedefFps(simdi);
      if (fps === 0) {
        sonCizim = simdi;
        return true;
      }
      const aralik = 1000 / fps;
      // RAF zaman damgaları titrer; 60 Hz ekranda 30 fps için her ikinci kare çizilsin diye 2 ms pay
      if (simdi - sonCizim < aralik - 2) return false;
      // Kaymayı önle: geride kalınmadıysa ideal zamana hizala
      sonCizim = simdi - sonCizim < aralik * 2 ? Math.max(sonCizim + aralik, simdi - aralik) : simdi;
      return true;
    },
  };
}

/** Duraklatma denetimi. visibilitychange'i cekirdek/guc.ts bağlar ('gizli'). */
export function donguDenetimiKur(): DonguDenetimi & { readonly nedenler: ReadonlySet<DuraklamaNedeni> } {
  const nedenler = new Set<DuraklamaNedeni>();
  return {
    duraklat: (n) => void nedenler.add(n),
    surdur: (n) => void nedenler.delete(n),
    get durakli() {
      return nedenler.size > 0;
    },
    nedenler,
  };
}

/** Bir duraklama nedeni mi? (test kancası dışarıdan metin alır) */
export function duraklamaNedeniMi(s: unknown): s is DuraklamaNedeni {
  return s === 'gizli' || s === 'menu';
}
