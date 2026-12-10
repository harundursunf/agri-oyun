// Analitik yüzeye (analitik-arazi.ts) oturan örnek bölge. '?veri=ornek' bunu kullanır; ağ gerekmez.
// Gerçek bölge (statik/dunya/v1/bolge/dogubayazit.json) P2'de OSM ve DEM'den üretilir.
//
// Yerleşim (merkeze göre dx doğu, dn kuzey; m):
//   başlangıç (0, −40), kuzeye bakar · tetik (0, −10), 12 m: başlangıçtan 30 m ileride
//   yapı kutusu 115 × 50, merkezi (0, 30), önü güneye (tetiğe) bakar
//   rampa doğuda dx ≥ 120 · yamaç kuzeyde dn ≥ 120 · basamak güneyde dn ≤ −100 · tepeler batıda
//
// Saf kod: three, DOM ve node:* içe aktarmaz.

import { IZGARA, type BolgeTanimi, type KaroAdresi, type UtmNokta } from '../sozlesme.ts';
import { ANALITIK, analitikYukseklik } from './analitik-arazi.ts';

const M = ANALITIK.merkez;
const H = ANALITIK.duzH;

/** Merkeze göre (dx, dn) → yüzeydeki UTM noktası (+ yükseklik farkı) */
function nokta(dx: number, dn: number, ust = 0): UtmNokta {
  const e = M.e + dx;
  const n = M.n + dn;
  return { e, n, h: analitikYukseklik(e, n) + ust };
}

/** Ufuk kutusunun 16 z=3 kökü: x 4–7, y 2–5 (MIMARI.md §4.3) */
function kokler(): KaroAdresi[] {
  const k: KaroAdresi[] = [];
  for (let y = 2; y <= 5; y++) for (let x = 4; x <= 7; x++) k.push({ z: 3, x, y });
  return k;
}

/** Doğubayazıt kasaba merkezi (MIMARI.md §4.3) */
const KASABA = { e: 420_898, n: 4_378_034 };

export const ORNEK_BOLGE: BolgeTanimi = {
  surum: 1,
  id: 'ornek',
  ad: 'Örnek bölge (analitik yüzey)',
  ilce: 'dogubayazit',
  kokler: kokler(),
  // Gerçek bölgenin 12 × 12 km kutusu (araclar/veri/bolgeler.json)
  oynanabilir: [
    [417_000, 4_371_000],
    [429_000, 4_371_000],
    [429_000, 4_383_000],
    [417_000, 4_383_000],
  ],
  orijin: { e: M.e, n: M.n, h: H },
  baslangic: { ...nokta(0, -40), yon: 0 },
  gorusYaricapi: 60_000,
  tetikler: [
    {
      id: 'ishak-pasa-sarayi',
      tur: 'yer',
      yer: 'ishak-pasa-sarayi',
      alan: { tur: 'daire', e: M.e, n: M.n - 10, yaricap: 12 },
      istem: 'İshak Paşa Sarayı · incele [E]',
      kaynak: 'ornek:analitik (gerçek konum değil; gerçeği osm:node/14122206741)',
    },
  ],
  yapilar: [
    {
      id: 'ishak-pasa-sarayi',
      model: 'model/saray.glb',
      konum: nokta(0, 30),
      yon: Math.PI,
      taban: { en: 115, boy: 50 },
      olcuKaynagi: 'araclar/veri/saray-olculer.json#taban',
      durum: 'taslak',
    },
  ],
  testKameralari: {
    ust: { konum: nokta(0, -200, 300), hedef: nokta(0, 0) },
    karakter: { konum: nokta(0, -44.5, 2.2), hedef: nokta(0, -30, 1.6) },
    // Kasabanın 300 m üstünden analitik dağa: silüet ve azimut testi (gerçekte 48,3°, MIMARI.md §10.4)
    'dogubayazit-300m': {
      konum: { e: KASABA.e, n: KASABA.n, h: analitikYukseklik(KASABA.e, KASABA.n) + 300 },
      hedef: { e: ANALITIK.dag.e, n: ANALITIK.dag.n, h: analitikYukseklik(ANALITIK.dag.e, ANALITIK.dag.n) },
    },
  },
  // Düz alanda kapalı tur (yapının çevresinden)
  olcumYolu: [nokta(-80, -80), nokta(80, -80), nokta(80, 90), nokta(-80, 90), nokta(-80, -80)],
  duzeltmeler: [],
  uretim: {
    tarih: '2026-12-10',
    arac: 'ortak/test/ornek-bolge.ts',
    gitSha: '',
    girdiler: [],
    parametre: { not: 'analitik yüzey, gerçek veri değil', izgara: IZGARA.kokBoyut },
  },
};
