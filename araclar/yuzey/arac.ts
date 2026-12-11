// Yüzey araçlarının ortak yardımcıları: yollar, kaynak listesi, sha256, JSON yazma, üretim kaydı, süre ve bellek.
// Yalnız Node'da çalışır (araclar/). Yollar araclar/yollar.ts'ten gelir; hiçbir yardımcı kendi başına kök kurmaz.

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ARACLAR, ARAC_VERI, CIKTILAR, DEPO_KOKU, DUNYA_V1, ONBELLEK } from '../yollar.ts';

export const YUZEY_KLASORU = path.join(ARACLAR, 'yuzey');
/** Git'teki küçük girdi kopyaları (OSM alt kümesi) */
export const ANLIK_KLASORU = path.join(YUZEY_KLASORU, 'anlik');
/** İnsan kontrolü için görüntüler ve raporlar (git dışı) */
export const YUZEY_CIKTI = path.join(CIKTILAR, 'yuzey');
export const DOKU_SECIMI = path.join(ARAC_VERI, 'doku-secimi.json');

/** Üretilen katman klasörleri (git dışı): statik/dunya/v1/{renk,ortu,doku,gok} */
export const KATMAN_KLASORU = {
  renk: path.join(DUNYA_V1, 'renk'),
  ortu: path.join(DUNYA_V1, 'ortu'),
  doku: path.join(DUNYA_V1, 'doku'),
  gok: path.join(DUNYA_V1, 'gok'),
} as const;
export type YuzeyKatmani = keyof typeof KATMAN_KLASORU;
export const YUZEY_KATMANLARI: readonly YuzeyKatmani[] = ['renk', 'ortu', 'doku', 'gok'];

// ---------------------------------------------------------------------------
// Kaynak listesi (araclar/yuzey/kaynaklar.json)
// ---------------------------------------------------------------------------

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
export interface S2Karosu { karo: string; url: string; bayt?: number }
export interface PolyHavenSabiti { url?: string; bayt: number; sha256: string }
export interface Kaynaklar {
  surum: 1;
  s2: { ad: string; lisans: string; atif: string; onbellek: string; karolar: S2Karosu[]; bantlar: string[]; olcek: number; nodata: number };
  worldcover: KaynakDosyasi & { ad: string; atif: string };
  dem: { ad: string; lisans: string; atif: string; karolar: (KaynakDosyasi & { karo: string })[] };
  osm: KaynakDosyasi & { ad: string; tarih: string; atif: string };
  polyhaven: { api: string; kullaniciAraci: string; lisans: string; atif: string; onbellek: string; sabitler: Record<string, PolyHavenSabiti> };
}

export function kaynaklariOku(): Kaynaklar {
  return JSON.parse(fs.readFileSync(path.join(YUZEY_KLASORU, 'kaynaklar.json'), 'utf8')) as Kaynaklar;
}

/** Kaynağın yerel mutlak yolu */
export function kaynakYolu(k: Readonly<KaynakDosyasi>): string {
  if (k.dosya) return path.join(ONBELLEK, k.dosya);
  if (k.depoDosyasi) return path.join(DEPO_KOKU, k.depoDosyasi);
  throw new Error(`kaynağın dosyası yok: ${k.url}`);
}

// ---------------------------------------------------------------------------
// sha256, JSON
// ---------------------------------------------------------------------------

/** Dosyanın sha256'sı (akışla; büyük dosyalar belleğe alınmaz) */
export async function dosyaSha256(yol: string): Promise<string> {
  const h = crypto.createHash('sha256');
  for await (const parca of fs.createReadStream(yol, { highWaterMark: 1 << 20 })) h.update(parca as Buffer);
  return h.digest('hex');
}

export function baytSha256(b: Uint8Array | string): string {
  return crypto.createHash('sha256').update(b).digest('hex');
}

export function baytMd5(b: Uint8Array): string {
  return crypto.createHash('md5').update(b).digest('hex');
}

