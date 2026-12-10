// UTM ızgarasındaki rasterler (MIMARI.md §5.3 adım 3 ve 6): ana raster, [1 2 1] piramit, karo kesme.
//
// Raster düzeni karo düzeniyle aynıdır: veri[i + j·genislik]; i batıdan doğuya, j GÜNEYDEN kuzeye.
// (i, j) örneğinin konumu: e = e0 + i·aralik, n = n0 + j·aralik.
//
// Yükseklik rasterleri tam sayı birimdedir (Uint16, 1 birim = 0,1 m; .karo ölçeğiyle aynı). Piramit bu
// birimlerle hesaplanır, böylece denetim aynı sonucu karolardan birebir yeniden üretebilir.

import { KARO_ORNEK, karoKosesi, veriAraligi } from '../../ortak/izgara.ts';
import { IZGARA, type KaroAdresi } from '../../ortak/sozlesme.ts';
import { cografiye } from '../../ortak/utm.ts';
import { catmullRomAgirliklari } from './dem.ts';

/** .karo yükseklik ölçeği: h = birim · 0,1 m (MIMARI.md §5.4) */
export const YUKS_OLCEK = 0.1;
export const BIRIM_EN_BUYUK = 65535;

export interface Raster<T extends Uint16Array | Float32Array = Uint16Array> {
  e0: number;
  n0: number;
  aralik: number;
  genislik: number;
  yukseklik: number;
  veri: T;
}

/** Metre → tam sayı birim (0,1 m). Aralık dışı değer hata verir. */
export function birime(h: number): number {
  const b = Math.round(h / YUKS_OLCEK);
  if (!(b >= 0 && b <= BIRIM_EN_BUYUK)) throw new Error(`yükseklik u16 aralığı dışında: ${h} m`);
  return b;
}

/** Bir noktanın yüksekliğini veren fonksiyon (m); coğrafi koordinatla */
export type CografiOrnekleyici = (boylam: number, enlem: number) => number;

export interface UtmKutu { eMin: number; eMax: number; nMin: number; nMax: number }

/**
 * Ana raster: kutuyu `pay` örnek taşarak kaplayan UTM ızgarası. Her örnek için ters Krüger dönüşümü
 * (ortak/utm.ts) yapılır ve DEM'den örnek alınır. Kutu kenarları aralığın katı olmalı.
 */
export function anaRasterKur(ornekle: CografiOrnekleyici, kutu: Readonly<UtmKutu>, aralik: number, pay: number): Raster {
  const genislik = Math.round((kutu.eMax - kutu.eMin) / aralik) + 1 + 2 * pay;
  const yukseklik = Math.round((kutu.nMax - kutu.nMin) / aralik) + 1 + 2 * pay;
  const e0 = kutu.eMin - pay * aralik;
  const n0 = kutu.nMin - pay * aralik;
  const veri = new Uint16Array(genislik * yukseklik);
  for (let j = 0; j < yukseklik; j++) {
    const n = n0 + j * aralik;
    const o = j * genislik;
    for (let i = 0; i < genislik; i++) {
      const c = cografiye(e0 + i * aralik, n);
      veri[o + i] = birime(ornekle(c.boylam, c.enlem));
    }
  }
  return { e0, n0, aralik, genislik, yukseklik, veri };
}

/** Bir eksende [1 2 1] süzgecin ve yarıya indirmenin giriş indisleri: çıktı k ↔ giriş bas + 2k */
function yariyaIndirEkseni(k0: number, adet: number, aralik: number, kok: number): { bas: number; cikisAdet: number } {
  // Çıkış örnekleri kok'tan 2·aralik katlarında durur; süzgeç için iki komşu da gerekir (bas ≥ 1)
  const ilk = k0; // giriş 0. örneğin konumu
  let bas = 1;
  while (bas < adet && (Math.round((ilk + bas * aralik - kok) / aralik) % 2 + 2) % 2 !== 0) bas++;
  const cikisAdet = Math.floor((adet - 2 - bas) / 2) + 1;
  return { bas, cikisAdet };
}

/**
 * [1 2 1]/4 ayrılabilir süzgeç ve yarıya indirme (MIMARI.md §5.3 adım 6). Çıkış örnekleri ızgara
 * kökünden (kokE, kokN) 2·aralik katlarındadır; kenarda süzgeci eksik kalan örnekler atılır.
 * Sonuç tam sayı birime yuvarlanır: round(Σ wᵢ·wⱼ·v / 16).
 */
export function yariyaIndir(r: Readonly<Raster>, kokE: number = IZGARA.kokE, kokN: number = IZGARA.kokN): Raster {
  const x = yariyaIndirEkseni(r.e0, r.genislik, r.aralik, kokE);
  const y = yariyaIndirEkseni(r.n0, r.yukseklik, r.aralik, kokN);
  if (x.cikisAdet < 1 || y.cikisAdet < 1) throw new Error('raster yarıya indirilemeyecek kadar küçük');
  const g = r.genislik;
  const v = r.veri;
  const cikis = new Uint16Array(x.cikisAdet * y.cikisAdet);
  for (let k = 0; k < y.cikisAdet; k++) {
    const jy = y.bas + 2 * k;
    for (let m = 0; m < x.cikisAdet; m++) {
      const ix = x.bas + 2 * m;
      let t = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const wy = dj === 0 ? 2 : 1;
        const o = (jy + dj) * g + ix;
        t += wy * (v[o - 1] + 2 * v[o] + v[o + 1]);
      }
      cikis[m + k * x.cikisAdet] = Math.round(t / 16);
    }
  }
  return {
    e0: r.e0 + x.bas * r.aralik,
    n0: r.n0 + y.bas * r.aralik,
    aralik: 2 * r.aralik,
    genislik: x.cikisAdet,
    yukseklik: y.cikisAdet,
    veri: cikis,
  };
}

