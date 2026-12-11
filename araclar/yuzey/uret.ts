// Yüzey boru hattı (MIMARI.md §5.4–5.6): renk, örtü, kar kuralı, detay dokuları, gök. npm run yuzey
//
//   npm run yuzey                                bütün katmanlar
//   npm run yuzey -- --yalniz ortu,renk          seçilen katmanlar (kar, ortu, renk, doku, gok)
//   npm run yuzey -- --temiz                     seçilen katmanların çıktı klasörlerini önce siler
//
// Çıktılar (git dışı): statik/dunya/v1/{renk,ortu,doku,gok}/; insan kontrolü ve rapor: ciktilar/yuzey/.
// Ham veriler AGRI_ONBELLEK altında; eksikse kaynaklar.json'dan indirilir (S2 yalnız HTTP aralık istekleriyle).
// Çıkış kodu: 0 başarılı; 1 hata ya da bütçe aşımı (tepe bellek > 1,5 GB, S2 > 300 MB).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { karoAyristir } from '../../ortak/karo-bicimi.ts';
import sharp from 'sharp';
import { IZGARA, type KarKurali, type KaroAdresi, type KatmanListesi, type Uretim } from '../../ortak/sozlesme.ts';
import { kenar, veriAraligi } from '../../ortak/izgara.ts';
import { utmye } from '../../ortak/utm.ts';
import { ARACLAR, ARAC_VERI } from '../yollar.ts';
import {
  argumanlar, baytSha256, dosyalariListele, dosyaYaz, gitSha, gunluk, jsonOku, jsonYaz, kaynakYolu, kaynaklariOku,
  KATMAN_KLASORU, tepeBellekMB, uretimTarihi, yuvarla, YUZEY_CIKTI, YUZEY_KATMANLARI, type Kaynaklar, type YuzeyKatmani,
} from './arac.ts';
import { SAYAC } from './aralik.ts';
import { dagIzgarasiKur, karMaskesi, type DagIzgarasi, type DagTablosu } from './dag.ts';
import { dokulariUret } from './doku.ts';
import { utmKutusuCografi } from './donusum.ts';
import { gokUret } from './gok.ts';
import { KAR_FORMULU, karIkili, karKalibreEt, type KarSonucu } from './kar.ts';
import { karVerisiTopla, KAR_ALT_ORNEK, KAR_KUTU_YARI_M, ZIRVE, type KarVerisi } from './kar-ornek.ts';
import {
  gaussCekirdegi, karoyuKes, kesisenKarolar, ortuKarosuPaketle, seviyeIzgarasi, siniflariOrnekle, yolBoya, yumusat,
  KANAL_SINIFLARI,
} from './ortu.ts';
import { boyutla, panoYaz, pngYaz, rgbOku } from './onizleme.ts';
import { kutuPikselAraligi, pencereOku, type KaroKaynagi } from './raster.ts';
import { renkKarosuUret, renkPikselBoyu, RENK_BOYU, RENK_IC, RENK_ONLUK, s2Katsayisi, type RenkSeviyesi } from './renk.ts';
import { TON, tonla, tondanHama, yuzdelikOzeti } from './ton.ts';
import { demAc, kesisenler, s2Ac, worldcoverAc, type DosyaGirdisi } from './veri.ts';
import { parcaUzakligi2, yolGeometrisi, type YolGeometrisi } from './yol.ts';

export const BELLEK_SINIRI_MB = 1536;
export const S2_SINIRI_BAYT = 300 * 1024 * 1024;

/** Örtü yüzdelerinin denetlendiği pencere (MIMARI.md §10.3): Doğubayazıt–saray, 6 × 6 km */
export const ORTU_PENCERESI = { enlem: 39.5344, boylam: 44.1042, yariM: 3000 };
/** Küçük Ağrı: yalnız önizleme kesitinin merkezi (yaklaşık; bağımsız doğrulamanın kesitiyle aynı) */
const KUCUK_AGRI = { enlem: 39.6547, boylam: 44.4097 };
/** İshak Paşa Sarayı (MIMARI.md §4.3, §10.1) */
export const SARAY = { enlem: 39.52038, boylam: 44.129098 };

export const WEBP = { quality: 97, effort: 6, smartSubsample: true } as const;
export const YOL_YARI_GENISLIK_M = 4; // 8 m [tahmin]
export const ORTU_ALT_ORNEK: Record<number, number> = { 5: 6, 6: 3, 7: 2, 8: 2 };

interface BolgeJson {
  bolgeler: {
    id: string;
    oynanabilir: { eMin: number; eMax: number; nMin: number; nMax: number };
    yakinKutu: { z: number; xMin: number; xMax: number; yMin: number; yMax: number };
    ufukKutusu: { z: number; xMin: number; xMax: number; yMin: number; yMax: number };
  }[];
}

function aralikKarolari(z: number, xMin: number, xMax: number, yMin: number, yMax: number): KaroAdresi[] {
  const l: KaroAdresi[] = [];
  for (let y = yMin; y <= yMax; y++) for (let x = xMin; x <= xMax; x++) l.push({ z, x, y });
  return l;
}
function cocuklar(l: KaroAdresi[]): KaroAdresi[] {
  const r: KaroAdresi[] = [];
  for (const a of l) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) r.push({ z: a.z + 1, x: a.x * 2 + dx, y: a.y * 2 + dy });
  return r.sort((a, b) => a.y - b.y || a.x - b.x);
}
function karoListesi(l: KaroAdresi[]): Record<string, [number, number][]> {
  const r: Record<string, [number, number][]> = {};
  for (const a of l) (r[String(a.z)] ??= []).push([a.x, a.y]);
  return r;
}

export function bolgeKutulari() {
  const b = jsonOku<BolgeJson>(path.join(ARAC_VERI, 'bolgeler.json')).bolgeler.find((x) => x.id === 'dogubayazit');
  if (!b) throw new Error('bolgeler.json: dogubayazit yok');
  return b;
}

function uretimKaydi(tarih: string, sha: string, girdiler: Uretim['girdiler'], parametre: Record<string, unknown>): Uretim {
  return { tarih, arac: 'araclar/yuzey/uret.ts', gitSha: sha, girdiler, parametre };
}

// ---------------------------------------------------------------------------
// Kar
// ---------------------------------------------------------------------------

