// Arazi düzeltmeleri (MIMARI.md §5.3 adım 5): saray platformu ve saray yolu yatağı.
//
// Her düzeltme, UTM düzleminde sürekli tanımlı bir alandır; karo örnekleri bu alanın örnek noktalarındaki
// değeridir. Düzeltmeler sırayla uygulanır: h ← uygula(düzeltme, q, h).
//   yol:      h ← h + w·(hedef − h); w yataktan uzaklığa göre yumuşak basamak (smoothstep)
//   platform: dikdörtgen içinde h = platform; dışında zemin, platformdan izin verilen en büyük sapmaya
//             (şev zarfı) yumuşakça kırpılır. Zarf kenarda sıfırdır, 'gecis' metrede eğimi sıfırdan şev
//             sınırına (dolgu ya da yarma) çıkar, sonra o eğimle büyür. Böylece düzeltilmiş yüzeyin eğimi
//             hiçbir yerde max(ham eğim, şev sınırı)'nı aşmaz; zemin zarfın içindeyse hiç değişmez (yumuşak
//             geçişin yamaç eğimine eklenip dik set oluşturması önlenir).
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
  /** kenardan dışarı yumuşak geçiş (m): şev zarfının eğimi bu uzaklıkta sıfırdan 'egim'e çıkar */
  gecis: number;
  /** dolgu şevinin (zemin platformdan alçak) en büyük eğimi (tan) */
  egim: number;
  /** yarma şevinin (zemin platformdan yüksek) en büyük eğimi (tan) */
  yarmaEgim: number;
  /** yumuşak kırpmanın diz genişliği (0 < diz < 1) */
  diz: number;
  /** etki yarıçapı (m): platform bunun dışında zemini değiştirmez; son SONUM_M metrede etki söner */
  etkiYaricapi: number;
}

/** Platform etkisinin söndüğü bant (m): etki yarıçapının içinde, son SONUM_M metre */
export const SONUM_M = 10;

export interface YolProfili {
  /** merkez çizgisi boyunca uzaklık (m), artan, eşit aralıklı */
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

export function profilDegeri(p: Readonly<YolProfili>, s: number): number {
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

/** Yol yatağının q noktasındaki hedefi ve ağırlığı (etkisizse w = 0) */
export function yolEtkisi(dz: YolDuzeltmesi, q: UtmXY): { hedef: number; w: number } {
  const y = enYakinYol(dz, q);
  if (!y) return { hedef: 0, w: 0 };
  const w = gecisAgirligi(y.d - dz.yariGenislik, dz.omuz);
  return { hedef: profilDegeri(dz.parcalar[y.parca].profil, y.s), w };
}

/**
 * Şev zarfı: platform kenarından d uzaklıkta, platform yüksekliğinden izin verilen en büyük sapma (m).
 * d < gecis: egim·d²/(2·gecis) (eğim sıfırdan egim'e doğrusal artar); sonra egim·(d − gecis/2).
 */
export function sevZarfi(d: number, gecis: number, egim: number): number {
  if (d <= 0) return 0;
  return d < gecis ? (egim * d * d) / (2 * gecis) : egim * (d - gecis / 2);
}

/**
 * Yumuşak kırpma (C¹): |u| ≤ 1 − k olduğu gibi, 1 − k < |u| < 1 + k ikinci dereceden diz, ötesinde ±1.
 * Türevi 0–1 arasındadır; u·k' ile birlikte zarfın eğimi ağırlıklı ortalamayı aşmaz (duzeltme.test.ts).
 */
export function yumusakKirp(u: number, k: number): number {
  const a = Math.abs(u);
  const s = a <= 1 - k ? a : a < 1 + k ? 1 - (1 + k - a) ** 2 / (4 * k) : 1;
  return u < 0 ? -s : s;
}

/** Platformun q noktasında h0 zeminine uygulanmış hâli */
export function platformUygula(p: Readonly<PlatformDuzeltmesi>, q: UtmXY, h0: number): number {
  const d = platformUzakligi(p, q);
  if (d <= 0) return p.h;
  if (d >= p.etkiYaricapi) return h0;
  const L = sevZarfi(d, p.gecis, h0 > p.h ? p.yarmaEgim : p.egim);
  if (!(L > 0)) return p.h;
  const hedef = p.h + L * yumusakKirp((h0 - p.h) / L, p.diz);
  const w = gecisAgirligi(d - (p.etkiYaricapi - SONUM_M), SONUM_M);
  return h0 + w * (hedef - h0);
}

/** Tek düzeltmeyi q noktasındaki h yüksekliğine uygular */
export function duzeltmeUygula(dz: Duzeltme, q: UtmXY, h: number): number {
  if (dz.tur === 'platform') return platformUygula(dz, q, h);
  const { hedef, w } = yolEtkisi(dz, q);
  return w > 0 ? h + w * (hedef - h) : h;
}

/** Düzeltmeleri sırayla uygular */
export function duzeltmeleriUygula(taban: number, q: UtmXY, duzeltmeler: readonly Duzeltme[]): number {
  let h = taban;
  for (const dz of duzeltmeler) h = duzeltmeUygula(dz, q, h);
  return h;
}

/**
 * Yol profilinin s = 0 ucunu (girişi) hHedef'e indirir: s < rampa aralığında profil, (rampa, P(rampa),
 * P'(rampa)) ile (0, hHedef, eğim 0) arasındaki kübik Hermite eğrisiyle değiştirilir. Rampanın ötesi değişmez;
 * birleşme noktasında değer ve eğim süreklidir. Profilin rampa içindeki eski değerleri kullanılmaz (girişin
 * önündeki DSM kabarıklığı yatağa geçmez).
 */
export function rampaUygula(p: Readonly<YolProfili>, hHedef: number, rampa: number): YolProfili {
  const n = p.s.length;
  const L = p.s[n - 1];
  const R = Math.min(rampa, L);
  if (!(R > 0)) return { s: p.s.slice(), h: p.h.slice() };
  const pR = profilDegeri(p, R);
  const ds = Math.max(p.s[1] - p.s[0], 1e-6);
  const a = profilDegeri(p, Math.max(0, R - 2 * ds));
  const b = profilDegeri(p, Math.min(L, R + 2 * ds));
  const egimR = (b - a) / (Math.min(L, R + 2 * ds) - Math.max(0, R - 2 * ds));
  const h = p.h.slice();
  for (let k = 0; k < n; k++) {
    if (p.s[k] >= R) break;
    const t = p.s[k] / R;
    const t2 = t * t, t3 = t2 * t;
    // H(t) = h00·p0 + h10·m0 + h01·p1 + h11·m1; p0 = hHedef, m0 = 0, p1 = P(R), m1 = P'(R)·R
    h[k] = (2 * t3 - 3 * t2 + 1) * hHedef + (-2 * t3 + 3 * t2) * pR + (t3 - t2) * egimR * R;
  }
  return { s: p.s.slice(), h };
}

/** Düzeltmenin etki alanının (ağırlık > 0) UTM sınır kutusu */
export function etkiKutusu(dz: Duzeltme): { eMin: number; eMax: number; nMin: number; nMax: number } {
  let pts: UtmXY[];
  let pay: number;
  if (dz.tur === 'platform') {
    pts = platformKoseleri(dz);
    pay = dz.etkiYaricapi;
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
