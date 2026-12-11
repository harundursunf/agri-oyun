// Gök: HDRI yoksa (?veri=ornek, sentetik) fiziksel açık gök; HDRI varsa onun ölçümü (hdri.ts). P1.
//
// Fiziksel gök üç kaynaklı parçadan kurulur:
//   1. Parlaklık DAĞILIMI: CIE standart genel gök, tip 12 "açık gök, düşük bulanıklık" (CIE S 011/E:2003,
//      ISO 15469): L/L_z = f(χ)·φ(Z) / (f(Z_s)·φ(0)), φ(Z) = 1 + a·e^(b/cos Z),
//      f(χ) = 1 + c·(e^(dχ) − e^(dπ/2)) + e·cos²χ; a = −1, b = −0,32, c = 10, d = −3, e = 0,45.
//      Ufuk parlaması ve güneş çevresi ölçümlere uydurulmuş standart biçimdedir.
//   2. Mutlak DÜZEY: IES açık gök gün ışığı modeli (gunes.ts): gökten yatay aydınlık E_kh ve güneşin
//      doğrudan dik aydınlığı E_dn (klx). Gök, yatay aydınlığı E_kh olacak biçimde ölçeklenir.
//   3. RENK: tek saçılımlı atmosfer (Nishita vd. 1993, "Display of the Earth Taking into Account
//      Atmospheric Scattering"), sisle (atmosfer.ts) AYNI sabitler: Rayleigh β_R, ölçek yükseklikleri ve Mie
//      fazı Bruneton ve Neyret (2008); aerosol düzeyi kademenin görüşünden (Koschmieder). Her pikselin
//      rengi (parlaklığa bölünmüş) ve güneşin yerdeki rengi buradan. Atmosfer dışındaki güneş: etkin
//      sıcaklık 5.772 K (IAU 2015 B3), CIE gün ışığı eğrisi yaklaşımıyla sRGB.
//      Tek saçılım parlaklığı düşük verir (çoklu saçılım yok); bu yüzden yalnız rengi kullanılır.
// Güneş diski gökte yok: güneş ayrı ışık (SunLight); ortam ışığında iki kez sayılmaz.
// Ufkun altı: zemin, Lambert yansıtıcı: L = albedo · E_yatay / π.
// Birimler: parlaklık kcd/m², aydınlık klx.

import { DataTexture, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat } from 'three';
import { yarima } from '../varlik/hdr.ts';
import { AEROSOL_OLCEK_M, RAYLEIGH_DENIZ, RAYLEIGH_OLCEK_M, aerosolSonumu, BASVURU_YUKSEKLIGI_M } from './atmosfer.ts';
import { gokYonu, gunIsigiRengi, parlaklik } from './gunes.ts';

/** CIE S 011/E:2003 tip 12 (açık gök, düşük bulanıklık) */
export const CIE_TIP_12 = { a: -1, b: -0.32, c: 10, d: -3, e: 0.45 } as const;

function cieGradasyon(cosZ: number): number {
  return 1 + CIE_TIP_12.a * Math.exp(CIE_TIP_12.b / Math.max(cosZ, 1e-4));
}

function cieIndikatris(chi: number): number {
  const k = CIE_TIP_12;
  const c = Math.cos(chi);
  return 1 + k.c * (Math.exp(k.d * chi) - Math.exp((k.d * Math.PI) / 2)) + k.e * c * c;
}

export interface Yon { x: number; y: number; z: number }

/** Gök ölçümü: HDRI ya da fiziksel gökten; birimleri aynı dokunun birimleri */
export interface GokOlcumu {
  kaynak: 'atmosfer' | 'hdri';
  /** Eşdikdörtgen HalfFloat doku (güneşsiz, zemini düzeltilmiş); PMREM'e verilir */
  doku: DataTexture;
  /** HDRI'yi döndürme açısı (radyan; scene.backgroundRotation.y ve environmentRotation.y) */
  donusY: number;
  /** Sahne çerçevesinde (döndürmeden sonra) güneş yönü, birim */
  gunesYonu: Yon;
  /** Güneşin yerdeki rengi (doğrusal sRGB, parlaklığı 1) */
  gunesRengi: [number, number, number];
  /** Güneşin yerdeki dik aydınlığı (doku birimi × sr) = SunLight.intensity */
  gunesAydinligi: number;
  /** Gökten yatay düzleme gelen aydınlık (güneş hariç) */
  gokAydinligiYatay: number;
  /** Ufuk parlaklığı (0–4° yükseklik ortalaması, doğrusal sRGB): sis rengi */
  ufukRengi: [number, number, number];
  gunesAzimutDerece: number;
  gunesYukseklikDerece: number;
}

