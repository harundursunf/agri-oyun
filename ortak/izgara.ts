// Küresel karo ızgarası, karo adresi ve köşesi, yerel (sahne) ↔ UTM ve yön ↔ three dönüşümü
// (MIMARI.md §4.1, §4.2, §5.4). Saf kod: three, DOM ve node:* içe aktarmaz.
//
// Çerçeveler:
//   UTM 38N: e doğu, n kuzey, h yükseklik (m), float64. Kalıcı her şey bu çerçevede.
//   Yerel:   x = e − E0, y = h − H0, z = −(n − N0). +x doğu, +y yukarı, +z güney; kuzey −z.
//   Yön:     ızgara kuzeyinden saat yönünde, radyan. glTF modelleri +z'ye baktığı için
//            rotation.y = π − yon. Bu dönüşüm yalnız burada durur; paketler formülü kendileri yazmaz.
//
// S0'dan sonra DONAR (MIMARI.md §11.4): değişiklik yalnız ekleme olarak, bütünleştirmede.

import { IZGARA, type CarpismaParcasi, type KaroAdresi, type UtmNokta } from './sozlesme.ts';

/** z seviyesindeki karonun kenarı (m): 245.760 / 2^z */
export function kenar(z: number): number {
  return IZGARA.kokBoyut / 2 ** z;
}

/** Veri karosunun örnek aralığı (m): kenar(z) / 256. z=5'te 30 m. */
export function veriAraligi(z: number): number {
  return kenar(z) / IZGARA.hucre;
}

/** Bir veri karosundaki örnek sayısı (bir kenarda): 256 + 1 + 2·1 = 259 */
export const KARO_ORNEK = IZGARA.hucre + 1 + 2 * IZGARA.onluk;

/** Çizim düğümünün köşe aralığı (m): kenar(z) / dugumHucre */
export function dugumAraligi(z: number, dugumHucre: number): number {
  return kenar(z) / dugumHucre;
}

/** 'z/x/y' */
export function karoAnahtari(a: Readonly<KaroAdresi>): string {
  return `${a.z}/${a.x}/${a.y}`;
}

export function anahtardanAdres(anahtar: string): KaroAdresi {
  const p = anahtar.split('/').map(Number);
  if (p.length !== 3 || p.some((s) => !Number.isInteger(s))) throw new Error(`geçersiz karo anahtarı: ${anahtar}`);
  return { z: p[0], x: p[1], y: p[2] };
}

/** Karonun güneybatı köşesi (UTM) */
export function karoKosesi(a: Readonly<KaroAdresi>): { e: number; n: number } {
  const k = kenar(a.z);
  return { e: IZGARA.kokE + a.x * k, n: IZGARA.kokN + a.y * k };
}

/** Karonun merkezi (UTM) */
export function karoMerkezi(a: Readonly<KaroAdresi>): { e: number; n: number } {
  const k = kenar(a.z);
  const c = karoKosesi(a);
  return { e: c.e + k / 2, n: c.n + k / 2 };
}

/** Noktayı içeren z seviyesindeki karo. Yarı açık aralık [köşe, köşe + kenar): tam kenardaki nokta
 *  doğudaki ya da kuzeydeki karoya düşer. */
export function noktaninKarosu(e: number, n: number, z: number): KaroAdresi {
  const k = kenar(z);
  return { z, x: Math.floor((e - IZGARA.kokE) / k), y: Math.floor((n - IZGARA.kokN) / k) };
}

/** Bir üst seviyedeki karo */
export function ustKaro(a: Readonly<KaroAdresi>): KaroAdresi {
  if (a.z <= 0) throw new Error('kök karonun üstü yok');
  return { z: a.z - 1, x: Math.floor(a.x / 2), y: Math.floor(a.y / 2) };
}

/** Dört çocuk: güneybatı, güneydoğu, kuzeybatı, kuzeydoğu */
export function cocukKarolar(a: Readonly<KaroAdresi>): [KaroAdresi, KaroAdresi, KaroAdresi, KaroAdresi] {
  const z = a.z + 1, x = a.x * 2, y = a.y * 2;
  return [{ z, x, y }, { z, x: x + 1, y }, { z, x, y: y + 1 }, { z, x: x + 1, y: y + 1 }];
}

/**
 * Veri karosundaki (i, j) örneğinin UTM konumu (MIMARI.md §5.4). i batıdan doğuya, j güneyden kuzeye;
 * 0 ve 258 önlük örnekleridir: E = kokE + x·kenar + (i − 1)·aralık.
 */
