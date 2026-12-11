// UTM ızgarasından coğrafi koordinata hızlı dönüşüm.
//
// Ters Krüger dönüşümü (ortak/utm.ts cografiye) örnek başına ~1 µs sürer; milyonlarca alt örnek için ızgaranın her
// G'inci düğümünde kesin dönüşüm yapılır, aradaki noktalar bilineer ara değerlenir. UTM → coğrafi dönüşüm birkaç
// yüz metrede neredeyse doğrusal olduğundan G = 16 adımda (z=5'te 480 m) hata ≈ 4 mm'dir (donusum.test.ts: < 1 cm).
// Izgara bütün bir katman için tek kurulur: komşu karoların ortak noktaları aynı düğümlerden aynı sonucu alır.

import { cografiye } from '../../ortak/utm.ts';

export class CografiIzgara {
  /** ızgara kökü (UTM) ve adım (m) */
  readonly e0: number;
  readonly n0: number;
  readonly adim: number;
  readonly g: number;
  private readonly nx: number;
  private readonly ny: number;
  private readonly enlem: Float64Array;
  private readonly boylam: Float64Array;

  /** e0, n0: (i=0, j=0) noktası; adim: örnek aralığı; ni × nj örnek; g: düğüm aralığı (örnek) */
  constructor(e0: number, n0: number, adim: number, ni: number, nj: number, g = 16) {
    this.e0 = e0;
    this.n0 = n0;
    this.adim = adim;
    this.g = g;
    this.nx = Math.ceil(Math.max(1, ni - 1) / g) + 1;
    this.ny = Math.ceil(Math.max(1, nj - 1) / g) + 1;
    this.enlem = new Float64Array(this.nx * this.ny);
    this.boylam = new Float64Array(this.nx * this.ny);
    for (let b = 0; b < this.ny; b++) {
      for (let a = 0; a < this.nx; a++) {
        const c = cografiye(e0 + a * g * adim, n0 + b * g * adim);
        this.enlem[a + b * this.nx] = c.enlem;
        this.boylam[a + b * this.nx] = c.boylam;
      }
    }
  }

  /**
   * Sürekli indis (fi doğuya, fj kuzeye; birim: örnek) → [enlem, boylam]. Izgaranın biraz dışı (bir düğüm aralığına
   * kadar) doğrusal dış değerlenir. hedef verilirse ona yazar.
   */
  cografi(fi: number, fj: number, hedef: Float64Array | number[] = new Float64Array(2)): Float64Array | number[] {
    const ax = fi / this.g;
    const by = fj / this.g;
    let a = Math.floor(ax);
    let b = Math.floor(by);
    if (a < 0) a = 0;
    else if (a > this.nx - 2) a = this.nx - 2;
    if (b < 0) b = 0;
    else if (b > this.ny - 2) b = this.ny - 2;
    const u = ax - a;
    const v = by - b;
    const k = a + b * this.nx;
    const nx = this.nx;
    const en = this.enlem;
    const bo = this.boylam;
    hedef[0] = (en[k] * (1 - u) + en[k + 1] * u) * (1 - v) + (en[k + nx] * (1 - u) + en[k + nx + 1] * u) * v;
    hedef[1] = (bo[k] * (1 - u) + bo[k + 1] * u) * (1 - v) + (bo[k + nx] * (1 - u) + bo[k + nx + 1] * u) * v;
    return hedef;
  }
}

/** UTM kutusunun coğrafi sınırları (kenarlar boyunca örneklenir; kutu UTM'de dikdörtgen, coğrafide değil) */
export function utmKutusuCografi(eMin: number, nMin: number, eMax: number, nMax: number): CografiKutu {
  let bMin = Infinity, bMax = -Infinity, enMin = Infinity, enMax = -Infinity;
  const ADIM = 16;
  for (let k = 0; k <= ADIM; k++) {
    const t = k / ADIM;
    for (const [e, n] of [[eMin + t * (eMax - eMin), nMin], [eMin + t * (eMax - eMin), nMax], [eMin, nMin + t * (nMax - nMin)], [eMax, nMin + t * (nMax - nMin)]]) {
      const c = cografiye(e, n);
      bMin = Math.min(bMin, c.boylam);
      bMax = Math.max(bMax, c.boylam);
      enMin = Math.min(enMin, c.enlem);
      enMax = Math.max(enMax, c.enlem);
    }
  }
  return { bMin, enMin, bMax, enMax };
}

/** Coğrafi kutu: boylam ve enlem sınırları (derece) */
export interface CografiKutu { bMin: number; enMin: number; bMax: number; enMax: number }