/** Bruneton ve Neyret (2008) */
export const YER_YARICAPI_M = 6_360_000;
export const ATMOSFER_UST_M = 6_420_000;
/** Mie fazı asimetrisi g (Bruneton ve Neyret 2008) */
export const MIE_G = 0.8;
/** Aerosol tek saçılım albedosu: β_M,sönüm = β_M,saçılım / 0,9 (Bruneton ve Neyret 2008) */
export const MIE_ALBEDO = 0.9;
/** Güneş'in etkin sıcaklığı (K), IAU 2015 Karar B3 */
export const GUNES_ETKIN_SICAKLIGI = 5_772;

export interface FizikselGokAyari {
  gunesAzimutDerece: number;
  gunesYukseklikDerece: number;
  /** Güneşin yerdeki doğrudan dik aydınlığı (klx) */
  dikAydinlik: number;
  /** Gökten yatay aydınlık (klx) */
  gokAydinligi: number;
  /** Gözlemcinin rakımı (m) */
  gozlemciM: number;
  /** Ovadaki yatay görüş (m): aerosol düzeyi (atmosfer.ts) */
  gorusM: number;
  zeminAlbedo: [number, number, number];
  /** Doku genişliği (yükseklik yarısı); PMREM yüzü genişlik/4 olur */
  genislik?: number;
}

const BAKIS_ORNEK = 48;
/** Gök tablosu: yükseklik (√ eşlemeli, ufka sık) × güneşe göre azimut farkı (0–π) */
const TABLO_E = 96;
const TABLO_A = 64;

/** Rayleigh fazı: 3/(16π)·(1 + μ²) */
function rayleighFazi(mu: number): number {
  return (3 / (16 * Math.PI)) * (1 + mu * mu);
}

/** Mie fazı, Cornette-Shanks (Bruneton ve Neyret 2008, denk. 4) */
function mieFazi(mu: number, g: number): number {
  const g2 = g * g;
  return ((3 / (8 * Math.PI)) * ((1 - g2) * (1 + mu * mu))) / ((2 + g2) * (1 + g2 - 2 * g * mu) ** 1.5);
}

