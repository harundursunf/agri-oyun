// Tanı aracı: bir 3B sayfayı başsız Edge'de açar; bütün konsol iletilerini ve belirli aralıklarla sayfanın
// durumunu (data-durum, kare sayısı, arazi özeti, arayüz yazısı) yazar. "hazir"a neden varılamadığını
// görmek için; ölçüt denetlemez, çıkış kodu hep 0.
//
// Kullanım:
//   node araclar/dogrula/tani.ts --sayfa "dunya/?test&veri=v1" [--gpu yazilim] [--sure 180] [--aralik 10]
//                                [--cikti ciktilar/tani/son.png]

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CIKTILAR, depoYolu } from '../yollar.ts';
import { adres, sunucuHazirla, tarayiciAc, type GpuKipi } from './tarayici.ts';

const { values: s } = parseArgs({
  options: {
    sayfa: { type: 'string', default: 'dunya/?test&veri=ornek' },
    gpu: { type: 'string', default: 'yerel' },
    sure: { type: 'string', default: '180' },
    aralik: { type: 'string', default: '10' },
    cikti: { type: 'string' },
    kok: { type: 'string' },
  },
});

const cikti = depoYolu(s.cikti ?? path.join(CIKTILAR, 'tani', 'son.png'));
fs.mkdirSync(path.dirname(cikti), { recursive: true });
const t0 = performance.now();
const sn = () => ((performance.now() - t0) / 1000).toFixed(1).padStart(6);

const sunucu = await sunucuHazirla(s.kok);
const tarayici = await tarayiciAc(s.gpu as GpuKipi);
try {
  const baglam = await tarayici.newContext({ viewport: { width: 1280, height: 720 } });
  const sayfa = await baglam.newPage();
  sayfa.on('console', (m) => console.log(`[${sn()}] konsol.${m.type()}: ${m.text().slice(0, 400)}`));
  sayfa.on('pageerror', (h) => console.log(`[${sn()}] pageerror: ${String(h).slice(0, 600)}`));
  sayfa.on('requestfailed', (r) => console.log(`[${sn()}] istek kaldı: ${r.url()} ${r.failure()?.errorText ?? ''}`));
  sayfa.on('response', (r) => {
    if (r.status() >= 400) console.log(`[${sn()}] HTTP ${r.status()}: ${r.url()}`);
  });
  const url = adres(sunucu.kok, s.sayfa);
  console.log(`[${sn()}] aç: ${url}`);
  await sayfa.goto(url, { waitUntil: 'load', timeout: 120_000 });
  console.log(`[${sn()}] load`);
  const sure = Number(s.sure) * 1000;
  const aralik = Number(s.aralik) * 1000;
  let hazirGoruldu = 0;
  while (performance.now() - t0 < sure) {
    const d = await Promise.race([
      sayfa.evaluate(() => {
        const t = (window as unknown as { __agriTest?: Record<string, (...a: unknown[]) => unknown> }).__agriTest;
        const dene = (ad: string) => {
          try {
            return t?.[ad]?.();
          } catch (h) {
            return `hata: ${String(h)}`;
          }
        };
        return {
          durum: document.documentElement.dataset.durum,
          ileti: document.documentElement.dataset.ileti,
          kare: dene('kare'),
          arazi: dene('arazi'),
          kuyruk: dene('kuyruk'),
          cizim: dene('cizim'),
          arayuz: (document.getElementById('arayuz')?.innerText ?? '').slice(0, 200),
        };
      }),
      new Promise((c) => setTimeout(() => c('evaluate 20 s içinde dönmedi'), 20_000)),
    ]);
    console.log(`[${sn()}] ${JSON.stringify(d)}`);
    if ((d as { durum?: string }).durum === 'hazir' && ++hazirGoruldu >= 2) break;
    if ((d as { durum?: string }).durum === 'hata') break;
    await new Promise((c) => setTimeout(c, aralik));
  }
  await Promise.race([
    sayfa.screenshot({ path: cikti, timeout: 60_000 }).then(() => console.log(`[${sn()}] görüntü: ${cikti}`)),
    new Promise((c) => setTimeout(c, 65_000)),
  ]).catch((h) => console.log(`görüntü alınamadı: ${String(h)}`));
} finally {
  await tarayici.close().catch(() => {});
  await sunucu.kapat?.();
}
process.exit(0);
