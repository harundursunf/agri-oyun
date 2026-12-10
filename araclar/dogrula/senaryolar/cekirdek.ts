// P1 çekirdek senaryosu (belgeler/ilk-dilim-plani.json P1 kabul ölçütleri; MIMARI.md §4.5, §6.9, §6.10):
//   1. Kalite: ?kalite=dusuk|orta|yuksek → __agriTest.kademe(); menüden seçim agri-ayarlar-1'e yazılır ve
//      ?kalite yokken bir sonraki açılışta geçerli olur.
//   2. Derinlik: varsayılan kip bu makinede 'ters-f32'; 25 km'de 20 m aralıklı iki düzlemde öndekinin rengi
//      piksellerin ≥ %99,9'unda. Üç kipin kare süresi ve test sonucu ciktilar/olcum/derinlik-<kip>.json'a.
//   3. Duraklatma: duraklat('gizli') ve duraklat('menu') sonrası 1 s'de çizilen kare 0; surdur sonrası > 0.
//      (Plandaki 'sahne' nedeni kullanıcı kararıyla kalktı: iframe sahne köprüsü yok; MIMARI.md §6.2.)
//   4. Bağlam kaybı: WEBGL_lose_context.loseContext() → sayfa yeniden yüklenir → data-durum yeniden 'hazir'.
//   5. 2B: taban görüntüleriyle piksel farkı 0 (senaryolar/2b.ts).
//
//   npm run senaryo -- cekirdek

import fs from 'node:fs';
import path from 'node:path';
import { ozetle } from '../../../web/dunya/src/cekirdek/istatistik.ts';
import { CIKTILAR } from '../../yollar.ts';
import type { SenaryoBaglami } from '../tipler.ts';
import { calistir as ikiBoyut } from './2b.ts';

interface DerinlikTestiSonucu { kip: string; near: number; onde: number; arkada: number; diger: number; onOrani: number; genislik: number; yukseklik: number }
interface Dokum { kareMs: number[]; gpuMs: number[]; cagri: number[] }

const KIPLER = ['ters-f32', 'log', 'standart'] as const;

