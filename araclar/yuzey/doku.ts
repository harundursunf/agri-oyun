// Detay dokuları (MIMARI.md §5.5 adım 4): Poly Haven (CC0) dokuları, araclar/veri/doku-secimi.json'daki 6 katman.
//
// - API'den (benzersiz kullanıcı aracıyla, kişisel bilgi yok) varlık bilgisi ve dosya listesi alınır; yanıtlar
//   önbelleğe yazılır. Fiziksel ölçü 'dimensions' alanından (mm → m).
// - 1k ve 2k JPG'ler (diff, nor_gl, arm) indirilir; md5 API'den, sha256 (varsa) kaynaklar.json 'polyhaven.sabitler'den
//   doğrulanır.
// - Çıktılar sharp (mozjpeg) ile YENİDEN KODLANIR: 1k takımı ilk girişte inecek veri bütçesine (≤ 12 MB, MIMARI.md §9)
//   sığsın diye. 2k ve 1k kendi asıllarından, 512 1k aslından küçültülür. Normal ve ARM verisi renk değil veridir:
//   ICC profili yok sayılır, renk altörneklemesi yapılmaz (4:4:4).
// - Koyu iz temizleme (yalnız KOYU_IZ.katmanlar; snow_02'de diff ve nor'da 2 m'de bir tekrarlanacak koyu kıvrık izler
//   var): diff parlaklığı kar tanesi dokusunu bastırmak için dikişsiz (sarmal) Gauss'la (σ = W·onSigmaOran) yumuşatılır;
//   bunun sarmal kapanışı (en büyük sonra en küçük süzgeç, yarıçap W·yaricapOran) ile farkı esik'i aşan pikseller iz sayılır; tek tük kar tanesi açmayla (en küçük sonra en büyük süzgeç) atılır, maske
//   izin nor'daki kabartısını da kapsayacak kadar genişletilir; diff, nor ve arm'da maskeli pikseller
//   çevreden itme-çekmeyle doldurulur (nor yeniden birim yapılır). Kenara değen izde dolgu yalnız iç komşulardan gelir.
// - doku.json: katman başına ölçü (m), kaynak URL, asıl dosyaların ve çıktıların sha256'sı, lisans, diff'in doğrusal
//   ortalama rengi (arazi malzemesinde 'detay × makro / detayOrtalaması', MIMARI.md §6.5).

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ONBELLEK } from '../yollar.ts';
import { baytSha256, dosyaYaz, gunluk, jsonOku, KATMAN_KLASORU, DOKU_SECIMI, YUZEY_CIKTI, type Kaynaklar, type PolyHavenSabiti } from './arac.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';
import { boyutla, panoYaz, type Pano } from './onizleme.ts';
import { itCek } from './suzgec.ts';
import { srgbCoz } from './ton.ts';

export interface DokuSecimiKatmani {
  indis: number;
  ad: string;
  ortu: string;
  varlik: string;
  gerekce: string;
  dayanak?: string[];
  alternatifler?: { varlik: string; neden: string }[];
}
export interface DokuSecimi { surum: 1; aciklama: string; katmanlar: DokuSecimiKatmani[]; [k: string]: unknown }

export const HARITALAR = [
  { ad: 'diff', api: 'Diffuse', veri: false },
  { ad: 'nor', api: 'nor_gl', veri: true },
  { ad: 'arm', api: 'arm', veri: true },
] as const;
export const COZUNURLUKLER = ['512', '1k', '2k'] as const;
export type Cozunurluk = (typeof COZUNURLUKLER)[number];

/** Yeniden kodlama ayarları (belirleyici: aynı sharp/mozjpeg sürümünde aynı baytlar) */
export const KODLAMA = {
  diff: { quality: 80, mozjpeg: true, chromaSubsampling: '4:2:0' },
  nor: { quality: 85, mozjpeg: true, chromaSubsampling: '4:4:4' },
  arm: { quality: 80, mozjpeg: true, chromaSubsampling: '4:4:4' },
} as const;

/** Koyu iz temizleme ayarları [seçim]: izler 2k'de ≈ 10–20 piksel genişliğinde (doku-pano gözlemi) */
export const KOYU_IZ = { katmanlar: ['kar'], onSigmaOran: 3 / 2048, yaricapOran: 16 / 2048, esik: 0.05, acmaOran: 2 / 2048, genisletOran: 20 / 2048 } as const;

interface ApiDosyasi { url: string; md5: string; size: number }
type ApiDosyalari = Record<string, Record<string, Record<string, ApiDosyasi>>>;
interface ApiBilgisi { name: string; dimensions?: [number, number]; authors?: Record<string, string>; categories?: string[]; tags?: string[] }

