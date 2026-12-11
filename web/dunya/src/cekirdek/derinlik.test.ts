// Derinlik kipi seçimi (MIMARI.md §4.5): varsayılan, zorlama ve yedek.
import assert from 'node:assert/strict';
import test from 'node:test';
import { derinlikKipiSec } from './derinlik.ts';

const tam = { clipControl: true, renkFloat: true };

test('varsayılan: EXT_clip_control ve float renk hedefi varsa ters-f32, yoksa log', () => {
  assert.equal(derinlikKipiSec(null, tam), 'ters-f32');
  assert.equal(derinlikKipiSec(null, { clipControl: false, renkFloat: true }), 'log');
  assert.equal(derinlikKipiSec(null, { clipControl: true, renkFloat: false }), 'log');
});

test('?derinlik ile zorlanır; ters-f32 olanaksızsa log', () => {
  assert.equal(derinlikKipiSec('log', tam), 'log');
  assert.equal(derinlikKipiSec('standart', tam), 'standart');
  assert.equal(derinlikKipiSec('ters-f32', { clipControl: false, renkFloat: true }), 'log');
  assert.equal(derinlikKipiSec('bilinmeyen', tam), 'ters-f32');
});

test('derinlik adımı hesabı: 24 bit tamsayıda 25 km\'de 20 m ayrılmaz, float32 tersde ayrılır', () => {
  // MIMARI.md §4.5: adım ≈ d² / (near · 2²⁴)
  const d = 25_000;
  const adim24 = (near: number) => (d * d) / (near * 2 ** 24);
  assert.ok(adim24(0.3) > 100 && adim24(0.5) > 20, `${adim24(0.3)} ${adim24(0.5)}`);
  // Ters float32: z_ndc ≈ near / d; float32 aralığı z·2⁻²³, d başına değişim near/d²
  const near = 0.3;
  const z = near / d;
  const adimF32 = (z * 2 ** -23) / (near / (d * d));
  assert.ok(adimF32 < 0.01, `float32 ters: ${adimF32} m`);
});
