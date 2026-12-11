// Örtü karoları (MIMARI.md §5.4): .karo, katman 2, n = 259, u8 × 4, her örnekte kanalların toplamı 255.
//   R = otlak (30) + çalılık (20) + otsu sulak alan (90) + ağaç (10) [+ mangrov (95), bölgede yok]
//   G = çıplak/seyrek (60) + yosun/liken (100) + kar ve buz (70) + su (80)
//   B = tarla (40)
//   A = yapılaşmış (50) + yol boyası (z=7–8)
// Hücre başına sınıf oranları 10 m'lik WorldCover piksellerinden k × k alt örnekle (en yakın piksel) çıkarılır, sonra
// σ = 1 örnek Gauss yumuşatma uygulanır. Hesap her seviye için TEK bir küresel ızgarada yapılır ve karolar ondan
// kesilir: komşu karoların ortak örnekleri birebir aynıdır.

import zlib from 'node:zlib';
import { IZGARA, type Karo, type KaroAdresi } from '../../ortak/sozlesme.ts';
import { KARO_ORNEK, kenar, veriAraligi } from '../../ortak/izgara.ts';
import { karoKodla } from '../../ortak/karo-bicimi.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { kutuPikselAraligi, pencereOku, pikselX, pikselY, type KaroKaynagi } from './raster.ts';
import { yolKaplamasi, type YolGeometrisi } from './yol.ts';

export const KANAL_ADLARI = ['R', 'G', 'B', 'A'] as const;
export const KANAL_SINIFLARI: Record<(typeof KANAL_ADLARI)[number], number[]> = {
  R: [30, 20, 90, 10, 95],
  G: [60, 100, 70, 80],
  B: [40],
  A: [50],
};

const SINIF_TABLOSU = (() => {
  const t = new Uint8Array(256).fill(255);
  KANAL_ADLARI.forEach((k, i) => { for (const s of KANAL_SINIFLARI[k]) t[s] = i; });
  return t;
})();

/** WorldCover sınıfının kanalı; bilinmeyen sınıf (0 = veri yok dahil) G'ye (çıplak) gider ve sayılır */
export function sinifKanali(s: number): number {
  const k = SINIF_TABLOSU[s & 255];
  return k === 255 ? 1 : k;
}
export function bilinenSinifMi(s: number): boolean {
  return SINIF_TABLOSU[s & 255] !== 255;
}

/** σ (örnek) Gauss çekirdeği, yarıçap ⌈3σ⌉, toplamı 1 */
export function gaussCekirdegi(sigma = 1): Float64Array {
  const r = Math.ceil(3 * sigma);
  const c = new Float64Array(2 * r + 1);
  let t = 0;
  for (let i = -r; i <= r; i++) {
    c[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    t += c[i + r];
  }
  for (let i = 0; i < c.length; i++) c[i] /= t;
  return c;
}

/** Ayrılabilir evrişim; kenarlarda en yakın örnek (kenetleme). Toplamı 1 olan çekirdek kanallar toplamını korur. */
export function yumusat(d: Float32Array, w: number, h: number, c: Float64Array): Float32Array {
  const r = (c.length - 1) / 2;
  const ara = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const s = y * w;
    for (let x = 0; x < w; x++) {
      let t = 0;
      for (let k = -r; k <= r; k++) {
        let xx = x + k;
        if (xx < 0) xx = 0;
        else if (xx >= w) xx = w - 1;
        t += c[k + r] * d[s + xx];
      }
      ara[s + x] = t;
    }
  }
  const cikti = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      for (let k = -r; k <= r; k++) {
        let yy = y + k;
        if (yy < 0) yy = 0;
        else if (yy >= h) yy = h - 1;
        t += c[k + r] * ara[yy * w + x];
      }
      cikti[y * w + x] = t;
    }
  }
  return cikti;
}

/**
 * Dört oranı (toplamı ≈ 1) toplamı tam 255 olan dört u8'e çevirir: en büyük kalan yöntemi. Kalanlar eşitse küçük
 * indisli kanal önce alır. Negatif ya da NaN oran 0 sayılır. Belirleyicidir.
 */
export function agirliklariNicemle(f0: number, f1: number, f2: number, f3: number, hedef: Uint8Array | number[] = new Uint8Array(4), o = 0): Uint8Array | number[] {
  let a = f0 > 0 ? f0 : 0, b = f1 > 0 ? f1 : 0, c = f2 > 0 ? f2 : 0, d = f3 > 0 ? f3 : 0;
  let t = a + b + c + d;
  if (!(t > 0)) {
    a = 0; b = 1; c = 0; d = 0; // hiç bilgi yoksa çıplak
    t = 1;
  }
  const s = 255 / t;
  const qa = a * s, qb = b * s, qc = c * s, qd = d * s;
  let ta = Math.floor(qa), tb = Math.floor(qb), tc = Math.floor(qc), td = Math.floor(qd);
  let ra = qa - ta, rb = qb - tb, rc = qc - tc, rd = qd - td;
  for (let kalan = 255 - (ta + tb + tc + td); kalan > 0; kalan--) {
    // en büyük kalan; eşitlikte küçük indis (katı büyüktür karşılaştırması)
    let m = 0, mv = ra;
    if (rb > mv) { m = 1; mv = rb; }
    if (rc > mv) { m = 2; mv = rc; }
    if (rd > mv) { m = 3; mv = rd; }
    if (m === 0) { ta++; ra = -1; } else if (m === 1) { tb++; rb = -1; } else if (m === 2) { tc++; rc = -1; } else { td++; rd = -1; }
  }
  hedef[o] = ta;
  hedef[o + 1] = tb;
  hedef[o + 2] = tc;
  hedef[o + 3] = td;
  return hedef;
}

