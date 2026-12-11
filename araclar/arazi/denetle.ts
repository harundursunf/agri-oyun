// Arazi verisi sadakat denetimi (MIMARI.md §10.3; plan P2 kabul ölçütleri).
//   npm run denetle:arazi                          statik/dunya/v1/{yuks,bolge} üzerinde
//   npm run denetle:arazi -- --belirleyicilik      ayrıca iki üretimin sha256 listelerini karşılaştırır (ikincisinin
//                                                  duvar saati 400 gün ileride: çıktı saate bağlıysa yakalanır)
//   node araclar/arazi/denetle.ts --cikti <klasör>
// Bir ölçüt bile tutmazsa 1 ile çıkar. Sonuç: ciktilar/arazi/denetim.json.
//
// Eşikler MIMARI.md §10.3'te ve planda YAZILDIĞI GİBİDİR; bu pakette gevşetilmez ve tutmayan ölçüt geçmiş
// sayılmaz. Yazılı bir ölçüt bilinen bir nedenle tutmuyorsa (BilinenNokta.karar) satır yine KALDI'dır; neden
// ve karar seçenekleri (her biri ayrıca hesaplanır) çıktıya ve denetim.json'a yazılır. Karar kullanıcıda ya da
// bütünleştirmededir; MIMARI.md §10.3 ve Ek A.2 değişince yalnız BILINEN_NOKTALAR değişir.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { karoKosesi, veriAraligi, KARO_ORNEK } from '../../ortak/izgara.ts';
import type { BolgeTanimi } from '../../ortak/sozlesme.ts';
import { cografiye, utmye } from '../../ortak/utm.ts';
import { ARAC_VERI, CIKTILAR, DEPO_KOKU, DUNYA_V1 } from '../yollar.ts';
import { argumanlar, baytSha256, jsonYaz, kaynaklariOku, kaynakYolu, rastgeleUreteci, tepeBellekMB, yuvarla, yuzdelik } from './arac.ts';
import { DemMozaigi, karoAdindanKose } from './dem.ts';
import { dosyaListesi, katmaniOku, type KaroKumesi } from './karolar.ts';
import { anaGirisler, osmOku } from './osm.ts';

export type OlcutDurumu = 'gecti' | 'kaldi';

interface Olcut {
  ad: string;
  gecti: boolean;
  durum: OlcutDurumu;
  deger: unknown;
  esik: string;
  /** yazılı ölçüt bilinen bir nedenle tutmuyorsa: neden ve karar seçenekleri (bilgi; satır yine kaldı) */
  karar?: unknown;
}

/** Yazılı ölçütü tutmayan noktanın, karar verilirse geçebileceği seçenekler (her biri ayrıca hesaplanır) */
export interface KararSecenegi {
  ad: string;
  /** başvuru değeri (m) */
  h: number;
  tolerans: number;
  /** değişmesi gereken belge yerleri */
  degisir: string;
  /** bu paketin önerisi (karar bütünleştirmede) */
  onerilen?: boolean;
}

export interface BilinenNokta {
  ad: string;
  enlem: number;
  boylam: number;
  /** başvuru değeri (m): MIMARI.md §10.3 ve Ek A.2 */
  h: number;
  /** MIMARI.md §10.3'teki eşik (m); değiştirilmez */
  tolerans: number;
  kaynak: string;
  /** Yazılı ölçüt bilinen bir nedenle tutmuyorsa: karar kullanıcıda ya da bütünleştirmede */
  karar?: { neden: string; secenekler: readonly KararSecenegi[] };
}

/**
 * Bilinen noktalar (MIMARI.md §10.3, Ek A.2). Başvuru değerleri ve eşikler MIMARI.md'de yazıldığı gibidir.
 * İshak Paşa satırı karar verilene kadar KALDI'dır (aşağıda); B seçilirse h: 1938.3 yazılır ve karar alanı silinir.
 * Başvuru değerleri GLO-30'un bu noktalardaki BİLİNEER değerleridir (Ek A.2 "bilineer"); bu denetim
 * aynısını yeniden hesaplar ve ± BASVURU_TOLERANS_M içinde tuttuğunu ayrıca denetler (1.591,36 / 1.443,11 /
 * 1.936,71). z=5 ise §10.3 gereği bikübikle (Catmull-Rom) okunur.
 *
 * İshak Paşa: yazılı ölçüt (1.936,7 ± 1 m) TUTMUYOR; z=5 bikübik 1.938,60 m (+1,90). Neden veri ya da ızgara
 * değil, ara değerleme çekirdeği: nokta DSM'de binanın durduğu sırtın üstünde ve aynı GLO-30'un bu noktadaki
 * bilineer ve bikübik değerleri 1,57 m ayrışıyor (1.936,71 / 1.938,28). z=5 aynı çekirdekle DEM'den yalnız
 * 0,32 m farklı; z=5 bilineer bile 1.937,82 (+1,12). Veri düzeltilmez, çekirdek ya da nokta eşiğe sığsın diye
 * değiştirilmez. MIMARI.md §10.3 ve Ek A.2 kullanıcı ya da bütünleştirme kararıyla iki seçenekten biriyle
 * güncellenene kadar bu satır KALDI'dır ve denetim 1 ile çıkar.
 */
