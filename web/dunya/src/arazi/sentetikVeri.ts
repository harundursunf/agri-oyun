// Sentetik dünya verisi (MIMARI.md §5.6, §10.5): GERÇEK VERİ DEĞİLDİR.
//
// Aynı üreticiler iki yerde çalışır:
//   - araclar/sentetik.ts: statik/dunya/sentetik/** dosyalarını yazar (npm run sentetik; CI ve testler).
//   - arazi/isci.ts: ?veri=ornek'te ağ olmadan karoları bellekte üretir; ayrıca v1'de P3 verisi (renk, örtü)
//     yoksa yükseklik karolarından renk ve örtü üretir.
// Hepsi belirleyicidir: aynı adres → aynı bayt. Gürültüler dünya koordinatının (UTM) işlevidir; karo
// kenarlarında dikiş olmaz.
//
// Yükseklik: ortak/test/analitik-arazi.ts (rampa, yamaç, basamak, tepeler, uzak dağ).
// Renk paleti: araclar/_arastirma/s2-saray-6km.png (saray çevresinin Sentinel-2 görüntüsü) üzerinden göz
// kararıyla seçildi [tahmin]; yalnız sentetik dünyanın makul görünmesi için.
// Saf kod: three, DOM ve node:* içe aktarmaz.

import {
  IZGARA, type BolgeTanimi, type Karo, type KaroAdresi, type KarKurali, type Uretim, type UtmNokta,
} from '../../../../ortak/sozlesme.ts';
import { KARO_ORNEK, kenar, ornekKonumu } from '../../../../ortak/izgara.ts';
import { ANALITIK, analitikYukseklik } from '../../../../ortak/test/analitik-arazi.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';
import { VARSAYILAN_KAR, karAgirligi, yumusakBasamak } from './kar.ts';

export type YukseklikIslevi = (e: number, n: number) => number;
type Kutu = { x0: number; x1: number; y0: number; y1: number };

/**
 * Kapsam (karo adresleri). Gerçek verinin düzenine göre (MIMARI.md §4.3, §5.4, §5.5):
 *   yuks: z=3 ufuk kutusu, z=4 ve z=5 yakın kutu, z=6–8 analitik parçaların (rampa, yamaç, basamak) çevresi.
 *   ortu: z=5 oynanabilir alan + 8 km, z=6 oynanabilir alan + 2 km.
 *   renk: z=3 ufuk kutusu, z=4 yakın kutu, z=5 oynanabilir alan + 8 km.
 */
export const SENTETIK_KAPSAM: Record<'yuks' | 'ortu' | 'renk', Record<number, Kutu>> = {
  yuks: {
    3: { x0: 4, x1: 7, y0: 2, y1: 5 },
    4: { x0: 10, x1: 15, y0: 6, y1: 10 },
    5: { x0: 20, x1: 31, y0: 12, y1: 21 },
    6: { x0: 49, x1: 49, y0: 32, y1: 32 },
    7: { x0: 98, x1: 98, y0: 64, y1: 65 },
    8: { x0: 196, x1: 197, y0: 129, y1: 130 },
  },
  ortu: {
    5: { x0: 22, x1: 26, y0: 14, y1: 18 },
    6: { x0: 46, x1: 50, y0: 30, y1: 35 },
  },
  renk: {
    3: { x0: 4, x1: 7, y0: 2, y1: 5 },
    4: { x0: 10, x1: 15, y0: 6, y1: 10 },
    5: { x0: 22, x1: 26, y0: 14, y1: 18 },
  },
};

