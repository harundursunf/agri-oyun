// P6 etkileşim senaryosu (MIMARI.md §6.8, §10.2):
//   npm run senaryo -- etkilesim [--veri ornek] [--gpu yazilim]
//
// Adımlar:
//   1. Dünya açılır; depolama çağrıları sayfaya eklenen bir izleyiciyle kaydedilir.
//   2. Saray tetiğine ışınlanılır → etkin tetik ve istem ("İshak Paşa Sarayı · incele [E]").
//   3. E → yer bilgisi paneli: başlık ve satırlar yerler.json ile birebir, her satırın kaynağı (ad + adres)
//      görünür; girdi kapalı (oyuncu yürümez); ziyaret 'agri-dunya-1'e hemen yazılmış.
//   4. E ile kapanır; istem tüketilir, E paneli yeniden açmaz. Tetikten çıkıp girince istem geri gelir; istem
//      düğmesine ve "Kapat" düğmesine dokunuşla da açılır/kapanır;
//      Esc paneli kapatır ve menüyü AÇMAZ. Ziyaretin ilk tarihi korunur.
//   5. Yürü, sayfayı YENİLE → konum ≤ 1 m farkla ve ziyaret geri gelir.
//   6. Oynanabilir sınır: kameranın baktığı kenara 6 m'den 60 s (en az 300 kare) koşarak 'ileri' →
//      oyuncu çokgenin içinde kalır, sınırda durur, "Oynanabilir alanın sınırı" yazısı görünür.
//   7. Menü (Esc): künyede ATIFLAR ve YASAL_NOTLAR metinleri birebir; döngü durur; Devam ile sürer.
//   8. ?sifirla: yalnız 'agri-dunya-1' silinir; ziyaret ve konum gelmez.
//   9. Bütün 3B sayfa yüklemelerinde 'agri-kayit-1' hiçbir depolama çağrısında geçmez (clear da yok).
//  10. 2B: yeni tarayıcıda üç 2B sayfası, bu platformun taban görüntüleriyle (taban/<platform>/ varsa o)
//      piksel farkı.
// Konsol hatası ve pageerror senaryo çalıştırıcısında başarısızlıktır.

import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ATIFLAR, YASAL_NOTLAR } from '../../../ortak/atiflar.ts';
import type { TetikTanimi, UtmNokta, YerBilgisiTanimi } from '../../../ortak/sozlesme.ts';
import { cokgenIcinde, sinirUzakligi } from '../../../web/dunya/src/etkilesim/cokgen.ts';
import { SINIR } from '../../../web/dunya/src/etkilesim/sinir.ts';
import { DEPO_KOKU, TABAN } from '../../yollar.ts';
import { karsilastir } from '../karsilastir.ts';
import { acVeBekle, adres, sayfaAc, tarayiciAc, ZAMAN_CARPANI } from '../tarayici.ts';
import type { SenaryoBaglami } from '../tipler.ts';

const DUNYA_ANAHTARI = 'agri-dunya-1';
const IKI_B_ANAHTARI = 'agri-kayit-1';

const YERLER = JSON.parse(
  fs.readFileSync(path.join(DEPO_KOKU, 'web/dunya/src/icerik/yerler.json'), 'utf8'),
) as Record<string, YerBilgisiTanimi>;

/** Sayfa betiklerinden önce çalışır: localStorage çağrılarını kaydeder; asıl okuma test için ayrıca açılır */
function depoIzleyici(): void {
  const kayit: string[] = [];
  const P = Storage.prototype;
  const asil = { getItem: P.getItem, setItem: P.setItem, removeItem: P.removeItem, clear: P.clear, key: P.key };
  const w = window as unknown as Record<string, unknown>;
  w.__depoErisimleri = kayit;
  w.__depoOku = (k: string) => asil.getItem.call(localStorage, k);
  P.getItem = function (this: Storage, k: string) {
    kayit.push(`getItem:${k}`);
    return asil.getItem.call(this, k);
  };
  P.setItem = function (this: Storage, k: string, v: string) {
    kayit.push(`setItem:${k}`);
    return asil.setItem.call(this, k, v);
  };
  P.removeItem = function (this: Storage, k: string) {
    kayit.push(`removeItem:${k}`);
    return asil.removeItem.call(this, k);
  };
  P.clear = function (this: Storage) {
    kayit.push('clear');
    return asil.clear.call(this);
  };
  P.key = function (this: Storage, i: number) {
    kayit.push(`key:${i}`);
    return asil.key.call(this, i);
  };
}

