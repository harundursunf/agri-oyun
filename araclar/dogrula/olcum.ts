// Ölçüm (MIMARI.md §9, §10.4): betikli yürüyüş boyunca CPU kare süresi, GPU süresi, renderer.info (gölge
// geçişleri dahil çağrı ve üçgen), doku ve geometri sayısı, inen bayt. Sonuç ciktilar/olcum/<tarih>.json;
// butce.json ile karşılaştırılır, aşılırsa çıkış 1.
//
// Kullanım:
//   npm run olcum -- [--veri ornek|sentetik|v1] [--kademe dusuk|orta|yuksek] [--sure 120] [--yavaslat 4]
//                    [--derinlik ters-f32|log|standart] [--butce-dosyasi <json>] [--kok <url>] [--gpu yerel|yazilim]
//                    [--cikti <json>]
//
// - Sayfa: dunya/?test&veri=<veri>&olcum[&kalite][&derinlik]. ?olcum oyuncuyu bolge.olcumYolu boyunca koşturur
//   (web/dunya/src/cekirdek/olcumYuruyusu.ts).
// - Başsız tarayıcıda RAF 60'a sabit; FPS değil CPU süresi ölçülür (karenin güncelleme + çizim komutu gönderimi).
// - GPU süresi EXT_disjoint_timer_query_webgl2 varsa (bilgi; bütçeye girmez).
// - İnen bayt: CDP Network.loadingFinished encodedDataLength toplamı (sayfa açılışından ölçüm sonuna).
//   --kok verilmezse Vite geliştirme sunucusu kullanılır: modüller paketlenmemiş iner, bayt sayısı yayındakinden
//   büyük çıkar. Yayın değeri için: npm run build && PORT=3101 npm start, sonra --kok http://127.0.0.1:3101/.
// - --yavaslat N: CDP Emulation.setCPUThrottlingRate (mobil vekili: 4). Bütçenin CPU sınırı belirli bir
//   yavaşlatma için yazılmıştır (butce.json cpuYavaslatma); farklıysa CPU denetimi atlanır, rapora yazılır.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ozetle, type Ozet } from '../../web/dunya/src/cekirdek/istatistik.ts';
import { CIKTILAR, DOGRULA, depoYolu } from '../yollar.ts';
import { acVeBekle, adres, sayfaAc, sunucuHazirla, tarayiciAc, type GpuKipi } from './tarayici.ts';

const { values: s } = parseArgs({
  options: {
    veri: { type: 'string', default: 'ornek' },
    kademe: { type: 'string', default: 'orta' },
    sure: { type: 'string', default: '120' },
    yavaslat: { type: 'string', default: '1' },
    derinlik: { type: 'string' },
    'butce-dosyasi': { type: 'string', default: path.join(DOGRULA, 'butce.json') },
    kok: { type: 'string' },
    gpu: { type: 'string', default: 'yerel' },
    cikti: { type: 'string' },
    'zaman-asimi': { type: 'string', default: '120000' },
  },
});

if (!['ornek', 'sentetik', 'v1'].includes(s.veri)) throw new Error('--veri ornek|sentetik|v1');
if (!['dusuk', 'orta', 'yuksek'].includes(s.kademe)) throw new Error('--kademe dusuk|orta|yuksek');
if (s.gpu !== 'yerel' && s.gpu !== 'yazilim') throw new Error('--gpu yerel|yazilim');
const sureS = Number(s.sure);
const yavaslat = Number(s.yavaslat);
if (!(sureS > 0) || !(yavaslat >= 1)) throw new Error('--sure > 0, --yavaslat ≥ 1');

interface KademeButcesi { cpuP95Ms: number; cpuYavaslatma: number; cagriEnCok: number; ucgenEnCok: number; inenMB: number }
const butceDosyasi = depoYolu(s['butce-dosyasi']);
const butce = (JSON.parse(fs.readFileSync(butceDosyasi, 'utf8')) as { kademeler: Record<string, KademeButcesi> }).kademeler[s.kademe];
if (!butce) throw new Error(`${butceDosyasi}: kademeler.${s.kademe} yok`);

interface Dokum { kare: number; kareMs: number[]; cagri: number[]; ucgen: number[]; gpuMs: number[]; doku: number; geometri: number; tasti: boolean }

const tarih = new Date();
const cikti = depoYolu(s.cikti ?? path.join(CIKTILAR, 'olcum', `${tarih.toISOString().replace(/[:.]/g, '-')}.json`));
fs.mkdirSync(path.dirname(cikti), { recursive: true });

