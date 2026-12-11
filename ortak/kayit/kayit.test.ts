// ortak/kayit testleri: dünya kaydının çözülmesi, gocEt ve birlestir kuralları (MIMARI.md §6.8).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DunyaKaydi, KayitV2, OyunKaydiV1 } from '../sozlesme.ts';
import {
  birlestir, dunyaKaydiCoz, enErkenTarih, gocEt, oyunKaydiV1Coz, tarihBirlesimi,
} from './kayit.ts';

const DUNYA: DunyaKaydi = {
  surum: 1,
  bolge: 'dogubayazit',
  konum: { e: 425_142.25, n: 4_374_878.5, h: 1_937.01 },
  yon: 1.25,
  zaman: '2026-12-11T10:00:00.000Z',
  ziyaretler: { 'ishak-pasa-sarayi': '2026-12-11T09:59:00.000Z' },
};
const V1: OyunKaydiV1 = {
  damgalar: { 'ishak-pasa-sarayi': '2026-12-01T08:00:00.000Z', 'meteor-cukuru': '2026-12-02T08:00:00.000Z' },
  esyalar: { fotograf: '2026-12-01T08:05:00.000Z' },
};

function v2(ek: Partial<KayitV2>): KayitV2 {
  return { surum: 2, damgalar: {}, esyalar: {}, ziyaretler: {}, bayraklar: {}, dunya: null, guncellendi: '2026-12-11T00:00:00.000Z', ...ek };
}

test('dunyaKaydiCoz: geçerli kayıt birebir geri gelir (float64 konum)', () => {
  const k = dunyaKaydiCoz(JSON.stringify(DUNYA));
  assert.deepEqual(k, DUNYA);
});

test('dunyaKaydiCoz: bozuk JSON, yanlış sürüm, eksik ya da sayı olmayan alan → null', () => {
  assert.equal(dunyaKaydiCoz(null), null);
  assert.equal(dunyaKaydiCoz(''), null);
  assert.equal(dunyaKaydiCoz('{bozuk'), null);
  assert.equal(dunyaKaydiCoz('null'), null);
  assert.equal(dunyaKaydiCoz('[1,2]'), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, surum: 2 })), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, bolge: '' })), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, konum: { e: 1, n: 2 } })), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, konum: { e: 1, n: 'x', h: 3 } })), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, yon: null })), null);
  assert.equal(dunyaKaydiCoz(JSON.stringify({ ...DUNYA, zaman: 5 })), null);
});

test('dunyaKaydiCoz: ziyaretlerdeki metin olmayan değerler atılır, ziyaret yoksa boş', () => {
  const k = dunyaKaydiCoz(JSON.stringify({ ...DUNYA, ziyaretler: { a: '2026-01-01T00:00:00Z', b: 5, c: { x: 1 } } }));
  assert.deepEqual(k?.ziyaretler, { a: '2026-01-01T00:00:00Z' });
  const { ziyaretler: _, ...ziyaretsiz } = DUNYA;
  assert.deepEqual(dunyaKaydiCoz(JSON.stringify(ziyaretsiz))?.ziyaretler, {});
});

test('oyunKaydiV1Coz: 2B biçimi okunur, bozuksa boş', () => {
  assert.deepEqual(oyunKaydiV1Coz(JSON.stringify(V1)), V1);
  assert.deepEqual(oyunKaydiV1Coz('{bozuk'), { damgalar: {}, esyalar: {} });
  assert.deepEqual(oyunKaydiV1Coz(null), { damgalar: {}, esyalar: {} });
  assert.deepEqual(oyunKaydiV1Coz('{"damgalar":3}'), { damgalar: {}, esyalar: {} });
});

test('enErkenTarih ve tarihBirlesimi: ortak anahtarda en erken tarih; geçersiz tarih geçerliye yenilir', () => {
  assert.equal(enErkenTarih('2026-12-02T00:00:00Z', '2026-12-01T00:00:00Z'), '2026-12-01T00:00:00Z');
  assert.equal(enErkenTarih('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'), '2026-12-01T00:00:00Z');
  assert.equal(enErkenTarih('bozuk', '2026-12-02T00:00:00Z'), '2026-12-02T00:00:00Z');
  assert.equal(enErkenTarih('2026-12-02T00:00:00Z', 'bozuk'), '2026-12-02T00:00:00Z');
  assert.equal(enErkenTarih(undefined, 'x'), 'x');
  assert.deepEqual(
    tarihBirlesimi({ a: '2026-12-02T00:00:00Z', b: '2026-12-05T00:00:00Z' }, { a: '2026-12-01T00:00:00Z', c: '2026-12-03T00:00:00Z' }),
    { a: '2026-12-01T00:00:00Z', b: '2026-12-05T00:00:00Z', c: '2026-12-03T00:00:00Z' },
  );
});

test('gocEt: v1 damgaları ve eşyaları, dünya kaydının ziyaretleri ve konumu korunur', () => {
  const simdi = '2026-12-11T12:00:00.000Z';
  const k = gocEt(V1, DUNYA, simdi);
  assert.equal(k.surum, 2);
  assert.deepEqual(k.damgalar, V1.damgalar);
  assert.deepEqual(k.esyalar, V1.esyalar);
  assert.deepEqual(k.ziyaretler, DUNYA.ziyaretler);
  assert.deepEqual(k.dunya, DUNYA);
  assert.deepEqual(k.bayraklar, {});
  assert.equal(k.guncellendi, simdi);
  // Girdiler değişmez, çıktı onlarla nesne paylaşmaz
  k.damgalar.yeni = 'x';
  k.dunya!.konum.e = 0;
  assert.equal(V1.damgalar.yeni, undefined);
  assert.equal(DUNYA.konum.e, 425_142.25);
});

