// OSM yardımcıları: en küçük dikdörtgen, yol parçalarını zincirleme, köprü atlama.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ARAC_VERI } from '../yollar.ts';
import { baytSha256, kaynaklariOku, kaynakYolu } from './arac.ts';
import { OSM_ALT_DOSYASI, osmAltKumesi, secimiKur } from './osm-alt.ts';
import { anaGirisler, cokgenAgirlikMerkezi, cokgenAlani, enKucukDikdortgen, iliskiDisHalkasi, yolParcalari, type OsmVerisi } from './osm.ts';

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

test('cokgenAgirlikMerkezi: L biçimli çokgen, köşe sırası ve büyük koordinatlar', () => {
  // 0..20 × 0..10 dikdörtgen + 0..10 × 10..30 dikdörtgen: alanlar 200 ve 200 → merkez ((10·200 + 5·200)/400, (5·200 + 20·200)/400)
  const o = { e: 425_000, n: 4_374_000 };
  const L = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 30], [0, 30]].map(([e, n]) => ({ e: o.e + e, n: o.n + n }));
  for (const c of [L, L.slice().reverse()]) {
    const m = cokgenAgirlikMerkezi(c);
    assert.ok(Math.abs(m.e - (o.e + 7.5)) < 1e-6 && Math.abs(m.n - (o.n + 12.5)) < 1e-6, JSON.stringify(m));
  }
  assert.throws(() => cokgenAgirlikMerkezi([o, { e: o.e + 1, n: o.n }, { e: o.e + 2, n: o.n }]));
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

test('osmAltKumesi: seçilen relation ve üye way\'leri, etiketli way\'ler (köprü dahil), entrance=main; sıra korunur', () => {
  const g = (lat: number, lon: number) => ({ lat, lon });
  const osm: OsmVerisi = {
    elements: [
      { type: 'way', id: 1, nodes: [1, 2], geometry: [g(0, 0), g(0, 1)], tags: { ref: '04-28', name: 'Yol' } },
      { type: 'way', id: 2, nodes: [2, 3], geometry: [g(0, 1), g(0, 2)], tags: { ref: '04-28', name: 'Yol', bridge: 'yes' } },
      { type: 'way', id: 3, nodes: [3, 4], geometry: [g(0, 2), g(0, 3)], tags: { name: 'Yol' } }, // ref yok: seçilmez
      { type: 'way', id: 4, nodes: [5, 6, 7, 5], geometry: [g(1, 1), g(1, 2), g(2, 2), g(1, 1)] }, // relation üyesi
      { type: 'way', id: 5, nodes: [8, 9, 10, 8], geometry: [g(3, 3), g(3, 4), g(4, 4), g(3, 3)] }, // ilgisiz
      { type: 'relation', id: 7, members: [{ type: 'way', ref: 4, role: 'outer' }], tags: { type: 'multipolygon' } },
      { type: 'relation', id: 8, members: [{ type: 'way', ref: 5, role: 'outer' }] },
      { type: 'node', id: 20, lat: 0, lon: 0, tags: { entrance: 'main' } },
      { type: 'node', id: 21, lat: 0, lon: 0, tags: { entrance: 'yes' } },
    ],
  };
  const secim = { yollar: [{ ref: '04-28', name: 'Yol' }], iliskiler: [7], dugumler: [{ entrance: 'main' }] };
  assert.deepEqual(osmAltKumesi(osm, secim).map((e) => `${e.type}/${e.id}`), ['way/1', 'way/2', 'way/4', 'relation/7', 'node/20']);
  assert.throws(() => osmAltKumesi(osm, { ...secim, iliskiler: [99] }), /relation 99 yok/);
  assert.throws(() => osmAltKumesi(osm, { ...secim, yollar: [{ ref: 'yok' }] }), /etiketli way yok/);
});

// Git'teki alt küme (temiz makinede ve CI'da üretimin okuduğu OSM verisi)
const alt = JSON.parse(fs.readFileSync(OSM_ALT_DOSYASI, 'utf8')) as OsmVerisi & { altKume: { kaynak: { sha256: string } } };

test('git\'teki OSM alt kümesi kaynaklar.json\'daki bayt ve sha256 ile aynı', () => {
  const k = kaynaklariOku().osm;
  assert.equal(path.resolve(kaynakYolu(k)), path.resolve(OSM_ALT_DOSYASI));
  const b = fs.readFileSync(OSM_ALT_DOSYASI);
  assert.equal(b.length, k.bayt);
  assert.equal(baytSha256(b), k.sha256);
  assert.equal(alt.altKume.kaynak.sha256, k.kaynak?.sha256, 'alt küme kaynaklar.json\'daki tam anlık görüntüden çıkarılmamış');
});

test('git\'teki OSM alt kümesi duzeltmeler.geojson\'un istediği nesnelerin tam olarak kendisi', () => {
  const geo = JSON.parse(fs.readFileSync(path.join(ARAC_VERI, 'duzeltmeler.geojson'), 'utf8'));
  // Seçim alt kümeye yeniden uygulanınca aynı nesneler çıkmalı: eksik (hata) ya da fazla (fark) olamaz
  assert.deepEqual(osmAltKumesi(alt, secimiKur(geo)), alt.elements);
});

test('git\'teki OSM alt kümesi: saray dış halkası, iki ana giriş, saray yolu ve köprüleri', () => {
  const halka = iliskiDisHalkasi(alt, 1382693);
  const d = enKucukDikdortgen(halka);
  // MIMARI.md Ek A.3: dış halka way 95822585 ≈ 6.200 m²; uzun eksen ızgara azimutu ≈ 115,7°
  assert.ok(Math.abs(cokgenAlani(halka) - 6200) < 100, String(cokgenAlani(halka)));
  assert.ok(Math.abs((d.uzunEksen * 180) / Math.PI - 115.7) < 0.1, String((d.uzunEksen * 180) / Math.PI));
  assert.deepEqual(anaGirisler(alt).map((g) => g.id), [14122206741, 14122206772]);
  const { secilen, atlanan } = yolParcalari(alt, { etiketler: { ref: '04-28', name: 'İshak Paşa Sarayı yolu' }, atla: { bridge: 'yes' } });
  assert.deepEqual(atlanan, [438377105, 438380261]);
  assert.equal(secilen.length, 5);
});
