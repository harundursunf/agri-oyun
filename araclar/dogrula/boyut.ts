// Sayfa başına JS boyutu (gzip) ve bütçe denetimi (MIMARI.md §9, §11.3: dunya ≤ 300 KB gz, Rapier hariç).
//
// Kullanım (önce npm run build):
//   node araclar/dogrula/boyut.ts [--sayfa dunya|harita|model|hepsi] [--butce-dosyasi …] [--json]
//
// Yöntem: dist/<sayfa>/index.html'deki <script type="module"> ve modulepreload girişlerinden başlanır;
// parçaların içindeki içe aktarmalar izlenir:
//   - durağan:   import … from"./x.js", import"./x.js"          → ilk yükleme
//   - ertelenen: import(`./x.js`), new URL(`x.js`, import.meta.url) (işçiler, dönüştürücü) → sonradan iner
// Rapier parçası (vite.config.ts: adı 'rapier' ile başlar; wasm'ı JS içinde gömülü) ayrı raporlanır ve
// bütçeye girmez. Bütçe: ilk + ertelenen (Rapier hariç) gzip toplamı. KB = 1.000 bayt (sıkı taraf).
// Çıkış kodu: bütçe aşılırsa ya da dist yoksa 1.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import { DIST, DOGRULA, depoYolu } from '../yollar.ts';

const { values: s } = parseArgs({
  options: {
    sayfa: { type: 'string', default: 'dunya' },
    'butce-dosyasi': { type: 'string', default: path.join(DOGRULA, 'butce.json') },
    json: { type: 'boolean', default: false },
  },
});

interface Parca { dosya: string; bayt: number; gzBayt: number }
interface Rapor {
  sayfa: string;
  ilk: Parca[];
  ertelenen: Parca[];
  rapier: Parca[];
  gz: { ilk: number; ertelenen: number; rapier: number; rapierHaric: number };
  butceKB: number | null;
  gecti: boolean;
}

const ASSETS = path.join(DIST, 'assets');
/** vite.config.ts'teki giriş adları → dist'teki HTML */
const SAYFALAR: Record<string, string> = {
  dunya: 'dunya/index.html',
  harita: 'index.html',
  model: 'deneme/model.html',
};

function gz(dosya: string): Parca {
  const veri = fs.readFileSync(dosya);
  return { dosya: path.relative(DIST, dosya).replaceAll('\\', '/'), bayt: veri.length, gzBayt: zlib.gzipSync(veri, { level: 9 }).length };
}

