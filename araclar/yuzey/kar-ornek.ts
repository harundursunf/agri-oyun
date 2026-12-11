// Kar kuralı kalibrasyonunun örnekleri: Ağrı Dağı zirvesinin 8 × 8 km çevresi, z=5 ızgarası (30 m).
// Yükseklik doğrudan GLO-30 DEM'den (bilineer; PixelIsPoint) okunur: P2'nin z=5 karoları da aynı DEM'in bu ızgaraya
// örneklenmiş hâlidir ve zirve çevresinde düzeltme yoktur; doğrudan okuma bu paketi P2 çıktısından bağımsız ve
// belirleyici tutar. WorldCover 70 oranı hücre başına 6 × 6 alt örnekle.

import { IZGARA } from '../../ortak/sozlesme.ts';
import { utmye } from '../../ortak/utm.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { demPencereleri, demYuksekligi } from './dag.ts';
import { egimVeKuzeylik, type KarOrnekleri } from './kar.ts';
import { siniflariOrnekle, type SeviyeIzgarasi } from './ortu.ts';
import type { KaroKaynagi } from './raster.ts';

/** Ağrı Dağı zirvesi: Wikidata Q72303, 39,701944 K / 44,298333 D (MIMARI.md Ek A.2; GLO-30 zirvesiyle aynı piksel) */
export const ZIRVE = { enlem: 39.701944, boylam: 44.298333, kaynak: 'Wikidata Q72303 (MIMARI.md Ek A.2)' };
export const KAR_KUTU_YARI_M = 4000;
export const KAR_ALT_ORNEK = 6;

export interface KarVerisi {
  iz: SeviyeIzgarasi;
  /** iç örnekler (kenar satır/sütun hariç), [i + j·(NI−2)] */
  ornekler: KarOrnekleri;
  ic: { NI: number; NJ: number };
  zirveUtm: { e: number; n: number };
  kutu: { eMin: number; nMin: number; eMax: number; nMax: number };
}

/** ar: örnek aralığı (m; üretimde 30), altOrnek: WorldCover oranı için kenar başına alt örnek (üretimde 6) */
export async function karVerisiTopla(wc: KaroKaynagi, dem: readonly KaroKaynagi[], ar = 30, altOrnek = KAR_ALT_ORNEK): Promise<KarVerisi> {
  const z = utmye(ZIRVE.enlem, ZIRVE.boylam);
  const kutu = { eMin: z.e - KAR_KUTU_YARI_M, nMin: z.n - KAR_KUTU_YARI_M, eMax: z.e + KAR_KUTU_YARI_M, nMax: z.n + KAR_KUTU_YARI_M };
  const I0 = Math.ceil((kutu.eMin - IZGARA.kokE) / ar);
  const J0 = Math.ceil((kutu.nMin - IZGARA.kokN) / ar);
  const NI = Math.floor((kutu.eMax - IZGARA.kokE) / ar) - I0 + 1;
  const NJ = Math.floor((kutu.nMax - IZGARA.kokN) / ar) - J0 + 1;
  const iz: SeviyeIzgarasi = { z: 5, aralik: ar, I0, J0, NI, NJ };
  const oran = (await siniflariOrnekle(iz, wc, altOrnek, 70)).oranlar[0];
  const cog = new CografiIzgara(IZGARA.kokE + I0 * ar, IZGARA.kokN + J0 * ar, ar, NI, NJ, 16);
  const geo = utmKutusuCografi(kutu.eMin - 2 * ar, kutu.nMin - 2 * ar, kutu.eMax + 2 * ar, kutu.nMax + 2 * ar);
  const demp = await demPencereleri(dem, geo);
  const h = new Float64Array(NI * NJ);
  const t = new Float64Array(2);
  for (let J = 0; J < NJ; J++) {
    for (let I = 0; I < NI; I++) {
      cog.cografi(I, J, t);
      h[I + J * NI] = demYuksekligi(demp, t[0], t[1]);
    }
  }
  const ni = NI - 2, nj = NJ - 2;
  const o: KarOrnekleri = { h: new Float64Array(ni * nj), egim: new Float64Array(ni * nj), kuzeylik: new Float64Array(ni * nj), oran: new Float64Array(ni * nj) };
  for (let j = 0; j < nj; j++) {
    for (let i = 0; i < ni; i++) {
      const k = i + 1 + (j + 1) * NI;
      const d = i + j * ni;
      const ek = egimVeKuzeylik((h[k + 1] - h[k - 1]) / (2 * ar), (h[k + NI] - h[k - NI]) / (2 * ar));
      o.h[d] = h[k];
      o.egim[d] = ek.egim;
      o.kuzeylik[d] = ek.kuzeylik;
      o.oran[d] = oran[k];
      if (!Number.isFinite(h[k])) throw new Error('kar: DEM kutuyu kaplamıyor');
    }
  }
  return { iz, ornekler: o, ic: { NI: ni, NJ: nj }, zirveUtm: { e: z.e, n: z.n }, kutu };
}
