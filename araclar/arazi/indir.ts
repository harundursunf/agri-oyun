// Kaynakları hazırlar (MIMARI.md §5.3 adım 1): eksik dosyaları kaynaklar.json'daki URL'den indirir,
// her dosyanın bayt sayısını ve sha256'sını doğrular. İndirme önce '<ad>.part-<pid>' dosyasına yapılır;
// bayt ve sha256 tutarsa yeniden adlandırılır, tutmazsa silinir. Böylece önbelleğe bozuk dosya girmez ve
// paralel çalışan başka bir araç yarım dosya görmez.
// İndirmeler kendi klasörlerine yapılır (plan P2: "indirilenler kendi boş klasörlerine konur"): hedef klasörde
// kaynaklar.json'da adı geçmeyen bir dosya varsa indirme yapılmaz.
// İndirilen dosyalar güvenilmez veridir: yalnız ayrıştırılır, hiçbir şey çalıştırılmaz.

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebAkisi } from 'node:stream/web';
import { dosyaSha256, kaynakYolu, type KaynakDosyasi, type Kaynaklar } from './arac.ts';

export interface HazirlikSonucu {
  url: string;
  yol: string;
  sha256: string;
  bayt: number;
  indirildi: boolean;
}

/** Yarım kalmış indirme dosyası ('<ad>.part-<pid>'); klasör denetiminde sayılmaz */
const YARIM = /\.part-\d+$/;

/** kaynaklar.json'da adı geçen önbellek dosyalarının mutlak yolları (klasör denetimi için) */
export function bilinenDosyalar(k: Readonly<Kaynaklar>): Set<string> {
  const l: KaynakDosyasi[] = [...k.dem.karolar, k.osm, k.worldcover];
  if (k.dem.karsilastirma) l.push(k.dem.karsilastirma);
  return new Set(l.filter((d) => d.dosya).map((d) => path.resolve(kaynakYolu(d))));
}

/**
 * İndirme klasörü yalnız bu araca ait olmalı: içinde bilinen dosyalar ve yarım indirmeler dışında bir şey
 * varsa hata verir (yoksa ya da boşsa geçer). Başka bir aracın ya da elle konmuş bir dosyanın yanına
 * indirme yapılmaz; güvenilmez veriyle başka verinin karışmasını önler.
 */
export function indirmeKlasoruDenetle(klasor: string, bilinen: ReadonlySet<string>): void {
  if (!fs.existsSync(klasor)) return;
  const yabanci = fs.readdirSync(klasor).filter((ad) => !YARIM.test(ad) && !bilinen.has(path.resolve(klasor, ad)));
  if (yabanci.length > 0) {
    throw new Error(`${klasor}: indirme klasöründe kaynaklar.json'da olmayan dosyalar var (${yabanci.slice(0, 5).join(', ')}${yabanci.length > 5 ? ' …' : ''}); indirmeler kendi boş klasörlerine yapılır`);
  }
}

/** Bayt sayısı doğru ama sha256 yanlış: sunucu başka bir dosya veriyor; yeniden denenmez */
class Sha256Hatasi extends Error {}

function dogrula(k: Readonly<KaynakDosyasi>, yol: string, bayt: number, sha256: string): void {
  if (k.bayt !== undefined && bayt !== k.bayt) throw new Error(`${yol}: ${bayt} bayt, beklenen ${k.bayt}`);
  if (k.sha256 && sha256 !== k.sha256) throw new Sha256Hatasi(`${yol}: sha256 ${sha256}, beklenen ${k.sha256}`);
}

/** İndirme denemesi sayısı ve denemeler arası bekleme (s; deneme sayısıyla çarpılır) */
export const INDIRME_DENEMESI = 4;
const BEKLEME_S = 10;

/** Hatanın iletisi ve nedenleri (fetch 'fetch failed' der; asıl neden cause zincirindedir) */
export function hataMetni(h: unknown): string {
  const l: string[] = [];
  for (let e: unknown = h, i = 0; e && i < 5; e = (e as { cause?: unknown }).cause, i++) {
    const kod = (e as { code?: unknown }).code;
    l.push(`${e instanceof Error ? e.message : String(e)}${typeof kod === 'string' ? ` [${kod}]` : ''}`);
  }
  return l.join(' ← ');
}

async function birKezIndir(k: Readonly<KaynakDosyasi>, hedef: string): Promise<void> {
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  const gecici = `${hedef}.part-${process.pid}`;
  try {
    const yanit = await fetch(k.url);
    if (!yanit.ok || !yanit.body) throw new Error(`${k.url}: HTTP ${yanit.status}`);
    await pipeline(Readable.fromWeb(yanit.body as unknown as WebAkisi<Uint8Array>), fs.createWriteStream(gecici));
    dogrula(k, k.url, fs.statSync(gecici).size, await dosyaSha256(gecici));
    if (fs.existsSync(hedef)) fs.rmSync(gecici); // başka bir araç bu arada indirmiş
    else fs.renameSync(gecici, hedef);
  } finally {
    fs.rmSync(gecici, { force: true });
  }
}

/** Ağ hatalarında ve eksik aktarımda INDIRME_DENEMESI kez dener; sha256 tutmazsa hemen durur. */
async function indir(k: Readonly<KaynakDosyasi>, hedef: string, gunluk: (s: string) => void): Promise<void> {
  for (let d = 1; ; d++) {
    try {
      await birKezIndir(k, hedef);
      return;
    } catch (h) {
      if (h instanceof Sha256Hatasi || d >= INDIRME_DENEMESI) throw new Error(`${k.url}: ${d}. denemede indirilemedi: ${hataMetni(h)}`, { cause: h });
      gunluk(`indirme denemesi ${d}/${INDIRME_DENEMESI} başarısız (${hataMetni(h)}); ${BEKLEME_S * d} s sonra yeniden`);
      await new Promise((bitti) => setTimeout(bitti, BEKLEME_S * d * 1000));
    }
  }
}

/**
 * Kaynağı hazırlar: yoksa (indir: true ise) indirir; bayt ve sha256 tutmazsa hata verir.
 * bilinen: kaynaklar.json'daki bütün önbellek dosyaları (bilinenDosyalar); indirmeden önce klasör denetlenir.
 */
export async function kaynakHazirla(k: Readonly<KaynakDosyasi>, bilinen: ReadonlySet<string>, gunluk: (s: string) => void = () => {}): Promise<HazirlikSonucu> {
  const yol = kaynakYolu(k);
  let indirildi = false;
  if (!fs.existsSync(yol)) {
    if (!k.indir) throw new Error(`${yol} yok ve indirilemez (${k.url}); MIMARI.md Ek A.1'e bakın`);
    indirmeKlasoruDenetle(path.dirname(yol), bilinen);
    gunluk(`indiriliyor: ${k.url}`);
    await indir(k, yol, gunluk);
    indirildi = true;
  }
  const bayt = fs.statSync(yol).size;
  const sha256 = await dosyaSha256(yol);
  dogrula(k, yol, bayt, sha256);
  return { url: k.url, yol, sha256, bayt, indirildi };
}