export function fizikselGok(a: FizikselGokAyari): GokOlcumu {
  const W = a.genislik ?? 1024;
  const H = W / 2;
  const s = gokYonu(a.gunesAzimutDerece, a.gunesYukseklikDerece);
  const sinA = Math.sin((a.gunesYukseklikDerece * Math.PI) / 180);
  const betaR = RAYLEIGH_DENIZ;
  // Aerosol: ovadaki sönümden deniz düzeyine
  const mieSonum0 = aerosolSonumu(a.gorusM) * Math.exp(BASVURU_YUKSEKLIGI_M / AEROSOL_OLCEK_M);
  const mieSacilim0 = mieSonum0 * MIE_ALBEDO;
  const E0 = gunIsigiRengi(GUNES_ETKIN_SICAKLIGI);

  /** h yüksekliğinden güneşe optik derinlik (kanal başına), düzlem-paralel */
  const gunesOD = (h: number, k: number) =>
    (betaR[k] * RAYLEIGH_OLCEK_M * Math.exp(-h / RAYLEIGH_OLCEK_M) +
      mieSonum0 * AEROSOL_OLCEK_M * Math.exp(-h / AEROSOL_OLCEK_M)) / sinA;

  const r0 = YER_YARICAPI_M + a.gozlemciM;

  /** Gözlemciden d yönündeki gökyüzü parlaklığı (tek saçılım), kanal başına */
  function bakis(dy: number, mu: number, cikti: number[]): void {
    // Atmosfer üstüne uzaklık: |o + t·d| = R_ust, o = (0, r0, 0)
    const b = r0 * dy;
    const c = r0 * r0 - ATMOSFER_UST_M * ATMOSFER_UST_M;
    const L = -b + Math.sqrt(b * b - c);
    const pR = rayleighFazi(mu);
    const pM = mieFazi(mu, MIE_G);
    let odR = 0;
    let odM = 0;
    let oncekiT = 0;
    const top = [0, 0, 0];
    for (let i = 0; i < BAKIS_ORNEK; i++) {
      const u = (i + 0.5) / BAKIS_ORNEK;
      const t = L * u * u;
      const ds = (2 * L * u) / BAKIS_ORNEK;
      // Örneğin yarıçapı (kosinüs teoremi): r² = r0² + t² + 2·r0·t·dy
      const h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * dy) - YER_YARICAPI_M;
      const rhoR = Math.exp(-h / RAYLEIGH_OLCEK_M);
      const rhoM = Math.exp(-h / AEROSOL_OLCEK_M);
      // Gözlemciden örneğe optik derinlik (orta nokta kuralı)
      const adim = t - oncekiT;
      odR += rhoR * adim;
      odM += rhoM * adim;
      oncekiT = t;
      for (let k = 0; k < 3; k++) {
        const tau = betaR[k] * odR + mieSonum0 * odM + gunesOD(h, k);
        top[k] += Math.exp(-tau) * (betaR[k] * rhoR * pR + mieSacilim0 * rhoM * pM) * ds;
      }
    }
    for (let k = 0; k < 3; k++) cikti[k] = top[k] * E0[k];
  }

  // Tablo: satır = yükseklik (e = (i/(TABLO_E−1))² · 90°), sütun = güneşe göre azimut farkı
  const tablo = new Float32Array(TABLO_E * TABLO_A * 3);
  const c = [0, 0, 0];
  const sunYatay = Math.hypot(s.x, s.z);
  for (let i = 0; i < TABLO_E; i++) {
    const e = (i / (TABLO_E - 1)) ** 2 * (Math.PI / 2);
    const dy = Math.max(Math.sin(e), 1e-4);
    const dYatay = Math.cos(e);
    for (let j = 0; j < TABLO_A; j++) {
      const fark = (j / (TABLO_A - 1)) * Math.PI;
      const mu = dYatay * sunYatay * Math.cos(fark) + dy * s.y;
      bakis(dy, mu, c);
      const o = (i * TABLO_A + j) * 3;
      tablo[o] = c[0];
      tablo[o + 1] = c[1];
      tablo[o + 2] = c[2];
    }
  }
  const tabloOku = (e: number, fark: number, k: number): number => {
    const fi = Math.sqrt(Math.max(0, e) / (Math.PI / 2)) * (TABLO_E - 1);
    const fj = (Math.abs(fark) / Math.PI) * (TABLO_A - 1);
    const i0 = Math.min(TABLO_E - 2, Math.floor(fi));
    const j0 = Math.min(TABLO_A - 2, Math.floor(fj));
    const ti = fi - i0;
    const tj = fj - j0;
    const v = (i: number, j: number) => tablo[(i * TABLO_A + j) * 3 + k];
    return (v(i0, j0) * (1 - tj) + v(i0, j0 + 1) * tj) * (1 - ti) + (v(i0 + 1, j0) * (1 - tj) + v(i0 + 1, j0 + 1) * tj) * ti;
  };

  const veri = new Float32Array(W * H * 4);
  const cieSifir = cieIndikatris(Math.PI / 2 - (a.gunesYukseklikDerece * Math.PI) / 180) * cieGradasyon(1);
  const dOmegaSabit = ((2 * Math.PI) / W) * (Math.PI / H);
  const gunesFi = Math.atan2(s.z, s.x);
  let gokYatay = 0;
  const gokRgb = [0, 0, 0];
  const ufuk = [0, 0, 0];
  let ufukW = 0;
  for (let j = H / 2; j < H; j++) {
    const e = ((j + 0.5) / H - 0.5) * Math.PI;
    const dOmega = dOmegaSabit * Math.cos(e);
    const sinE = Math.sin(e);
    for (let i = 0; i < W; i++) {
      const fi = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      let fark = fi - gunesFi;
      fark = Math.atan2(Math.sin(fark), Math.cos(fark));
      const o = (i + j * W) * 4;
      const r = tabloOku(e, fark, 0), g = tabloOku(e, fark, 1), b = tabloOku(e, fark, 2);
      const l = parlaklik(r, g, b);
      // CIE dağılımı (göreli; sonra E_kh'ye ölçeklenir) × tek saçılım rengi
      const cosZ = Math.sin(e);
      const chi = Math.acos(Math.min(1, Math.max(-1,
        Math.cos(e) * (Math.cos(fi) * s.x + Math.sin(fi) * s.z) + cosZ * s.y)));
      const L = (cieIndikatris(chi) * cieGradasyon(cosZ)) / cieSifir;
      veri[o] = (L * r) / l;
      veri[o + 1] = (L * g) / l;
      veri[o + 2] = (L * b) / l;
      veri[o + 3] = 1;
      const R = veri[o], G = veri[o + 1], B = veri[o + 2];
      gokYatay += parlaklik(R, G, B) * sinE * dOmega;
      gokRgb[0] += R * sinE * dOmega;
      gokRgb[1] += G * sinE * dOmega;
      gokRgb[2] += B * sinE * dOmega;
      if (e < (4 * Math.PI) / 180) {
        const w = Math.cos(e);
        ufuk[0] += R * w;
        ufuk[1] += G * w;
        ufuk[2] += B * w;
        ufukW += w;
      }
    }
  }

  // Gök: yatay aydınlık IES E_kh olsun
  const olcek = a.gokAydinligi / gokYatay;
  for (let j = H / 2; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const o = (i + j * W) * 4;
      veri[o] *= olcek;
      veri[o + 1] *= olcek;
      veri[o + 2] *= olcek;
    }
  }
  for (let k = 0; k < 3; k++) {
    gokRgb[k] *= olcek;
    ufuk[k] *= olcek;
  }
  gokYatay *= olcek;

  // Güneş: düzey IES E_dn, renk atmosfer dışı × tek saçılım geçirgenliği
  const gecen = [0, 1, 2].map((k) => E0[k] * Math.exp(-gunesOD(a.gozlemciM, k)));
  const gl = parlaklik(gecen[0], gecen[1], gecen[2]);
  const gunesRengi: [number, number, number] = [gecen[0] / gl, gecen[1] / gl, gecen[2] / gl];
  const gunesAydinligi = a.dikAydinlik;
  zeminDoldur(veri, W, H, a.zeminAlbedo, [0, 1, 2].map((k) => gunesAydinligi * gunesRengi[k] * sinA + gokRgb[k]), 0, H / 2);

  return {
    kaynak: 'atmosfer',
    doku: yarimDokuya(veri, W, H, false),
    donusY: 0,
    gunesYonu: s,
    gunesRengi,
    gunesAydinligi,
    gokAydinligiYatay: gokYatay,
    ufukRengi: [ufuk[0] / ufukW, ufuk[1] / ufukW, ufuk[2] / ufukW],
    gunesAzimutDerece: a.gunesAzimutDerece,
    gunesYukseklikDerece: a.gunesYukseklikDerece,
  };
}

