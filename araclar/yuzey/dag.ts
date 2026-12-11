// Dağ düzeltmesi (MIMARI.md §5.5): yaz albedosundan mevsimlik karın çıkarılması.
//
// S2 2021 kompoziti yıllık medyandır. Ağrı Dağı'nın üst yamaçları, Küçük Ağrı ve batıdaki yükseltiler kompozitte karlı
// ya da kar karışımlıdır (beyaz, mavimsi; kompozit bloklarının sınırında basamaklı). Oyun yaz öğlesinde geçer: kar
// yalnız kar kuralının (kar.ts; zirvedeki kalıcı kar/buza, WorldCover 70 maskesine kalibre) kar dediği yerde kalır.
// Kural dışındaki kar (KB yamaçtaki 70 pikselleri, Küçük Ağrı, batıdaki dağlar) mevsimlik sayılır ve düzeltilir.
//
// Düzeltme yalnız DÜŞÜK FREKANSI değiştirir: karlı pikselin ortalama rengi ve parlaklığı çevredeki kardan arınmış
// zeminin rengine taşınır, S2'nin yerel ayrıntısı (gölgeli sırtlar, dere yatakları) oran olarak korunur. Böylece düz,
// dokusuz bölge, ışınsal dilim ve kenarda basamak kalmaz. Tanımlar (renk/liste.json uretim.parametre.dagDuzeltmesi
// aynı değerleri taşır; s0, eşikler ve sayılar orada):
//
// A. Analiz ızgarası (bir kez; bütün seviyeler ve karolar aynı ızgarayı kullanır): ufuk kutusunu kaplayan
//    aralikM = 60 m UTM ızgarası; S2'nin 8 katlı overview'undan (z=3 karolarının okuduğu aralıklar: S2 bütçesine ek
//    yok) bilineer, DEM'den bilineer (nokta türü).
//    1. Eşikler: zirve ±18 km kutusunda h < hReferansM olan WorldCover 60 (çıplak) hücrelerinde min(R,G,B)'nin
//       99,9 / 99 / 90. yüzdeliği: doymaEsigi, maviEsigi, temizEsigi (ham, yansıma × 10.000); B/R'nin 99. yüzdeliği:
//       maviOranEsigi.
//    2. Kar ucu s0: kar kuralının (yumuşak) ≥ 0,9 ve doymuş dediği hücrelerin bileşen medyanı (zirvedeki buz).
//    3. Temiz renk c(E, N): KESİN TEMİZ hücrelerin (min(R,G,B) ≤ temizEsigi ve B/R ≤ maviOranEsigi; yani alçaktaki
//       çıplak zeminden daha parlak ya da daha mavi olmayan) σ = temizSigmaM Gauss ağırlıklı ortalaması; arada kalan
//       bölgeler itme-çekmeyle (suzgec.ts itCek) çevredeki temiz hücrelerden düzgünce dolar. Ayrıca c'ye göre maske
//       (B.2) yinelemeyle eklenir, her turda 1 hücre genişletilerek. Kesin temiz koşulu, bütünüyle hafif kar karışımlı
//       bölgelerin (KB yamaç, Küçük Ağrı tepesi) kendi kirli ortalamalarını 'temiz' saymasını önler.
//    4. İzin: smoothstep(hRef − hGecis/2, hRef + hGecis/2, h) · (1 − smoothstep(tutA, tutB, kar kuralı)). DEM yoksa 0.
// B. Karo başına (her seviye kendi pikselinde; karo her yanda pay ile hesaplanır, komşu karoların ortak pikselleri
//    aynı sonucu alır):
//    1. Kar oranı f: piksel p, yerel temiz renk c, kar ucu s0; ĉ = c/|c|, v = s0 − c, q = p − c:
//         f∥ = (q·ĉ)/(v·ĉ)                 parlaklık artışı (c yönünde)
//         f⊥ = (q⊥·v⊥)/|v⊥|²              renk kayması (c'ye dik bileşen; kar bölgedeki kahve zemini griye/maviye çeker)
//         f  = min(f∥, f⊥)                yalnız parlak ya da yalnız gri/mavi kaya kar sayılmaz
//    2. Maske: w0 = max(smoothstep(fA, fB, f), smoothstep(doymaEsigi, parlakKat·doymaEsigi, min(p)));
//       genişletme genisletPx piksel (eşiğe yakın açık kenar piksellerini içine alır), kenar Gauss σ = yumusatPx;
//       W = maske · izin.
//    3. Yerel ayrıntı: çekirdek k = Gauss_σ=1(en küçük süzgeç(w0, cekirdekPx)) (karlı bölgenin kenardan cekirdekPx
//       içerisi; kenardaki karışık pikseller ayrıntı vermez, yoksa saf kar ortalamasına göre koyu çizgi bırakırlar);
//       L = (R + G + B)/3'ün 3 × 3 medyanı; Lw = çekirdek ağırlıklı σ = ayrintiSigmaM Gauss ortalaması;
//       d = kenetle(L / Lw, ayrintiMin, ayrintiMax); d' = 1 + k·(d − 1).
//    4. Sonuç: p' = p·(1 − W) + c·d'·W.
// Önceki yöntem (iniş yolu medyanı, bakı dilimi tablosu) her pikselin rengini tek bir yoldan alıyordu: komşu pikseller
// aynı yola düştüğü için zirveden ışınsal, düz renkli dilimler ve maske kenarında açık renkli basamaklar kalıyordu.

