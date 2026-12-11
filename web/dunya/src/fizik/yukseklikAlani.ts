// CarpismaParcasi → Rapier yükseklik alanı verisi (MIMARI.md §6.7). Saf kod: Rapier ve three içe aktarmaz;
// Node testleri aynı eşlemeyi kullanır.
//
// Rapier (parry) yükseklik alanı:
//   - yükseklikler (satır, sütun) matrisi, SÜTUN ÖNCELİKLİ: h[satir + sutun·n];
//   - satır yerel +z'ye (güneye), sütun yerel +x'e (doğuya) ilerler; alan merkezi gövde konumundadır,
//     kenarları olcek.x × olcek.z;
//   - her hücre (x0, z1)–(x1, z0) köşegeniyle iki üçgene bölünür [ölçüldü, rapier3d-compat 0.21.0,
//     fizik.test.ts sabitler]. Yerelde z1 güney, z0 kuzey olduğundan bu köşegen güneybatı → kuzeydoğu'dur:
//     HUCRE_KOSEGENI = 'GB-KD' dönüşsüz sağlanır.
// Parça dizisi [i + j·n]: i doğuya, j kuzeye. Buna göre satir = n − 1 − j, sutun = i.

import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';

/**
 * Gövde konumlarının nicemleme adımı (m): 2^-10 ≈ 1 mm. |x| < 2^14 m iken 2^-10'un katları float32'de tam
 * gösterilir; orijin tamsayı metrelerle kaydığı için (kayanOrijin.ts) Rapier'deki statik gövde konumları
 * kaydırmada hiç yuvarlanmaz ve UTM konumları birebir korunur.
 */
export const KONUM_ADIMI = 1 / 1024;

export function nicemle(x: number): number {
  return Math.round(x / KONUM_ADIMI) * KONUM_ADIMI;
}

export interface Xyz { x: number; y: number; z: number }

export interface YukseklikAlaniVerisi {
  /** Bir kenardaki hücre sayısı (n − 1); Rapier'e nrows = ncols = hucre verilir */
  hucre: number;
  /** n·n, sütun öncelikli; değerler gövde konumunun y'sine göre (m) */
  yukseklik: Float32Array;
  /** Alanın yerel x ve z kenarları (m); y ölçeği 1 */
  olcek: Xyz;
  /** Alan merkezinin yerel konumu, KONUM_ADIMI'na nicemlenmiş */
  konum: Xyz;
}

/** Parçanın yerel çerçevedeki yükseklik alanı. tabanH'nin nicemleme artığı yüksekliklere eklenir. */
export function yukseklikAlani(p: Readonly<CarpismaParcasi>, orijin: Readonly<UtmNokta>): YukseklikAlaniVerisi {
  const n = p.n;
  if (!(n >= 2) || p.yukseklik.length !== n * n) throw new Error(`geçersiz çarpışma parçası ${p.anahtar}: n=${n}`);
  const hucre = n - 1;
  const kenar = hucre * p.aralik;
  const x = nicemle(p.koseE + kenar / 2 - orijin.e);
  const z = nicemle(-(p.koseN + kenar / 2 - orijin.n));
  const yTam = p.tabanH - orijin.h;
  const y = nicemle(yTam);
  const artik = yTam - y;
  const h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const satir = n - 1 - j;
    for (let i = 0; i < n; i++) h[satir + i * n] = p.yukseklik[i + j * n] + artik;
  }
  return { hucre, yukseklik: h, olcek: { x: kenar, y: 1, z: kenar }, konum: { x, y, z } };
}

/** (e, n) parçanın yatay kapsamında mı (kenarlar dahil)? */
export function parcaIcinde(p: Readonly<CarpismaParcasi>, e: number, n: number): boolean {
  const kenar = (p.n - 1) * p.aralik;
  return e >= p.koseE && e <= p.koseE + kenar && n >= p.koseN && n <= p.koseN + kenar;
}
