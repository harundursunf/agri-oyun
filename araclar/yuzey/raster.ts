// Coğrafi (EPSG:4326) raster karolarını tek bir küresel piksel ızgarasında okuma ve örnekleme.
//
// S2 RGBNIR (1°, 12000 px/derece), WorldCover (3°, 12000 px/derece) ve GLO-30 DEM (1°, 3600 px/derece) aynı
// biçimde ele alınır: her ürünün piksel boyu (derece) ve köken türü (alan/nokta) vardır. Küresel piksel koordinatı:
//   fx = boylam / d − ofs,  fy = (90 − enlem) / d − ofs,   ofs = 0,5 (PixelIsArea) | 0 (PixelIsPoint)
// Tam sayı fx, fy bir pikselin MERKEZİDİR. PixelIsPoint (DEM) unutulursa her şey yarım piksel (≈ 15 m) kayar;
// köken türü dosyanın GTRasterTypeGeoKey alanından okunur.
//
// Pencere: küresel piksel aralığı [gx0, gx1) × [gy0, gy1). Pencere birden çok kaynak karodan doldurulur; karonun
// olmadığı yerde nodata kalır.

import type { GeoTIFF, GeoTIFFImage } from 'geotiff';

export interface KaroKaynagi {
  ad: string;
  tiff: GeoTIFF;
  /** overview düzeyi başına görüntü (0 = tam çözünürlük) */
  goruntuler: GeoTIFFImage[];
  /** tam çözünürlükte derece başına piksel */
  dereceBasinaPiksel: number;
  /** PixelIsPoint mi */
  nokta: boolean;
  /** tam çözünürlükteki sol üst pikselin küresel indisi */
  gx0: number;
  gy0: number;
  genislik: number;
  yukseklik: number;
}

export type Dizi = Uint8Array | Uint16Array | Int16Array | Float32Array | Float64Array;

export interface Pencere {
  /** küresel piksel aralığı (bu düzeyde) */
  gx0: number;
  gy0: number;
  genislik: number;
  yukseklik: number;
  /** derece başına piksel (bu düzeyde) */
  dbp: number;
  nokta: boolean;
  bantlar: Dizi[];
  /** pencerede hiçbir karonun kapsamadığı piksel sayısı */
  bos: number;
}

/** Sayıyı tam sayıya yakınsa ona oturtur (kayan nokta kalıntısı: 44.00000000001 · 12000) */
function tamla(x: number): number {
  const r = Math.round(x);
  return Math.abs(x - r) < 1e-6 ? r : x;
}

/** GeoTIFF'ten karo kaynağı kurar; köken türünü ve overview'ları okur. */
export async function karoKaynagiKur(ad: string, tiff: GeoTIFF): Promise<KaroKaynagi> {
  const ana = await tiff.getImage(0);
  const sayi = await tiff.getImageCount();
  const goruntuler: GeoTIFFImage[] = [ana];
  for (let i = 1; i < sayi; i++) {
    const g = await tiff.getImage(i);
    // maske görüntülerini (NewSubfileType bit 2) atla
    const fd = g.getFileDirectory();
    const tur = fd.hasTag('NewSubfileType') ? Number(fd.getValue('NewSubfileType')) : 0;
    if (tur & 4) continue;
    goruntuler.push(g);
  }
  const [ox, oy] = ana.getOrigin();
  const [rx, ry] = ana.getResolution();
  if (!(rx > 0 && ry < 0)) throw new Error(`${ad}: beklenmeyen çözünürlük ${rx}, ${ry}`);
  const dbp = tamla(1 / rx);
  if (Math.abs(1 / rx - dbp) > 1e-6 || Math.abs(1 / -ry - dbp) > 1e-6) throw new Error(`${ad}: kare olmayan ya da tam sayı olmayan piksel (${1 / rx}, ${-1 / ry})`);
  const anahtarlar = ana.getGeoKeys() as unknown as Record<string, number> | null;
  const nokta = anahtarlar?.GTRasterTypeGeoKey === 2;
  // köken (geotiff.js tiepoint'i olduğu gibi verir): alan türünde sol üst köşe, nokta türünde sol üst pikselin
  // merkezi. İki durumda da sol üst pikselin küresel indisi köken·dbp'dir; fark pikselX/pikselY'deki 0,5'tedir.
  const gx0 = tamla(ox * dbp);
  const gy0 = tamla((90 - oy) * dbp);
  if (!Number.isInteger(gx0) || !Number.isInteger(gy0)) throw new Error(`${ad}: köken piksel ızgarasına oturmuyor (${ox}, ${oy})`);
  return { ad, tiff, goruntuler, dereceBasinaPiksel: dbp, nokta, gx0, gy0, genislik: ana.getWidth(), yukseklik: ana.getHeight() };
}

/** Düzey L görüntüsünün ölçek katsayısı (tam çözünürlük genişliği / düzey genişliği) */
export function duzeyKatsayisi(k: KaroKaynagi, duzey: number): number {
  const g = k.goruntuler[duzey];
  const f = k.genislik / g.getWidth();
  const r = Math.round(f);
  if (Math.abs(f - r) > 1e-9) throw new Error(`${k.ad}: overview ${duzey} tam sayı katsayılı değil (${f})`);
  return r;
}

/** Coğrafi konumun bu düzeydeki sürekli küresel piksel koordinatı (tam sayı = piksel merkezi) */
export function pikselX(boylam: number, dbp: number, nokta: boolean): number {
  return boylam * dbp - (nokta ? 0 : 0.5);
}
export function pikselY(enlem: number, dbp: number, nokta: boolean): number {
  return (90 - enlem) * dbp - (nokta ? 0 : 0.5);
}