/** Klasörü kurup JSON yazar: 2 boşluk girinti, sonda satır sonu. */
export function jsonYaz(yol: string, nesne: unknown): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, JSON.stringify(nesne, null, 2) + '\n');
}

export function jsonOku<T>(yol: string): T {
  return JSON.parse(fs.readFileSync(yol, 'utf8')) as T;
}

/** Klasörü kurup baytları yazar */
export function dosyaYaz(yol: string, b: Uint8Array): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, b);
}

/** Klasördeki bütün dosyalar (özyinelemeli), göreli yol, '/' ayraçlı, sıralı */
export function dosyalariListele(kok: string): string[] {
  const sonuc: string[] = [];
  const gez = (d: string) => {
    if (!fs.existsSync(d)) return;
    for (const g of fs.readdirSync(d, { withFileTypes: true })) {
      const y = path.join(d, g.name);
      if (g.isDirectory()) gez(y);
      else if (g.isFile()) sonuc.push(path.relative(kok, y).split(path.sep).join('/'));
    }
  };
  gez(kok);
  return sonuc.sort();
}

// ---------------------------------------------------------------------------
// Üretim kaydı
// ---------------------------------------------------------------------------

/** HEAD'in sha'sı; çalışma ağacı kirliyse sonuna '+kirli' eklenir. Git yoksa ''. */
export function gitSha(): string {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const kirli = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: DEPO_KOKU, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return kirli ? `${sha}+kirli` : sha;
  } catch {
    return '';
  }
}

/**
 * Üretim tarihi (YYYY-AA-GG, UTC). Duvar saatinden ALINMAZ: aynı kod ve aynı girdiler hangi gün çalıştırılırsa
 * çalıştırılsın aynı baytları vermeli. Sıra: SOURCE_DATE_EPOCH; yoksa HEAD commit'inin tarihi; git yoksa '1970-01-01'.
 */
export function uretimTarihi(): string {
  const gun = (sn: number) => new Date(sn * 1000).toISOString().slice(0, 10);
  const sde = process.env.SOURCE_DATE_EPOCH;
  if (sde && /^\d+$/.test(sde)) return gun(Number(sde));
  try {
    const ct = execFileSync('git', ['log', '-1', '--format=%ct', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (/^\d+$/.test(ct)) return gun(Number(ct));
  } catch {
    // git yok
  }
  return '1970-01-01';
}

// ---------------------------------------------------------------------------
// Süre, bellek, günlük, argümanlar
// ---------------------------------------------------------------------------

/** Tepe bellek (MB): process.resourceUsage().maxRSS KB verir. */
export function tepeBellekMB(): number {
  return Math.round(process.resourceUsage().maxRSS / 1024);
}

export function yuvarla(x: number, basamak = 2): number {
  const k = 10 ** basamak;
  return Math.round(x * k) / k;
}

const BASLANGIC = performance.now();
/** Zaman damgalı günlük satırı (stderr değil stdout; uzak koşu günlüğüne düşer) */
export function gunluk(...parca: unknown[]): void {
  const s = ((performance.now() - BASLANGIC) / 1000).toFixed(1).padStart(7);
  console.log(`[${s} s] ${parca.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}`);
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

/** Kararlı sıralı yüzdelik (0–100), doğrusal ara değerli; dizi sıralanmış olmalı */
export function yuzdelikSirali(sirali: ArrayLike<number>, p: number): number {
  const n = sirali.length;
  if (n === 0) return NaN;
  const k = (p / 100) * (n - 1);
  const a = Math.floor(k);
  const b = Math.min(n - 1, a + 1);
  return sirali[a] + (sirali[b] - sirali[a]) * (k - a);
}

/** Medyan (kopya üstünde sıralar) */
export function medyan(dizi: ArrayLike<number>): number {
  const s = Float64Array.from(dizi).sort();
  return yuzdelikSirali(s, 50);
}
