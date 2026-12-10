// Arazi düzeltmeleri (MIMARI.md §5.3 adım 5): saray platformu ve saray yolu yatağı.
//
// Her düzeltme, UTM düzleminde sürekli tanımlı bir "hedef yükseklik + ağırlık" alanıdır; karo örnekleri
// bu alanın örnek noktalarındaki değeridir. Ağırlık 1 iken hedef, 0 iken taban yükseklik kalır; arada
// yumuşak basamak (smoothstep). Düzeltmeler sırayla uygulanır: h ← h + w·(hedef − h).
//
// Saf hesap: dosya okumaz; bu yüzden birim testi kolay (duzeltme.test.ts).

import type { UtmXY } from './osm.ts';
import { parcaUzakligi } from './osm.ts';

/** Sınırdan uzaklığa göre ağırlık: d ≤ 0 → 1, d ≥ gecis → 0, arada smoothstep */
export function gecisAgirligi(d: number, gecis: number): number {
  if (d <= 0) return 1;
  if (d >= gecis) return 0;
  const t = 1 - d / gecis;
  return t * t * (3 - 2 * t);
}

export interface PlatformDuzeltmesi {
  tur: 'platform';
  id: string;
  merkez: UtmXY;
  /** uzun eksenin ızgara azimutu (radyan) */
  eksen: number;
  uzun: number;
  kisa: number;
  /** platform yüksekliği (m) */
  h: number;
  /** kenardan dışarı yumuşak geçiş (m) */
  gecis: number;
}

export interface YolProfili {
  /** merkez çizgisi boyunca uzaklık (m), artan */
  s: Float64Array;
  /** o noktadaki hedef yükseklik (m) */
  h: Float64Array;
}

export interface YolParcasi {
  noktalar: UtmXY[];
  /** her köşenin parça başından uzaklığı */
  birikimli: Float64Array;
  profil: YolProfili;
}

export interface YolDuzeltmesi {
  tur: 'yol';
  id: string;
  parcalar: YolParcasi[];
  /** yatağın yarı genişliği (m): bu uzaklığa kadar ağırlık 1 */
  yariGenislik: number;
  /** yataktan dışarı yumuşak geçiş (m) */
  omuz: number;
}

export type Duzeltme = PlatformDuzeltmesi | YolDuzeltmesi;

/** Noktanın platform dikdörtgenine uzaklığı (içerideyse 0) */
export function platformUzakligi(p: Readonly<PlatformDuzeltmesi>, q: UtmXY): number {
  const ux = Math.sin(p.eksen);
  const uy = Math.cos(p.eksen);
  const dx = q.e - p.merkez.e;
  const dy = q.n - p.merkez.n;
  const a = dx * ux + dy * uy; // uzun eksen boyunca
  const b = -dx * uy + dy * ux; // dik
  const da = Math.max(Math.abs(a) - p.uzun / 2, 0);
  const db = Math.max(Math.abs(b) - p.kisa / 2, 0);
  return Math.hypot(da, db);
}

/** Platform dikdörtgeninin dört köşesi (saat yönünün tersine) */
export function platformKoseleri(p: Readonly<PlatformDuzeltmesi>, pay = 0): UtmXY[] {
  const ux = Math.sin(p.eksen);
  const uy = Math.cos(p.eksen);
  const vx = -uy;
  const vy = ux;
  const a = p.uzun / 2 + pay;
  const b = p.kisa / 2 + pay;
  return [
    [-a, -b], [a, -b], [a, b], [-a, b],
  ].map(([s, t]) => ({ e: p.merkez.e + s * ux + t * vx, n: p.merkez.n + s * uy + t * vy }));
}

/** Köşelerden yol parçası kurar (profil sonra verilir) */
export function yolParcasiKur(noktalar: UtmXY[]): Omit<YolParcasi, 'profil'> {
  const birikimli = new Float64Array(noktalar.length);
  for (let k = 1; k < noktalar.length; k++) {
    birikimli[k] = birikimli[k - 1] + Math.hypot(noktalar[k].e - noktalar[k - 1].e, noktalar[k].n - noktalar[k - 1].n);
  }
  return { noktalar, birikimli };
}