import { IZGARA, type KarKurali } from '../../ortak/sozlesme.ts';
import { medyan, yuzdelikSirali } from './arac.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { egimVeKuzeylik, karYumusak, smoothstep } from './kar.ts';
import { bilineer, enYakinIndis, kutuPikselAraligi, pencereOku, pikselX, pikselY, type KaroKaynagi, type Pencere } from './raster.ts';
import { enBuyukSuzgec, gaussBulanik, itCek, medyan3 } from './suzgec.ts';

export const DAG_AYAR = {
  aralikM: 60,
  s2Katsayi: 8,
  hReferansM: 2500, // [tahmin] Doğubayazıt ovası (≈ 1.600 m) ve sarayın (≈ 1.937 m) üstü
  hGecisM: 200,
  medyanSinifi: 60,
  yuzdelik: 99.9,
  maviYuzdelik: 99,
  temizYuzdelik: 90,
  maviOranYuzdelik: 99,
  karUcuKurali: 0.9,
  temizSigmaM: 120,
  tamDoluluk: 0.3,
  yineleme: 2,
  fA: 0.04,
  fB: 0.12,
  parlakKat: 1.5,
  genisletPx: 2,
  yumusatPx: 1,
  cekirdekPx: 2,
  ayrintiSigmaM: 150,
  ayrintiMin: 0.7,
  ayrintiMax: 1.3,
  tutA: 0.5,
  tutB: 1,
};
export type DagAyari = typeof DAG_AYAR;

export interface DagTablosu {
  doymaEsigi: number;
  maviEsigi: number;
  temizEsigi: number;
  /** temiz renk kaynağı için B/R üst sınırı (alçaktaki çıplak zeminin maviOranYuzdelik'i) */
  maviOranEsigi: number;
  /** kar ucu (ham RGB) */
  karUcu: [number, number, number];
  kural: KarKurali;
  ayar: DagAyari;
  analizKutusu: { eMin: number; nMin: number; eMax: number; nMax: number };
  esikKutusu: { eMin: number; nMin: number; eMax: number; nMax: number };
  istatistik: Record<string, unknown>;
}

/** Analiz ızgarası. Hücre (I, J): E = E0 + I·ar, N = N0 + J·ar (J kuzeye) */
export interface DagIzgarasi {
  E0: number; N0: number; ar: number; NI: number; NJ: number;
  /** DEM yüksekliği; DEM yoksa NaN */
  h: Float32Array;
  /** ham S2 (önizleme için); geçersizse 0 */
  R: Float32Array; G: Float32Array; B: Float32Array;
  /** temiz renk alanı (ham) */
  cR: Float32Array; cG: Float32Array; cB: Float32Array;
  /** düzeltme izni 0–1 */
  izin: Float32Array;
  /** yumuşak kar kuralı 0–1 (önizleme ve istatistik) */
  kar: Float32Array;
}

type Esikler = Pick<DagTablosu, 'doymaEsigi' | 'maviEsigi' | 'temizEsigi' | 'maviOranEsigi'>;