async function karAdimi(wc: DosyaGirdisi, dem: DosyaGirdisi[]): Promise<{ veri: KarVerisi; sonuc: KarSonucu }> {
  const veri = await karVerisiTopla(wc.raster, dem.map((d) => d.raster));
  const sonuc = karKalibreEt(veri.ornekler);
  gunluk(`kar: ${JSON.stringify(sonuc.kural)} IoU ${sonuc.iou.toFixed(3)} (yumuşak ${sonuc.yumusakIou.toFixed(3)}), maske ${sonuc.maskeOrnek}, kural ${sonuc.kuralOrnek} / ${sonuc.ornek}`);
  // tanı görüntüsü: TP beyaz, FP kırmızı, FN mavi, diğerleri gölgeli kabartma
  const { NI, NJ } = veri.ic;
  const o = veri.ornekler;
  const rgb = new Uint8Array(NI * NJ * 3);
  for (let j = 0; j < NJ; j++) {
    for (let i = 0; i < NI; i++) {
      const d = i + j * NI;
      const p = (i + (NJ - 1 - j) * NI) * 3;
      const t = karIkili(sonuc.kural, o.h[d], o.egim[d], o.kuzeylik[d]);
      const m = o.oran[d] >= 0.5;
      const golge = Math.round(90 + 80 * Math.max(-1, Math.min(1, o.kuzeylik[d] * Math.sin((o.egim[d] * Math.PI) / 180))));
      const c = t && m ? [250, 250, 250] : t ? [220, 50, 40] : m ? [40, 90, 220] : [golge, golge, golge];
      rgb.set(c, p);
    }
  }
  await panoYaz(path.join(YUZEY_CIKTI, 'kar-karsilastirma.png'), [
    { rgb: await boyutla(rgb, NI, NJ, NI * 3, NJ * 3), w: NI * 3, h: NJ * 3, baslik: `kural ∩ WC70 beyaz, yalnız kural kırmızı, yalnız WC70 mavi — IoU ${sonuc.iou.toFixed(3)}` },
  ], 1, `Kar kuralı, zirve 8 × 8 km: altSınır ${sonuc.kural.altSinirM} m, kuzeyFark ${sonuc.kural.kuzeyFarkM} m, enDikEğim ${sonuc.kural.enDikEgimDerece}°, geçiş ${sonuc.kural.gecisM} m`);
  return { veri, sonuc };
}

// ---------------------------------------------------------------------------
// Örtü
// ---------------------------------------------------------------------------

async function ortuAdimi(k: Kaynaklar, wc: DosyaGirdisi, kar: { veri: KarVerisi; sonuc: KarSonucu }, tarih: string, sha: string) {
  const b = bolgeKutulari();
  const yk = b.yakinKutu;
  const o = b.oynanabilir;
  const yol: YolGeometrisi = yolGeometrisi(k.osm);
  const seviyeler: { z: number; kapsam: string; karolar: KaroAdresi[] }[] = [
    { z: 5, kapsam: 'yakın kutu (bolgeler.json yakinKutu)', karolar: cocuklar(aralikKarolari(yk.z, yk.xMin, yk.xMax, yk.yMin, yk.yMax)) },
    { z: 6, kapsam: 'oynanabilir alan + 2 km', karolar: kesisenKarolar(6, o.eMin - 2000, o.nMin - 2000, o.eMax + 2000, o.nMax + 2000) },
  ];
  for (const z of [7, 8]) {
    const pay = YOL_YARI_GENISLIK_M + veriAraligi(z) * 2;
    const aday = kesisenKarolar(z, yol.eMin - pay, yol.nMin - pay, yol.eMax + pay, yol.nMax + pay);
    const kn = kenar(z);
    const secilen = aday.filter((a) => {
      const ce = IZGARA.kokE + (a.x + 0.5) * kn;
      const cn = IZGARA.kokN + (a.y + 0.5) * kn;
      const r = kn * Math.SQRT1_2 + pay;
      return yol.parcalar.some((s) => parcaUzakligi2(s, ce, cn) <= r * r);
    });
    seviyeler.push({ z, kapsam: 'yalnız İshak Paşa Sarayı yolu boyunca (yol boyası)', karolar: secilen });
  }
  const cekirdek = gaussCekirdegi(1);
  const pay = (cekirdek.length - 1) / 2;
  const istatistik: Record<string, unknown> = {};
  const tumKarolar: KaroAdresi[] = [];
  for (const s of seviyeler) {
    const iz = seviyeIzgarasi(s.z, s.karolar, pay);
    const ao = ORTU_ALT_ORNEK[s.z];
    const r = await siniflariOrnekle(iz, wc.raster, ao);
    const oranlar = r.oranlar.map((f) => yumusat(f, iz.NI, iz.NJ, cekirdek));
    let yolOrnek = 0;
    if (s.z >= 7) yolOrnek = yolBoya(iz, oranlar, yol, YOL_YARI_GENISLIK_M);
    let bayt = 0;
    // oturum bütçesi gözlemi (MIMARI.md §5.6, §9): oynanabilir alan + 8 km'ye değen karoların baytı (renk z=5 kapsamı)
    const yakin = new Set(kesisenKarolar(s.z, o.eMin - 8000, o.nMin - 8000, o.eMax + 8000, o.nMax + 8000).map((a) => `${a.x}/${a.y}`));
    let yakinBayt = 0, yakinKaro = 0;
    for (const a of s.karolar) {
      const veri = karoyuKes(iz, oranlar, a);
      const g = ortuKarosuPaketle(a, veri);
      dosyaYaz(path.join(KATMAN_KLASORU.ortu, String(a.z), String(a.x), `${a.y}.karo`), g);
      bayt += g.byteLength;
      if (yakin.has(`${a.x}/${a.y}`)) { yakinBayt += g.byteLength; yakinKaro++; }
    }
    tumKarolar.push(...s.karolar);
    istatistik[String(s.z)] = { karo: s.karolar.length, bayt, ornekAraligiM: iz.aralik, altOrnek: ao, izgara: [iz.NI, iz.NJ], bilinmeyenAltOrnek: r.bilinmeyen, disaridaAltOrnek: r.disarida, yolBoyaliOrnek: yolOrnek, oynanabilir8km: { karo: yakinKaro, bayt: yakinBayt } };
    gunluk(`örtü z=${s.z}: ${s.karolar.length} karo, ${(bayt / 1e6).toFixed(2)} MB, bilinmeyen ${r.bilinmeyen}, dışarıda ${r.disarida}, yol ${yolOrnek}`);
  }
  const liste: KatmanListesi = {
    katman: 'ortu',
    surum: 1,
    karolar: karoListesi(tumKarolar),
    uretim: uretimKaydi(tarih, sha, [
      { url: k.worldcover.url, sha256: wc.sha256, lisans: k.worldcover.lisans ?? '' },
      { url: k.osm.url, sha256: k.osm.sha256 ?? '', lisans: k.osm.lisans ?? '' },
      ...k.dem.karolar.map((d) => ({ url: d.url, sha256: d.sha256 ?? '', lisans: k.dem.lisans })),
    ], {
      kar: kar.sonuc.kural,
      karFormulu: KAR_FORMULU,
      karKalibrasyonu: {
        iou: yuvarla(kar.sonuc.iou, 4), yumusakIou: yuvarla(kar.sonuc.yumusakIou, 4),
        yumusakIouEnYuksek: yuvarla(kar.sonuc.yumusakIouEnYuksek, 4),
        gecisEgrisi: kar.sonuc.gecisEgrisi.map((e) => ({ gecisM: e.gecisM, yumusakIou: yuvarla(e.yumusakIou, 4) })),
        gecisSecimi: 'yumuşak IoU en yüksek değerinin 0,01 içinde kalan en geniş geçiş (sert kar sınırı yerine)',
        kesisim: kar.sonuc.kesisim, birlesim: kar.sonuc.birlesim, maskeOrnek: kar.sonuc.maskeOrnek, kuralOrnek: kar.sonuc.kuralOrnek, ornek: kar.sonuc.ornek,
        kutu: { ...kar.veri.kutu, yariM: KAR_KUTU_YARI_M, merkez: ZIRVE, merkezUtm: kar.veri.zirveUtm },
        ornekAraligiM: 30, maske: `WorldCover 70 oranı ≥ 0,5 (hücre başına ${KAR_ALT_ORNEK} × ${KAR_ALT_ORNEK} alt örnek)`,
        yukseklik: 'GLO-30 DEM, bilineer (PixelIsPoint); P2 çıktısından bağımsız',
      },
      kanallar: { R: KANAL_SINIFLARI.R, G: KANAL_SINIFLARI.G, B: KANAL_SINIFLARI.B, A: [...KANAL_SINIFLARI.A, 'yol boyası (z=7–8)'], bilinmeyen: 'G (çıplak)' },
      kodlama: '.karo v1, katman 2 (ortu), n = 259, u8 × 4, ham (kodlama 0), gzip düzey 9; ağırlık = ham / 255 (olcek 1/255); her örnekte toplam 255 (en büyük kalan yöntemi)',
      yumusatma: { tur: 'Gauss', sigmaOrnek: 1, yaricapOrnek: pay, kenar: 'seviye ızgarasında hesaplanır, karolar ondan kesilir' },
      altOrnek: ORTU_ALT_ORNEK,
      yol: { osmWayler: yol.wayler, genislikM: YOL_YARI_GENISLIK_M * 2, durum: 'tahmin (OSM\'de width yok)', girisBaglantisiM: yuvarla(yol.girisBaglantisiM, 1), girisDugumu: 'osm:node/14122206741', kopruler: 'boyandı', karisim: 'oranlar · (1 − kaplama) + A · kaplama, yumuşatmadan sonra' },
      seviyeler: seviyeler.map((s) => ({ z: s.z, kapsam: s.kapsam, karo: s.karolar.length })),
      istatistik,
    }),
  };
  jsonYaz(path.join(KATMAN_KLASORU.ortu, 'liste.json'), liste);
  await ortuOnizlemesi(yol);
  return { karoSayisi: tumKarolar.length, istatistik };
}