/** liste.json'daki karolar alanı: { "z": [[x, y], …] } */
export function sentetikKarolar(katman: 'yuks' | 'ortu' | 'renk'): Record<string, [number, number][]> {
  const s: Record<string, [number, number][]> = {};
  for (const [z, k] of Object.entries(SENTETIK_KAPSAM[katman])) {
    const l: [number, number][] = [];
    for (let y = k.y0; y <= k.y1; y++) for (let x = k.x0; x <= k.x1; x++) l.push([x, y]);
    s[z] = l;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Gürültü (belirleyici, 32 bit tamsayı karması)
// ---------------------------------------------------------------------------

function karistir(a: number): number {
  let x = a | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** [0, 1) */
export function karma2(ix: number, iy: number, tohum: number): number {
  return karistir(Math.imul(ix | 0, 374_761_393) ^ Math.imul(iy | 0, 668_265_263) ^ Math.imul(tohum | 0, 1_442_695_041)) / 4_294_967_296;
}

function yumusat(t: number): number {
  return t * t * (3 - 2 * t);
}

const sar = (a: number, d: number) => (d > 0 ? ((a % d) + d) % d : a);

/** Değer gürültüsü [0, 1]; donemX/donemY > 0 ise ızgara dönemli (döşenebilir doku için) */
export function degerGurultusu(x: number, y: number, tohum: number, donemX = 0, donemY = donemX): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = yumusat(x - ix);
  const v = yumusat(y - iy);
  const x0 = sar(ix, donemX), x1 = sar(ix + 1, donemX), y0 = sar(iy, donemY), y1 = sar(iy + 1, donemY);
  const a = karma2(x0, y0, tohum), b = karma2(x1, y0, tohum), c = karma2(x0, y1, tohum), d = karma2(x1, y1, tohum);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Kesirli Brown hareketi [0, 1]. donemX/donemY: ilk oktavın dönemi (her oktavda iki katı); 0 dönemsiz */
export function fbm(x: number, y: number, oktav: number, tohum: number, donemX = 0, donemY = donemX): number {
  let t = 0, g = 1, top = 0, f = 1;
  for (let o = 0; o < oktav; o++) {
    t += g * degerGurultusu(x * f, y * f, tohum + o * 101, donemX * f, donemY * f);
    top += g;
    g *= 0.5;
    f *= 2;
  }
  return t / top;
}

/** Dönemli Worley: en yakın öznitelik noktasına uzaklık (hücre biriminde) */
function worley(x: number, y: number, tohum: number, donem: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let enYakin = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const hx = ((cx % donem) + donem) % donem, hy = ((cy % donem) + donem) % donem;
      const px = cx + karma2(hx, hy, tohum), py = cy + karma2(hx, hy, tohum + 7);
      const d = Math.hypot(px - x, py - y);
      if (d < enYakin) enYakin = d;
    }
  }
  return enYakin;
}

// ---------------------------------------------------------------------------
// Örtü ağırlıkları (yükseklik ve eğimden): otlak, çıplak, tarla, yapılaşmış
// ---------------------------------------------------------------------------

/** Doğubayazıt kasaba merkezi (MIMARI.md §4.3); sentetik dünyada yerleşim lekesi buraya konur */
const KASABA = { e: 420_898, n: 4_378_034 };

export interface OrtuPayi { otlak: number; ciplak: number; tarla: number; yapi: number }

/**
 * Bir noktanın örtü payları (toplam 1). yerlesim: analitik dünyanın uydurma öğeleri (220 × 170 m'lik tarla
 * hücreleri ve kasaba lekesi) eklensin mi. Gerçek yükseklikten üretimde (P3 verisi yokken) eklenmez: tarlaların
 * ve yerleşimin gerçek yerini bilmiyoruz; yalnız eğim ve yükseklikten doğal örtü kalır.
 */
export function ortuPayi(e: number, n: number, h: number, egim: number, yerlesim: boolean, c: OrtuPayi): OrtuPayi {
  const g1 = fbm(e / 700, n / 700, 3, 11);
  const g2 = fbm(e / 140, n / 140, 2, 23);
  let ciplak = Math.min(1, yumusakBasamak(9, 26, egim) + 0.45 * yumusakBasamak(0.52, 0.78, g1) + 0.25 * yumusakBasamak(2_600, 3_400, h));
  // Tarlalar (yalnız analitik dünyada): ovada (eğim < 5°, 2.100 m altı), 220 × 170 m'lik hücrelerin bir kısmı
  let tarla = 0;
  if (yerlesim && egim < 6 && h < 2_150) {
    const hx = Math.floor(e / 220), hy = Math.floor(n / 170);
    const sec = karma2(hx, hy, 31);
    const sarayaUzak = Math.hypot(e - ANALITIK.merkez.e, n - ANALITIK.merkez.n) > 700;
    if (sec < 0.32 && sarayaUzak) tarla = 0.9 * (1 - yumusakBasamak(3, 6, egim)) * (1 - yumusakBasamak(2_050, 2_150, h));
  }
  let yapi = 0;
  if (yerlesim) {
    const d = Math.hypot(e - KASABA.e, n - KASABA.n);
    yapi = yumusakBasamak(1_900, 700, d) * (0.55 + 0.45 * g2);
  }
  tarla *= 1 - yapi;
  ciplak *= 1 - Math.max(tarla, yapi);
  const otlak = Math.max(0, 1 - ciplak - tarla - yapi);
  const top = otlak + ciplak + tarla + yapi;
  c.otlak = otlak / top;
  c.ciplak = ciplak / top;
  c.tarla = tarla / top;
  c.yapi = yapi / top;
  return c;
}

/** Payları, toplamı tam 255 olan dört bayta çevirir (en büyük artık yöntemi) */
export function paylariBayta(p: Readonly<OrtuPayi>, cikti: Uint8Array, o: number): void {
  const d = [p.otlak * 255, p.ciplak * 255, p.tarla * 255, p.yapi * 255];
  const t = d.map(Math.floor);
  let kalan = 255 - (t[0] + t[1] + t[2] + t[3]);
  while (kalan > 0) {
    let en = 0, enArtik = -1;
    for (let k = 0; k < 4; k++) {
      const artik = d[k] - t[k];
      if (artik > enArtik) { enArtik = artik; en = k; }
    }
    t[en]++;
    d[en] = t[en]; // aynı kanala ikinci kez verilmesin
    kalan--;
  }
  cikti[o] = t[0]; cikti[o + 1] = t[1]; cikti[o + 2] = t[2]; cikti[o + 3] = t[3];
}

// ---------------------------------------------------------------------------
// Yükseklik ve örtü karoları
// ---------------------------------------------------------------------------

export const YUKS_OLCEK = Math.fround(0.1);

/** h(e, n)'yi 259² örneğe örnekler; u16, 0,1 m (MIMARI.md §5.4) */
export function yuksKaroUret(adres: Readonly<KaroAdresi>, h: YukseklikIslevi = analitikYukseklik): Karo {
  const n = KARO_ORNEK;
  const veri = new Uint16Array(n * n);
  let enAz = Infinity, enCok = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = ornekKonumu(adres, i, j);
      const ham = Math.min(65_535, Math.max(0, Math.round(h(p.e, p.n) / 0.1)));
      veri[i + j * n] = ham;
      if (ham < enAz) enAz = ham;
      if (ham > enCok) enCok = ham;
    }
  }
  return {
    katman: 'yuks', adres: { ...adres }, n, kanal: 1, olcek: YUKS_OLCEK, ofset: 0,
    hMin: Math.fround(enAz * YUKS_OLCEK), hMax: Math.fround(enCok * YUKS_OLCEK), hata: 0, bayrak: 0, veri,
  };
}