export interface DokuSonucu {
  json: unknown;
  toplamBayt: Record<Cozunurluk, number>;
  girdiler: { url: string; sha256: string; lisans: string }[];
  yeniSabitler: Record<string, PolyHavenSabiti>;
}

/** Diff görüntüsünün doğrusal ortalama rengi */
async function dogrusalOrtalama(jpg: Uint8Array): Promise<[number, number, number]> {
  const { data, info } = await sharp(jpg).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const t = [0, 0, 0];
  const lut = new Float64Array(256);
  for (let i = 0; i < 256; i++) lut[i] = srgbCoz(i / 255);
  for (let i = 0; i < data.length; i += info.channels) {
    t[0] += lut[data[i]];
    t[1] += lut[data[i + 1]];
    t[2] += lut[data[i + 2]];
  }
  const n = data.length / info.channels;
  return [t[0] / n, t[1] / n, t[2] / n].map((x) => Math.round(x * 10000) / 10000) as [number, number, number];
}

/** Sarmal (dikişsiz) en büyük ya da en küçük süzgeç, kare pencere 2r + 1 */
function sarmalSuzgec(d: Float32Array, w: number, h: number, r: number, enBuyuk: boolean): Float32Array {
  const sec = enBuyuk ? Math.max : Math.min;
  const ara = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = d[y * w + x];
      for (let k = -r; k <= r; k++) m = sec(m, d[y * w + ((x + k + w) % w)]);
      ara[y * w + x] = m;
    }
  }
  const c = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = ara[y * w + x];
      for (let k = -r; k <= r; k++) m = sec(m, ara[((y + k + h) % h) * w + x]);
      c[y * w + x] = m;
    }
  }
  return c;
}

/** Sarmal (dikişsiz) Gauss bulanıklığı */
function sarmalGauss(d: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.ceil(3 * sigma);
  const c = new Float64Array(2 * r + 1);
  let t = 0;
  for (let i = -r; i <= r; i++) t += c[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < c.length; i++) c[i] /= t;
  const ara = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = -r; k <= r; k++) v += c[k + r] * d[y * w + (((x + k) % w) + w) % w];
      ara[y * w + x] = v;
    }
  }
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = -r; k <= r; k++) v += c[k + r] * ara[((((y + k) % h) + h) % h) * w + x];
      o[y * w + x] = v;
    }
  }
  return o;
}

/** Diff'teki koyu izlerin maskesi (1 = iz) ve iz oranı */
export function koyuIzMaskesi(rgb: Uint8Array, w: number, h: number): { maske: Float32Array; oran: number } {
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2]) / 255;
  const Ly = sarmalGauss(L, w, h, Math.max(0.5, KOYU_IZ.onSigmaOran * w));
  const r = Math.max(1, Math.round(KOYU_IZ.yaricapOran * w));
  const kapanis = sarmalSuzgec(sarmalSuzgec(Ly, w, h, r, true), w, h, r, false);
  const m0 = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) m0[i] = kapanis[i] - Ly[i] > KOYU_IZ.esik ? 1 : 0;
  const ra = Math.max(1, Math.round(KOYU_IZ.acmaOran * w));
  const maske = sarmalSuzgec(sarmalSuzgec(m0, w, h, ra, false), w, h, ra + Math.max(1, Math.round(KOYU_IZ.genisletOran * w)), true);
  let say = 0;
  for (let i = 0; i < w * h; i++) say += maske[i];
  return { maske, oran: say / (w * h) };
}

/** Maskeli pikselleri çevreden doldurur; normal haritasında sonuç yeniden birim yapılır */
export function maskeyleDoldur(rgb: Uint8Array, maske: Float32Array, w: number, h: number, normal: boolean): Uint8Array {
  const ag = new Float32Array(w * h);
  const t = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  for (let i = 0; i < w * h; i++) {
    ag[i] = 1 - maske[i];
    for (let k = 0; k < 3; k++) t[k][i] = (normal ? rgb[i * 3 + k] / 127.5 - 1 : rgb[i * 3 + k]) * ag[i];
  }
  const d = itCek(t, ag, w, h, 0.5);
  const c = new Uint8Array(rgb);
  for (let i = 0; i < w * h; i++) {
    if (!maske[i]) continue;
    let v = [d[0][i], d[1][i], d[2][i]];
    if (normal) {
      const n = Math.hypot(v[0], v[1], v[2]) || 1;
      v = v.map((x) => ((x / n) + 1) * 127.5);
    }
    for (let k = 0; k < 3; k++) c[i * 3 + k] = Math.max(0, Math.min(255, Math.round(v[k])));
  }
  return c;
}

