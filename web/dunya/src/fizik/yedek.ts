// Rapier yüklenene kadarki yedek fizik (MIMARI.md §6.7: "O ana kadar oyuncu zemine kenetlenir").
// Arazinin verdiği çarpışma parçalarının üçgenlerinden (GB-KD, ortak/izgara.ts) zemin yüksekliği okunur;
// eğim sınırı, basamak ve yapı çarpışması yoktur. Saf kod (three'siz): Node testleri de kullanır.

import { parcaYuksekligi } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { Xyz } from './yukseklikAlani.ts';

/** Yerel (x, z)'deki zemin yüksekliği (yerel y); parça yoksa null */
export function yedekZemin(parcalar: Iterable<Readonly<CarpismaParcasi>>, orijin: Readonly<UtmNokta>, x: number, z: number): number | null {
  const e = orijin.e + x;
  const n = orijin.n - z;
  for (const p of parcalar) {
    const h = parcaYuksekligi(p, e, n);
    if (h !== null) return h - orijin.h;
  }
  return null;
}

/**
 * Zemine karşı ışın: 0,5 m adımlarla ilerler, kesişince ikiye bölerek daraltır. Yalnız araziyi görür.
 * Dönen değer: { mesafe, nokta, normal } yerel; kesişme yoksa null.
 */
export function yedekIsin(
  zemin: (x: number, z: number) => number | null,
  bas: Readonly<Xyz>, yon: Readonly<Xyz>, enCok: number,
): { mesafe: number; nokta: Xyz; normal: Xyz } | null {
  const u = Math.hypot(yon.x, yon.y, yon.z);
  if (!(u > 0) || !(enCok > 0)) return null;
  const dx = yon.x / u;
  const dy = yon.y / u;
  const dz = yon.z / u;
  const ustte = (t: number) => {
    const h = zemin(bas.x + dx * t, bas.z + dz * t);
    return h === null || bas.y + dy * t > h;
  };
  if (!ustte(0)) return { mesafe: 0, nokta: { x: bas.x, y: bas.y, z: bas.z }, normal: { x: 0, y: 1, z: 0 } };
  const ADIM = 0.5;
  let onceki = 0;
  for (let t = ADIM; onceki < enCok; t += ADIM) {
    const tt = Math.min(t, enCok);
    if (!ustte(tt)) {
      let a = onceki;
      let c = tt;
      for (let k = 0; k < 24; k++) {
        const m = (a + c) / 2;
        if (ustte(m)) a = m;
        else c = m;
      }
      const nokta = { x: bas.x + dx * c, y: bas.y + dy * c, z: bas.z + dz * c };
      const h0 = zemin(nokta.x, nokta.z) ?? nokta.y;
      const hx = (zemin(nokta.x + 0.25, nokta.z) ?? h0) - h0;
      const hz = (zemin(nokta.x, nokta.z + 0.25) ?? h0) - h0;
      const nx = -hx / 0.25;
      const nz = -hz / 0.25;
      const l = Math.hypot(nx, 1, nz);
      return { mesafe: c, nokta, normal: { x: nx / l, y: 1 / l, z: nz / l } };
    }
    onceki = tt;
  }
  return null;
}