/** Eğim (derece) ve kuzeye bakış, sonlu farkla */
function egimHesapla(h: YukseklikIslevi, e: number, n: number, adim: number): { egim: number; kuzey: number } {
  const he = (h(e + adim, n) - h(e - adim, n)) / (2 * adim);
  const hn = (h(e, n + adim) - h(e, n - adim)) / (2 * adim);
  // normal ∝ (−he, 1, hn) (yerel: z güney); kuzeye bakış = −nz / |nyatay|
  const egim = (Math.atan(Math.hypot(he, hn)) * 180) / Math.PI;
  const kuzey = -hn / Math.sqrt(he * he + hn * hn + 0.01);
  return { egim, kuzey };
}

/** Örtü karosu: u8 × 4, her örnekte toplam 255 (R otlak, G çıplak, B tarla, A yapılaşmış) */
export function ortuKaroUret(adres: Readonly<KaroAdresi>, h: YukseklikIslevi = analitikYukseklik, yerlesim = true): Karo {
  const n = KARO_ORNEK;
  const veri = new Uint8Array(n * n * 4);
  const aralik = kenar(adres.z) / IZGARA.hucre;
  const adim = Math.max(2, aralik / 2);
  const p: OrtuPayi = { otlak: 0, ciplak: 0, tarla: 0, yapi: 0 };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = ornekKonumu(adres, i, j);
      const hh = h(k.e, k.n);
      const { egim } = egimHesapla(h, k.e, k.n, adim);
      ortuPayi(k.e, k.n, hh, egim, yerlesim, p);
      paylariBayta(p, veri, (i + j * n) * 4);
    }
  }
  return { katman: 'ortu', adres: { ...adres }, n, kanal: 4, olcek: 1, ofset: 0, hMin: 0, hMax: 0, hata: 0, bayrak: 0, veri };
}

// ---------------------------------------------------------------------------
// Renk karosu (makro renk, sRGB baytları). 512 × 512, her yanda 2 piksel önlük; iç 508 piksel karoyu kaplar.
// ---------------------------------------------------------------------------

