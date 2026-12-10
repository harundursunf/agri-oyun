// Üretilmiş .karo dosyalarını okuma ve örnekleme (denetim ve testler için).

import fs from 'node:fs';
import path from 'node:path';
import { karoKosesi, noktaninKarosu, veriAraligi } from '../../ortak/izgara.ts';
import { karoAyristir } from '../../ortak/karo-bicimi.ts';
import { IZGARA, type Karo, type KaroAdresi, type KatmanListesi } from '../../ortak/sozlesme.ts';
import { gzipAc } from './arac.ts';
import { catmullRomAgirliklari } from './dem.ts';

export function karoOku(dosya: string): Karo {
  let b: Uint8Array = new Uint8Array(fs.readFileSync(dosya));
  for (let kat = 0; kat < 2 && b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b; kat++) b = gzipAc(b);
  return karoAyristir(b);
}

/** Bir seviyenin bütün karoları; örnek ve bikübik değer verir */
export class KaroKumesi {
  readonly z: number;
  readonly karolar = new Map<string, Karo>();
  private readonly wx = new Float64Array(4);
  private readonly wy = new Float64Array(4);
  constructor(z: number) {
    this.z = z;
  }
  ekle(k: Karo): void {
    if (k.adres.z !== this.z) throw new Error(`z ${k.adres.z} ≠ ${this.z}`);
    this.karolar.set(`${k.adres.x}/${k.adres.y}`, k);
  }
  karo(x: number, y: number): Karo | undefined {
    return this.karolar.get(`${x}/${y}`);
  }
  /** Noktayı iç alanında içeren karo ve kesirli örnek koordinatı */
  private bul(e: number, n: number): { k: Karo; fi: number; fj: number } | null {
    const a = noktaninKarosu(e, n, this.z);
    const k = this.karo(a.x, a.y);
    if (!k) return null;
    const c = karoKosesi(a);
    const d = veriAraligi(this.z);
    return { k, fi: (e - c.e) / d + IZGARA.onluk, fj: (n - c.n) / d + IZGARA.onluk };
  }
  /** Izgaraya oturan noktanın örneği (birim); yoksa null */
  ornek(e: number, n: number): number | null {
    const b = this.bul(e, n);
    if (!b) return null;
    const i = Math.round(b.fi);
    const j = Math.round(b.fj);
    if (Math.abs(b.fi - i) > 1e-6 || Math.abs(b.fj - j) > 1e-6) return null;
    return b.k.veri[i + j * b.k.n];
  }
  /** Bikübik (Catmull-Rom) değer, metre; karo yoksa null. Önlük sayesinde tek karo yeter. */
  bikubik(e: number, n: number): number | null {
    const b = this.bul(e, n);
    if (!b) return null;
    const { k } = b;
    const i = Math.floor(b.fi);
    const j = Math.floor(b.fj);
    catmullRomAgirliklari(b.fi - i, this.wx);
    catmullRomAgirliklari(b.fj - j, this.wy);
    let t = 0;
    for (let q = 0; q < 4; q++) {
      const o = (j - 1 + q) * k.n + i - 1;
      t += this.wy[q] * (this.wx[0] * k.veri[o] + this.wx[1] * k.veri[o + 1] + this.wx[2] * k.veri[o + 2] + this.wx[3] * k.veri[o + 3]);
    }
    return k.ofset + t * k.olcek;
  }
  /** Bilineer değer, metre */
  bilineer(e: number, n: number): number | null {
    const b = this.bul(e, n);
    if (!b) return null;
    const { k } = b;
    const i = Math.floor(b.fi);
    const j = Math.floor(b.fj);
    const tx = b.fi - i;
    const ty = b.fj - j;
    const v = k.veri;
    const o = i + j * k.n;
    return k.ofset + k.olcek * ((v[o] * (1 - tx) + v[o + 1] * tx) * (1 - ty) + (v[o + k.n] * (1 - tx) + v[o + k.n + 1] * tx) * ty);
  }
}

/** yuks/liste.json ve listelenen bütün karolar */
export function katmaniOku(kok: string): { liste: KatmanListesi; kumeler: Map<number, KaroKumesi>; dosyalar: string[] } {
  const liste = JSON.parse(fs.readFileSync(path.join(kok, 'liste.json'), 'utf8')) as KatmanListesi;
  const kumeler = new Map<number, KaroKumesi>();
  const dosyalar: string[] = [];
  for (const [zs, xy] of Object.entries(liste.karolar)) {
    const z = Number(zs);
    const kume = new KaroKumesi(z);
    for (const [x, y] of xy) {
      const dosya = path.join(kok, String(z), String(x), `${y}.karo`);
      const k = karoOku(dosya);
      const a: KaroAdresi = k.adres;
      if (a.z !== z || a.x !== x || a.y !== y) throw new Error(`${dosya}: başlıktaki adres ${a.z}/${a.x}/${a.y}`);
      kume.ekle(k);
      dosyalar.push(dosya);
    }
    kumeler.set(z, kume);
  }
  return { liste, kumeler, dosyalar };
}

/** Klasördeki bütün dosyaların göreli yolu (/ ile), sıralı */
export function dosyaListesi(kok: string): string[] {
  const l: string[] = [];
  const gez = (d: string) => {
    for (const g of fs.readdirSync(d, { withFileTypes: true })) {
      const y = path.join(d, g.name);
      if (g.isDirectory()) gez(y);
      else l.push(path.relative(kok, y).replaceAll('\\', '/'));
    }
  };
  if (fs.existsSync(kok)) gez(kok);
  return l.sort();
}
