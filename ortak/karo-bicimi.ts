// .karo biçimi v1 (MIMARI.md §5.4): yükseklik ve örtü karoları. Little-endian.
// Dosyanın tamamı (başlık + yük) gzip ile sıkıştırılır.
//
// Okuma kuralı:
//   1. İlk iki bayt 1f 8b ise açılır; değilse barındırıcı Content-Encoding ile zaten açmıştır, adım atlanır.
//   2. Sonra 'AGK1' sihirli sözcüğü denetlenir.
//
// Başlık (48 bayt):
//   0 sihir 'AGK1' · 4 u8 sürüm=1 · 5 u8 katman (1 yuks, 2 ortu) · 6 u8 z · 7 u8 bayrak (bit0 düzeltme, bit1–3 kaynak)
//   8 u32 x · 12 u32 y · 16 u16 n (259) · 18 u8 kanal (yuks 1, ortu 4) · 19 u8 kodlama (0 ham, 1 satır deltası; yalnız yuks)
//   20 f32 ölçek · 24 f32 ofset · 28 f32 hMin · 32 f32 hMax · 36 f32 hata
//   40 u32 yük bayt sayısı · 44 u32 CRC32 (yük) · 48… yük
//
// "Yük", başlıktan sonra dosyada duran baytlardır (kodlama 1 ise delta uygulanmış hâli). Bayt sayısı ve
// CRC32 gzip açıldıktan sonraki bu baytlar üzerinden hesaplanır.
//
// gzip, bir GzipAraci ile dışarıdan verilir: tarayıcıda/işçide akisGzip (DecompressionStream), Node
// araçlarında node:zlib (belirleyici çıktı için). Bu dosya three, DOM ve node:* içe aktarmaz.
//
// S0'dan sonra DONAR (MIMARI.md §11.4).

import type { Karo, KaroAdresi } from './sozlesme.ts';

export const KARO_SIHIR = 'AGK1';
export const KARO_SURUM = 1;
export const KARO_BASLIK_BAYT = 48;
export const KATMAN_KODU = { yuks: 1, ortu: 2 } as const;
export const KODLAMA = { ham: 0, satirDeltasi: 1 } as const;
export type KaroKodlamasi = 0 | 1;

/** gzip sıkıştırma ve açma; ortama göre dışarıdan verilir. */
export interface GzipAraci {
  sikistir(veri: Uint8Array): Promise<Uint8Array>;
  ac(veri: Uint8Array): Promise<Uint8Array>;
}

async function akistanGecir(veri: Uint8Array, donusturucu: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const kaynak = new ReadableStream<Uint8Array>({
    start(d) {
      d.enqueue(veri);
      d.close();
    },
  });
  const cikis = kaynak.pipeThrough(donusturucu as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(cikis).arrayBuffer());
}

/** Tarayıcıda, işçide ve Node 24'te bulunan CompressionStream / DecompressionStream ile gzip. */
export const akisGzip: GzipAraci = {
  sikistir: (veri) => akistanGecir(veri, new CompressionStream('gzip')),
  ac: (veri) => akistanGecir(veri, new DecompressionStream('gzip')),
};

/** gzip sihirli baytları: 1f 8b */
export function gzipMi(bayt: Uint8Array): boolean {
  return bayt.length >= 2 && bayt[0] === 0x1f && bayt[1] === 0x8b;
}

