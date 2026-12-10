// DEM okuma (MIMARI.md §5.3 adım 2): GeoTIFF karolarını geotiff 3.0.5 ile pencere pencere okuyup tek bir
// coğrafi mozaiğe yerleştirir; mozaikten bikübik (Catmull-Rom) ve bilineer örnek verir.
//
// PixelIsPoint (GTRasterTypeGeoKey = 2): köken, sol üst pikselin MERKEZİDİR. geotiff.js bunu düzeltmez:
// getOrigin() bağlama noktasını olduğu gibi döner. PixelIsArea'da (1) köken pikselin köşesidir ve merkez
// yarım piksel içeridedir. Bu ayrım unutulursa her şey yarım piksel (≈15 m) kayar; dem.test.ts sabitler.
//
// Copernicus GLO-30 karoları 1″ × 1″ (bu enlemlerde), PixelIsPoint, kökenleri tam derecede. OpenTopography
// karoları 3601² (komşuyla ortak kenar satırı ve sütunu var), AWS karoları 3600² (son satır ve sütun yok).
// Mozaik, piksel merkezlerini tam yay saniyesi ızgarasına oturtur; karo kenarlarındaki ortak piksellerin
// eşit olduğu denetlenip sayılır.

import { fromFile, type GeoTIFFImage } from 'geotiff';

/** Bir GeoTIFF görüntüsünün ızgarası; (0, 0) pikselinin MERKEZİ derece cinsinden. */
export interface DemIzgarasi {
  genislik: number;
  yukseklik: number;
  /** (0, 0) pikselinin merkezi */
  boylam0: number;
  enlem0: number;
  /** derece; adimBoylam > 0, adimEnlem < 0 (satırlar kuzeyden güneye) */
  adimBoylam: number;
  adimEnlem: number;
  /** GTRasterTypeGeoKey = 2 */
  noktaMi: boolean;
}

/** GeoTIFF görüntüsünden ızgara. PixelIsArea ise kökeni yarım piksel içeri (merkeze) taşır. */
export function izgaraBilgisi(img: GeoTIFFImage): DemIzgarasi {
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const tur = (img.getGeoKeys() as Record<string, unknown> | null)?.GTRasterTypeGeoKey;
  // Anahtar yoksa GeoTIFF varsayılanı PixelIsArea (1)
  const noktaMi = tur === 2;
  return {
    genislik: img.getWidth(),
    yukseklik: img.getHeight(),
    boylam0: noktaMi ? ox : ox + rx / 2,
    enlem0: noktaMi ? oy : oy + ry / 2,
    adimBoylam: rx,
    adimEnlem: ry,
    noktaMi,
  };
}

/** (sütun, satır) pikselinin merkezi */
export function pikselMerkezi(iz: Readonly<DemIzgarasi>, sutun: number, satir: number): { boylam: number; enlem: number } {
  return { boylam: iz.boylam0 + sutun * iz.adimBoylam, enlem: iz.enlem0 + satir * iz.adimEnlem };
}

/** Coğrafi kutu (derece) */
export interface CografiKutu { bati: number; dogu: number; guney: number; kuzey: number }

export interface KaroOkumaRaporu {
  dosya: string;
  genislik: number;
  yukseklik: number;
  noktaMi: boolean;
  pencere: [number, number, number, number];
  okunanPiksel: number;
  sifir: number;
  nan: number;
  /** komşu karoyla ortak (daha önce doldurulmuş) pikseller ve bunlardan farklı olanlar */
  ortak: number;
  ortakFarkli: number;
  enKucuk: number;
  enBuyuk: number;
}

/** Catmull-Rom ağırlıkları (a = −0,5); t ∈ [0, 1], dört komşu: −1, 0, 1, 2 */
export function catmullRomAgirliklari(t: number, w: Float64Array | number[]): void {
  const t2 = t * t;
  const t3 = t2 * t;
  w[0] = -0.5 * t3 + t2 - 0.5 * t;
  w[1] = 1.5 * t3 - 2.5 * t2 + 1;
  w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
  w[3] = 0.5 * t3 - 0.5 * t2;
}

/**
 * Tam yay saniyesi ızgarasında coğrafi mozaik. Piksel (s, r) merkezi:
 *   boylam = (s0 + s) / bolum, enlem = (r0 − r) / bolum   (s0, r0 tam sayı; bolum = 3600 → 1″)
 * Satırlar kuzeyden güneye.
 */
