// İndirme: eksik ham dosyaları kaynaklar.json'daki URL'den indirir, bayt ve sha256'yı doğrular.
// İndirme önce '<ad>.part-<pid>' dosyasına yapılır; tutarsa yeniden adlandırılır, tutmazsa silinir. Böylece önbelleğe
// bozuk dosya girmez, paralel çalışan başka bir araç yarım dosya görmez.
// İndirilen dosyalar güvenilmez veridir: yalnız ayrıştırılır, içlerinden hiçbir şey çalıştırılmaz.

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebAkisi } from 'node:stream/web';
import { baytMd5, baytSha256, dosyaSha256, gunluk, kaynakYolu, type KaynakDosyasi } from './arac.ts';

/** Kullanıcı aracı: Poly Haven API şartı 2.4 benzersiz bir ad istiyor; kişisel bilgi yok. */
export const KULLANICI_ARACI = 'agri-oyun-yuzey/1.0';

export const INDIRME_DENEMESI = 4;
const BEKLEME_S = 5;

/** Hatanın iletisi ve nedenleri (fetch 'fetch failed' der; asıl neden cause zincirindedir) */
export function hataMetni(h: unknown): string {
  const l: string[] = [];
  for (let e: unknown = h, i = 0; e && i < 5; e = (e as { cause?: unknown }).cause, i++) {
    const kod = (e as { code?: unknown }).code;
    l.push(`${e instanceof Error ? e.message : String(e)}${typeof kod === 'string' ? ` [${kod}]` : ''}`);
  }
  return l.join(' ← ');
}

/** Doğrulama hatası: yeniden denenmez */
export class DogrulamaHatasi extends Error {}

const bekle = (ms: number) => new Promise((bitti) => setTimeout(bitti, ms));

/** Ağ hatalarında INDIRME_DENEMESI kez dener; DogrulamaHatasi'nda hemen durur. */
export async function yenidenDene<T>(ad: string, is: () => Promise<T>): Promise<T> {
  for (let d = 1; ; d++) {
    try {
      return await is();
    } catch (h) {
      if (h instanceof DogrulamaHatasi || d >= INDIRME_DENEMESI) throw new Error(`${ad}: ${d}. denemede olmadı: ${hataMetni(h)}`, { cause: h });
      gunluk(`${ad}: deneme ${d}/${INDIRME_DENEMESI} başarısız (${hataMetni(h)}); ${BEKLEME_S * d} s sonra yeniden`);
      await bekle(BEKLEME_S * d * 1000);
    }
  }
}

export interface Beklenen { bayt?: number; sha256?: string; md5?: string }

/** URL'yi hedefe indirir ve doğrular (bayt, sha256, md5; verilenler). Hedef varsa yalnız doğrular. */
export async function dosyaIndir(url: string, hedef: string, beklenen: Beklenen = {}): Promise<{ sha256: string; bayt: number; indirildi: boolean }> {
  let indirildi = false;
  if (!fs.existsSync(hedef)) {
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    await yenidenDene(url, async () => {
      const gecici = `${hedef}.part-${process.pid}`;
      try {
        const yanit = await fetch(url, { headers: { 'User-Agent': KULLANICI_ARACI } });
        if (!yanit.ok || !yanit.body) throw new Error(`HTTP ${yanit.status}`);
        await pipeline(Readable.fromWeb(yanit.body as unknown as WebAkisi<Uint8Array>), fs.createWriteStream(gecici));
        await dogrula(gecici, url, beklenen);
        if (fs.existsSync(hedef)) fs.rmSync(gecici);
        else fs.renameSync(gecici, hedef);
      } finally {
        fs.rmSync(gecici, { force: true });
      }
    });
    indirildi = true;
    gunluk(`indirildi: ${url} → ${hedef}`);
  }
  const { sha256, bayt } = await dogrula(hedef, url, beklenen);
  return { sha256, bayt, indirildi };
}

async function dogrula(yol: string, ad: string, b: Beklenen): Promise<{ sha256: string; bayt: number }> {
  const bayt = fs.statSync(yol).size;
  if (b.bayt !== undefined && bayt !== b.bayt) throw new DogrulamaHatasi(`${ad}: ${bayt} bayt, beklenen ${b.bayt}`);
  const sha256 = await dosyaSha256(yol);
  if (b.sha256 && sha256 !== b.sha256) throw new DogrulamaHatasi(`${ad}: sha256 ${sha256}, beklenen ${b.sha256}`);
  if (b.md5) {
    const md5 = baytMd5(fs.readFileSync(yol));
    if (md5 !== b.md5) throw new DogrulamaHatasi(`${ad}: md5 ${md5}, beklenen ${b.md5}`);
  }
  return { sha256, bayt };
}

/** kaynaklar.json'daki bir dosyayı hazırlar: yoksa (indir: true ise) indirir; bayt ve sha256 doğrulanır. */
export async function kaynakHazirla(k: Readonly<KaynakDosyasi>): Promise<{ yol: string; sha256: string; bayt: number; indirildi: boolean }> {
  const yol = kaynakYolu(k);
  if (!fs.existsSync(yol) && !k.indir) throw new Error(`${yol} yok ve indirilemez (${k.url})`);
  const r = await dosyaIndir(k.url, yol, { bayt: k.bayt, sha256: k.sha256 });
  return { yol, ...r };
}

/**
 * JSON isteği; yanıt önbellek dosyasına yazılır, varsa oradan okunur (API'ye gereksiz istek atılmaz ve üretim,
 * önbellekteki yanıtla tekrarlanabilir). Yanıt güvenilmez veridir: yalnız JSON olarak ayrıştırılır.
 */
export async function jsonGetir<T>(url: string, onbellekYolu: string): Promise<T> {
  if (fs.existsSync(onbellekYolu)) return JSON.parse(fs.readFileSync(onbellekYolu, 'utf8')) as T;
  const metin = await yenidenDene(url, async () => {
    const yanit = await fetch(url, { headers: { 'User-Agent': KULLANICI_ARACI, Accept: 'application/json' } });
    if (!yanit.ok) throw new Error(`HTTP ${yanit.status}`);
    return yanit.text();
  });
  const nesne = JSON.parse(metin) as T;
  fs.mkdirSync(path.dirname(onbellekYolu), { recursive: true });
  fs.writeFileSync(onbellekYolu, metin);
  return nesne;
}

/** Bellekteki baytların sha256'sı (yeniden dışa aktarım) */
export { baytSha256 };
