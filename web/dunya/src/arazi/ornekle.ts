// Yükseklik karosundan bikübik (Catmull-Rom) örnekleme ve en derin veri karosunun seçimi (MIMARI.md §5.4, §6.5).
// Saf kod: three, DOM ve node:* içe aktarmaz; işçide, ana iş parçacığında ve Node testlerinde aynı kod çalışır.
//
// Karo 259 × 259 örnektir: 257 paylaşılan kenarlı iç örnek ve her yanda 1 önlük. Örnek (i, j) şu noktadadır:
//   E = kokE + x·kenar + (i − 1)·aralık,  N = kokN + y·kenar + (j − 1)·aralık
// Catmull-Rom için hücrenin iki yanında birer örnek daha gerekir; önlük bu yüzden var. Karonun alanı
// (i, j ∈ [1, 257]) önlüğe taşmadan örneklenebilir. Komşu karoların ortak örnekleri birebir eşit olduğundan
// (önlük = komşunun iç örneği) karo kenarının iki yanında değer de birinci türev de aynı çıkar.

import { IZGARA, type Karo, type KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { karoKosesi, veriAraligi } from '../../../../ortak/izgara.ts';

/** Bir noktadaki yükseklik (m) ve yatay türevleri (m/m): dh/dE doğuya, dh/dN kuzeye */
export interface YukseklikOrnegi { h: number; dE: number; dN: number }

const ONLUK = IZGARA.onluk;
const SON_HUCRE = IZGARA.hucre; // 256: i ∈ [1, 256] hücre başı

/** Catmull-Rom değeri, t ∈ [0, 1], p1–p2 arası */
export function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

/** Catmull-Rom'un t'ye göre türevi */
export function catmullRomTurev(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * (p2 - p0 + 2 * t * (2 * p0 - 5 * p1 + 4 * p2 - p3) + 3 * t * t * (3 * (p1 - p2) + p3 - p0));
}

/**
 * Karo içindeki kesirli örnek konumu → (hücre, t). Karonun alanı [1, 257]; kenarda t = 1 olacak biçimde
 * son hücreye kenetlenir, böylece hücrenin sağındaki ikinci örnek (i + 2 ≤ 258) önlükte kalır.
 * Kayan nokta payı: alanın 1e-9 hücre dışına kadar kabul edilir.
 */
function hucreBul(f: number): { i: number; t: number } | null {
  if (!(f >= ONLUK - 1e-9 && f <= ONLUK + SON_HUCRE + 1e-9)) return null;
  let i = Math.floor(f);
  if (i < ONLUK) i = ONLUK;
  if (i > SON_HUCRE) i = SON_HUCRE;
  let t = f - i;
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  return { i, t };
}

/** Karo örnek dizisinin metre değeri */
function deger(k: Readonly<Karo>, i: number, j: number): number {
  return k.ofset + k.veri[i + j * k.n] * k.olcek;
}

/**
 * (e, n) noktasında bikübik yükseklik ve türev. Nokta karonun alanının dışındaysa null.
 * cikti verilirse ona yazılır (döngüde bellek ayırmamak için).
 */
export function karoOrnekle(k: Readonly<Karo>, e: number, n: number, cikti?: YukseklikOrnegi): YukseklikOrnegi | null {
  const c = karoKosesi(k.adres);
  const d = veriAraligi(k.adres.z);
  const hx = hucreBul((e - c.e) / d + ONLUK);
  const hy = hucreBul((n - c.n) / d + ONLUK);
  if (!hx || !hy) return null;
  const sonuc = cikti ?? { h: 0, dE: 0, dN: 0 };
  ornekleHucre(k, hx.i, hx.t, hy.i, hy.t, d, sonuc);
  return sonuc;
}

/** Satır değerleri için geçici dizi (işçi tek iş parçacıklı; yeniden kullanılır) */
const satir = new Float64Array(4);
const satirTurev = new Float64Array(4);

/** Hücre (i, j) içinde (tx, ty) noktası; d: örnek aralığı (m) */
export function ornekleHucre(k: Readonly<Karo>, i: number, tx: number, j: number, ty: number, d: number, cikti: YukseklikOrnegi): void {
  for (let s = 0; s < 4; s++) {
    const jj = j - 1 + s;
    const p0 = deger(k, i - 1, jj);
    const p1 = deger(k, i, jj);
    const p2 = deger(k, i + 1, jj);
    const p3 = deger(k, i + 2, jj);
    satir[s] = catmullRom(p0, p1, p2, p3, tx);
    satirTurev[s] = catmullRomTurev(p0, p1, p2, p3, tx);
  }
  cikti.h = catmullRom(satir[0], satir[1], satir[2], satir[3], ty);
  cikti.dE = catmullRom(satirTurev[0], satirTurev[1], satirTurev[2], satirTurev[3], ty) / d;
  cikti.dN = catmullRomTurev(satir[0], satir[1], satir[2], satir[3], ty) / d;
}

/** z = 10 için x, y < 1024: sayısal anahtar (dize ayırmadan harita araması) */
export function sayiAnahtari(z: number, x: number, y: number): number {
  return (z * 1024 + x) * 1024 + y;
}

/** Mevcut karoların kümesi (liste.json'dan): sayısal anahtarlar */
export interface KaroKumesi {
  has(anahtar: number): boolean;
}

/**
 * Düğümü (ya da karoyu) kapsayan en derin mevcut veri karosu: z = min(adres.z, enCokZ) seviyesinden aşağı
 * doğru aranır. Yoksa null.
 */
export function enDerinKaro(adres: Readonly<KaroAdresi>, kume: KaroKumesi, enCokZ: number = IZGARA.enDerinVeriZ): KaroAdresi | null {
  for (let z = Math.min(adres.z, enCokZ); z >= 0; z--) {
    const fark = adres.z - z;
    const x = Math.floor(adres.x / 2 ** fark);
    const y = Math.floor(adres.y / 2 ** fark);
    if (kume.has(sayiAnahtari(z, x, y))) return { z, x, y };
  }
  return null;
}
