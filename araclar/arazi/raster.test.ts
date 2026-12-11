// UTM ızgarasından DEM'e örnekleme, [1 2 1] piramit ve karo kesme (MIMARI.md §5.3 adım 3 ve 6).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { karoKosesi, kenar, veriAraligi, KARO_ORNEK } from '../../ortak/izgara.ts';
import { IZGARA } from '../../ortak/sozlesme.ts';
import { cografiye } from '../../ortak/utm.ts';
import { anaRasterKur, birime, karoKes, rasterBikubik, yariyaIndir, YUKS_OLCEK, type Raster } from './raster.ts';

test('anaRasterKur: her örnek ters Krüger ile coğrafi noktaya çevrilip örneklenir', () => {
  // Coğrafi doğrusal yüzey: örnekleyici yalnız (boylam, enlem) görür
  const f = (boylam: number, enlem: number) => 1500 + (boylam - 44) * 1000 + (enlem - 39.5) * 2000;
  const kutu = { eMin: 425_040, eMax: 425_160, nMin: 4_374_840, nMax: 4_374_960 };
  const r = anaRasterKur(f, kutu, 30, 2);
  assert.equal(r.genislik, 5 + 4);
  assert.equal(r.yukseklik, 5 + 4);
  assert.equal(r.e0, kutu.eMin - 60);
  assert.equal(r.n0, kutu.nMin - 60);
  for (const [i, j] of [[0, 0], [4, 3], [8, 8], [2, 7]]) {
    const c = cografiye(r.e0 + i * 30, r.n0 + j * 30);
    const beklenen = birime(f(c.boylam, c.enlem));
    assert.equal(r.veri[i + j * r.genislik], beklenen, `(${i}, ${j})`);
  }
  // Satırlar güneyden kuzeye: kuzeye gidince yükseklik artmalı (f enlemle artıyor)
  assert.ok(r.veri[0 + 8 * r.genislik] > r.veri[0]);
});

test('birime: 0,1 m birim, aralık dışı hata', () => {
  assert.equal(birime(1936.74), 19367);
  assert.equal(birime(1936.76), 19368);
  assert.equal(birime(0), 0);
  assert.throws(() => birime(-1));
  assert.throws(() => birime(7000));
});

/** Küresel ızgaraya oturan küçük raster: e0 ve n0 kökten aralik katlarında */
function raster(genislik: number, yukseklik: number, aralik: number, kayma: number, f: (i: number, j: number) => number): Raster {
  const veri = new Uint16Array(genislik * yukseklik);
  for (let j = 0; j < yukseklik; j++) for (let i = 0; i < genislik; i++) veri[i + j * genislik] = f(i, j);
  return { e0: IZGARA.kokE + kayma * aralik, n0: IZGARA.kokN + kayma * aralik, aralik, genislik, yukseklik, veri };
}

test('yariyaIndir: [1 2 1]/4 süzgeç, çıkış 2·aralık katlarında, kenarda eksik süzgeç atılır', () => {
  // Kayma 1: giriş i. örneği kökten (1 + i)·30 m'de; çift kat ilk kez i = 1'de → çıkış girişin 1, 3, 5 … örnekleri
  const r = raster(9, 7, 30, 1, (i, j) => 1000 + 10 * i + 100 * j);
  const y = yariyaIndir(r);
  assert.equal(y.aralik, 60);
  assert.equal((y.e0 - IZGARA.kokE) % 60, 0);
  assert.equal((y.n0 - IZGARA.kokN) % 60, 0);
  assert.equal(y.e0, r.e0 + 30);
  assert.equal(y.genislik, 4); // giriş indisleri 1, 3, 5, 7
  assert.equal(y.yukseklik, 3); // 1, 3, 5
  // Doğrusal yüzeyde süzgeç değeri değiştirmez
  for (let k = 0; k < y.yukseklik; k++) {
    for (let m = 0; m < y.genislik; m++) assert.equal(y.veri[m + k * y.genislik], 1000 + 10 * (1 + 2 * m) + 100 * (1 + 2 * k));
  }
  // Tek tepe: süzgeç ağırlıkları 4/16, 2/16, 1/16
  const t = raster(5, 5, 30, 0, (i, j) => (i === 2 && j === 2 ? 1600 : 0));
  const yt = yariyaIndir(t);
  assert.equal(yt.e0, t.e0 + 60); // kayma 0: bas = 2
  assert.equal(yt.genislik, 1);
  assert.equal(yt.veri[0], 400);
  const t2 = raster(5, 5, 30, 0, (i, j) => (i === 1 && j === 2 ? 1600 : 0));
  assert.equal(yariyaIndir(t2).veri[0], 200);
  const t3 = raster(5, 5, 30, 0, (i, j) => (i === 1 && j === 1 ? 1600 : 0));
  assert.equal(yariyaIndir(t3).veri[0], 100);
});

test('yariyaIndir: tam sayıya yuvarlar (round(Σw·v / 16))', () => {
  const r = raster(3, 3, 30, 1, (i, j) => (i === 0 && j === 0 ? 1 : 0)); // 1/16 → 0
  assert.equal(yariyaIndir(r).veri[0], 0);
  const r2 = raster(3, 3, 30, 1, (i, j) => (i === 0 && j === 0 ? 8 : 0)); // 8/16 = 0,5 → 1
  assert.equal(yariyaIndir(r2).veri[0], 1);
});

test('karoKes: komşu karoların ortak örnekleri (önlük dahil üç sütun ve satır) eşit', () => {
  const z = 5;
  const d = veriAraligi(z);
  // İki yan yana ve bir üstteki karoyu kaplayan raster: (24,16), (25,16), (24,17)
  const kose = karoKosesi({ z, x: 24, y: 16 });
  const adet = 2 * IZGARA.hucre + 1 + 2;
  const r: Raster = {
    e0: kose.e - d, n0: kose.n - d, aralik: d, genislik: adet, yukseklik: adet,
    veri: Uint16Array.from({ length: adet * adet }, (_, k) => (k * 7919) % 65536),
  };
  const a = karoKes(r, { z, x: 24, y: 16 });
  const b = karoKes(r, { z, x: 25, y: 16 });
  const c = karoKes(r, { z, x: 24, y: 17 });
  const n = KARO_ORNEK;
  for (let j = 0; j < n; j++) {
    for (let m = 0; m < 3; m++) {
      assert.equal(a[256 + m + j * n], b[m + j * n]);
      assert.equal(a[j + (256 + m) * n], c[j + m * n]);
    }
  }
  // Örnek (1, 1) karonun güneybatı köşesi
  assert.equal(a[1 + 1 * n], r.veri[1 + 1 * adet]);
  assert.equal(kenar(z), IZGARA.hucre * d);
  // Aralığı tutmayan raster reddedilir
  assert.throws(() => karoKes({ ...r, aralik: 60 }, { z, x: 24, y: 16 }), /aralık/);
});

test('rasterBikubik: örnek noktalarında değeri aynen verir, doğrusal yüzeyde tam', () => {
  const r = raster(8, 8, 30, 0, (i, j) => 2000 + 3 * i + 5 * j);
  for (let j = 1; j < 6; j++) for (let i = 1; i < 6; i++) assert.ok(Math.abs(rasterBikubik(r, r.e0 + i * 30, r.n0 + j * 30) - r.veri[i + j * 8]) < 1e-9);
  const v = rasterBikubik(r, r.e0 + 2.5 * 30, r.n0 + 3.25 * 30);
  assert.ok(Math.abs(v - (2000 + 3 * 2.5 + 5 * 3.25)) < 1e-9);
  assert.ok(YUKS_OLCEK === 0.1);
});
