// Arazi araçlarının ortak yardımcıları: kaynak listesi, sha256, belirleyici gzip, JSON yazma, üretim kaydı.
// Yalnız Node'da çalışır (araclar/). Yollar araclar/yollar.ts'ten gelir.

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ARACLAR, DEPO_KOKU, ONBELLEK } from '../yollar.ts';

export const ARAZI_KLASORU = path.join(ARACLAR, 'arazi');
/** Bölge dosyasının git'teki anlık görüntüsü (üretilen dosya git dışı; testler CI'da bunu denetler) */
export const ANLIK_KLASORU = path.join(ARAZI_KLASORU, 'anlik');

export interface KaynakDosyasi {
  url: string;
  /** önbellek köküne göre */
  dosya?: string;
  /** depo köküne göre (git'teki dosyalar) */
  depoDosyasi?: string;
  sha256?: string;
  bayt?: number;
  lisans?: string;
  indir?: boolean;
}
export interface DemKaynagi extends KaynakDosyasi { karo: string }
export interface Kaynaklar {
  surum: 1;
  dem: { ad: string; lisans: string; karolar: DemKaynagi[]; karsilastirma?: DemKaynagi };
  /** Üretimin okuduğu OSM alt kümesi (git'te); kaynak: alt kümenin çıkarıldığı tam anlık görüntü (osm-alt.ts) */
  osm: KaynakDosyasi & { ad: string; tarih: string; kaynak?: KaynakDosyasi & { sorgu?: string } };
  worldcover: KaynakDosyasi & { ad: string };
  ilce: KaynakDosyasi & { ad: string };
}

export function kaynaklariOku(): Kaynaklar {
  return JSON.parse(fs.readFileSync(path.join(ARAZI_KLASORU, 'kaynaklar.json'), 'utf8')) as Kaynaklar;
}

/** Kaynağın yerel mutlak yolu */
export function kaynakYolu(k: KaynakDosyasi): string {
  if (k.dosya) return path.join(ONBELLEK, k.dosya);
  if (k.depoDosyasi) return path.join(DEPO_KOKU, k.depoDosyasi);
  throw new Error(`kaynağın dosyası yok: ${k.url}`);
}

/** Dosyanın sha256'sı (akışla; büyük dosyalar belleğe alınmaz) */
export async function dosyaSha256(yol: string): Promise<string> {
  const h = crypto.createHash('sha256');
  for await (const parca of fs.createReadStream(yol, { highWaterMark: 1 << 20 })) h.update(parca as Buffer);
  return h.digest('hex');
}

export function baytSha256(b: Uint8Array | string): string {
  return crypto.createHash('sha256').update(b).digest('hex');
}

/**
 * Belirleyici gzip: node:zlib, düzey 9. Node'un gzip başlığında zaman damgası 0'dır; aynı Node/zlib
 * sürümünde aynı girdi aynı baytları verir (MIMARI.md §5.1).
 */
export function gzipBelirleyici(b: Uint8Array): Uint8Array {
  return new Uint8Array(zlib.gzipSync(b, { level: 9 }));
}

export function gzipAc(b: Uint8Array): Uint8Array {
  return new Uint8Array(zlib.gunzipSync(b));
}

/** Klasörü kurup JSON yazar: 2 boşluk girinti, sonda satır sonu. */
export function jsonYaz(yol: string, nesne: unknown): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, JSON.stringify(nesne, null, 2) + '\n');
}

/** HEAD'in kısa olmayan sha'sı; çalışma ağacı kirliyse sonuna '+kirli' eklenir. Git yoksa ''. */
export function gitSha(): string {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8' }).trim();
    const kirli = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: DEPO_KOKU, encoding: 'utf8' }).trim();
    return kirli ? `${sha}+kirli` : sha;
  } catch {
    return '';
  }
}

/** Üretim tarihi ve nereden alındığı */
export interface UretimTarihi {
  /** YYYY-AA-GG (UTC) */
  tarih: string;
  kaynak: 'SOURCE_DATE_EPOCH' | 'git HEAD' | 'yedek';
}

/**
 * Üretim tarihi (YYYY-AA-GG, UTC). Duvar saatinden ALINMAZ: aynı kod ve aynı girdiler hangi gün
 * çalıştırılırsa çalıştırılsın aynı baytları vermeli (yeniden üretilebilir yapı geleneği).
 * Sıra: SOURCE_DATE_EPOCH verilmişse o; yoksa HEAD commit'inin tarihi (git log -1 --format=%ct);
 * git yoksa yedek (kaynaklar.json'daki girdi tarihi).
 */
export function uretimTarihi(yedek: string): UretimTarihi {
  const gun = (sn: number) => new Date(sn * 1000).toISOString().slice(0, 10);
  const sde = process.env.SOURCE_DATE_EPOCH;
  if (sde && /^\d+$/.test(sde)) return { tarih: gun(Number(sde)), kaynak: 'SOURCE_DATE_EPOCH' };
  try {
    const ct = execFileSync('git', ['log', '-1', '--format=%ct', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (/^\d+$/.test(ct)) return { tarih: gun(Number(ct)), kaynak: 'git HEAD' };
  } catch {
    // git yok ya da depo değil: yedeğe düş
  }
  return { tarih: yedek.slice(0, 10), kaynak: 'yedek' };
}

/** Tepe bellek (MB): process.resourceUsage().maxRSS KB verir. */
export function tepeBellekMB(): number {
  return Math.round(process.resourceUsage().maxRSS / 1024);
}

/** Basit süre ölçer: adım adım süreleri toplar. */
export class SureOlcer {
  private readonly bas = performance.now();
  private son = this.bas;
  readonly adimlar: Record<string, number> = {};
  adim(ad: string): number {
    const simdi = performance.now();
    const s = (simdi - this.son) / 1000;
    this.adimlar[ad] = Math.round(s * 100) / 100;
    this.son = simdi;
    return s;
  }
  toplam(): number {
    return Math.round((performance.now() - this.bas) / 10) / 100;
  }
}

/** Sayıyı verilen ondalığa yuvarlar (rapor için) */
export function yuvarla(x: number, basamak = 2): number {
  const k = 10 ** basamak;
  return Math.round(x * k) / k;
}

/** Komut satırı: '--ad deger' ve '--bayrak' */
export function argumanlar(argv = process.argv.slice(2)): { deger(ad: string): string | undefined; var(ad: string): boolean } {
  return {
    deger(ad) {
      const i = argv.indexOf(`--${ad}`);
      return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
    },
    var(ad) {
      return argv.includes(`--${ad}`);
    },
  };
}

/** Belirleyici sözde rastgele sayı üreteci (mulberry32); denetimdeki rastgele noktalar için */
export function rastgeleUreteci(tohum: number): () => number {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dizinin p-yüzdeliği (0–100); dizi sıralanır */
export function yuzdelik(dizi: number[] | Float64Array, p: number): number {
  const s = Float64Array.from(dizi).sort();
  if (s.length === 0) return NaN;
  const k = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[k];
}
