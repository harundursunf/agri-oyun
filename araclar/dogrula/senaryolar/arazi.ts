// P4 arazi senaryosu (MIMARI.md §10.4, plan P4 kabul ölçütleri):
//   npm run senaryo -- arazi --veri sentetik [--kademe orta] [--gpu yazilim]
//   npm run senaryo -- arazi --veri v1          (gerçek veri: P2 [+ P3] üretildiyse)
//
// 1. Hazır olma süresi (data-durum=hazir).
// 2. Çatlak: ?catlak (arka plan saf magenta, sis kapalı) ile 6 farklı yükseklik ve açıdan bakış; ufkun
//    altında (ışının yeri ≤ 10 km'de kestiği açılar) magenta piksel sayısı 0.
// 3. Arazi çizim çağrısı: orta ≤ 90, düşük ≤ 50 (renderer.info ölçüsüyle; WEBGL_multi_draw varsa tek çağrı,
//    düğüm sayısı ayrıca raporlanır).
// 4. Sızıntı: ölçüm yolunun 3 turunda geometri ve doku sayıları ilk turun ±%5'i içinde.
// 5. Karo başına ana iş parçacığı işi < 1 ms (düğüm yerleştirme; katman yazma + gönderim).
// 6. Silüet: dogubayazit-300m kamerasından 0–90° azimutlarda çizilen LOD ile z=5 karolarında ışın yürütme
//    arasındaki ufuk açısı farkı ≤ 0,1°; en yüksek ufuk açısının azimutu 48,3° ± 1°.
// 7. Saraydan ve başlangıçtan Ağrı Dağı görünürlüğü → ciktilar/dogrula/arazi-ufuk.json.
// 8. Görünüm görüntüleri (çatlak kipi olmadan) göz denetimi için.
//
// AGRI_YAZILIM_GPU=1 (GPU'suz sunucu, SwiftShader): süre ölçütleri (1, 5) yalnız bilgi olarak raporlanır.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { karoAyristir } from '../../../ortak/karo-bicimi.ts';
import { kenar } from '../../../ortak/izgara.ts';
import { KADEMELER, type BolgeTanimi, type Karo, type UtmNokta } from '../../../ortak/sozlesme.ts';
import { karoOrnekle } from '../../../web/dunya/src/arazi/ornekle.ts';
import { yuksKaroUret } from '../../../web/dunya/src/arazi/sentetikVeri.ts';
import { gorunurluk, ornekMesafeleri, ufukAcisi } from '../../../web/dunya/src/arazi/ufuk.ts';
import { ORNEK_BOLGE } from '../../../ortak/test/ornek-bolge.ts';
import { CIKTILAR, DUNYA_VERI } from '../../yollar.ts';
import type { SenaryoBaglami } from '../tipler.ts';

/** Ağrı Dağı zirvesi (Wikidata Q72303 → UTM 38N; MIMARI.md §10.1, §10.3) */
const ZIRVE = { e: 439_846, n: 4_394_912 };
/** Gözlemcinin göz yüksekliği (m) [tahmin] */
const GOZ = 1.7;
const YAZILIM = process.env.AGRI_YAZILIM_GPU === '1';

interface Ozet {
  dugum: number; cagri: number; altCizim: number; multiDraw: boolean; bosta: boolean; kurulu: number; jsBayt: number; gpuBayt: number;
  seviyeler: Record<string, number>; yuva: number; yuvaSiniri: number;
}
interface Kamera { fov: number; aspect: number; konum: UtmNokta; q: [number, number, number, number] }

/** z=5 karolarından bikübik yükseklik (Node; sentetik/v1 diskten, ornek bellekte üretilir) */
function z5Yukseklik(veri: string): (e: number, n: number) => number | null {
  const kok = path.join(DUNYA_VERI, veri, 'yuks', '5');
  const onbellek = new Map<string, Karo | null>();
  const al = (x: number, y: number): Karo | null => {
    const a = `${x}/${y}`;
    if (onbellek.has(a)) return onbellek.get(a)!;
    let k: Karo | null = null;
    if (veri === 'ornek') {
      k = yuksKaroUret({ z: 5, x, y });
    } else {
      const yol = path.join(kok, String(x), `${y}.karo`);
      if (fs.existsSync(yol)) {
        let bayt: Uint8Array = fs.readFileSync(yol);
        for (let i = 0; i < 2 && bayt[0] === 0x1f && bayt[1] === 0x8b; i++) bayt = zlib.gunzipSync(bayt);
        k = karoAyristir(bayt);
      }
    }
    onbellek.set(a, k);
    return k;
  };
  const kn = kenar(5);
  return (e, n) => {
    const x = Math.floor((e - 236_000) / kn), y = Math.floor((n - 4_250_000) / kn);
    const k = al(x, y);
    return k ? (karoOrnekle(k, e, n)?.h ?? null) : null;
  };
}

