// Ham veri erişimi: S2 RGBNIR (HTTP aralık istekleriyle), WorldCover haritası ve GLO-30 DEM (indirilip pencereyle).
// Hepsi kaynaklar.json'dan; URL kodda yazılmaz.

import path from 'node:path';
import { GeoTIFF, fromFile } from 'geotiff';
import { ONBELLEK } from '../yollar.ts';
import { gunluk, type Kaynaklar } from './arac.ts';
import { OnbellekliAralikKaynagi } from './aralik.ts';
import { kaynakHazirla } from './indir.ts';
import { karoKaynagiKur, type KaroKaynagi } from './raster.ts';
import type { CografiKutu } from './donusum.ts';

type GeotiffKaynagi = Parameters<typeof GeoTIFF.fromSource>[0];

export interface S2Girdisi {
  karo: string;
  url: string;
  kaynak: OnbellekliAralikKaynagi;
  raster: KaroKaynagi;
}

/** Karo adından ('N39E044') sol alt köşe (enlem, boylam) */
export function karoKosesi(ad: string): { enlem: number; boylam: number } {
  const m = /^([NS])(\d{2})([EW])(\d{3})$/.exec(ad);
  if (!m) throw new Error(`karo adı çözülemedi: ${ad}`);
  return { enlem: (m[1] === 'N' ? 1 : -1) * Number(m[2]), boylam: (m[3] === 'E' ? 1 : -1) * Number(m[4]) };
}

/** S2 karolarını açar (yalnız başlıklar; veri pencere pencere okunur). Açılamayan karo atlanır ve raporlanır. */
export async function s2Ac(k: Kaynaklar): Promise<{ girdiler: S2Girdisi[]; acilamayan: string[] }> {
  const girdiler: S2Girdisi[] = [];
  const acilamayan: string[] = [];
  for (const s of k.s2.karolar) {
    const kaynak = new OnbellekliAralikKaynagi(s.url, path.join(ONBELLEK, k.s2.onbellek, s.karo));
    try {
      const tiff = await GeoTIFF.fromSource(kaynak as unknown as GeotiffKaynagi);
      const raster = await karoKaynagiKur(`S2 ${s.karo}`, tiff);
      if (s.bayt !== undefined && kaynak.fileSize !== null && kaynak.fileSize !== s.bayt) {
        throw new Error(`S2 ${s.karo}: dosya ${kaynak.fileSize} bayt, kaynaklar.json ${s.bayt}`);
      }
      girdiler.push({ karo: s.karo, url: s.url, kaynak, raster });
    } catch (h) {
      gunluk(`S2 ${s.karo} açılamadı: ${(h as Error).message}`);
      acilamayan.push(s.karo);
    }
  }
  return { girdiler, acilamayan };
}

export interface DosyaGirdisi { ad: string; url: string; sha256: string; raster: KaroKaynagi }

export async function worldcoverAc(k: Kaynaklar): Promise<DosyaGirdisi> {
  const h = await kaynakHazirla(k.worldcover);
  const raster = await karoKaynagiKur('WorldCover', await fromFile(h.yol));
  return { ad: 'worldcover', url: k.worldcover.url, sha256: h.sha256, raster };
}

export async function demAc(k: Kaynaklar): Promise<DosyaGirdisi[]> {
  const l: DosyaGirdisi[] = [];
  for (const d of k.dem.karolar) {
    const h = await kaynakHazirla(d);
    const raster = await karoKaynagiKur(`DEM ${d.karo}`, await fromFile(h.yol));
    if (!raster.nokta) throw new Error(`DEM ${d.karo}: PixelIsPoint bekleniyordu`);
    l.push({ ad: d.karo, url: d.url, sha256: h.sha256, raster });
  }
  return l;
}

/** Karonun coğrafi kapsamı (tam çözünürlük piksel ızgarasından) */
export function karoKapsami(r: KaroKaynagi): CografiKutu {
  const d = 1 / r.dereceBasinaPiksel;
  const ofs = r.nokta ? 0 : 0.5;
  // piksel merkezlerinin kapsadığı alan, yarım piksel payla
  const bMin = (r.gx0 + ofs - 0.5) * d;
  const bMax = (r.gx0 + r.genislik - 1 + ofs + 0.5) * d;
  const enMax = 90 - (r.gy0 + ofs - 0.5) * d;
  const enMin = 90 - (r.gy0 + r.yukseklik - 1 + ofs + 0.5) * d;
  return { bMin, enMin, bMax, enMax };
}

/** Kutuyla kesişen karolar */
export function kesisenler<T extends { raster: KaroKaynagi }>(l: readonly T[], kutu: CografiKutu): T[] {
  return l.filter((g) => {
    const k = karoKapsami(g.raster);
    return k.bMax > kutu.bMin && k.bMin < kutu.bMax && k.enMax > kutu.enMin && k.enMin < kutu.enMax;
  });
}