const hatalar: string[] = [];
const sunucu = await sunucuHazirla(s.kok);
const tarayici = await tarayiciAc(s.gpu as GpuKipi);
const rapor: Record<string, unknown> = {
  tarih: tarih.toISOString(),
  arac: 'araclar/dogrula/olcum.ts',
  secenekler: { veri: s.veri, kademe: s.kademe, sureS, yavaslat, derinlik: s.derinlik ?? null, kok: s.kok ?? 'vite-gelistirme', gpu: s.gpu },
};
let gecti = true;
try {
  const sayfa = await sayfaAc(tarayici, hatalar);
  const cdp = await sayfa.context().newCDPSession(sayfa);
  let inenBayt = 0;
  let istek = 0;
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', (e: { encodedDataLength: number }) => {
    inenBayt += e.encodedDataLength;
    istek++;
  });
  if (yavaslat > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: yavaslat });

  const derinlik = s.derinlik ? `&derinlik=${encodeURIComponent(s.derinlik)}` : '';
  const url = adres(sunucu.kok, `dunya/?test&veri=${s.veri}&kalite=${s.kademe}&olcum${derinlik}`);
  rapor.url = url;
  const t0 = performance.now();
  await acVeBekle(sayfa, url, { zamanAsimiMs: Number(s['zaman-asimi']) });
  rapor.hazirMs = Math.round(performance.now() - t0);

  const islev = <T>(ad: string, ...a: unknown[]) => sayfa.evaluate(([n, x]) => {
    const t = (window as unknown as { __agriTest: Record<string, (...y: unknown[]) => unknown> }).__agriTest;
    return t[n as string](...(x as unknown[]));
  }, [ad, a] as const) as Promise<T>;

  await islev('olcumAl', true);
  await sayfa.waitForTimeout(sureS * 1000);
  const d = await islev<Dokum>('olcumAl');
  rapor.kademe = await islev('kademe');
  rapor.gorsel = await islev('gorsel');
  rapor.arazi = await islev('arazi');
  rapor.yuruyus = await islev('olcumYolu');

  const ozet = (x: number[]): Ozet => ozetle(x);
  const cpu = ozet(d.kareMs);
  const cagri = ozet(d.cagri);
  const ucgen = ozet(d.ucgen);
  rapor.kare = d.kare;
  rapor.ornek = d.kareMs.length;
  rapor.halkaTasti = d.tasti;
  rapor.cpuMs = cpu;
  rapor.gpuMs = d.gpuMs.length > 0 ? ozet(d.gpuMs) : null;
  rapor.cagri = cagri;
  rapor.ucgen = ucgen;
  rapor.doku = d.doku;
  rapor.geometri = d.geometri;
  rapor.inenBayt = inenBayt;
  rapor.istek = istek;

  // Bütçe
  const asimlar: string[] = [];
  const denetim: Record<string, unknown> = {};
  if (Math.abs(butce.cpuYavaslatma - yavaslat) < 1e-9) {
    denetim.cpuP95Ms = { olculen: cpu.p95, sinir: butce.cpuP95Ms };
    if (!(cpu.p95 <= butce.cpuP95Ms)) asimlar.push(`CPU p95 ${cpu.p95.toFixed(2)} ms > ${butce.cpuP95Ms} ms`);
  } else {
    denetim.cpuP95Ms = `atlandı: bütçe ${butce.cpuYavaslatma}× yavaşlatma için, ölçüm ${yavaslat}×`;
  }
  denetim.cagriEnCok = { olculen: cagri.enCok, sinir: butce.cagriEnCok };
  if (!(cagri.enCok <= butce.cagriEnCok)) asimlar.push(`çizim çağrısı ${cagri.enCok} > ${butce.cagriEnCok}`);
  denetim.ucgenEnCok = { olculen: ucgen.enCok, sinir: butce.ucgenEnCok };
  if (!(ucgen.enCok <= butce.ucgenEnCok)) asimlar.push(`üçgen ${ucgen.enCok} > ${butce.ucgenEnCok}`);
  denetim.inenMB = { olculen: inenBayt / 1e6, sinir: butce.inenMB };
  if (!(inenBayt / 1e6 <= butce.inenMB)) asimlar.push(`inen ${(inenBayt / 1e6).toFixed(2)} MB > ${butce.inenMB} MB`);
  if (d.kareMs.length === 0) asimlar.push('hiç kare ölçülmedi');
  rapor.butce = { dosya: path.relative(process.cwd(), butceDosyasi), kademe: s.kademe, denetim, asimlar };
  if (asimlar.length > 0) gecti = false;
} catch (h) {
  hatalar.push(`ölçüm: ${(h as Error).message}`);
} finally {
  await tarayici.close();
  await sunucu.kapat();
}

rapor.hatalar = hatalar;
if (hatalar.length > 0) gecti = false;
rapor.sonuc = gecti ? 'gecti' : 'kaldi';
fs.writeFileSync(cikti, JSON.stringify(rapor, null, 1));
const c = rapor.cpuMs as Ozet | undefined;
console.log(JSON.stringify({
  cikti, sonuc: rapor.sonuc, kare: rapor.kare, cpuMs: c && { p50: c.p50, p95: c.p95, enCok: c.enCok },
  cagri: (rapor.cagri as Ozet | undefined)?.enCok, ucgen: (rapor.ucgen as Ozet | undefined)?.enCok,
  doku: rapor.doku, geometri: rapor.geometri, inenBayt: rapor.inenBayt, butce: rapor.butce, hatalar,
}, null, 1));
process.exitCode = gecti ? 0 : 1;