/** Coğrafi kutuyu (boylam/enlem) bu düzeyde kaplayan piksel aralığı, payla */
export function kutuPikselAraligi(bMin: number, eMin: number, bMax: number, eMax: number, dbp: number, nokta: boolean, pay: number) {
  return {
    gx0: Math.floor(pikselX(bMin, dbp, nokta)) - pay,
    gx1: Math.ceil(pikselX(bMax, dbp, nokta)) + 1 + pay,
    gy0: Math.floor(pikselY(eMax, dbp, nokta)) - pay,
    gy1: Math.ceil(pikselY(eMin, dbp, nokta)) + 1 + pay,
  };
}

type DiziKurucu = new (n: number) => Dizi;

/**
 * Birden çok karodan pencere okur (aynı düzey katsayısında). bantlar: okunacak bant indisleri.
 * Karoların kapsamadığı pikseller 'bosDeger' ile dolar. Nokta türü karoların paylaşılan kenar sütunları aynı
 * küresel indise düşer; sonradan yazılan karo öncekini ezer (değerler zaten aynı).
 */
export async function pencereOku(
  karolar: readonly KaroKaynagi[], katsayi: number, araligi: { gx0: number; gx1: number; gy0: number; gy1: number },
  bantlar: number[], kurucu: DiziKurucu, bosDeger = 0,
): Promise<Pencere> {
  const genislik = araligi.gx1 - araligi.gx0;
  const yukseklik = araligi.gy1 - araligi.gy0;
  const cikti = bantlar.map(() => {
    const d = new kurucu(genislik * yukseklik);
    if (bosDeger !== 0) d.fill(bosDeger);
    return d;
  });
  const kaplandi = new Uint8Array(genislik * yukseklik);
  let dbp = 0;
  let nokta = false;
  for (const k of karolar) {
    const duzey = k.goruntuler.findIndex((_g, i) => duzeyKatsayisi(k, i) === katsayi);
    if (duzey < 0) throw new Error(`${k.ad}: ${katsayi} katsayılı overview yok`);
    const g = k.goruntuler[duzey];
    dbp = k.dereceBasinaPiksel / katsayi;
    nokta = k.nokta;
    if (k.nokta && katsayi !== 1) throw new Error('nokta türü karoda overview desteklenmiyor');
    const kx0 = k.gx0 / katsayi;
    const ky0 = k.gy0 / katsayi;
    const x0 = Math.max(araligi.gx0, kx0);
    const y0 = Math.max(araligi.gy0, ky0);
    const x1 = Math.min(araligi.gx1, kx0 + g.getWidth());
    const y1 = Math.min(araligi.gy1, ky0 + g.getHeight());
    if (x1 <= x0 || y1 <= y0) continue;
    const okunan = (await g.readRasters({ window: [x0 - kx0, y0 - ky0, x1 - kx0, y1 - ky0], samples: bantlar })) as unknown as Dizi[];
    const w = x1 - x0;
    for (let b = 0; b < bantlar.length; b++) {
      const kaynak = okunan[b];
      const hedef = cikti[b];
      for (let y = y0; y < y1; y++) {
        const ks = (y - y0) * w;
        const hs = (y - araligi.gy0) * genislik + (x0 - araligi.gx0);
        hedef.set(kaynak.subarray(ks, ks + w) as never, hs);
      }
    }
    for (let y = y0; y < y1; y++) kaplandi.fill(1, (y - araligi.gy0) * genislik + (x0 - araligi.gx0), (y - araligi.gy0) * genislik + (x1 - araligi.gx0));
  }
  let bos = 0;
  for (let i = 0; i < kaplandi.length; i++) if (!kaplandi[i]) bos++;
  return { gx0: araligi.gx0, gy0: araligi.gy0, genislik, yukseklik, dbp, nokta, bantlar: cikti, bos };
}

/** Pencerede bilineer örnek; fx, fy küresel piksel koordinatı. Pencere dışına kenetlenir. */
export function bilineer(p: Pencere, bant: number, fx: number, fy: number): number {
  const d = p.bantlar[bant];
  let x = fx - p.gx0;
  let y = fy - p.gy0;
  if (x < 0) x = 0;
  else if (x > p.genislik - 1) x = p.genislik - 1;
  if (y < 0) y = 0;
  else if (y > p.yukseklik - 1) y = p.yukseklik - 1;
  const x0 = Math.min(Math.floor(x), p.genislik - 2 < 0 ? 0 : p.genislik - 2);
  const y0 = Math.min(Math.floor(y), p.yukseklik - 2 < 0 ? 0 : p.yukseklik - 2);
  const u = x - x0;
  const v = y - y0;
  const i = y0 * p.genislik + x0;
  const x1 = p.genislik > 1 ? 1 : 0;
  const y1 = p.yukseklik > 1 ? p.genislik : 0;
  return (d[i] * (1 - u) + d[i + x1] * u) * (1 - v) + (d[i + y1] * (1 - u) + d[i + y1 + x1] * u) * v;
}

/** En yakın piksel indisi (pencere içinde); dışarıdaysa −1 */
export function enYakinIndis(p: Pencere, fx: number, fy: number): number {
  const x = Math.round(fx) - p.gx0;
  const y = Math.round(fy) - p.gy0;
  if (x < 0 || y < 0 || x >= p.genislik || y >= p.yukseklik) return -1;
  return y * p.genislik + x;
}