/** sRGB renkleri [tahmin: s2-saray-6km.png'ye göz kararı] */
const PALET = {
  acikToprak: [196, 176, 146],
  kuruOt: [181, 158, 121],
  kizilToprak: [164, 123, 96],
  koyuToprak: [131, 108, 87],
  kirec: [214, 204, 186],
  kaya: [124, 117, 108],
  tarla: [148, 142, 104],
  surulmus: [126, 110, 90],
  yerlesim: [168, 150, 141],
  cati: [158, 98, 82],
  kar: [236, 239, 242],
} as const;

type Rgb = readonly [number, number, number];

/** Örnek konumu: piksel k'nın merkezinin karo içindeki kesri (0 batı/kuzey kenarı, 1 doğu/güney) */
export function renkPikselKesri(k: number, boy: number): number {
  const s = boy / 512;
  return ((k + 0.5) / s - 2) / 508;
}

/**
 * Makro renk karosu (RGBA, A = 255), satır 0 kuzey. kar: renkte kullanılacak kar kuralı.
 * Ağır alanlar (yükseklik, eğim) 4 pikselde bir hesaplanıp aradeğerlenir; dokusal gürültü her pikselde.
 */
export function renkUret(
  adres: Readonly<KaroAdresi>, boy: number, h: YukseklikIslevi = analitikYukseklik, yerlesim = true,
  kar: Readonly<KarKurali> = VARSAYILAN_KAR,
): Uint8Array {
  const kn = kenar(adres.z);
  const e0 = IZGARA.kokE + adres.x * kn;
  const n1 = IZGARA.kokN + (adres.y + 1) * kn;
  const ADIM = 4;
  const G = Math.ceil(boy / ADIM) + 2;
  const pikselM = kn / (508 * (boy / 512));
  const gH = new Float64Array(G * G);
  const gEgim = new Float64Array(G * G);
  const gKuzey = new Float64Array(G * G);
  const fark = Math.max(2, pikselM * ADIM * 0.5);
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const px = (gx - 1) * ADIM, py = (gy - 1) * ADIM;
      const e = e0 + renkPikselKesri(px, boy) * kn;
      const n = n1 - renkPikselKesri(py, boy) * kn;
      const s = gx + gy * G;
      gH[s] = h(e, n);
      const eg = egimHesapla(h, e, n, fark);
      gEgim[s] = eg.egim;
      gKuzey[s] = eg.kuzey;
    }
  }
  const cikti = new Uint8Array(boy * boy * 4);
  const p: OrtuPayi = { otlak: 0, ciplak: 0, tarla: 0, yapi: 0 };
  const renk = [0, 0, 0];
  const karis = (c: Rgb, w: number) => {
    renk[0] += c[0] * w; renk[1] += c[1] * w; renk[2] += c[2] * w;
  };
  for (let py = 0; py < boy; py++) {
    const fy = py / ADIM + 1;
    const gy = Math.min(G - 2, Math.floor(fy));
    const ty = fy - gy;
    const n = n1 - renkPikselKesri(py, boy) * kn;
    for (let px = 0; px < boy; px++) {
      const fx = px / ADIM + 1;
      const gx = Math.min(G - 2, Math.floor(fx));
      const tx = fx - gx;
      const s = gx + gy * G;
      const ara = (d: Float64Array) =>
        (d[s] * (1 - tx) + d[s + 1] * tx) * (1 - ty) + (d[s + G] * (1 - tx) + d[s + G + 1] * tx) * ty;
      const hh = ara(gH);
      const egim = ara(gEgim);
      const kuzey = ara(gKuzey);
      const e = e0 + renkPikselKesri(px, boy) * kn;
      ortuPayi(e, n, hh, egim, yerlesim, p);
      const g1 = fbm(e / 260, n / 260, 3, 41);
      const g2 = fbm(e / 45, n / 45, 2, 43);
      const kirecPayi = yumusakBasamak(0.62, 0.8, fbm(e / 900, n / 900, 2, 47));
      renk[0] = renk[1] = renk[2] = 0;
      // otlak: kuru ot ile açık toprak arası
      const ot = p.otlak;
      karis(PALET.kuruOt, ot * (0.55 + 0.45 * g1));
      karis(PALET.acikToprak, ot * 0.45 * (1 - g1));
      // çıplak: kızıl/koyu toprak, yer yer açık renkli kireç
      const ci = p.ciplak;
      karis(PALET.kizilToprak, ci * (1 - kirecPayi) * g1);
      karis(PALET.koyuToprak, ci * (1 - kirecPayi) * (1 - g1));
      karis(PALET.kirec, ci * kirecPayi);
      // tarla: ekili ya da sürülmüş (hücre başına)
      const ekili = karma2(Math.floor(e / 220), Math.floor(n / 170), 37) < 0.55;
      karis(ekili ? PALET.tarla : PALET.surulmus, p.tarla);
      // yerleşim: sokak ve çatı karışımı
      karis(g2 > 0.62 ? PALET.cati : PALET.yerlesim, p.yapi);
      // eğimde kaya, yükseklikte kar
      const kaya = yumusakBasamak(30, 48, egim);
      const karW = karAgirligi(kar, hh, egim, kuzey);
      const ince = 0.9 + 0.2 * g2;
      for (let c = 0; c < 3; c++) {
        let v = renk[c] * ince;
        v = v * (1 - kaya) + PALET.kaya[c] * (0.85 + 0.3 * g2) * kaya;
        v = v * (1 - karW) + PALET.kar[c] * karW;
        renk[c] = v;
      }
      const o = (px + py * boy) * 4;
      cikti[o] = Math.min(255, Math.max(0, Math.round(renk[0])));
      cikti[o + 1] = Math.min(255, Math.max(0, Math.round(renk[1])));
      cikti[o + 2] = Math.min(255, Math.max(0, Math.round(renk[2])));
      cikti[o + 3] = 255;
    }
  }
  return cikti;
}