/** Satır [bas, bit) aralığını Lambert zemin parlaklığıyla doldurur: L = albedo · E / π */
export function zeminDoldur(
  veri: Float32Array, W: number, _H: number, albedo: readonly number[], aydinlikRgb: readonly number[], bas: number, bit: number,
): void {
  const r = (albedo[0] * aydinlikRgb[0]) / Math.PI;
  const g = (albedo[1] * aydinlikRgb[1]) / Math.PI;
  const b = (albedo[2] * aydinlikRgb[2]) / Math.PI;
  for (let j = bas; j < bit; j++) {
    for (let i = 0; i < W; i++) {
      const o = (i + j * W) * 4;
      veri[o] = r;
      veri[o + 1] = g;
      veri[o + 2] = b;
      veri[o + 3] = 1;
    }
  }
}

/** Float32 RGBA → HalfFloat eşdikdörtgen doku */
export function yarimDokuya(veri: Float32Array, W: number, H: number, flipY: boolean): DataTexture {
  const yarim = new Uint16Array(veri.length);
  for (let i = 0; i < veri.length; i++) yarim[i] = yarima(Math.min(veri[i], 65_000));
  const d = new DataTexture(yarim, W, H, RGBAFormat, HalfFloatType);
  d.flipY = flipY;
  d.mapping = EquirectangularReflectionMapping;
  d.colorSpace = LinearSRGBColorSpace;
  d.minFilter = LinearFilter;
  d.magFilter = LinearFilter;
  d.generateMipmaps = false;
  d.needsUpdate = true;
  return d;
}
