// Yükseklik boru hattı (MIMARI.md §5.3): indir → dem-oku → ana raster → ölç → düzelt → piramit → bölge.
//   npm run arazi                         statik/dunya/v1/{yuks,bolge}/ ve ciktilar/arazi/rapor.json
//   node araclar/arazi/uret.ts --cikti <klasör> --rapor <dosya> [--sessiz] [--anlik]
//   --anlik: bölge dosyasını araclar/arazi/anlik/ altına da yazar (git'teki anlık görüntü; bolge.test.ts)
// Önbellek kökü: AGRI_ONBELLEK (araclar/yollar.ts). Çıktılar git dışıdır.
//
// Belirleyici: aynı girdiler, aynı commit ve aynı Node/zlib sürümüyle aynı baytlar, hangi gün çalışırsa çalışsın.
// Üretim tarihi duvar saatinden alınmaz: SOURCE_DATE_EPOCH, yoksa HEAD commit'inin tarihi (arac.ts uretimTarihi).
// rapor.json belirleyici değildir (süre, bellek, çalıştırma anı).

import fs from 'node:fs';
import path from 'node:path';
import { azimut, karoKosesi, kenar, noktaninKarosu, veriAraligi, KARO_ORNEK } from '../../ortak/izgara.ts';
import { karoKodla } from '../../ortak/karo-bicimi.ts';
import { IZGARA, type Duzeltme as DuzeltmeKaydi, type KaroAdresi, type KatmanListesi, type Uretim } from '../../ortak/sozlesme.ts';
import { cografiye, meridyenYakinsamasi, utmye } from '../../ortak/utm.ts';
import { ARAC_VERI, CIKTILAR, DEPO_KOKU, DUNYA_V1 } from '../yollar.ts';
import {
  ANLIK_KLASORU, argumanlar, baytSha256, dosyaSha256, gitSha, gzipBelirleyici, jsonYaz, kaynaklariOku, SureOlcer, tepeBellekMB,
  uretimTarihi, yuvarla, yuzdelik,
} from './arac.ts';
import { bolgeKur, type BolgeKaydi } from './bolge.ts';
import { DemMozaigi, karoAdindanKose, type CografiKutu } from './dem.ts';
import {
  duzeltmeleriUygula, etkiKutusu, platformKoseleri, yolParcasiKur, yolProfiliKur,
  type Duzeltme, type PlatformDuzeltmesi, type YolDuzeltmesi, type YolParcasi,
} from './duzeltme.ts';
import { bilinenDosyalar, hataMetni, kaynakHazirla } from './indir.ts';
import { kabariklikOlc } from './olc.ts';
import { anaGirisler, cokgenAlani, cokgenKenarUzakligi, cokgendeMi, enKucukDikdortgen, iliskiDisHalkasi, osmOku, utmXY, yolParcalari, type UtmXY } from './osm.ts';
import { anaRasterKur, birime, karoBilineer, karoKes, rasterBikubik, yariyaIndir, YUKS_OLCEK, type Raster, type UtmKutu } from './raster.ts';

/** Ana rasterin ufuk kutusundan taşma payı (örnek): z=3 önlüğü ve iki [1 2 1] süzgeç için 8 yeter. */
export const ANA_PAY = 8;
/** Düzeltmelerin uygulandığı seviyeler (MIMARI.md §4.2) */
export const DUZELTME_Z = [6, 7, 8] as const;
/** .karo bayrağı: bit0 düzeltme içerir; bit1–3 kaynak kodu. 1 = Copernicus GLO-30 DGED 2023_1 (OpenTopography). */
export const KAYNAK_KODU_GLO30 = 1;
export const BAYRAK_DUZELTME = 1;

export interface UretimSecenekleri {
  cikti: string;
  rapor: string;
  bolgeId: string;
  gunluk: (s: string) => void;
}

interface DuzeltmeOzelligi {
  id: string;
  tur: 'yol' | 'platform';
  aciklama: string;
  kaynak: string;
  durum: 'dogrulandi' | 'tahmin';
  osmSecim?: { etiketler: Record<string, string>; atla: Record<string, string> };
  genislikM?: number;
  omuzM?: number;
  profil?: { adimM: number; sigmaM: number };
  osm?: string;
  taban?: string;
  yukseklik?: { icM: number; disM: number };
  gecisM?: number;
}

/** UTM kutusunun coğrafi sınır kutusu (kenarlar 1 km aralıkla örneklenir) */
function cografiKutu(k: Readonly<UtmKutu>): CografiKutu {
  let bati = Infinity, dogu = -Infinity, guney = Infinity, kuzey = -Infinity;
  const ekle = (e: number, n: number) => {
    const c = cografiye(e, n);
    bati = Math.min(bati, c.boylam); dogu = Math.max(dogu, c.boylam);
    guney = Math.min(guney, c.enlem); kuzey = Math.max(kuzey, c.enlem);
  };
  const ae = Math.max(1, Math.ceil((k.eMax - k.eMin) / 1000));
  const an = Math.max(1, Math.ceil((k.nMax - k.nMin) / 1000));
  for (let m = 0; m <= ae; m++) {
    const e = k.eMin + ((k.eMax - k.eMin) * m) / ae;
    ekle(e, k.nMin);
    ekle(e, k.nMax);
  }
  for (let m = 0; m <= an; m++) {
    const n = k.nMin + ((k.nMax - k.nMin) * m) / an;
    ekle(k.eMin, n);
    ekle(k.eMax, n);
  }
  return { bati, dogu, guney, kuzey };
}