/** Bir seviyenin küresel örnek ızgarasındaki dikdörtgen */
export interface SeviyeIzgarasi {
  z: number;
  aralik: number;
  /** küresel örnek indisi (E = kokE + I·aralik) */
  I0: number;
  J0: number;
  NI: number;
  NJ: number;
}

/** Karo kümesini (artı yumuşatma payı) kaplayan küresel örnek dikdörtgeni */
export function seviyeIzgarasi(z: number, karolar: readonly KaroAdresi[], pay: number): SeviyeIzgarasi {
  const xs = karolar.map((k) => k.x);
  const ys = karolar.map((k) => k.y);
  const h = IZGARA.hucre;
  const I0 = Math.min(...xs) * h - IZGARA.onluk - pay;
  const J0 = Math.min(...ys) * h - IZGARA.onluk - pay;
  const I1 = (Math.max(...xs) + 1) * h + IZGARA.onluk + pay;
  const J1 = (Math.max(...ys) + 1) * h + IZGARA.onluk + pay;
  return { z, aralik: veriAraligi(z), I0, J0, NI: I1 - I0 + 1, NJ: J1 - J0 + 1 };
}

export interface OranSonucu {
  /** kanal başına oran (0–1), [I + J·NI] */
  oranlar: Float32Array[];
  /** bilinmeyen sınıflı alt örnek sayısı (veri yok dahil) */
  bilinmeyen: number;
  /** WorldCover kapsamı dışında kalan alt örnek sayısı */
  disarida: number;
  altOrnek: number;
}

/**
 * Seviye ızgarasında hücre başına sınıf oranları (yumuşatmadan önce). WorldCover şeritler hâlinde pencereyle okunur.
 * k: hücre kenarı başına alt örnek. sinifSuzgeci verilirse yalnız o sınıfın oranı tek kanalda döner (kar maskesi).
 */
export async function siniflariOrnekle(
  iz: Readonly<SeviyeIzgarasi>, wc: KaroKaynagi, k: number, sinifSuzgeci?: number,
): Promise<OranSonucu> {
  const N = iz.NI * iz.NJ;
  const kanalSayisi = sinifSuzgeci === undefined ? 4 : 1;
  const sayac = Array.from({ length: kanalSayisi }, () => new Uint16Array(N));
  const cog = new CografiIzgara(IZGARA.kokE + iz.I0 * iz.aralik, IZGARA.kokN + iz.J0 * iz.aralik, iz.aralik, iz.NI, iz.NJ, 16);
  const dbp = wc.dereceBasinaPiksel;
  const tmp = new Float64Array(2);
  let bilinmeyen = 0;
  let disarida = 0;
  const SERIT = 192;
  for (let js = 0; js < iz.NJ; js += SERIT) {
    const je = Math.min(iz.NJ, js + SERIT);
    const e0 = IZGARA.kokE + iz.I0 * iz.aralik - iz.aralik;
    const e1 = IZGARA.kokE + (iz.I0 + iz.NI - 1) * iz.aralik + iz.aralik;
    const n0 = IZGARA.kokN + (iz.J0 + js) * iz.aralik - iz.aralik;
    const n1 = IZGARA.kokN + (iz.J0 + je - 1) * iz.aralik + iz.aralik;
    const kutu = utmKutusuCografi(e0, n0, e1, n1);
    const ar = kutuPikselAraligi(kutu.bMin, kutu.enMin, kutu.bMax, kutu.enMax, dbp, wc.nokta, 2);
    const p = await pencereOku([wc], 1, ar, [0], Uint8Array);
    const sinif = p.bantlar[0] as Uint8Array;
    for (let J = js; J < je; J++) {
      for (let I = 0; I < iz.NI; I++) {
        const o = I + J * iz.NI;
        for (let b = 0; b < k; b++) {
          const fj = J + (b + 0.5) / k - 0.5;
          for (let a = 0; a < k; a++) {
            const fi = I + (a + 0.5) / k - 0.5;
            cog.cografi(fi, fj, tmp);
            const x = Math.round(pikselX(tmp[1], dbp, wc.nokta)) - p.gx0;
            const y = Math.round(pikselY(tmp[0], dbp, wc.nokta)) - p.gy0;
            let s = 0;
            if (x < 0 || y < 0 || x >= p.genislik || y >= p.yukseklik) disarida++;
            else s = sinif[x + y * p.genislik];
            if (sinifSuzgeci === undefined) {
              if (!bilinenSinifMi(s)) bilinmeyen++;
              sayac[sinifKanali(s)][o]++;
            } else if (s === sinifSuzgeci) {
              sayac[0][o]++;
            }
          }
        }
      }
    }
  }
  const k2 = k * k;
  const oranlar = sayac.map((s) => {
    const f = new Float32Array(N);
    for (let i = 0; i < N; i++) f[i] = s[i] / k2;
    return f;
  });
  return { oranlar, bilinmeyen, disarida, altOrnek: N * k2 };
}