export const BILINEN_NOKTALAR: readonly BilinenNokta[] = [
  { ad: 'Doğubayazıt', enlem: 39.548337, boylam: 44.079359, h: 1591.4, tolerans: 1.5, kaynak: 'agri-ham.json (OSM); MIMARI.md §10.3, Ek A.2' },
  { ad: 'Meteor Çukuru', enlem: 39.420705, boylam: 44.402006, h: 1443.1, tolerans: 2, kaynak: 'MIMARI.md §4.6, §10.3, Ek A.2' },
  {
    ad: 'İshak Paşa (düzeltmeden önce)', enlem: 39.52038, boylam: 44.129098, h: 1936.7, tolerans: 1, kaynak: 'agri-ham.json (OSM); MIMARI.md §10.3, Ek A.2',
    karar: {
      neden: 'Başvuru değeri GLO-30 bilineer (1.936,71), ölçüm z=5 bikübik (§10.3). Nokta sırt üstünde; aynı DEM\'in bilineer ve bikübik değerleri 1,57 m ayrışıyor. Veri ya da ızgara hatası değil (aynı çekirdekle fark ≤ 1 m ayrıca denetlenir).',
      secenekler: [
        { ad: 'A: eşik ± 2 m', h: 1936.7, tolerans: 2, degisir: 'MIMARI.md §10.3 (İshak Paşa eşiği), plan P2 kabul ölçütü' },
        { ad: 'B: başvuru GLO-30 bikübik 1.938,3 m, eşik ± 1 m', h: 1938.3, tolerans: 1, degisir: 'MIMARI.md §10.3 ve Ek A.2 (İshak Paşa başvuru değeri ve çekirdeği)', onerilen: true },
      ],
    },
  },
];
/** Saray çevresi şev denetimi: düzeltilmiş yüzeyin en dik eğimi ham yüzeyinkini en çok bu kadar aşabilir (derece) */
export const SEV_ASIM_DERECE = 1;
export const SEV_PENCERE_M = 400;
export const SEV_ADIM_M = 3.75;
/** Giriş yaklaşımı: ölçüm yolunun son YAKLASIM_M metresinde tümsek (uçların en yükseğinin üstü) sınırı */
export const YAKLASIM_M = 150;
export const TUMSEK_M = 0.3;
/** Tetik merkezinde zemin ile platform yüksekliği arasındaki en büyük fark */
export const TETIK_ZEMIN_M = 0.3;
/** Başvuru değeri (0,1 m'ye yuvarlanmış) ile DEM'in yeniden hesaplanan bilineer değeri arasındaki en büyük fark */
export const BASVURU_TOLERANS_M = 0.05;
export const AYNI_CEKIRDEK_TOLERANS_M = 1;
export const ZIRVE_ESIGI_M = 5110;
export const ZIRVE_UZAKLIK_M = 30;
export const HAM_FARK_MEDYAN_M = 1;
export const YUKS_TOPLAM_MB = 15;
/** --belirleyicilik: ikinci üretimin duvar saati bu kadar gün ileri alınır */
export const SAAT_KAYMA_GUN = 400;

/** [1 2 1]/4 süzgecinin bir alt seviyeden değeri (birim); komşulardan biri yoksa null */
function suzgec(alt: KaroKumesi, e: number, n: number, d: number): number | null {
  let t = 0;
  for (let b = -1; b <= 1; b++) {
    for (let a = -1; a <= 1; a++) {
      const v = alt.ornek(e + a * d, n + b * d);
      if (v === null) return null;
      t += (a === 0 ? 2 : 1) * (b === 0 ? 2 : 1) * v;
    }
  }
  return Math.round(t / 16);
}

