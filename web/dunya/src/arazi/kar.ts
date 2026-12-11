// Kar kuralı (MIMARI.md §5.5): kar bir örtü kanalı değil, gölgelendiricinin uyguladığı bir kuraldır.
// Kural: h > altSinir − kuzeyFark·(kuzeye bakış) ve eğim < enDikEgim; sınırlarda yumuşak geçiş.
// Aynı formül malzeme gölgelendiricisinde (malzeme.ts, GLSL) ve sentetik renk üreticisinde (JS) kullanılır;
// P3 kalibrasyonunda da bu işlev kullanılabilir (karAgirligi).
// Saf kod.

import type { KarKurali } from '../../../../ortak/sozlesme.ts';

/**
 * ortu/liste.json'da kural yoksa kullanılan değerler. HEPSİ [tahmin]: P3 bunları zirvenin 8 × 8 km çevresinde
 * WorldCover 70 (kar ve buz) maskesine göre kalibre eder (uretim.parametre.kar). Yaz öğlesi varsayıldı (§15-6).
 */
export const VARSAYILAN_KAR: Readonly<KarKurali> = {
  altSinirM: 4_200,
  kuzeyFarkM: 250,
  enDikEgimDerece: 45,
  gecisM: 200,
};

/** Dik yamaçta karın tutunmadığı eğim geçişinin yarı genişliği (derece) [tahmin] */
export const KAR_EGIM_GECISI = 5;

export function yumusakBasamak(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Kar ağırlığı 0..1. kuzeyBileseni: yüzey normalinin yatay bileşeninin kuzeye bakan payı (−1 güney, 1 kuzey;
 * düz zeminde 0). Kuzeye bakan yamaçlarda kar sınırı kuzeyFarkM kadar iner.
 */
export function karAgirligi(k: Readonly<KarKurali>, h: number, egimDerece: number, kuzeyBileseni: number): number {
  const esik = k.altSinirM - k.kuzeyFarkM * kuzeyBileseni;
  const yukseklikPayi = yumusakBasamak(esik - k.gecisM / 2, esik + k.gecisM / 2, h);
  const egimPayi = 1 - yumusakBasamak(k.enDikEgimDerece - KAR_EGIM_GECISI, k.enDikEgimDerece + KAR_EGIM_GECISI, egimDerece);
  return yukseklikPayi * egimPayi;
}

/** Normal (yerel sahne ekseni: x doğu, y yukarı, z güney) → kuzeye bakış payı; düz zeminde 0'a yumuşar */
export function kuzeyBileseni(nx: number, ny: number, nz: number): number {
  void ny;
  return -nz / Math.sqrt(nx * nx + nz * nz + 0.01);
}

/** Bilinmeyen biçimdeki bir nesneden KarKurali çıkarır (ortu/liste.json → uretim.parametre.kar); yoksa null */
export function karKuraliOku(x: unknown): KarKurali | null {
  const k = x as Partial<Record<keyof KarKurali, unknown>> | null;
  if (!k || typeof k !== 'object') return null;
  const s = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const a = s(k.altSinirM), b = s(k.kuzeyFarkM), c = s(k.enDikEgimDerece), d = s(k.gecisM);
  if (a === null || b === null || c === null || d === null) return null;
  return { altSinirM: a, kuzeyFarkM: b, enDikEgimDerece: c, gecisM: d };
}