async function hamOku(asil: Uint8Array, harita: (typeof HARITALAR)[number]): Promise<{ rgb: Uint8Array; w: number; h: number }> {
  const { data, info } = await sharp(asil, { ignoreIcc: harita.veri, failOn: 'warning' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgb: new Uint8Array(data), w: info.width, h: info.height };
}

async function hamKodla(ham: { rgb: Uint8Array; w: number; h: number }, harita: (typeof HARITALAR)[number], boy: number | null): Promise<Uint8Array> {
  let s = sharp(ham.rgb, { raw: { width: ham.w, height: ham.h, channels: 3 } });
  if (boy !== null) s = s.resize(boy, boy, { kernel: 'lanczos3', fit: 'fill' });
  return new Uint8Array(await s.jpeg(KODLAMA[harita.ad]).toBuffer());
}

async function kodla(asil: Uint8Array, harita: (typeof HARITALAR)[number], boy: number | null): Promise<Uint8Array> {
  let s = sharp(asil, { ignoreIcc: harita.veri, failOn: 'warning' });
  if (boy !== null) s = s.resize(boy, boy, { kernel: 'lanczos3', fit: 'fill' });
  return new Uint8Array(await s.removeAlpha().jpeg(KODLAMA[harita.ad]).toBuffer());
}

export async function dokulariUret(k: Kaynaklar): Promise<DokuSonucu> {
  const secim = jsonOku<DokuSecimi>(DOKU_SECIMI);
  const api = k.polyhaven.api;
  const apiDizin = path.join(ONBELLEK, k.polyhaven.onbellek, 'api');
  const cikti = KATMAN_KLASORU.doku;
  const toplamBayt: Record<Cozunurluk, number> = { '512': 0, '1k': 0, '2k': 0 };
  const girdiler: { url: string; sha256: string; lisans: string }[] = [];
  const yeniSabitler: Record<string, PolyHavenSabiti> = {};
  const katmanlar: unknown[] = [];
  const temizlemePanolari: Pano[] = [];
  for (const kat of [...secim.katmanlar].sort((a, b) => a.indis - b.indis)) {
    const bilgi = await jsonGetir<ApiBilgisi>(`${api}/info/${kat.varlik}`, path.join(apiDizin, `${kat.varlik}.info.json`));
    const dosyalar = await jsonGetir<ApiDosyalari>(`${api}/files/${kat.varlik}`, path.join(apiDizin, `${kat.varlik}.files.json`));
    if (!bilgi.dimensions) throw new Error(`${kat.varlik}: API'de dimensions yok`);
    const olcuM = bilgi.dimensions.map((mm) => Math.round(mm) / 1000) as [number, number];
    const dosyaKaydi: Record<string, Record<string, unknown>> = {};
    const ortalama: Record<string, [number, number, number]> = {};
    const temizle = (KOYU_IZ.katmanlar as readonly string[]).includes(kat.ad);
    const maskeler: Partial<Record<'1k' | '2k', Float32Array>> = {};
    const izOrani: Record<string, number> = {};
    for (const h of HARITALAR) {
      const asillar: Record<'1k' | '2k', Uint8Array> = {} as Record<'1k' | '2k', Uint8Array>;
      for (const r of ['1k', '2k'] as const) {
        const f = dosyalar[h.api]?.[r]?.jpg;
        if (!f) throw new Error(`${kat.varlik}: ${h.api} ${r} jpg yok`);
        const hedef = path.join(ONBELLEK, k.polyhaven.onbellek, kat.varlik, path.basename(new URL(f.url).pathname));
        const sabit = k.polyhaven.sabitler[f.url];
        const s = await dosyaIndir(f.url, hedef, { bayt: f.size, md5: f.md5, sha256: sabit?.sha256 });
        if (!sabit) yeniSabitler[f.url] = { url: f.url, bayt: s.bayt, sha256: s.sha256 };
        asillar[r] = new Uint8Array(fs.readFileSync(hedef));
        girdiler.push({ url: f.url, sha256: s.sha256, lisans: k.polyhaven.lisans });
        (dosyaKaydi[r] ??= {})[`${h.ad}Kaynak`] = { url: f.url, bayt: s.bayt, sha256: s.sha256, md5: f.md5 };
      }
      const temiz: Partial<Record<'1k' | '2k', { rgb: Uint8Array; w: number; h: number }>> = {};
      if (temizle) {
        for (const r of ['1k', '2k'] as const) {
          const ham = await hamOku(asillar[r], h);
          if (h.ad === 'diff') {
            const m = koyuIzMaskesi(ham.rgb, ham.w, ham.h);
            maskeler[r] = m.maske;
            izOrani[r] = Math.round(m.oran * 10000) / 10000;
          }
          const maske = maskeler[r];
          if (!maske || maske.length !== ham.w * ham.h) throw new Error(`${kat.varlik} ${h.ad} ${r}: iz maskesi yok ya da boyutu farklı`);
          temiz[r] = { ...ham, rgb: maskeyleDoldur(ham.rgb, maske, ham.w, ham.h, h.ad === 'nor') };
          if (r === '1k' && h.ad !== 'arm') {
            temizlemePanolari.push({ rgb: await boyutla(ham.rgb, ham.w, ham.h, 512, 512), w: 512, h: 512, baslik: `${kat.varlik} ${h.ad} 1k: asıl` });
            temizlemePanolari.push({ rgb: await boyutla(temiz[r].rgb, ham.w, ham.h, 512, 512), w: 512, h: 512, baslik: `${h.ad}: koyu izler silinmiş` });
            if (h.ad === 'diff') {
              const mr = new Uint8Array(ham.w * ham.h * 3);
              for (let i = 0; i < ham.w * ham.h; i++) mr[i * 3] = mr[i * 3 + 1] = mr[i * 3 + 2] = maske[i] ? 255 : 0;
              temizlemePanolari.push({ rgb: await boyutla(mr, ham.w, ham.h, 512, 512), w: 512, h: 512, baslik: `iz maskesi (beyaz), oran ${izOrani[r]}` });
            }
          }
        }
      }
      for (const r of COZUNURLUKLER) {
        const kaynak = r === '512' ? '1k' : r;
        const t = temiz[kaynak];
        const b = t ? await hamKodla(t, h, r === '512' ? 512 : null) : r === '512' ? await kodla(asillar['1k'], h, 512) : await kodla(asillar[r], h, null);
        const goreli = `${r}/${kat.ad}_${h.ad}.jpg`;
        dosyaYaz(path.join(cikti, goreli), b);
        toplamBayt[r] += b.byteLength;
        const meta = await sharp(b).metadata();
        (dosyaKaydi[r] ??= {})[h.ad] = { yol: goreli, bayt: b.byteLength, sha256: baytSha256(b), boyut: [meta.width, meta.height] };
        if (h.ad === 'diff') ortalama[r] = await dogrusalOrtalama(b);
      }
    }
    gunluk(`doku ${kat.indis} ${kat.ad}: ${kat.varlik}, ${olcuM.join(' × ')} m${temizle ? `, koyu iz oranı ${JSON.stringify(izOrani)}` : ''}`);
    katmanlar.push({
      indis: kat.indis,
      ad: kat.ad,
      ortu: kat.ortu,
      varlik: kat.varlik,
      baslik: bilgi.name,
      sayfa: `https://polyhaven.com/a/${kat.varlik}`,
      lisans: k.polyhaven.lisans,
      yazarlar: Object.keys(bilgi.authors ?? {}),
      olcuM,
      ortalamaDogrusal: ortalama,
      ...(temizle ? { koyuIzTemizleme: { ...KOYU_IZ, izOrani, tanim: 'araclar/yuzey/doku.ts başındaki yorum' } } : {}),
      dosyalar: dosyaKaydi,
    });
  }
  if (temizlemePanolari.length) await panoYaz(path.join(YUZEY_CIKTI, 'doku-kar-temizleme.png'), temizlemePanolari, 3, 'Kar dokusu: koyu iz temizleme (1k; üstte diff, altta nor)');
  const json = {
    surum: 1,
    aciklama: 'Detay doku takımı (MIMARI.md §5.5 adım 4, §5.6). Katman sırası örtü/kural eşlemesidir; dosya adı {cozunurluk}/{katman}_{diff,nor,arm}.jpg. nor: OpenGL kuralı (Poly Haven nor_gl, +Y yukarı). arm: R ortam kapatması, G pürüzlülük, B metallik. olcuM: dokunun dünyada kapladığı kenar (m), Poly Haven dimensions (mm) / 1000. ortalamaDogrusal: diff\'in doğrusal (sRGB çözülmüş) ortalama rengi; arazi malzemesinde detay × makro / detayOrtalaması için. Seçim gerekçesi araclar/veri/doku-secimi.json.',
    lisans: { ad: k.polyhaven.lisans, atif: k.polyhaven.atif },
    kodlama: KODLAMA,
    katmanlar,
    toplamBayt,
  };
  return { json, toplamBayt, girdiler, yeniSabitler };
}