async function belirleyicilik(): Promise<{ ayni: boolean; ayrinti: Record<string, unknown> }> {
  const kok = path.join(CIKTILAR, 'arazi', 'belirleyicilik');
  fs.rmSync(kok, { recursive: true, force: true });
  // Ortam olduğu gibi geçer (ortak SOURCE_DATE_EPOCH verilmez). İkinci üretimin duvar saati SAAT_KAYMA_GUN gün
  // ileri alınır (saat-kaydir.ts): çıktılardan biri bile duvar saatine bağlıysa sha256 listeleri ayrışır.
  const listeler: Record<string, string>[] = [];
  const tarihler: string[] = [];
  const calistirmalar: string[] = [];
  const sureler: number[] = [];
  for (const k of [1, 2]) {
    const cikti = path.join(kok, String(k));
    const bas = performance.now();
    const kayma = k === 2 ? ['--import', pathToFileURL(path.join(DEPO_KOKU, 'araclar', 'arazi', 'saat-kaydir.ts')).href] : [];
    execFileSync(process.execPath, [...kayma, path.join(DEPO_KOKU, 'araclar', 'arazi', 'uret.ts'), '--cikti', cikti, '--rapor', path.join(cikti, 'rapor.json'), '--sessiz'], {
      cwd: DEPO_KOKU, stdio: ['ignore', 'ignore', 'inherit'],
      env: k === 2 ? { ...process.env, AGRI_SAAT_KAYMA_GUN: String(SAAT_KAYMA_GUN) } : process.env,
    });
    tarihler.push((JSON.parse(fs.readFileSync(path.join(cikti, 'yuks', 'liste.json'), 'utf8')) as { uretim: { tarih: string } }).uretim.tarih);
    calistirmalar.push((JSON.parse(fs.readFileSync(path.join(cikti, 'rapor.json'), 'utf8')) as { calistirma: string }).calistirma);
    sureler.push(yuvarla((performance.now() - bas) / 1000, 1));
    const l: Record<string, string> = {};
    for (const alt of ['yuks', 'bolge']) {
      for (const d of dosyaListesi(path.join(cikti, alt))) l[`${alt}/${d}`] = baytSha256(fs.readFileSync(path.join(cikti, alt, d)));
    }
    listeler.push(l);
  }
  const a = listeler[0], b = listeler[1];
  const anahtarlar = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const farkli = anahtarlar.filter((k) => a[k] !== b[k]);
  // Ana çıktıyla da karşılaştır (bilgi için: ana çıktı başka bir commit'le ya da kirli ağaçla üretildiyse farklıdır)
  const anaFarkli: string[] = [];
  for (const k of anahtarlar) {
    const y = path.join(DUNYA_V1, k);
    if (!fs.existsSync(y) || baytSha256(fs.readFileSync(y)) !== a[k]) anaFarkli.push(k);
  }
  const ozet = baytSha256(anahtarlar.map((k) => `${a[k]}  ${k}`).join('\n'));
  fs.rmSync(kok, { recursive: true, force: true });
  // Kayma gerçekten uygulandı mı: rapor.json'daki çalıştırma anları en az kaymanın yarısı kadar ayrık olmalı
  const saatFarkiGun = (Date.parse(calistirmalar[1]) - Date.parse(calistirmalar[0])) / 86_400_000;
  const kaymaUygulandi = saatFarkiGun > SAAT_KAYMA_GUN / 2;
  return {
    ayni: farkli.length === 0 && anahtarlar.length > 0 && kaymaUygulandi,
    ayrinti: {
      dosya: anahtarlar.length, farkli, listeOzetiSha256: ozet, sureS: sureler, uretimTarihi: tarihler,
      duvarSaati: { calistirma: calistirmalar, ikinciUretimKaymaGun: SAAT_KAYMA_GUN, olculenFarkGun: yuvarla(saatFarkiGun, 2), uygulandi: kaymaUygulandi },
      SOURCE_DATE_EPOCH: process.env.SOURCE_DATE_EPOCH ?? null, anaCiktidanFarkli: anaFarkli.length,
    },
  };
}