export class DemMozaigi {
  readonly bolum: number;
  readonly s0: number;
  readonly r0: number;
  readonly genislik: number;
  readonly yukseklik: number;
  readonly veri: Float32Array;
  private readonly dolu: Uint8Array;
  readonly raporlar: KaroOkumaRaporu[] = [];
  private readonly wx = new Float64Array(4);
  private readonly wy = new Float64Array(4);

  /** kutu: gereken coğrafi alan (derece). Her yana `payPiksel` eklenir (bikübik için ≥ 2). */
  constructor(kutu: Readonly<CografiKutu>, bolum = 3600, payPiksel = 4) {
    this.bolum = bolum;
    this.s0 = Math.floor(kutu.bati * bolum) - payPiksel;
    const s1 = Math.ceil(kutu.dogu * bolum) + payPiksel;
    this.r0 = Math.ceil(kutu.kuzey * bolum) + payPiksel;
    const r1 = Math.floor(kutu.guney * bolum) - payPiksel;
    this.genislik = s1 - this.s0 + 1;
    this.yukseklik = this.r0 - r1 + 1;
    this.veri = new Float32Array(this.genislik * this.yukseklik);
    this.dolu = new Uint8Array(this.genislik * this.yukseklik);
  }

  /** Mozaiğin kaplanmayan piksel sayısı */
  bosPiksel(): number {
    let n = 0;
    for (let i = 0; i < this.dolu.length; i++) if (!this.dolu[i]) n++;
    return n;
  }

  /**
   * Bir GeoTIFF karosunun mozaiğe düşen penceresini okur ve yerleştirir. Daha önce doldurulmuş pikselle
   * (komşu karonun ortak kenarı) karşılaşırsa değerleri karşılaştırır; ilk yazılan kalır.
   */
  async karoEkle(dosya: string): Promise<KaroOkumaRaporu> {
    const tif = await fromFile(dosya);
    try {
      const img = await tif.getImage();
      const iz = izgaraBilgisi(img);
      const b = this.bolum;
      // Izgara uyumu: piksel merkezleri tam 1/bolum derece katlarında olmalı
      const sk = iz.boylam0 * b;
      const rk = iz.enlem0 * b;
      const uyumlu =
        Math.abs(iz.adimBoylam * b - 1) < 1e-9 && Math.abs(iz.adimEnlem * b + 1) < 1e-9 &&
        Math.abs(sk - Math.round(sk)) < 1e-6 && Math.abs(rk - Math.round(rk)) < 1e-6;
      if (!uyumlu) throw new Error(`${dosya}: ızgara 1/${b}° ile uyumlu değil (${JSON.stringify(iz)})`);
      const ks0 = Math.round(sk);
      const kr0 = Math.round(rk);
      // Karonun sütun aralığı mozaikte: s = ks0 + c − this.s0
      const c0 = Math.max(0, this.s0 - ks0);
      const c1 = Math.min(iz.genislik, this.s0 + this.genislik - ks0); // hariç
      const satir0 = Math.max(0, kr0 - this.r0);
      const satir1 = Math.min(iz.yukseklik, kr0 - (this.r0 - this.yukseklik + 1) + 1); // hariç
      const rapor: KaroOkumaRaporu = {
        dosya, genislik: iz.genislik, yukseklik: iz.yukseklik, noktaMi: iz.noktaMi,
        pencere: [c0, satir0, c1, satir1], okunanPiksel: 0, sifir: 0, nan: 0, ortak: 0, ortakFarkli: 0,
        enKucuk: Infinity, enBuyuk: -Infinity,
      };
      if (c1 <= c0 || satir1 <= satir0) {
        this.raporlar.push(rapor);
        return rapor;
      }
      const r = (await img.readRasters({ window: [c0, satir0, c1, satir1], samples: [0], interleave: true })) as unknown as ArrayLike<number>;
      const pw = c1 - c0;
      for (let rr = satir0; rr < satir1; rr++) {
        const my = this.r0 - (kr0 - rr); // mozaik satırı
        const satirOfseti = my * this.genislik;
        for (let cc = c0; cc < c1; cc++) {
          const v = r[(rr - satir0) * pw + (cc - c0)];
          const mi = satirOfseti + (ks0 + cc - this.s0);
          rapor.okunanPiksel++;
          if (Number.isNaN(v)) {
            rapor.nan++;
            continue;
          }
          if (v === 0) rapor.sifir++;
          if (v < rapor.enKucuk) rapor.enKucuk = v;
          if (v > rapor.enBuyuk) rapor.enBuyuk = v;
          if (this.dolu[mi]) {
            rapor.ortak++;
            if (this.veri[mi] !== Math.fround(v)) rapor.ortakFarkli++;
            continue;
          }
          this.veri[mi] = v;
          this.dolu[mi] = 1;
        }
      }
      this.raporlar.push(rapor);
      return rapor;
    } finally {
      await (tif as unknown as { close?: () => Promise<void> }).close?.();
    }
  }

