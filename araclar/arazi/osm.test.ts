// OSM yardımcıları: en küçük dikdörtgen, yol parçalarını zincirleme, köprü atlama.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cokgenAlani, enKucukDikdortgen, yolParcalari, type OsmVerisi } from './osm.ts';

test('enKucukDikdortgen: döndürülmüş dikdörtgenin merkezi, kenarları ve uzun eksen azimutu', () => {
  const az = (115.7 * Math.PI) / 180;
  const u = { e: Math.sin(az), n: Math.cos(az) };
  const v = { e: -u.n, n: u.e };
  const m = { e: 425_139, n: 4_374_884 };
  const kose = (a: number, b: number) => ({ e: m.e + a * u.e + b * v.e, n: m.n + a * u.n + b * v.n });
  // Kenarlarda ara noktalarla 124 × 66 dikdörtgen
  const noktalar = [kose(-62, -33), kose(0, -33), kose(62, -33), kose(62, 0), kose(62, 33), kose(0, 33), kose(-62, 33), kose(-62, 0)];
  const d = enKucukDikdortgen(noktalar);
  assert.ok(Math.abs(d.uzun - 124) < 1e-6 && Math.abs(d.kisa - 66) < 1e-6, JSON.stringify(d));
  assert.ok(Math.hypot(d.merkez.e - m.e, d.merkez.n - m.n) < 1e-6);
  assert.ok(Math.abs(d.uzunEksen - (az % Math.PI)) < 1e-9, `${(d.uzunEksen * 180) / Math.PI}`);
  assert.ok(Math.abs(cokgenAlani(noktalar) - 124 * 66) < 1e-3);
});

test('yolParcalari: ortak uç düğümlerinden zincirler, ters yönlü way\'i çevirir, köprüyü atlar', () => {
  const nokta = (id: number) => ({ lat: 39.5 + id * 1e-4, lon: 44.1 + id * 1e-4 });
  const way = (id: number, nodes: number[], tags: Record<string, string>) => ({ type: 'way' as const, id, nodes, geometry: nodes.map(nokta), tags });
  const etiket = { ref: '04-28', name: 'Yol' };
  const osm: OsmVerisi = {
    elements: [
      way(10, [1, 2, 3], etiket),
      way(11, [5, 4, 3], etiket), // ters yönde, 3'te birleşir
      way(12, [5, 6], { ...etiket, bridge: 'yes' }), // köprü: atlanır, parçaları ayırır
      way(13, [6, 7, 8], etiket),
      way(14, [8, 9], { name: 'Başka yol' }), // etiketi tutmuyor
    ],
  };
  const { parcalar, atlanan, secilen } = yolParcalari(osm, { etiketler: etiket, atla: { bridge: 'yes' } });
  assert.deepEqual(atlanan, [12]);
  assert.deepEqual(secilen, [10, 11, 13]);
  assert.equal(parcalar.length, 2);
  assert.deepEqual(parcalar[0].wayler, [10, 11]);
  assert.equal(parcalar[0].noktalar.length, 5);
  assert.deepEqual(parcalar[1].wayler, [13]);
  // Zincir sırası düğümlerle aynı: 1 → 5
  const ilk = parcalar[0].noktalar[0];
  const son = parcalar[0].noktalar[4];
  assert.ok(son.e > ilk.e && son.n > ilk.n);
});
