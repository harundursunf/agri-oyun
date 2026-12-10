// İki PNG'yi piksel piksel karşılaştırır (sharp ile). P1 ileride eşikli/algısal karşılaştırma ekler.
//
// Kullanım:
//   node araclar/dogrula/karsilastir.ts <a.png> <b.png> [--fark fark.png] [--esik 0]
// Çıkış kodu: farklı piksel sayısı eşiği aşarsa ya da boyutlar farklıysa 1.

import path from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

export interface FarkSonucu {
  genislik: number;
  yukseklik: number;
  /** RGBA'dan en az bir kanalı farklı olan piksel sayısı; boyutlar farklıysa Infinity. */
  farkliPiksel: number;
  /** farkliPiksel / toplam piksel */
  oran: number;
  /** Kanal başına en büyük mutlak fark (0–255) */
  enBuyukFark: number;
  boyutFarkli: boolean;
}

async function hamOku(yol: string) {
  const { data, info } = await sharp(yol).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

export async function karsilastir(aYol: string, bYol: string, farkYolu?: string): Promise<FarkSonucu> {
  const [a, b] = await Promise.all([hamOku(aYol), hamOku(bYol)]);
  if (a.w !== b.w || a.h !== b.h) {
    return { genislik: b.w, yukseklik: b.h, farkliPiksel: Infinity, oran: 1, enBuyukFark: 255, boyutFarkli: true };
  }
  const n = a.w * a.h;
  let farkli = 0;
  let enBuyuk = 0;
  const fark = farkYolu ? Buffer.alloc(n * 4) : null;
  for (let p = 0; p < n; p++) {
    let pikselFarki = 0;
    for (let k = 0; k < 4; k++) {
      const d = Math.abs(a.data[p * 4 + k] - b.data[p * 4 + k]);
      if (d > pikselFarki) pikselFarki = d;
    }
    if (pikselFarki > 0) farkli++;
    if (pikselFarki > enBuyuk) enBuyuk = pikselFarki;
    if (fark) {
      // Farklı pikseller kırmızı, aynılar soluk gri
      const g = Math.round(a.data[p * 4] * 0.3 + a.data[p * 4 + 1] * 0.59 + a.data[p * 4 + 2] * 0.11);
      fark[p * 4] = pikselFarki > 0 ? 255 : 128 + (g >> 2);
      fark[p * 4 + 1] = pikselFarki > 0 ? 0 : 128 + (g >> 2);
      fark[p * 4 + 2] = pikselFarki > 0 ? 0 : 128 + (g >> 2);
      fark[p * 4 + 3] = 255;
    }
  }
  if (fark && farkYolu) {
    await sharp(fark, { raw: { width: a.w, height: a.h, channels: 4 } }).png().toFile(farkYolu);
  }
  return { genislik: a.w, yukseklik: a.h, farkliPiksel: farkli, oran: farkli / n, enBuyukFark: enBuyuk, boyutFarkli: false };
}

// Komut satırından çağrıldıysa
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const { values, positionals } = parseArgs({
    options: { fark: { type: 'string' }, esik: { type: 'string', default: '0' } },
    allowPositionals: true,
  });
  if (positionals.length !== 2) {
    console.error('Kullanım: node araclar/dogrula/karsilastir.ts <a.png> <b.png> [--fark fark.png] [--esik 0]');
    process.exit(2);
  }
  const sonuc = await karsilastir(positionals[0], positionals[1], values.fark);
  console.log(JSON.stringify(sonuc, null, 1));
  process.exitCode = sonuc.farkliPiksel <= Number(values.esik) ? 0 : 1;
}
