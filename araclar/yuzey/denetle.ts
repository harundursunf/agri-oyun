// Yüzey verisi denetimi (MIMARI.md §10.3, plan P3 kabul ölçütleri). npm run denetle:yuzey [-- --onceki <sha256-listesi.json>]
// Her ölçüt ciktilar/yuzey/denetim.json'a yazılır; biri kalırsa 1 ile çıkar.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { IZGARA, type KarKurali, type KatmanListesi } from '../../ortak/sozlesme.ts';
import { KARO_ORNEK } from '../../ortak/izgara.ts';
import { karoAyristir } from '../../ortak/karo-bicimi.ts';
import { utmye } from '../../ortak/utm.ts';
import { argumanlar, baytSha256, jsonOku, jsonYaz, kaynaklariOku, KATMAN_KLASORU, YUZEY_CIKTI } from './arac.ts';
import { HARITALAR, COZUNURLUKLER } from './doku.ts';
import { iou, karIkili } from './kar.ts';
import { karVerisiTopla } from './kar-ornek.ts';
import { RENK_BOYU } from './renk.ts';
import { BELLEK_SINIRI_MB, ORTU_PENCERESI, S2_SINIRI_BAYT, sha256Listesi } from './uret.ts';
import { demAc, worldcoverAc } from './veri.ts';

interface Olcut { ad: string; gecti: boolean; deger: unknown; esik?: unknown; not?: string }
const olcutler: Olcut[] = [];
function ekle(o: Olcut): void {
  olcutler.push(o);
  console.log(`${o.gecti ? 'GEÇTİ ' : 'KALDI '} ${o.ad}: ${JSON.stringify(o.deger)}${o.esik !== undefined ? ` (eşik ${JSON.stringify(o.esik)})` : ''}`);
}
async function guvenli(ad: string, f: () => Promise<void> | void): Promise<void> {
  try {
    await f();
  } catch (h) {
    ekle({ ad, gecti: false, deger: `hata: ${(h as Error).message}` });
  }
}

const HEDEF_ORTU = { R: 67.1, G: 17.8, B: 6.1, A: 9.0 };
const ORTU_TOLERANS = 1.5;
const SEAM_ESIGI = 2;
const DOKU_1K_SINIRI = 12_000_000;

function ortuKarosuOku(z: number, x: number, y: number) {
  const yol = path.join(KATMAN_KLASORU.ortu, String(z), String(x), `${y}.karo`);
  if (!fs.existsSync(yol)) return null;
  return karoAyristir(new Uint8Array(zlib.gunzipSync(fs.readFileSync(yol))));
}