let crcTablosu: Uint32Array | null = null;
/** CRC-32 (IEEE 802.3, zlib ile aynı) */
export function crc32(veri: Uint8Array): number {
  if (!crcTablosu) {
    crcTablosu = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTablosu[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < veri.length; i++) c = crcTablosu[(c ^ veri[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Bir karonun beklenen örnek dizisi uzunluğu */
export function ornekUzunlugu(n: number, kanal: number): number {
  return n * n * kanal;
}

function denetle(kosul: boolean, ileti: string): asserts kosul {
  if (!kosul) throw new Error(`.karo: ${ileti}`);
}

/**
 * Karo → sıkıştırılmamış dosya baytları (başlık + yük).
 * Varsayılan kodlama: yuks için satır deltası (1), ortu için ham (0).
 */
export function karoKodla(k: Readonly<Karo>, kodlama: KaroKodlamasi = k.katman === 'yuks' ? 1 : 0): Uint8Array {
  const kanal = k.katman === 'yuks' ? 1 : 4;
  denetle(k.kanal === kanal, `katman ${k.katman} için kanal ${kanal} olmalı`);
  denetle(k.katman === 'yuks' || kodlama === 0, 'satır deltası yalnız yuks katmanında');
  denetle(k.veri.length === ornekUzunlugu(k.n, kanal), `veri uzunluğu ${k.veri.length}, beklenen ${ornekUzunlugu(k.n, kanal)}`);
  denetle(Number.isInteger(k.adres.z) && k.adres.z >= 0 && k.adres.z < 256, 'z');
  denetle(k.n > 0 && k.n < 65536, 'n');

  const ornekBayt = k.katman === 'yuks' ? 2 : 1;
  const yukBayt = k.veri.length * ornekBayt;
  const cikti = new Uint8Array(KARO_BASLIK_BAYT + yukBayt);
  const g = new DataView(cikti.buffer);

  for (let i = 0; i < 4; i++) cikti[i] = KARO_SIHIR.charCodeAt(i);
  g.setUint8(4, KARO_SURUM);
  g.setUint8(5, KATMAN_KODU[k.katman]);
  g.setUint8(6, k.adres.z);
  g.setUint8(7, k.bayrak & 0xff);
  g.setUint32(8, k.adres.x, true);
  g.setUint32(12, k.adres.y, true);
  g.setUint16(16, k.n, true);
  g.setUint8(18, kanal);
  g.setUint8(19, kodlama);
  g.setFloat32(20, k.olcek, true);
  g.setFloat32(24, k.ofset, true);
  g.setFloat32(28, k.hMin, true);
  g.setFloat32(32, k.hMax, true);
  g.setFloat32(36, k.hata, true);
  g.setUint32(40, yukBayt, true);

  if (k.katman === 'yuks') {
    const v = k.veri;
    let o = KARO_BASLIK_BAYT;
    for (let j = 0; j < k.n; j++) {
      let onceki = 0;
      for (let i = 0; i < k.n; i++) {
        const deger = v[i + j * k.n];
        const yazilan = kodlama === 1 && i > 0 ? (deger - onceki) & 0xffff : deger;
        g.setUint16(o, yazilan, true);
        o += 2;
        onceki = deger;
      }
    }
  } else {
    cikti.set(k.veri as Uint8Array, KARO_BASLIK_BAYT);
  }
  g.setUint32(44, crc32(cikti.subarray(KARO_BASLIK_BAYT)), true);
  return cikti;
}

/** Sıkıştırılmamış dosya baytları → Karo. Sihir, sürüm, uzunluk ve CRC denetlenir. */
export function karoAyristir(bayt: Uint8Array): Karo {
  denetle(bayt.length >= KARO_BASLIK_BAYT, `dosya çok kısa (${bayt.length} bayt)`);
  denetle(!gzipMi(bayt), 'gzip açılmamış');
  const sihir = String.fromCharCode(bayt[0], bayt[1], bayt[2], bayt[3]);
  denetle(sihir === KARO_SIHIR, `sihir '${sihir}', beklenen '${KARO_SIHIR}'`);
  const g = new DataView(bayt.buffer, bayt.byteOffset, bayt.byteLength);
  const surum = g.getUint8(4);
  denetle(surum === KARO_SURUM, `sürüm ${surum}`);
  const katmanKodu = g.getUint8(5);
  denetle(katmanKodu === 1 || katmanKodu === 2, `katman kodu ${katmanKodu}`);
  const katman = katmanKodu === 1 ? 'yuks' : 'ortu';
  const adres: KaroAdresi = { z: g.getUint8(6), x: g.getUint32(8, true), y: g.getUint32(12, true) };
  const bayrak = g.getUint8(7);
  const n = g.getUint16(16, true);
  const kanal = g.getUint8(18);
  denetle(kanal === (katman === 'yuks' ? 1 : 4), `kanal ${kanal}`);
  const kodlama = g.getUint8(19);
  denetle(kodlama === 0 || (kodlama === 1 && katman === 'yuks'), `kodlama ${kodlama}`);
  const yukBayt = g.getUint32(40, true);
  const ornekBayt = katman === 'yuks' ? 2 : 1;
  denetle(yukBayt === ornekUzunlugu(n, kanal) * ornekBayt, `yük bayt sayısı ${yukBayt}`);
  denetle(bayt.length === KARO_BASLIK_BAYT + yukBayt, `dosya uzunluğu ${bayt.length}, beklenen ${KARO_BASLIK_BAYT + yukBayt}`);
  const yuk = bayt.subarray(KARO_BASLIK_BAYT);
  const crc = g.getUint32(44, true);
  denetle(crc32(yuk) === crc, 'CRC32 tutmuyor');

  let veri: Uint16Array | Uint8Array;
  if (katman === 'yuks') {
    const v = new Uint16Array(n * n);
    let o = KARO_BASLIK_BAYT;
    for (let j = 0; j < n; j++) {
      let onceki = 0;
      for (let i = 0; i < n; i++) {
        const okunan = g.getUint16(o, true);
        o += 2;
        const deger = kodlama === 1 && i > 0 ? (onceki + okunan) & 0xffff : okunan;
        v[i + j * n] = deger;
        onceki = deger;
      }
    }
    veri = v;
  } else {
    veri = yuk.slice();
  }

  return {
    katman, adres, n, kanal: kanal as 1 | 4,
    olcek: g.getFloat32(20, true), ofset: g.getFloat32(24, true),
    hMin: g.getFloat32(28, true), hMax: g.getFloat32(32, true), hata: g.getFloat32(36, true),
    bayrak, veri,
  };
}

/** Karo → gzip'li dosya baytları */
export async function karoPaketle(k: Readonly<Karo>, gzip: Pick<GzipAraci, 'sikistir'>, kodlama?: KaroKodlamasi): Promise<Uint8Array> {
  return gzip.sikistir(karoKodla(k, kodlama));
}

/**
 * İndirilen baytlar → Karo. gzip'liyse (1f 8b) açılır; barındırıcı Content-Encoding ile zaten açmışsa
 * açma atlanır. Yanlışlıkla iki kez sıkıştırılmış dosya da (en çok iki kat) açılır.
 */
export async function karoCoz(bayt: Uint8Array, gzip: Pick<GzipAraci, 'ac'>): Promise<Karo> {
  let b = bayt;
  for (let kat = 0; kat < 2 && gzipMi(b); kat++) b = await gzip.ac(b);
  return karoAyristir(b);
}

/** Yükseklik karosunda (i, j) örneğinin metre cinsinden değeri: ofset + ham·ölçek */
export function yukseklikDegeri(k: Readonly<Karo>, i: number, j: number): number {
  return k.ofset + k.veri[i + j * k.n] * k.olcek;
}
