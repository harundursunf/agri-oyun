// Çizim düğümünün ağı (MIMARI.md §6.5). Saf kod: işçide çalışır, Node'da test edilir.
//
// Düğüm z seviyesindeki karonun alanını `hucre` (dugumHucre: 32 ya da 64) hücreyle çizer:
//   - (hucre + 1)² ızgara köşesi, sıra [i + j·(hucre + 1)]; i doğuya, j kuzeye.
//   - Konumlar düğüm merkezine göre Float32: x = E − merkezE, y = h − tabanH, z = −(N − merkezN).
//   - Normaller bikübik yüzeyin türevinden (komşu düğümlerde ve LOD'lar arasında aynı noktada aynı normal).
//   - Etek halkası: dört kenarın köşeleri yeniden, derinliği 2 × köşe aralığı kadar aşağıda (çatlakları örter).
//   - İndis tamponu bütün düğümlerde paylaşılır; köşegen GB-KD (HUCRE_KOSEGENI).
//   - yukseklik: ızgara köşelerinin tabanH'ye göre yüksekliği, konum dizisindeki y ile birebir aynı Float32
//     değerler. z=10 düğümünde aynen CarpismaParcasi olur: görüntü ile fizik aynı köşeleri kullanır.

import { HUCRE_KOSEGENI, type CarpismaParcasi, type KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { karoAnahtari, karoKosesi, kenar } from '../../../../ortak/izgara.ts';
import type { YukseklikOrnegi } from './ornekle.ts';

/** (e, n) noktasında yükseklik ve türev yazar; nokta veri dışındaysa false. */
export type Ornekleyici = (e: number, n: number, cikti: YukseklikOrnegi) => boolean;

/** Düğümün köşe yükseklikleri: CarpismaParcasi ile aynı biçim (anahtar 'z/x/y') */
export type DugumYuzeyi = CarpismaParcasi;

export interface DugumAgi {
  adres: KaroAdresi;
  hucre: number;
  /** Düğüm merkezi (UTM) ve köşe yüksekliklerinin tabanı; float64 */
  merkezE: number; merkezN: number; tabanH: number;
  /** Köşe konumları, (köşe sayısı) × 3 */
  konum: Float32Array;
  /** Normaller, Int8 (−127..127 → −1..1), (köşe sayısı) × 3 */
  normal: Int8Array;
  /**
   * Yumuşak LOD geçişi (geomorph): her köşenin, bir üst (2 kat kaba) düğümün yüzeyindeki yüksekliği (konum.y ile aynı
   * taban). Çift indisli köşeler üst düğümle ortak: kendisi; tek indisliler komşu çift köşelerin ortalaması. Etek
   * köşeleri kaynak köşeninkinin etek kadar altı. Gölgelendirici uzaklığa göre konum.y’den buna kayar.
   */
  ebeveyn: Float32Array;
  /** Izgara köşelerinin yüzeyi (etek hariç); yukseklik[i + j·n] = konum[(i + j·n)·3 + 1] */
  yuzey: DugumYuzeyi;
  /** Izgara köşelerinin en küçük ve en büyük yüksekliği (UTM h) */
  hMin: number; hMax: number;
}

/** Izgara köşe sayısı: (hucre + 1)² */
export function izgaraKoseSayisi(hucre: number): number {
  return (hucre + 1) * (hucre + 1);
}

/** Etek köşe sayısı: dört kenar × (hucre + 1) */
export function etekKoseSayisi(hucre: number): number {
  return 4 * (hucre + 1);
}

export function koseSayisi(hucre: number): number {
  return izgaraKoseSayisi(hucre) + etekKoseSayisi(hucre);
}

/** Etek derinliği (m): 2 × köşe aralığı */
export function etekDerinligi(aralik: number): number {
  return 2 * aralik;
}

if (HUCRE_KOSEGENI !== 'GB-KD') throw new Error('agKur: köşegen GB-KD varsayıldı');

/**
 * Bütün düğümlerin paylaştığı indis dizisi (hucre başına bir kez kurulur). Üçgenler yukarıdan bakınca saat
 * yönünün tersi (three'nin ön yüzü): hücrede GB-GD-KD ve GB-KD-KB. Etek üçgenleri dışa bakar.
 */
export function paylasilanIndis(hucre: number): Uint16Array | Uint32Array {
  const k = hucre + 1;
  const ucgen = 2 * hucre * hucre + 4 * 2 * hucre;
  const dizi = koseSayisi(hucre) > 65_535 ? new Uint32Array(ucgen * 3) : new Uint16Array(ucgen * 3);
  let p = 0;
  for (let j = 0; j < hucre; j++) {
    for (let i = 0; i < hucre; i++) {
      const gb = i + j * k;
      const gd = gb + 1;
      const kb = gb + k;
      const kd = kb + 1;
      dizi[p++] = gb; dizi[p++] = gd; dizi[p++] = kd;
      dizi[p++] = gb; dizi[p++] = kd; dizi[p++] = kb;
    }
  }
  // Etek köşeleri: güney (j = 0), kuzey (j = hucre), batı (i = 0), doğu (i = hucre); her biri k köşe
  const etek = k * k;
  const guney = etek, kuzey = etek + k, bati = etek + 2 * k, dogu = etek + 3 * k;
  for (let s = 0; s < hucre; s++) {
    // Güney: kenar köşeleri A = s, B = s + 1 (doğuya); dışa (+z) bakar
    let a = s, b = s + 1, a2 = guney + s, b2 = guney + s + 1;
    dizi[p++] = a; dizi[p++] = a2; dizi[p++] = b2;
    dizi[p++] = a; dizi[p++] = b2; dizi[p++] = b;
    // Kuzey: (−z)
    a = s + hucre * k; b = a + 1; a2 = kuzey + s; b2 = kuzey + s + 1;
    dizi[p++] = a; dizi[p++] = b2; dizi[p++] = a2;
    dizi[p++] = a; dizi[p++] = b; dizi[p++] = b2;
    // Batı: A = s·k, B = (s + 1)·k (kuzeye); dışa (−x)
    a = s * k; b = a + k; a2 = bati + s; b2 = bati + s + 1;
    dizi[p++] = a; dizi[p++] = b2; dizi[p++] = a2;
    dizi[p++] = a; dizi[p++] = b; dizi[p++] = b2;
    // Doğu: (+x)
    a = s * k + hucre; b = a + k; a2 = dogu + s; b2 = dogu + s + 1;
    dizi[p++] = a; dizi[p++] = a2; dizi[p++] = b2;
    dizi[p++] = a; dizi[p++] = b2; dizi[p++] = b;
  }
  return dizi;
}

/** Etek köşesinin kaynağı olan ızgara köşesinin indisi; kenar sırası paylasilanIndis ile aynı */
export function etekKaynagi(hucre: number, etekSirasi: number): number {
  const k = hucre + 1;
  const kenarNo = Math.floor(etekSirasi / k);
  const s = etekSirasi % k;
  switch (kenarNo) {
    case 0: return s;                 // güney
    case 1: return s + hucre * k;     // kuzey
    case 2: return s * k;             // batı
    default: return s * k + hucre;    // doğu
  }
}

const ornek: YukseklikOrnegi = { h: 0, dE: 0, dN: 0 };

/**
 * Düğüm ağını kurar. ornekle her ızgara köşesinde çağrılır; false dönerse (veri yok) hata fırlatılır.
 */
export function dugumAgiKur(adres: Readonly<KaroAdresi>, hucre: number, ornekle: Ornekleyici): DugumAgi {
  const k = hucre + 1;
  const kn = kenar(adres.z);
  const aralik = kn / hucre;
  const kose = karoKosesi(adres);
  const merkezE = kose.e + kn / 2;
  const merkezN = kose.n + kn / 2;

  const izgara = k * k;
  const toplam = koseSayisi(hucre);
  const hHam = new Float64Array(izgara);
  const normal = new Int8Array(toplam * 3);
  let hMin = Infinity;
  let hMax = -Infinity;
  for (let j = 0; j < k; j++) {
    const n = kose.n + j * aralik;
    for (let i = 0; i < k; i++) {
      const e = kose.e + i * aralik;
      if (!ornekle(e, n, ornek)) throw new Error(`agKur: ${karoAnahtari(adres)} köşesi (${i}, ${j}) veri dışında`);
      const s = i + j * k;
      hHam[s] = ornek.h;
      if (ornek.h < hMin) hMin = ornek.h;
      if (ornek.h > hMax) hMax = ornek.h;
      // y = h(x, −z): normal ∝ (−∂h/∂E, 1, ∂h/∂N)
      const nx = -ornek.dE;
      const nz = ornek.dN;
      const u = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      normal[s * 3] = Math.round(nx * u * 127);
      normal[s * 3 + 1] = Math.round(u * 127);
      normal[s * 3 + 2] = Math.round(nz * u * 127);
    }
  }

  const tabanH = hMin;
  const yukseklik = new Float32Array(izgara);
  const konum = new Float32Array(toplam * 3);
  for (let j = 0; j < k; j++) {
    for (let i = 0; i < k; i++) {
      const s = i + j * k;
      const y = Math.fround(hHam[s] - tabanH);
      yukseklik[s] = y;
      konum[s * 3] = (i - hucre / 2) * aralik;
      konum[s * 3 + 1] = y;
      konum[s * 3 + 2] = -(j - hucre / 2) * aralik;
    }
  }
  const etek = etekDerinligi(aralik);
  for (let t = 0; t < 4 * k; t++) {
    const kaynak = etekKaynagi(hucre, t);
    const hedef = izgara + t;
    konum[hedef * 3] = konum[kaynak * 3];
    konum[hedef * 3 + 1] = konum[kaynak * 3 + 1] - etek;
    konum[hedef * 3 + 2] = konum[kaynak * 3 + 2];
    normal[hedef * 3] = normal[kaynak * 3];
    normal[hedef * 3 + 1] = normal[kaynak * 3 + 1];
    normal[hedef * 3 + 2] = normal[kaynak * 3 + 2];
  }

  const ebeveyn = ebeveynYuksekligi(yukseklik, hucre, etek);

  return {
    adres: { z: adres.z, x: adres.x, y: adres.y },
    hucre,
    merkezE, merkezN, tabanH,
    konum, normal, ebeveyn,
    yuzey: { anahtar: karoAnahtari(adres), koseE: kose.e, koseN: kose.n, aralik, n: k, tabanH, yukseklik },
    hMin, hMax,
  };
}

/**
 * Üst düğümün yüzeyinde köşe yükseklikleri (geomorph hedefi). yukseklik: ızgara köşeleri, (hucre+1)²; hucre çift.
 * Tek–tek köşede dört çapraz komşunun ortalaması (üst düğümün üçgenlemesinden bağımsız, küçük fark yok sayılır).
 */
export function ebeveynYuksekligi(yukseklik: Float32Array, hucre: number, etek: number): Float32Array {
  const k = hucre + 1;
  const izgara = k * k;
  const cikti = new Float32Array(koseSayisi(hucre));
  const h = (i: number, j: number) => yukseklik[i + j * k];
  for (let j = 0; j < k; j++) {
    for (let i = 0; i < k; i++) {
      const ti = i & 1, tj = j & 1;
      let v: number;
      if (!ti && !tj) v = h(i, j);
      else if (ti && !tj) v = (h(i - 1, j) + h(i + 1, j)) / 2;
      else if (!ti && tj) v = (h(i, j - 1) + h(i, j + 1)) / 2;
      else v = (h(i - 1, j - 1) + h(i + 1, j - 1) + h(i - 1, j + 1) + h(i + 1, j + 1)) / 4;
      cikti[i + j * k] = v;
    }
  }
  for (let t = 0; t < 4 * k; t++) cikti[izgara + t] = cikti[etekKaynagi(hucre, t)] - etek;
  return cikti;
}