async function ortuDenetle(): Promise<void> {
  const liste = jsonOku<KatmanListesi>(path.join(KATMAN_KLASORU.ortu, 'liste.json'));
  // 1) her karo: başlık, n, kanal, toplam 255; komşu ortak örnekler
  let karo = 0, ornek = 0, toplamHatasi = 0, baslikHatasi = 0, komsuFarki = 0, komsuCift = 0;
  for (const [zs, xy] of Object.entries(liste.karolar)) {
    const z = Number(zs);
    const kume = new Set(xy.map(([x, y]) => `${x}/${y}`));
    for (const [x, y] of xy) {
      const k = ortuKarosuOku(z, x, y);
      if (!k) { baslikHatasi++; continue; }
      karo++;
      if (k.katman !== 'ortu' || k.adres.z !== z || k.adres.x !== x || k.adres.y !== y || k.n !== KARO_ORNEK || k.kanal !== 4) baslikHatasi++;
      const v = k.veri;
      for (let i = 0; i < v.length; i += 4) {
        ornek++;
        if (v[i] + v[i + 1] + v[i + 2] + v[i + 3] !== 255) toplamHatasi++;
      }
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (!kume.has(`${x + dx}/${y + dy}`)) continue;
        const b = ortuKarosuOku(z, x + dx, y + dy);
        if (!b) continue;
        komsuCift++;
        const n = KARO_ORNEK;
        for (let s = 0; s < n; s++) {
          for (let d = 0; d < 3; d++) {
            // A'nın 256+d. örneği = B'nin d. örneği
            const ia = dx ? (256 + d) + s * n : s + (256 + d) * n;
            const ib = dx ? d + s * n : s + d * n;
            for (let c = 0; c < 4; c++) if (v[ia * 4 + c] !== b.veri[ib * 4 + c]) komsuFarki++;
          }
        }
      }
    }
  }
  ekle({ ad: 'örtü karoları okunuyor, başlık ve boyut doğru', gecti: baslikHatasi === 0 && karo > 0, deger: { karo, baslikHatasi } });
  ekle({ ad: 'örtü ağırlıklarının toplamı her örnekte 255', gecti: toplamHatasi === 0 && ornek > 0, deger: { ornek, toplamHatasi } });
  ekle({ ad: 'komşu örtü karolarının ortak örnekleri aynı', gecti: komsuFarki === 0, deger: { komsuCift, farkliDeger: komsuFarki } });

  // 2) 6 × 6 km penceresinde z=5 kanal ortalamaları
  const m = utmye(ORTU_PENCERESI.enlem, ORTU_PENCERESI.boylam);
  const ar = 30;
  const I0 = Math.ceil((m.e - ORTU_PENCERESI.yariM - IZGARA.kokE) / ar), I1 = Math.floor((m.e + ORTU_PENCERESI.yariM - IZGARA.kokE) / ar);
  const J0 = Math.ceil((m.n - ORTU_PENCERESI.yariM - IZGARA.kokN) / ar), J1 = Math.floor((m.n + ORTU_PENCERESI.yariM - IZGARA.kokN) / ar);
  const t = [0, 0, 0, 0];
  let say = 0;
  const onb = new Map<string, ReturnType<typeof ortuKarosuOku>>();
  for (let J = J0; J <= J1; J++) {
    for (let I = I0; I <= I1; I++) {
      const x = Math.floor(I / 256), y = Math.floor(J / 256);
      const a = `${x}/${y}`;
      if (!onb.has(a)) onb.set(a, ortuKarosuOku(5, x, y));
      const k = onb.get(a);
      if (!k) throw new Error(`z=5 örtü karosu yok: ${a}`);
      const o = ((I - x * 256 + 1) + (J - y * 256 + 1) * KARO_ORNEK) * 4;
      for (let c = 0; c < 4; c++) t[c] += k.veri[o + c];
      say++;
    }
  }
  const ort = { R: (t[0] / say / 255) * 100, G: (t[1] / say / 255) * 100, B: (t[2] / say / 255) * 100, A: (t[3] / say / 255) * 100 };
  const yuv = (x: number) => Math.round(x * 100) / 100;
  const gecti = (Object.keys(HEDEF_ORTU) as (keyof typeof HEDEF_ORTU)[]).every((c) => Math.abs(ort[c] - HEDEF_ORTU[c]) <= ORTU_TOLERANS);
  ekle({ ad: 'z=5 örtü kanal ortalamaları, Doğubayazıt–saray 6 × 6 km', gecti, deger: { R: yuv(ort.R), G: yuv(ort.G), B: yuv(ort.B), A: yuv(ort.A), ornek: say }, esik: { hedef: HEDEF_ORTU, tolerans: ORTU_TOLERANS } });

  // 3) kar kuralı: biçim ve bağımsız yeniden hesapla IoU
  const kar = (liste.uretim.parametre as { kar?: KarKurali } | undefined)?.kar;
  const anahtarlar = kar ? Object.keys(kar).sort().join(',') : '';
  const bicimTamam = !!kar && anahtarlar === 'altSinirM,enDikEgimDerece,gecisM,kuzeyFarkM' && Object.values(kar).every((v) => typeof v === 'number' && Number.isFinite(v));
  ekle({ ad: 'kar kuralı ortu/liste.json uretim.parametre.kar içinde KarKurali biçiminde', gecti: bicimTamam, deger: kar ?? null });
  if (kar && bicimTamam) {
    const k = kaynaklariOku();
    const wc = await worldcoverAc(k);
    const dem = await demAc(k);
    const v = await karVerisiTopla(wc.raster, dem.map((d) => d.raster));
    const o = v.ornekler;
    const tahmin = new Uint8Array(o.h.length);
    const maske = new Uint8Array(o.h.length);
    for (let i = 0; i < o.h.length; i++) {
      tahmin[i] = karIkili(kar, o.h[i], o.egim[i], o.kuzeylik[i]) ? 1 : 0;
      maske[i] = o.oran[i] >= 0.5 ? 1 : 0;
    }
    const r = iou(tahmin, maske);
    ekle({ ad: 'kar kuralının WorldCover 70 maskesine IoU\'su (zirve 8 × 8 km, yeniden hesap)', gecti: r.iou >= 0.5, deger: { iou: Math.round(r.iou * 1000) / 1000, kesisim: r.kesisim, birlesim: r.birlesim }, esik: 0.5 });
    // duyarlılık: örnekleme (10 m) ve parametre oynamaları; hepsi ≥ 0,5 olmalı (IoU tavanı WorldCover 70 maskesinin
    // zirvedeki parçalılığından: dört parametreli kural ailesinin bu veride en iyisi ≈ 0,54)
    const v10 = await karVerisiTopla(wc.raster, dem.map((d) => d.raster), 10, 2);
    const kume = (veri: typeof o, k: KarKurali) => {
      const t = new Uint8Array(veri.h.length), m = new Uint8Array(veri.h.length);
      for (let i = 0; i < veri.h.length; i++) {
        t[i] = karIkili(k, veri.h[i], veri.egim[i], veri.kuzeylik[i]) ? 1 : 0;
        m[i] = veri.oran[i] >= 0.5 ? 1 : 0;
      }
      return Math.round(iou(t, m).iou * 1000) / 1000;
    };
    const oynama: Record<string, number> = { '10 m örnekleme': kume(v10.ornekler, kar) };
    for (const [ad, d] of [['altSinirM', 50], ['kuzeyFarkM', 50], ['enDikEgimDerece', 2.5]] as const) {
      for (const isaret of [-1, 1]) oynama[`${ad} ${isaret > 0 ? '+' : '−'}${d}`] = kume(o, { ...kar, [ad]: kar[ad] + isaret * d });
    }
    const enKucuk = Math.min(...Object.values(oynama));
    ekle({ ad: 'kar kuralı IoU duyarlılığı (10 m örnekleme; altSınır ±50 m, kuzeyFark ±50 m, enDikEğim ±2,5°)', gecti: enKucuk >= 0.5, deger: { enKucuk, oynama }, esik: 'hepsi ≥ 0,5' });
  }
}

