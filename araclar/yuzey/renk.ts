// Renk karoları (MIMARI.md §5.5 adım 1): S2 RGBNIR 2021 kompozitinden 512 × 512 WebP, yalnız RGB, her yanda 2 piksel
// önlük; iç 508 piksel karoyu kaplar.
//
// Piksel geometrisi (renk/liste.json 'piksel' alanı aynı metni taşır): z seviyesinde piksel boyu p = kenar(z) / 508.
//   p sütunlu, r satırlı pikselin (r = 0 en üst, kuzey) merkezi:
//     E = karoKoseE + (p − 2 + 0,5) · piksel,   N = karoKoseN + kenar − (r − 2 + 0,5) · piksel
//   Bir UTM noktasının doku koordinatı (u sağa, v aşağı, 0–1):
//     u = (2 + (E − karoKoseE) / piksel) / 512,   v = (2 + (karoKoseN + kenar − N) / piksel) / 512
// Komşu karoların piksel ızgaraları aynıdır: A'nın 508–511. sütunları B'nin 0–3. sütunlarıyla aynı yerdedir.
//
// Örnekleme: her çıktı pikseli k × k alt noktada S2'den bilineer örneklenip ortalanır (aşağı örnekleme süzgeci).
// Uzak seviyeler S2'nin COG overview'larından okunur. Nodata (0) değen alt örnek atlanır; hiç geçerli alt örneği
// olmayan piksel en yakın geçerli pikselin değerini alır (S2 karosu açılamazsa da aynı yol).

import { IZGARA, type KaroAdresi } from '../../ortak/sozlesme.ts';
import { kenar } from '../../ortak/izgara.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { dagRengi, bakiVeEgim, demPencereleri, demYuksekligi, s2Bilineer, type DagTablosu } from './dag.ts';
import { enYakinIndis, kutuPikselAraligi, pencereOku, pikselX, pikselY, type KaroKaynagi, type Pencere } from './raster.ts';
import { tonla, type TonParametreleri } from './ton.ts';

export const RENK_BOYU = 512;
export const RENK_ONLUK = 2;
export const RENK_IC = RENK_BOYU - 2 * RENK_ONLUK;

export function renkPikselBoyu(z: number): number {
  return kenar(z) / RENK_IC;
}

export interface RenkSeviyesi {
  z: number;
  /** S2 overview katsayısı (1 = tam çözünürlük 10 m) */
  katsayi: number;
  /** piksel başına alt örnek (kenar başına) */
  altOrnek: number;
  kapsam: string;
  karolar: KaroAdresi[];
}

/**
 * S2 overview katsayısı: S2 pikselinin (enlem yönünde ≈ 9,26 m × katsayı) çıktı pikselinin 1/1,5'ini geçmediği en
 * büyük 2'nin kuvveti. z=5 (15,1 m) → 1, z=4 (30,2 m) → 2, z=3 (60,5 m) → 4.
 */
export function s2Katsayisi(z: number, s2DereceBasinaPiksel: number): number {
  const s2m = 111_320 / s2DereceBasinaPiksel;
  let f = 1;
  while (s2m * f * 2 <= renkPikselBoyu(z) / 1.5) f *= 2;
  return f;
}

export interface RenkKaynaklari {
  s2: readonly KaroKaynagi[];
  wc: KaroKaynagi | null;
  dem: readonly KaroKaynagi[];
  dag: DagTablosu | null;
  ton: TonParametreleri;
}

export interface RenkKarosuSonucu {
  rgb: Uint8Array;
  /** düzeltme öncesi ham ortalama (yalnız tanı için; tonlanmış değil) */
  gecersiz: number;
  dagDuzeltilen: number;
  doymus: number;
}

