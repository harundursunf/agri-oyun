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
//
// Ayrıca iki kural otomatik denetlenir:
//   - Rapier yalnız dinamik içe aktarılır (MIMARI.md §6.7): Rapier kodu taşıyan bir parça (adı rapier-* ya da
//     içinde wasm-bindgen yapıştırıcısının 'rawcolliderset_new' adı geçen) ilk yükleme kümesindeyse hata.
//     Böylece adı değişse ya da başka parçaya karışsa da yakalanır.
//   - Rapier dışındaki her JS parçası ≤ 500 kB (sıkıştırmasız; Vite'nin varsayılan uyarı sınırı). vite.config.ts
//     uyarı sınırını yalnız Rapier için yükseltti; diğer parçaların sınırını bu araç korur.
// Çıkış kodu: bütçe aşılırsa, kurallardan biri bozulursa ya da dist yoksa 1.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import { DIST, DOGRULA, depoYolu } from '../yollar.ts';

export interface Parca { dosya: string; bayt: number; gzBayt: number }
export interface Rapor {
  sayfa: string;
  ilk: Parca[];
  ertelenen: Parca[];
  rapier: Parca[];
  gz: { ilk: number; ertelenen: number; rapier: number; rapierHaric: number };
  butceKB: number | null;
  /** Kural ihlalleri (Rapier ilk yüklemede) */
  hatalar: string[];
  gecti: boolean;
}

/** Rapier dışındaki parçaların sıkıştırmasız üst sınırı (bayt): Vite'nin varsayılan chunkSizeWarningLimit'i (500 kB) */
export const PARCA_SINIRI = 500_000;

/** Rapier'in wasm-bindgen yapıştırıcısında geçen, küçültmede korunan bir dışa aktarım adı (özellik erişimi) */
const RAPIER_IZI = 'rawcolliderset_new';

/** Parça Rapier kodu mu taşıyor: adı rapier-* ya da içinde Rapier izi var */
export function rapierMi(dosya: string, metin = fs.readFileSync(dosya, 'utf8')): boolean {
  return /^rapier/i.test(path.basename(dosya)) || metin.includes(RAPIER_IZI);
}
/** vite.config.ts'teki giriş adları → dist'teki HTML */
const SAYFALAR: Record<string, string> = {
  dunya: 'dunya/index.html',
  harita: 'index.html',
  model: 'deneme/model.html',
};

