// Testler ve S0 saplamaları için analitik arazi yüzeyi h(e, n). Gerçek veri DEĞİLDİR.
//
// Saray UTM'sinin (E 425.142 / N 4.374.888) çevresinde, bilinen biçimli parçalar:
//   - düz alan:        1.937 m (sarayın DEM yüksekliğine yakın tutuldu: 1.936,7 m, MIMARI.md Ek A.2)
//   - doğuda rampa:    30° (KCC tırmanabilmeli), üstünde plato, sonunda dikey iniş
//   - kuzeyde yamaç:   50° (KCC tırmanamamalı; "duvar")
//   - güneyde basamak: 0,3 m (KCC otomatik basamak sınırı)
//   - batıda tepeler:  Gauss tümsekleri
//   - uzak dağ:        Ağrı Dağı zirvesinin konumunda (E 439.846 / N 4.394.912; saraydan 24,84 km, 36,3°)
//                      3.000 m'lik Gauss "dağ"; silüet ve uzaklık testleri için
//
// Tümsekler düz alana ≥ 6σ uzaklıkta: düz alandaki etkileri < 1e-4 m.
// Saf kod: three, DOM ve node:* içe aktarmaz.

export const ANALITIK = {
  /** Saray, MIMARI.md §4.3 orijini */
  merkez: { e: 425_142, n: 4_374_888 },
  duzH: 1_937,
  /** Doğu: dx ∈ [basDx, bitisDx], |dn| ≤ yariGenislik */
  rampa: { egimDerece: 30, basDx: 120, bitisDx: 300, yukselti: 30, yariGenislik: 40 },
  /** Kuzey: dn ∈ [basDn, bitisDn], |dx| ≤ yariGenislik */
  yamac: { egimDerece: 50, basDn: 120, bitisDn: 300, yukselti: 40, yariGenislik: 40 },
  /** Güney: dn ∈ [bitisDn, basDn], |dx| ≤ yariGenislik; tek basamak */
  basamak: { yukseklik: 0.3, basDn: -100, bitisDn: -200, yariGenislik: 40 },
  /** Batı: merkeze göre (dx, dn) */
  tepeler: [
    { dx: -400, dn: 0, yukseklik: 40, sigma: 60 },
    { dx: -700, dn: 250, yukseklik: 90, sigma: 110 },
    { dx: -1_300, dn: -300, yukseklik: 160, sigma: 200 },
  ],
  /** Mutlak UTM; Ağrı Dağı zirvesinin konumu (Wikidata Q72303 → UTM, MIMARI.md §10.1) */
  dag: { e: 439_846, n: 4_394_912, yukseklik: 3_000, sigma: 4_000 },
} as const;

const RAMPA_TAN = Math.tan((ANALITIK.rampa.egimDerece * Math.PI) / 180);
const YAMAC_TAN = Math.tan((ANALITIK.yamac.egimDerece * Math.PI) / 180);

function gauss(dx: number, dn: number, yukseklik: number, sigma: number): number {
  const r2 = (dx * dx + dn * dn) / (sigma * sigma);
  if (r2 > 64) return 0; // 8σ ötesi: < 1e-13 · yükseklik
  return yukseklik * Math.exp(-0.5 * r2);
}

/** Analitik yükseklik (m), UTM e, n'de. Her yerde tanımlı. */
export function analitikYukseklik(e: number, n: number): number {
  const A = ANALITIK;
  const dx = e - A.merkez.e;
  const dn = n - A.merkez.n;
  let h = A.duzH;

  const r = A.rampa;
  if (dx >= r.basDx && dx <= r.bitisDx && Math.abs(dn) <= r.yariGenislik) {
    h += Math.min((dx - r.basDx) * RAMPA_TAN, r.yukselti);
  }
  const y = A.yamac;
  if (dn >= y.basDn && dn <= y.bitisDn && Math.abs(dx) <= y.yariGenislik) {
    h += Math.min((dn - y.basDn) * YAMAC_TAN, y.yukselti);
  }
  const b = A.basamak;
  if (dn <= b.basDn && dn >= b.bitisDn && Math.abs(dx) <= b.yariGenislik) {
    h += b.yukseklik;
  }
  for (const t of A.tepeler) h += gauss(dx - t.dx, dn - t.dn, t.yukseklik, t.sigma);
  h += gauss(e - A.dag.e, n - A.dag.n, A.dag.yukseklik, A.dag.sigma);
  return h;
}

/** Sayısal eğim (derece), merkezî farkla. Testler için. */
export function analitikEgim(e: number, n: number, adim = 0.05): number {
  const he = (analitikYukseklik(e + adim, n) - analitikYukseklik(e - adim, n)) / (2 * adim);
  const hn = (analitikYukseklik(e, n + adim) - analitikYukseklik(e, n - adim)) / (2 * adim);
  return (Math.atan(Math.hypot(he, hn)) * 180) / Math.PI;
}
