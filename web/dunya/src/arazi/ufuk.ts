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

export interface GorunurlukSonucu {
  /** Gözlemciden hedefe ızgara azimutu (derece) ve yatay uzaklık (m) */
  azimut: number;
  uzaklik: number;
  /** Hedefin (zirve) yükselti açısı (derece) */
  hedefAcisi: number;
  /** Aradaki arazinin en büyük yükselti açısı (hedefe kalan son 1 km hariç) ve nerede */
  engelAcisi: number;
  engelMesafe: number;
  engelH: number;
  /** Hedef görünüyor mu (hedef açısı engelden büyük) */
  gorunur: boolean;
  /** Hedefin mesafesinde, engelin görüş çizgisinin üstünde kalan dikey kısım (m); ≤ 0 ise görünmez */
  gorunenDikeyM: number;
}

/**
 * Gözlemciden hedefe (örn. Ağrı Dağı zirvesi) görüş: arada hedefi örten arazi var mı. hedefH verilmezse
 * hedefteki yüzey yüksekliği kullanılır.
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
  let engelT = -Infinity, engelD = 0, engelH = 0;
  for (let d = adimM; d < uzaklik - 1_000; d += d < 2_000 ? adimM : Math.max(adimM, d * 0.002)) {
    const h = yukseklik(gozlemci.e + (de / uzaklik) * d, gozlemci.n + (dn / uzaklik) * d);
    if (h === null) return null;
    const t = (h - dus(d) - gozlemci.h) / d;
    if (t > engelT) {
      engelT = t;
      engelD = d;
      engelH = h;
    }
  }
  const derece = (t: number) => (Math.atan(t) * 180) / Math.PI;
  const azimut = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
  const gorunenDikeyM = hh - dus(uzaklik) - (gozlemci.h + engelT * uzaklik);
  return {
    azimut, uzaklik, hedefAcisi: derece(hedefT), engelAcisi: derece(engelT), engelMesafe: engelD, engelH,
    gorunur: hedefT > engelT, gorunenDikeyM,
  };
}