async function renkDenetle(): Promise<void> {
  const liste = jsonOku<KatmanListesi>(path.join(KATMAN_KLASORU.renk, 'liste.json'));
  const p = liste.uretim.parametre as { ton?: { siyah?: number; beyaz?: number; egri?: string } } | undefined;
  const tonTamam = !!p?.ton && typeof p.ton.siyah === 'number' && typeof p.ton.beyaz === 'number' && p.ton.egri === 'srgb';
  ekle({ ad: 'ton eşleme parametreleri renk/liste.json\'da tek takım', gecti: tonTamam, deger: p?.ton ? { siyah: p.ton.siyah, beyaz: p.ton.beyaz, egri: p.ton.egri } : null });
  let bicimHatasi = 0;
  const sonuc: Record<string, { cift: number; ortalama: number; enBuyuk: number }> = {};
  let enKotu = 0;
  for (const [zs, xy] of Object.entries(liste.karolar)) {
    const kume = new Set(xy.map(([x, y]) => `${x}/${y}`));
    const onb = new Map<string, Uint8Array>();
    const oku = async (x: number, y: number) => {
      const a = `${x}/${y}`;
      if (!onb.has(a)) {
        const yol = path.join(KATMAN_KLASORU.renk, zs, String(x), `${y}.webp`);
        const g = sharp(fs.readFileSync(yol));
        const meta = await g.metadata();
        if (meta.format !== 'webp' || meta.width !== RENK_BOYU || meta.height !== RENK_BOYU || meta.channels !== 3 || meta.hasAlpha) bicimHatasi++;
        onb.set(a, new Uint8Array(await g.removeAlpha().raw().toBuffer()));
      }
      return onb.get(a)!;
    };
    let cift = 0, toplam = 0, enBuyuk = 0;
    const B = RENK_BOYU;
    for (const [x, y] of xy) {
      const a = await oku(x, y);
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (!kume.has(`${x + dx}/${y + dy}`)) continue;
        const b = await oku(x + dx, y + dy);
        let fark = 0, n = 0;
        for (let s = 0; s < B; s++) {
          for (let d = 0; d < 4; d++) {
            // doğu komşu: A sütun 508+d ↔ B sütun d; kuzey komşu: A satır d ↔ B satır 508+d
            const ia = dx ? (508 + d) + s * B : s + d * B;
            const ib = dx ? d + s * B : s + (508 + d) * B;
            for (let c = 0; c < 3; c++) { fark += Math.abs(a[ia * 3 + c] - b[ib * 3 + c]); n++; }
          }
        }
        const mae = fark / n;
        cift++;
        toplam += mae;
        enBuyuk = Math.max(enBuyuk, mae);
      }
    }
    sonuc[zs] = { cift, ortalama: Math.round((toplam / Math.max(1, cift)) * 1000) / 1000, enBuyuk: Math.round(enBuyuk * 1000) / 1000 };
    enKotu = Math.max(enKotu, enBuyuk);
  }
  ekle({ ad: 'renk karoları 512 × 512 WebP, yalnız RGB', gecti: bicimHatasi === 0, deger: { bicimHatasi, karo: Object.values(liste.karolar).reduce((t, l) => t + l.length, 0) } });
  ekle({ ad: 'komşu renk karolarının ortak önlük piksellerinde ortalama mutlak fark', gecti: enKotu <= SEAM_ESIGI, deger: sonuc, esik: `her komşu çift ≤ ${SEAM_ESIGI} düzey` });
}