/** Görüntüde ufkun altında (ışın yatayın en az esik derece altında) magenta piksel sayısı */
async function magentaSay(png: string, k: Kamera, esikDerece: number): Promise<{ magenta: number; alt: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const tanY = Math.tan(((k.fov / 2) * Math.PI) / 180);
  const tanX = tanY * k.aspect;
  const [qx, qy, qz, qw] = k.q;
  const sinEsik = Math.sin((esikDerece * Math.PI) / 180);
  let magenta = 0, alt = 0;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      // Kamera uzayında ışın, sonra dünya (yerel) uzayına döndürülür: v' = q v q*
      const x = (((px + 0.5) / W) * 2 - 1) * tanX, y = (1 - ((py + 0.5) / H) * 2) * tanY, z = -1;
      const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
      const wy = iy * qw + iw * -qy + iz * -qx - ix * -qz;
      const l = Math.sqrt(x * x + y * y + 1);
      if (wy / l > -sinEsik) continue;
      alt++;
      const o = (px + py * W) * 3;
      if (data[o] > 200 && data[o + 1] < 70 && data[o + 2] > 200) magenta++;
    }
  }
  return { magenta, alt };
}

/**
 * Ağrı Dağı'nın gözlemcilerden (saray, sarayın önü, başlangıç, Doğubayazıt) görünürlüğü, z=5 karolarında
 * ışın yürüterek; ciktilar/dogrula/arazi-ufuk.json. Tarayıcı gerekmez (aşağıdaki doğrudan çalıştırma).
 */
export function ufukRaporuYaz(veri: string, bolge: BolgeTanimi | null, hNode = z5Yukseklik(veri)) {
  let zirveH = -Infinity, zirve = { ...ZIRVE };
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
    const e = ZIRVE.e + i * 20, n = ZIRVE.n + j * 20;
    const h = hNode(e, n);
    if (h !== null && h > zirveH) { zirveH = h; zirve = { e, n }; }
  }
  const M = bolge?.orijin ?? { e: 425_142, n: 4_374_888, h: 1_937 };
  const gozlemciler: Record<string, { e: number; n: number }> = {
    saray: bolge?.yapilar[0]?.konum ?? M,
    ...(bolge?.testKameralari['saray-onu'] ? { 'saray-onu': bolge.testKameralari['saray-onu'].konum } : {}),
    baslangic: bolge?.baslangic ?? M,
    dogubayazit: { e: 420_898, n: 4_378_034 },
  };
  const gorus: Record<string, unknown> = {};
  const ozet: { hesaplandi: boolean; yol: string } & Record<string, unknown> = { hesaplandi: true, yol: '' };
  for (const [ad, g] of Object.entries(gozlemciler)) {
    const zemin = hNode(g.e, g.n);
    if (zemin === null || !Number.isFinite(zirveH)) {
      gorus[ad] = null;
      ozet.hesaplandi = false;
      continue;
    }
    const o = { e: g.e, n: g.n, h: zemin + GOZ };
    const duz = gorunurluk(o, { ...zirve, h: zirveH }, hNode, false);
    const egri = gorunurluk(o, { ...zirve, h: zirveH }, hNode, true);
    gorus[ad] = { gozlemci: o, duzDunya: duz, egrilikVeKirilma: egri };
    ozet[ad] = egri ? { gorunur: egri.gorunur, gorunenDikeyM: Math.round(egri.gorunenDikeyM), aradaAci: Number(egri.arada.aci.toFixed(2)), dagAci: Number(egri.dag.aci.toFixed(2)) } : null;
  }
  const rapor = {
    tarih: new Date().toISOString(),
    veri, gercekVeri: veri === 'v1',
    not: veri === 'v1'
      ? 'GLO-30 2023_1 (z=5 karoları, 30 m, bikübik). DSM: bina ve ağaçlar yükseklikte görünür. Göz yüksekliği 1,7 m [tahmin]. Kırılma katsayısı 0,13 [tahmin]. Yol ikiye bölünür: ilk yarıdaki en yüksek açı (arada) engel, ikinci yarı ve zirvenin 3 km ötesi dağın kütlesi (dag); dağ, silüeti engelin üstündeyse görünür.'
      : 'SENTETİK veri (analitik yüzey): Ağrı Dağı görünürlüğü için gerçek değildir; gerçek yanıt --veri v1 ile alınır.',
    zirve: { ...zirve, h: zirveH, kaynak: 'Wikidata Q72303 konumu çevresinde (±300 m) z=5 yüzeyinin en yüksek noktası' },
    kirilmaKatsayisi: 0.13,
    gozlemciler: gorus,
  };
  const ufukYolu = path.join(CIKTILAR, 'dogrula', 'arazi-ufuk.json');
  fs.mkdirSync(path.dirname(ufukYolu), { recursive: true });
  fs.writeFileSync(ufukYolu, JSON.stringify(rapor, null, 1));
  ozet.yol = ufukYolu;
  return { rapor, ozet };
}