// ---------------------------------------------------------------------------
// Detay dokuları (döşenebilir, boy × boy). Sentetik: P3'ün Poly Haven dokularının yerine.
// ---------------------------------------------------------------------------

export const DETAY_KATMANLARI = ['otlak', 'ciplak', 'tarla', 'yol', 'kaya', 'kar'] as const;
export type DetayKatmani = (typeof DETAY_KATMANLARI)[number];

/** Katmanın fiziksel boyu (m, bir tekrar) [tahmin] */
export const SENTETIK_DOKU_OLCUSU: Record<DetayKatmani, number> = {
  otlak: 2.5, ciplak: 3, tarla: 4, yol: 3, kaya: 4, kar: 3,
};

const DOKU_RENK: Record<DetayKatmani, [Rgb, Rgb]> = {
  otlak: [[104, 88, 58], [204, 180, 126]],
  ciplak: [[118, 100, 80], [176, 156, 128]],
  tarla: [[104, 86, 66], [158, 134, 104]],
  yol: [[96, 92, 86], [164, 158, 148]],
  kaya: [[120, 114, 106], [206, 198, 184]],
  kar: [[206, 214, 224], [250, 251, 252]],
};
const DOKU_GUC: Record<DetayKatmani, number> = { otlak: 2.2, ciplak: 3, tarla: 2.5, yol: 1.2, kaya: 4, kar: 1.2 };

/** Katmanın yükseklik alanı [0, 1] (u, v ∈ [0, 1), döşenebilir) */
function dokuYuksekligi(k: DetayKatmani, u: number, v: number): number {
  switch (k) {
    case 'otlak': {
      // Kuru ot: öbekler (Worley) + iki ölçekte yönsüz gürültü
      const taban = fbm(u * 8, v * 8, 3, 101, 8);
      const ince = fbm(u * 64, v * 64, 2, 105, 64);
      const obek = 1 - yumusakBasamak(0.15, 0.6, worley(u * 18, v * 18, 107, 18));
      return 0.45 * taban + 0.4 * ince + 0.15 * obek;
    }
    case 'ciplak': {
      const taban = fbm(u * 8, v * 8, 4, 111, 8);
      const tas = 1 - yumusakBasamak(0.12, 0.3, worley(u * 24, v * 24, 113, 24));
      return 0.6 * taban + 0.4 * tas;
    }
    case 'tarla': {
      const ark = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 16 + 0.15 * fbm(u * 4, v * 4, 2, 121, 4)));
      return 0.55 * ark + 0.45 * fbm(u * 16, v * 16, 3, 123, 16);
    }
    case 'yol':
      return 0.7 * fbm(u * 64, v * 64, 2, 131, 64) + 0.3 * (1 - yumusakBasamak(0.1, 0.25, worley(u * 40, v * 40, 133, 40)));
    case 'kaya': {
      const r = 1 - Math.abs(2 * fbm(u * 4, v * 4, 4, 141, 4) - 1);
      const catlak = yumusakBasamak(0.02, 0.09, Math.abs(worley(u * 6, v * 6, 143, 6) - worley(u * 6 + 0.5, v * 6 + 0.5, 145, 6)));
      return 0.7 * r * (0.6 + 0.4 * catlak) + 0.3 * fbm(u * 32, v * 32, 2, 147, 32);
    }
    case 'kar':
      return fbm(u * 6, v * 6, 4, 151, 6);
  }
}

