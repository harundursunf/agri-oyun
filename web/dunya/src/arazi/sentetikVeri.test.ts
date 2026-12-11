// sentetikVeri.ts: komşu karoların ortak örnekleri eşit, örtü toplamı 255, üretim belirleyici, renk ve doku
// boyutları; kar kuralı

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { karAgirligi, VARSAYILAN_KAR } from './kar.ts';
import { dokuUret, ortuKaroUret, renkPikselKesri, renkUret, sentetikBolge, sentetikKarolar, yuksKaroUret } from './sentetikVeri.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';

test('sentetik: komşu yükseklik karolarının ortak örnekleri ve önlükleri birebir eşit', () => {
  const a = yuksKaroUret({ z: 5, x: 24, y: 16 });
  const b = yuksKaroUret({ z: 5, x: 25, y: 16 });
  const n = a.n;
  for (let j = 0; j < n; j++) {
    // a'nın i=257 (doğu kenarı) = b'nin i=1; a'nın önlüğü i=258 = b'nin i=2; b'nin önlüğü i=0 = a'nın i=256
    assert.equal(a.veri[257 + j * n], b.veri[1 + j * n]);
    assert.equal(a.veri[258 + j * n], b.veri[2 + j * n]);
    assert.equal(b.veri[0 + j * n], a.veri[256 + j * n]);
  }
  assert.ok(a.hMin <= a.hMax);
});

test('sentetik: örtü kanallarının toplamı her örnekte 255; liste kapsamı', () => {
  const k = ortuKaroUret({ z: 6, x: 47, y: 33 });
  for (let s = 0; s < k.veri.length; s += 4) {
    assert.equal(k.veri[s] + k.veri[s + 1] + k.veri[s + 2] + k.veri[s + 3], 255);
  }
  const l = sentetikKarolar('yuks');
  assert.equal(l['3'].length, 16);
  assert.equal(l['4'].length, 30);
  assert.equal(l['5'].length, 120);
});

test('sentetik: renk ve doku boyutları, belirleyicilik, piksel kesri', () => {
  const r1 = renkUret({ z: 5, x: 24, y: 16 }, 128);
  const r2 = renkUret({ z: 5, x: 24, y: 16 }, 128);
  assert.equal(r1.length, 128 * 128 * 4);
  assert.deepEqual(r1, r2);
  for (let s = 3; s < r1.length; s += 4) assert.equal(r1[s], 255);
  const d = dokuUret('kaya', 'nor', 64);
  assert.equal(d.length, 64 * 64 * 4);
  // 512'de piksel 2'nin sol kenarı karonun batı kenarı: merkezi 0,5/508
  assert.ok(Math.abs(renkPikselKesri(2, 512) - 0.5 / 508) < 1e-12);
  assert.ok(Math.abs(renkPikselKesri(509, 512) - 507.5 / 508) < 1e-12);
  assert.ok(Math.abs(renkPikselKesri(1, 256) - 0.5 / 508 * 2 + 0) < 1e-12);
});

test('kar kuralı: sınırın üstünde kar, dik yamaçta yok, kuzey yamaçta daha aşağıda', () => {
  const k = VARSAYILAN_KAR;
  assert.ok(karAgirligi(k, k.altSinirM + 500, 10, 0) > 0.99);
  assert.ok(karAgirligi(k, k.altSinirM - 500, 10, 0) < 0.01);
  assert.ok(karAgirligi(k, k.altSinirM + 500, 70, 0) < 0.01);
  const h = k.altSinirM - k.kuzeyFarkM / 2;
  assert.ok(karAgirligi(k, h, 20, 1) > karAgirligi(k, h, 20, -1));
});

test('sentetik bölge: örnek bölgeyle aynı kökler ve kameralar, kimlik dogubayazit', () => {
  const b = sentetikBolge({ tarih: '2026-12-11T00:00:00.000Z', arac: 'test', gitSha: '', girdiler: [] });
  assert.equal(b.id, 'dogubayazit');
  assert.deepEqual(b.kokler, ORNEK_BOLGE.kokler);
  assert.deepEqual(b.testKameralari, ORNEK_BOLGE.testKameralari);
  assert.ok(b.olcumYolu.length >= 5);
});
