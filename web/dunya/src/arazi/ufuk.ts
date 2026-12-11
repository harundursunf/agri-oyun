// Ufuk açısı: bir noktadan verilen ızgara azimutlarında, yüzey üzerinde ışın yürüterek en büyük yükselti açısı
// (MIMARI.md §10.4 silüet testi, §4.3 "Ağrı Dağı görünüyor mu"). Saf kod.
//
// Aynı örnek mesafeleri hem çizilen LOD yüzeyinde (tarayıcı, arazi.ufukAcisi) hem z=5 karolarında (Node,
// senaryo) kullanılır; iki sonuç arasındaki fark yalnız yüzeylerin farkını ölçer.
// Düz dünya: çizim düz olduğu için karşılaştırma düz yapılır. Gerçek görünürlük için eğrilik ve kırılma
// (k = 0,13) ayrıca hesaplanabilir (egrilikDususu).

/** Ortalama dünya yarıçapı (m) ve atmosferik kırılma katsayısı (Gauss'un jeodezide yaygın kullanılan değeri; koşula göre değişir [tahmin]) */
export const DUNYA_YARICAPI = 6_371_000;
export const KIRILMA = 0.13;

/** Yükseklik işlevi: veri yoksa null (ışın orada biter) */
export type UfukYukseklik = (e: number, n: number) => number | null;

/**
 * Örnek mesafeleri (m): 2 km'ye dek 10 m, sonra mesafenin %0,5'i (25 km'de 125 m); en çok enCokM.
 */
export function ornekMesafeleri(enCokM: number, basM = 10): number[] {
  const m: number[] = [];
  let d = basM;
  while (d <= enCokM) {
    m.push(d);
    d += d < 2_000 ? 10 : d * 0.005;
  }
  return m;
}

/** Eğrilik ve kırılmayla d uzaklıktaki noktanın görünür alçalması (m): d²(1 − k)/(2R) */
export function egrilikDususu(d: number, k = KIRILMA): number {
  return (d * d * (1 - k)) / (2 * DUNYA_YARICAPI);
}

export interface UfukSonucu {
  /** Derece */
  aci: number;
  /** En büyük açının mesafesi (m) ve oradaki yükseklik */
  mesafe: number;
  h: number;
  /** Işının veride yürüdüğü son mesafe */
  sonMesafe: number;
}

/**
 * Tek azimutta ufuk açısı. azimutDerece: ızgara kuzeyinden saat yönünde. egrilik: true ise eğrilik ve
 * kırılma uygulanır.
 */
export function ufukAcisi(
  e0: number, n0: number, h0: number, azimutDerece: number, yukseklik: UfukYukseklik, mesafeler: readonly number[],
  egrilik = false,
): UfukSonucu {
  const a = (azimutDerece * Math.PI) / 180;
  const se = Math.sin(a), sn = Math.cos(a);
  let enIyi = -Infinity, enIyiD = 0, enIyiH = 0, son = 0;
  for (const d of mesafeler) {
    const h = yukseklik(e0 + se * d, n0 + sn * d);
    if (h === null) break;
    son = d;
    const etkin = egrilik ? h - egrilikDususu(d) : h;
    const t = (etkin - h0) / d;
    if (t > enIyi) {
      enIyi = t;
      enIyiD = d;
      enIyiH = h;
    }
  }
  return { aci: (Math.atan(enIyi) * 180) / Math.PI, mesafe: enIyiD, h: enIyiH, sonMesafe: son };
}

export interface UfukNoktasi { aci: number; mesafe: number; h: number }

export interface GorunurlukSonucu {
  /** Gözlemciden hedefe ızgara azimutu (derece) ve yatay uzaklık (m) */
  azimut: number;
  uzaklik: number;
  /** Hedefin (zirve) yükselti açısı (derece) */
  hedefAcisi: number;
  /** Aradaki arazi: yolun ilk yarısında en büyük yükselti açısı (sırtlar, tepeler) */
  arada: UfukNoktasi;
  /** Dağ kütlesi: yolun ikinci yarısından hedefin 3 km ötesine dek en büyük yükselti açısı (dağın silüeti) */
  dag: UfukNoktasi;
  /** Dağın silüeti aradaki arazinin üstünde mi */
  gorunur: boolean;
  /** Silüetin aradaki arazinin görüş çizgisinden yüksekliği (m, silüet noktasında); ≤ 0 ise görünmez */
  gorunenDikeyM: number;
  /** Zirve noktası aradaki arazinin üstünde mi (dağın kendi eteklerinin örtmesi sayılmaz) */
  zirveAradanYuksek: boolean;
}

/**
 * Gözlemciden hedefe (örn. Ağrı Dağı zirvesi) görüş. Geniş bir dağda zirveyi, zirveye yakın eteğin kendisi
 * örtebilir (yakın olduğu için açısı büyüktür); bu "görünmez" sayılmaz. Bu yüzden yol ikiye bölünür: ilk
 * yarıdaki sırtlar engel, ikinci yarı (ve zirvenin 3 km ötesi) dağın kütlesidir. Dağ, silüeti engelin
 * üstündeyse görünür. hedef.h verilmezse hedefteki yüzey yüksekliği kullanılır.
 */
export function gorunurluk(
  gozlemci: { e: number; n: number; h: number }, hedef: { e: number; n: number; h?: number }, yukseklik: UfukYukseklik,
  egrilik = false, adimM = 10,
): GorunurlukSonucu | null {
  const de = hedef.e - gozlemci.e, dn = hedef.n - gozlemci.n;
  const uzaklik = Math.hypot(de, dn);
  const hh = hedef.h ?? yukseklik(hedef.e, hedef.n);
  if (hh === null || uzaklik < 1) return null;
  const dus = (d: number) => (egrilik ? egrilikDususu(d) : 0);
  const hedefT = (hh - dus(uzaklik) - gozlemci.h) / uzaklik;
  const arada = { t: -Infinity, d: 0, h: 0 };
  const dag = { t: -Infinity, d: 0, h: 0 };
  const son = uzaklik + 3_000;
  for (let d = adimM; d <= son; d += d < 2_000 ? adimM : Math.max(adimM, d * 0.002)) {
    const h = yukseklik(gozlemci.e + (de / uzaklik) * d, gozlemci.n + (dn / uzaklik) * d);
    if (h === null) {
      if (d < uzaklik) return null;
      break;
    }
    const t = (h - dus(d) - gozlemci.h) / d;
    const k = d <= uzaklik / 2 ? arada : dag;
    if (t > k.t) {
      k.t = t;
      k.d = d;
      k.h = h;
    }
  }
  const derece = (t: number) => (Math.atan(t) * 180) / Math.PI;
  const azimut = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
  return {
    azimut, uzaklik, hedefAcisi: derece(hedefT),
    arada: { aci: derece(arada.t), mesafe: arada.d, h: arada.h },
    dag: { aci: derece(dag.t), mesafe: dag.d, h: dag.h },
    gorunur: dag.t > arada.t,
    gorunenDikeyM: (dag.t - arada.t) * dag.d,
    zirveAradanYuksek: hedefT > arada.t,
  };
}
