// Düzlem çokgen yardımcıları (UTM e, n; metre). Tetik alanı ve oynanabilir sınır kullanır. P6.
// Saf kod: three ve DOM kullanmaz.

export type Cokgen = readonly (readonly [number, number])[];

/** Nokta çokgenin içinde mi (ışın sayma; kenar üstü belirsiz) */
export function cokgenIcinde(noktalar: Cokgen, e: number, n: number): boolean {
  let ic = false;
  for (let i = 0, j = noktalar.length - 1; i < noktalar.length; j = i++) {
    const [ei, ni] = noktalar[i];
    const [ej, nj] = noktalar[j];
    if (ni > n !== nj > n && e < ((ej - ei) * (n - ni)) / (nj - ni) + ei) ic = !ic;
  }
  return ic;
}

/** sinirUzakligi sonucu (yeniden kullanılır; döngüde bellek ayrılmaz) */
export interface SinirNoktasi {
  /** İşaretli uzaklık (m): içeride +, dışarıda − */
  mesafe: number;
  /** En yakın sınır noktasında dışarı bakan birim normal (e, n) */
  disE: number;
  disN: number;
}

/**
 * Noktanın çokgen sınırına işaretli uzaklığı ve dışarı yönü. Çokgen 3 köşeden azsa mesafe +∞.
 * Dışarı yönü: içerideyken noktadan en yakın sınır noktasına, dışarıdayken sınırdan noktaya; nokta tam
 * sınırdaysa kenarın normali (köşe sırasından bağımsız, içerilik denetimiyle).
 */
export function sinirUzakligi(cokgen: Cokgen, e: number, n: number, hedef: SinirNoktasi): SinirNoktasi {
  if (cokgen.length < 3) {
    hedef.mesafe = Number.POSITIVE_INFINITY;
    hedef.disE = 0;
    hedef.disN = 0;
    return hedef;
  }
  let enAz = Number.POSITIVE_INFINITY;
  let yakinE = 0;
  let yakinN = 0;
  let kenarE = 0;
  let kenarN = 0;
  for (let i = 0, j = cokgen.length - 1; i < cokgen.length; j = i++) {
    const [ae, an] = cokgen[j];
    const [be, bn] = cokgen[i];
    const ke = be - ae;
    const kn = bn - an;
    const uz2 = ke * ke + kn * kn;
    let t = uz2 > 0 ? ((e - ae) * ke + (n - an) * kn) / uz2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const pe = ae + t * ke;
    const pn = an + t * kn;
    const d = Math.hypot(e - pe, n - pn);
    if (d < enAz) {
      enAz = d;
      yakinE = pe;
      yakinN = pn;
      kenarE = ke;
      kenarN = kn;
    }
  }
  const ic = cokgenIcinde(cokgen, e, n);
  let de = ic ? yakinE - e : e - yakinE;
  let dn = ic ? yakinN - n : n - yakinN;
  let l = Math.hypot(de, dn);
  if (l < 1e-9) {
    // Tam sınırda: kenarın iki normalinden, biraz ötesi dışarıda kalanı
    const kl = Math.hypot(kenarE, kenarN) || 1;
    de = kenarN / kl;
    dn = -kenarE / kl;
    if (cokgenIcinde(cokgen, e + de * 1e-3, n + dn * 1e-3)) {
      de = -de;
      dn = -dn;
    }
    l = 1;
  }
  hedef.mesafe = ic ? enAz : -enAz;
  hedef.disE = de / l;
  hedef.disN = dn / l;
  return hedef;
}