/** Parça boyunca s uzaklığındaki nokta */
export function parcaNoktasi(p: Readonly<Omit<YolParcasi, 'profil'>>, s: number): UtmXY {
  const b = p.birikimli;
  const L = b[b.length - 1];
  const ss = Math.min(Math.max(s, 0), L);
  let k = 1;
  while (k < b.length - 1 && b[k] < ss) k++;
  const t = b[k] > b[k - 1] ? (ss - b[k - 1]) / (b[k] - b[k - 1]) : 0;
  const a = p.noktalar[k - 1];
  const c = p.noktalar[k];
  return { e: a.e + t * (c.e - a.e), n: a.n + t * (c.n - a.n) };
}

/**
 * Boyuna profil: merkez çizgisi boyunca `adim` aralıkla taban yükseklik örneklenir ve Gauss ağırlıklı
 * yerel doğrusal uydurmayla (σ) yumuşatılır. Yerel doğrusal uydurma, parça uçlarında eğimden doğan
 * kaymayı önler (düz Gauss ortalaması uçta eğimi keser).
 */
export function yolProfiliKur(
  parca: Readonly<Omit<YolParcasi, 'profil'>>,
  taban: (e: number, n: number) => number,
  adim: number,
  sigma: number,
): { profil: YolProfili; ham: Float64Array } {
  const L = parca.birikimli[parca.birikimli.length - 1];
  const adet = Math.max(2, Math.ceil(L / adim) + 1);
  const s = new Float64Array(adet);
  const ham = new Float64Array(adet);
  for (let k = 0; k < adet; k++) {
    s[k] = (k / (adet - 1)) * L;
    const q = parcaNoktasi(parca, s[k]);
    ham[k] = taban(q.e, q.n);
  }
  const h = new Float64Array(adet);
  const pencere = 3 * sigma;
  for (let k = 0; k < adet; k++) {
    let S0 = 0, S1 = 0, S2 = 0, T0 = 0, T1 = 0;
    for (let m = 0; m < adet; m++) {
      const ds = s[m] - s[k];
      if (ds < -pencere) continue;
      if (ds > pencere) break;
      const w = Math.exp(-0.5 * (ds / sigma) ** 2);
      S0 += w; S1 += w * ds; S2 += w * ds * ds; T0 += w * ham[m]; T1 += w * ds * ham[m];
    }
    const bolen = S0 * S2 - S1 * S1;
    h[k] = Math.abs(bolen) > 1e-12 ? (S2 * T0 - S1 * T1) / bolen : T0 / S0;
  }
  return { profil: { s, h }, ham };
}

function profilDegeri(p: Readonly<YolProfili>, s: number): number {
  const n = p.s.length;
  if (s <= p.s[0]) return p.h[0];
  if (s >= p.s[n - 1]) return p.h[n - 1];
  const adim = p.s[1] - p.s[0];
  const k = Math.min(n - 2, Math.floor((s - p.s[0]) / adim));
  const t = (s - p.s[k]) / (p.s[k + 1] - p.s[k]);
  return p.h[k] + t * (p.h[k + 1] - p.h[k]);
}

