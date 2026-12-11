// Dağ düzeltmesi (MIMARI.md §5.5): S2 yıllık medyan kompoziti dağda mevsimlik karı ve bloklu dikişleri taşır. S2'nin
// beyaza doyduğu ama WorldCover'ın kar/buz (70) demediği piksellere, AYNI YAMACIN kardan arınmış alt bandındaki 60
// (çıplak) sınıfı piksellerin medyan rengi verilir. Tablo ve çözümleme ızgarası bir kez, Ağrı Dağı çevresindeki
// çözümleme kutusundan çıkarılır ve bütün renk karolarına aynı biçimde uygulanır (karodan ve seviyeden bağımsız).
//
// Tanımlar (renk/liste.json uretim.parametre.dagDuzeltmesi aynı değerleri taşır):
//   doymuş      : min(R,G,B) ≥ doymaEsigi  YA DA  (B ≥ R ve min(R,G,B) ≥ maviEsigi)   (ham, yansıma × 10.000)
//                 İkinci koşul gölgedeki ve karışık kar piksellerini yakalar: bölgedeki çıplak zeminde R > B'dir.
//   doymaEsigi  : çözümleme kutusunda h < hReferansM olan 60 sınıfı piksellerde min(R,G,B)'nin 99,9. yüzdeliği
//                 (alçaktaki en parlak çıplak zemin; üstü kar karışımı sayılır); maviEsigi aynı dağılımın 99. yüzdeliği
//   düzeltilen  : doymuş, h ≥ hReferansM ve WorldCover sınıfı 70 (kar/buz), 80 (su), 50 (yapı) dışında olan piksel.
//                 (Plan yalnız 60 diyordu; 30 ve 100 sınıflı doymuş pikseller düzeltilmeyince dağda beyaz benekler
//                 kalıyordu: ilk üretimde h ≥ 2.500 m'de 3.393 doymuş otlak pikseli.)
//   aynı yamaç  : pikselden DEM'in en dik iniş çizgisi boyunca (30 m adımlarla, en çok 6 km) aşağı inilir; yol üstünde
//                 rastlanan ilk 5 "temiz" 60 pikselinin (min(R,G,B) < temizEsigi = alçaktaki çıplak zeminin 90.
//                 yüzdeliği) bileşen bileşen medyanı pikselin rengi olur. Böylece renk yamacın kendi kardan arınmış alt
//                 bandından gelir ve iniş çizgileri boyunca (dere yatakları gibi) değişir. Temiz eşiği olmadan doyma
//                 sınırının hemen altındaki kar karışımlı açık pikseller alınıyor, güney yüzünde açık renkli dil
//                 biçimli izler kalıyordu (ilk deneme, ciktilar/yuzey/renk-dag-z4.png).
//   yedek       : yol bulunamazsa (çözümleme kutusu dışı, çukur, düzlük) bakı dilimi tablosu: 8 dilim (merkezler 0, 45,
//                 … 315°); hAlt(dilim) = dilimdeki düzeltilecek piksellerin yüksekliklerinin 5. yüzdeliği; alt bant
//                 [hAlt − bantM, hAlt); iki komşu dilim medyanının bakıya göre doğrusal karışımı (eğim < 3° ise genel).

import { IZGARA } from '../../ortak/sozlesme.ts';
import { medyan, yuzdelikSirali } from './arac.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { bilineer, enYakinIndis, kutuPikselAraligi, pencereOku, pikselX, pikselY, type KaroKaynagi, type Pencere } from './raster.ts';

export interface DagDilimi {
  merkezDerece: number;
  hAltM: number | null;
  bantM: number;
  ornek: number;
  medyan: [number, number, number];
  kaynak: 'dilim' | 'genis-bant' | 'genel';
}

export interface DagTablosu {
  doymaEsigi: number;
  maviEsigi: number;
  /** iniş yolunda örnek alınacak pikselin min(R,G,B) üst sınırı (kardan arınmış) */
  temizEsigi: number;
  hReferansM: number;
  medyanSinifi: number;
  haricSiniflar: number[];
  yol: { adimM: number; enCokM: number; ornek: number };
  dilimler: DagDilimi[];
  genelMedyan: [number, number, number];
  cozumlemeKutusu: { eMin: number; nMin: number; eMax: number; nMax: number; aralikM: number; s2Katsayi: number };
  istatistik: Record<string, unknown>;
}

/** Çözümleme ızgarası (bellekte kalır; iniş yolları bunun üstünde yürür). Örnek (I, J): E = E0 + I·ar, N = N0 + J·ar */
export interface DagIzgarasi {
  E0: number; N0: number; ar: number; NI: number; NJ: number;
  h: Float64Array;
  R: Float32Array; G: Float32Array; B: Float32Array;
  sinif: Uint8Array;
  /** 1: geçerli S2 ve DEM */
  gecerli: Uint8Array;
}