/**
 * Detay dokusu (RGBA), satır 0 görüntünün üstü (JPEG düzeni). diff: sRGB renk; nor: OpenGL düzeninde
 * teğet uzayı normali (yeşil yukarı = görüntünün üstü).
 */
export function dokuUret(k: DetayKatmani, harita: 'diff' | 'nor', boy: number): Uint8Array {
  const hAlan = new Float64Array(boy * boy);
  for (let y = 0; y < boy; y++) for (let x = 0; x < boy; x++) hAlan[x + y * boy] = dokuYuksekligi(k, x / boy, y / boy);
  const cikti = new Uint8Array(boy * boy * 4);
  const [koyu, acik] = DOKU_RENK[k];
  const guc = DOKU_GUC[k] * (boy / 512);
  for (let y = 0; y < boy; y++) {
    for (let x = 0; x < boy; x++) {
      const o = (x + y * boy) * 4;
      const hh = hAlan[x + y * boy];
      if (harita === 'diff') {
        for (let c = 0; c < 3; c++) cikti[o + c] = Math.round(koyu[c] + (acik[c] - koyu[c]) * hh);
      } else {
        const xs = (x + 1) % boy, xo = (x + boy - 1) % boy, ys = (y + 1) % boy, yo = (y + boy - 1) % boy;
        const dx = (hAlan[xs + y * boy] - hAlan[xo + y * boy]) * 0.5 * guc;
        // görüntü y'si aşağı; teğet uzayında y yukarı
        const dyYukari = -(hAlan[x + ys * boy] - hAlan[x + yo * boy]) * 0.5 * guc;
        const l = Math.sqrt(dx * dx + dyYukari * dyYukari + 1);
        cikti[o] = Math.round((-dx / l * 0.5 + 0.5) * 255);
        cikti[o + 1] = Math.round((-dyYukari / l * 0.5 + 0.5) * 255);
        cikti[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
      }
      cikti[o + 3] = 255;
    }
  }
  return cikti;
}

/** sRGB bayt → doğrusal */
export function srgbDogrusal(b: number): number {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** RGBA sRGB dokusunun doğrusal ortalaması */
export function dogrusalOrtalama(rgba: Uint8Array | Uint8ClampedArray): [number, number, number] {
  const t = [0, 0, 0];
  const lut = new Float64Array(256);
  for (let i = 0; i < 256; i++) lut[i] = srgbDogrusal(i);
  const n = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    t[0] += lut[rgba[i]]; t[1] += lut[rgba[i + 1]]; t[2] += lut[rgba[i + 2]];
  }
  return [t[0] / n, t[1] / n, t[2] / n];
}

// ---------------------------------------------------------------------------
// Bölge
// ---------------------------------------------------------------------------

/**
 * Sentetik bölge: ortak/test/ornek-bolge.ts'in aynısı; yalnız kimlik 'dogubayazit' (sayfa varsayılanı) ve
 * ölçüm yolu daha uzun bir tur (≈ 7 km): akış ve sızıntı ölçümü gerçek bir mesafe boyunca yapılsın.
 * Tur yamacın (kuzey, 50°) ve rampanın yanından geçer; basamağın (0,3 m) üstünden geçer.
 */
export function sentetikBolge(uretim: Uretim): BolgeTanimi {
  const M = ANALITIK.merkez;
  const nokta = (dx: number, dn: number): UtmNokta => ({ e: M.e + dx, n: M.n + dn, h: analitikYukseklik(M.e + dx, M.n + dn) });
  return {
    ...ORNEK_BOLGE,
    id: 'dogubayazit',
    ad: 'Doğubayazıt (sentetik: analitik yüzey, gerçek veri değil)',
    olcumYolu: [
      nokta(-80, -80), nokta(600, -500), nokta(1_200, 300), nokta(400, 1_200),
      nokta(-900, 900), nokta(-1_200, -400), nokta(-80, -80),
    ],
    uretim,
  };
}