/** Rasterde (e, n) konumunun tam indisi; ızgaraya oturmuyorsa ya da dışarıdaysa null */
export function rasterIndisi(r: Readonly<Raster<Uint16Array | Float32Array>>, e: number, n: number): { i: number; j: number } | null {
  const fi = (e - r.e0) / r.aralik;
  const fj = (n - r.n0) / r.aralik;
  const i = Math.round(fi);
  const j = Math.round(fj);
  if (Math.abs(fi - i) > 1e-6 || Math.abs(fj - j) > 1e-6) return null;
  if (i < 0 || j < 0 || i >= r.genislik || j >= r.yukseklik) return null;
  return { i, j };
}

/** Karonun 259² örneğini aynı aralıklı rasterden keser. Raster karoyu (önlük dahil) kaplamalı. */
export function karoKes(r: Readonly<Raster>, a: Readonly<KaroAdresi>): Uint16Array {
  const d = veriAraligi(a.z);
  if (Math.abs(d - r.aralik) > 1e-9) throw new Error(`karo ${a.z}/${a.x}/${a.y}: aralık ${d}, raster ${r.aralik}`);
  const k = karoKosesi(a);
  const bas = rasterIndisi(r, k.e - IZGARA.onluk * d, k.n - IZGARA.onluk * d);
  const n = KARO_ORNEK;
  if (!bas || bas.i + n > r.genislik || bas.j + n > r.yukseklik) throw new Error(`karo ${a.z}/${a.x}/${a.y} rasterin dışında`);
  const cikis = new Uint16Array(n * n);
  for (let j = 0; j < n; j++) {
    const o = (bas.j + j) * r.genislik + bas.i;
    cikis.set(r.veri.subarray(o, o + n), j * n);
  }
  return cikis;
}

const _wx = new Float64Array(4);
const _wy = new Float64Array(4);

/**
 * Rasterden bikübik (Catmull-Rom) örnek, birim cinsinden (kesirli). Kenarda kenetlenir.
 * P4'ün çalışma zamanındaki büyütmesiyle (arazi/ornekle.ts) aynı çekirdek.
 */
export function rasterBikubik(r: Readonly<Raster<Uint16Array | Float32Array>>, e: number, n: number): number {
  const fi = (e - r.e0) / r.aralik;
  const fj = (n - r.n0) / r.aralik;
  const i = Math.floor(fi);
  const j = Math.floor(fj);
  catmullRomAgirliklari(fi - i, _wx);
  catmullRomAgirliklari(fj - j, _wy);
  const g = r.genislik;
  const h = r.yukseklik;
  let t = 0;
  for (let b = 0; b < 4; b++) {
    let jj = j - 1 + b;
    jj = jj < 0 ? 0 : jj >= h ? h - 1 : jj;
    let s = 0;
    for (let a = 0; a < 4; a++) {
      let ii = i - 1 + a;
      ii = ii < 0 ? 0 : ii >= g ? g - 1 : ii;
      s += _wx[a] * r.veri[jj * g + ii];
    }
    t += _wy[b] * s;
  }
  return t;
}

/** Rasterden bilineer örnek (birim, kesirli); kenarda kenetlenir */
export function rasterBilineer(r: Readonly<Raster<Uint16Array | Float32Array>>, e: number, n: number): number {
  const fi = (e - r.e0) / r.aralik;
  const fj = (n - r.n0) / r.aralik;
  let i = Math.floor(fi);
  let j = Math.floor(fj);
  i = i < 0 ? 0 : i > r.genislik - 2 ? r.genislik - 2 : i;
  j = j < 0 ? 0 : j > r.yukseklik - 2 ? r.yukseklik - 2 : j;
  const tx = Math.min(1, Math.max(0, fi - i));
  const ty = Math.min(1, Math.max(0, fj - j));
  const g = r.genislik;
  const v = r.veri;
  const o = j * g + i;
  return (v[o] * (1 - tx) + v[o + 1] * tx) * (1 - ty) + (v[o + g] * (1 - tx) + v[o + g + 1] * tx) * ty;
}

/** Karo örnek dizisinin (259²) bilineer değeri; (fi, fj) örnek koordinatı */
export function karoBilineer(v: ArrayLike<number>, n: number, fi: number, fj: number): number {
  let i = Math.floor(fi);
  let j = Math.floor(fj);
  i = i < 0 ? 0 : i > n - 2 ? n - 2 : i;
  j = j < 0 ? 0 : j > n - 2 ? n - 2 : j;
  const tx = fi - i;
  const ty = fj - j;
  const o = j * n + i;
  return (v[o] * (1 - tx) + v[o + 1] * tx) * (1 - ty) + (v[o + n] * (1 - tx) + v[o + n + 1] * tx) * ty;
}