/** Örtü karolarından UTM dikdörtgeninin yalancı renkli görünümü (en yakın örnek) */
async function ortuMozaigi(z: number, eMin: number, nMin: number, eMax: number, nMax: number, w: number): Promise<{ rgb: Uint8Array; w: number; h: number }> {
  const ar = veriAraligi(z);
  const h = Math.round((w * (nMax - nMin)) / (eMax - eMin));
  const adim = (eMax - eMin) / w;
  const rgb = new Uint8Array(w * h * 3);
  const onb = new Map<string, Uint8Array | null>();
  // kanal renkleri: R otlak (saman sarısı), G çıplak (gri), B tarla (kahve), A yapı/yol (kırmızı)
  const renk = [[205, 180, 90], [150, 150, 150], [120, 75, 40], [220, 30, 30]];
  for (let r = 0; r < h; r++) {
    const n = nMax - (r + 0.5) * adim;
    for (let c = 0; c < w; c++) {
      const e = eMin + (c + 0.5) * adim;
      const I = Math.round((e - IZGARA.kokE) / ar), J = Math.round((n - IZGARA.kokN) / ar);
      const x = Math.floor(I / 256), y = Math.floor(J / 256);
      const a = `${x}/${y}`;
      if (!onb.has(a)) {
        const yol = path.join(KATMAN_KLASORU.ortu, String(z), String(x), `${y}.karo`);
        onb.set(a, fs.existsSync(yol) ? karoAyristir(new Uint8Array(zlib.gunzipSync(fs.readFileSync(yol)))).veri as Uint8Array : null);
      }
      const v = onb.get(a);
      if (!v) continue;
      const o = ((I - x * 256 + 1) + (J - y * 256 + 1) * 259) * 4;
      for (let k = 0; k < 3; k++) rgb[(c + r * w) * 3 + k] = Math.round((v[o] * renk[0][k] + v[o + 1] * renk[1][k] + v[o + 2] * renk[2][k] + v[o + 3] * renk[3][k]) / 255);
    }
  }
  return { rgb, w, h };
}

async function ortuOnizlemesi(yol: YolGeometrisi): Promise<void> {
  const c = utmye(ORTU_PENCERESI.enlem, ORTU_PENCERESI.boylam);
  const a = await ortuMozaigi(5, c.e - 3000, c.n - 3000, c.e + 3000, c.n + 3000, 400);
  const b = await ortuMozaigi(6, c.e - 3000, c.n - 3000, c.e + 3000, c.n + 3000, 400);
  const p = 150;
  const d = await ortuMozaigi(8, yol.eMin - p, yol.nMin - p, yol.eMax + p, yol.nMax + p, 800);
  await panoYaz(path.join(YUZEY_CIKTI, 'ortu-onizleme.png'), [
    { ...a, baslik: 'z=5 (30 m), saray mozaiğiyle aynı pencere' },
    { ...b, baslik: 'z=6 (15 m), aynı pencere' },
  ], 2, 'Örtü ağırlıkları: R otlak sarı, G çıplak gri, B tarla kahve, A yapı/yol kırmızı');
  await panoYaz(path.join(YUZEY_CIKTI, 'ortu-yol-z8.png'), [{ ...d, baslik: 'z=8 (3,75 m) saray yolu boyası (kırmızı); karo olmayan yer siyah' }], 1, 'Örtü z=8: İshak Paşa Sarayı yolu, 8 m [tahmin]');
}

// ---------------------------------------------------------------------------
// Renk
// ---------------------------------------------------------------------------