  /** Mozaik pikselinin değeri; dışarıdaysa kenara kenetlenir */
  deger(s: number, r: number): number {
    const ss = s < 0 ? 0 : s >= this.genislik ? this.genislik - 1 : s;
    const rr = r < 0 ? 0 : r >= this.yukseklik ? this.yukseklik - 1 : r;
    return this.veri[rr * this.genislik + ss];
  }

  /** Coğrafi nokta → mozaik piksel koordinatı (kesirli; tam sayı = piksel merkezi) */
  pikselKoordinati(boylam: number, enlem: number): { fs: number; fr: number } {
    return { fs: boylam * this.bolum - this.s0, fr: this.r0 - enlem * this.bolum };
  }

  /** Noktanın bikübik için mozaiğin içinde olup olmadığı (dört komşu da içeride) */
  icindeMi(boylam: number, enlem: number): boolean {
    const { fs, fr } = this.pikselKoordinati(boylam, enlem);
    return fs >= 1 && fr >= 1 && fs <= this.genislik - 3 && fr <= this.yukseklik - 3;
  }

  /** Bikübik (Catmull-Rom) örnek. Piksel merkezlerinde değeri aynen verir. */
  bikubik(boylam: number, enlem: number): number {
    const { fs, fr } = this.pikselKoordinati(boylam, enlem);
    const s = Math.floor(fs);
    const r = Math.floor(fr);
    catmullRomAgirliklari(fs - s, this.wx);
    catmullRomAgirliklari(fr - r, this.wy);
    const g = this.genislik;
    const v = this.veri;
    let toplam = 0;
    if (s >= 1 && r >= 1 && s + 2 < g && r + 2 < this.yukseklik) {
      for (let j = 0; j < 4; j++) {
        const o = (r - 1 + j) * g + s - 1;
        toplam += this.wy[j] * (this.wx[0] * v[o] + this.wx[1] * v[o + 1] + this.wx[2] * v[o + 2] + this.wx[3] * v[o + 3]);
      }
      return toplam;
    }
    for (let j = 0; j < 4; j++) {
      let satir = 0;
      for (let i = 0; i < 4; i++) satir += this.wx[i] * this.deger(s - 1 + i, r - 1 + j);
      toplam += this.wy[j] * satir;
    }
    return toplam;
  }

  /** Bilineer örnek */
  bilineer(boylam: number, enlem: number): number {
    const { fs, fr } = this.pikselKoordinati(boylam, enlem);
    const s = Math.floor(fs);
    const r = Math.floor(fr);
    const tx = fs - s;
    const ty = fr - r;
    const a = this.deger(s, r), b = this.deger(s + 1, r), c = this.deger(s, r + 1), d = this.deger(s + 1, r + 1);
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  /** Piksel merkezinin coğrafi konumu */
  merkez(s: number, r: number): { boylam: number; enlem: number } {
    return { boylam: (this.s0 + s) / this.bolum, enlem: (this.r0 - r) / this.bolum };
  }
}

/** '1° karo adı' (N39E044) → güneybatı köşesi */
export function karoAdindanKose(ad: string): { enlem: number; boylam: number } {
  const m = /^([NS])(\d{2})([EW])(\d{3})$/.exec(ad);
  if (!m) throw new Error(`karo adı: ${ad}`);
  const enlem = Number(m[2]) * (m[1] === 'S' ? -1 : 1);
  const boylam = Number(m[4]) * (m[3] === 'W' ? -1 : 1);
  return { enlem, boylam };
}
