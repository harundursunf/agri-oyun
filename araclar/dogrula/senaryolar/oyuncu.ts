// P5 oyuncu senaryosu (ilk-dilim-plani P5 kabulü; MIMARI.md §6.7, §10.4):
//   npm run senaryo -- oyuncu --veri ornek
//
// 1. Rapier modülü ilk data-durum="hazir" anından SONRA yüklenir (ağ kaydı: Resource Timing).
// 2. 10 s klavye "ileri" ile 13–15 m.
// 3. 30° rampa çıkılır, 50° yamaç çıkılamaz (girdi.benzet ile gerçek karelerde).
// 4. Kamera: örneklenen bütün karelerde yukseklik() + 0,3 m'nin üstünde; yapı duvarında kol kısalır.
// 5. Dokunmatik: hasTouch'lu ayrı bağlam, CDP dokunma olaylarıyla sol yarıda çubuk oyuncuyu ilerletir,
//    aynı anda sağ yarıda sürükleme kamerayı döndürür; dik telefonda "yan çevir" uyarısı.
// 6. Kayan orijin: gerçek karelerde eşik geçilirken ve 3 km'lik çizimsiz öykünmede sıçrama ≤ 0,2 m,
//    3 km'de ≥ 3 kayma.
// 7. Ölçüm: sabitAdim + fizik.adim ortalaması ≤ 0,5 ms.
// 8. Uzaklık: 20 km ötedeki karakter görüntüsü orijindekinden piksellerin < %0,5'i kadar farklı
//    (kayan orijinle). Karakter yakın planda (kol 2,4 m, 30°) karenin ≈ %2,5'ini kaplar; ayrıca fark, karakterin
//    piksellerinin < %5'i olmalı. Denetim: aynı çizim kayan orijinsiz alınır; o ölçütleri GEÇMEMELİ
//    (test sorunu görebiliyor mu).
// Konsol hatası 0 (senaryo aracı denetler; dokunmatik sayfanın hataları da aynı listeye yazılır).
//
// Bekleme KARE sayısıyla yapılır: test kipinde her kare tam bir sabit adım (1/60 s) ilerler; yavaş
// makinede (GPU'suz sunucu, yazılım çizici ≈ 4 fps) gerçek zamanlı bekleme daha az yol aldırır.
// Duvar saati yalnız üst sınırdır (takılırsa hata).

import path from 'node:path';
import type { Page } from 'playwright-core';
import sharp from 'sharp';
import type { UtmNokta } from '../../../ortak/sozlesme.ts';
import { ANALITIK, analitikYukseklik } from '../../../ortak/test/analitik-arazi.ts';
import { karsilastir } from '../karsilastir.ts';
import { EYLEM_TUSLARI, type SenaryoBaglami } from '../tipler.ts';

const M = ANALITIK.merkez;
const H0 = ANALITIK.duzH;

interface KameraDurumu { konum: UtmNokta; hedef: UtmNokta; yatayYon: number; dikeyDerece: number; kol: number; zeminFarki: number }
interface FizikDurumu { kip: 'rapier' | 'yedek'; yuklemeMs: number | null }

/** Uzaklık testinde kamera kolu (m) ve dikey açısı (derece): karakter baştan ayağa kadrajda, karenin ≈ %2,5'ini kaplar
 *  (4 m kolda %1,25). 2,2 m ve 10°'de ayaklar kadrajdan taşıyordu. */
const UZAKLIK_KOLU = 2.4;
const UZAKLIK_DIKEY = 30;

/** Çok yavaş çizimde bile (≈ 2 fps) kare beklemesinin duvar saati üst sınırı (ms) */
const KARE_UST_MS = 600;

/**
 * Ağ kaydında Rapier modülü: geliştirmede node_modules/.vite/deps/@dimforge_rapier3d-compat.js, yapıda
 * assets/rapier-<hash>.js (vite.config.ts'in 'rapier' parçası). Kaynak dosyalar (fizik/rapierDunya.ts) sayılmaz.
 */