async function renkAdimi(k: Kaynaklar, wc: DosyaGirdisi, dem: DosyaGirdisi[], kural: KarKurali, tarih: string, sha: string) {
  const b = bolgeKutulari();
  const s2 = await s2Ac(k);
  if (!s2.girdiler.length) throw new Error('hiçbir S2 karosu açılamadı');
  const s2r = s2.girdiler.map((g) => g.raster);
  const dbp = s2r[0].dereceBasinaPiksel;
  const katsayilar = s2r[0].goruntuler.map((_g, i) => Math.round(s2r[0].genislik / s2r[0].goruntuler[i].getWidth()));
  gunluk(`S2: ${s2.girdiler.map((g) => `${g.karo} ${g.kaynak.fileSize ?? '?'} B`).join(', ')}; overview katsayıları ${katsayilar.join(', ')}; açılamayan: ${s2.acilamayan.join(', ') || 'yok'}`);
  const ilk = s2r[0].goruntuler[0];
  const fd = ilk.getFileDirectory();
  const ustVeri = fd.hasTag('GDAL_METADATA') ? String(await fd.loadValue('GDAL_METADATA')).replace(/\s+/g, ' ').slice(0, 2000) : null;
  const s2Bilgi = {
    karoBoyutu: [ilk.getTileWidth(), ilk.getTileHeight()],
    bantSayisi: ilk.getSamplesPerPixel(),
    bitler: ilk.getBitsPerSample(),
    nodata: ilk.getGDALNoData(),
    sikistirma: fd.getValue('Compression'),
    duzlem: fd.hasTag('PlanarConfiguration') ? fd.getValue('PlanarConfiguration') : 1,
    gdalUstVerisi: ustVeri,
  };
  gunluk('S2 yapı:', s2Bilgi);

  // ton: ova penceresi ölçümleri (parametreler ürün tanımından: yansıma × 10.000)
  const ovaMerkez = utmye(ORTU_PENCERESI.enlem, ORTU_PENCERESI.boylam);
  const ovaGeo = utmKutusuCografi(ovaMerkez.e - ORTU_PENCERESI.yariM, ovaMerkez.n - ORTU_PENCERESI.yariM, ovaMerkez.e + ORTU_PENCERESI.yariM, ovaMerkez.n + ORTU_PENCERESI.yariM);
  const ova = await pencereOku(kesisenler(s2.girdiler, ovaGeo).map((g) => g.raster), 1, kutuPikselAraligi(ovaGeo.bMin, ovaGeo.enMin, ovaGeo.bMax, ovaGeo.enMax, dbp, false, 0), [0, 1, 2, 3], Uint16Array);
  const sirali = ova.bantlar.slice(0, 3).map((d) => Float64Array.from(d).filter((v) => v > 0).sort());
  const ortalama = ova.bantlar.map((d) => yuvarla(Array.from(d).reduce((a, v) => a + v, 0) / d.length, 1));
  const ovaOzeti = { pencere: { ...ORTU_PENCERESI, piksel: [ova.genislik, ova.yukseklik] }, bantOrtalamasi: { b0: ortalama[0], b1: ortalama[1], b2: ortalama[2], b3: ortalama[3] }, yuzdelikler: yuzdelikOzeti(sirali, [0.5, 1, 5, 50, 95, 99, 99.5, 99.9], TON) };
  gunluk('ova:', ovaOzeti);

  // dağ düzeltmesi (dag.ts): analiz ızgarası ufuk kutusunu kaplar; eşikler Ağrı Dağı çevresinden (zirveden ±18 km)
  const zirve = utmye(ZIRVE.enlem, ZIRVE.boylam);
  const esikKutu = { eMin: zirve.e - 18000, nMin: zirve.n - 18000, eMax: zirve.e + 18000, nMax: Math.min(zirve.n + 18000, 4_418_000) };
  const kn3 = kenar(3);
  const analizKutu = { eMin: IZGARA.kokE + b.ufukKutusu.xMin * kn3, nMin: IZGARA.kokN + b.ufukKutusu.yMin * kn3, eMax: IZGARA.kokE + (b.ufukKutusu.xMax + 1) * kn3, nMax: IZGARA.kokN + (b.ufukKutusu.yMax + 1) * kn3 };
  const analizGeo = utmKutusuCografi(analizKutu.eMin, analizKutu.nMin, analizKutu.eMax, analizKutu.nMax);
  const { tablo: dag, izgara: dagIzgara } = await dagIzgarasiKur(kesisenler(s2.girdiler, analizGeo).map((g) => g.raster), wc.raster, dem.map((d) => d.raster), analizKutu, esikKutu, kural);
  gunluk('dağ düzeltmesi:', { doymaEsigi: dag.doymaEsigi, maviEsigi: dag.maviEsigi, temizEsigi: dag.temizEsigi, maviOranEsigi: dag.maviOranEsigi, karUcu: dag.karUcu, istatistik: dag.istatistik }, `tepe bellek ${tepeBellekMB()} MB`);

  const seviyeler: RenkSeviyesi[] = [
    { z: 3, katsayi: 0, altOrnek: 3, kapsam: 'ufuk kutusu (bolgeler.json ufukKutusu)', karolar: aralikKarolari(3, b.ufukKutusu.xMin, b.ufukKutusu.xMax, b.ufukKutusu.yMin, b.ufukKutusu.yMax) },
    { z: 4, katsayi: 0, altOrnek: 3, kapsam: 'yakın kutu (bolgeler.json yakinKutu)', karolar: aralikKarolari(4, b.yakinKutu.xMin, b.yakinKutu.xMax, b.yakinKutu.yMin, b.yakinKutu.yMax) },
    { z: 5, katsayi: 0, altOrnek: 3, kapsam: 'oynanabilir alan + 8 km', karolar: kesisenKarolar(5, b.oynanabilir.eMin - 8000, b.oynanabilir.nMin - 8000, b.oynanabilir.eMax + 8000, b.oynanabilir.nMax + 8000) },
  ];
  for (const s of seviyeler) {
    const f = s2Katsayisi(s.z);
    if (!katsayilar.includes(f)) throw new Error(`S2'de ${f} katsayılı overview yok (var: ${katsayilar.join(', ')})`);
    s.katsayi = f;
  }
  const istatistik: Record<string, unknown> = {};
  const dagMaskeleri = new Map<string, number>();
  const tum: KaroAdresi[] = [];
  for (const s of seviyeler) {
    let bayt = 0, gecersiz = 0, duzeltilen = 0, karli = 0, payli = 0;
    for (const a of s.karolar) {
      const kb = utmKutusuCografi(IZGARA.kokE + a.x * kenar(a.z), IZGARA.kokN + a.y * kenar(a.z), IZGARA.kokE + (a.x + 1) * kenar(a.z), IZGARA.kokN + (a.y + 1) * kenar(a.z));
      const r = await renkKarosuUret(a, s, {
        s2: kesisenler(s2.girdiler, { bMin: kb.bMin - 0.01, enMin: kb.enMin - 0.01, bMax: kb.bMax + 0.01, enMax: kb.enMax + 0.01 }).map((g) => g.raster),
        dag, dagIzgara, ton: TON,
      });
      const webp = new Uint8Array(await sharp(r.rgb, { raw: { width: RENK_BOYU, height: RENK_BOYU, channels: 3 } }).webp(WEBP).toBuffer());
      dosyaYaz(path.join(KATMAN_KLASORU.renk, String(a.z), String(a.x), `${a.y}.webp`), webp);
      bayt += webp.byteLength;
      gecersiz += r.gecersiz;
      duzeltilen += r.dagDuzeltilen;
      karli += r.dagKarli;
      if (r.dagPayi) payli++;
      if (r.dagDuzeltilen) dagMaskeleri.set(`${a.z}/${a.x}/${a.y}`, r.dagDuzeltilen);
    }
    tum.push(...s.karolar);
    istatistik[String(s.z)] = { karo: s.karolar.length, bayt, s2Katsayi: s.katsayi, pikselM: yuvarla(renkPikselBoyu(s.z), 4), gecersizPiksel: gecersiz, dagDuzeltilenPiksel: duzeltilen, dagKarliPiksel: karli, dagPayliKaro: payli };
    gunluk(`renk z=${s.z}: ${s.karolar.length} karo, ${(bayt / 1e6).toFixed(2)} MB, S2 katsayı ${s.katsayi}, geçersiz ${gecersiz}, dağ düzeltmesi ${duzeltilen} piksel (${payli} karo payla, karlı ${karli}); S2 ağ ${(SAYAC.agBayt / 1e6).toFixed(1)} MB`);
  }
  const s2Kullanilan = s2.girdiler.reduce((t, g) => t + g.kaynak.kullanilanBayt(), 0);
  const s2Sayac = { agBayt: SAYAC.agBayt, agIstek: SAYAC.agIstek, onbellekBayt: SAYAC.onbellekBayt, kullanilanBayt: s2Kullanilan, sinirBayt: S2_SINIRI_BAYT };
  const liste: KatmanListesi = {
    katman: 'renk',
    surum: 1,
    karolar: karoListesi(tum),
    uretim: uretimKaydi(tarih, sha, [
      ...s2.girdiler.map((g) => ({ url: g.url, sha256: g.kaynak.parmakIzi(), lisans: k.s2.lisans })),
      { url: k.worldcover.url, sha256: wc.sha256, lisans: k.worldcover.lisans ?? '' },
      ...dem.map((d) => ({ url: d.url, sha256: d.sha256, lisans: k.dem.lisans })),
    ], {
      girdiNotu: 'S2 girdilerinin sha256 alanı dosyanın değil, bu üretimin okuduğu bayt aralıklarının parmak izidir (araclar/yuzey/aralik.ts): dosyalar indirilmez.',
      bantlar: { sira: k.s2.bantlar, olcek: k.s2.olcek, nodata: k.s2.nodata, durum: 'doğrulandı: dosyanın GDAL_METADATA üst verisi (Band 1 B04 Red, Band 2 B03 Green, Band 3 B02 Blue, Band 4 B08 Infrared; SCALE 0,0001). MIMARI.md §5.5 ve risk 7 gözlem diyordu.', dosyaUstVerisi: s2Bilgi.gdalUstVerisi },
      ton: { ...TON, formul: 'çıktı = round(255 · sRGB_OETF(kenetle((ham − siyah)/(beyaz − siyah), 0, 1))) — R, G, B için aynı; TEK ve KÜRESEL', secim: 'Makro renk arazi malzemesinde albedo yerine kullanılıyor (MIMARI.md §6.5: sRGB → doğrusal). Bu yüzden yüzey yansıması doğrudan sRGB albedoya kodlanır: siyah 0, beyaz 10.000 (yansıma 1,0), kazanç ya da görüntüleme germesi yok. Ova penceresinin yüzdelikleri kırpılan piksel oranını ve albedo düzeyini belgeler.', ova: ovaOzeti },
      piksel: { boyut: RENK_BOYU, onluk: RENK_ONLUK, ic: RENK_IC, merkez: 'p sütunu, r satırı (0 kuzey): E = karoKoseE + (p − 2 + 0,5)·piksel, N = karoKoseN + kenar − (r − 2 + 0,5)·piksel; piksel = kenar(z)/508', uv: 'u = (2 + (E − karoKoseE)/piksel)/512, v = (2 + (karoKoseN + kenar − N)/piksel)/512 (v aşağı)' },
      webp: { ...WEBP, alfa: false },
      seviyeler: seviyeler.map((s) => ({ z: s.z, kapsam: s.kapsam, s2Katsayi: s.katsayi, altOrnek: s.altOrnek, pikselM: yuvarla(renkPikselBoyu(s.z), 4), karo: s.karolar.length })),
      ornekleme: 'piksel başına altOrnek × altOrnek bilineer S2 örneğinin ortalaması; nodata (0) değen alt örnek atlanır; geçersiz piksel en yakın geçerli pikselden',
      dagDuzeltmesi: { ...dag, tanim: 'araclar/yuzey/dag.ts başındaki yorum (A ve B adımları)' },
      // çalıştırmaya bağlı sayaçlar (ağ/önbellek baytı) burada değil, ciktilar/yuzey/rapor.json'da: liste belirleyici kalsın
      s2: { kullanilanBayt: s2Kullanilan, sinirBayt: S2_SINIRI_BAYT, kullanilanNot: 'bu üretimin okuduğu aralıkların toplamı = soğuk önbellekle ağdan inecek bayt', yapi: s2Bilgi, acilamayan: s2.acilamayan, karolar: s2.girdiler.map((g) => ({ karo: g.karo, dosyaBayt: g.kaynak.fileSize, etag: g.kaynak.etag, kullanilanBayt: g.kaynak.kullanilanBayt() })) },
      istatistik,
    }),
  };
  jsonYaz(path.join(KATMAN_KLASORU.renk, 'liste.json'), liste);
  await renkOnizlemeleri(seviyeler, dag, dagIzgara);
  return { s2: s2Sayac, istatistik, dagDuzeltilenKaro: dagMaskeleri.size };
}