export async function calistir(b: SenaryoBaglami): Promise<void> {
  const sorunlar: string[] = [];
  const notlar: string[] = [];
  /** Ölçüt: tutmazsa sorun; yalnizBilgi ise (GPU'suz sunucuda süre ölçütleri) yalnız not */
  const bilgi = (kosul: boolean, ileti: string, yalnizBilgi = false) => {
    if (kosul) return;
    if (yalnizBilgi) notlar.push(`[bilgi, yazılım GPU] ${ileti}`);
    else sorunlar.push(ileti);
  };
  const ac = (url: string) => b.ac(url, { zamanAsimiMs: 180_000 } as Parameters<SenaryoBaglami['ac']>[1]);
  const veri = b.secenekler.veri;
  const kademe = b.secenekler.kademe ?? 'orta';
  const hNode = z5Yukseklik(veri);

  const ozet = () => b.testIslevi<Ozet>('arazi.ozet');
  /** n kare çizilene dek bekler (en çok sinirMs) */
  const kareBekle = async (n: number, sinirMs = 60_000) => {
    const t0 = Date.now();
    const k0 = await b.testIslevi<number>('kare');
    while (Date.now() - t0 < sinirMs && (await b.testIslevi<number>('kare')) < k0 + n) await b.bekle(30);
  };
  /**
   * Arazi boşta olana dek bekler: aralarında en az 2 kare çizilmiş iki ardışık yoklamada boşta. (Yazılım
   * GPU'sunda bir kare yüzlerce ms sürebilir; kare sayacına bakılmazsa eski karenin durumu okunurdu.)
   */
  const bostaBekle = async (sinirMs = 90_000) => {
    const t0 = Date.now();
    await kareBekle(2, sinirMs);
    let ard = 0;
    while (Date.now() - t0 < sinirMs) {
      const o = await ozet();
      ard = o.bosta ? ard + 1 : 0;
      if (ard >= 2) return Date.now() - t0;
      await kareBekle(2, Math.max(1, sinirMs - (Date.now() - t0)));
    }
    return -1;
  };

  // 1. Hazır olma süresi (çatlak kipinde açılır; sonra bakışlar)
  const t0 = Date.now();
  await ac(`dunya/?test&veri=${veri}&kalite=${kademe}&catlak`);
  const hazirMs = Date.now() - t0;
  b.rapor('hazirMs', hazirMs);
  bilgi(hazirMs <= 5_000, `hazır olma ${hazirMs} ms > 5.000 ms`, YAZILIM);
  const bolge: BolgeTanimi | null = veri === 'ornek'
    ? ORNEK_BOLGE
    : ((await b.sayfa.evaluate(async (u) => (await fetch(u)).json().catch(() => null), new URL(`dunya/${veri}/bolge/dogubayazit.json`, b.kok).href)) as BolgeTanimi | null);
  const M = bolge?.orijin ?? { e: 425_142, n: 4_374_888, h: 1_937 };
  const ilk = await ozet();
  b.rapor('ilkOzet', ilk);

  // 2–3. Çatlak ve çizim çağrısı
  const nokta = (dx: number, dn: number, ust: number): UtmNokta => {
    const e = M.e + dx, n = M.n + dn;
    return { e, n, h: (hNode(e, n) ?? M.h) + ust };
  };
  const bakislar: { ad: string; konum: UtmNokta; hedef: UtmNokta }[] = [
    { ad: 'catlak-1-60m', konum: nokta(-300, -300, 60), hedef: nokta(100, 150, 0) },
    { ad: 'catlak-2-150m-rampa', konum: nokta(-600, 100, 150), hedef: nokta(300, 0, 0) },
    { ad: 'catlak-3-400m-yamac', konum: nokta(0, -700, 400), hedef: nokta(0, 200, 0) },
    { ad: 'catlak-4-1200m-dag', konum: nokta(-1_500, -1_500, 1_200), hedef: nokta(3_550, 4_840, 0) },
    { ad: 'catlak-5-3000m-dik', konum: nokta(500, 500, 3_000), hedef: nokta(0, 0, 0) },
    { ad: 'catlak-6-25m-alcak', konum: nokta(200, -250, 25), hedef: nokta(-400, -600, 0) },
  ];
  const catlak: Record<string, unknown>[] = [];
  let enCokCagri = 0, enCokAlt = 0;
  for (const v of bakislar) {
    await b.testIslevi('arazi.bakis', v.konum, v.hedef);
    await b.bekle(150);
    const beklemeMs = await bostaBekle();
    await b.bekle(150);
    const png = await b.goruntu(v.ad);
    const k = await b.testIslevi<Kamera>('arazi.kamera');
    // Işının yatay düzlemi ≤ 10 km'de kestiği açılar: atan((kamera − en alçak yer) / 10 km) + 0,5°
    let enAlcak = Infinity;
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
      const h = hNode(v.konum.e + i * 1_000, v.konum.n + j * 1_000);
      if (h !== null) enAlcak = Math.min(enAlcak, h);
    }
    const esik = (Math.atan(Math.max(1, k.konum.h - enAlcak) / 10_000) * 180) / Math.PI + 0.5;
    const say = await magentaSay(png, k, esik);
    const o = await ozet();
    enCokCagri = Math.max(enCokCagri, o.cagri);
    enCokAlt = Math.max(enCokAlt, o.altCizim);
    catlak.push({ ad: v.ad, ...say, esikDerece: Number(esik.toFixed(2)), beklemeMs, cagri: o.cagri, altCizim: o.altCizim, seviyeler: o.seviyeler });
    bilgi(beklemeMs >= 0, `${v.ad}: arazi boşa çıkmadı`);
    bilgi(say.magenta === 0, `${v.ad}: ufkun altında ${say.magenta} magenta piksel`);
    bilgi(say.alt > 50_000, `${v.ad}: ufkun altı çok küçük (${say.alt} piksel)`);
  }
  await b.testIslevi('arazi.bakis', null, null);
  b.rapor('catlak', catlak);
  const tavan = KADEMELER[kademe].araziCagriTavan;
  b.rapor('cagri', { kademe, enCokCagri, enCokAltCizim: enCokAlt, tavan, multiDraw: ilk.multiDraw });
  bilgi(enCokCagri <= tavan, `${kademe}: arazi çağrısı ${enCokCagri} > ${tavan}`);

  // 4. Sızıntı: ölçüm yolu boyunca 3 tur (200 m adımlarla ışınlama)
  const yol = bolge?.olcumYolu ?? [];
  const adimlar: UtmNokta[] = [];
  for (let i = 0; i + 1 < yol.length; i++) {
    const a = yol[i], c = yol[i + 1];
    const u = Math.hypot(c.e - a.e, c.n - a.n);
    const s = Math.max(1, Math.ceil(u / 400));
    for (let t = 0; t < s; t++) adimlar.push({ e: a.e + ((c.e - a.e) * t) / s, n: a.n + ((c.n - a.n) * t) / s, h: 0 });
  }
  b.rapor('sizintiAdimM', 400);
  const turlar: Record<string, number>[] = [];
  for (let tur = 0; tur < 3 && adimlar.length > 0; tur++) {
    for (const p of adimlar) {
      await b.testIslevi('isinla', p.e, p.n);
      // Kamera oyuncunun 200 m gerisinden, 150 m yukarıdan ileri bakar: LOD ve zorunlu bölge oyuncuyla
      // birlikte akar; ekranın çoğu uzak olduğu için yazılım GPU'sunda kareler de kısa kalır
      const h = (await b.testIslevi<number | null>('arazi.yukseklik', p.e, p.n)) ?? hNode(p.e, p.n) ?? M.h;
      await b.testIslevi('arazi.bakis', { e: p.e, n: p.n - 200, h: h + 150 }, { e: p.e, n: p.n + 300, h });
      // Akış sürer; her adımda tam yükleme beklenmez (birkaç kare), tur sonunda beklenir
      await kareBekle(3);
    }
    await bostaBekle();
    await b.bekle(300);
    const m = await b.olc();
    const o = await ozet();
    turlar.push({ geometri: m?.geometri ?? -1, doku: m?.doku ?? -1, kurulu: o.kurulu, yuva: o.yuva, jsBayt: o.jsBayt, gpuBayt: o.gpuBayt });
  }
  await b.testIslevi('arazi.bakis', null, null);
  b.rapor('sizinti', { adim: adimlar.length, turlar });
  if (turlar.length === 3) {
    for (const t of turlar.slice(1)) {
      for (const a of ['geometri', 'doku'] as const) {
        const ilkT = turlar[0][a];
        bilgi(Math.abs(t[a] - ilkT) <= Math.max(1, 0.05 * ilkT), `sızıntı: ${a} ${ilkT} → ${t[a]}`);
      }
    }
  } else {
    sorunlar.push('ölçüm yolu yok');
  }

  // 5. Karo başına ana iş
  const anaIs = await b.testIslevi<Record<string, { sayi: number; ort: number; p95: number; enCok: number }>>('arazi.anaIs');
  b.rapor('anaIs', anaIs);
  bilgi(anaIs.dugum.p95 < 1, `düğüm yerleştirme p95 ${anaIs.dugum.p95.toFixed(3)} ms ≥ 1 ms`, YAZILIM);
  bilgi(anaIs.katman.p95 + anaIs.gonderim.p95 < 1, `katman yazma + gönderim p95 ${(anaIs.katman.p95 + anaIs.gonderim.p95).toFixed(3)} ms ≥ 1 ms`, YAZILIM);

  // 6. Silüet: dogubayazit-300m
  const kam = bolge?.testKameralari['dogubayazit-300m'];
  if (kam) {
    const azimutlar = Array.from({ length: 91 }, (_, i) => i);
    const enCok = 40_000;
    const lod = await b.testIslevi<{ acilar: number[]; dugum: number; sureMs: number }>('arazi.ufukAcisi', kam.konum, azimutlar, enCok);
    const m = ornekMesafeleri(enCok);
    const ref = azimutlar.map((a) => ufukAcisi(kam.konum.e, kam.konum.n, kam.konum.h, a, hNode, m).aci);
    const farklar = azimutlar.map((_, i) => Math.abs(lod.acilar[i] - ref[i]));
    const enBuyukFark = Math.max(...farklar);
    const enYuksek = (x: number[]) => azimutlar[x.indexOf(Math.max(...x))];
    b.rapor('siluet', {
      kamera: kam.konum, enBuyukFarkDerece: Number(enBuyukFark.toFixed(4)), enYuksekAzimutLod: enYuksek(lod.acilar),
      enYuksekAzimutZ5: enYuksek(ref), enYuksekAciLod: Math.max(...lod.acilar), dugum: lod.dugum, sureMs: Math.round(lod.sureMs),
    });
    bilgi(enBuyukFark <= 0.1, `silüet: LOD ile z=5 farkı ${enBuyukFark.toFixed(3)}° > 0,1°`);
    bilgi(Math.abs(enYuksek(lod.acilar) - 48.3) <= 1, `silüet: en yüksek ufuk azimutu ${enYuksek(lod.acilar)}° (beklenen 48,3 ± 1)`);
  } else {
    sorunlar.push('dogubayazit-300m kamerası yok');
  }

  // 7. Ağrı Dağı görünürlüğü (z=5 karoları)
  const ufuk = ufukRaporuYaz(veri, bolge, hNode);
  b.rapor('ufukRaporu', ufuk.ozet);
  bilgi(ufuk.ozet.hesaplandi, 'görünürlük hesaplanamadı (z=5 verisi yok)');

  // 3b. Düşük kademede çağrı payı (ayrı sayfa)
  if (kademe !== 'dusuk') {
    await ac(`dunya/?test&veri=${veri}&kalite=dusuk&catlak`);
    let enCokD = 0, enCokAltD = 0;
    for (const v of [bakislar[0], bakislar[3], bakislar[5]]) {
      await b.testIslevi('arazi.bakis', v.konum, v.hedef);
      await b.bekle(150);
      await bostaBekle();
      const o = await ozet();
      enCokD = Math.max(enCokD, o.cagri);
      enCokAltD = Math.max(enCokAltD, o.altCizim);
    }
    b.rapor('cagriDusuk', { enCokCagri: enCokD, enCokAltCizim: enCokAltD, tavan: KADEMELER.dusuk.araziCagriTavan });
    bilgi(enCokD <= KADEMELER.dusuk.araziCagriTavan, `düşük: arazi çağrısı ${enCokD} > ${KADEMELER.dusuk.araziCagriTavan}`);
  }

  // 8. Görünüm (çatlak kipi olmadan)
  // detay=1: yazılım çizicide de detay dokuları açık (göz denetimi için; birkaç kare yavaş olsa da)
  await ac(`dunya/?test&veri=${veri}&kalite=${kademe}&detay=1`);
  await bostaBekle();
  await b.goruntu('gorunum-0-baslangic');
  // Yere yakın bakışlarda yükseklik çizilen yüzeyden (z=5 bikübiği analitik parçalarda birkaç metre sapar)
  const zeminde = async (dx: number, dn: number, ust: number): Promise<UtmNokta> => {
    const e = M.e + dx, n = M.n + dn;
    const h = await b.testIslevi<number | null>('arazi.yukseklik', e, n);
    return { e, n, h: (h ?? hNode(e, n) ?? M.h) + ust };
  };
  const gorunumler: { ad: string; konum: UtmNokta; hedef: UtmNokta }[] = [
    { ad: 'gorunum-1-yakin', konum: await zeminde(-60, -160, 1.8), hedef: await zeminde(40, -40, 1) },
    { ad: 'gorunum-2-rampa', konum: await zeminde(60, -120, 6), hedef: await zeminde(220, 0, 15) },
    { ad: 'gorunum-3-dag', konum: nokta(-400, -900, 120), hedef: nokta(5_900, 7_800, 900) },
    { ad: 'gorunum-4-ust', konum: nokta(0, -500, 350), hedef: nokta(0, 100, 0) },
  ];
  for (const v of gorunumler) {
    await b.testIslevi('arazi.bakis', v.konum, v.hedef);
    await b.bekle(150);
    await bostaBekle();
    await b.bekle(200);
    await b.goruntu(v.ad);
  }
  await b.testIslevi('arazi.bakis', null, null);

  b.rapor('notlar', notlar);
  b.rapor('sorunlar', sorunlar);
  b.kanit(sorunlar.length === 0, sorunlar.join('; '));
}

// Doğrudan çalıştırma (tarayıcısız, yalnız görünürlük raporu): node araclar/dogrula/senaryolar/arazi.ts --ufuk v1
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const i = process.argv.indexOf('--ufuk');
  const veri = i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : 'v1';
  const yol = path.join(DUNYA_VERI, veri, 'bolge', 'dogubayazit.json');
  const bolge = veri === 'ornek' ? ORNEK_BOLGE : fs.existsSync(yol) ? (JSON.parse(fs.readFileSync(yol, 'utf8')) as BolgeTanimi) : null;
  const { rapor, ozet } = ufukRaporuYaz(veri, bolge);
  console.log(JSON.stringify({ ozet, zirve: rapor.zirve }, null, 1));
  process.exitCode = ozet.hesaplandi ? 0 : 1;
}