interface SinirDurumu { mesafe: number; uyari: boolean; engelli: boolean; yazi: boolean; kameraTahmini: number }

export async function calistir(b: SenaryoBaglami): Promise<void> {
  const sayfa = b.sayfa;
  await sayfa.addInitScript(depoIzleyici);
  const erisimler: string[] = [];
  /** Sayfa ayrılmadan önce o yüklemenin depolama çağrılarını toplar */
  const erisimTopla = async (etiket: string) => {
    const e = await sayfa.evaluate(() => [...((window as unknown as { __depoErisimleri?: string[] }).__depoErisimleri ?? [])]);
    erisimler.push(...e.map((x) => `${etiket} ${x}`));
    return e;
  };
  const depoOku = (k: string) => sayfa.evaluate((a) => (window as unknown as { __depoOku: (k: string) => string | null }).__depoOku(a), k);
  const kare = () => b.testIslevi<number>('kare');
  const kareBekle = async (n: number, enCokMs = 60_000 * ZAMAN_CARPANI) => {
    const hedef = (await kare()) + n;
    const son = Date.now() + enCokMs;
    while ((await kare()) < hedef) {
      if (Date.now() > son) throw new Error(`${n} kare ${enCokMs} ms'de çizilmedi`);
      await b.bekle(30);
    }
  };
  const kosulBekle = async (ad: string, f: () => Promise<boolean>, enCokMs = 20_000 * ZAMAN_CARPANI) => {
    const son = Date.now() + enCokMs;
    while (!(await f())) {
      if (Date.now() > son) throw new Error(`beklenen olmadı: ${ad}`);
      await b.bekle(50);
    }
  };
  /**
   * Tuşu n kare basılı tutar. Test kipinde her kare 1/60 s'lik bir adım; GPU'suz sunucuda kare hızı düşük
   * olduğundan süre yerine kare sayılır (20 kare yürüyüş ≈ 0,47 m).
   */
  const kareBoyuncaBas = async (tus: string, n: number) => {
    await sayfa.keyboard.down(tus);
    try {
      await kareBekle(n);
    } finally {
      await sayfa.keyboard.up(tus);
    }
  };
  const konum = () => b.testIslevi<UtmNokta>('konum');
  const ziyaretler = () => b.testIslevi<Record<string, string>>('ziyaretler');
  const panelAcik = async () => (await b.testIslevi<{ acik: boolean }>('yerBilgisi')).acik;
  const istem = async () => {
    const d = sayfa.locator('.etkilesim-dugmesi');
    return { gorunur: await d.isVisible(), metin: ((await d.textContent()) ?? '').trim() };
  };
  const yazilar = () => sayfa.evaluate(() => document.fonts.ready.then(() => undefined));

  // 1. Açılış (temiz bağlam; 'navigate' açılışı ?test kipinde kayıtlı konumu yüklemez)
  await b.ac(b.dunyaAdresi());
  const baslangic = await konum();
  b.kanit((await depoOku(DUNYA_ANAHTARI)) === null, 'temiz bağlamda agri-dunya-1 olmamalı');

  // 2. Tetik ve istem
  const tetikler = await b.testIslevi<TetikTanimi[]>('tetikler');
  const tetik = tetikler.find((t) => t.yer === 'ishak-pasa-sarayi');
  b.kanit(tetik, `saray tetiği yok: ${JSON.stringify(tetikler.map((t) => t.id))}`);
  const yer = YERLER[tetik.yer];
  b.kanit(yer, `yerler.json'da ${tetik.yer} yok`);
  let merkez: { e: number; n: number };
  if (tetik.alan.tur === 'daire') merkez = { e: tetik.alan.e, n: tetik.alan.n };
  else {
    const nk = tetik.alan.noktalar;
    merkez = { e: nk.reduce((t, p) => t + p[0], 0) / nk.length, n: nk.reduce((t, p) => t + p[1], 0) / nk.length };
  }
  const tetikYaricapi = tetik.alan.tur === 'daire' ? tetik.alan.yaricap : 10;
  b.kanit((await b.testIslevi('etkin')) === null, 'başlangıçta tetik etkin olmamalı');
  b.kanit(!(await istem()).gorunur, 'başlangıçta istem görünmemeli');
  await b.testIslevi('isinla', merkez.e, merkez.n);
  await kareBekle(5);
  b.kanit((await b.testIslevi('etkin')) === tetik.id, 'tetiğe ışınlanınca tetik etkin olmalı');
  const istem1 = await istem();
  b.kanit(istem1.gorunur && istem1.metin === tetik.istem, `istem: ${JSON.stringify(istem1)} (beklenen "${tetik.istem}")`);
  b.kanit(tetik.istem === 'İshak Paşa Sarayı · incele [E]', `istem metni: ${tetik.istem}`);
  await b.goruntu('1-istem');

  // 3. E → panel
  await sayfa.keyboard.press('KeyE');
  await kosulBekle('E ile panel açılmalı', panelAcik);
  const dom = await sayfa.evaluate(() => {
    const p = document.querySelector<HTMLElement>('.yer-bilgisi');
    return {
      gorunur: !!p && !p.hidden && p.getBoundingClientRect().width > 0,
      baslik: p?.querySelector('.yer-bilgisi-baslik')?.textContent ?? '',
      satirlar: [...(p?.querySelectorAll('.yer-bilgisi-satir') ?? [])].map((li) => ({
        metin: li.querySelector('.yer-bilgisi-metin')?.textContent ?? '',
        kaynak: li.querySelector('a')?.getAttribute('href') ?? '',
        kaynakAdi: li.querySelector('a')?.textContent ?? '',
        adres: li.querySelector('.yer-bilgisi-adres')?.textContent ?? '',
        adresGorunur: (li.querySelector('.yer-bilgisi-adres')?.getBoundingClientRect().height ?? 0) > 0,
        kaynakYaziBoyu: Number.parseFloat(getComputedStyle(li.querySelector('.yer-bilgisi-kaynak') ?? li).fontSize),
        metinYaziBoyu: Number.parseFloat(getComputedStyle(li.querySelector('.yer-bilgisi-metin') ?? li).fontSize),
      })),
    };
  });
  b.rapor('panel', dom);
  b.kanit(dom.gorunur, 'panel görünmüyor');
  b.kanit(dom.baslik === yer.ad, `başlık "${dom.baslik}" ≠ "${yer.ad}"`);
  b.kanit(dom.satirlar.length === yer.bilgiler.length, `satır sayısı ${dom.satirlar.length} ≠ ${yer.bilgiler.length}`);
  yer.bilgiler.forEach((bilgi, i) => {
    const s = dom.satirlar[i];
    b.kanit(s.metin === bilgi.metin, `satır ${i + 1} metni yerler.json ile aynı değil: "${s.metin}"`);
    b.kanit(s.kaynak === bilgi.kaynak && s.kaynakAdi === bilgi.kaynakAdi, `satır ${i + 1} kaynağı: ${s.kaynakAdi} ${s.kaynak}`);
    b.kanit(s.adresGorunur && bilgi.kaynak.includes(s.adres), `satır ${i + 1} adresi görünmüyor: "${s.adres}"`);
    b.kanit(s.kaynakYaziBoyu < s.metinYaziBoyu, `satır ${i + 1} kaynağı küçük yazıyla olmalı (${s.kaynakYaziBoyu} / ${s.metinYaziBoyu})`);
  });
  b.kanit(!(await istem()).gorunur, 'panel açıkken istem gizli olmalı');
  // Girdi kapalı: oyuncu yürümez
  const k0 = await konum();
  await kareBoyuncaBas('KeyW', 20);
  await kareBekle(3);
  const k1 = await konum();
  b.kanit(Math.hypot(k1.e - k0.e, k1.n - k0.n) < 0.05, `panel açıkken oyuncu yürüdü: ${Math.hypot(k1.e - k0.e, k1.n - k0.n)} m`);
  // Ziyaret kaydı: bellekte ve agri-dunya-1'de, hemen
  const z1 = await ziyaretler();
  b.kanit(typeof z1[tetik.yer] === 'string' && !Number.isNaN(Date.parse(z1[tetik.yer])), `ziyaret yok: ${JSON.stringify(z1)}`);
  const kayit1 = JSON.parse((await depoOku(DUNYA_ANAHTARI)) ?? 'null') as { ziyaretler?: Record<string, string>; konum?: UtmNokta } | null;
  b.kanit(kayit1?.ziyaretler?.[tetik.yer] === z1[tetik.yer], `ziyaret agri-dunya-1'e hemen yazılmadı: ${JSON.stringify(kayit1)}`);
  await yazilar();
  await kareBekle(2);
  await b.goruntu('2-panel');

  // 4. Kapat (E); yeniden açılmaz; çık-gir; Esc ile kapat, menü açılmaz
  await sayfa.keyboard.press('KeyE');
  await kosulBekle('E ile panel kapanmalı', async () => !(await panelAcik()));
  await kareBekle(3);
  b.kanit(!(await istem()).gorunur, 'kapandıktan sonra istem, tetikten çıkılana dek gizli olmalı');
  await sayfa.keyboard.press('KeyE');
  await kareBekle(5);
  b.kanit(!(await panelAcik()), 'panel kendiliğinden yeniden açılmamalı');
  const k2 = await konum();
  await kareBoyuncaBas('KeyW', 20);
  await kareBekle(3);
  const k3 = await konum();
  b.kanit(Math.hypot(k3.e - k2.e, k3.n - k2.n) > 0.05, 'panel kapanınca girdi geri gelmeli (oyuncu yürümedi)');
  // Çık (çıkış yarıçapının dışına) ve gir
  await b.testIslevi('isinla', merkez.e, merkez.n - tetikYaricapi * 1.2 - 6);
  await kareBekle(5);
  b.kanit((await b.testIslevi('etkin')) === null, 'tetikten çıkınca etkin tetik kalmamalı');
  await b.testIslevi('isinla', merkez.e, merkez.n);
  await kareBekle(5);
  b.kanit((await istem()).gorunur, 'yeniden girince istem görünmeli');
  // Dokunuş yolu: istem düğmesine dokun → açılır; "Kapat" düğmesine dokun → kapanır
  await sayfa.locator('.etkilesim-dugmesi').click();
  await kosulBekle('istem düğmesiyle panel açılmalı', panelAcik);
  await sayfa.locator('.yer-bilgisi-kapat').click();
  await kosulBekle('Kapat düğmesiyle panel kapanmalı', async () => !(await panelAcik()));
  await b.testIslevi('isinla', merkez.e, merkez.n - tetikYaricapi * 1.2 - 6);
  await kareBekle(5);
  await b.testIslevi('isinla', merkez.e, merkez.n);
  await kareBekle(5);
  b.kanit((await istem()).gorunur, 'üçüncü girişte istem görünmeli');
  await sayfa.keyboard.press('KeyE');
  await kosulBekle('ikinci açılış', panelAcik);
  await sayfa.keyboard.press('Escape');
  await kosulBekle('Esc ile panel kapanmalı', async () => !(await panelAcik()));
  await kareBekle(5);
  const menuGorunur = () => sayfa.evaluate(() => !(document.querySelector<HTMLElement>('.oyun-menusu')?.hidden ?? true));
  b.kanit(!(await menuGorunur()), 'paneli kapatan Esc menüyü açmamalı');
  const z2 = await ziyaretler();
  b.kanit(z2[tetik.yer] === z1[tetik.yer], `ziyaretin ilk tarihi korunmalı: ${z1[tetik.yer]} → ${z2[tetik.yer]}`);

  // 5. Yürü ve sayfayı yenile: konum ve ziyaret geri gelir
  await kareBoyuncaBas('KeyW', 90);
  await kareBekle(10);
  const once = await konum();
  await erisimTopla('acilis');
  await sayfa.reload({ waitUntil: 'load', timeout: 60_000 * ZAMAN_CARPANI });
  await sayfa.waitForFunction(() => ['hazir', 'hata'].includes(document.documentElement.dataset.durum ?? ''), null, { timeout: 60_000 * ZAMAN_CARPANI, polling: 100 });
  b.kanit((await sayfa.evaluate(() => document.documentElement.dataset.durum)) === 'hazir', 'yenilemeden sonra sayfa hazır değil');
  const gezinti = await sayfa.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).type);
  const sonra = await konum();
  const fark = Math.hypot(sonra.e - once.e, sonra.n - once.n);
  const farkH = Math.abs(sonra.h - once.h);
  const z3 = await ziyaretler();
  b.rapor('yenileme', { gezinti, once, sonra, yatayFarkM: Number(fark.toFixed(4)), duseyFarkM: Number(farkH.toFixed(4)), ziyaretler: z3 });
  b.kanit(gezinti === 'reload', `gezinti türü ${gezinti}`);
  b.kanit(Math.hypot(once.e - baslangic.e, once.n - baslangic.n) > 5, 'yenilemeden önce oyuncu başlangıçtan uzaklaşmış olmalı');
  b.kanit(fark <= 1 && farkH <= 1, `yenilemede konum geri gelmedi: ${fark.toFixed(3)} m yatay, ${farkH.toFixed(3)} m düşey`);
  b.kanit(z3[tetik.yer] === z1[tetik.yer], `yenilemede ziyaret geri gelmedi: ${JSON.stringify(z3)}`);

  // 6. Oynanabilir sınır
  const cokgen = await b.testIslevi<[number, number][]>('oynanabilir');
  b.kanit(cokgen.length >= 3, 'oynanabilir çokgen yok');
  const s0 = await b.testIslevi<SinirDurumu>('sinir');
  // Kameranın baktığı yöne en iyi uyan kenar ('ileri' oraya götürür)
  let enIyi = { puan: -2, e: 0, n: 0, icE: 0, icN: 0 };
  for (let i = 0; i < cokgen.length; i++) {
    const [ae, an] = cokgen[i];
    const [be, bn] = cokgen[(i + 1) % cokgen.length];
    const orta = { e: (ae + be) / 2, n: (an + bn) / 2 };
    const s = sinirUzakligi(cokgen, orta.e, orta.n, { mesafe: 0, disE: 0, disN: 0 });
    const puan = Math.sin(s0.kameraTahmini) * s.disE + Math.cos(s0.kameraTahmini) * s.disN;
    if (puan > enIyi.puan) enIyi = { puan, e: orta.e, n: orta.n, icE: -s.disE, icN: -s.disN };
  }
  const BAS_M = 6;
  const basla = { e: enIyi.e + enIyi.icE * BAS_M, n: enIyi.n + enIyi.icN * BAS_M };
  await b.testIslevi('isinla', basla.e, basla.n);
  await kareBekle(10);
  const sb = await b.testIslevi<SinirDurumu>('sinir');
  b.kanit(Math.abs(sb.mesafe - BAS_M) < 0.5, `sınır başlangıcı ${sb.mesafe} m`);
  const kare0 = await kare();
  const t0 = Date.now();
  await sayfa.keyboard.down('Shift');
  await sayfa.keyboard.down('KeyW');
  let enAzMesafe = Number.POSITIVE_INFINITY;
  let yaziGoruldu = false;
  let goruntuAlindi = false;
  try {
    while (Date.now() - t0 < 60_000 || (await kare()) - kare0 < 300) {
      if (Date.now() - t0 > 240_000 * ZAMAN_CARPANI) throw new Error('sınır testi 240 s içinde 300 kareye ulaşmadı');
      const d = await b.testIslevi<SinirDurumu>('sinir');
      const p = await konum();
      enAzMesafe = Math.min(enAzMesafe, d.mesafe);
      yaziGoruldu ||= d.yazi;
      b.kanit(cokgenIcinde(cokgen, p.e, p.n), `oyuncu oynanabilir alanın dışına çıktı: ${p.e}, ${p.n}`);
      if (!goruntuAlindi && d.yazi && d.mesafe < SINIR.durmaM + 1) {
        await b.goruntu('3-sinir');
        goruntuAlindi = true;
      }
      await b.bekle(1_000);
    }
  } finally {
    await sayfa.keyboard.up('KeyW');
    await sayfa.keyboard.up('Shift');
  }
  const sure = (Date.now() - t0) / 1000;
  const kareSayisi = (await kare()) - kare0;
  const son = await b.testIslevi<SinirDurumu>('sinir');
  const sonKonum = await konum();
  b.rapor('sinir', {
    basM: BAS_M, sureSn: Number(sure.toFixed(1)), kare: kareSayisi, benzetimSn: Number((kareSayisi / 60).toFixed(1)),
    enAzMesafeM: Number(enAzMesafe.toFixed(3)), sonMesafeM: Number(son.mesafe.toFixed(3)), yaziGoruldu,
  });
  b.kanit(cokgenIcinde(cokgen, sonKonum.e, sonKonum.n) && enAzMesafe > 0, `oyuncu sınırı geçti (en az ${enAzMesafe} m)`);
  b.kanit(son.mesafe < SINIR.durmaM + 1, `oyuncu sınıra yaklaşmadı: ${son.mesafe} m`);
  b.kanit(yaziGoruldu && son.yazi, '"Oynanabilir alanın sınırı" yazısı görünmedi');
  const sinirMetni = await sayfa.locator('.sinir-yazisi').textContent();
  b.kanit(sinirMetni === 'Oynanabilir alanın sınırı', `sınır yazısı: ${sinirMetni}`);
  if (!goruntuAlindi) await b.goruntu('3-sinir');

  // 7. Menü ve künye
  await sayfa.keyboard.press('Escape');
  await kosulBekle('Esc ile menü açılmalı', menuGorunur);
  const menuMetni = (await sayfa.locator('.oyun-menusu').textContent()) ?? '';
  for (const a of ATIFLAR) b.kanit(menuMetni.includes(a.metin), `künyede yok: ${a.id}`);
  for (const y of YASAL_NOTLAR) b.kanit(menuMetni.includes(y.metin), `künyede yok: ${y.id}`);
  await b.bekle(200);
  const m0 = await kare();
  await b.bekle(1_000);
  b.kanit((await kare()) === m0, 'menü açıkken döngü durmalı');
  await yazilar();
  await b.goruntu('4-menu');
  await sayfa.locator('.oyun-menusu-devam').click();
  await kareBekle(3);
  b.kanit(!(await menuGorunur()), 'Devam ile menü kapanmalı');

  // 8. ?sifirla: yalnız agri-dunya-1
  await b.testIslevi('kayitBosalt');
  const sifirlamadanOnce = await depoOku(DUNYA_ANAHTARI);
  b.kanit(sifirlamadanOnce !== null, 'sıfırlamadan önce agri-dunya-1 dolu olmalı');
  await erisimTopla('yenileme');
  await b.ac(b.dunyaAdresi('&sifirla'));
  const e3 = await erisimTopla('sifirla');
  b.kanit(e3.includes(`removeItem:${DUNYA_ANAHTARI}`), `?sifirla agri-dunya-1'i silmedi: ${e3.join(', ')}`);
  b.kanit((await depoOku(DUNYA_ANAHTARI)) === null, '?sifirla sonrası agri-dunya-1 boş olmalı (oyuncu yürümedi)');
  const z4 = await ziyaretler();
  b.kanit(Object.keys(z4).length === 0, `?sifirla sonrası ziyaret kalmamalı: ${JSON.stringify(z4)}`);
  const k4 = await konum();
  b.kanit(Math.hypot(k4.e - baslangic.e, k4.n - baslangic.n) < 1, '?sifirla sonrası başlangıç konumu');

  // 9. agri-kayit-1'e hiç dokunulmadı
  // (agri-ayarlar-1 P1'in kalite ayarıdır; P6'nın deposu yalnız agri-dunya-1'e dokunur: birim testi)
  const ikiB = erisimler.filter((x) => x.includes(IKI_B_ANAHTARI) || x.endsWith(' clear'));
  b.rapor('depolama', { cagri: erisimler.length, ozet: [...new Set(erisimler.map((x) => x.split(' ')[1]))] });
  b.kanit(erisimler.some((x) => x.endsWith(`setItem:${DUNYA_ANAHTARI}`)), 'agri-dunya-1 hiç yazılmadı');
  b.kanit(ikiB.length === 0, `agri-kayit-1'e dokunuldu: ${ikiB.join(', ')}`);
  b.kanit((await depoOku(IKI_B_ANAHTARI)) === null, 'agri-kayit-1 oluşmamalı');

  // 10. 2B gerilemesi (3B sayfası kapatılır: yazılım çiziminde 2B görüntüsünü yavaşlatmasın)
  await sayfa.goto('about:blank');
  b.rapor('ikiBoyut', await ikiBoyut(b));
}

