// Detay dokuları (MIMARI.md §5.5 adım 4): Poly Haven (CC0) dokuları, araclar/veri/doku-secimi.json'daki 6 katman.
//
// - API'den (benzersiz kullanıcı aracıyla, kişisel bilgi yok) varlık bilgisi ve dosya listesi alınır; yanıtlar
//   önbelleğe yazılır. Fiziksel ölçü 'dimensions' alanından (mm → m).
// - 1k ve 2k JPG'ler (diff, nor_gl, arm) indirilir; md5 API'den, sha256 (varsa) kaynaklar.json 'polyhaven.sabitler'den
//   doğrulanır.
// - Çıktılar sharp (mozjpeg) ile YENİDEN KODLANIR: 1k takımı ilk girişte inecek veri bütçesine (≤ 12 MB, MIMARI.md §9)
//   sığsın diye. 2k ve 1k kendi asıllarından, 512 1k aslından küçültülür. Normal ve ARM verisi renk değil veridir:
//   ICC profili yok sayılır, renk altörneklemesi yapılmaz (4:4:4).
// - doku.json: katman başına ölçü (m), kaynak URL, asıl dosyaların ve çıktıların sha256'sı, lisans, diff'in doğrusal
//   ortalama rengi (arazi malzemesinde 'detay × makro / detayOrtalaması', MIMARI.md §6.5).

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ONBELLEK } from '../yollar.ts';
import { baytSha256, dosyaYaz, gunluk, jsonOku, KATMAN_KLASORU, DOKU_SECIMI, type Kaynaklar, type PolyHavenSabiti } from './arac.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';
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
  for (const kat of [...secim.katmanlar].sort((a, b) => a.indis - b.indis)) {
    const bilgi = await jsonGetir<ApiBilgisi>(`${api}/info/${kat.varlik}`, path.join(apiDizin, `${kat.varlik}.info.json`));
    const dosyalar = await jsonGetir<ApiDosyalari>(`${api}/files/${kat.varlik}`, path.join(apiDizin, `${kat.varlik}.files.json`));
    if (!bilgi.dimensions) throw new Error(`${kat.varlik}: API'de dimensions yok`);
    const olcuM = bilgi.dimensions.map((mm) => Math.round(mm) / 1000) as [number, number];
    const dosyaKaydi: Record<string, Record<string, unknown>> = {};
    const ortalama: Record<string, [number, number, number]> = {};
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
      for (const r of COZUNURLUKLER) {
        const b = r === '512' ? await kodla(asillar['1k'], h, 512) : await kodla(asillar[r], h, null);
        const goreli = `${r}/${kat.ad}_${h.ad}.jpg`;
        dosyaYaz(path.join(cikti, goreli), b);
        toplamBayt[r] += b.byteLength;
        const meta = await sharp(b).metadata();
        (dosyaKaydi[r] ??= {})[h.ad] = { yol: goreli, bayt: b.byteLength, sha256: baytSha256(b), boyut: [meta.width, meta.height] };
        if (h.ad === 'diff') ortalama[r] = await dogrusalOrtalama(b);
      }
    }
    gunluk(`doku ${kat.indis} ${kat.ad}: ${kat.varlik}, ${olcuM.join(' × ')} m`);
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
      dosyalar: dosyaKaydi,
    });
  }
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