async function dokuDenetle(): Promise<void> {
  const d = jsonOku<{ katmanlar: { ad: string; olcuM: number[]; sayfa: string; lisans: string; dosyalar: Record<string, Record<string, { yol?: string; sha256?: string; bayt?: number; url?: string }>> }[]; toplamBayt: Record<string, number> }>(path.join(KATMAN_KLASORU.doku, 'doku.json'));
  let eksik = 0, shaHatasi = 0, alanHatasi = 0;
  const toplam: Record<string, number> = { '512': 0, '1k': 0, '2k': 0 };
  for (const k of d.katmanlar) {
    if (!(k.olcuM?.length === 2 && k.olcuM.every((x) => x > 0)) || !k.sayfa?.startsWith('https://') || k.lisans !== 'CC0 1.0') alanHatasi++;
    for (const r of COZUNURLUKLER) {
      for (const h of HARITALAR) {
        const yol = path.join(KATMAN_KLASORU.doku, r, `${k.ad}_${h.ad}.jpg`);
        const kayit = k.dosyalar[r]?.[h.ad];
        if (!fs.existsSync(yol) || !kayit) { eksik++; continue; }
        const b = fs.readFileSync(yol);
        toplam[r] += b.byteLength;
        if (baytSha256(b) !== kayit.sha256) shaHatasi++;
        if (r !== '512') {
          const kaynak = k.dosyalar[r]?.[`${h.ad}Kaynak`];
          if (!kaynak?.url?.startsWith('https://') || !/^[0-9a-f]{64}$/.test(kaynak.sha256 ?? '')) alanHatasi++;
        }
      }
    }
  }
  ekle({ ad: 'doku/{512,1k,2k}/ altında 6 katman × diff, nor, arm', gecti: d.katmanlar.length === 6 && eksik === 0 && shaHatasi === 0, deger: { katman: d.katmanlar.length, eksik, shaHatasi } });
  ekle({ ad: 'doku.json: her katmanda ölçü (m), url, sha256, lisans CC0', gecti: alanHatasi === 0, deger: { alanHatasi, olculer: Object.fromEntries(d.katmanlar.map((k) => [k.ad, k.olcuM])) } });
  ekle({ ad: '1k doku takımının toplamı', gecti: toplam['1k'] <= DOKU_1K_SINIRI, deger: toplam, esik: `1k ≤ ${DOKU_1K_SINIRI} bayt` });
}

async function gokDenetle(): Promise<void> {
  const g = jsonOku<{
    dosyalar: Record<string, { dosya: string; sha256: string }>;
    gunes: { yukseklikDerece: number; azimutDerece: number; cozunurlukler: Record<string, { kaynakPiksel?: { x: number; y: number; parlaklik: number } }> };
    gunessiz?: { dosyalar: Record<string, { dosya: string; sha256: string; kalanEnParlak: number }>; maskeAciDerece: number };
    hedef: { ogleYuksekligiDerece: Record<string, number> };
  }>(path.join(KATMAN_KLASORU.gok, 'gok.json'));
  let hata = 0;
  for (const r of ['1k', '2k']) {
    const f = g.dosyalar[r];
    const yol = f ? path.join(KATMAN_KLASORU.gok, f.dosya) : '';
    if (!f || !f.dosya.endsWith('.hdr') || !fs.existsSync(yol) || baytSha256(fs.readFileSync(yol)) !== f.sha256) hata++;
  }
  ekle({ ad: 'gok/ altında 1k ve 2k .hdr', gecti: hata === 0, deger: { hata, dosyalar: Object.values(g.dosyalar).map((f) => f.dosya) } });
  const gn = g.gunes;
  const tamam = gn && gn.yukseklikDerece > 0 && gn.yukseklikDerece <= 90 && gn.azimutDerece >= 0 && gn.azimutDerece < 360 && !!gn.cozunurlukler?.['2k']?.kaynakPiksel;
  ekle({ ad: 'gok.json: güneşin azimut ve yüksekliği (derece) ve kaynak pikseli', gecti: !!tamam, deger: { yukseklikDerece: gn?.yukseklikDerece, azimutDerece: gn?.azimutDerece, kaynakPiksel: gn?.cozunurlukler?.['2k']?.kaynakPiksel } });
  // EK: yaz öğlesi, yüksek güneş (Haziran–Ağustos öğle yüksekliği aralığı ± 1°)
  const hedefler = Object.values(g.hedef?.ogleYuksekligiDerece ?? {});
  const alt = Math.min(...hedefler) - 1, ust = Math.max(...hedefler) + 1;
  ekle({ ad: 'gök: HDRI güneşi Doğubayazıt yaz öğlesi yüksekliğinde', gecti: hedefler.length > 0 && gn.yukseklikDerece >= alt && gn.yukseklikDerece <= ust, deger: { yukseklikDerece: gn.yukseklikDerece, hedef: g.hedef?.ogleYuksekligiDerece }, esik: `${Math.round(alt * 10) / 10}–${Math.round(ust * 10) / 10}°` });
  let gHata = 0;
  const tepe = gn?.cozunurlukler?.['2k']?.kaynakPiksel?.parlaklik ?? 0;
  for (const r of ['1k', '2k']) {
    const f = g.gunessiz?.dosyalar[r];
    const yol = f ? path.join(KATMAN_KLASORU.gok, f.dosya) : '';
    if (!f || !fs.existsSync(yol) || baytSha256(fs.readFileSync(yol)) !== f.sha256 || !(f.kalanEnParlak < 0.01 * tepe)) gHata++;
  }
  ekle({ ad: 'gök: güneşsiz sürüm (1k, 2k) var, güneş silinmiş (kalan en parlak < özgün güneşin %1\'i)', gecti: gHata === 0, deger: { hata: gHata, maskeAciDerece: g.gunessiz?.maskeAciDerece, kalan: Object.fromEntries(Object.entries(g.gunessiz?.dosyalar ?? {}).map(([r, f]) => [r, f.kalanEnParlak])), ozgunTepe: tepe } });
}

