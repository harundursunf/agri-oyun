// Senaryo çalıştırıcı (MIMARI.md §10.2): araclar/dogrula/senaryolar/<ad>.ts dosyasının calistir(baglam)
// fonksiyonunu başsız Edge'de çalıştırır.
//
// Kullanım:
//   npm run senaryo -- iskelet
//   npm run senaryo -- 2b
//   npm run senaryo -- <ad> [--veri ornek|sentetik|v1] [--kademe dusuk|orta|yuksek] [--yavaslat 4]
//                           [--kok <url>] [--gpu yerel|yazilim]
//
// Çıkış kodu: 0 başarılı; 1 senaryo hata fırlattı, kanit tutmadı ya da konsol hatası/pageerror oldu;
// 2 kullanım hatası.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CIKTILAR, SENARYOLAR } from '../yollar.ts';
import { acVeBekle, adres, sayfaAc, sunucuHazirla, tarayiciAc, type GpuKipi } from './tarayici.ts';
import { EYLEM_TUSLARI, type SenaryoBaglami, type SenaryoIslevi, type SenaryoSecenekleri } from './tipler.ts';

const { values: s, positionals } = parseArgs({
  options: {
    veri: { type: 'string', default: 'ornek' },
    kademe: { type: 'string' },
    yavaslat: { type: 'string' },
    kok: { type: 'string' },
    gpu: { type: 'string', default: 'yerel' },
  },
  allowPositionals: true,
});

const ad = positionals[0];
if (!ad || !/^[a-z0-9-]+$/.test(ad)) {
  const var_ = fs.existsSync(SENARYOLAR) ? fs.readdirSync(SENARYOLAR).filter((d) => d.endsWith('.ts')) : [];
  console.error(`Kullanım: npm run senaryo -- <ad> [...]\nSenaryolar: ${var_.map((d) => d.replace(/\.ts$/, '')).join(', ')}`);
  process.exit(2);
}
const dosya = path.join(SENARYOLAR, `${ad}.ts`);
if (!fs.existsSync(dosya)) {
  console.error(`senaryo yok: ${dosya}`);
  process.exit(2);
}
if (!['ornek', 'sentetik', 'v1'].includes(s.veri)) throw new Error('--veri ornek|sentetik|v1');
if (s.kademe !== undefined && !['dusuk', 'orta', 'yuksek'].includes(s.kademe)) throw new Error('--kademe dusuk|orta|yuksek');
if (s.gpu !== 'yerel' && s.gpu !== 'yazilim') throw new Error('--gpu yerel|yazilim');

const secenekler: SenaryoSecenekleri = {
  veri: s.veri as SenaryoSecenekleri['veri'],
  kademe: s.kademe as SenaryoSecenekleri['kademe'],
  yavaslat: s.yavaslat === undefined ? undefined : Number(s.yavaslat),
};

const modul = (await import(pathToFileURL(dosya).href)) as { calistir?: SenaryoIslevi };
if (typeof modul.calistir !== 'function') {
  console.error(`${dosya}: 'export async function calistir(b)' yok`);
  process.exit(2);
}

const cikti = path.join(CIKTILAR, 'senaryo', ad);
fs.mkdirSync(cikti, { recursive: true });
const hatalar: string[] = [];
const rapor: Record<string, unknown> = { senaryo: ad, secenekler, cikti };
const t0 = performance.now();
const sunucu = await sunucuHazirla(s.kok);
const tarayici = await tarayiciAc(s.gpu as GpuKipi);
let basarisiz: string | null = null;

try {
  const sayfa = await sayfaAc(tarayici, hatalar);
  if (secenekler.yavaslat && secenekler.yavaslat > 1) {
    const cdp = await sayfa.context().newCDPSession(sayfa);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: secenekler.yavaslat });
  }
  const goruntuler: string[] = [];

  const baglam: SenaryoBaglami = {
    sayfa,
    kok: sunucu.kok,
    secenekler,
    cikti,
    hatalar,
    dunyaAdresi(ek = '') {
      const kalite = secenekler.kademe ? `&kalite=${secenekler.kademe}` : '';
      return `dunya/?test&veri=${secenekler.veri}${kalite}${ek}`;
    },
    async ac(url, b = {}) {
      await acVeBekle(sayfa, adres(sunucu.kok, url), b);
    },
    async goruntu(gAd) {
      const yol = path.join(cikti, `${gAd.replace(/[^a-zA-Z0-9-]+/g, '-')}.png`);
      await sayfa.screenshot({ path: yol });
      goruntuler.push(yol);
      return yol;
    },
    async testIslevi<T>(iAd: string, ...arg: unknown[]): Promise<T> {
      return (await sayfa.evaluate(
        ([n, a]) => {
          const t = (window as unknown as { __agriTest?: Record<string, (...x: unknown[]) => unknown> }).__agriTest;
          const f = t?.[n as string];
          if (!f) throw new Error(`__agriTest.${String(n)} yok`);
          return f(...(a as unknown[]));
        },
        [iAd, arg] as const,
      )) as T;
    },
    bekle: (ms) => sayfa.waitForTimeout(ms),
    async basKlavye(tus, ms) {
      const k = EYLEM_TUSLARI[tus] ?? tus;
      await sayfa.keyboard.down(k);
      await sayfa.waitForTimeout(ms);
      await sayfa.keyboard.up(k);
    },
    kanit(kosul, ileti): asserts kosul {
      if (!kosul) throw new Error(`kanıt tutmadı: ${ileti}`);
    },
    olc() {
      return baglam.testIslevi('son');
    },
    rapor(rAd, deger) {
      rapor[rAd] = deger;
    },
  };

  try {
    await modul.calistir(baglam);
  } catch (h) {
    basarisiz = (h as Error).message ?? String(h);
  }
  rapor.goruntuler = goruntuler;
} finally {
  await tarayici.close();
  await sunucu.kapat();
}

rapor.sureMs = Math.round(performance.now() - t0);
rapor.hatalar = hatalar;
if (basarisiz) rapor.basarisiz = basarisiz;
const gecti = !basarisiz && hatalar.length === 0;
rapor.sonuc = gecti ? 'gecti' : 'kaldi';
console.log(JSON.stringify(rapor, null, 1));
process.exitCode = gecti ? 0 : 1;
