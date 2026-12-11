// DEM okuma: PixelIsPoint yarım piksel düzeltmesi, mozaik ve örnekleme (MIMARI.md §5.3 adım 2, §10.1 'dem').
//
// Sentetik GeoTIFF'ler geotiff.js'in yazıcısıyla bellekte kurulur ve geçici klasöre yazılır. Değerler
// boylam ve enlemin doğrusal fonksiyonudur; doğrusal yüzeyde bilineer ve Catmull-Rom tam sonuç verir.
// Böylece yarım piksel kayması (≈ 15 m) doğrudan yükseklik farkı olarak görünür.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fromArrayBuffer, writeArrayBuffer } from 'geotiff';
import { DemMozaigi, izgaraBilgisi, pikselMerkezi } from './dem.ts';

const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'agri-dem-test-'));
after(() => fs.rmSync(klasor, { recursive: true, force: true }));

const ADIM = 1 / 3600;
/** Doğrusal yüzey: 1″ başına doğuya 2 m, kuzeye 5 m artar */
const yuzey = (boylam: number, enlem: number) => 1000 + (boylam - 44) * 3600 * 2 + (enlem - 39) * 3600 * 5;

/**
 * w × h sentetik DEM. koken: bağlama noktasının (ModelTiepoint) koordinatı; noktaMi ise bu nokta sol üst
 * pikselin MERKEZİDİR (GLO-30 gibi), değilse köşesidir. Değerler piksel merkezlerinde `deger` ile.
 */
function sentetikTif(ad: string, w: number, h: number, kokenBoylam: number, kokenEnlem: number, noktaMi: boolean, deger = yuzey): string {
  const veri = new Float32Array(w * h);
  const yarim = noktaMi ? 0 : ADIM / 2;
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) veri[c + r * w] = deger(kokenBoylam + yarim + c * ADIM, kokenEnlem - yarim - r * ADIM);
  }
  const tampon = writeArrayBuffer(veri, {
    width: w,
    height: h,
    ModelPixelScale: [ADIM, ADIM, 0],
    ModelTiepoint: [0, 0, 0, kokenBoylam, kokenEnlem, 0],
    GeographicTypeGeoKey: 4326,
    GTModelTypeGeoKey: 2,
    GTRasterTypeGeoKey: noktaMi ? 2 : 1,
  });
  const dosya = path.join(klasor, ad);
  fs.writeFileSync(dosya, new Uint8Array(tampon));
  return dosya;
}

test('izgaraBilgisi: PixelIsPoint kökeni pikselin merkezidir; PixelIsArea yarım piksel içeri alınır', async () => {
  for (const noktaMi of [true, false]) {
    const tif = await fromArrayBuffer(new Uint8Array(fs.readFileSync(sentetikTif(`iz-${noktaMi}.tif`, 4, 3, 44, 40, noktaMi))).buffer);
    const iz = izgaraBilgisi(await tif.getImage());
    assert.equal(iz.noktaMi, noktaMi);
    const m = pikselMerkezi(iz, 0, 0);
    const beklenen = noktaMi ? { boylam: 44, enlem: 40 } : { boylam: 44 + ADIM / 2, enlem: 40 - ADIM / 2 };
    assert.ok(Math.abs(m.boylam - beklenen.boylam) < 1e-12 && Math.abs(m.enlem - beklenen.enlem) < 1e-12, JSON.stringify({ m, beklenen }));
  }
});

