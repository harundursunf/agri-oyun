// WGS84 ↔ UTM 38N (EPSG:32638). Krüger serisi n⁶'ya kadar (Karney 2011, "Transverse Mercator with an
// accuracy of a few nanometers", J. Geodesy 85:475–485). Elle yazıldı; proj4 tarayıcı paketine girmez.
// proj4 2.23.0 ile karşılaştırma utm.test.ts'te (il kutusunda fark < 1e-6 m).
//
// Saf kod: three, DOM ve node:* içe aktarmaz.

/** WGS84 elipsoidi */
const A_BUYUK = 6_378_137;
const BASIKLIK = 1 / 298.257223563;
/** UTM ölçek katsayısı, yalancı doğu, yalancı kuzey (kuzey yarıküre) */
const K0 = 0.9996;
const YALANCI_DOGU = 500_000;
const YALANCI_KUZEY = 0;

/** UTM 38. dilim: orta meridyen 45° D. Ağrı'nın tamamı bu dilimde (42–48° D). */
export const UTM_DILIM = 38;
export const ORTA_MERIDYEN_DERECE = 6 * UTM_DILIM - 183; // 45

const n = BASIKLIK / (2 - BASIKLIK);
const n2 = n * n, n3 = n2 * n, n4 = n3 * n, n5 = n4 * n, n6 = n5 * n;
/** Birinci dışmerkezlik */
const E = Math.sqrt(BASIKLIK * (2 - BASIKLIK));
/** Doğrultma yarıçapı A (Karney 2011, denklem 14) */
const A = (A_BUYUK / (1 + n)) * (1 + n2 / 4 + n4 / 64 + n6 / 256);

/** İleri seri katsayıları α1..α6 (Karney 2011, denklem 35) */
const ALFA = [
  n / 2 - (2 * n2) / 3 + (5 * n3) / 16 + (41 * n4) / 180 - (127 * n5) / 288 + (7891 * n6) / 37800,
  (13 * n2) / 48 - (3 * n3) / 5 + (557 * n4) / 1440 + (281 * n5) / 630 - (1983433 * n6) / 1935360,
  (61 * n3) / 240 - (103 * n4) / 140 + (15061 * n5) / 26880 + (167603 * n6) / 181440,
  (49561 * n4) / 161280 - (179 * n5) / 168 + (6601661 * n6) / 7257600,
  (34729 * n5) / 80640 - (3418889 * n6) / 1995840,
  (212378941 * n6) / 319334400,
];
/** Geri seri katsayıları β1..β6 (Karney 2011, denklem 36) */
const BETA = [
  n / 2 - (2 * n2) / 3 + (37 * n3) / 96 - n4 / 360 - (81 * n5) / 512 + (96199 * n6) / 604800,
  n2 / 48 + n3 / 15 - (437 * n4) / 1440 + (46 * n5) / 105 - (1118711 * n6) / 3870720,
  (17 * n3) / 480 - (37 * n4) / 840 - (209 * n5) / 4480 + (5569 * n6) / 90720,
  (4397 * n4) / 161280 - (11 * n5) / 504 - (830251 * n6) / 7257600,
  (4583 * n5) / 161280 - (108847 * n6) / 3991680,
  (20648693 * n6) / 638668800,
];

const DERECE = Math.PI / 180;
const LAMBDA0 = ORTA_MERIDYEN_DERECE * DERECE;

/** Konform enlemin tanjantı τ' (Karney 2011, denklem 7–9) */
function tauKonform(tau: number): number {
  const sigma = Math.sinh(E * Math.atanh((E * tau) / Math.hypot(1, tau)));
  return tau * Math.hypot(1, sigma) - sigma * Math.hypot(1, tau);
}

/** τ' → τ, Newton yinelemesi (Karney 2011, denklem 19–21) */
function tauJeodezik(tauK: number): number {
  const e2m = 1 - E * E;
  let tau = tauK;
  for (let i = 0; i < 6; i++) {
    const tauKi = tauKonform(tau);
    const d = ((tauK - tauKi) / Math.hypot(1, tauKi)) * ((1 + e2m * tau * tau) / (e2m * Math.hypot(1, tau)));
    tau += d;
    if (Math.abs(d) < 1e-14) break;
  }
  return tau;
}

export interface UtmKonum { e: number; n: number }
export interface CografiKonum { enlem: number; boylam: number }

/** Enlem/boylam (derece, WGS84) → UTM 38N (m). */
export function utmye(enlem: number, boylam: number): UtmKonum {
  const phi = enlem * DERECE;
  const lam = boylam * DERECE - LAMBDA0;
  const tau = Math.tan(phi);
  const tauK = tauKonform(tau);
  const xiK = Math.atan2(tauK, Math.cos(lam));
  const etaK = Math.asinh(Math.sin(lam) / Math.hypot(tauK, Math.cos(lam)));
  let xi = xiK;
  let eta = etaK;
  for (let j = 1; j <= 6; j++) {
    const a = ALFA[j - 1];
    xi += a * Math.sin(2 * j * xiK) * Math.cosh(2 * j * etaK);
    eta += a * Math.cos(2 * j * xiK) * Math.sinh(2 * j * etaK);
  }
  return { e: YALANCI_DOGU + K0 * A * eta, n: YALANCI_KUZEY + K0 * A * xi };
}

/** UTM 38N (m) → enlem/boylam (derece, WGS84). */
export function cografiye(e: number, kuzey: number): CografiKonum {
  const xi = (kuzey - YALANCI_KUZEY) / (K0 * A);
  const eta = (e - YALANCI_DOGU) / (K0 * A);
  let xiK = xi;
  let etaK = eta;
  for (let j = 1; j <= 6; j++) {
    const b = BETA[j - 1];
    xiK -= b * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    etaK -= b * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const sinhEta = Math.sinh(etaK);
  const cosXi = Math.cos(xiK);
  const tauK = Math.sin(xiK) / Math.hypot(sinhEta, cosXi);
  const tau = tauJeodezik(tauK);
  return {
    enlem: Math.atan(tau) / DERECE,
    boylam: (LAMBDA0 + Math.atan2(sinhEta, cosXi)) / DERECE,
  };
}

/**
 * Meridyen yakınsaması γ (radyan): ızgara kuzeyinin coğrafi kuzeye göre açısı, saat yönünde pozitif.
 * MIMARI.md §4.1'deki yaklaşımla aynı işaret: γ ≈ (λ − 45°)·sin φ; sarayda ≈ −0,55°.
 * Güneş azimutu ve pusula bu açıyla düzeltilir: ızgaraAzimutu = coğrafiAzimut − γ
 * (öğle güneşi sarayda 180° → ızgarada ≈ 180,55°, §6.6).
 */
export function meridyenYakinsamasi(enlem: number, boylam: number): number {
  const phi = enlem * DERECE;
  const lam = boylam * DERECE - LAMBDA0;
  const tauK = tauKonform(Math.tan(phi));
  const xiK = Math.atan2(tauK, Math.cos(lam));
  const etaK = Math.asinh(Math.sin(lam) / Math.hypot(tauK, Math.cos(lam)));
  let p = 1;
  let q = 0;
  for (let j = 1; j <= 6; j++) {
    const a = ALFA[j - 1];
    p += 2 * j * a * Math.cos(2 * j * xiK) * Math.cosh(2 * j * etaK);
    q += 2 * j * a * Math.sin(2 * j * xiK) * Math.sinh(2 * j * etaK);
  }
  const gamma1 = Math.atan((tauK / Math.hypot(1, tauK)) * Math.tan(lam));
  const gamma2 = Math.atan2(q, p);
  return gamma1 + gamma2;
}
