// utm.ts testleri: proj4 2.23.0 ile karşılaştırma (MIMARI.md §10.1).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import proj4 from 'proj4';
import { cografiye, meridyenYakinsamasi, utmye } from './utm.ts';

const UTM38 = '+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs';
/** İl kutusu, UTM'de [ölçüldü] (MIMARI.md §4.2) */
const IL = { eMin: 264_132, eMax: 456_222, nMin: 4_309_131, nMax: 4_431_559 };

/** Belirleyici sözde rastgele sayı (mulberry32) */
function rastgele(tohum: number) {
  let t = tohum >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

test('il kutusunda 1.000 noktada proj4 ile fark < 1e-6 m (ileri ve geri)', () => {
  const r = rastgele(20261210);
  let ileriEnBuyuk = 0;
  let geriEnBuyuk = 0;
  let donusEnBuyuk = 0;
  for (let i = 0; i < 1000; i++) {
    const e = IL.eMin + r() * (IL.eMax - IL.eMin);
    const n = IL.nMin + r() * (IL.nMax - IL.nMin);
    const [boylam, enlem] = proj4(UTM38, 'EPSG:4326', [e, n]);
    // ileri: proj4'ün verdiği enlem/boylamdan bizim UTM'miz
    const b = utmye(enlem, boylam);
    ileriEnBuyuk = Math.max(ileriEnBuyuk, Math.hypot(b.e - e, b.n - n));
    // geri: bizim enlem/boylamımızı proj4 ileri çevirir
    const c = cografiye(e, n);
    const [pe, pn] = proj4('EPSG:4326', UTM38, [c.boylam, c.enlem]);
    geriEnBuyuk = Math.max(geriEnBuyuk, Math.hypot(pe - e, pn - n));
    // gidiş-dönüş
    const d = utmye(c.enlem, c.boylam);
    donusEnBuyuk = Math.max(donusEnBuyuk, Math.hypot(d.e - e, d.n - n));
  }
  assert.ok(ileriEnBuyuk < 1e-6, `ileri fark ${ileriEnBuyuk} m`);
  assert.ok(geriEnBuyuk < 1e-6, `geri fark ${geriEnBuyuk} m`);
  assert.ok(donusEnBuyuk < 1e-6, `gidiş-dönüş ${donusEnBuyuk} m`);
});

test('bilinen noktalar (MIMARI.md §10.1)', () => {
  // İshak Paşa Sarayı: 39,520380 K / 44,129098 D → E 425.142,023 / N 4.374.888,349
  const saray = utmye(39.52038, 44.129098);
  assert.ok(Math.abs(saray.e - 425_142.023) < 0.001, `saray e ${saray.e}`);
  assert.ok(Math.abs(saray.n - 4_374_888.349) < 0.001, `saray n ${saray.n}`);
  // Ağrı Dağı zirvesi (Wikidata Q72303): 39,701944 K / 44,298333 D → E 439.846,040 / N 4.394.912,067
  const zirve = utmye(39.701944, 44.298333);
  assert.ok(Math.abs(zirve.e - 439_846.04) < 0.001, `zirve e ${zirve.e}`);
  assert.ok(Math.abs(zirve.n - 4_394_912.067) < 0.001, `zirve n ${zirve.n}`);
});

test('orta meridyende doğu 500.000 m', () => {
  assert.ok(Math.abs(utmye(39.5, 45).e - 500_000) < 1e-9);
});

test('meridyen yakınsaması: sarayda ≈ −0,55°, sayısal türevle aynı', () => {
  const enlem = 39.52038;
  const boylam = 44.129098;
  const g = (meridyenYakinsamasi(enlem, boylam) * 180) / Math.PI;
  const yaklasik = (boylam - 45) * Math.sin((enlem * Math.PI) / 180);
  assert.ok(Math.abs(g - yaklasik) < 0.01, `γ ${g}°, yaklaşık ${yaklasik}°`);
  // Gerçek kuzeyin ızgara azimutu −γ olmalı
  const a = utmye(enlem, boylam);
  const b = utmye(enlem + 1e-5, boylam);
  const kuzeyAzimutu = (Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI;
  assert.ok(Math.abs(kuzeyAzimutu + g) < 1e-4, `kuzey azimutu ${kuzeyAzimutu}°, γ ${g}°`);
});