/** Yol boyası: oranları (1 − r) ile ölçekler ve A'ya r ekler. r hücre kaplama oranı. Kaç örneğe dokunduğunu döner. */
export function yolBoya(iz: Readonly<SeviyeIzgarasi>, oranlar: Float32Array[], yol: Readonly<YolGeometrisi>, yariGenislik: number): number {
  let dokunulan = 0;
  const pay = yariGenislik + iz.aralik;
  const iMin = Math.max(0, Math.floor((yol.eMin - pay - IZGARA.kokE) / iz.aralik) - iz.I0);
  const iMax = Math.min(iz.NI - 1, Math.ceil((yol.eMax + pay - IZGARA.kokE) / iz.aralik) - iz.I0);
  const jMin = Math.max(0, Math.floor((yol.nMin - pay - IZGARA.kokN) / iz.aralik) - iz.J0);
  const jMax = Math.min(iz.NJ - 1, Math.ceil((yol.nMax + pay - IZGARA.kokN) / iz.aralik) - iz.J0);
  for (let J = jMin; J <= jMax; J++) {
    for (let I = iMin; I <= iMax; I++) {
      const e = IZGARA.kokE + (iz.I0 + I) * iz.aralik;
      const n = IZGARA.kokN + (iz.J0 + J) * iz.aralik;
      const r = yolKaplamasi(yol, e, n, iz.aralik, yariGenislik);
      if (r <= 0) continue;
      const o = I + J * iz.NI;
      for (let c = 0; c < 4; c++) oranlar[c][o] *= 1 - r;
      oranlar[3][o] += r;
      dokunulan++;
    }
  }
  return dokunulan;
}

/** Seviye ızgarasından bir karonun 259² × 4 u8 verisini keser */
export function karoyuKes(iz: Readonly<SeviyeIzgarasi>, oranlar: Float32Array[], a: Readonly<KaroAdresi>): Uint8Array {
  const n = KARO_ORNEK;
  const veri = new Uint8Array(n * n * 4);
  const i0 = a.x * IZGARA.hucre - IZGARA.onluk - iz.I0;
  const j0 = a.y * IZGARA.hucre - IZGARA.onluk - iz.J0;
  if (i0 < 0 || j0 < 0 || i0 + n > iz.NI || j0 + n > iz.NJ) throw new Error(`karo ${a.z}/${a.x}/${a.y} seviye ızgarasının dışında`);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const o = i0 + i + (j0 + j) * iz.NI;
      agirliklariNicemle(oranlar[0][o], oranlar[1][o], oranlar[2][o], oranlar[3][o], veri, (i + j * n) * 4);
    }
  }
  return veri;
}

/** Örtü karosu → gzip'li .karo baytları (node:zlib, düzey 9: aynı Node/zlib sürümünde belirleyici) */
export function ortuKarosuPaketle(a: Readonly<KaroAdresi>, veri: Uint8Array): Uint8Array {
  const k: Karo = {
    katman: 'ortu', adres: { z: a.z, x: a.x, y: a.y }, n: KARO_ORNEK, kanal: 4,
    olcek: 1 / 255, ofset: 0, hMin: 0, hMax: 0, hata: 0, bayrak: 0, veri,
  };
  return new Uint8Array(zlib.gzipSync(karoKodla(k, 0), { level: 9 }));
}

/** Karo kutusu (UTM) bir dikdörtgenle kesişiyor mu */
export function karoKesisiyor(a: Readonly<KaroAdresi>, eMin: number, nMin: number, eMax: number, nMax: number): boolean {
  const k = kenar(a.z);
  const ke = IZGARA.kokE + a.x * k;
  const kn = IZGARA.kokN + a.y * k;
  return ke < eMax && ke + k > eMin && kn < nMax && kn + k > nMin;
}

/** Dikdörtgenle kesişen z seviyesi karoları (y sonra x sıralı) */
export function kesisenKarolar(z: number, eMin: number, nMin: number, eMax: number, nMax: number): KaroAdresi[] {
  const k = kenar(z);
  const l: KaroAdresi[] = [];
  const x0 = Math.floor((eMin - IZGARA.kokE) / k);
  const x1 = Math.floor((eMax - IZGARA.kokE) / k);
  const y0 = Math.floor((nMin - IZGARA.kokN) / k);
  const y1 = Math.floor((nMax - IZGARA.kokN) / k);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (karoKesisiyor({ z, x, y }, eMin, nMin, eMax, nMax)) l.push({ z, x, y });
  return l;
}