function gz(dosya: string, dist: string): Parca {
  const veri = fs.readFileSync(dosya);
  return { dosya: path.relative(dist, dosya).replaceAll('\\', '/'), bayt: veri.length, gzBayt: zlib.gzipSync(veri, { level: 9 }).length };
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

/** dist: derleme kökü (testler geçici bir klasör verir) */
export function sayfaBoyutu(sayfa: string, butceKB: number | null, dist = DIST): Rapor {
  const goreli = SAYFALAR[sayfa];
  if (!goreli) throw new Error(`bilinmeyen sayfa: ${sayfa} (${Object.keys(SAYFALAR).join(', ')}, hepsi)`);
  const html = path.join(dist, goreli);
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

  const rapierler = new Set([...ilk, ...ertelenen].filter((d) => rapierMi(d)));
  const p = (set: Set<string>, rapier: boolean) =>
    [...set].filter((d) => rapierler.has(d) === rapier).map((d) => gz(d, dist)).sort((a, b) => b.gzBayt - a.gzBayt);
  const ilkRapier = p(ilk, true);
  const r: Rapor = {
    sayfa,
    ilk: p(ilk, false),
    ertelenen: p(ertelenen, false),
    rapier: [...ilkRapier, ...p(ertelenen, true)],
    gz: { ilk: 0, ertelenen: 0, rapier: 0, rapierHaric: 0 },
    butceKB,
    hatalar: ilkRapier.map((a) =>
      `${a.dosya}: Rapier ilk yüklemeye girmiş (durağan içe aktarılıyor); yalnız import('@dimforge/rapier3d-compat') ile dinamik olmalı (MIMARI.md §6.7)`),
    gecti: true,
  };
  const top = (x: Parca[]) => x.reduce((t, a) => t + a.gzBayt, 0);
  r.gz.ilk = top(r.ilk);
  r.gz.ertelenen = top(r.ertelenen);
  r.gz.rapier = top(r.rapier);
  r.gz.rapierHaric = r.gz.ilk + r.gz.ertelenen;
  r.gecti = (butceKB === null || r.gz.rapierHaric <= butceKB * 1000) && r.hatalar.length === 0;
  return r;
}

/** dist/assets'teki Rapier dışı JS parçalarından PARCA_SINIRI'nı aşanlar */
export function buyukParcalar(dist = DIST): Parca[] {
  const assets = path.join(dist, 'assets');
  if (!fs.existsSync(assets)) return [];
  return fs.readdirSync(assets)
    .filter((ad) => ad.endsWith('.js'))
    .map((ad) => path.join(assets, ad))
    .filter((d) => fs.statSync(d).size > PARCA_SINIRI && !rapierMi(d))
    .map((d) => gz(d, dist));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const { values: s } = parseArgs({
    options: {
      sayfa: { type: 'string', default: 'dunya' },
      'butce-dosyasi': { type: 'string', default: path.join(DOGRULA, 'butce.json') },
      json: { type: 'boolean', default: false },
    },
  });
  const ASSETS = path.join(DIST, 'assets');
  if (!fs.existsSync(ASSETS)) {
    console.error(`${ASSETS} yok: önce npm run build`);
    process.exit(1);
  }
  const butce = JSON.parse(fs.readFileSync(depoYolu(s['butce-dosyasi']), 'utf8')) as { jsGzKB?: Record<string, number> };
  const sayfalar = s.sayfa === 'hepsi' ? Object.keys(SAYFALAR) : [s.sayfa];
  let gecti = true;
  const raporlar = sayfalar.map((sy) => sayfaBoyutu(sy, butce.jsGzKB?.[sy] ?? null));
  for (const r of raporlar) gecti &&= r.gecti;
  const buyukler = buyukParcalar();
  if (buyukler.length > 0) gecti = false;
  if (s.json) console.log(JSON.stringify({ raporlar, buyukParcalar: buyukler }, null, 1));
  else {
    const kb = (b: number) => `${(b / 1000).toFixed(1)} KB`;
    for (const r of raporlar) {
      console.log(`${r.sayfa}: Rapier hariç ${kb(r.gz.rapierHaric)} gz (ilk ${kb(r.gz.ilk)} + ertelenen ${kb(r.gz.ertelenen)})` +
        `${r.butceKB === null ? '' : `, bütçe ${r.butceKB} KB → ${r.gz.rapierHaric <= r.butceKB * 1000 ? 'GEÇTİ' : 'AŞILDI'}`}` +
        `; Rapier ${r.rapier.length ? kb(r.gz.rapier) : 'yok (henüz içe aktarılmıyor)'}`);
      for (const [ad, liste] of [['ilk', r.ilk], ['ertelenen', r.ertelenen], ['rapier', r.rapier]] as const) {
        for (const a of liste) console.log(`  ${ad.padEnd(9)} ${kb(a.gzBayt).padStart(9)}  ${a.dosya}`);
      }
      for (const h of r.hatalar) console.error(`HATA: ${h}`);
    }
    for (const a of buyukler) {
      console.error(`HATA: ${a.dosya} ${kb(a.bayt)} (sıkıştırmasız) > ${PARCA_SINIRI / 1000} kB: Rapier dışında hiçbir parça bu sınırı aşmamalı (vite.config.ts codeSplitting)`);
    }
  }
  process.exitCode = gecti ? 0 : 1;
}