test('PixelIsPoint: mozaik değeri bilinen noktada doğru; yarım piksel kayarsa test kırılır', async () => {
  // GLO-30 gibi: köken tam derecede ve sol üst pikselin merkezi
  const dosya = sentetikTif('nokta.tif', 40, 30, 44, 39.01, true);
  const m = new DemMozaigi({ bati: 44.001, dogu: 44.008, guney: 39.003, kuzey: 39.008 }, 3600, 2);
  const r = await m.karoEkle(dosya);
  assert.equal(r.noktaMi, true);
  assert.equal(r.nan, 0);
  // Piksel merkezinde ve ara noktada; doğrusal yüzeyde bilineer ve bikübik tam
  for (const [b, e] of [[44 + 10 * ADIM, 39.01 - 12 * ADIM], [44.0047, 39.0051], [44.0033, 39.0072]]) {
    assert.ok(Math.abs(m.bilineer(b, e) - yuzey(b, e)) < 1e-3, `bilineer ${b},${e}: ${m.bilineer(b, e)} ≠ ${yuzey(b, e)}`);
    assert.ok(Math.abs(m.bikubik(b, e) - yuzey(b, e)) < 1e-3, `bikübik ${b},${e}`);
  }
  // PixelIsPoint'i PixelIsArea sanmak ızgarayı yarım piksel güneydoğuya kaydırırdı: bu yüzeyde
  // −1 m (doğu) + 2,5 m (kuzey) = 1,5 m fark. Kaymış yorumla aynı değer çıkmamalı.
  const b = 44.0047, e = 39.0051;
  const kaymis = yuzey(b - ADIM / 2, e + ADIM / 2);
  assert.ok(Math.abs(m.bilineer(b, e) - kaymis) > 1.4, 'yarım piksel düzeltmesi yok sayılmış');
});

test('PixelIsArea dosyası da doğru yere oturur', async () => {
  // AWS benzeri: köşe yarım piksel dışarıda, merkezler yine tam yay saniyesinde
  const dosya = sentetikTif('alan.tif', 40, 30, 44 - ADIM / 2, 39.01 + ADIM / 2, false);
  const m = new DemMozaigi({ bati: 44.001, dogu: 44.008, guney: 39.003, kuzey: 39.008 }, 3600, 2);
  await m.karoEkle(dosya);
  const b = 44.0047, e = 39.0051;
  assert.ok(Math.abs(m.bilineer(b, e) - yuzey(b, e)) < 1e-3);
});

test('mozaik: komşu karoların ortak kenar pikselleri karşılaştırılır; dikiş yok', async () => {
  // 3601 gibi: iki karo ortak bir sütunu paylaşır (batıdakinin son sütunu = doğudakinin ilk sütunu)
  const bati = sentetikTif('bati.tif', 11, 8, 44, 39.01, true);
  const dogu = sentetikTif('dogu.tif', 11, 8, 44 + 10 * ADIM, 39.01, true);
  const kutu = { bati: 44 + 2 * ADIM, dogu: 44 + 18 * ADIM, guney: 39.01 - 6 * ADIM, kuzey: 39.01 - ADIM };
  const m = new DemMozaigi(kutu, 3600, 1);
  await m.karoEkle(bati);
  const r = await m.karoEkle(dogu);
  assert.ok(r.ortak > 0, 'ortak piksel yok');
  assert.equal(r.ortakFarkli, 0);
  assert.equal(m.bosPiksel(), 0);
  // Kenarın iki yanında değer süreklidir
  for (const b of [44 + 9.5 * ADIM, 44 + 10 * ADIM, 44 + 10.5 * ADIM]) {
    const e = 39.01 - 3.3 * ADIM;
    assert.ok(Math.abs(m.bikubik(b, e) - yuzey(b, e)) < 1e-3);
  }
  // Ortak kenarı farklı olan bir karo sayılır
  const bozuk = sentetikTif('bozuk.tif', 11, 8, 44 + 10 * ADIM, 39.01, true, (b, e) => yuzey(b, e) + 1);
  const m2 = new DemMozaigi(kutu, 3600, 1);
  await m2.karoEkle(bati);
  const r2 = await m2.karoEkle(bozuk);
  assert.equal(r2.ortakFarkli, r2.ortak);
});

test('mozaik: 1″ ızgarasına oturmayan dosya reddedilir', async () => {
  const dosya = sentetikTif('kaymis.tif', 10, 10, 44 + ADIM / 3, 39.01, true);
  const m = new DemMozaigi({ bati: 44.0, dogu: 44.003, guney: 39.007, kuzey: 39.0099 }, 3600, 1);
  await assert.rejects(() => m.karoEkle(dosya), /uyumlu değil/);
});