export const DAG_VARSAYILAN = {
  hReferansM: 2500, // [tahmin] Doğubayazıt ovası (≈ 1.600 m) ve sarayın (≈ 1.937 m) üstü, kar karışımlı kuşağın altı
  bantM: 300,
  enAzOrnek: 200,
  medyanSinifi: 60,
  haricSiniflar: [70, 80, 50],
  yuzdelik: 99.9,
  maviYuzdelik: 99,
  temizYuzdelik: 90,
  aralikM: 30,
  s2Katsayi: 2,
  yolAdimM: 30,
  yolEnCokM: 6000,
  yolOrnek: 5,
};

const DILIM = 8;

/** Yamacın baktığı yön (derece, kuzeyden saat yönünde) ve eğim (derece) — yükseklik türevlerinden */
export function bakiVeEgim(dhDe: number, dhDn: number): { baki: number; egim: number } {
  const egim = (Math.atan(Math.hypot(dhDe, dhDn)) * 180) / Math.PI;
  // normal yatay bileşeni (−dh/de, −dh/dn): yamaç bu yöne bakar
  let baki = (Math.atan2(-dhDe, -dhDn) * 180) / Math.PI;
  if (baki < 0) baki += 360;
  return { baki, egim };
}

/** Doymuş (kar karışımlı) ham renk mi */
export function doymusMu(t: Readonly<Pick<DagTablosu, 'doymaEsigi' | 'maviEsigi'>>, r: number, g: number, b: number): boolean {
  const m = Math.min(r, g, b);
  return m >= t.doymaEsigi || (b >= r && m >= t.maviEsigi);
}

/** Düzeltilecek sınıf mı (kar/buz, su, yapı değil) */
export function duzeltilenSinif(t: Readonly<Pick<DagTablosu, 'haricSiniflar'>>, s: number): boolean {
  return !t.haricSiniflar.includes(s);
}

/** Bakıya göre iki komşu dilim medyanının karışımı */
export function dagRengi(t: Readonly<DagTablosu>, baki: number, egim: number): [number, number, number] {
  if (egim < 3) return t.genelMedyan;
  const x = baki / (360 / DILIM);
  const s0 = Math.floor(x) % DILIM;
  const s1 = (s0 + 1) % DILIM;
  const u = x - Math.floor(x);
  const a = t.dilimler[s0].medyan;
  const b = t.dilimler[s1].medyan;
  return [a[0] * (1 - u) + b[0] * u, a[1] * (1 - u) + b[1] * u, a[2] * (1 - u) + b[2] * u];
}

/** Izgarada bilineer yükseklik (ızgara birimi); dışarıda NaN */
function izgaraH(z: Readonly<DagIzgarasi>, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x <= z.NI - 1 && y <= z.NJ - 1)) return NaN;
  const i = Math.min(Math.floor(x), z.NI - 2);
  const j = Math.min(Math.floor(y), z.NJ - 2);
  const u = x - i, v = y - j;
  const k = i + j * z.NI;
  return (z.h[k] * (1 - u) + z.h[k + 1] * u) * (1 - v) + (z.h[k + z.NI] * (1 - u) + z.h[k + z.NI + 1] * u) * v;
}

/**
 * (e, n) noktasından en dik iniş çizgisi boyunca yürür; doymamış medyanSinifi örneklerinden ilk 'yolOrnek' tanesinin
 * bileşen medyanını döner. Kutu dışı, düzlük, çukur ya da yeterli örnek yoksa null.
 */