/** Doymuş (kar karışımlı) ham renk mi (eski tanım; ilk maske ve kar ucu için) */
export function doymusMu(t: Readonly<Pick<DagTablosu, 'doymaEsigi' | 'maviEsigi'>>, r: number, g: number, b: number): boolean {
  const m = Math.min(r, g, b);
  return m >= t.doymaEsigi || (b >= r && m >= t.maviEsigi);
}

/** Kar oranı f = min(f∥, f⊥) (başlıktaki B.1); c geçersizse 0 */
export function karOrani(r: number, g: number, b: number, cr: number, cg: number, cb: number, s: readonly number[]): number {
  const cn = Math.hypot(cr, cg, cb);
  if (!(cn > 1)) return 0;
  const ux = cr / cn, uy = cg / cn, uz = cb / cn;
  const vx = s[0] - cr, vy = s[1] - cg, vz = s[2] - cb;
  const vPar = vx * ux + vy * uy + vz * uz;
  if (!(vPar > 100)) return 0;
  const qx = r - cr, qy = g - cg, qz = b - cb;
  const qPar = qx * ux + qy * uy + qz * uz;
  const fPar = qPar / vPar;
  const vpx = vx - vPar * ux, vpy = vy - vPar * uy, vpz = vz - vPar * uz;
  const vp2 = vpx * vpx + vpy * vpy + vpz * vpz;
  if (!(vp2 > 1e4)) return fPar;
  const fPerp = ((qx - qPar * ux) * vpx + (qy - qPar * uy) * vpy + (qz - qPar * uz) * vpz) / vp2;
  return Math.min(fPar, fPerp);
}

/** Maske w0 (başlıktaki B.2, genişletmeden önce) */
export function karMaskesi(t: Readonly<Pick<DagTablosu, 'doymaEsigi' | 'karUcu' | 'ayar'>>, r: number, g: number, b: number, cr: number, cg: number, cb: number): number {
  const f = karOrani(r, g, b, cr, cg, cb, t.karUcu);
  return Math.max(smoothstep(t.ayar.fA, t.ayar.fB, f), smoothstep(t.doymaEsigi, t.ayar.parlakKat * t.doymaEsigi, Math.min(r, g, b)));
}

/** Izgarada bilineer değer; ızgara dışında 'disari' */
export function izgaraBilineer(z: Readonly<DagIzgarasi>, d: Float32Array, e: number, n: number, disari = 0): number {
  const x = (e - z.E0) / z.ar;
  const y = (n - z.N0) / z.ar;
  if (!(x >= 0 && y >= 0 && x <= z.NI - 1 && y <= z.NJ - 1)) return disari;
  const i = Math.min(Math.floor(x), z.NI - 2);
  const j = Math.min(Math.floor(y), z.NJ - 2);
  const u = x - i, v = y - j;
  const k = i + j * z.NI;
  return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + z.NI] * (1 - u) + d[k + z.NI + 1] * u) * v;
}