interface HalkaPikseli { h: number; aci: number }
interface HalkaOzeti { medyan: number; piksel: number; p10: number; p90: number }

/** Saray çevresindeki halkanın (dış halkaya dışarıdan uzaklık ∈ [ic, dis]) ham DEM pikselleri; aci: merkezden ızgara azimutu */
function halkaPikselleri(m: DemMozaigi, halka: readonly UtmXY[], merkez: UtmXY, ic: number, dis: number): HalkaPikseli[] {
  const es = halka.map((p) => p.e), ns = halka.map((p) => p.n);
  const kutu = cografiKutu({ eMin: Math.min(...es) - dis - 60, eMax: Math.max(...es) + dis + 60, nMin: Math.min(...ns) - dis - 60, nMax: Math.max(...ns) + dis + 60 });
  const a = m.pikselKoordinati(kutu.bati, kutu.kuzey);
  const b = m.pikselKoordinati(kutu.dogu, kutu.guney);
  const l: HalkaPikseli[] = [];
  for (let r = Math.floor(a.fr); r <= Math.ceil(b.fr); r++) {
    for (let s = Math.floor(a.fs); s <= Math.ceil(b.fs); s++) {
      const c = m.merkez(s, r);
      const p = utmXY({ lat: c.enlem, lon: c.boylam });
      if (cokgendeMi(p, halka)) continue;
      const d = cokgenKenarUzakligi(p, halka);
      if (d >= ic && d <= dis) l.push({ h: m.deger(s, r), aci: azimut(merkez, p) });
    }
  }
  return l;
}

/** Halka piksellerinin özeti; yon verilirse yalnız merkezden o yöne ±yariAci dilimdekiler */
function halkaOzeti(l: readonly HalkaPikseli[], yon?: number, yariAci?: number): HalkaOzeti {
  const fark = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const d = l.filter((p) => yon === undefined || fark(p.aci, yon) <= (yariAci as number)).map((p) => p.h);
  if (d.length < 10) throw new Error(`saray halkasında yeterli piksel yok (${d.length})`);
  return { medyan: yuzdelik(d, 50), piksel: d.length, p10: yuzdelik(d, 10), p90: yuzdelik(d, 90) };
}

/** z seviyesinde bir kutuyu (önlük dahil) kesen karolar */
function kutuKarolari(k: Readonly<UtmKutu>, z: number): KaroAdresi[] {
  const d = veriAraligi(z);
  const a = noktaninKarosu(k.eMin - d, k.nMin - d, z);
  const b = noktaninKarosu(k.eMax + d, k.nMax + d, z);
  const l: KaroAdresi[] = [];
  for (let y = a.y; y <= b.y; y++) for (let x = a.x; x <= b.x; x++) l.push({ z, x, y });
  return l;
}

function kutularKesisir(a: Readonly<UtmKutu>, b: Readonly<UtmKutu>): boolean {
  return a.eMin <= b.eMax && b.eMin <= a.eMax && a.nMin <= b.nMax && b.nMin <= a.nMax;
}

/** Karonun önlük dahil UTM kutusu */
function karoKutusu(a: Readonly<KaroAdresi>): UtmKutu {
  const c = karoKosesi(a);
  const d = veriAraligi(a.z);
  const k = kenar(a.z);
  return { eMin: c.e - d, nMin: c.n - d, eMax: c.e + k + d, nMax: c.n + k + d };
}

interface UretilenKaro {
  adres: KaroAdresi;
  veri: Uint16Array;
  bayrak: number;
  hata: number;
}

/**
 * Seviyenin bilineer yüzeyinin başvuru yüzeyinden en büyük sapması (m). Başvuru, karonun iç alanında
 * `adim` aralıklı noktalarda `basvuru(e, n)` (birim) ile verilir.
 */
function hataHesapla(a: Readonly<KaroAdresi>, veri: Uint16Array, adim: number, basvuru: (e: number, n: number) => number): number {
  const c = karoKosesi(a);
  const k = kenar(a.z);
  const d = veriAraligi(a.z);
  const adet = Math.round(k / adim);
  let enBuyuk = 0;
  for (let jj = 0; jj <= adet; jj++) {
    const n = c.n + jj * adim;
    const fj = (n - c.n) / d + IZGARA.onluk;
    for (let ii = 0; ii <= adet; ii++) {
      const e = c.e + ii * adim;
      const fi = (e - c.e) / d + IZGARA.onluk;
      const fark = Math.abs(karoBilineer(veri, KARO_ORNEK, fi, fj) - basvuru(e, n));
      if (fark > enBuyuk) enBuyuk = fark;
    }
  }
  return enBuyuk * YUKS_OLCEK;
}