/** Renk karolarından UTM dikdörtgeninin mozaiği (z seviyesinin piksel ızgarasında, en yakın piksel) */
export async function renkMozaigi(z: number, eMin: number, nMin: number, eMax: number, nMax: number): Promise<{ rgb: Uint8Array; w: number; h: number }> {
  const px = renkPikselBoyu(z);
  const kn = kenar(z);
  const w = Math.round((eMax - eMin) / px);
  const h = Math.round((nMax - nMin) / px);
  const rgb = new Uint8Array(w * h * 3);
  const onbellek = new Map<string, Uint8Array | null>();
  // gereken karoları önceden çöz (döngü eşzamanlı kalsın)
  for (let ky = Math.floor((nMin - IZGARA.kokN) / kn); ky <= Math.floor((nMax - IZGARA.kokN) / kn); ky++) {
    for (let kx = Math.floor((eMin - IZGARA.kokE) / kn); kx <= Math.floor((eMax - IZGARA.kokE) / kn); kx++) {
      const yol = path.join(KATMAN_KLASORU.renk, String(z), String(kx), `${ky}.webp`);
      onbellek.set(`${kx}/${ky}`, fs.existsSync(yol) ? (await rgbOku(yol)).rgb : null);
    }
  }
  const karo = (x: number, y: number) => onbellek.get(`${x}/${y}`) ?? null;
  for (let r = 0; r < h; r++) {
    const n = nMax - (r + 0.5) * px;
    const ky = Math.floor((n - IZGARA.kokN) / kn);
    const rr = RENK_ONLUK + Math.floor((IZGARA.kokN + (ky + 1) * kn - n) / px);
    for (let c = 0; c < w; c++) {
      const e = eMin + (c + 0.5) * px;
      const kx = Math.floor((e - IZGARA.kokE) / kn);
      const pp = RENK_ONLUK + Math.floor((e - (IZGARA.kokE + kx * kn)) / px);
      const d = karo(kx, ky);
      if (!d) continue;
      const s = (Math.min(RENK_BOYU - 1, pp) + Math.min(RENK_BOYU - 1, rr) * RENK_BOYU) * 3;
      rgb[(c + r * w) * 3] = d[s];
      rgb[(c + r * w) * 3 + 1] = d[s + 1];
      rgb[(c + r * w) * 3 + 2] = d[s + 2];
    }
  }
  return { rgb, w, h };
}