export function ornekKonumu(a: Readonly<KaroAdresi>, i: number, j: number): { e: number; n: number } {
  const c = karoKosesi(a);
  const d = veriAraligi(a.z);
  return { e: c.e + (i - IZGARA.onluk) * d, n: c.n + (j - IZGARA.onluk) * d };
}

/** Örnek dizisinde indis: [(i + j·n)·kanal + k] */
export function ornekIndisi(i: number, j: number, n: number = KARO_ORNEK, kanal = 1, k = 0): number {
  return (i + j * n) * kanal + k;
}

// ---------------------------------------------------------------------------
// Yerel (sahne) ↔ UTM. Hedef nesneler three'den bağımsız tutulur: { x, y, z } yazılabilir her şey.
// ---------------------------------------------------------------------------

export interface Xyz { x: number; y: number; z: number }

/** UTM → yerel. hedef verilirse ona yazar (three Vector3 olabilir). */
export function utmdenYerele<T extends Xyz>(p: Readonly<UtmNokta>, orijin: Readonly<UtmNokta>, hedef: T): T {
  hedef.x = p.e - orijin.e;
  hedef.y = p.h - orijin.h;
  hedef.z = -(p.n - orijin.n);
  return hedef;
}

/** Yerel → UTM */
export function yereldenUtme(v: Readonly<Xyz>, orijin: Readonly<UtmNokta>): UtmNokta {
  return { e: orijin.e + v.x, n: orijin.n - v.z, h: orijin.h + v.y };
}

// ---------------------------------------------------------------------------
// Yön
// ---------------------------------------------------------------------------

/** Yön (ızgara kuzeyinden saat yönünde) → three rotation.y. glTF modelleri +z'ye bakar. */
export function yonSahneDonusu(yon: number): number {
  return Math.PI - yon;
}

/** three rotation.y → yön, [0, 2π) aralığına indirgenmiş */
export function sahneDonusundenYon(donusY: number): number {
  return yonuIndirge(Math.PI - donusY);
}

/** Açıyı [0, 2π) aralığına indirger */
export function yonuIndirge(yon: number): number {
  const t = 2 * Math.PI;
  const r = yon % t;
  return r < 0 ? r + t : r;
}

/** Yönün yerel yatay birim vektörü: yon 0 → kuzey (0, 0, −1), π/2 → doğu (1, 0, 0) */
export function yonVektoru(yon: number): { x: number; z: number } {
  return { x: Math.sin(yon), z: -Math.cos(yon) };
}

/** Yerel yatay vektörün yönü (vektör sıfırsa 0) */
export function vektordenYon(x: number, z: number): number {
  if (x === 0 && z === 0) return 0;
  return yonuIndirge(Math.atan2(x, -z));
}

/** İki UTM noktası arasındaki ızgara azimutu (yön) */
export function azimut(a: { e: number; n: number }, b: { e: number; n: number }): number {
  return vektordenYon(b.e - a.e, -(b.n - a.n));
}

// ---------------------------------------------------------------------------
// Hücre üçgenleri (HUCRE_KOSEGENI = 'GB-KD'). Çizim, fizik ve yukseklik() aynı formülü kullanır.
// ---------------------------------------------------------------------------

/**
 * Bir hücrenin içindeki yükseklik. Hücre güneybatı → kuzeydoğu köşegeniyle iki üçgene bölünür.
 * u doğuya, v kuzeye, ikisi de [0, 1]. u ≥ v: GB-GD-KD üçgeni; u < v: GB-KD-KB üçgeni.
 */
export function kosegenliYukseklik(hGB: number, hGD: number, hKB: number, hKD: number, u: number, v: number): number {
  return u >= v
    ? hGB + u * (hGD - hGB) + v * (hKD - hGD)
    : hGB + v * (hKB - hGB) + u * (hKD - hKB);
}

/** Çarpışma parçasının (e, n) noktasındaki yüksekliği (UTM h, m); nokta parçanın dışındaysa null. */
export function parcaYuksekligi(p: Readonly<CarpismaParcasi>, e: number, n: number): number | null {
  const fx = (e - p.koseE) / p.aralik;
  const fy = (n - p.koseN) / p.aralik;
  const hucre = p.n - 1;
  if (!(fx >= 0 && fy >= 0 && fx <= hucre && fy <= hucre)) return null;
  const i = Math.min(Math.floor(fx), hucre - 1);
  const j = Math.min(Math.floor(fy), hucre - 1);
  const y = p.yukseklik;
  const k = i + j * p.n;
  return p.tabanH + kosegenliYukseklik(y[k], y[k + 1], y[k + p.n], y[k + p.n + 1], fx - i, fy - j);
}