/** UTM kutusunda (bir hücre payla) izni sıfırdan büyük hücre var mı */
export function dagIzniVar(z: Readonly<DagIzgarasi>, eMin: number, nMin: number, eMax: number, nMax: number): boolean {
  const i0 = Math.max(0, Math.floor((eMin - z.E0) / z.ar) - 1), i1 = Math.min(z.NI - 1, Math.ceil((eMax - z.E0) / z.ar) + 1);
  const j0 = Math.max(0, Math.floor((nMin - z.N0) / z.ar) - 1), j1 = Math.min(z.NJ - 1, Math.ceil((nMax - z.N0) / z.ar) + 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (z.izin[i + j * z.NI] > 0) return true;
  return false;
}

/** Karo başına gereken pay (piksel): genişletme + kenar yumuşatma ve ayrıntı ortalaması + medyan */
export function dagPayi(t: Readonly<Pick<DagTablosu, 'ayar'>>, pikselM: number): number {
  const a = t.ayar;
  return a.genisletPx + Math.ceil(3 * a.yumusatPx) + Math.ceil((3 * a.ayrintiSigmaM) / pikselM) + 2;
}

export interface DuzeltmeGirdisi {
  /** W × H × 3 ham RGB (yerinde düzeltilir) */
  ham: Float32Array;
  gecerli: Uint8Array;
  W: number;
  H: number;
  /** 0. sütunun ve 0. satırın (kuzey) merkezi, piksel boyu (m) */
  eSol: number;
  nUst: number;
  px: number;
  /** sayılacak iç bölge [x0, x1) × [y0, y1) (pay hariç) */
  ic: { x0: number; y0: number; x1: number; y1: number };
}

/** B adımları: piksel dizisini yerinde düzeltir. Sayılar: iç bölgede W > 0,5 olan piksel, w0 > 0,5 olan piksel. */
export function dagDuzeltmesiUygula(g: DuzeltmeGirdisi, t: Readonly<DagTablosu>, z: Readonly<DagIzgarasi>): { duzeltilen: number; karli: number } {
  const { ham, gecerli, W, H, eSol, nUst, px, ic } = g;
  const N = W * H;
  const iz = new Float32Array(N);
  const cr = new Float32Array(N), cg = new Float32Array(N), cb = new Float32Array(N);
  const w0 = new Float32Array(N);
  const L = new Float32Array(N);
  let izinVar = false;
  for (let r = 0; r < H; r++) {
    const n = nUst - r * px;
    for (let p = 0; p < W; p++) {
      const o = p + r * W;
      const e = eSol + p * px;
      iz[o] = izgaraBilineer(z, z.izin, e, n, 0);
      if (iz[o] > 0) izinVar = true;
      if (!gecerli[o]) continue;
      cr[o] = izgaraBilineer(z, z.cR, e, n, 0);
      cg[o] = izgaraBilineer(z, z.cG, e, n, 0);
      cb[o] = izgaraBilineer(z, z.cB, e, n, 0);
      const R = ham[o * 3], G = ham[o * 3 + 1], B = ham[o * 3 + 2];
      L[o] = (R + G + B) / 3;
      w0[o] = karMaskesi(t, R, G, B, cr[o], cg[o], cb[o]);
    }
  }
  if (!izinVar) return { duzeltilen: 0, karli: 0 };
  const a = t.ayar;
  const ws = gaussBulanik(enBuyukSuzgec(w0, W, H, a.genisletPx), W, H, a.yumusatPx);
  const ters = new Float32Array(N);
  for (let o = 0; o < N; o++) ters[o] = -w0[o];
  const cekirdek = enBuyukSuzgec(ters, W, H, a.cekirdekPx);
  for (let o = 0; o < N; o++) cekirdek[o] = -cekirdek[o];
  const k = gaussBulanik(cekirdek, W, H, 1);
  const Lm = medyan3(L, W, H);
  const sig = a.ayrintiSigmaM / px;
  const wL = new Float32Array(N);
  for (let o = 0; o < N; o++) wL[o] = k[o] * Lm[o];
  const pay = gaussBulanik(wL, W, H, sig);
  const payda = gaussBulanik(k, W, H, sig);
  let duzeltilen = 0, karli = 0;
  for (let o = 0; o < N; o++) {
    if (w0[o] > 0.5) karli++;
    const ww = Math.min(1, ws[o]) * iz[o];
    if (!gecerli[o] || !(ww > 1e-4) || !(cr[o] > 0)) continue;
    let d = 1;
    if (payda[o] > 1e-3 && pay[o] > 0) {
      d = Lm[o] / (pay[o] / payda[o]);
      if (!(d >= a.ayrintiMin)) d = a.ayrintiMin;
      else if (d > a.ayrintiMax) d = a.ayrintiMax;
    }
    const de = 1 + Math.max(0, Math.min(1, k[o])) * (d - 1);
    ham[o * 3] = ham[o * 3] * (1 - ww) + cr[o] * de * ww;
    ham[o * 3 + 1] = ham[o * 3 + 1] * (1 - ww) + cg[o] * de * ww;
    ham[o * 3 + 2] = ham[o * 3 + 2] * (1 - ww) + cb[o] * de * ww;
    if (ww > 0.5) {
      const x = o % W, y = (o - x) / W;
      if (x >= ic.x0 && x < ic.x1 && y >= ic.y0 && y < ic.y1) duzeltilen++;
    }
  }
  return { duzeltilen, karli };
}

/** DEM pencerelerinden (nokta türü) bilineer yükseklik; kapsam dışıysa NaN */
export function demYuksekligi(dem: readonly Pencere[], enlem: number, boylam: number): number {
  for (const p of dem) {
    const fx = pikselX(boylam, p.dbp, true);
    const fy = pikselY(enlem, p.dbp, true);
    const x = fx - p.gx0;
    const y = fy - p.gy0;
    if (x >= 0 && y >= 0 && x <= p.genislik - 1 && y <= p.yukseklik - 1) return bilineer(p, 0, fx, fy);
  }
  return NaN;
}

/** DEM karolarından kutuyu kaplayan pencereler (her karo ayrı pencere; nokta türünde kenarlar ortak) */
export async function demPencereleri(dem: readonly KaroKaynagi[], kutu: { bMin: number; enMin: number; bMax: number; enMax: number }): Promise<Pencere[]> {
  const l: Pencere[] = [];
  for (const r of dem) {
    const ar = kutuPikselAraligi(kutu.bMin, kutu.enMin, kutu.bMax, kutu.enMax, r.dereceBasinaPiksel, true, 2);
    const x0 = Math.max(ar.gx0, r.gx0);
    const x1 = Math.min(ar.gx1, r.gx0 + r.genislik);
    const y0 = Math.max(ar.gy0, r.gy0);
    const y1 = Math.min(ar.gy1, r.gy0 + r.yukseklik);
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    l.push(await pencereOku([r], 1, { gx0: x0, gx1: x1, gy0: y0, gy1: y1 }, [0], Float32Array));
  }
  return l;
}

/** S2 pencereleri için bilineer RGB; herhangi bir köşe nodata (0) ise false */
export function s2Bilineer(p: Pencere, fx: number, fy: number, hedef: Float64Array): boolean {
  const x = fx - p.gx0;
  const y = fy - p.gy0;
  if (x < 0 || y < 0 || x > p.genislik - 1 || y > p.yukseklik - 1) return false;
  let x0 = Math.floor(x);
  let y0 = Math.floor(y);
  if (x0 >= p.genislik - 1) x0 = p.genislik - 2;
  if (y0 >= p.yukseklik - 1) y0 = p.yukseklik - 2;
  const u = x - x0;
  const v = y - y0;
  const i = x0 + y0 * p.genislik;
  const w = p.genislik;
  for (let b = 0; b < 3; b++) {
    const d = p.bantlar[b];
    const a00 = d[i], a10 = d[i + 1], a01 = d[i + w], a11 = d[i + w + 1];
    if (a00 === 0 || a10 === 0 || a01 === 0 || a11 === 0) return false;
    hedef[b] = (a00 * (1 - u) + a10 * u) * (1 - v) + (a01 * (1 - u) + a11 * u) * v;
  }
  return true;
}

type Kutu = { eMin: number; nMin: number; eMax: number; nMax: number };

/**
 * A adımları: analiz ızgarası ve tablo. s2: analiz kutusunu kaplayan S2 karoları, wc: WorldCover (yalnız eşik
 * kutusunda okunur), dem: DEM karoları, kural: kar kuralı.
 */
export async function dagIzgarasiKur(
  s2: readonly KaroKaynagi[], wc: KaroKaynagi, dem: readonly KaroKaynagi[], kutu: Kutu, esikKutu: Kutu, kural: KarKurali, ayar: DagAyari = DAG_AYAR,
): Promise<{ tablo: DagTablosu; izgara: DagIzgarasi }> {
  const ar = ayar.aralikM;
  const I0 = Math.floor((kutu.eMin - IZGARA.kokE) / ar);
  const J0 = Math.floor((kutu.nMin - IZGARA.kokN) / ar);
  const NI = Math.ceil((kutu.eMax - IZGARA.kokE) / ar) - I0 + 1;
  const NJ = Math.ceil((kutu.nMax - IZGARA.kokN) / ar) - J0 + 1;
  const N = NI * NJ;
  const E0 = IZGARA.kokE + I0 * ar, N0 = IZGARA.kokN + J0 * ar;
  const cog = new CografiIzgara(E0, N0, ar, NI, NJ, 16);
  const geo = utmKutusuCografi(E0 - ar, N0 - ar, E0 + NI * ar, N0 + NJ * ar);
  const dbpS2 = s2[0].dereceBasinaPiksel / ayar.s2Katsayi;
  let s2p: Pencere | null = await pencereOku(s2, ayar.s2Katsayi, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, dbpS2, false, 3), [0, 1, 2], Uint16Array);
  const geoE = utmKutusuCografi(esikKutu.eMin, esikKutu.nMin, esikKutu.eMax, esikKutu.nMax);
  let wcp: Pencere | null = await pencereOku([wc], 1, kutuPikselAraligi(geoE.bMin, geoE.enMin, geoE.bMax, geoE.enMax, wc.dereceBasinaPiksel, false, 2), [0], Uint8Array);
  let demp: Pencere[] | null = await demPencereleri(dem, geo);

  const z: DagIzgarasi = {
    E0, N0, ar, NI, NJ,
    h: new Float32Array(N).fill(NaN), R: new Float32Array(N), G: new Float32Array(N), B: new Float32Array(N),
    cR: new Float32Array(N), cG: new Float32Array(N), cB: new Float32Array(N), izin: new Float32Array(N), kar: new Float32Array(N),
  };
  const gecerli = new Uint8Array(N);
  const t = new Float64Array(2);
  const rgb = new Float64Array(3);
  const alcak: number[] = [];
  const alcakMavi: number[] = [];
  for (let J = 0; J < NJ; J++) {
    const n = N0 + J * ar;
    const esikSatiri = n >= esikKutu.nMin && n <= esikKutu.nMax;
    for (let I = 0; I < NI; I++) {
      const o = I + J * NI;
      cog.cografi(I, J, t);
      z.h[o] = demYuksekligi(demp, t[0], t[1]);
      if (s2Bilineer(s2p, pikselX(t[1], dbpS2, false), pikselY(t[0], dbpS2, false), rgb)) {
        z.R[o] = rgb[0]; z.G[o] = rgb[1]; z.B[o] = rgb[2];
        gecerli[o] = 1;
      }
      const e = E0 + I * ar;
      if (esikSatiri && e >= esikKutu.eMin && e <= esikKutu.eMax && gecerli[o] && z.h[o] < ayar.hReferansM) {
        const ix = enYakinIndis(wcp, pikselX(t[1], wcp.dbp, false), pikselY(t[0], wcp.dbp, false));
        if (ix >= 0 && (wcp.bantlar[0] as Uint8Array)[ix] === ayar.medyanSinifi) {
          alcak.push(Math.min(rgb[0], rgb[1], rgb[2]));
          alcakMavi.push(rgb[2] / rgb[0]);
        }
      }
    }
  }
  s2p = null; wcp = null; demp = null; // büyük pencereler bırakılır
  const { h, R, G, B } = z;
  alcak.sort((a, b) => a - b);
  alcakMavi.sort((a, b) => a - b);
  if (alcak.length < 1000) throw new Error(`dağ düzeltmesi: eşik kutusunda yalnız ${alcak.length} alçak çıplak hücre`);
  const esikler: Esikler = {
    doymaEsigi: Math.round(yuzdelikSirali(alcak, ayar.yuzdelik)),
    maviEsigi: Math.round(yuzdelikSirali(alcak, ayar.maviYuzdelik)),
    temizEsigi: Math.round(yuzdelikSirali(alcak, ayar.temizYuzdelik)),
    maviOranEsigi: Math.round(yuzdelikSirali(alcakMavi, ayar.maviOranYuzdelik) * 1000) / 1000,
  };

  // kar kuralı ve izin
  for (let J = 1; J < NJ - 1; J++) {
    for (let I = 1; I < NI - 1; I++) {
      const o = I + J * NI;
      if (!Number.isFinite(h[o])) continue;
      const dE = (h[o + 1] - h[o - 1]) / (2 * ar);
      const dN = (h[o + NI] - h[o - NI]) / (2 * ar);
      if (!Number.isFinite(dE) || !Number.isFinite(dN)) continue;
      const ek = egimVeKuzeylik(dE, dN);
      z.kar[o] = karYumusak(kural, h[o], ek.egim, ek.kuzeylik);
      z.izin[o] = smoothstep(ayar.hReferansM - ayar.hGecisM / 2, ayar.hReferansM + ayar.hGecisM / 2, h[o]) * (1 - smoothstep(ayar.tutA, ayar.tutB, z.kar[o]));
    }
  }
  // kar ucu
  const kr: number[] = [], kg: number[] = [], kb: number[] = [];
  for (let o = 0; o < N; o++) {
    if (gecerli[o] && z.kar[o] >= ayar.karUcuKurali && doymusMu(esikler, R[o], G[o], B[o])) { kr.push(R[o]); kg.push(G[o]); kb.push(B[o]); }
  }
  if (kr.length < 50) throw new Error(`dağ düzeltmesi: kar ucu için yalnız ${kr.length} hücre`);
  const karUcu: [number, number, number] = [Math.round(medyan(kr)), Math.round(medyan(kg)), Math.round(medyan(kb))];
  const tabloAra = { ...esikler, karUcu, ayar };

  // temiz renk alanı: yinelemeli maske, Gauss ağırlıklı ortalama, itme-çekme
  // kesin temiz olmayan hücreler (alçaktaki çıplak zeminden daha parlak ya da daha mavi) temiz renge hiç girmez
  const kesinDegil = new Float32Array(N);
  for (let o = 0; o < N; o++) {
    if (!gecerli[o]) continue;
    if (Math.min(R[o], G[o], B[o]) > esikler.temizEsigi || B[o] > esikler.maviOranEsigi * R[o]) kesinDegil[o] = 1;
  }
  let maske = new Float32Array(N);
  const sig = ayar.temizSigmaM / ar;
  const turlar: { karliHucre: number; temizKaynakHucre: number }[] = [];
  for (let tur = 0; ; tur++) {
    const gen = enBuyukSuzgec(maske, NI, NJ, 1);
    const ag = new Float32Array(N);
    for (let o = 0; o < N; o++) ag[o] = gecerli[o] && !kesinDegil[o] ? 1 - Math.min(1, gen[o]) : 0;
    const tp = [R, G, B].map((k) => {
      const d = new Float32Array(N);
      for (let o = 0; o < N; o++) d[o] = k[o] * ag[o];
      return gaussBulanik(d, NI, NJ, sig);
    });
    const c = itCek(tp, gaussBulanik(ag, NI, NJ, sig), NI, NJ, ayar.tamDoluluk);
    z.cR = c[0]; z.cG = c[1]; z.cB = c[2];
    let say = 0, kaynak = 0;
    for (let o = 0; o < N; o++) {
      if (maske[o] > 0.5) say++;
      if (ag[o] > 0.5) kaynak++;
    }
    turlar.push({ karliHucre: say, temizKaynakHucre: kaynak });
    if (tur >= ayar.yineleme) break;
    maske = new Float32Array(N);
    for (let o = 0; o < N; o++) if (gecerli[o]) maske[o] = karMaskesi(tabloAra, R[o], G[o], B[o], z.cR[o], z.cG[o], z.cB[o]);
  }

  let izinli = 0, tutulan = 0, karliIzinli = 0;
  for (let o = 0; o < N; o++) {
    if (z.izin[o] > 0.5) {
      izinli++;
      if (maske[o] > 0.5) karliIzinli++;
    }
    if (z.kar[o] >= ayar.tutA && Number.isFinite(h[o]) && h[o] >= ayar.hReferansM) tutulan++;
  }
  const tablo: DagTablosu = {
    ...esikler,
    karUcu,
    kural,
    ayar,
    analizKutusu: { eMin: E0, nMin: N0, eMax: E0 + (NI - 1) * ar, nMax: N0 + (NJ - 1) * ar },
    esikKutusu: esikKutu,
    istatistik: {
      hucre: N,
      izgara: [NI, NJ],
      gecerli: gecerli.reduce((a, b) => a + b, 0),
      demli: h.reduce((a, v) => a + (Number.isFinite(v) ? 1 : 0), 0),
      alcakCiplakHucre: alcak.length,
      alcakCiplakMinRgbYuzdelik: { p50: Math.round(yuzdelikSirali(alcak, 50)), p90: esikler.temizEsigi, p99: esikler.maviEsigi, p999: esikler.doymaEsigi },
      karUcuHucre: kr.length,
      maskeTurlari: turlar,
      izinliHucre: izinli,
      izinliKarliHucre: karliIzinli,
      karKuralinaBirakilanHucre: tutulan,
    },
  };
  return { tablo, izgara: z };
}