export async function denetle(cikti: string, belirleyicilikIste: boolean): Promise<{ olcutler: Olcut[]; gecti: boolean }> {
  const olcutler: Olcut[] = [];
  const ekle = (ad: string, gecti: boolean, deger: unknown, esik: string) => olcutler.push({ ad, gecti, durum: gecti ? 'gecti' : 'kaldi', deger, esik });

  const yuksKoku = path.join(cikti, 'yuks');
  const { liste, kumeler, dosyalar } = katmaniOku(yuksKoku);
  const bolgeler = JSON.parse(fs.readFileSync(path.join(ARAC_VERI, 'bolgeler.json'), 'utf8')) as { bolgeler: { id: string; yakinKutu: { utm: { eMin: number; eMax: number; nMin: number; nMax: number } }; zirve: { enlem: number; boylam: number } }[] };
  const kayit = bolgeler.bolgeler[0];
  const z5 = kumeler.get(5) as KaroKumesi;

  // Dosyalar liste.json ile aynı
  const diskte = dosyaListesi(yuksKoku).filter((d) => d.endsWith('.karo'));
  ekle('liste.json ile diskteki karolar aynı', diskte.length === dosyalar.length, { liste: dosyalar.length, disk: diskte.length }, 'eşit');

  // Başlık
  let baslikHatasi = 0;
  for (const k of kumeler.values()) {
    for (const t of k.karolar.values()) {
      if (t.katman !== 'yuks' || t.n !== KARO_ORNEK || t.kanal !== 1 || Math.abs(t.olcek - 0.1) > 1e-7 || t.ofset !== 0) baslikHatasi++;
    }
  }
  ekle('başlıklar: yuks, n = 259, kanal 1, ölçek 0,1, ofset 0', baslikHatasi === 0, { hatali: baslikHatasi }, '0');

  // 1. Zirve
  let enB = -1, enE = 0, enN = 0;
  for (const t of z5.karolar.values()) {
    const c = karoKosesi(t.adres);
    const d = veriAraligi(5);
    for (let j = 1; j <= 257; j++) {
      for (let i = 1; i <= 257; i++) {
        const v = t.veri[i + j * t.n];
        if (v > enB) { enB = v; enE = c.e + (i - 1) * d; enN = c.n + (j - 1) * d; }
      }
    }
  }
  const zw = utmye(kayit.zirve.enlem, kayit.zirve.boylam);
  const zirveH = enB * 0.1;
  const zirveUzak = Math.hypot(enE - zw.e, enN - zw.n);
  ekle('Ağrı Dağı zirvesi: z=5 en büyük ≥ 5.110 m', zirveH >= ZIRVE_ESIGI_M, yuvarla(zirveH, 1), `≥ ${ZIRVE_ESIGI_M}`);
  ekle('zirve konumu Wikidata Q72303 noktasına ≤ 30 m', zirveUzak <= ZIRVE_UZAKLIK_M, { uzaklikM: yuvarla(zirveUzak, 1), e: enE, n: enN, wikidata: { e: yuvarla(zw.e, 1), n: yuvarla(zw.n, 1) } }, `≤ ${ZIRVE_UZAKLIK_M} m`);


  // 3. Ham ile ızgara: yakın kutuda 10.000 rastgele DEM pikseli (değeri aynen) ile z=5 bikübik
  const kaynaklar = kaynaklariOku();
  const yk = kayit.yakinKutu.utm;
  let bati = Infinity, dogu = -Infinity, guney = Infinity, kuzey = -Infinity;
  for (const [e, n] of [[yk.eMin, yk.nMin], [yk.eMax, yk.nMin], [yk.eMin, yk.nMax], [yk.eMax, yk.nMax], [(yk.eMin + yk.eMax) / 2, yk.nMin], [(yk.eMin + yk.eMax) / 2, yk.nMax]]) {
    const c = cografiye(e, n);
    bati = Math.min(bati, c.boylam); dogu = Math.max(dogu, c.boylam); guney = Math.min(guney, c.enlem); kuzey = Math.max(kuzey, c.enlem);
  }
  const mozaik = new DemMozaigi({ bati, dogu, guney, kuzey });
  for (const k of kaynaklar.dem.karolar) {
    const kose = karoAdindanKose(k.karo);
    if (kose.boylam > dogu || kose.boylam + 1 < bati || kose.enlem > kuzey || kose.enlem + 1 < guney) continue;
    await mozaik.karoEkle(kaynakYolu(k));
  }
  // 2. Bilinen noktalar (z=5, bikübik; z=5 düzeltme içermez). Yazılı ölçüt her nokta için ayrı satır; başvuru
  //    değerinin DEM'le tutarlılığı ve aynı çekirdekle fark ayrı (ek) bir satırda.
  const ekDeger: Record<string, unknown> = {};
  let ekGecti = true;
  for (const p of BILINEN_NOKTALAR) {
    const u = utmye(p.enlem, p.boylam);
    const h = z5.bikubik(u.e, u.n);
    const demBilineer = mozaik.bilineer(p.boylam, p.enlem);
    const demBikubik = mozaik.bikubik(p.boylam, p.enlem);
    const z5Bilineer = z5.bilineer(u.e, u.n);
    const basvuruFarki = demBilineer - p.h;
    const ayni = h === null ? Infinity : h - demBikubik;
    const ekTamam = h !== null && Math.abs(basvuruFarki) <= BASVURU_TOLERANS_M && Math.abs(ayni) <= AYNI_CEKIRDEK_TOLERANS_M;
    ekGecti &&= ekTamam;
    ekDeger[p.ad] = { demBilineerM: yuvarla(demBilineer, 2), basvuruFarkiM: yuvarla(basvuruFarki, 2), demBikubikM: yuvarla(demBikubik, 2), ayniCekirdekFarkM: yuvarla(ayni, 2) };
    const deger = h === null ? null : {
      z5BikubikM: yuvarla(h, 2), farkM: yuvarla(h - p.h, 2), z5BilineerM: z5Bilineer === null ? null : yuvarla(z5Bilineer, 2),
      demBilineerM: yuvarla(demBilineer, 2), demBikubikM: yuvarla(demBikubik, 2),
    };
    const ad = `${p.ad} ${p.h} ± ${p.tolerans} m (MIMARI.md §10.3)`;
    const esik = `± ${p.tolerans} m`;
    const yazili = h !== null && Math.abs(h - p.h) <= p.tolerans;
    if (yazili || !p.karar || h === null) {
      ekle(ad, yazili, deger, esik);
      continue;
    }
    // Yazılı ölçüt tutmuyor ve bilinen bir nedeni var: satır KALDI; seçeneklerin her biri bilgi olarak hesaplanır.
    // Neden ancak gerçekten buysa yazılır: başvuru DEM'le tutarlı, aynı çekirdekle fark küçük.
    const secenekler = p.karar.secenekler.map((k) => ({ ad: k.ad, h: k.h, tolerans: k.tolerans, farkM: yuvarla(h - k.h, 2), gecer: Math.abs(h - k.h) <= k.tolerans, degisir: k.degisir, onerilen: k.onerilen ?? false }));
    olcutler.push({
      ad, gecti: false, durum: 'kaldi', deger, esik,
      karar: ekTamam
        ? { neden: p.karar.neden, secenekler, not: 'Yazılı ölçüt kaldı. Karar kullanıcıda ya da bütünleştirmede: MIMARI.md §10.3 ve Ek A.2 güncellenince BILINEN_NOKTALAR değişir.' }
        : { neden: 'bilinen neden doğrulanamadı (başvuru DEM bilineeriyle ya da aynı çekirdekle tutmuyor)', secenekler },
    });
  }
  ekle(
    `bilinen noktalar (ek): başvuru değeri = DEM bilineer ± ${BASVURU_TOLERANS_M} m; z=5 bikübik − DEM bikübik ± ${AYNI_CEKIRDEK_TOLERANS_M} m`,
    ekGecti, ekDeger, `± ${BASVURU_TOLERANS_M} m; ± ${AYNI_CEKIRDEK_TOLERANS_M} m`,
  );

  const rnd = rastgeleUreteci(20261210);
  const farklar: number[] = [];
  let deneme = 0;
  while (farklar.length < 10_000 && deneme < 100_000) {
    deneme++;
    const s = 2 + Math.floor(rnd() * (mozaik.genislik - 4));
    const r = 2 + Math.floor(rnd() * (mozaik.yukseklik - 4));
    const c = mozaik.merkez(s, r);
    const u = utmye(c.enlem, c.boylam);
    if (u.e < yk.eMin || u.e > yk.eMax || u.n < yk.nMin || u.n > yk.nMax) continue;
    const g = z5.bikubik(u.e, u.n);
    if (g === null) continue;
    farklar.push(Math.abs(g - mozaik.deger(s, r)));
  }
  const medyanFark = yuzdelik(farklar, 50);
  ekle('ham DEM pikseli ile z=5 (bikübik) farkı, 10.000 nokta: medyan < 1 m', farklar.length === 10_000 && medyanFark < HAM_FARK_MEDYAN_M, {
    nokta: farklar.length, medyanM: yuvarla(medyanFark, 3), p95M: yuvarla(yuzdelik(farklar, 95), 2), enBuyukM: yuvarla(Math.max(...farklar), 2),
  }, `< ${HAM_FARK_MEDYAN_M} m`);

  // AWS kopyasıyla karşılaştırma (bilgi): OpenTopography N39E043 ile AWS N39E043 örtüşen pikselleri
  const ks = kaynaklar.dem.karsilastirma;
  if (ks && fs.existsSync(kaynakYolu(ks))) {
    const k0 = karoAdindanKose(ks.karo);
    const kutu = { bati: Math.max(bati, k0.boylam + 0.5), dogu: Math.min(dogu, k0.boylam + 0.75), guney: Math.max(guney, k0.enlem + 0.4), kuzey: Math.min(kuzey, k0.enlem + 0.6) };
    const aws = new DemMozaigi(kutu, 3600, 0);
    await aws.karoEkle(kaynakYolu(ks));
    let farkli = 0, toplam = 0;
    for (let r = 0; r < aws.yukseklik; r++) {
      for (let s = 0; s < aws.genislik; s++) {
        const c = aws.merkez(s, r);
        const p = mozaik.pikselKoordinati(c.boylam, c.enlem);
        toplam++;
        if (aws.deger(s, r) !== mozaik.deger(Math.round(p.fs), Math.round(p.fr))) farkli++;
      }
    }
    ekle('bilgi: OpenTopography ile AWS kopyası (N39E043 penceresi) piksel piksel aynı', true, { piksel: toplam, farkli }, 'yalnız rapor');
  }

  // 4. Karo kenarları: komşu karoların ortak örnekleri (önlük dahil 3 sütun/satır) eşit
  let kenarKarsilastirma = 0, kenarFarki = 0;
  for (const kume of kumeler.values()) {
    for (const t of kume.karolar.values()) {
      const dogu2 = kume.karo(t.adres.x + 1, t.adres.y);
      const kuzey2 = kume.karo(t.adres.x, t.adres.y + 1);
      for (let j = 0; j < KARO_ORNEK; j++) {
        for (let m = 0; m < 3; m++) {
          if (dogu2) {
            kenarKarsilastirma++;
            if (t.veri[256 + m + j * KARO_ORNEK] !== dogu2.veri[m + j * KARO_ORNEK]) kenarFarki++;
          }
          if (kuzey2) {
            kenarKarsilastirma++;
            if (t.veri[j + (256 + m) * KARO_ORNEK] !== kuzey2.veri[j + m * KARO_ORNEK]) kenarFarki++;
          }
        }
      }
    }
  }
  ekle('komşu karoların ortak örnekleri eşit (bütün seviyeler)', kenarFarki === 0 && kenarKarsilastirma > 0, { karsilastirma: kenarKarsilastirma, farkli: kenarFarki }, '0 fark');

  // 5. Piramit: z=4 = [1 2 1](z=5), z=3 = [1 2 1](z=4), ± 1 birim
  for (const [ust, alt] of [[4, 5], [3, 4]] as const) {
    const u = kumeler.get(ust) as KaroKumesi;
    const a = kumeler.get(alt) as KaroKumesi;
    const d = veriAraligi(alt);
    let bakilan = 0, enBuyuk = 0;
    for (const t of u.karolar.values()) {
      const c = karoKosesi(t.adres);
      const du = veriAraligi(ust);
      for (let j = 0; j < KARO_ORNEK; j++) {
        for (let i = 0; i < KARO_ORNEK; i++) {
          const beklenen = suzgec(a, c.e + (i - 1) * du, c.n + (j - 1) * du, d);
          if (beklenen === null) continue;
          bakilan++;
          enBuyuk = Math.max(enBuyuk, Math.abs(beklenen - t.veri[i + j * KARO_ORNEK]));
        }
      }
    }
    ekle(`z=${ust}, z=${alt}'in [1 2 1] süzgecinden ± 1 birim`, bakilan > 0 && enBuyuk <= 1, { bakilanOrnek: bakilan, enBuyukFarkBirim: enBuyuk }, '≤ 1 birim (0,1 m)');
  }

  // 6. Düzeltme karoları (z=6–8): bayrak bit0; en az bir örnek düzeltilmiş; komşusuz kenarlar z=5 bikübikle aynı
  const rapor = fs.existsSync(path.join(CIKTILAR, 'arazi', 'rapor.json')) && cikti === DUNYA_V1
    ? (JSON.parse(fs.readFileSync(path.join(CIKTILAR, 'arazi', 'rapor.json'), 'utf8')) as { karolar: { duzeltmeKarolari: Record<string, string[]> } })
    : null;
  let bayraksiz = 0, degismeyen = 0, kenarTasma = 0, kenarBakilan = 0, inceToplam = 0;
  const inceSayi: Record<string, number> = {};
  for (const z of [6, 7, 8]) {
    const kume = kumeler.get(z);
    inceSayi[z] = kume?.karolar.size ?? 0;
    if (!kume) continue;
    for (const t of kume.karolar.values()) {
      inceToplam++;
      if ((t.bayrak & 1) !== 1) bayraksiz++;
      const c = karoKosesi(t.adres);
      const d = veriAraligi(z);
      let degisen = 0;
      const komsu = {
        bati: kume.karo(t.adres.x - 1, t.adres.y), dogu: kume.karo(t.adres.x + 1, t.adres.y),
        guney: kume.karo(t.adres.x, t.adres.y - 1), kuzey: kume.karo(t.adres.x, t.adres.y + 1),
      };
      for (let j = 1; j <= 257; j++) {
        for (let i = 1; i <= 257; i++) {
          const e = c.e + (i - 1) * d;
          const n = c.n + (j - 1) * d;
          const taban = z5.bikubik(e, n);
          if (taban === null) continue;
          const tb = Math.round(taban / 0.1);
          const v = t.veri[i + j * KARO_ORNEK];
          if (v !== tb) degisen++;
          const kenarda = (i === 1 && !komsu.bati) || (i === 257 && !komsu.dogu) || (j === 1 && !komsu.guney) || (j === 257 && !komsu.kuzey);
          if (kenarda) {
            kenarBakilan++;
            if (Math.abs(v - tb) > 1) kenarTasma++;
          }
        }
      }
      if (degisen === 0) degismeyen++;
    }
  }
  ekle('z=6–8 karolarının hepsinde bayrak bit0 açık', bayraksiz === 0, { karo: inceToplam, bayraksiz }, '0');
  ekle('z=6–8 karoları yalnız düzeltme olan yerlerde (her karoda en az bir örnek değişmiş)', degismeyen === 0, { karo: inceToplam, degismeyen }, '0');
  ekle('düzeltme karo kenarına taşmıyor (komşusuz kenarlar = z=5 bikübik ± 1 birim)', kenarTasma === 0 && kenarBakilan > 0, { bakilan: kenarBakilan, tasan: kenarTasma }, '0');
  if (rapor) {
    const rs = Object.fromEntries(Object.entries(rapor.karolar.duzeltmeKarolari).map(([z, l]) => [z, l.length]));
    const tutarli = [6, 7, 8].every((z) => (rs[z] ?? 0) === inceSayi[z] && (liste.karolar[String(z)]?.length ?? 0) === inceSayi[z]);
    ekle('liste.json z=6–8 sayıları rapor.json ile tutarlı', tutarli, { liste: inceSayi, rapor: rs }, 'eşit');
  }

  // 7. hMin/hMax başlıkla tutarlı
  let hTutarsiz = 0;
  for (const kume of kumeler.values()) {
    for (const t of kume.karolar.values()) {
      let mn = Infinity, mx = -Infinity;
      for (const v of t.veri) { if (v < mn) mn = v; if (v > mx) mx = v; }
      if (Math.abs(mn * 0.1 - t.hMin) > 0.01 || Math.abs(mx * 0.1 - t.hMax) > 0.01) hTutarsiz++;
    }
  }
  ekle('başlıktaki hMin ve hMax örneklerle tutarlı', hTutarsiz === 0, { tutarsiz: hTutarsiz }, '0');

  // 8. Boyut
  const toplamBayt = dosyalar.reduce((t, d) => t + fs.statSync(d).size, 0) + fs.statSync(path.join(yuksKoku, 'liste.json')).size;
  const z5Dosyalari = (liste.karolar['5'] ?? []).map(([x, y]) => path.join(yuksKoku, '5', String(x), `${y}.karo`));
  const z5Bayt = z5Dosyalari.reduce((t, d) => t + fs.statSync(d).size, 0) / Math.max(1, z5Dosyalari.length);
  ekle(`statik/dunya/v1/yuks toplamı ≤ ${YUKS_TOPLAM_MB} MB`, toplamBayt <= YUKS_TOPLAM_MB * 1048576, { MB: yuvarla(toplamBayt / 1048576, 2), z5OrtalamaKB: yuvarla(z5Bayt / 1024, 1) }, `≤ ${YUKS_TOPLAM_MB} MB`);

  // 9. Bölge dosyası
  const bolgeYolu = path.join(cikti, 'bolge', `${kayit.id}.json`);
  const b = JSON.parse(fs.readFileSync(bolgeYolu, 'utf8')) as BolgeTanimi;
  const alanlar = ['surum', 'id', 'ad', 'ilce', 'kokler', 'oynanabilir', 'orijin', 'baslangic', 'gorusYaricapi', 'tetikler', 'yapilar', 'testKameralari', 'olcumYolu', 'duzeltmeler', 'uretim'];
  ekle('bölge: BolgeTanimi alanlarının hepsi var', alanlar.every((a) => a in b) && b.surum === 1, { eksik: alanlar.filter((a) => !(a in b)) }, 'eksik yok');
  const osm = osmOku(kaynakYolu(kaynaklar.osm));
  const giris = anaGirisler(osm).find((g) => g.id === 14122206741);
  const t0 = b.tetikler[0];
  const tetikUzak = giris && t0.alan.tur === 'daire' ? Math.hypot(t0.alan.e - giris.konum.e, t0.alan.n - giris.konum.n) : Infinity;
  ekle('bölge: tetik merkezi OSM node 14122206741\'e ≤ 1 m, yarıçap 12', tetikUzak <= 1 && t0.alan.tur === 'daire' && t0.alan.yaricap === 12, { uzaklikM: yuvarla(tetikUzak, 3), yaricap: t0.alan.tur === 'daire' ? t0.alan.yaricap : null }, '≤ 1 m; 12');
  const y0 = b.yapilar[0];
  ekle('bölge: saray tabanı 115 × 50', [y0.taban.en, y0.taban.boy].sort((p, q) => q - p).join('x') === '115x50', y0.taban, '115 × 50');
  ekle('bölge: her düzeltmede kaynak ve durum dolu', b.duzeltmeler.length > 0 && b.duzeltmeler.every((d) => d.kaynak && d.durum), b.duzeltmeler.map((d) => ({ id: d.id, durum: d.durum })), 'hepsi dolu');
  const kokTamam = b.kokler.length === 16 && b.kokler.every((k) => k.z === 3) && new Set(b.kokler.map((k) => `${k.x}/${k.y}`)).size === 16;
  const kokVeri = b.kokler.every((k) => kumeler.get(3)?.karo(k.x, k.y));
  ekle('bölge: kokler 16 farklı z=3 karosu ve hepsinin verisi var', kokTamam && kokVeri, { adet: b.kokler.length }, '16');
  const o = b.oynanabilir;
  const icinde = (p: { e: number; n: number }) => {
    let ic = false;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
      if (o[i][1] > p.n !== o[j][1] > p.n && p.e < ((o[j][0] - o[i][0]) * (p.n - o[i][1])) / (o[j][1] - o[i][1]) + o[i][0]) ic = !ic;
    }
    return ic;
  };
  ekle('bölge: orijin, başlangıç, tetik ve ölçüm yolu oynanabilir alanda', icinde(b.orijin) && icinde(b.baslangic) && b.olcumYolu.every(icinde) && (t0.alan.tur !== 'daire' || icinde(t0.alan)), { olcumYolu: b.olcumYolu.length }, 'hepsi içeride');
  const kameraAdlari = ['saray-onu', 'ust-2km', 'dogubayazit-300m', 'karakter'];
  ekle('bölge: test kameraları (saray-onu, ust-2km, dogubayazit-300m, karakter)', kameraAdlari.every((k) => k in b.testKameralari), Object.keys(b.testKameralari), 'dördü de var');
  // Başlangıç ve ölçüm yolu yükseklikleri zemine oturuyor (z=8 varsa onunla, yoksa z=5)
  const z8 = kumeler.get(8);
  const zemin = (e: number, n: number) => z8?.bikubik(e, n) ?? z5.bikubik(e, n);
  const sapma = Math.max(...[b.baslangic, ...b.olcumYolu].map((p) => Math.abs((zemin(p.e, p.n) ?? Infinity) - p.h)));
  ekle('bölge: başlangıç ve ölçüm yolu yükseklikleri karolardaki zemine ≤ 0,1 m', sapma <= 0.1, { enBuyukSapmaM: yuvarla(sapma, 3) }, '≤ 0,1 m');
  const yapiH = Math.abs((zemin(y0.konum.e, y0.konum.n) ?? Infinity) - y0.konum.h);
  ekle('bölge: saray yapısı platforma oturuyor (merkezde zemin = platform ± 0,1 m)', yapiH <= 0.1 && Math.abs(b.orijin.h - y0.konum.h) < 1e-9, { farkM: yuvarla(yapiH, 3), platformM: y0.konum.h }, '≤ 0,1 m');

  // 9b. Saray platformu şevi: saray çevresinde (yapı merkezli kare) düzeltilmiş yüzeyin en dik eğimi, ham yüzeyin
  //     (z=5 bikübik) en dik eğimini SEV_ASIM_DERECE'den fazla aşmaz. Eski 15 m'lik karıştırma 64–67° set üretiyordu.
  const enDik = (f: (e: number, n: number) => number | null) => {
    const N = Math.round(SEV_PENCERE_M / SEV_ADIM_M);
    const e0 = y0.konum.e - SEV_PENCERE_M / 2, n0 = y0.konum.n - SEV_PENCERE_M / 2;
    const g = new Float64Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) g[i + j * (N + 1)] = f(e0 + i * SEV_ADIM_M, n0 + j * SEV_ADIM_M) ?? NaN;
    let enB = 0, ye = 0, yn = 0, bos = 0;
    for (let j = 1; j < N; j++) {
      for (let i = 1; i < N; i++) {
        const t = Math.hypot((g[i + 1 + j * (N + 1)] - g[i - 1 + j * (N + 1)]) / (2 * SEV_ADIM_M), (g[i + (j + 1) * (N + 1)] - g[i + (j - 1) * (N + 1)]) / (2 * SEV_ADIM_M));
        if (Number.isNaN(t)) { bos++; continue; }
        if (t > enB) { enB = t; ye = e0 + i * SEV_ADIM_M - y0.konum.e; yn = n0 + j * SEV_ADIM_M - y0.konum.n; }
      }
    }
    return { derece: (Math.atan(enB) * 180) / Math.PI, dE: yuvarla(ye, 1), dN: yuvarla(yn, 1), bos };
  };
  const sevHam = enDik((e, n) => z5.bikubik(e, n));
  const sevSon = enDik(zemin);
  ekle(
    `saray çevresi (${SEV_PENCERE_M} × ${SEV_PENCERE_M} m): düzeltilmiş en dik eğim ≤ ham en dik + ${SEV_ASIM_DERECE}°`,
    sevHam.bos === 0 && sevSon.bos === 0 && sevSon.derece <= sevHam.derece + SEV_ASIM_DERECE,
    { hamDerece: yuvarla(sevHam.derece, 1), hamYer: { dE: sevHam.dE, dN: sevHam.dN }, duzeltilmisDerece: yuvarla(sevSon.derece, 1), duzeltilmisYer: { dE: sevSon.dE, dN: sevSon.dN }, adimM: SEV_ADIM_M },
    `≤ ham + ${SEV_ASIM_DERECE}°`,
  );
  // 9c. Giriş yaklaşımı: ölçüm yolunun son YAKLASIM_M metresinde zemin, uçların en yükseğini TUMSEK_M'den fazla aşmaz;
  //     tetikte zemin platform yüksekliğinde (yol ucu ile kapı arasındaki DSM kabarıklığı yatağa geçmemeli)
  {
    const yolNoktalari = b.olcumYolu;
    const ornekler: { s: number; h: number }[] = [];
    let s = 0;
    for (let i = yolNoktalari.length - 1; i > 0 && s < YAKLASIM_M; i--) {
      const a = yolNoktalari[i], c = yolNoktalari[i - 1];
      const L = Math.hypot(c.e - a.e, c.n - a.n);
      for (let t = 0; t < L && s + t <= YAKLASIM_M; t += 1) {
        const e = a.e + ((c.e - a.e) * t) / L, n = a.n + ((c.n - a.n) * t) / L;
        ornekler.push({ s: s + t, h: zemin(e, n) ?? NaN });
      }
      s += L;
    }
    const uc = Math.max(ornekler[0].h, ornekler[ornekler.length - 1].h);
    const tepe = ornekler.reduce((m, o) => (o.h > m.h ? o : m), ornekler[0]);
    const tumsek = tepe.h - uc;
    ekle(`giriş yaklaşımı: ölçüm yolunun son ${YAKLASIM_M} m'sinde tümsek ≤ ${TUMSEK_M} m`, Number.isFinite(tumsek) && tumsek <= TUMSEK_M, {
      tumsekM: yuvarla(tumsek, 2), tepe: { girisM: yuvarla(tepe.s, 0), hM: yuvarla(tepe.h, 2) }, girisM: yuvarla(ornekler[0].h, 2), uzaktaM: yuvarla(ornekler[ornekler.length - 1].h, 2),
      profil: ornekler.filter((_, k) => k % 10 === 0).map((o) => [yuvarla(o.s, 0), yuvarla(o.h, 2)]),
    }, `≤ ${TUMSEK_M} m`);
    const tetikZemin = t0.alan.tur === 'daire' ? zemin(t0.alan.e, t0.alan.n) : null;
    const tetikFark = tetikZemin === null ? Infinity : tetikZemin - y0.konum.h;
    ekle(`tetikte zemin = platform ± ${TETIK_ZEMIN_M} m`, Math.abs(tetikFark) <= TETIK_ZEMIN_M, { zeminM: tetikZemin === null ? null : yuvarla(tetikZemin, 2), platformM: y0.konum.h, farkM: yuvarla(tetikFark, 2) }, `± ${TETIK_ZEMIN_M} m`);
  }

  // 10. Belirleyicilik (isteğe bağlı)
  if (belirleyicilikIste) {
    const r = await belirleyicilik();
    ekle('belirleyicilik: iki ardışık üretimde yuks/** ve bolge/** sha256 listeleri aynı', r.ayni, r.ayrinti, 'aynı');
  }

  return { olcutler, gecti: olcutler.every((o2) => o2.gecti) };
}