export function inisYoluRengi(t: Readonly<DagTablosu>, z: Readonly<DagIzgarasi>, e: number, n: number): [number, number, number] | null {
  let x = (e - z.E0) / z.ar;
  let y = (n - z.N0) / z.ar;
  const adim = t.yol.adimM / z.ar;
  const enCok = Math.ceil(t.yol.enCokM / t.yol.adimM);
  const r: number[] = [], g: number[] = [], b: number[] = [];
  for (let s = 0; s < enCok; s++) {
    const dx = izgaraH(z, x + 1, y) - izgaraH(z, x - 1, y);
    const dy = izgaraH(z, x, y + 1) - izgaraH(z, x, y - 1);
    const u = Math.hypot(dx, dy);
    if (!(u > 1e-3)) return null; // kutu dışı (NaN) ya da düzlük
    x -= (adim * dx) / u;
    y -= (adim * dy) / u;
    const i = Math.round(x), j = Math.round(y);
    if (i < 0 || j < 0 || i >= z.NI || j >= z.NJ) return null;
    const k = i + j * z.NI;
    if (!z.gecerli[k] || z.sinif[k] !== t.medyanSinifi || Math.min(z.R[k], z.G[k], z.B[k]) >= t.temizEsigi) continue;
    r.push(z.R[k]); g.push(z.G[k]); b.push(z.B[k]);
    if (r.length >= t.yol.ornek) return [medyan(r), medyan(g), medyan(b)];
  }
  return null;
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

/**
 * Tabloyu ve çözümleme ızgarasını çıkarır. s2: kutuyu kaplayan S2 karoları (katsayi düzeyinde okunur), wc: WorldCover,
 * dem: DEM karoları. Kutu UTM'de, aralikM ızgarasıyla (z=5 ızgarasına hizalı) örneklenir.
 */
export async function dagTablosuCikar(
  s2: readonly KaroKaynagi[], wc: KaroKaynagi, dem: readonly KaroKaynagi[],
  kutu: { eMin: number; nMin: number; eMax: number; nMax: number }, ayar = DAG_VARSAYILAN,
): Promise<{ tablo: DagTablosu; izgara: DagIzgarasi }> {
  const ar = ayar.aralikM;
  const I0 = Math.ceil((kutu.eMin - IZGARA.kokE) / ar);
  const J0 = Math.ceil((kutu.nMin - IZGARA.kokN) / ar);
  const NI = Math.floor((kutu.eMax - IZGARA.kokE) / ar) - I0 + 1;
  const NJ = Math.floor((kutu.nMax - IZGARA.kokN) / ar) - J0 + 1;
  const N = NI * NJ;
  const E0 = IZGARA.kokE + I0 * ar, N0 = IZGARA.kokN + J0 * ar;
  const cog = new CografiIzgara(E0, N0, ar, NI, NJ, 16);
  const geo = utmKutusuCografi(E0 - ar, N0 - ar, E0 + NI * ar, N0 + NJ * ar);
  const dbpS2 = s2[0].dereceBasinaPiksel / ayar.s2Katsayi;
  const s2p = await pencereOku(s2, ayar.s2Katsayi, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, dbpS2, false, 3), [0, 1, 2], Uint16Array);
  const wcp = await pencereOku([wc], 1, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, wc.dereceBasinaPiksel, false, 2), [0], Uint8Array);
  const demp = await demPencereleri(dem, geo);

  const z: DagIzgarasi = {
    E0, N0, ar, NI, NJ,
    h: new Float64Array(N), R: new Float32Array(N), G: new Float32Array(N), B: new Float32Array(N),
    sinif: new Uint8Array(N), gecerli: new Uint8Array(N),
  };
  const t = new Float64Array(2);
  const rgb = new Float64Array(3);
  for (let J = 0; J < NJ; J++) {
    for (let I = 0; I < NI; I++) {
      const o = I + J * NI;
      cog.cografi(I, J, t);
      z.h[o] = demYuksekligi(demp, t[0], t[1]);
      const ix = enYakinIndis(wcp, pikselX(t[1], wcp.dbp, false), pikselY(t[0], wcp.dbp, false));
      z.sinif[o] = ix >= 0 ? (wcp.bantlar[0] as Uint8Array)[ix] : 0;
      if (s2Bilineer(s2p, pikselX(t[1], dbpS2, false), pikselY(t[0], dbpS2, false), rgb) && Number.isFinite(z.h[o])) {
        z.R[o] = rgb[0]; z.G[o] = rgb[1]; z.B[o] = rgb[2];
        z.gecerli[o] = 1;
      }
    }
  }
  const { h, R, G, B, sinif, gecerli } = z;
  // bakı ve eğim (merkezî fark)
  const baki = new Float32Array(N).fill(NaN);
  for (let J = 1; J < NJ - 1; J++) {
    for (let I = 1; I < NI - 1; I++) {
      const o = I + J * NI;
      baki[o] = bakiVeEgim((h[o + 1] - h[o - 1]) / (2 * ar), (h[o + NI] - h[o - NI]) / (2 * ar)).baki;
    }
  }
  const minRgb = (o: number) => Math.min(R[o], G[o], B[o]);

  // eşikler: alçaktaki 60 piksellerinin min(RGB) dağılımı
  const alcak: number[] = [];
  for (let o = 0; o < N; o++) if (gecerli[o] && sinif[o] === ayar.medyanSinifi && h[o] < ayar.hReferansM) alcak.push(minRgb(o));
  alcak.sort((a, b) => a - b);
  if (alcak.length < 1000) throw new Error(`dağ düzeltmesi: alçakta yalnız ${alcak.length} çıplak piksel`);
  const esikler = {
    doymaEsigi: Math.round(yuzdelikSirali(alcak, ayar.yuzdelik)),
    maviEsigi: Math.round(yuzdelikSirali(alcak, ayar.maviYuzdelik)),
    temizEsigi: Math.round(yuzdelikSirali(alcak, ayar.temizYuzdelik)),
    haricSiniflar: ayar.haricSiniflar,
  };
  const doymus = (o: number) => doymusMu(esikler, R[o], G[o], B[o]);

  const dilimOf = (b: number) => Math.floor(((b + 180 / DILIM) % 360) / (360 / DILIM));
  const doymusH: number[][] = Array.from({ length: DILIM }, () => []);
  const tumDoymusH: number[] = [];
  const sinifDoyma: Record<string, { doymus: number; toplam: number }> = {};
  for (let o = 0; o < N; o++) {
    if (!gecerli[o] || h[o] < ayar.hReferansM) continue;
    const d = doymus(o);
    const s = String(sinif[o]);
    sinifDoyma[s] ??= { doymus: 0, toplam: 0 };
    sinifDoyma[s].toplam++;
    if (d) sinifDoyma[s].doymus++;
    if (d && duzeltilenSinif(esikler, sinif[o]) && Number.isFinite(baki[o])) {
      doymusH[dilimOf(baki[o])].push(h[o]);
      tumDoymusH.push(h[o]);
    }
  }
  tumDoymusH.sort((a, b) => a - b);
  const genelHAlt = tumDoymusH.length ? yuzdelikSirali(tumDoymusH, 5) : null;

  const adaylar = (s: number | null, alt: number, ust: number) => {
    const r: number[] = [], g: number[] = [], b: number[] = [];
    for (let o = 0; o < N; o++) {
      if (!gecerli[o] || sinif[o] !== ayar.medyanSinifi || doymus(o)) continue;
      if (h[o] < alt || h[o] >= ust || !Number.isFinite(baki[o])) continue;
      if (s !== null && dilimOf(baki[o]) !== s) continue;
      r.push(R[o]); g.push(G[o]); b.push(B[o]);
    }
    return { r, g, b };
  };
  const med = (a: { r: number[]; g: number[]; b: number[] }): [number, number, number] => [Math.round(medyan(a.r)), Math.round(medyan(a.g)), Math.round(medyan(a.b))];

  const genelAlt = genelHAlt ?? ayar.hReferansM + ayar.bantM;
  const genel = adaylar(null, genelAlt - 2 * ayar.bantM, genelAlt);
  if (genel.r.length < ayar.enAzOrnek) throw new Error(`dağ düzeltmesi: genel alt bantta yalnız ${genel.r.length} örnek`);
  const genelMedyan = med(genel);
  const dilimler: DagDilimi[] = [];
  for (let s = 0; s < DILIM; s++) {
    const hs = doymusH[s].sort((a, b) => a - b);
    const hAlt = hs.length >= 50 ? yuzdelikSirali(hs, 5) : genelHAlt;
    let dilim: DagDilimi | null = null;
    if (hAlt !== null) {
      for (const [bant, kaynak] of [[ayar.bantM, 'dilim'], [2 * ayar.bantM, 'genis-bant']] as const) {
        const a = adaylar(s, hAlt - bant, hAlt);
        if (a.r.length >= ayar.enAzOrnek) {
          dilim = { merkezDerece: s * (360 / DILIM), hAltM: Math.round(hAlt), bantM: bant, ornek: a.r.length, medyan: med(a), kaynak };
          break;
        }
      }
    }
    dilimler.push(dilim ?? { merkezDerece: s * (360 / DILIM), hAltM: hAlt === null ? null : Math.round(hAlt), bantM: 2 * ayar.bantM, ornek: genel.r.length, medyan: genelMedyan, kaynak: 'genel' });
  }
  const tablo: DagTablosu = {
    ...esikler,
    hReferansM: ayar.hReferansM,
    medyanSinifi: ayar.medyanSinifi,
    yol: { adimM: ayar.yolAdimM, enCokM: ayar.yolEnCokM, ornek: ayar.yolOrnek },
    dilimler,
    genelMedyan,
    cozumlemeKutusu: { ...kutu, aralikM: ar, s2Katsayi: ayar.s2Katsayi },
    istatistik: {
      ornek: N,
      gecerli: gecerli.reduce((a, b) => a + b, 0),
      alcakCiplakOrnek: alcak.length,
      alcakCiplakMinRgbYuzdelik: { p50: Math.round(yuzdelikSirali(alcak, 50)), p99: esikler.maviEsigi, p999: esikler.doymaEsigi },
      hReferansUstuSinifDoymasi: sinifDoyma,
      duzeltilecekOrnek: tumDoymusH.length,
      duzeltilecekYukseklik: tumDoymusH.length ? { p5: Math.round(yuzdelikSirali(tumDoymusH, 5)), p50: Math.round(yuzdelikSirali(tumDoymusH, 50)), p95: Math.round(yuzdelikSirali(tumDoymusH, 95)) } : null,
      genelAltBant: [Math.round(genelAlt - 2 * ayar.bantM), Math.round(genelAlt)],
      genelOrnek: genel.r.length,
    },
  };
  return { tablo, izgara: z };
}