/** Bir parçanın içe aktardığı JS dosyaları (assets/ içinde mutlak yol) */
function aktarimlar(dosya: string): { duragan: string[]; ertelenen: string[] } {
  const metin = fs.readFileSync(dosya, 'utf8');
  const dizin = path.dirname(dosya);
  const coz = (ad: string) => path.resolve(dizin, ad);
  const duragan = new Set<string>();
  const ertelenen = new Set<string>();
  for (const m of metin.matchAll(/(?:\bfrom\s*|\bimport\s*)["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g)) duragan.add(coz(m[1]));
  for (const m of metin.matchAll(/\bimport\(\s*["'`](\.{1,2}\/[^"'`]+\.js)["'`]\s*\)/g)) ertelenen.add(coz(m[1]));
  for (const m of metin.matchAll(/new URL\(\s*["'`]([^"'`]+\.js)["'`]\s*,\s*import\.meta\.url/g)) ertelenen.add(coz(m[1]));
  for (const d of duragan) ertelenen.delete(d);
  return { duragan: [...duragan], ertelenen: [...ertelenen] };
}

export function sayfaBoyutu(sayfa: string, butceKB: number | null): Rapor {
  const goreli = SAYFALAR[sayfa];
  if (!goreli) throw new Error(`bilinmeyen sayfa: ${sayfa} (${Object.keys(SAYFALAR).join(', ')}, hepsi)`);
  const html = path.join(DIST, goreli);
  if (!fs.existsSync(html)) throw new Error(`${html} yok: önce npm run build`);
  const metin = fs.readFileSync(html, 'utf8');
  const girisler = new Set<string>();
  for (const m of metin.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+\.js)"/g)) girisler.add(path.resolve(path.dirname(html), m[1]));
  for (const m of metin.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+\.js)"/g)) girisler.add(path.resolve(path.dirname(html), m[1]));

  // İlk yükleme: girişler + durağan kapanış
  const ilk = new Set<string>();
  const kuyruk = [...girisler];
  const ertelenenAday = new Set<string>();
  while (kuyruk.length > 0) {
    const d = kuyruk.pop()!;
    if (ilk.has(d) || !fs.existsSync(d)) continue;
    ilk.add(d);
    const a = aktarimlar(d);
    kuyruk.push(...a.duragan);
    for (const e of a.ertelenen) ertelenenAday.add(e);
  }
  // Ertelenen: dinamik kapanış (onların durağan bağımlılıkları da sonradan iner)
  const ertelenen = new Set<string>();
  const k2 = [...ertelenenAday];
  while (k2.length > 0) {
    const d = k2.pop()!;
    if (ilk.has(d) || ertelenen.has(d) || !fs.existsSync(d)) continue;
    ertelenen.add(d);
    const a = aktarimlar(d);
    k2.push(...a.duragan, ...a.ertelenen);
  }

  const rapierMi = (d: string) => /^rapier/i.test(path.basename(d));
  const p = (set: Set<string>, rapier: boolean) => [...set].filter((d) => rapierMi(d) === rapier).map(gz).sort((a, b) => b.gzBayt - a.gzBayt);
  const r: Rapor = {
    sayfa,
    ilk: p(ilk, false),
    ertelenen: p(ertelenen, false),
    rapier: [...p(ilk, true), ...p(ertelenen, true)],
    gz: { ilk: 0, ertelenen: 0, rapier: 0, rapierHaric: 0 },
    butceKB,
    gecti: true,
  };
  const top = (x: Parca[]) => x.reduce((t, a) => t + a.gzBayt, 0);
  r.gz.ilk = top(r.ilk);
  r.gz.ertelenen = top(r.ertelenen);
  r.gz.rapier = top(r.rapier);
  r.gz.rapierHaric = r.gz.ilk + r.gz.ertelenen;
  r.gecti = butceKB === null || r.gz.rapierHaric <= butceKB * 1000;
  return r;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  if (!fs.existsSync(ASSETS)) {
    console.error(`${ASSETS} yok: önce npm run build`);
    process.exit(1);
  }
  const butce = JSON.parse(fs.readFileSync(depoYolu(s['butce-dosyasi']), 'utf8')) as { jsGzKB?: Record<string, number> };
  const sayfalar = s.sayfa === 'hepsi' ? Object.keys(SAYFALAR) : [s.sayfa];
  let gecti = true;
  const raporlar = sayfalar.map((sy) => sayfaBoyutu(sy, butce.jsGzKB?.[sy] ?? null));
  for (const r of raporlar) gecti &&= r.gecti;
  if (s.json) console.log(JSON.stringify(raporlar, null, 1));
  else {
    const kb = (b: number) => `${(b / 1000).toFixed(1)} KB`;
    for (const r of raporlar) {
      console.log(`${r.sayfa}: Rapier hariç ${kb(r.gz.rapierHaric)} gz (ilk ${kb(r.gz.ilk)} + ertelenen ${kb(r.gz.ertelenen)})` +
        `${r.butceKB === null ? '' : `, bütçe ${r.butceKB} KB → ${r.gecti ? 'GEÇTİ' : 'AŞILDI'}`}` +
        `; Rapier ${r.rapier.length ? kb(r.gz.rapier) : 'yok (henüz içe aktarılmıyor)'}`);
      for (const [ad, liste] of [['ilk', r.ilk], ['ertelenen', r.ertelenen], ['rapier', r.rapier]] as const) {
        for (const a of liste) console.log(`  ${ad.padEnd(9)} ${kb(a.gzBayt).padStart(9)}  ${a.dosya}`);
      }
    }
  }
  process.exitCode = gecti ? 0 : 1;
}