if (import.meta.main) {
  const arg = argumanlar();
  const cikti = path.resolve(arg.deger('cikti') ?? DUNYA_V1);
  try {
    const bas = performance.now();
    const { olcutler, gecti } = await denetle(cikti, arg.var('belirleyicilik'));
    const etiket: Record<OlcutDurumu, string> = { gecti: 'GEÇTİ', kaldi: 'KALDI' };
    for (const o of olcutler) {
      console.log(`${etiket[o.durum]}  ${o.ad}: ${JSON.stringify(o.deger)} (eşik ${o.esik})`);
      if (o.karar) console.log(`    karar: ${JSON.stringify(o.karar)}`);
    }
    const kalan = olcutler.filter((o) => !o.gecti);
    const kararli = kalan.filter((o) => o.karar);
    const sure = yuvarla((performance.now() - bas) / 1000, 1);
    jsonYaz(path.join(CIKTILAR, 'arazi', 'denetim.json'), {
      tarih: new Date().toISOString(), cikti: path.relative(DEPO_KOKU, cikti).replaceAll('\\', '/'),
      gecti, sayi: { olcut: olcutler.length, gecti: olcutler.length - kalan.length, kaldi: kalan.length },
      kalan: kalan.map((o) => o.ad), kararGereken: kararli.map((o) => o.ad),
      sureS: sure, tepeBellekMB: tepeBellekMB(), olcutler,
    });
    console.log(`denetle:arazi: ${olcutler.length - kalan.length}/${olcutler.length} ölçüt geçti, ${kalan.length} kaldı; ${sure} s, tepe bellek ${tepeBellekMB()} MB`);
    if (kararli.length > 0) {
      console.log(`KALDI, KARAR GEREKİYOR (kullanıcı ya da bütünleştirme; MIMARI.md §10.3 ve Ek A.2): ${kararli.map((o) => o.ad).join('; ')}. Seçenekler yukarıda.`);
    }
    process.exit(gecti ? 0 : 1);
  } catch (h) {
    console.error(h instanceof Error ? h.stack ?? h.message : h);
    process.exit(1);
  }
}
