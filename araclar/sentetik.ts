// Sentetik dünya verisi (MIMARI.md §5.6, §10.5). P4. npm run sentetik
//
// ortak/test/analitik-arazi.ts'teki h(e, n)'den statik/dunya/sentetik/ altına gerçek verinin (v1) düzeninde
// karolar üretir; testler ve CI gerçek veri yerine bunu kullanır. GERÇEK VERİ DEĞİLDİR.
//
//   yuks/liste.json  yuks/{z}/{x}/{y}.karo   z=3 ufuk kutusu, z=4–5 yakın kutu, z=6–8 rampa/yamaç/basamak çevresi
//   ortu/liste.json  ortu/{z}/{x}/{y}.karo   z=5 oynanabilir + 8 km, z=6 oynanabilir + 2 km (kar kuralı uretim'de)
//   renk/liste.json  renk/{z}/{x}/{y}.webp   512², 2 piksel önlük, yalnız RGB
//   doku/doku.json   doku/512/{katman}_{diff,nor}.jpg   döşenebilir sentetik detay dokuları
//   bolge/dogubayazit.json                   ortak/test/ornek-bolge.ts (+ uzun ölçüm yolu)
//
// Belirleyici: aynı makinede (aynı Node/zlib/libwebp) iki çalıştırma aynı baytları verir. Üretim tarihi duvar
// saatinden değil, SOURCE_DATE_EPOCH'tan ya da HEAD commit'inin tarihinden alınır (P2 ile aynı ilke).
// Çıktının sha256 listesi ciktilar/sentetik/sha256.txt'ye yazılır.
//
// Seçenek: --cikti <klasör> (varsayılan statik/dunya/sentetik)

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import sharp from 'sharp';
import type { Karo, KatmanListesi, Uretim } from '../ortak/sozlesme.ts';
import { karoKodla } from '../ortak/karo-bicimi.ts';
import { VARSAYILAN_KAR } from '../web/dunya/src/arazi/kar.ts';
import {
  DETAY_KATMANLARI, SENTETIK_DOKU_OLCUSU, dogrusalOrtalama, dokuUret, ortuKaroUret, renkUret, sentetikBolge,
  sentetikKarolar, yuksKaroUret,
} from '../web/dunya/src/arazi/sentetikVeri.ts';
import { CIKTILAR, DEPO_KOKU, DUNYA_SENTETIK, depoYolu } from './yollar.ts';

const { values: s } = parseArgs({ options: { cikti: { type: 'string' } } });
const KOK = s.cikti ? depoYolu(s.cikti) : DUNYA_SENTETIK;
const t0 = performance.now();

function git(...arg: string[]): string {
  try {
    return execFileSync('git', arg, { cwd: DEPO_KOKU, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const epoch = process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) : Number(git('log', '-1', '--format=%ct')) || 0;
const sha256 = (b: Uint8Array | string) => crypto.createHash('sha256').update(b).digest('hex');
const analitikYol = path.join(DEPO_KOKU, 'ortak/test/analitik-arazi.ts');

function uretim(parametre: Record<string, unknown>): Uretim {
  return {
    tarih: new Date(epoch * 1000).toISOString(),
    arac: 'araclar/sentetik.ts',
    gitSha: git('rev-parse', 'HEAD'),
    girdiler: [{ url: 'ortak/test/analitik-arazi.ts', sha256: sha256(fs.readFileSync(analitikYol)), lisans: 'proje içi (analitik yüzey, gerçek veri değil)' }],
    parametre: { not: 'sentetik: analitik yüzey, gerçek veri değil', ...parametre },
  };
}

function yaz(goreli: string, veri: Uint8Array | string): void {
  const yol = path.join(KOK, goreli);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, veri);
}

/** gzip düzey 9; başlıkta zaman 0 (Node zlib), aynı makinede belirleyici */
function gzip(b: Uint8Array): Uint8Array {
  return zlib.gzipSync(b, { level: 9 });
}

function liste(katman: KatmanListesi['katman'], parametre: Record<string, unknown> = {}): KatmanListesi {
  return { katman, surum: 1, karolar: sentetikKarolar(katman), uretim: uretim(parametre) };
}

fs.rmSync(KOK, { recursive: true, force: true });
fs.mkdirSync(KOK, { recursive: true });
const sayac: Record<string, number> = {};

// Yükseklik
const yuksListe = liste('yuks', { olcek: 0.1, kodlama: 'satır deltası' });
for (const [z, l] of Object.entries(yuksListe.karolar)) {
  for (const [x, y] of l) {
    const k: Karo = yuksKaroUret({ z: Number(z), x, y });
    yaz(`yuks/${z}/${x}/${y}.karo`, gzip(karoKodla(k)));
    sayac.yuks = (sayac.yuks ?? 0) + 1;
  }
}
yaz('yuks/liste.json', JSON.stringify(yuksListe, null, 1) + '\n');

// Örtü (kar kuralı burada: MIMARI.md §5.5 ortu/liste.json uretim.parametre.kar)
const ortuListe = liste('ortu', { kanallar: 'R otlak, G çıplak, B tarla, A yapılaşmış', kar: VARSAYILAN_KAR });
for (const [z, l] of Object.entries(ortuListe.karolar)) {
  for (const [x, y] of l) {
    yaz(`ortu/${z}/${x}/${y}.karo`, gzip(karoKodla(ortuKaroUret({ z: Number(z), x, y }))));
    sayac.ortu = (sayac.ortu ?? 0) + 1;
  }
}
yaz('ortu/liste.json', JSON.stringify(ortuListe, null, 1) + '\n');

// Renk: 512², yalnız RGB WebP
const renkListe = liste('renk', { boy: 512, onluk: 2, bicim: 'webp q90, alfa yok' });
for (const [z, l] of Object.entries(renkListe.karolar)) {
  for (const [x, y] of l) {
    const rgba = renkUret({ z: Number(z), x, y }, 512);
    const webp = await sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: 512, height: 512, channels: 4 } })
      .removeAlpha()
      .webp({ quality: 90, effort: 4 })
      .toBuffer();
    yaz(`renk/${z}/${x}/${y}.webp`, webp);
    sayac.renk = (sayac.renk ?? 0) + 1;
  }
}
yaz('renk/liste.json', JSON.stringify(renkListe, null, 1) + '\n');