/** Bir renk karosu: 512 × 512 × 3 u8 (satır 0 kuzey) */
export async function renkKarosuUret(a: Readonly<KaroAdresi>, sev: Readonly<RenkSeviyesi>, k: Readonly<RenkKaynaklari>): Promise<RenkKarosuSonucu> {
  const B = RENK_BOYU;
  const px = renkPikselBoyu(a.z);
  const kenarM = kenar(a.z);
  const koseE = IZGARA.kokE + a.x * kenarM;
  const koseN = IZGARA.kokN + a.y * kenarM;
  // (fi, fj) = (p, 511 − r): fi doğuya, fj kuzeye
  const cog = new CografiIzgara(koseE - 1.5 * px, koseN - 1.5 * px, px, B, B, 16);
  const geo = utmKutusuCografi(koseE - 3 * px, koseN - 3 * px, koseE + kenarM + 3 * px, koseN + kenarM + 3 * px);
  const dbp = k.s2[0].dereceBasinaPiksel / sev.katsayi;
  const s2 = k.s2.length
    ? await pencereOku(k.s2, sev.katsayi, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, dbp, false, 3), [0, 1, 2], Uint16Array)
    : null;

  const ham = new Float32Array(B * B * 3);
  const gecerli = new Uint8Array(B * B);
  const t = new Float64Array(2);
  const rgb = new Float64Array(3);
  const n = sev.altOrnek;
  for (let r = 0; r < B; r++) {
    const fjMerkez = B - 1 - r;
    for (let p = 0; p < B; p++) {
      let sr = 0, sg = 0, sb = 0, say = 0;
      if (s2) {
        for (let bb = 0; bb < n; bb++) {
          const fj = fjMerkez + (bb + 0.5) / n - 0.5;
          for (let aa = 0; aa < n; aa++) {
            const fi = p + (aa + 0.5) / n - 0.5;
            cog.cografi(fi, fj, t);
            if (s2Bilineer(s2, pikselX(t[1], dbp, false), pikselY(t[0], dbp, false), rgb)) {
              sr += rgb[0]; sg += rgb[1]; sb += rgb[2]; say++;
            }
          }
        }
      }
      const o = p + r * B;
      if (say > 0) {
        ham[o * 3] = sr / say;
        ham[o * 3 + 1] = sg / say;
        ham[o * 3 + 2] = sb / say;
        gecerli[o] = 1;
      }
    }
  }

  // dağ düzeltmesi
  let dagDuzeltilen = 0;
  let doymus = 0;
  if (k.dag && k.wc) {
    const esik = k.dag.doymaEsigi;
    const adaylar: number[] = [];
    for (let o = 0; o < B * B; o++) {
      if (gecerli[o] && Math.min(ham[o * 3], ham[o * 3 + 1], ham[o * 3 + 2]) >= esik) adaylar.push(o);
    }
    doymus = adaylar.length;
    if (adaylar.length) {
      const wcp = await pencereOku([k.wc], 1, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, k.wc.dereceBasinaPiksel, false, 2), [0], Uint8Array);
      const demp: Pencere[] = await demPencereleri(k.dem, geo);
      if (demp.length) {
        const hAt = (fi: number, fj: number) => {
          cog.cografi(fi, fj, t);
          return demYuksekligi(demp, t[0], t[1]);
        };
        for (const o of adaylar) {
          const p = o % B;
          const fj = B - 1 - Math.floor(o / B);
          cog.cografi(p, fj, t);
          const ix = enYakinIndis(wcp, pikselX(t[1], wcp.dbp, false), pikselY(t[0], wcp.dbp, false));
          if (ix < 0 || !k.dag.siniflar.includes((wcp.bantlar[0] as Uint8Array)[ix])) continue;
          const h = hAt(p, fj);
          if (!(h >= k.dag.hReferansM)) continue;
          const dE = (hAt(p + 1, fj) - hAt(p - 1, fj)) / (2 * px);
          const dN = (hAt(p, fj + 1) - hAt(p, fj - 1)) / (2 * px);
          if (!Number.isFinite(dE) || !Number.isFinite(dN)) continue;
          const be = bakiVeEgim(dE, dN);
          const c = dagRengi(k.dag, be.baki, be.egim);
          ham[o * 3] = c[0];
          ham[o * 3 + 1] = c[1];
          ham[o * 3 + 2] = c[2];
          dagDuzeltilen++;
        }
      }
    }
  }

  const gecersiz = enYakinlaDoldur(ham, gecerli, B, B);
  const cikti = new Uint8Array(B * B * 3);
  for (let i = 0; i < cikti.length; i++) cikti[i] = tonla(ham[i], k.ton);
  return { rgb: cikti, gecersiz, dagDuzeltilen, doymus };
}

/**
 * Geçersiz pikselleri en yakın geçerli pikselin değeriyle doldurur (çok kaynaklı genişlik öncelikli arama,
 * 4 komşuluk; eşitlikte tarama sırası). Geçersiz piksel sayısını döner; hiç geçerli yoksa hepsi 0 kalır.
 */
export function enYakinlaDoldur(ham: Float32Array, gecerli: Uint8Array, w: number, h: number): number {
  let gecersiz = 0;
  const kuyruk = new Int32Array(w * h);
  let bas = 0, son = 0;
  const kaynak = new Int32Array(w * h).fill(-1);
  for (let o = 0; o < w * h; o++) {
    if (gecerli[o]) { kuyruk[son++] = o; kaynak[o] = o; } else gecersiz++;
  }
  if (gecersiz === 0 || son === 0) return gecersiz;
  while (bas < son) {
    const o = kuyruk[bas++];
    const x = o % w, y = (o - x) / w;
    const komsu = [x > 0 ? o - 1 : -1, x < w - 1 ? o + 1 : -1, y > 0 ? o - w : -1, y < h - 1 ? o + w : -1];
    for (const q of komsu) {
      if (q < 0 || kaynak[q] >= 0) continue;
      kaynak[q] = kaynak[o];
      kuyruk[son++] = q;
    }
  }
  for (let o = 0; o < w * h; o++) {
    if (gecerli[o]) continue;
    const s = kaynak[o];
    ham[o * 3] = ham[s * 3];
    ham[o * 3 + 1] = ham[s * 3 + 1];
    ham[o * 3 + 2] = ham[s * 3 + 2];
  }
  return gecersiz;
}