export async function uret(s: UretimSecenekleri): Promise<Record<string, unknown>> {
  const sure = new SureOlcer();
  const log = s.gunluk;
  const kaynaklar = kaynaklariOku();

  // 1. Kaynaklar: indir ve doğrula
  const bilinen = bilinenDosyalar(kaynaklar);
  const demHazir = [];
  for (const k of kaynaklar.dem.karolar) demHazir.push({ karo: k.karo, lisans: kaynaklar.dem.lisans, ...(await kaynakHazirla(k, bilinen, log)) });
  const osmHazir = await kaynakHazirla(kaynaklar.osm, bilinen, log);
  const wcHazir = await kaynakHazirla(kaynaklar.worldcover, bilinen, log);
  const ilceHazir = await kaynakHazirla(kaynaklar.ilce, bilinen, log);
  const veriDosyalari = ['bolgeler.json', 'saray-olculer.json', 'duzeltmeler.geojson'].map((ad) => path.join(ARAC_VERI, ad));
  const veriSha = await Promise.all(veriDosyalari.map(dosyaSha256));
  sure.adim('kaynaklar');
  log(`kaynaklar hazır (${demHazir.filter((d) => d.indirildi).length} indirildi)`);

  // 2. Bölge kaydı
  const bolgeler = JSON.parse(fs.readFileSync(veriDosyalari[0], 'utf8')) as { bolgeler: BolgeKaydi[] };
  const kayit = bolgeler.bolgeler.find((b) => b.id === s.bolgeId);
  if (!kayit) throw new Error(`bolgeler.json'da '${s.bolgeId}' yok`);
  const ufuk = kayit.ufukKutusu.utm;
  const aralik5 = veriAraligi(IZGARA.veriZ);

  // 3. DEM mozaiği: ufuk kutusu + pay
  const genis: UtmKutu = { eMin: ufuk.eMin - ANA_PAY * aralik5, eMax: ufuk.eMax + ANA_PAY * aralik5, nMin: ufuk.nMin - ANA_PAY * aralik5, nMax: ufuk.nMax + ANA_PAY * aralik5 };
  const ck = cografiKutu(genis);
  const mozaik = new DemMozaigi(ck);
  for (const d of demHazir) {
    const kose = karoAdindanKose(d.karo);
    if (kose.boylam > ck.dogu || kose.boylam + 1 < ck.bati || kose.enlem > ck.kuzey || kose.enlem + 1 < ck.guney) continue;
    await mozaik.karoEkle(d.yol);
  }
  const bos = mozaik.bosPiksel();
  if (bos > 0) throw new Error(`DEM mozaiğinde ${bos} boş piksel: kaynaklar.json'daki karolar ufuk kutusunu kaplamıyor`);
  for (const r of mozaik.raporlar) {
    if (r.nan > 0) throw new Error(`${r.dosya}: ${r.nan} NaN piksel`);
    if (r.ortakFarkli > 0) throw new Error(`${r.dosya}: komşu karoyla ortak ${r.ortakFarkli} piksel farklı`);
  }
  sure.adim('dem-oku');
  log(`DEM mozaiği ${mozaik.genislik} × ${mozaik.yukseklik}`);

  // 4. Ana raster (30 m, Uint16 birim)
  const z5 = anaRasterKur((boylam, enlem) => mozaik.bikubik(boylam, enlem), ufuk, aralik5, ANA_PAY);
  sure.adim('ana-raster');
  log(`ana raster ${z5.genislik} × ${z5.yukseklik}`);
  const tabanM = (e: number, n: number) => rasterBikubik(z5, e, n) * YUKS_OLCEK;

  // 5. Düzeltmeler
  const osm = osmOku(osmHazir.yol);
  const geo = JSON.parse(fs.readFileSync(veriDosyalari[2], 'utf8')) as { features: { properties: DuzeltmeOzelligi }[] };
  const olculer = JSON.parse(fs.readFileSync(veriDosyalari[1], 'utf8')) as { olculer: { taban: { deger: [number, number] } } };
  const taban = olculer.olculer.taban.deger;
  const duzeltmeler: Duzeltme[] = [];
  const duzeltmeKayitlari: DuzeltmeKaydi[] = [];
  const duzeltmeRaporu: Record<string, unknown> = {};
  const uygulananGeo: unknown[] = [];
  let platform: PlatformDuzeltmesi | null = null;
  let sarayYolu: Omit<YolParcasi, 'profil'> | null = null;
  for (const f of geo.features) {
    const p = f.properties;
    if (!p.kaynak || !p.durum) throw new Error(`duzeltmeler.geojson: ${p.id} kaynak ya da durum eksik`);
    duzeltmeKayitlari.push({ id: p.id, aciklama: p.aciklama, kaynak: p.kaynak, durum: p.durum });
    if (p.tur === 'yol') {
      const secim = p.osmSecim as NonNullable<DuzeltmeOzelligi['osmSecim']>;
      const { parcalar, atlanan, secilen } = yolParcalari(osm, secim);
      const yol: YolDuzeltmesi = { tur: 'yol', id: p.id, parcalar: [], yariGenislik: (p.genislikM as number) / 2, omuz: p.omuzM as number };
      const parcaRaporu = [];
      for (const pr of parcalar) {
        const kurulu = yolParcasiKur(pr.noktalar);
        const { profil, ham } = yolProfiliKur(kurulu, tabanM, (p.profil as { adimM: number }).adimM, (p.profil as { sigmaM: number }).sigmaM);
        yol.parcalar.push({ ...kurulu, profil });
        let enBuyuk = 0, toplam = 0;
        for (let k = 0; k < ham.length; k++) {
          const f2 = Math.abs(profil.h[k] - ham[k]);
          enBuyuk = Math.max(enBuyuk, f2);
          toplam += f2;
        }
        let egim = 0;
        for (let k = 1; k < profil.h.length; k++) egim = Math.max(egim, Math.abs(profil.h[k] - profil.h[k - 1]) / (profil.s[k] - profil.s[k - 1]));
        parcaRaporu.push({
          wayler: pr.wayler,
          uzunlukM: yuvarla(kurulu.birikimli[kurulu.birikimli.length - 1], 1),
          profilHamFarkiM: { enBuyuk: yuvarla(enBuyuk), ortalama: yuvarla(toplam / ham.length) },
          enDikBoyunaEgimYuzde: yuvarla(egim * 100, 1),
        });
        uygulananGeo.push({
          type: 'Feature',
          properties: { id: p.id, wayler: pr.wayler },
          geometry: { type: 'LineString', coordinates: pr.noktalar.map((q) => { const c = cografiye(q.e, q.n); return [yuvarla(c.boylam, 7), yuvarla(c.enlem, 7)]; }) },
        });
      }
      duzeltmeler.push(yol);
      duzeltmeRaporu[p.id] = { tur: 'yol', secilenWayler: secilen, atlananKopruler: atlanan, genislikM: p.genislikM, omuzM: p.omuzM, profil: p.profil, parcalar: parcaRaporu, durum: p.durum };
    } else if (p.tur === 'platform') {
      const relId = Number(/relation\/(\d+)/.exec(p.osm ?? '')?.[1]);
      const disHalka = iliskiDisHalkasi(osm, relId);
      const dd = enKucukDikdortgen(disHalka);
      const yk = p.yukseklik as { icM: number; disM: number; dilim?: { yon: 'ana-giris'; yariAciDerece: number } };
      const pikseller = halkaPikselleri(mozaik, disHalka, dd.merkez, yk.icM, yk.disM);
      // Saraya en yakın ana giriş (entrance=main): kapı zemin seviyesindedir
      const giris = anaGirisler(osm).sort((a, b) => Math.hypot(a.konum.e - dd.merkez.e, a.konum.n - dd.merkez.n) - Math.hypot(b.konum.e - dd.merkez.e, b.konum.n - dd.merkez.n))[0];
      const girisYonu = azimut(dd.merkez, giris.konum);
      const tumHalka = halkaOzeti(pikseller);
      const halka = yk.dilim ? halkaOzeti(pikseller, girisYonu, (yk.dilim.yariAciDerece * Math.PI) / 180) : tumHalka;
      const dilimler: Record<string, HalkaOzeti & { merkezDerece: number }> = {};
      for (let k = 0; k < 4; k++) {
        const y = (dd.uzunEksen + (k * Math.PI) / 2) % (2 * Math.PI);
        dilimler[['eksen+', 'dik+', 'eksen−', 'dik−'][k]] = { merkezDerece: yuvarla((y * 180) / Math.PI, 1), ...yuvarlaOzet(halkaOzeti(pikseller, y, Math.PI / 4)) };
      }
      platform = {
        tur: 'platform', id: p.id, merkez: dd.merkez, eksen: dd.uzunEksen,
        uzun: Math.max(...taban), kisa: Math.min(...taban), h: Math.round(halka.medyan * 10) / 10, gecis: p.gecisM as number,
      };
      duzeltmeler.push(platform);
      const c = cografiye(dd.merkez.e, dd.merkez.n);
      const gama = (meridyenYakinsamasi(c.enlem, c.boylam) * 180) / Math.PI;
      const izgaraDerece = (dd.uzunEksen * 180) / Math.PI;
      const cografiDerece = izgaraDerece + gama;
      const doguBatiFarki = Math.abs(((cografiDerece % 180) + 180) % 180 - 90);
      duzeltmeRaporu[p.id] = {
        tur: 'platform',
        merkez: { e: yuvarla(dd.merkez.e, 2), n: yuvarla(dd.merkez.n, 2) },
        osmDikdortgen: { uzunM: yuvarla(dd.uzun, 1), kisaM: yuvarla(dd.kisa, 1), disHalkaAlaniM2: Math.round(cokgenAlani(disHalka)) },
        taban: { uzunM: platform.uzun, kisaM: platform.kisa, kaynak: 'araclar/veri/saray-olculer.json#taban' },
        eksen: {
          izgaraAzimutuDerece: yuvarla(izgaraDerece, 2),
          meridyenYakinsamasiDerece: yuvarla(gama, 3),
          cografiAzimutDerece: yuvarla(cografiDerece, 2),
          kaynakIfadesi: "doğu–batı (TDV İA, Eyice; saray-olculer.json#dogrultu)",
          doguBatiyaFarkDerece: yuvarla(doguBatiFarki, 2),
          not: "Uzun eksen OSM dış halkasının (way 95822585) en küçük dikdörtgeninden. S0 notundaki '≈65°', bu açının 180°'ye tümleyeni (180° − 115,7°) gibi görünüyor; ızgara azimutu saat yönünde kuzeyden ölçülür.",
        },
        yukseklik: {
          hM: platform.h,
          kaynak: yk.dilim
            ? `Copernicus GLO-30 DSM: OSM dış halkasının ${yk.icM}–${yk.disM} m dışındaki halkanın, ana girişe (osm:node/${giris.id}, merkezden ${yuvarla((girisYonu * 180) / Math.PI, 1)}°) bakan ±${yk.dilim.yariAciDerece}° dilimindeki ${halka.piksel} ham pikselin medyanı`
            : `Copernicus GLO-30 DSM: OSM dış halkasının ${yk.icM}–${yk.disM} m dışındaki ${halka.piksel} ham pikselin medyanı`,
          p10M: yuvarla(halka.p10), p90M: yuvarla(halka.p90),
          tumHalka: yuvarlaOzet(tumHalka),
          dilimler,
          merkezdeDsmM: yuvarla(tabanM(dd.merkez.e, dd.merkez.n)),
          durum: p.durum,
        },
        gecisM: platform.gecis,
      };
      uygulananGeo.push({
        type: 'Feature',
        properties: { id: p.id, h: platform.h },
        geometry: { type: 'Polygon', coordinates: [platformKoseleri(platform).concat(platformKoseleri(platform).slice(0, 1)).map((q) => { const c2 = cografiye(q.e, q.n); return [yuvarla(c2.boylam, 7), yuvarla(c2.enlem, 7)]; })] },
      });
    } else {
      throw new Error(`duzeltmeler.geojson: bilinmeyen tür ${String((p as { tur: string }).tur)}`);
    }
  }
  if (!platform) throw new Error('duzeltmeler.geojson: saray platformu yok');
  // Saray yolu: platforma en yakın ucu olan parça; noktalar saray ucundan başlar
  const yolDz = duzeltmeler.find((d): d is YolDuzeltmesi => d.tur === 'yol');
  if (yolDz) {
    let enIyi = Infinity;
    for (const pr of yolDz.parcalar) {
      for (const [uc, ters] of [[pr.noktalar[0], false], [pr.noktalar[pr.noktalar.length - 1], true]] as const) {
        const d = Math.hypot(uc.e - platform.merkez.e, uc.n - platform.merkez.n);
        if (d < enIyi) {
          enIyi = d;
          sarayYolu = yolParcasiKur(ters ? pr.noktalar.slice().reverse() : pr.noktalar.slice());
        }
      }
    }
  }
  if (!sarayYolu) throw new Error('saray yolu bulunamadı');
  const inceAlanM = (e: number, n: number) => duzeltmeleriUygula(tabanM(e, n), { e, n }, duzeltmeler);
  sure.adim('duzeltmeler');

  // 6. Ölç: DSM kabarıklığı (oynanabilir alan)
  const o = kayit.oynanabilir;
  const kabariklik = await kabariklikOlc(wcHazir.yol, z5, { eMin: o.eMin, eMax: o.eMax, nMin: o.nMin, nMax: o.nMax });
  sure.adim('olc');
  log(`kabarıklık medyanı ${kabariklik.kabariklikM.medyan} m (${kabariklik.olculen} örnek)`);

  // 7. Piramit
  const r60 = yariyaIndir(z5);
  const r120 = yariyaIndir(r60);
  const rasterZ: Record<number, Raster> = { 5: z5, 4: r60, 3: r120 };
  const yk = kayit.yakinKutu;
  const listeZ: Record<number, KaroAdresi[]> = { 3: [], 4: [], 5: [] };
  for (let y = kayit.ufukKutusu.yMin; y <= kayit.ufukKutusu.yMax; y++) for (let x = kayit.ufukKutusu.xMin; x <= kayit.ufukKutusu.xMax; x++) listeZ[3].push({ z: 3, x, y });
  for (let y = yk.yMin; y <= yk.yMax; y++) for (let x = yk.xMin; x <= yk.xMax; x++) listeZ[4].push({ z: 4, x, y });
  for (let y = 2 * yk.yMin; y <= 2 * yk.yMax + 1; y++) for (let x = 2 * yk.xMin; x <= 2 * yk.xMax + 1; x++) listeZ[5].push({ z: 5, x, y });

  const uretilen: UretilenKaro[] = [];
  const z5Basvuru = (e: number, n: number) => z5.veri[Math.round((e - z5.e0) / z5.aralik) + Math.round((n - z5.n0) / z5.aralik) * z5.genislik];
  for (const z of [3, 4, 5]) {
    for (const a of listeZ[z]) {
      const veri = karoKes(rasterZ[z], a);
      const hata = z === IZGARA.veriZ ? 0 : hataHesapla(a, veri, aralik5, z5Basvuru);
      uretilen.push({ adres: a, veri, bayrak: KAYNAK_KODU_GLO30 << 1, hata });
    }
  }
  sure.adim('piramit');

  // 8. Düzeltme karoları z=6–8: yalnız en az bir örneği değişen karolar
  const etkiKutulari = duzeltmeler.map(etkiKutusu);
  const birlesik: UtmKutu = {
    eMin: Math.min(...etkiKutulari.map((k) => k.eMin)), eMax: Math.max(...etkiKutulari.map((k) => k.eMax)),
    nMin: Math.min(...etkiKutulari.map((k) => k.nMin)), nMax: Math.max(...etkiKutulari.map((k) => k.nMax)),
  };
  const z8Aralik = veriAraligi(8);
  const inceBirim = (e: number, n: number) => birime(inceAlanM(e, n));
  const duzeltmeKarolari: Record<number, string[]> = {};
  const elenenAday: Record<number, number> = {};
  for (const z of DUZELTME_Z) {
    duzeltmeKarolari[z] = [];
    elenenAday[z] = 0;
    for (const a of kutuKarolari(birlesik, z)) {
      if (!etkiKutulari.some((k) => kutularKesisir(k, karoKutusu(a)))) continue;
      const c = karoKosesi(a);
      const d = veriAraligi(z);
      const n = KARO_ORNEK;
      const veri = new Uint16Array(n * n);
      let degisen = 0;
      for (let j = 0; j < n; j++) {
        const nn = c.n + (j - IZGARA.onluk) * d;
        for (let i = 0; i < n; i++) {
          const e = c.e + (i - IZGARA.onluk) * d;
          const t = rasterBikubik(z5, e, nn) * YUKS_OLCEK;
          const ince = birime(duzeltmeleriUygula(t, { e, n: nn }, duzeltmeler));
          if (ince !== birime(t)) degisen++;
          veri[i + j * n] = ince;
        }
      }
      if (degisen === 0) {
        elenenAday[z]++;
        continue;
      }
      const hata = z === 8 ? 0 : hataHesapla(a, veri, z8Aralik, inceBirim);
      uretilen.push({ adres: a, veri, bayrak: (KAYNAK_KODU_GLO30 << 1) | BAYRAK_DUZELTME, hata });
      duzeltmeKarolari[z].push(`${a.z}/${a.x}/${a.y}`);
    }
  }
  sure.adim('duzeltme-karolari');

  // 9. Yaz: önce eski yuks/ ve bolge/ silinir (yalnız bu iki klasör)
  const yuksKlasoru = path.join(s.cikti, 'yuks');
  const bolgeKlasoru = path.join(s.cikti, 'bolge');
  fs.rmSync(yuksKlasoru, { recursive: true, force: true });
  fs.rmSync(bolgeKlasoru, { recursive: true, force: true });
  uretilen.sort((a, b) => a.adres.z - b.adres.z || a.adres.x - b.adres.x || a.adres.y - b.adres.y);
  const boyutlar: Record<number, number[]> = {};
  const hataZ: Record<number, number> = {};
  const karolar: Record<string, [number, number][]> = {};
  let toplamBayt = 0;
  for (const u of uretilen) {
    let hMin = Infinity, hMax = -Infinity;
    for (let i = 0; i < u.veri.length; i++) {
      if (u.veri[i] < hMin) hMin = u.veri[i];
      if (u.veri[i] > hMax) hMax = u.veri[i];
    }
    const ham = karoKodla({
      katman: 'yuks', adres: u.adres, n: KARO_ORNEK, kanal: 1, olcek: YUKS_OLCEK, ofset: 0,
      hMin: hMin * YUKS_OLCEK, hMax: hMax * YUKS_OLCEK, hata: u.hata, bayrak: u.bayrak, veri: u.veri,
    }, 1);
    const gz = gzipBelirleyici(ham);
    const yol = path.join(yuksKlasoru, String(u.adres.z), String(u.adres.x), `${u.adres.y}.karo`);
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, gz);
    (boyutlar[u.adres.z] ??= []).push(gz.length);
    hataZ[u.adres.z] = Math.max(hataZ[u.adres.z] ?? 0, u.hata);
    (karolar[String(u.adres.z)] ??= []).push([u.adres.x, u.adres.y]);
    toplamBayt += gz.length;
  }

  const { tarih, kaynak: tarihKaynagi } = uretimTarihi(kaynaklar.osm.tarih);
  const sha = gitSha();
  const girdiler: Uretim['girdiler'] = [
    ...demHazir.map((d) => ({ url: d.url, sha256: d.sha256, lisans: kaynaklar.dem.lisans })),
    { url: osmHazir.url, sha256: osmHazir.sha256, lisans: kaynaklar.osm.lisans ?? 'ODbL 1.0' },
    ...veriDosyalari.map((v, i) => ({ url: `git:${path.relative(DEPO_KOKU, v).replaceAll('\\', '/')}`, sha256: veriSha[i], lisans: 'proje verisi' })),
  ];
  const parametre = {
    aralikZ5M: aralik5,
    olcek: YUKS_OLCEK,
    kodlama: 'satır deltası (1), gzip düzey 9',
    ornekleme: 'DEM → UTM: ters Krüger (ortak/utm.ts) + bikübik Catmull-Rom; PixelIsPoint',
    piramit: 'z=4 ve z=3: [1 2 1]/4 süzgeç + yarıya indirme, tam sayı birimde',
    duzeltmeZ: [...DUZELTME_Z],
    duzeltmeKarosu: 'z=5 bikübik büyütme + düzeltme; yalnız en az bir örneği değişen karolar',
    bayrak: { bit0: 'düzeltme içerir', kaynakKodu: { [KAYNAK_KODU_GLO30]: 'Copernicus GLO-30 DGED 2023_1 (OpenTopography COP30)' } },
    hMinhMax: '259² örneğin (önlük dahil) en küçüğü ve en büyüğü (m)',
    hata: 'z≤5: bilineer yüzeyin z=5 örneklerinden en büyük sapması (m); z=6–7: z=8 aralıklı düzeltilmiş yüzeyden; z=8: 0',
  };
  const uretim: Uretim = { tarih, arac: 'araclar/arazi/uret.ts', gitSha: sha, girdiler, parametre };
  const liste: KatmanListesi = { katman: 'yuks', surum: 1, karolar, uretim };
  jsonYaz(path.join(yuksKlasoru, 'liste.json'), liste);

  // 10. Bölge
  const ham = JSON.parse(fs.readFileSync(ilceHazir.yol, 'utf8')) as { ilceler: { id: string; poligonlar: number[][][][] }[] };
  const ilceKaydi = ham.ilceler.find((i) => i.id === kayit.ilce);
  if (!ilceKaydi) throw new Error(`agri-ham.json'da ilçe '${kayit.ilce}' yok`);
  if (ilceKaydi.poligonlar.length !== 1) throw new Error(`ilçe ${kayit.ilce} tek çokgen değil`);
  const ilce = ilceKaydi.poligonlar[0][0].map(([lon, lat]) => utmXY({ lat, lon }));
  // Zirve: z=5 karolarının (yakın kutu) en büyük örneği
  let zirveB = -1, zirveE = 0, zirveN = 0;
  for (let j = 0; j < z5.yukseklik; j++) {
    const n = z5.n0 + j * z5.aralik;
    if (n < yk.utm.nMin || n > yk.utm.nMax) continue;
    for (let i = 0; i < z5.genislik; i++) {
      const e = z5.e0 + i * z5.aralik;
      if (e < yk.utm.eMin || e > yk.utm.eMax) continue;
      const v = z5.veri[i + j * z5.genislik];
      if (v > zirveB) { zirveB = v; zirveE = e; zirveN = n; }
    }
  }
  const zirveW = utmye(kayit.zirve.enlem, kayit.zirve.boylam);
  const { bolge, rapor: bolgeRaporu } = bolgeKur({
    kayit, ilce, platform, taban, sarayYolu, girisler: anaGirisler(osm),
    zemin: inceAlanM, zirveH: zirveB * YUKS_OLCEK, duzeltmeler: duzeltmeKayitlari,
    uretim: { tarih, arac: 'araclar/arazi/uret.ts', gitSha: sha, girdiler: [...girdiler, { url: ilceHazir.url, sha256: ilceHazir.sha256, lisans: kaynaklar.ilce.lisans ?? '' }], parametre: { bolgeler: `araclar/veri/bolgeler.json#${kayit.id}` } },
  });
  const bolgeYolu = path.join(bolgeKlasoru, `${kayit.id}.json`);
  jsonYaz(bolgeYolu, bolge);
  sure.adim('yaz');

  // Uygulanan düzeltme geometrisi (inceleme için; git dışı)
  jsonYaz(path.join(path.dirname(s.rapor), 'duzeltmeler-uygulanan.geojson'), { type: 'FeatureCollection', features: uygulananGeo });

  // 11. Rapor
  const sayi: Record<string, number> = {};
  const ortalamaKB: Record<string, number> = {};
  for (const [z, l] of Object.entries(boyutlar)) {
    sayi[z] = l.length;
    ortalamaKB[z] = yuvarla(l.reduce((t, x) => t + x, 0) / l.length / 1024, 1);
  }
  const rapor = {
    tarih,
    tarihKaynagi,
    calistirma: new Date().toISOString(),
    arac: 'araclar/arazi/uret.ts',
    gitSha: sha,
    node: process.version,
    sureS: { toplam: sure.toplam(), adimlar: sure.adimlar },
    bellek: { tepeMB: tepeBellekMB(), sinirMB: 1536 },
    dem: {
      karolar: mozaik.raporlar.map((r) => ({
        dosya: path.basename(r.dosya), boyut: [r.genislik, r.yukseklik], pixelIsPoint: r.noktaMi, pencere: r.pencere,
        okunanPiksel: r.okunanPiksel, sifir: r.sifir, nan: r.nan, komsuylaOrtak: r.ortak, ortakFarkli: r.ortakFarkli,
        enKucukM: yuvarla(r.enKucuk), enBuyukM: yuvarla(r.enBuyuk),
      })),
      mozaik: { genislik: mozaik.genislik, yukseklik: mozaik.yukseklik, bosPiksel: bos, kutu: ck },
    },
    anaRaster: { aralikM: z5.aralik, genislik: z5.genislik, yukseklik: z5.yukseklik, payOrnek: ANA_PAY, e0: z5.e0, n0: z5.n0 },
    karolar: {
      sayi,
      toplam: uretilen.length,
      toplamBayt,
      toplamMB: yuvarla(toplamBayt / 1048576, 2),
      ortalamaKB,
      z5OrtalamaKB: ortalamaKB['5'],
      enBuyukHataM: Object.fromEntries(Object.entries(hataZ).map(([z, h]) => [z, yuvarla(h, 2)])),
      duzeltmeKarolari,
      elenenDuzeltmeAdayi: elenenAday,
    },
    zirve: {
      z5EnBuyukM: yuvarla(zirveB * YUKS_OLCEK, 1),
      konum: { e: zirveE, n: zirveN },
      wikidataUzaklikM: yuvarla(Math.hypot(zirveE - zirveW.e, zirveN - zirveW.n), 1),
    },
    duzeltmeler: duzeltmeRaporu,
    kabariklik,
    bolge: { dosya: path.relative(DEPO_KOKU, bolgeYolu).replaceAll('\\', '/'), sha256: baytSha256(fs.readFileSync(bolgeYolu)), ...bolgeRaporu },
    girdiler,
  };
  jsonYaz(s.rapor, rapor);
  return rapor;
}

