// İnsan kontrolü için PNG'ler (ciktilar/yuzey/, git dışı). Hepsi sharp ile; yazılar SVG katmanıyla.

import path from 'node:path';
import sharp from 'sharp';
import { dosyaYaz } from './arac.ts';

/** Ham RGB (u8, w × h × 3) → PNG dosyası */
export async function pngYaz(yol: string, rgb: Uint8Array, w: number, h: number): Promise<void> {
  const b = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer();
  dosyaYaz(yol, new Uint8Array(b));
}

function kacis(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface Pano { rgb: Uint8Array; w: number; h: number; baslik: string }

/**
 * Panoları yan yana (sütun sayısı verilebilir) dizip her birinin üstüne başlık yazar. Panolar aynı boyda olmalı değil;
 * hücre en büyük panoya göre.
 */
export async function panoYaz(yol: string, panolar: Pano[], sutun = panolar.length, baslik = ''): Promise<void> {
  const hw = Math.max(...panolar.map((p) => p.w));
  const hh = Math.max(...panolar.map((p) => p.h));
  const YAZI = 22;
  const UST = baslik ? 28 : 0;
  const satir = Math.ceil(panolar.length / sutun);
  const W = sutun * hw + (sutun + 1) * 6;
  const H = UST + satir * (hh + YAZI) + (satir + 1) * 6;
  const katmanlar: { input: Buffer; left: number; top: number }[] = [];
  const svg: string[] = [];
  if (baslik) svg.push(`<text x="8" y="20" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" fill="#111">${kacis(baslik)}</text>`);
  for (let i = 0; i < panolar.length; i++) {
    const p = panolar[i];
    const x = 6 + (i % sutun) * (hw + 6);
    const y = UST + 6 + Math.floor(i / sutun) * (hh + YAZI + 6);
    svg.push(`<text x="${x + 2}" y="${y + 16}" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" fill="#111">${kacis(p.baslik)}</text>`);
    katmanlar.push({ input: await sharp(p.rgb, { raw: { width: p.w, height: p.h, channels: 3 } }).png().toBuffer(), left: x, top: y + YAZI });
  }
  katmanlar.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg.join('')}</svg>`), left: 0, top: 0 });
  const b = await sharp({ create: { width: W, height: H, channels: 3, background: { r: 236, g: 233, b: 226 } } }).composite(katmanlar).png({ compressionLevel: 9 }).toBuffer();
  dosyaYaz(yol, new Uint8Array(b));
}

/** RGB'yi en yakın komşuyla ya da alan ortalamasıyla yeniden boyutlar */
export async function boyutla(rgb: Uint8Array, w: number, h: number, yw: number, yh: number): Promise<Uint8Array> {
  const b = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).resize(yw, yh, { kernel: 'lanczos3', fit: 'fill' }).raw().toBuffer();
  return new Uint8Array(b);
}

/** Bir dosyadan RGB (alfa atılır) */
export async function rgbOku(yol: string | Uint8Array): Promise<{ rgb: Uint8Array; w: number; h: number }> {
  const { data, info } = await sharp(yol).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgb: new Uint8Array(data), w: info.width, h: info.height };
}

export function yolu(...p: string[]): string {
  return path.join(...p);
}