/** 2B: yeni tarayıcıda, platformun taban görüntüleriyle; en çok 3 tur */
async function ikiBoyut(b: SenaryoBaglami): Promise<Record<string, unknown>> {
  const platform = process.platform;
  const ozel = path.join(TABAN, platform);
  const klasor = platform !== 'win32' && fs.existsSync(ozel) ? ozel : TABAN;
  const gpu = platform === 'linux' ? 'yazilim' : 'yerel';
  const sayfalar = [
    { ad: 'atla', url: '?atla' },
    { ad: 'ilce-dogubayazit', url: '?atla&ilce=dogubayazit' },
    { ad: 'sahne-ishak-pasa-sarayi', url: '?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi' },
  ];
  // Linux'ta (SwiftShader) yalnız tarama gürültüsü kabul: ±2 düzey, ≤ %0,5 piksel (P1, araclar/dogrula/taban.ts)
  const kabul = (f: { farkliPiksel: number; enBuyukFark: number }) =>
    f.farkliPiksel === 0 || (platform === 'linux' && f.enBuyukFark <= 2 && f.farkliPiksel <= Math.round(1280 * 720 * 0.005));
  const sonuc: Record<string, { turlar: { farkliPiksel: number; enBuyukFark: number }[]; gecti: boolean }> = {};
  for (const s of sayfalar) sonuc[s.ad] = { turlar: [], gecti: false };
  for (let tur = 1; tur <= 3 && sayfalar.some((s) => !sonuc[s.ad].gecti); tur++) {
    const tarayici = await tarayiciAc(gpu);
    try {
      const sayfa: Page = await sayfaAc(tarayici, b.hatalar);
      for (const s of sayfalar) {
        if (sonuc[s.ad].gecti) continue;
        await acVeBekle(sayfa, adres(b.kok, s.url), { bekle: 'yukleme' });
        const yol = path.join(b.cikti, `2b-${s.ad}.png`);
        await sayfa.screenshot({ path: yol, timeout: 30_000 * ZAMAN_CARPANI });
        const f = await karsilastir(path.join(klasor, `2b-${s.ad}.png`), yol, path.join(b.cikti, `fark-${s.ad}.png`));
        sonuc[s.ad].turlar.push({ farkliPiksel: f.farkliPiksel, enBuyukFark: f.enBuyukFark });
        sonuc[s.ad].gecti = kabul(f);
      }
    } finally {
      await tarayici.close();
    }
  }
  for (const [ad, r] of Object.entries(sonuc)) {
    const sonTur = r.turlar.at(-1);
    b.kanit(r.gecti, `2B ${ad}: ${path.relative(DEPO_KOKU, klasor)} ile ${sonTur?.farkliPiksel} piksel farklı (en büyük ${sonTur?.enBuyukFark})`);
  }
  return { taban: path.relative(DEPO_KOKU, klasor).replaceAll('\\', '/'), gpu, sonuc };
}