function yuvarlaOzet(o: HalkaOzeti): HalkaOzeti {
  return { medyan: yuvarla(o.medyan), piksel: o.piksel, p10: yuvarla(o.p10), p90: yuvarla(o.p90) };
}

if (import.meta.main) {
  const arg = argumanlar();
  const sessiz = arg.var('sessiz');
  const cikti = path.resolve(arg.deger('cikti') ?? DUNYA_V1);
  const rapor = path.resolve(arg.deger('rapor') ?? path.join(CIKTILAR, 'arazi', 'rapor.json'));
  try {
    const r = (await uret({ cikti, rapor, bolgeId: arg.deger('bolge') ?? 'dogubayazit', gunluk: sessiz ? () => {} : (x) => console.log(x) })) as {
      sureS: { toplam: number }; bellek: { tepeMB: number }; karolar: { sayi: Record<string, number>; toplamMB: number; z5OrtalamaKB: number };
    };
    console.log(`arazi: ${r.sureS.toplam} s, tepe bellek ${r.bellek.tepeMB} MB, karolar ${JSON.stringify(r.karolar.sayi)}, toplam ${r.karolar.toplamMB} MB (z=5 ortalama ${r.karolar.z5OrtalamaKB} KB)`);
    console.log(`rapor: ${path.relative(DEPO_KOKU, rapor)}`);
    if (arg.var('anlik')) {
      const ad = `${arg.deger('bolge') ?? 'dogubayazit'}.json`;
      fs.mkdirSync(ANLIK_KLASORU, { recursive: true });
      fs.copyFileSync(path.join(cikti, 'bolge', ad), path.join(ANLIK_KLASORU, ad));
      console.log(`anlık görüntü: ${path.relative(DEPO_KOKU, path.join(ANLIK_KLASORU, ad))}`);
    }
    if (r.bellek.tepeMB > 1536) {
      console.error(`tepe bellek ${r.bellek.tepeMB} MB > 1.536 MB`);
      process.exit(1);
    }
  } catch (h) {
    console.error(h instanceof Error ? h.stack ?? h.message : h);
    if (h instanceof Error && h.cause) console.error(`neden: ${hataMetni(h.cause)}`);
    process.exit(1);
  }
}