/** Yol parçalarının doğru parçaları için ızgara dizini: yakın parça aramasını hızlandırır */
class ParcaDizini {
  private readonly hucre: number;
  private readonly harita = new Map<string, number[]>();
  readonly kayitlar: { parca: number; k: number }[] = [];
  constructor(parcalar: readonly Omit<YolParcasi, 'profil'>[], yaricap: number, hucre = 64) {
    this.hucre = hucre;
    parcalar.forEach((p, pi) => {
      for (let k = 1; k < p.noktalar.length; k++) {
        const a = p.noktalar[k - 1];
        const b = p.noktalar[k];
        const id = this.kayitlar.push({ parca: pi, k }) - 1;
        const x0 = Math.floor((Math.min(a.e, b.e) - yaricap) / hucre);
        const x1 = Math.floor((Math.max(a.e, b.e) + yaricap) / hucre);
        const y0 = Math.floor((Math.min(a.n, b.n) - yaricap) / hucre);
        const y1 = Math.floor((Math.max(a.n, b.n) + yaricap) / hucre);
        for (let x = x0; x <= x1; x++) {
          for (let y = y0; y <= y1; y++) {
            const anahtar = `${x},${y}`;
            const l = this.harita.get(anahtar);
            if (l) l.push(id);
            else this.harita.set(anahtar, [id]);
          }
        }
      }
    });
  }
  adaylar(q: UtmXY): readonly number[] {
    return this.harita.get(`${Math.floor(q.e / this.hucre)},${Math.floor(q.n / this.hucre)}`) ?? [];
  }
}

const dizinler = new WeakMap<YolDuzeltmesi, ParcaDizini>();
function dizin(y: YolDuzeltmesi): ParcaDizini {
  let d = dizinler.get(y);
  if (!d) {
    d = new ParcaDizini(y.parcalar, y.yariGenislik + y.omuz);
    dizinler.set(y, d);
  }
  return d;
}

/** Noktaya en yakın merkez çizgisi noktası (etki yarıçapı içinde) */
export function enYakinYol(y: YolDuzeltmesi, q: UtmXY): { d: number; parca: number; s: number } | null {
  const dz = dizin(y);
  let enIyi: { d: number; parca: number; s: number } | null = null;
  for (const id of dz.adaylar(q)) {
    const { parca, k } = dz.kayitlar[id];
    const p = y.parcalar[parca];
    const a = p.noktalar[k - 1];
    const b = p.noktalar[k];
    const { d, t } = parcaUzakligi(q, a, b);
    if (!enIyi || d < enIyi.d) enIyi = { d, parca, s: p.birikimli[k - 1] + t * (p.birikimli[k] - p.birikimli[k - 1]) };
  }
  return enIyi && enIyi.d < y.yariGenislik + y.omuz ? enIyi : null;
}

/** Tek düzeltmenin q noktasındaki hedefi ve ağırlığı (etkisizse w = 0) */
export function duzeltmeEtkisi(dz: Duzeltme, q: UtmXY): { hedef: number; w: number } {
  if (dz.tur === 'platform') {
    const w = gecisAgirligi(platformUzakligi(dz, q), dz.gecis);
    return { hedef: dz.h, w };
  }
  const y = enYakinYol(dz, q);
  if (!y) return { hedef: 0, w: 0 };
  const w = gecisAgirligi(y.d - dz.yariGenislik, dz.omuz);
  return { hedef: profilDegeri(dz.parcalar[y.parca].profil, y.s), w };
}

/** Düzeltmeleri sırayla uygular: h ← h + w·(hedef − h) */
export function duzeltmeleriUygula(taban: number, q: UtmXY, duzeltmeler: readonly Duzeltme[]): number {
  let h = taban;
  for (const dz of duzeltmeler) {
    const { hedef, w } = duzeltmeEtkisi(dz, q);
    if (w > 0) h += w * (hedef - h);
  }
  return h;
}

/** Düzeltmenin etki alanının (ağırlık > 0) UTM sınır kutusu */
export function etkiKutusu(dz: Duzeltme): { eMin: number; eMax: number; nMin: number; nMax: number } {
  let pts: UtmXY[];
  let pay: number;
  if (dz.tur === 'platform') {
    pts = platformKoseleri(dz);
    pay = dz.gecis;
  } else {
    pts = dz.parcalar.flatMap((p) => p.noktalar);
    pay = dz.yariGenislik + dz.omuz;
  }
  return {
    eMin: Math.min(...pts.map((p) => p.e)) - pay,
    eMax: Math.max(...pts.map((p) => p.e)) + pay,
    nMin: Math.min(...pts.map((p) => p.n)) - pay,
    nMax: Math.max(...pts.map((p) => p.n)) + pay,
  };
}