async function raporDenetle(): Promise<void> {
  const r = jsonOku<{ tepeBellekMB: number; renk?: { s2: { kullanilanBayt: number; agBayt: number } } }>(path.join(YUZEY_CIKTI, 'rapor.json'));
  ekle({ ad: 'npm run yuzey tepe bellek (maxRSS)', gecti: r.tepeBellekMB <= BELLEK_SINIRI_MB, deger: `${r.tepeBellekMB} MB`, esik: `≤ ${BELLEK_SINIRI_MB} MB` });
  if (r.renk) {
    ekle({ ad: 'S2 için kullanılan aralıkların toplamı (soğuk önbellekle inecek bayt)', gecti: r.renk.s2.kullanilanBayt < S2_SINIRI_BAYT, deger: { kullanilanMiB: Math.round(r.renk.s2.kullanilanBayt / 1048576 * 10) / 10, buCalistirmadaAgdanMiB: Math.round(r.renk.s2.agBayt / 1048576 * 10) / 10 }, esik: '< 300 MB' });
  }
}

async function belirleyicilikDenetle(onceki: string): Promise<void> {
  const a = jsonOku<Record<string, Record<string, string>>>(onceki);
  const b = await sha256Listesi(['renk', 'ortu', 'doku']);
  const farklar: string[] = [];
  for (const kat of ['renk', 'ortu', 'doku']) {
    const ka = a[kat] ?? {}, kb = b[kat] ?? {};
    for (const d of new Set([...Object.keys(ka), ...Object.keys(kb)])) if (ka[d] !== kb[d]) farklar.push(`${kat}/${d}`);
  }
  const say = ['renk', 'ortu', 'doku'].reduce((t, k) => t + Object.keys(b[k] ?? {}).length, 0);
  ekle({ ad: 'iki ardışık üretimde renk/**, ortu/**, doku/** sha256 listeleri aynı', gecti: farklar.length === 0 && say > 0, deger: { dosya: say, fark: farklar.slice(0, 20), farkSayisi: farklar.length } });
}

const a = argumanlar();
await guvenli('örtü', ortuDenetle);
await guvenli('renk', renkDenetle);
await guvenli('doku', dokuDenetle);
await guvenli('gök', gokDenetle);
await guvenli('rapor', raporDenetle);
const onceki = a.deger('onceki');
if (onceki) await guvenli('belirleyicilik', () => belirleyicilikDenetle(onceki));
const kalan = olcutler.filter((o) => !o.gecti);
jsonYaz(path.join(YUZEY_CIKTI, 'denetim.json'), { gecti: kalan.length === 0, olcutler });
console.log(kalan.length === 0 ? `denetle:yuzey: ${olcutler.length} ölçütün hepsi geçti` : `denetle:yuzey: ${kalan.length}/${olcutler.length} ölçüt kaldı`);
process.exit(kalan.length === 0 ? 0 : 1);
