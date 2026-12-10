// P1 çekirdek senaryosu (belgeler/ilk-dilim-plani.json P1 kabul ölçütleri; MIMARI.md §4.5, §6.9, §6.10):
//   1. Kalite: ?kalite=dusuk|orta|yuksek → __agriTest.kademe(); menüden seçim agri-ayarlar-1'e yazılır ve
//      ?kalite yokken bir sonraki açılışta geçerli olur.
//   2. Derinlik: varsayılan kip bu makinede 'ters-f32'; 25 km'de 20 m aralıklı iki düzlemde öndekinin rengi
//      piksellerin ≥ %99,9'unda. Üç kipin kare süresi ve test sonucu ciktilar/olcum/derinlik-<kip>.json'a.
//   3. Duraklatma: duraklat('gizli') ve duraklat('menu') sonrası 1 s'de çizilen kare 0; surdur sonrası > 0 (ilk kare
//      en çok 10 s beklenir: GPU'suz sunucuda SwiftShader ile bir kare ≈ 0,8 s sürüyor, 1 s'de kare çıkmayabiliyor).
//      (Plandaki 'sahne' nedeni kullanıcı kararıyla kalktı: iframe sahne köprüsü yok; MIMARI.md §6.2.)
//   4. Bağlam kaybı: WEBGL_lose_context.loseContext() → sayfa yeniden yüklenir → data-durum yeniden 'hazir'.
//   5. Veri yok: ?veri=sentetik ile olmayan bir bölge → data-durum 'hata' ve ayrıntıda '?veri=ornek' yolu
//      (Vite geliştirme sunucusu olmayan yola index.html'i 200 ile döndürür; npm start 404).
//   6. Görsel: gunesTesti (gökteki güneş çevresi SunLight yönünde mi): fiziksel gökte ve sentetik bir HDRI ile
//      (?hdri; güneşi bilinen yerde, döndürme işaretinin uçtan uca sınaması); dokuDizisiDene (işçide çözme,
//      katman sırası, dikey çevirme).
//   7. 2B: bu platformun taban görüntüleriyle karşılaştırma (araclar/dogrula/taban.ts): Windows taban/ ile
//      piksel farkı TAM 0; Linux taban/linux/ ile 0 ya da yalnız ±2 düzeylik tarama gürültüsü (≤ %0,5 piksel).
//
//   npm run senaryo -- cekirdek [--gpu yazilim]

import fs from 'node:fs';
import path from 'node:path';
import { ozetle } from '../../../web/dunya/src/cekirdek/istatistik.ts';
import { CIKTILAR } from '../../yollar.ts';
import { ikiBoyutKarsilastir } from '../taban.ts';
import type { SenaryoBaglami } from '../tipler.ts';

interface DerinlikTestiSonucu { kip: string; near: number; onde: number; arkada: number; diger: number; onOrani: number; genislik: number; yukseklik: number }
interface Dokum { kareMs: number[]; gpuMs: number[]; cagri: number[] }
interface GunesTestiSonucu { sapmaDerece: number; dx: number; dy: number; esik: number; piksel: number }
interface GorselBilgisi { gok: string; hdri: string | null; gunes: { azimutDerece: number; yukseklikDerece: number } }
interface DokuDizisiSonucu { derinlik: number; boy: number; k0alt: number[]; k0ust: number[]; k1alt: number[] }

const KIPLER = ['ters-f32', 'log', 'standart'] as const;

/** Öğle azimutu (ızgara), gorsel/gunes.ts OGLE_IZGARA_AZIMUTU */
const OGLE_AZIMUTU = 180.55;
/** gunesTesti'nde izin verilen sapma (derece): 40°'lik görüşte ≈ 9 piksel */
const GUNES_SAPMA_SINIRI = 0.5;

/**
 * Sentetik eşdikdörtgen gök, Radiance RGBE (düz satırlar; HDRLoader 'run length' olmayan satırı düz okur).
 * 1°/piksel. Düzgün gök + güneş çevresi parlaması (gunesTesti'nin bulacağı parlak bölge; hdriIsle yalnız 3°'lik
 * diskteki fazlalığı alır) + 3 × 3 piksellik güneş. Güneş dosyada (sutun, satir): yükseklik 90 − (satir + 0,5).
 */