// Detay dokuları
const katmanlar = [];
for (const k of DETAY_KATMANLARI) {
  const dosyalar: Record<string, string> = {};
  let ortalama: [number, number, number] = [0, 0, 0];
  for (const h of ['diff', 'nor'] as const) {
    const rgba = dokuUret(k, h, 512);
    if (h === 'diff') ortalama = dogrusalOrtalama(rgba);
    const jpg = await sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: 512, height: 512, channels: 4 } })
      .removeAlpha()
      .jpeg({ quality: 92 })
      .toBuffer();
    const ad = `512/${k}_${h}.jpg`;
    yaz(`doku/${ad}`, jpg);
    dosyalar[h] = ad;
    sayac.doku = (sayac.doku ?? 0) + 1;
  }
  katmanlar.push({
    ad: k, doku: `sentetik-${k}`, olcuM: SENTETIK_DOKU_OLCUSU[k],
    ortalamaDogrusal: ortalama.map((x) => Number(x.toFixed(6))),
    dosyalar: { 512: dosyalar },
    lisans: 'proje içi (sentetik)',
  });
}
yaz('doku/doku.json', JSON.stringify({ surum: 1, katmanlar, uretim: uretim({ boylar: ['512'] }) }, null, 1) + '\n');

// Bölge
yaz('bolge/dogubayazit.json', JSON.stringify(sentetikBolge(uretim({ kaynak: 'ortak/test/ornek-bolge.ts' })), null, 1) + '\n');

// sha256 listesi (belirleyicilik denetimi için)
const dosyalar: string[] = [];
const gez = (d: string) => {
  for (const g of fs.readdirSync(d, { withFileTypes: true }).sort((a, c) => (a.name < c.name ? -1 : 1))) {
    const y = path.join(d, g.name);
    if (g.isDirectory()) gez(y);
    else dosyalar.push(y);
  }
};
gez(KOK);
let toplamBayt = 0;
const satirlar = dosyalar.map((y) => {
  const b = fs.readFileSync(y);
  toplamBayt += b.byteLength;
  return `${sha256(b)}  ${path.relative(KOK, y).split(path.sep).join('/')}`;
});
const listeYolu = path.join(CIKTILAR, 'sentetik', 'sha256.txt');
fs.mkdirSync(path.dirname(listeYolu), { recursive: true });
fs.writeFileSync(listeYolu, satirlar.join('\n') + '\n');
console.log(JSON.stringify({
  cikti: path.relative(DEPO_KOKU, KOK), dosya: dosyalar.length, bayt: toplamBayt, sayac,
  ozet: sha256(satirlar.join('\n')), sureS: Number(((performance.now() - t0) / 1000).toFixed(1)), liste: path.relative(DEPO_KOKU, listeYolu),
}, null, 1));