export function rapierModuluMu(url: string): boolean {
  const ad = url.replace(/[?#].*$/, '').replace(/^.*\//, '');
  return /rapier/i.test(ad) && /\.(m?js|wasm)$/i.test(ad) && !/^rapierDunya/i.test(ad);
}

export async function calistir(b: SenaryoBaglami): Promise<void> {
  // İlk "hazir" anı (sayfa saatine göre) ve Rapier isteğinin başlangıcı karşılaştırılacak
  await b.sayfa.addInitScript(() => {
    const w = window as unknown as { __p5HazirMs?: number };
    // Betik <html> oluşmadan çalışır: belgenin kendisi gözlenir
    new MutationObserver(() => {
      if (w.__p5HazirMs === undefined && document.documentElement?.dataset.durum === 'hazir') w.__p5HazirMs = performance.now();
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-durum'] });
  });
  await b.ac(b.dunyaAdresi());

  const islev = <T>(ad: string, ...a: unknown[]) => b.testIslevi<T>(ad, ...a);
  const kare = () => islev<number>('kare');
  async function kareBekle(n: number): Promise<void> {
    const bas = await kare();
    const son = Date.now() + 30_000 + n * KARE_UST_MS;
    while (Date.now() < son) {
      if ((await kare()) >= bas + n) return;
      await b.bekle(10);
    }
    throw new Error(`${n} kare çizilmedi`);
  }
  const kameraOrnekleri: number[] = [];
  async function kameraOrnekle(): Promise<KameraDurumu> {
    const k = await islev<KameraDurumu>('kamera.durum');
    if (Number.isFinite(k.zeminFarki)) kameraOrnekleri.push(k.zeminFarki);
    return k;
  }
  /** Betikli girdiyi sürer (sure · 60 kare); bitene dek kamerayı örnekler */
  async function benzet(d: Record<string, unknown>, sure: number, ara?: () => Promise<void>): Promise<void> {
    await islev('girdi.benzet', d, sure);
    const son = Date.now() + 30_000 + sure * 60 * KARE_UST_MS;
    while (Date.now() < son) {
      await kameraOrnekle();
      if (ara) await ara();
      const g = await islev<{ benzetKalan: number }>('girdi.durum');
      if (g.benzetKalan <= 0) return;
      await b.bekle(100);
    }
    throw new Error('benzetim bitmedi');
  }
  /** Merkeze göre (dx doğu, dn kuzey) zemine ışınla; kamera yönü ve dikey açısı */
  async function konumla(dx: number, dn: number, yon: number, kameraDikey = 14): Promise<UtmNokta> {
    const p = await islev<UtmNokta>('oyuncu.isinla', M.e + dx, M.n + dn, null, yon);
    await islev('kamera.ayarla', yon, kameraDikey);
    await kareBekle(20);
    return p;
  }

  // --- 1. Rapier ilk "hazir"dan sonra ---
  let fizik: FizikDurumu = await islev<FizikDurumu>('fizik.durum');
  for (const son = Date.now() + 120_000; fizik.kip !== 'rapier' && Date.now() < son;) {
    await b.bekle(50);
    fizik = await islev<FizikDurumu>('fizik.durum');
  }
  b.kanit(fizik.kip === 'rapier', `Rapier yüklenmedi: ${JSON.stringify(fizik)}`);
  const kayit = await b.sayfa.evaluate(() => {
    const kaynak = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      hazirMs: (window as unknown as { __p5HazirMs?: number }).__p5HazirMs ?? null,
      kaynak: kaynak.map((r) => ({ url: r.name, baslaMs: r.startTime, bitisMs: r.responseEnd, bayt: r.transferSize })),
    };
  });
  const ag = {
    hazirMs: kayit.hazirMs,
    rapier: kayit.kaynak.filter((r) => rapierModuluMu(r.url)).map((r) => ({ ...r, url: r.url.replace(/^.*\//, '') })),
    // Ad eşlemesinin kaçırdığı bir Rapier isteği olmasın diye: adında "rapier" geçen bütün istekler
    rapierGecen: kayit.kaynak.filter((r) => /rapier/i.test(r.url)).map((r) => r.url.replace(/^.*\//, '')),
  };
  b.rapor('ag', { ...ag, fizikYuklemeMs: fizik.yuklemeMs });
  b.kanit(ag.hazirMs !== null, 'hazir anı kaydedilmedi');
  b.kanit(ag.rapier.length > 0, 'ağ kaydında Rapier modülü yok');
  b.kanit(ag.rapier.every((r) => r.baslaMs > ag.hazirMs!), `Rapier hazir'dan önce istendi: ${JSON.stringify(ag)}`);
  await b.goruntu('01-bekle');
  // Tarayıcıda yüklemede ölçülen ayak teması: üç yürüyüş klibi de temas fazlı oynamalı (yedek tek oran değil)
  const od = await islev<{ model: { adimHizi?: unknown }; animasyon: { temasFazli: Record<string, boolean> } | null }>('oyuncu.durum');
  b.rapor('animasyon', { temasFazli: od.animasyon?.temasFazli ?? null, adimHizi: od.model.adimHizi ?? null });
  b.kanit(!!od.animasyon && Object.values(od.animasyon.temasFazli).every(Boolean), `temas fazlı oynatma yok: ${JSON.stringify(od.animasyon)}`);

  // --- 2. 10 s klavye ileri: 13–15 m ---
  await konumla(-60, -40, 0);
  const p0 = await islev<UtmNokta>('konum');
  const k0 = await kare();
  // 10 s = 600 kare (test kipinde kare başına bir 1/60 s adımı): tuş 600 kare basılı tutulur.
  // Görüntü alınırken kare atlanabilir; bu yüzden yürüyüş görüntüsü ayrı (aşağıda, benzetimle)
  await b.sayfa.keyboard.down(EYLEM_TUSLARI.ileri);
  try {
    for (const son = Date.now() + 30_000 + 600 * KARE_UST_MS; (await kare()) < k0 + 600;) {
      if (Date.now() > son) throw new Error('600 kare çizilmedi');
      await b.bekle(5);
    }
  } finally {
    await b.sayfa.keyboard.up(EYLEM_TUSLARI.ileri);
  }
  const k1 = await kare();
  await kareBekle(30);
  const p1 = await islev<UtmNokta>('konum');
  const yol = Math.hypot(p1.e - p0.e, p1.n - p0.n);
  b.rapor('klavye10s', { yolM: Number(yol.toFixed(3)), kare: k1 - k0, benzetimSaniyesi: Number(((k1 - k0) / 60).toFixed(2)) });
  b.kanit(yol >= 13 && yol <= 15, `10 s ileri: ${yol.toFixed(3)} m (13–15 bekleniyordu; ${k1 - k0} kare)`);
  b.kanit(p1.n - p0.n > 12.9, 'kuzeye gitmeli');
  // Yandan görünüş: kamera kuzeye bakar, oyuncu "sağ" ile doğuya yürür/koşar
  for (const [ad, g] of [['02-yuru', { sag: 1 }], ['02-kos', { sag: 1, kos: true }], ['02-hizli-kos', { sag: 1, kos: true, hizliKos: true }]] as const) {
    await konumla(-80, -60, Math.PI / 2, 6);
    await islev('kamera.ayarla', 0, 6);
    await islev('girdi.benzet', g, 3);
    await kareBekle(110);
    await b.goruntu(ad);
    await kareBekle(80);
  }
  // Dönüşte eğilme: kamera her karede döner, oyuncu kamerayla birlikte daire çizer
  await konumla(-80, -60, 0, 8);
  await islev('girdi.benzet', { ileri: 1, kos: true, kameraDx: 0.03 }, 3);
  await kareBekle(120);
  const donus = await islev<{ egim: { yan: number; one: number } }>('oyuncu.durum');
  await b.goruntu('02-donus');
  await kareBekle(80);
  b.rapor('donusEgimi', { yanDerece: Number(((donus.egim.yan * 180) / Math.PI).toFixed(2)) });
  b.kanit(donus.egim.yan > 0.02, `sağa dönüşte sağa eğilme yok: ${donus.egim.yan}`);

  // --- 3a. 30° rampa (doğuda dx 120–172, 30 m) ---
  await konumla(100, 0, Math.PI / 2);
  let rampaGoruntu = false;
  await benzet({ ileri: 1, kos: true, hizliKos: true }, 16, async () => {
    const a = await islev<UtmNokta>('konum');
    if (!rampaGoruntu && a.h > H0 + 12) {
      rampaGoruntu = true;
      await b.goruntu('03-rampa');
    }
  });
  await kareBekle(20);
  const rampa = await islev<UtmNokta>('konum');
  b.rapor('rampa30', { dx: Number((rampa.e - M.e).toFixed(2)), yukseltiM: Number((rampa.h - H0).toFixed(3)) });
  b.kanit(rampa.e - M.e > 175 && Math.abs(rampa.h - (H0 + 30)) < 0.3, `30° rampa çıkılamadı: dx ${(rampa.e - M.e).toFixed(1)}, +${(rampa.h - H0).toFixed(2)} m`);

  // --- 3b. 50° yamaç (kuzeyde dn ≥ 120) ---
  await konumla(-20, 100, 0);
  await benzet({ ileri: 1, kos: true, hizliKos: true }, 8);
  await kareBekle(10);
  const yamac = await islev<UtmNokta>('konum');
  // Görüntü alınmaz: S0 arazi saplaması yüzeyi 15 m ızgarayla çizer, fizik 3,75 m'lik parçalarla çalışır;
  // yamaç dibinde çizilen yüzey ayağın ≈ 2 m üstünde kalır ve karakteri örter (P4'te ikisi aynı köşeler).
  b.rapor('yamac50', { dn: Number((yamac.n - M.n).toFixed(2)), yukseltiM: Number((yamac.h - H0).toFixed(3)) });
  b.kanit(yamac.n - M.n < 125 && yamac.h - H0 < 5, `50° yamaca çıkıldı: dn ${(yamac.n - M.n).toFixed(2)}, +${(yamac.h - H0).toFixed(2)} m`);

  // --- 4. Kamera çarpışması: yapı (115 × 50 kutu, güney duvarı dn 5) önünde, kamera duvara bakar ---
  // Oyuncu güneye bakar, sırtı duvarda; kamera onun arkasında (kuzeyinde), yani duvar tarafında
  await konumla(-20, 2.5, Math.PI);
  await kareBekle(30);
  const carpisma = await kameraOrnekle();
  await b.goruntu('05-kamera-carpisma');
  b.rapor('kameraCarpisma', { kol: Number(carpisma.kol.toFixed(3)), kameraDn: Number((carpisma.konum.n - M.n).toFixed(3)) });
  b.kanit(carpisma.kol < 3, `duvarda kol kısalmadı: ${carpisma.kol}`);
  b.kanit(carpisma.konum.n - M.n < 5, `kamera duvarın içinde: dn ${carpisma.konum.n - M.n}`);

  // Alttan bakış (dikey −35°): kol zemine çarpıp kısalır, kamera yukseklik() + 0,3 m'de durur
  await konumla(-60, -40, 0, -35);
  await kareBekle(30);
  const alt = await kameraOrnekle();
  await b.goruntu('05-kamera-alt');
  b.rapor('kameraAlt', { kol: Number(alt.kol.toFixed(3)), zeminFarkiM: Number(alt.zeminFarki.toFixed(4)) });
  b.kanit(Math.abs(alt.zeminFarki - 0.3) < 0.01 && alt.kol < 3, `alttan bakışta zemin payı ${alt.zeminFarki}, kol ${alt.kol}`);
  // Rampa dibinden yukarı bakış: kamera rampanın içine girmez
  await konumla(100, 0, -Math.PI / 2, 5);
  await islev('kamera.ayarla', -Math.PI / 2, 5);
  await konumla(118, 0, -Math.PI / 2, 5);
  await kareBekle(20);
  await kameraOrnekle();

  // --- 5. Kayan orijin, gerçek karelerde: eşiğin 15 m berisinden güneye koş ---
  const orijinOnce = await islev<UtmNokta>('orijin');
  await konumla(60, -985, Math.PI);
  await islev('oyuncu.iz', 'basla');
  await benzet({ ileri: 1, kos: true, hizliKos: true }, 6);
  const iz = await islev<{ kare: number; kayma: number; enBuyukSicramaM: number; yatayYolM: number }>('oyuncu.iz', 'bitir');
  b.rapor('orijinKareler', iz);
  b.kanit(iz.kayma >= 1, `gerçek karelerde orijin kaymadı (${JSON.stringify(orijinOnce)})`);
  b.kanit(iz.enBuyukSicramaM <= 0.2, `karede konum sıçraması ${iz.enBuyukSicramaM} m`);

  // --- 6. 3 km (çizimsiz öykünme, ana.ts sırası) ---
  // Yürüyüş şimdiki orijinden başlar (önceki adımlar orijini kaydırdı); güneyi düz (dx ≈ 60)
  const o3 = await islev<UtmNokta>('orijin');
  await konumla(o3.e - M.e, o3.n - M.n, Math.PI);
  const uc = await islev<{ adim: number; kayma: number; enBuyukSicramaM: number; yolM: number; sureMs: number; son: UtmNokta }>(
    'oyuncu.yuruyus', 3_050, Math.PI, 'hizli_kos',
  );
  b.rapor('ucKm', uc);
  b.kanit(uc.yolM >= 3_000 && uc.kayma >= 3, `3 km: ${uc.yolM.toFixed(0)} m, ${uc.kayma} kayma`);
  b.kanit(uc.enBuyukSicramaM <= 0.2, `3 km'de sıçrama ${uc.enBuyukSicramaM} m`);
  b.kanit(Math.abs(uc.son.h - analitikYukseklik(uc.son.e, uc.son.n)) < 0.05, `3 km sonunda zeminden ayrık: ${JSON.stringify(uc.son)}`);

  // --- 7. Ölçüm: 5 s yürüyüş + 5 s koşu, gerçek karelerde ---
  await konumla(-60, -40, 0);
  await islev('oyuncu.olcum', true);
  await benzet({ ileri: 1 }, 5);
  await benzet({ ileri: 1, kos: true }, 5);
  const olcum = await islev<{ toplamOrtalamaMs: number; sabitAdim: { adet: number }; fizikAdim: { adet: number } }>('oyuncu.olcum');
  b.rapor('olcum', olcum);
  b.kanit(olcum.sabitAdim.adet > 300 && olcum.toplamOrtalamaMs <= 0.5, `sabitAdim + fizik.adim ortalaması ${olcum.toplamOrtalamaMs} ms`);

  // --- 8. Uzaklık testi: yalnız karakter ve kamera; orijinde ve 20 km ötede ---
  await islev('oyuncu.uzaklikKipi', true);
  await islev('oyuncu.pozSabitle', 'yuru', 0.45);
  const uzak = async (dn: number, ad: string) => {
    await islev('oyuncu.isinla', M.e + 60, M.n + dn, null, Math.PI / 4);
    await islev('kamera.ayarla', 0, UZAKLIK_DIKEY, UZAKLIK_KOLU);
    await kareBekle(45);
    return b.goruntu(ad);
  };
  const a = await uzak(-40, '08-uzaklik-orijin');
  const z = await uzak(-40 - 20_040, '08-uzaklik-20km');
  const orijin20 = await islev<UtmNokta>('orijin');
  const fark = await karsilastir(a, z, path.join(b.cikti, '08-uzaklik-fark.png'));
  // Denetim: aynı çizim kayan orijin OLMADAN (karakter ve kamera yerelde 20 km ötede)
  await uzak(-40, '08-uzaklik-orijin-2');
  await islev('oyuncu.ofset', 0, 0, 20_040);
  await kareBekle(45);
  const d = await b.goruntu('08-uzaklik-kaymasiz-20km');
  await islev('oyuncu.ofset', 0, 0, 0);
  const denetim = await karsilastir(a, d, path.join(b.cikti, '08-uzaklik-kaymasiz-fark.png'));
  await islev('oyuncu.uzaklikKipi', false);
  await islev('oyuncu.pozSabitle', null);
  await islev('kamera.ayarla', null, null, 4);
  // Karakterin kapladığı piksel (arka plandan ayrışan): farkı karakter alanına göre de raporla
  const { data, info } = await sharp(a).raw().toBuffer({ resolveWithObject: true });
  let karakterPiksel = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    const o = i * info.channels;
    if (Math.abs(data[o] - data[0]) + Math.abs(data[o + 1] - data[1]) + Math.abs(data[o + 2] - data[2]) > 12) karakterPiksel++;
  }
  b.rapor('uzaklik', {
    kolM: UZAKLIK_KOLU,
    dikeyDerece: UZAKLIK_DIKEY,
    karakterPiksel,
    karakterKareOrani: karakterPiksel / (info.width * info.height),
    kayanOrijinle: {
      oran: fark.oran, farkliPiksel: fark.farkliPiksel, karakterOrani: fark.farkliPiksel / karakterPiksel,
      enBuyukFark: fark.enBuyukFark, orijin: orijin20,
    },
    kayanOrijinsizDenetim: {
      oran: denetim.oran, farkliPiksel: denetim.farkliPiksel, karakterOrani: denetim.farkliPiksel / karakterPiksel,
      enBuyukFark: denetim.enBuyukFark,
    },
  });
  b.kanit(Math.abs(orijin20.n - (M.n - 20_040 - 40)) < 2, `20 km ötede orijin kaymadı: ${JSON.stringify(orijin20)}`);
  const karakterOrani = karakterPiksel / (info.width * info.height);
  b.kanit(karakterOrani > 0.02, `karakter karenin yalnız %${(karakterOrani * 100).toFixed(2)}'sini kaplıyor (yakın plan bekleniyordu)`);
  b.kanit(fark.oran < 0.005, `20 km görüntü farkı %${(fark.oran * 100).toFixed(3)} (≥ %0,5)`);
  b.kanit(fark.farkliPiksel / karakterPiksel < 0.05, `20 km farkı karakterin piksellerinin %${((100 * fark.farkliPiksel) / karakterPiksel).toFixed(2)}'si (≥ %5)`);
  // Ayırt etme gücü: kayan orijinsiz çizim iki ölçütte de kalmalı
  b.kanit(denetim.oran >= 0.005 && denetim.farkliPiksel / karakterPiksel >= 0.05,
    `kayan orijinsiz denetim de geçti (%${(denetim.oran * 100).toFixed(3)}); test 20 km titremesini ayırt edemiyor`);

  // --- 9. Dokunmatik ---
  await dokunmatik(b);

  b.kanit(kameraOrnekleri.length > 50, `yalnız ${kameraOrnekleri.length} kamera örneği`);
  const enAz = Math.min(...kameraOrnekleri);
  b.rapor('kameraZemin', { ornek: kameraOrnekleri.length, enAzFarkM: Number(enAz.toFixed(4)) });
  b.kanit(enAz >= 0.3 - 1e-3, `kamera zeminin ${enAz.toFixed(3)} m üstüne indi (≥ 0,3 m olmalı)`);
}

/** hasTouch'lu bağlamda sanal çubuk ve sağ yarıda bakış; dik ekranda "yan çevir" uyarısı */
async function dokunmatik(b: SenaryoBaglami): Promise<void> {
  const tarayici = b.sayfa.context().browser();
  if (!tarayici) throw new Error('tarayıcı yok');
  const baglam = await tarayici.newContext({
    viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: 'reduce', locale: 'tr-TR',
  });
  try {
    const sayfa: Page = await baglam.newPage();
    sayfa.on('console', (m) => {
      if (m.type() === 'error') b.hatalar.push(`dokunmatik konsol: ${m.text()}`);
    });
    sayfa.on('pageerror', (h) => b.hatalar.push(`dokunmatik pageerror: ${h.message}`));
    await sayfa.goto(b.kok + b.dunyaAdresi(), { waitUntil: 'load' });
    await sayfa.waitForFunction(() => document.documentElement.dataset.durum === 'hazir', null, { timeout: 60_000, polling: 100 });
    const islev = <T>(ad: string, ...a: unknown[]) =>
      sayfa.evaluate(([n, arg]) => {
        const t = (window as unknown as { __agriTest: Record<string, (...x: unknown[]) => unknown> }).__agriTest;
        return t[n as string](...(arg as unknown[]));
      }, [ad, a] as const) as Promise<T>;
    for (const son = Date.now() + 120_000; (await islev<{ kip: string }>('fizik.durum')).kip !== 'rapier' && Date.now() < son;) {
      await sayfa.waitForTimeout(50);
    }
    /** n kare bekler (test kipinde kare başına 1/60 s); duvar saati yalnız üst sınır */
    const kareBekle = async (n: number) => {
      const bas = await islev<number>('kare');
      for (const son = Date.now() + 30_000 + n * KARE_UST_MS; (await islev<number>('kare')) < bas + n;) {
        if (Date.now() > son) throw new Error(`dokunmatik: ${n} kare çizilmedi`);
        await sayfa.waitForTimeout(5);
      }
    };
    await islev('oyuncu.isinla', M.e - 60, M.n - 40, null, 0);
    await islev('kamera.ayarla', 0, 14);
    await kareBekle(24);
    const cdp = await baglam.newCDPSession(sayfa);
    const dokun = (type: 'touchStart' | 'touchMove' | 'touchEnd', noktalar: { x: number; y: number; id: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: noktalar.map((p) => ({ ...p, radiusX: 4, radiusY: 4, force: 1 })) });

    const once = await islev<UtmNokta>('konum');
    const yonOnce = (await islev<KameraDurumu>('kamera.durum')).yatayYon;
    const sol = { x: 300, y: 520, id: 1 };
    await dokun('touchStart', [sol]);
    // Yukarı 80 px: yarıçap 56 px, %85 eşiğinin ötesi → koşu
    for (let i = 1; i <= 8; i++) {
      await dokun('touchMove', [{ ...sol, y: sol.y - i * 10 }]);
      await kareBekle(1);
    }
    const solSon = { ...sol, y: sol.y - 80 };
    await kareBekle(36);
    const cubuk = await islev<{ kos: boolean; ileri: number; cubuk: unknown; kaynak: string }>('girdi.durum');
    await sayfa.screenshot({ path: path.join(b.cikti, '09-dokunmatik-cubuk.png') });
    // Sağ yarıda ikinci parmak: 100 px sağa sürükle (çubuk basılıyken; çoklu dokunma)
    const sag = { x: 950, y: 380, id: 2 };
    await dokun('touchStart', [solSon, sag]);
    for (let i = 1; i <= 10; i++) {
      await dokun('touchMove', [solSon, { ...sag, x: sag.x + i * 10 }]);
      await kareBekle(1);
    }
    // Çubuk basılı kalır, kamera dönmüş yönde koşu sürer; sonra iki parmak birlikte kalkar
    await kareBekle(72);
    await dokun('touchEnd', []);
    await kareBekle(30);
    const sonra = await islev<UtmNokta>('konum');
    const yonSonra = (await islev<KameraDurumu>('kamera.durum')).yatayYon;
    const yol = Math.hypot(sonra.e - once.e, sonra.n - once.n);
    const donus = ((yonSonra - yonOnce + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    b.rapor('dokunmatik', { yolM: Number(yol.toFixed(2)), kos: cubuk.kos, kaynak: cubuk.kaynak, kameraDonusRad: Number(donus.toFixed(3)) });
    b.kanit(cubuk.cubuk !== null && cubuk.kos && cubuk.ileri > 0.99, `çubuk durumu: ${JSON.stringify(cubuk)}`);
    b.kanit(yol > 4, `sanal çubukla ilerlemedi: ${yol.toFixed(2)} m`);
    b.kanit(sonra.n > once.n + 3, 'çubuk yukarı: kuzeye (kamera yönü) gitmeli');
    b.kanit(Math.abs(donus - 100 * 0.0065) < 0.08, `sağ yarıda bakış: ${donus.toFixed(3)} rad (beklenen ≈ 0,65)`);

    // Dik telefon: "yan çevir" uyarısı (yalnız CSS, pointer: coarse + portrait)
    await sayfa.setViewportSize({ width: 390, height: 844 });
    await kareBekle(6);
    const uyari = await sayfa.evaluate(() => {
      const e = document.querySelector('.p5-yan-cevir');
      return { coarse: matchMedia('(pointer: coarse)').matches, gorunur: e ? getComputedStyle(e).display !== 'none' : false, metin: e?.textContent ?? '' };
    });
    await sayfa.screenshot({ path: path.join(b.cikti, '09-dik-telefon.png') });
    b.rapor('yanCevir', uyari);
    b.kanit(!uyari.coarse || uyari.gorunur, `dik ekranda uyarı görünmüyor: ${JSON.stringify(uyari)}`);
  } finally {
    await baglam.close();
  }
}