export function sentetikGokHdr(sutun: number, satir: number): Buffer {
  const W = 360;
  const H = 180;
  const L0 = [0.5, 0.7, 1.0];
  const yon = (c: number, r: number) => {
    const fi = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
    const el = (0.5 - (r + 0.5) / H) * Math.PI;
    return [Math.cos(el) * Math.cos(fi), Math.sin(el), Math.cos(el) * Math.sin(fi)];
  };
  const g = yon(sutun, satir);
  const rgb = new Float64Array(W * H * 3);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = (c + r * W) * 3;
      if (r >= H / 2) {
        rgb.fill(0.05, i, i + 3);
        continue;
      }
      const d = yon(c, r);
      const aci = Math.acos(Math.min(1, d[0] * g[0] + d[1] * g[1] + d[2] * g[2]));
      const parlama = 1 + 3 * Math.exp(-aci / (10 * Math.PI / 180));
      for (let k = 0; k < 3; k++) rgb[i + k] = L0[k] * parlama;
    }
  }
  // Güneşin dik aydınlığı gökten yatay aydınlığın ≈ 6 katı (açık gök; gorsel/gunes.ts IES modeli) olsun diye
  // E = 20 doku birimi·sr, 3 × 3 bloğa (köşeler boş) 0,6 / 4 × 0,1 ağırlıkla: L += E·w / dω
  const E = 20;
  for (const [dc, dr, w] of [[0, 0, 0.6], [-1, 0, 0.1], [1, 0, 0.1], [0, -1, 0.1], [0, 1, 0.1]]) {
    const rr = satir + dr;
    const dOmega = ((2 * Math.PI) / W) * (Math.PI / H) * Math.cos((0.5 - (rr + 0.5) / H) * Math.PI);
    const i = (sutun + dc + rr * W) * 3;
    const L = (E * w) / dOmega;
    rgb[i] += L;
    rgb[i + 1] += L * 0.95;
    rgb[i + 2] += L * 0.85;
  }
  const baslik = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`, 'ascii');
  const veri = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    const v = Math.max(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]);
    if (v < 1e-32) continue;
    const e = Math.floor(Math.log2(v)) + 1; // v = m · 2^e, m ∈ [0,5, 1)
    const olcek = 256 / 2 ** e;
    for (let k = 0; k < 3; k++) veri[p * 4 + k] = Math.min(255, Math.floor(rgb[p * 3 + k] * olcek));
    veri[p * 4 + 3] = e + 128;
  }
  return Buffer.concat([baslik, veri]);
}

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
  const duraklatma: Record<string, { durakken: number; surunce: number; ilkKareMs: number }> = {};
  for (const neden of ['gizli', 'menu'] as const) {
    await b.testIslevi('duraklat', neden);
    await b.bekle(100); // çizilmekte olan kare bitsin
    const k0 = await b.testIslevi<number>('kare');
    await b.bekle(1000);
    const k1 = await b.testIslevi<number>('kare');
    await b.testIslevi('surdur', neden);
    const t0 = Date.now();
    let k2 = k1;
    while (k2 === k1 && Date.now() - t0 < 10_000) {
      await b.bekle(100);
      k2 = await b.testIslevi<number>('kare');
    }
    duraklatma[neden] = { durakken: k1 - k0, surunce: k2 - k1, ilkKareMs: Date.now() - t0 };
    b.kanit(k1 - k0 === 0, `duraklat('${neden}') sonrası 1 s'de ${k1 - k0} kare çizildi`);
    b.kanit(k2 - k1 > 0, `surdur('${neden}') sonrası 10 s'de kare çizilmedi`);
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

  // 5. Veri yok: yol gösterici ileti (beklenen konsol hatası listeden çıkarılır, başka hata olmamalı)
  {
    const hatalar = b.hatalar as string[];
    const n0 = hatalar.length;
    await b.sayfa.goto(`${b.kok}dunya/?test&veri=sentetik&bolge=olmayan-bolge`, { waitUntil: 'load', timeout: 60_000 });
    await b.sayfa.waitForFunction(
      () => ['hazir', 'hata'].includes(document.documentElement.dataset.durum ?? ''), null, { timeout: 60_000, polling: 100 },
    );
    const [durum, ayrinti, gorunen] = await b.sayfa.evaluate(() => [
      document.documentElement.dataset.durum ?? '',
      document.documentElement.dataset.durumAyrinti ?? '',
      document.querySelector('#arayuz .hata')?.textContent ?? '',
    ]);
    await b.goruntu('veri-yok');
    const gelen = hatalar.splice(n0);
    b.rapor('veriYok', { durum, ayrinti, gorunen, konsol: gelen });
    b.kanit(durum === 'hata', `olmayan bölgede data-durum ${durum}`);
    b.kanit(ayrinti.includes('Bölge verisi yok') && ayrinti.includes('?veri=ornek'), `yol gösterici ileti yok: ${ayrinti}`);
    b.kanit(gorunen.includes('?veri=ornek'), `ileti sayfada görünmüyor: ${gorunen}`);
    b.kanit(gelen.length > 0 && gelen.every((h) => h.includes('Dünya başlatılamadı')), `beklenmeyen konsol hatası: ${gelen.join(' | ')}`);
  }

  // 6. Görsel: güneş yönü (fiziksel gök ve sentetik HDRI) ve doku dizisi
  {
    await b.ac(dunya(''));
    const fiziksel = await b.testIslevi<GunesTestiSonucu>('gunesTesti');
    const fBilgi = await b.testIslevi<GorselBilgisi>('gorsel');
    b.kanit(fBilgi.gok === 'atmosfer', `ornek'te gök fiziksel olmalı: ${fBilgi.gok}`);
    b.kanit(fiziksel.sapmaDerece < GUNES_SAPMA_SINIRI, `fiziksel gök: güneş çevresi SunLight'tan ${fiziksel.sapmaDerece.toFixed(2)}° sapıyor`);

    // Sentetik HDRI: güneş dosyada 72,5° yükseklikte, azimut ≈ 210,5° → öğle azimutuna ≈ 30° döndürülmeli
    const satir = 17;
    const hdrYolu = 'test/sentetik-gok.hdr';
    await b.sayfa.route(`**/${hdrYolu}`, (yol) => yol.fulfill({ body: sentetikGokHdr(300, satir), contentType: 'image/vnd.radiance' }));
    await b.ac(dunya(`&hdri=${hdrYolu}`));
    const hBilgi = await b.testIslevi<GorselBilgisi>('gorsel');
    const hdri = await b.testIslevi<GunesTestiSonucu>('gunesTesti');
    await b.sayfa.unroute(`**/${hdrYolu}`);
    await b.goruntu('sentetik-hdri');
    const beklenenYukseklik = 90 - (satir + 0.5);
    b.kanit(hBilgi.gok === 'hdri' && hBilgi.hdri !== null, `?hdri yüklenmedi: ${JSON.stringify(hBilgi)}`);
    b.kanit(Math.abs(hBilgi.gunes.yukseklikDerece - beklenenYukseklik) < 0.01,
      `HDRI güneşi ${hBilgi.gunes.yukseklikDerece}°, beklenen ${beklenenYukseklik}°`);
    b.kanit(Math.abs(hBilgi.gunes.azimutDerece - OGLE_AZIMUTU) < 0.01, `HDRI güneşi azimutu ${hBilgi.gunes.azimutDerece}°`);
    b.kanit(hdri.sapmaDerece < GUNES_SAPMA_SINIRI, `HDRI: gökteki güneş SunLight'tan ${hdri.sapmaDerece.toFixed(2)}° sapıyor (döndürme işareti?)`);

    // Doku dizisi: kırmızı ve mavi katman, üst çeyrekleri beyaz; flipY ile satır 0 görüntünün altı
    const dizi = await b.testIslevi<DokuDizisiSonucu>('dokuDizisiDene', 64);
    const esit = (a: number[], e: number[]) => a.length === 4 && a.every((x, i) => Math.abs(x - e[i]) <= 2);
    b.kanit(dizi.derinlik === 2 && dizi.boy === 64, `doku dizisi ${dizi.derinlik} katman, ${dizi.boy} px`);
    b.kanit(esit(dizi.k0alt, [255, 0, 0, 255]), `katman 0 alt satırı kırmızı değil: ${dizi.k0alt}`);
    b.kanit(esit(dizi.k0ust, [255, 255, 255, 255]), `katman 0 üst satırı beyaz değil (dikey çevirme?): ${dizi.k0ust}`);
    b.kanit(esit(dizi.k1alt, [0, 0, 255, 255]), `katman 1 mavi değil (katman sırası?): ${dizi.k1alt}`);

    b.rapor('gorsel', {
      fizikselGok: { ...fiziksel, gunes: fBilgi.gunes },
      sentetikHdri: { ...hdri, gunes: hBilgi.gunes, beklenenYukseklik, beklenenAzimut: OGLE_AZIMUTU },
      dokuDizisi: dizi,
    });
  }

  // 7. 2B gerilemesi (bu platformun tabanıyla ve ölçütüyle)
  // 3B sayfası kapatılır: GPU'suz sunucuda SwiftShader çizimi iki çekirdeği doldurup 2B tarayıcısının ekran
  // görüntüsünü zaman aşımına düşürüyordu (uzak koşuda görüldü)
  await b.sayfa.goto('about:blank');
  const ikiBoyut = await ikiBoyutKarsilastir(b);
  b.rapor('ikiBoyut', ikiBoyut);
  for (const [ad, s] of Object.entries(ikiBoyut.sayfalar)) {
    b.kanit(s.gecti, `2B ${ad}: taban/${ikiBoyut.taban} ile ${s.farkliPiksel} piksel farklı, en büyük fark ${s.enBuyukFark} ` +
      `(sınır: ${ikiBoyut.sinir.enBuyukFark} düzey, ${ikiBoyut.sinir.enCokPiksel} piksel; ${s.deneme} deneme: ${s.denemeler.join(', ')})`);
  }
}