test('gocEt: null girdiler boş KayitV2 verir', () => {
  const k = gocEt(null, null, '2026-12-11T12:00:00.000Z');
  assert.deepEqual(k, v2({ guncellendi: '2026-12-11T12:00:00.000Z' }));
  assert.deepEqual(gocEt(V1, null, 't').ziyaretler, {});
  assert.deepEqual(gocEt(null, DUNYA, 't').damgalar, {});
});

test('birlestir: damga, eşya ve ziyarette birleşim, en erken tarih', () => {
  const a = v2({
    damgalar: { x: '2026-12-02T00:00:00Z', y: '2026-12-02T00:00:00Z' },
    esyalar: { e1: '2026-12-03T00:00:00Z' },
    ziyaretler: { 'ishak-pasa-sarayi': '2026-12-10T00:00:00Z' },
  });
  const b = v2({
    damgalar: { x: '2026-12-01T00:00:00Z', z: '2026-12-04T00:00:00Z' },
    esyalar: { e1: '2026-12-05T00:00:00Z', e2: '2026-12-06T00:00:00Z' },
    ziyaretler: { 'ishak-pasa-sarayi': '2026-12-09T00:00:00Z', diger: '2026-12-11T00:00:00Z' },
  });
  for (const k of [birlestir(a, b), birlestir(b, a)]) {
    assert.deepEqual(k.damgalar, { x: '2026-12-01T00:00:00Z', y: '2026-12-02T00:00:00Z', z: '2026-12-04T00:00:00Z' });
    assert.deepEqual(k.esyalar, { e1: '2026-12-03T00:00:00Z', e2: '2026-12-06T00:00:00Z' });
    assert.deepEqual(k.ziyaretler, { 'ishak-pasa-sarayi': '2026-12-09T00:00:00Z', diger: '2026-12-11T00:00:00Z' });
  }
});

test('birlestir: bayrakta son yazan kazanır (guncellendi yeni olan); yalnız birinde olan korunur', () => {
  const eski = v2({ bayraklar: { ses: true, seviye: 1, yalnizEski: 'e' }, guncellendi: '2026-12-01T00:00:00Z' });
  const yeni = v2({ bayraklar: { ses: false, seviye: 2, yalnizYeni: 'y' }, guncellendi: '2026-12-02T00:00:00Z' });
  const beklenen = { ses: false, seviye: 2, yalnizEski: 'e', yalnizYeni: 'y' };
  assert.deepEqual(birlestir(eski, yeni).bayraklar, beklenen);
  assert.deepEqual(birlestir(yeni, eski).bayraklar, beklenen);
  assert.equal(birlestir(eski, yeni).guncellendi, '2026-12-02T00:00:00Z');
  assert.equal(birlestir(yeni, eski).guncellendi, '2026-12-02T00:00:00Z');
  // Eşit zamanda b kazanır (belirleyici)
  const a = v2({ bayraklar: { k: 'a' } });
  const b = v2({ bayraklar: { k: 'b' } });
  assert.equal(birlestir(a, b).bayraklar.k, 'b');
});

test('birlestir: dünya kaydında en yenisi; ziyaretleri birleşmiş ziyaretlerle eşit', () => {
  const eskiDunya: DunyaKaydi = { ...DUNYA, konum: { e: 1, n: 2, h: 3 }, zaman: '2026-12-01T00:00:00Z', ziyaretler: {} };
  const a = v2({ dunya: eskiDunya, ziyaretler: { baska: '2026-12-01T00:00:00Z' } });
  const b = v2({ dunya: DUNYA, ziyaretler: DUNYA.ziyaretler });
  for (const k of [birlestir(a, b), birlestir(b, a)]) {
    assert.deepEqual(k.dunya?.konum, DUNYA.konum);
    assert.equal(k.dunya?.zaman, DUNYA.zaman);
    assert.deepEqual(k.dunya?.ziyaretler, { baska: '2026-12-01T00:00:00Z', ...DUNYA.ziyaretler });
    assert.deepEqual(k.ziyaretler, k.dunya?.ziyaretler);
  }
  assert.deepEqual(birlestir(v2({}), b).dunya?.konum, DUNYA.konum);
  assert.deepEqual(birlestir(b, v2({})).dunya?.konum, DUNYA.konum);
  assert.equal(birlestir(v2({}), v2({})).dunya, null);
});

test('gocEt + birlestir: iki cihazın göçü birleşince hiçbir damga ya da ziyaret kaybolmaz', () => {
  const cihaz1 = gocEt(V1, null, '2026-12-11T10:00:00Z');
  const cihaz2 = gocEt({ damgalar: { 'ishak-pasa-sarayi': '2026-11-30T00:00:00Z' }, esyalar: {} }, DUNYA, '2026-12-11T11:00:00Z');
  const k = birlestir(cihaz1, cihaz2);
  assert.equal(k.damgalar['ishak-pasa-sarayi'], '2026-11-30T00:00:00Z');
  assert.equal(k.damgalar['meteor-cukuru'], V1.damgalar['meteor-cukuru']);
  assert.deepEqual(k.esyalar, V1.esyalar);
  assert.deepEqual(k.ziyaretler, DUNYA.ziyaretler);
  assert.deepEqual(k.dunya?.konum, DUNYA.konum);
  assert.equal(k.guncellendi, '2026-12-11T11:00:00Z');
});
