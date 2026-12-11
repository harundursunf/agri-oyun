// Ton eşleme: karodan bağımsız, tek ve küresel (plan P3 kabul: "ton eşleme fonksiyonu karodan bağımsız").

import assert from 'node:assert/strict';
import test from 'node:test';
import { diziTonla, srgbCoz, srgbKodla, TON, tondanHama, tonla, type TonParametreleri } from './ton.ts';

/** Belirleyici sözde rastgele (xorshift32) */
function rastgele(tohum: number) {
  let s = tohum >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
}

test('ton eşleme karodan bağımsız: mozaikten kesilen parça, parçanın tek başına eşlenmesiyle aynı', () => {
  const r = rastgele(7);
  const W = 64, H = 48;
  const mozaik = new Float32Array(W * H * 3).map(() => r() * 12000);
  const tum = diziTonla(mozaik, TON);
  // dört farklı karo kesimi
  for (const [x0, y0, w, h] of [[0, 0, 32, 24], [32, 0, 32, 24], [10, 7, 20, 30], [63, 47, 1, 1]]) {
    const parca = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) parca.set(mozaik.subarray(((y0 + y) * W + x0) * 3, ((y0 + y) * W + x0 + w) * 3), y * w * 3);
    const ayri = diziTonla(parca, TON);
    for (let y = 0; y < h; y++) {
      for (let i = 0; i < w * 3; i++) assert.equal(ayri[y * w * 3 + i], tum[((y0 + y) * W + x0) * 3 + i]);
    }
  }
});

test('ton eşleme komşuluktan bağımsız: aynı değer her bağlamda aynı çıktıyı verir', () => {
  const v = 1834.5;
  const beklenen = tonla(v, TON);
  for (const komsu of [0, 1, 5000, 65535]) {
    const d = new Float32Array([komsu, v, komsu]);
    assert.equal(diziTonla(d, TON)[1], beklenen);
  }
});

test('tek takım: parametreler sabit; ürün tanımı (yansıma × 10.000 → sRGB albedo)', () => {
  assert.deepEqual(TON, { siyah: 0, beyaz: 10000, egri: 'srgb' });
  assert.equal(tonla(0, TON), 0);
  assert.equal(tonla(10000, TON), 255);
  assert.equal(tonla(20000, TON), 255); // kırpılır
  assert.equal(tonla(-5, TON), 0);
  // yansıma 0,2 → sRGB 0,4845 → 124
  assert.equal(tonla(2000, TON), 124);
});

test('ton eşleme monoton artan; tondanHama tersine yakın', () => {
  let onceki = -1;
  for (let v = 0; v <= 12000; v += 7) {
    const t = tonla(v, TON);
    assert.ok(t >= onceki);
    onceki = t;
  }
  for (let d = 1; d < 255; d++) assert.equal(tonla(tondanHama(d, TON), TON), d);
});

test('sRGB kodlama ve çözme birbirinin tersi', () => {
  for (let x = 0; x <= 1; x += 0.01) assert.ok(Math.abs(srgbCoz(srgbKodla(x)) - x) < 1e-12);
});

test('başka parametre takımıyla da karodan bağımsız', () => {
  const p: TonParametreleri = { siyah: 150, beyaz: 3000, egri: 'srgb' };
  const d = new Float32Array([100, 150, 151, 2999, 3000, 3001]);
  const a = diziTonla(d, p);
  assert.deepEqual(Array.from(a), Array.from(d).map((v) => tonla(v, p)));
});
