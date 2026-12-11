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
//
// Dağ düzeltmesi (dag.ts): izinli bölgeye değen karo her yanda dagPayi piksel payla hesaplanır; düzeltme komşu
// pikselleri (genişletme, kenar yumuşatma, yerel ayrıntı ortalaması) payda görür, sonra iç 512² kesilir. Böylece komşu
// karoların ortak pikselleri aynı sonucu alır.

import { IZGARA, type KaroAdresi } from '../../ortak/sozlesme.ts';
import { kenar } from '../../ortak/izgara.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { dagDuzeltmesiUygula, dagIzniVar, dagPayi, s2Bilineer, type DagIzgarasi, type DagTablosu } from './dag.ts';
import { kutuPikselAraligi, pencereOku, pikselX, pikselY, type KaroKaynagi } from './raster.ts';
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
 * Seviye başına S2 overview katsayısı (S2 pikseli enlem yönünde ≈ 9,26 m × katsayı):
 *   z=5 (15,1 m) → 1 (9,3 m kaynak; oynanabilir alan, en yakın plan, aşağı örnekleme)
 *   z=4 (30,2 m) → 2 (18,6 m kaynak; Ağrı Dağı 25 km'den bu seviyeyle görünür, aşağı örnekleme)
 *   z=3 (60,5 m) → 8 (74,2 m kaynak, hafif büyütme). 4 (37 m) olsaydı z=3 tek başına ≈ 113 MB S2 okuyordu ve toplam
 *   300 MB bütçesini aşıyordu (ilk üretim: 351 MB). z=3 yalnız ufuk halkasında (saraydan 56–66 km, sis altında)
 *   ve LOD köklerinde kullanılır.
 */
export const S2_KATSAYILARI: Readonly<Record<number, number>> = { 3: 8, 4: 2, 5: 1 };
export function s2Katsayisi(z: number): number {
  const f = S2_KATSAYILARI[z];
  if (!f) throw new Error(`renk z=${z} için S2 katsayısı yok`);
  return f;
}

export interface RenkKaynaklari {
  s2: readonly KaroKaynagi[];
  dag: DagTablosu | null;
  dagIzgara: DagIzgarasi | null;
  ton: TonParametreleri;
}

export interface RenkKarosuSonucu {
  rgb: Uint8Array;
  gecersiz: number;
  /** dağ düzeltmesi ağırlığı > 0,5 olan piksel (iç 512², pay hariç) */
  dagDuzeltilen: number;
  /** kar maskesi > 0,5 olan piksel (pay dahil hesap bölgesi) */
  dagKarli: number;
  /** hesap payı (piksel; 0 = karo dağ düzeltmesi bölgesinin dışında) */
  dagPayi: number;
}

/** Bir renk karosu: 512 × 512 × 3 u8 (satır 0 kuzey) */
export async function renkKarosuUret(a: Readonly<KaroAdresi>, sev: Readonly<RenkSeviyesi>, k: Readonly<RenkKaynaklari>): Promise<RenkKarosuSonucu> {
  const B = RENK_BOYU;
  const px = renkPikselBoyu(a.z);
  const kenarM = kenar(a.z);
  const koseE = IZGARA.kokE + a.x * kenarM;
  const koseN = IZGARA.kokN + a.y * kenarM;
  // dağ düzeltmesi komşu pikselleri de kullandığı için karo her yanda M piksel payla hesaplanır (dag.ts B)
  let M = 0;
  if (k.dag && k.dagIzgara) {
    const m = dagPayi(k.dag, px);
    if (dagIzniVar(k.dagIzgara, koseE - (RENK_ONLUK + m) * px, koseN - (RENK_ONLUK + m) * px, koseE + kenarM + (RENK_ONLUK + m) * px, koseN + kenarM + (RENK_ONLUK + m) * px)) M = m;
  }
  const BW = B + 2 * M;
  // (fi, fj) = (p, BW − 1 − r) genişletilmiş ızgarada: fi doğuya, fj kuzeye
  const cog = new CografiIzgara(koseE - (M + 1.5) * px, koseN - (M + 1.5) * px, px, BW, BW, 16);
  const geo = utmKutusuCografi(koseE - (3 + M) * px, koseN - (3 + M) * px, koseE + kenarM + (3 + M) * px, koseN + kenarM + (3 + M) * px);
  const dbp = k.s2[0].dereceBasinaPiksel / sev.katsayi;
  const s2 = k.s2.length
    ? await pencereOku(k.s2, sev.katsayi, kutuPikselAraligi(geo.bMin, geo.enMin, geo.bMax, geo.enMax, dbp, false, 3), [0, 1, 2], Uint16Array)
    : null;

  const hamG = new Float32Array(BW * BW * 3);
  const gecerliG = new Uint8Array(BW * BW);
  const t = new Float64Array(2);
  const rgb = new Float64Array(3);
  const n = sev.altOrnek;
  for (let r = 0; r < BW; r++) {
    const fjMerkez = BW - 1 - r;
    for (let p = 0; p < BW; p++) {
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
      const o = p + r * BW;
      if (say > 0) {
        hamG[o * 3] = sr / say;
        hamG[o * 3 + 1] = sg / say;
        hamG[o * 3 + 2] = sb / say;
        gecerliG[o] = 1;
      }
    }
  }

  let dagDuzeltilen = 0, dagKarli = 0;
  if (M > 0 && k.dag && k.dagIzgara) {
    // genişletilmiş ızgaranın 0. sütun ve 0. satır merkezi (renk.ts başındaki piksel geometrisi, p − M ve r − M ile)
    const eSol = koseE + (-M - RENK_ONLUK + 0.5) * px;
    const nUst = koseN + kenarM - (-M - RENK_ONLUK + 0.5) * px;
    const s = dagDuzeltmesiUygula({ ham: hamG, gecerli: gecerliG, W: BW, H: BW, eSol, nUst, px, ic: { x0: M, y0: M, x1: M + B, y1: M + B } }, k.dag, k.dagIzgara);
    dagKarli = s.karli;
    dagDuzeltilen = s.duzeltilen;
  }
  // iç 512²'yi kes
  const ham = new Float32Array(B * B * 3);
  const gecerli = new Uint8Array(B * B);
  for (let r = 0; r < B; r++) {
    const kaynak = (r + M) * BW + M;
    ham.set(hamG.subarray(kaynak * 3, (kaynak + B) * 3), r * B * 3);
    gecerli.set(gecerliG.subarray(kaynak, kaynak + B), r * B);
  }
  const gecersiz = enYakinlaDoldur(ham, gecerli, B, B);
  const cikti = new Uint8Array(B * B * 3);
  for (let i = 0; i < cikti.length; i++) cikti[i] = tonla(ham[i], k.ton);
  return { rgb: cikti, gecersiz, dagDuzeltilen, dagKarli, dagPayi: M };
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
