// Hızlı coğrafi ızgara: kesin ters dönüşümden sapma < 1 mm; raster piksel koordinatı (alan/nokta) kuralı.

import assert from 'node:assert/strict';
import test from 'node:test';
import { cografiye, utmye } from '../../ortak/utm.ts';
import { CografiIzgara, utmKutusuCografi } from './donusum.ts';
import { pikselX, pikselY } from './raster.ts';
import { renkPikselBoyu, s2Katsayisi } from './renk.ts';

test('coğrafi ızgara ara değeri kesin dönüşümden < 1 cm sapar (z=5, 30 m, G = 16; ölçülen ≈ 4 mm)', () => {
  const e0 = 389_600, n0 = 4_342_160, ar = 30;
  const iz = new CografiIzgara(e0, n0, ar, 3073, 2561, 16);
  let enBuyuk = 0;
  const t = new Float64Array(2);
  for (let k = 0; k < 2000; k++) {
    const fi = ((k * 7919) % 30720) / 10;
    const fj = ((k * 104729) % 25600) / 10;
    iz.cografi(fi, fj, t);
    const kesin = cografiye(e0 + fi * ar, n0 + fj * ar);
    const u = utmye(t[0], t[1]);
    const u2 = utmye(kesin.enlem, kesin.boylam);
    enBuyuk = Math.max(enBuyuk, Math.hypot(u.e - u2.e, u.n - u2.n));
  }
  assert.ok(enBuyuk < 0.01, `en büyük sapma ${enBuyuk} m`);
});

test('UTM kutusunun coğrafi sınırları köşeleri kapsar', () => {
  const k = utmKutusuCografi(417_000, 4_371_000, 429_000, 4_383_000);
  for (const [e, n] of [[417_000, 4_371_000], [429_000, 4_383_000], [417_000, 4_383_000], [429_000, 4_371_000], [423_000, 4_371_000]]) {
    const c = cografiye(e, n);
    assert.ok(c.boylam >= k.bMin - 1e-12 && c.boylam <= k.bMax + 1e-12 && c.enlem >= k.enMin - 1e-12 && c.enlem <= k.enMax + 1e-12);
  }
});

test('piksel koordinatı: alan türünde köşe +0,5, nokta türünde köken pikselin merkezi', () => {
  // S2/WorldCover (alan, 12000/°): 44° boylamındaki piksel kenarı → sürekli koordinat −0,5 kayık
  assert.equal(pikselX(44, 12000, false), 44 * 12000 - 0.5);
  assert.equal(pikselX(44 + 0.5 / 12000, 12000, false), 44 * 12000);
  // DEM (nokta, 3600/°): 44° tam piksel merkezi
  assert.equal(pikselX(44, 3600, true), 44 * 3600);
  assert.equal(pikselY(40, 3600, true), 50 * 3600);
});

test('renk seviyelerinin S2 overview katsayısı', () => {
  assert.equal(s2Katsayisi(5), 1);
  assert.equal(s2Katsayisi(4), 2);
  assert.equal(s2Katsayisi(3), 8);
  assert.throws(() => s2Katsayisi(6));
  assert.ok(Math.abs(renkPikselBoyu(5) - 7680 / 508) < 1e-12);
});
