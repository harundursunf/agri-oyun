// karo-bicimi.ts testleri: bayt bayt gidiş-dönüş, CRC, bozuk sihir, çift gzip ve açılmış yük (MIMARI.md §10.1)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import {
  akisGzip, crc32, gzipMi, KARO_BASLIK_BAYT, karoAyristir, karoCoz, karoKodla, karoPaketle, yukseklikDegeri,
  type GzipAraci,
} from './karo-bicimi.ts';
import { KARO_ORNEK } from './izgara.ts';
import type { Karo } from './sozlesme.ts';

/** Node araçlarının kullanacağı gzip (belirleyici) */
const zlibGzip: GzipAraci = {
  sikistir: async (v) => new Uint8Array(zlib.gzipSync(v, { level: 9 })),
  ac: async (v) => new Uint8Array(zlib.gunzipSync(v)),
};

function ornekYuks(): Karo {
  const n = KARO_ORNEK;
  const veri = new Uint16Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      // 1.900–2.100 m arası yumuşak yüzey + uçlarda taşma denemesi
      veri[i + j * n] = Math.round((2000 + 100 * Math.sin(i / 17) * Math.cos(j / 23)) / 0.1);
    }
  }
  veri[0] = 65535;
  veri[1] = 0;
  veri[2] = 65535;
  return {
    katman: 'yuks', adres: { z: 5, x: 24, y: 16 }, n, kanal: 1,
    olcek: 0.1, ofset: 0, hMin: 1900, hMax: 2100, hata: 0.25, bayrak: 0b0000_0011, veri,
  };
}

function ornekOrtu(): Karo {
  const n = KARO_ORNEK;
  const veri = new Uint8Array(n * n * 4);
  for (let p = 0; p < n * n; p++) {
    const r = p % 200;
    const g = (p * 7) % (255 - r);
    const b = (p * 3) % (255 - r - g);
    veri[p * 4] = r;
    veri[p * 4 + 1] = g;
    veri[p * 4 + 2] = b;
    veri[p * 4 + 3] = 255 - r - g - b;
  }
  return {
    katman: 'ortu', adres: { z: 6, x: 49, y: 32 }, n, kanal: 4,
    olcek: 1, ofset: 0, hMin: 0, hMax: 0, hata: 0, bayrak: 0, veri,
  };
}

test('CRC32 bilinen değer ("123456789" → cbf43926) ve zlib ile aynı', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const r = new Uint8Array(1000).map((_, i) => (i * 31) & 0xff);
  assert.equal(crc32(r), zlib.crc32(r));
});

test('yuks: bayt bayt gidiş-dönüş, satır deltası ve ham', () => {
  const k = ornekYuks();
  for (const kodlama of [1, 0] as const) {
    const b = karoKodla(k, kodlama);
    assert.equal(b.length, KARO_BASLIK_BAYT + KARO_ORNEK * KARO_ORNEK * 2);
    assert.equal(String.fromCharCode(...b.subarray(0, 4)), 'AGK1');
    assert.equal(b[19], kodlama);
    const c = karoAyristir(b);
    assert.deepEqual(c.veri, k.veri);
    assert.deepEqual(c.adres, k.adres);
    assert.equal(c.bayrak, k.bayrak);
    assert.equal(c.olcek, Math.fround(0.1));
    assert.equal(c.hata, 0.25);
    assert.deepEqual(karoKodla(c, kodlama), b);                // bayt bayt aynı
  }
  const c = karoAyristir(karoKodla(k));
  assert.ok(Math.abs(yukseklikDegeri(c, 100, 100) - k.veri[100 + 100 * KARO_ORNEK] * 0.1) < 1e-3);
});

test('ortu: u8 × 4 gidiş-dönüş, kanal toplamı korunur', () => {
  const k = ornekOrtu();
  const b = karoKodla(k);
  assert.equal(b[19], 0);
  const c = karoAyristir(b);
  assert.deepEqual(c.veri, k.veri);
  for (let p = 0; p < 1000; p++) {
    assert.equal(c.veri[p * 4] + c.veri[p * 4 + 1] + c.veri[p * 4 + 2] + c.veri[p * 4 + 3], 255);
  }
  assert.deepEqual(karoKodla(c), b);
  assert.throws(() => karoKodla(k, 1), /satır deltası/);
});

test('bozuk sihir, bozuk yük (CRC), kısa dosya, yanlış sürüm reddedilir', () => {
  const b = karoKodla(ornekYuks());
  const sihir = b.slice(); sihir[0] = 0x58;
  assert.throws(() => karoAyristir(sihir), /sihir/);
  const yuk = b.slice(); yuk[KARO_BASLIK_BAYT + 500] ^= 0x01;
  assert.throws(() => karoAyristir(yuk), /CRC32/);
  assert.throws(() => karoAyristir(b.subarray(0, 40)), /kısa/);
  const surum = b.slice(); surum[4] = 2;
  assert.throws(() => karoAyristir(surum), /sürüm/);
  assert.throws(() => karoAyristir(b.subarray(0, b.length - 2)), /uzunluğu/);
});

test('gzip yolları: tek gzip, çift gzip, açılmış yük; zlib ve akış gzip birbirini açar', async () => {
  const k = ornekYuks();
  const ham = karoKodla(k);
  const tek = await karoPaketle(k, zlibGzip);
  assert.ok(gzipMi(tek));
  const cift = await zlibGzip.sikistir(tek);
  for (const bayt of [tek, cift, ham]) {
    const c = await karoCoz(bayt, zlibGzip);
    assert.deepEqual(c.veri, k.veri);
  }
  // Tarayıcının kullanacağı DecompressionStream, Node zlib çıktısını açar; tersi de
  assert.deepEqual((await karoCoz(tek, akisGzip)).veri, k.veri);
  const akisla = await karoPaketle(k, akisGzip);
  assert.deepEqual((await karoCoz(akisla, zlibGzip)).veri, k.veri);
  // Sıkıştırma gerçekten küçültüyor
  assert.ok(tek.length < ham.length / 2, `${tek.length} / ${ham.length}`);
});

test('zlib gzip belirleyici: aynı girdi aynı bayt', async () => {
  const k = ornekYuks();
  const a = await karoPaketle(k, zlibGzip);
  const b = await karoPaketle(k, zlibGzip);
  assert.deepEqual(a, b);
});
