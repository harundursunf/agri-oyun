// Kaynakları hazırlar (MIMARI.md §5.3 adım 1): eksik dosyaları kaynaklar.json'daki URL'den indirir,
// her dosyanın bayt sayısını ve sha256'sını doğrular. İndirme önce '<ad>.part-<pid>' dosyasına yapılır;
// bayt ve sha256 tutarsa yeniden adlandırılır, tutmazsa silinir. Böylece önbelleğe bozuk dosya girmez ve
// paralel çalışan başka bir araç yarım dosya görmez.
// İndirilen dosyalar güvenilmez veridir: yalnız ayrıştırılır, hiçbir şey çalıştırılmaz.

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebAkisi } from 'node:stream/web';
import { dosyaSha256, kaynakYolu, type KaynakDosyasi } from './arac.ts';

export interface HazirlikSonucu {
  url: string;
  yol: string;
  sha256: string;
  bayt: number;
  indirildi: boolean;
}

function dogrula(k: Readonly<KaynakDosyasi>, yol: string, bayt: number, sha256: string): void {
  if (k.bayt !== undefined && bayt !== k.bayt) throw new Error(`${yol}: ${bayt} bayt, beklenen ${k.bayt}`);
  if (k.sha256 && sha256 !== k.sha256) throw new Error(`${yol}: sha256 ${sha256}, beklenen ${k.sha256}`);
}

async function indir(k: Readonly<KaynakDosyasi>, hedef: string): Promise<void> {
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

/** Kaynağı hazırlar: yoksa (indir: true ise) indirir; bayt ve sha256 tutmazsa hata verir. */
export async function kaynakHazirla(k: Readonly<KaynakDosyasi>, gunluk: (s: string) => void = () => {}): Promise<HazirlikSonucu> {
  const yol = kaynakYolu(k);
  let indirildi = false;
  if (!fs.existsSync(yol)) {
    if (!k.indir) throw new Error(`${yol} yok ve indirilemez (${k.url}); MIMARI.md Ek A.1'e bakın`);
    gunluk(`indiriliyor: ${k.url}`);
    await indir(k, yol);
    indirildi = true;
  }
  const bayt = fs.statSync(yol).size;
  const sha256 = await dosyaSha256(yol);
  dogrula(k, yol, bayt, sha256);
  return { url: k.url, yol, sha256, bayt, indirildi };
}