/** Referans görüntünün germesi: 255 · (ham / 2500)^(1/1,6) (araclar/_arastirma/s2-pencere.mjs) */
function referansGermesi(rgb: Uint8Array): Uint8Array {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(tondanHama(i, TON) / 2500, 1 / 1.6))));
  return rgb.map((v) => lut[v]);
}

/** RGB'ye (e, n) noktasında kırmızı artı işareti */
function isaretle(m: { rgb: Uint8Array; w: number; h: number }, eMin: number, nMax: number, px: number, e: number, n: number): Uint8Array {
  const r = m.rgb.slice();
  const cx = Math.floor((e - eMin) / px), cy = Math.floor((nMax - n) / px);
  for (let d = -9; d <= 9; d++) {
    for (const [x, y] of [[cx + d, cy], [cx, cy + d]]) {
      if (Math.abs(d) < 3 || x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      r.set([230, 20, 20], (x + y * m.w) * 3);
    }
  }
  return r;
}

async function renkOnizlemeleri(seviyeler: RenkSeviyesi[], dag: DagTablosu, dagIzgara: DagIzgarasi): Promise<void> {
  // 6 × 6 km: referans görüntünün penceresi (Doğubayazıt–saray ortası; araştırmanın worldcover-oku penceresiyle aynı
  // merkez, referansta kasaba sol üstte, saray sağ altta). Referans, aynı germeyle bizim karolar, saklanan albedo.
  const c = utmye(ORTU_PENCERESI.enlem, ORTU_PENCERESI.boylam);
  const s = utmye(SARAY.enlem, SARAY.boylam);
  const px5 = renkPikselBoyu(5);
  const pen = { eMin: c.e - 3000, nMin: c.n - 3000, eMax: c.e + 3000, nMax: c.n + 3000 };
  const m = await renkMozaigi(5, pen.eMin, pen.nMin, pen.eMax, pen.nMax);
  const ref = path.join(ARACLAR, '_arastirma', 's2-saray-6km.png');
  const panolar = [];
  if (fs.existsSync(ref)) {
    const r = await rgbOku(ref);
    panolar.push({ rgb: await boyutla(r.rgb, r.w, r.h, m.w, m.h), w: m.w, h: m.h, baslik: 'referans (araştırma, S2 10 m)' });
  }
  panolar.push({ rgb: isaretle({ ...m, rgb: referansGermesi(m.rgb) }, pen.eMin, pen.nMax, px5, s.e, s.n), w: m.w, h: m.h, baslik: 'z=5 karolar, referans germesiyle (+ saray)' });
  panolar.push({ rgb: isaretle(m, pen.eMin, pen.nMax, px5, s.e, s.n), w: m.w, h: m.h, baslik: 'z=5 karolar: saklanan albedo (sRGB)' });
  await panoYaz(path.join(YUZEY_CIKTI, 'saray-mozaik.png'), panolar, panolar.length, 'Doğubayazıt–İshak Paşa Sarayı 6 × 6 km (merkez 39,5344 K / 44,1042 D, kuzey yukarı), 15,1 m/piksel');
  // saray yakın planı: 2 × 2 km, z=5 piksel büyütmesiz
  const y = await renkMozaigi(5, s.e - 1000, s.n - 1000, s.e + 1000, s.n + 1000);
  const yb = await boyutla(isaretle(y, s.e - 1000, s.n + 1000, px5, s.e, s.n), y.w, y.h, y.w * 3, y.h * 3);
  await panoYaz(path.join(YUZEY_CIKTI, 'saray-yakin.png'), [{ rgb: yb, w: y.w * 3, h: y.h * 3, baslik: 'albedo, 3× büyütme (en yakın piksel değil, lanczos)' }], 1, 'İshak Paşa Sarayı 2 × 2 km, z=5 (15,1 m/piksel)');

  // genel görünümler (dikiş denetimi için gözle)
  for (const sev of seviyeler.filter((x) => x.z <= 4)) {
    const xs = sev.karolar.map((a) => a.x), ys = sev.karolar.map((a) => a.y);
    const kn = kenar(sev.z);
    const eMin = IZGARA.kokE + Math.min(...xs) * kn, eMax = IZGARA.kokE + (Math.max(...xs) + 1) * kn;
    const nMin = IZGARA.kokN + Math.min(...ys) * kn, nMax = IZGARA.kokN + (Math.max(...ys) + 1) * kn;
    const g = await renkMozaigi(sev.z, eMin, nMin, eMax, nMax);
    const olcek = Math.min(1, 1100 / g.w);
    const w = Math.round(g.w * olcek), h = Math.round(g.h * olcek);
    await panoYaz(path.join(YUZEY_CIKTI, `renk-z${sev.z}-genel.png`), [
      { rgb: await boyutla(referansGermesi(g.rgb), g.w, g.h, w, h), w, h, baslik: `z=${sev.z} bütün karolar (${sev.kapsam}), referans germesiyle` },
    ], 1);
  }
  // dağ: eşik kutusu (zirve ±18 km); önce (analiz ızgarası, 60 m, düzeltmesiz), sonra (z=4 karolar), maske
  const z = dagIzgara;
  const ek = dag.esikKutusu;
  const i0 = Math.max(0, Math.ceil((ek.eMin - z.E0) / z.ar)), i1 = Math.min(z.NI - 1, Math.floor((ek.eMax - z.E0) / z.ar));
  const j0 = Math.max(0, Math.ceil((ek.nMin - z.N0) / z.ar)), j1 = Math.min(z.NJ - 1, Math.floor((ek.nMax - z.N0) / z.ar));
  const ni = i1 - i0 + 1, nj = j1 - j0 + 1;
  const once = new Uint8Array(ni * nj * 3);
  const maskeRgb = new Uint8Array(ni * nj * 3);
  for (let J = j0; J <= j1; J++) {
    for (let I = i0; I <= i1; I++) {
      const k = I + J * z.NI;
      const o = ((I - i0) + (j1 - J) * ni) * 3;
      once[o] = tonla(z.R[k], TON); once[o + 1] = tonla(z.G[k], TON); once[o + 2] = tonla(z.B[k], TON);
      const w = z.R[k] > 0 ? karMaskesi(dag, z.R[k], z.G[k], z.B[k], z.cR[k], z.cG[k], z.cB[k]) : 0;
      maskeRgb[o] = Math.round(255 * w * z.izin[k]);
      maskeRgb[o + 1] = Math.round(255 * z.izin[k]);
      maskeRgb[o + 2] = Math.round(255 * z.kar[k]);
    }
  }
  const eA = z.E0 + i0 * z.ar, nA = z.N0 + j0 * z.ar, eB = z.E0 + (i1 + 1) * z.ar, nB = z.N0 + (j1 + 1) * z.ar;
  const d = await renkMozaigi(4, eA, nA, eB, nB);
  const W = 700, H = Math.round((700 * nj) / ni);
  await panoYaz(path.join(YUZEY_CIKTI, 'renk-dag-z4.png'), [
    { rgb: await boyutla(referansGermesi(once), ni, nj, W, H), w: W, h: H, baslik: 'önce: S2 kompoziti (60 m, düzeltmesiz), referans germesiyle' },
    { rgb: await boyutla(referansGermesi(d.rgb), d.w, d.h, W, H), w: W, h: H, baslik: 'sonra: z=4 karolar, referans germesiyle' },
    { rgb: await boyutla(d.rgb, d.w, d.h, W, H), w: W, h: H, baslik: 'sonra: z=4 saklanan albedo' },
    { rgb: await boyutla(maskeRgb, ni, nj, W, H), w: W, h: H, baslik: 'kırmızı: kar maskesi × izin, yeşil: izin, mavi: kar kuralı' },
  ], 2, `Ağrı Dağı dağ düzeltmesi (zirve ±18 km; kar ucu ${dag.karUcu.join('/')}, doyma eşiği ${dag.doymaEsigi})`);
  // yakın kesitler (saklanan albedo; bağımsız doğrulamanın kesitleriyle aynı pencereler)
  const zirve = utmye(ZIRVE.enlem, ZIRVE.boylam);
  const kucuk = utmye(KUCUK_AGRI.enlem, KUCUK_AGRI.boylam);
  const kesit = async (zz: number, e: number, n: number, boy: number, olcek: number, ad: string, baslik: string) => {
    const sev = seviyeler.find((x) => x.z === zz);
    if (!sev) return;
    const p = renkPikselBoyu(zz), kn = kenar(zz);
    const xs = sev.karolar.map((q) => q.x), ys = sev.karolar.map((q) => q.y);
    const kE0 = IZGARA.kokE + Math.min(...xs) * kn, kE1 = IZGARA.kokE + (Math.max(...xs) + 1) * kn;
    const kN0 = IZGARA.kokN + Math.min(...ys) * kn, kN1 = IZGARA.kokN + (Math.max(...ys) + 1) * kn;
    const yari = (boy / 2) * p;
    const ce = Math.max(kE0 + yari, Math.min(kE1 - yari, e)), cn = Math.max(kN0 + yari, Math.min(kN1 - yari, n));
    const m = await renkMozaigi(zz, ce - yari, cn - yari, ce + yari, cn + yari);
    const rgb = olcek === 1 ? m.rgb : new Uint8Array(await sharp(m.rgb, { raw: { width: m.w, height: m.h, channels: 3 } }).resize(m.w * olcek, m.h * olcek, { kernel: 'nearest' }).raw().toBuffer());
    await panoYaz(path.join(YUZEY_CIKTI, `renk-dag-${ad}.png`), [{ rgb, w: m.w * olcek, h: m.h * olcek, baslik }], 1);
  };
  await kesit(4, zirve.e, zirve.n, 400, 2, 'z4-zirve-yakin', 'z=4 saklanan albedo, zirve çevresi 12 km, 2× en yakın piksel');
  await kesit(4, (zirve.e + kucuk.e) / 2, (zirve.n + kucuk.n) / 2, 1024, 1, 'z4-iki-zirve', 'z=4 saklanan albedo: Ağrı Dağı (sol üst) ve Küçük Ağrı (sağ alt), 31 km');
  await kesit(5, zirve.e - 3000, zirve.n - 6000, 1024, 1, 'z5-guney', 'z=5 saklanan albedo: zirvenin güney yüzü (oyun alanından görünen), 15,5 km');
}

// ---------------------------------------------------------------------------
// Doku ve gök önizlemeleri
// ---------------------------------------------------------------------------

async function dokuOnizlemesi(json: { katmanlar: { ad: string; varlik: string; olcuM: number[] }[] }): Promise<void> {
  const panolar = [];
  for (const k of json.katmanlar) {
    for (const h of ['diff', 'nor', 'arm']) {
      const r = await rgbOku(path.join(KATMAN_KLASORU.doku, '512', `${k.ad}_${h}.jpg`));
      panolar.push({ rgb: await boyutla(r.rgb, r.w, r.h, 256, 256), w: 256, h: 256, baslik: `${k.ad} ${h} (${k.varlik}, ${k.olcuM[0]} m)` });
    }
  }
  await panoYaz(path.join(YUZEY_CIKTI, 'doku-takimi.png'), panolar, 3, 'Detay doku takımı (512 sürümü)');
}

// ---------------------------------------------------------------------------
// Ana akış
// ---------------------------------------------------------------------------

export async function sha256Listesi(katmanlar: readonly YuzeyKatmani[] = YUZEY_KATMANLARI): Promise<Record<string, Record<string, string>>> {
  const r: Record<string, Record<string, string>> = {};
  for (const k of katmanlar) {
    r[k] = {};
    for (const d of dosyalariListele(KATMAN_KLASORU[k])) r[k][d] = baytSha256(fs.readFileSync(path.join(KATMAN_KLASORU[k], d)));
  }
  return r;
}

async function ana(): Promise<number> {
  const a = argumanlar();
  const secim = new Set((a.deger('yalniz') ?? 'kar,ortu,renk,doku,gok').split(',').map((s) => s.trim()));
  // örtü kar kuralını yazar, renk (dağ düzeltmesi) kar kuralının dediği yerde karı korur
  if (secim.has('ortu') || secim.has('renk')) secim.add('kar');
  const k = kaynaklariOku();
  const tarih = uretimTarihi();
  const sha = gitSha();
  const baslangic = performance.now();
  fs.mkdirSync(YUZEY_CIKTI, { recursive: true });
  if (a.var('temiz')) {
    for (const kat of YUZEY_KATMANLARI) {
      if (secim.has(kat)) fs.rmSync(KATMAN_KLASORU[kat], { recursive: true, force: true });
    }
  }
  const rapor: Record<string, unknown> = { tarih, gitSha: sha, secim: [...secim] };
  const sure: Record<string, number> = {};
  const adim = async <T>(ad: string, f: () => Promise<T>): Promise<T> => {
    const t0 = performance.now();
    const r = await f();
    sure[ad] = yuvarla((performance.now() - t0) / 1000, 1);
    gunluk(`${ad} bitti (${sure[ad]} s, tepe bellek ${tepeBellekMB()} MB)`);
    return r;
  };

  let wc: DosyaGirdisi | null = null;
  let dem: DosyaGirdisi[] = [];
  if (secim.has('kar') || secim.has('ortu') || secim.has('renk')) {
    wc = await adim('worldcover', () => worldcoverAc(k));
    dem = await adim('dem', () => demAc(k));
    // OSM alt kümesinin sha256'sı
    const osm = fs.readFileSync(kaynakYolu(k.osm));
    if (k.osm.sha256 && baytSha256(osm) !== k.osm.sha256) throw new Error(`OSM alt kümesi sha256 tutmuyor (${baytSha256(osm)})`);
  }
  let kar: { veri: KarVerisi; sonuc: KarSonucu } | null = null;
  if (secim.has('kar') && wc) {
    kar = await adim('kar', () => karAdimi(wc!, dem));
    rapor.kar = { kural: kar.sonuc.kural, iou: kar.sonuc.iou, yumusakIou: kar.sonuc.yumusakIou };
  }
  if (secim.has('ortu') && wc && kar) {
    const o = await adim('ortu', () => ortuAdimi(k, wc!, kar!, tarih, sha));
    rapor.ortu = o;
  }
  if (secim.has('renk') && wc && kar) {
    const r = await adim('renk', () => renkAdimi(k, wc!, dem, kar!.sonuc.kural, tarih, sha));
    rapor.renk = r;
  }
  const yeniSabitler: Record<string, unknown> = {};
  if (secim.has('doku')) {
    const d = await adim('doku', () => dokulariUret(k));
    jsonYaz(path.join(KATMAN_KLASORU.doku, 'doku.json'), { ...(d.json as object), uretim: uretimKaydi(tarih, sha, d.girdiler, { kodlama: 'araclar/yuzey/doku.ts KODLAMA' }) });
    Object.assign(yeniSabitler, d.yeniSabitler);
    rapor.doku = { toplamBayt: d.toplamBayt };
    await dokuOnizlemesi(d.json as { katmanlar: { ad: string; varlik: string; olcuM: number[] }[] });
  }
  if (secim.has('gok')) {
    const g = await adim('gok', () => gokUret(k));
    jsonYaz(path.join(KATMAN_KLASORU.gok, 'gok.json'), { ...g.json, uretim: uretimKaydi(tarih, sha, g.girdiler, {}) });
    Object.assign(yeniSabitler, g.yeniSabitler);
    rapor.gok = { gunes: g.json.gunes.yukseklikDerece, azimut: g.json.gunes.azimutDerece, hedef: g.json.hedef };
  }
  if (Object.keys(yeniSabitler).length) {
    jsonYaz(path.join(YUZEY_CIKTI, 'yeni-sabitler.json'), yeniSabitler);
    gunluk(`kaynaklar.json polyhaven.sabitler'de olmayan ${Object.keys(yeniSabitler).length} dosya: ciktilar/yuzey/yeni-sabitler.json`);
  }
  const liste = await sha256Listesi();
  jsonYaz(path.join(YUZEY_CIKTI, 'sha256-listesi.json'), liste);
  const bellek = tepeBellekMB();
  rapor.sure = { ...sure, toplam: yuvarla((performance.now() - baslangic) / 1000, 1) };
  rapor.tepeBellekMB = bellek;
  rapor.bellekSiniriMB = BELLEK_SINIRI_MB;
  jsonYaz(path.join(YUZEY_CIKTI, 'rapor.json'), rapor);
  gunluk(`bitti: tepe bellek ${bellek} MB`);
  let kod = 0;
  if (bellek > BELLEK_SINIRI_MB) { gunluk(`HATA: tepe bellek ${bellek} MB > ${BELLEK_SINIRI_MB} MB`); kod = 1; }
  const s2 = (rapor.renk as { s2?: { kullanilanBayt: number } } | undefined)?.s2;
  if (s2) {
    gunluk(`S2: bu üretimin kullandığı aralıklar ${(s2.kullanilanBayt / 1048576).toFixed(1)} MiB (ağdan bu çalıştırmada ${(SAYAC.agBayt / 1048576).toFixed(1)} MiB, ${SAYAC.agIstek} istek)`);
    if (s2.kullanilanBayt >= S2_SINIRI_BAYT) { gunluk('HATA: S2 300 MB sınırını aştı'); kod = 1; }
  }
  return kod;
}

if (import.meta.main) {
  ana().then((kod) => process.exit(kod), (h) => {
    console.error(h instanceof Error ? (h.stack ?? h.message) : h);
    process.exit(1);
  });
}