export async function calistir(b: SenaryoBaglami): Promise<void> {
  const veri = b.secenekler.veri;
  const dunya = (ek: string) => `dunya/?test&veri=${veri}${ek}`;

  // 1. Kalite kademesi
  const kademeler: Record<string, string> = {};
  for (const ad of ['dusuk', 'orta', 'yuksek']) {
    await b.ac(dunya(`&kalite=${ad}`));
    kademeler[ad] = await b.testIslevi<string>('kademe');
    b.kanit(kademeler[ad] === ad, `?kalite=${ad} → kademe() ${kademeler[ad]}`);
  }
  // Menüden seçim (P6'nın menüsü kademeKaydet'i çağırır; burada aynı işlev)
  await b.testIslevi('kaliteSec', 'yuksek');
  const ayar = await b.sayfa.evaluate(() => localStorage.getItem('agri-ayarlar-1'));
  b.kanit(ayar !== null && (JSON.parse(ayar) as { kalite?: string }).kalite === 'yuksek', `agri-ayarlar-1 yazılmadı: ${ayar}`);
  await b.ac(dunya(''));
  const kayitli = await b.testIslevi<string>('kademe');
  const kaynak = await b.testIslevi<string>('kademeKaynagi');
  b.kanit(kayitli === 'yuksek' && kaynak === 'kayit', `kayıtlı seçim uygulanmadı: ${kayitli} (${kaynak})`);
  await b.testIslevi('kaliteSec', null);
  b.rapor('kalite', { kademeler, menuSecimi: { ayar, sonrakiAcilis: kayitli, kaynak } });

  // 2. Derinlik
  await b.ac(dunya(''));
  const varsayilan = await b.testIslevi<string>('derinlikKipi');
  b.kanit(varsayilan === 'ters-f32', `bu makinede varsayılan kip ters-f32 olmalı: ${varsayilan}`);
  const derinlik: Record<string, unknown> = {};
  fs.mkdirSync(path.join(CIKTILAR, 'olcum'), { recursive: true });
  for (const kip of KIPLER) {
    await b.ac(dunya(`&derinlik=${kip}`));
    const secilen = await b.testIslevi<string>('derinlikKipi');
    b.kanit(secilen === kip, `?derinlik=${kip} → ${secilen}`);
    const test = await b.testIslevi<DerinlikTestiSonucu>('derinlikTesti');
    // Kare süresi: 3 s'lik ölçüm (CPU: güncelleme + gönderim; GPU: zaman sorgusu)
    await b.testIslevi('olcumAl', true);
    await b.bekle(3000);
    const d = await b.testIslevi<Dokum>('olcumAl');
    const sonuc = {
      tarih: new Date().toISOString(),
      kip,
      derinlikTesti: test,
      gorsel: await b.testIslevi('gorsel'),
      cpuMs: ozetle(d.kareMs),
      gpuMs: d.gpuMs.length ? ozetle(d.gpuMs) : null,
      cagri: ozetle(d.cagri),
    };
    fs.writeFileSync(path.join(CIKTILAR, 'olcum', `derinlik-${kip}.json`), JSON.stringify(sonuc, null, 1));
    derinlik[kip] = { onOrani: test.onOrani, arkada: test.arkada, cpuP50: sonuc.cpuMs.p50, cpuP95: sonuc.cpuMs.p95, gpuP50: sonuc.gpuMs?.p50 ?? null };
    if (kip === varsayilan) {
      b.kanit(test.onOrani >= 0.999, `${kip}: öndeki düzlem piksellerin yalnız %${(test.onOrani * 100).toFixed(3)}'ünde`);
      b.kanit(test.onde + test.arkada > 0.9 * test.genislik * test.yukseklik, `${kip}: düzlemler ekranı kaplamadı`);
    }
  }
  b.rapor('derinlik', derinlik);

  // 3. Duraklatma
  await b.ac(dunya(''));
  const duraklatma: Record<string, { durakken: number; surunce: number }> = {};
  for (const neden of ['gizli', 'menu'] as const) {
    await b.testIslevi('duraklat', neden);
    await b.bekle(100); // çizilmekte olan kare bitsin
    const k0 = await b.testIslevi<number>('kare');
    await b.bekle(1000);
    const k1 = await b.testIslevi<number>('kare');
    await b.testIslevi('surdur', neden);
    await b.bekle(1000);
    const k2 = await b.testIslevi<number>('kare');
    duraklatma[neden] = { durakken: k1 - k0, surunce: k2 - k1 };
    b.kanit(k1 - k0 === 0, `duraklat('${neden}') sonrası 1 s'de ${k1 - k0} kare çizildi`);
    b.kanit(k2 - k1 > 0, `surdur('${neden}') sonrası kare çizilmedi`);
  }
  b.rapor('duraklatma', duraklatma);

  // 4. Bağlam kaybı → yeniden yükleme → hazır
  await b.sayfa.evaluate(() => {
    (window as unknown as { __eskiSayfa: boolean }).__eskiSayfa = true;
  });
  const yuklendi = b.sayfa.waitForEvent('load', { timeout: 30_000 });
  await b.testIslevi('baglamKaybet');
  await yuklendi;
  await b.sayfa.waitForFunction(
    () => !(window as unknown as { __eskiSayfa?: boolean }).__eskiSayfa && document.documentElement.dataset.durum === 'hazir',
    null, { timeout: 60_000, polling: 100 },
  );
  b.rapor('baglamKaybi', { yenidenYuklendi: true, durum: await b.sayfa.evaluate(() => document.documentElement.dataset.durum) });
  await b.goruntu('baglam-kaybi-sonrasi');

  // 5. 2B gerilemesi
  await ikiBoyut(b);
}
