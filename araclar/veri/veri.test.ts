// Elle yazılan veri dosyalarının (bolgeler.json, saray-olculer.json) biçimi ve ızgarayla tutarlılığı.
// S0 yazdı; bolgeler.json P2'ye, saray-olculer.json P7'ye geçer, bu test de onlarla birlikte.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { karoKosesi, kenar } from '../../ortak/izgara.ts';
import { ORNEK_BOLGE } from '../../ortak/test/ornek-bolge.ts';
import { utmye } from '../../ortak/utm.ts';

const oku = (ad: string) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, ad), 'utf8'));

interface Kutu { z: number; xMin: number; xMax: number; yMin: number; yMax: number; utm: { eMin: number; eMax: number; nMin: number; nMax: number } }

/** Karo aralığının UTM kutusu (iki uç dahil) */
function karoKutusu(k: Kutu) {
  const gb = karoKosesi({ z: k.z, x: k.xMin, y: k.yMin });
  const kd = karoKosesi({ z: k.z, x: k.xMax + 1, y: k.yMax + 1 });
  return { eMin: gb.e, eMax: kd.e, nMin: gb.n, nMax: kd.n };
}

test('bolgeler.json: kutular ızgarayla tutarlı (MIMARI.md §4.3)', () => {
  const v = oku('bolgeler.json');
  assert.equal(v.surum, 1);
  const b = v.bolgeler.find((x: { id: string }) => x.id === 'dogubayazit');
  assert.ok(b, 'dogubayazit yok');

  assert.deepEqual(karoKutusu(b.yakinKutu), b.yakinKutu.utm);
  assert.deepEqual(karoKutusu(b.ufukKutusu), b.ufukKutusu.utm);
  assert.equal(kenar(b.ufukKutusu.z) * (b.ufukKutusu.xMax - b.ufukKutusu.xMin + 1), 122_880);

  const o = b.oynanabilir;
  const y = b.yakinKutu.utm;
  const u = b.ufukKutusu.utm;
  assert.ok(o.eMin >= y.eMin && o.eMax <= y.eMax && o.nMin >= y.nMin && o.nMax <= y.nMax, 'oynanabilir yakın kutuda değil');
  assert.ok(y.eMin >= u.eMin && y.eMax <= u.eMax && y.nMin >= u.nMin && y.nMax <= u.nMax, 'yakın kutu ufuk kutusunda değil');
  assert.ok(b.orijin.e > o.eMin && b.orijin.e < o.eMax && b.orijin.n > o.nMin && b.orijin.n < o.nMax, 'orijin oynanabilir alanda değil');

  // Tetik: OSM ana girişi saraya yakın ve oynanabilir alanda
  for (const t of b.tetikler) {
    assert.equal(t.tur, 'yer');
    const p = utmye(t.enlem, t.boylam);
    assert.ok(Math.hypot(p.e - b.orijin.e, p.n - b.orijin.n) < 100, `${t.id} saraydan uzak`);
    assert.ok(t.yaricap > 0);
  }
});

test('bolgeler.json: P2 alanları (zirve, başlangıç, görüş yarıçapı, test kameraları, ölçüm yolu)', () => {
  const b = oku('bolgeler.json').bolgeler.find((x: { id: string }) => x.id === 'dogubayazit');
  // Zirve: Wikidata Q72303 → UTM ≈ E 439.846 / N 4.394.912 (MIMARI.md §10.1)
  const z = utmye(b.zirve.enlem, b.zirve.boylam);
  assert.ok(Math.hypot(z.e - 439_846.04, z.n - 4_394_912.07) < 0.5);
  assert.match(b.zirve.kaynak, /wikidata:Q72303/);
  assert.ok(b.baslangic.yolBoyuM > 0 && b.baslangic.yon === 'saraya-dogru' && b.baslangic.durum === 'tahmin');
  // Görüş yarıçapı orijinden ufuk kutusunun en yakın kenarını aşmaz
  const u = b.ufukKutusu.utm;
  const enYakin = Math.min(b.orijin.e - u.eMin, u.eMax - b.orijin.e, b.orijin.n - u.nMin, u.nMax - b.orijin.n);
  assert.ok(b.gorusYaricapi.deger <= enYakin, `${b.gorusYaricapi.deger} > ${enYakin}`);
  assert.deepEqual(Object.keys(b.testKameralari).sort(), ['dogubayazit-300m', 'karakter', 'saray-onu', 'ust-2km']);
  for (const [ad, k] of Object.entries(b.testKameralari) as [string, { tur: string; tarif: string }][]) {
    assert.ok(['giris-onu', 'saray-ustu', 'nokta', 'baslangic-arkasi'].includes(k.tur), `${ad}: tür ${k.tur}`);
    assert.ok(k.tarif.length > 0, `${ad}: tarif`);
  }
  assert.ok(b.olcumYolu.adimM > 0);
  assert.equal(b.yapilar[0].model, 'model/saray.glb');
});

test('bolgeler.json ile ortak/test/ornek-bolge.ts aynı kökleri ve oynanabilir kutuyu kullanır', () => {
  const b = oku('bolgeler.json').bolgeler[0];
  const kokler = new Set<string>();
  for (let x = b.ufukKutusu.xMin; x <= b.ufukKutusu.xMax; x++) {
    for (let y = b.ufukKutusu.yMin; y <= b.ufukKutusu.yMax; y++) kokler.add(`${b.ufukKutusu.z}/${x}/${y}`);
  }
  assert.deepEqual(new Set(ORNEK_BOLGE.kokler.map((k) => `${k.z}/${k.x}/${k.y}`)), kokler);
  const o = b.oynanabilir;
  assert.deepEqual(ORNEK_BOLGE.oynanabilir, [[o.eMin, o.nMin], [o.eMax, o.nMin], [o.eMax, o.nMax], [o.eMin, o.nMax]]);
});

test('saray-olculer.json: her ölçüde deger, birim, kaynak, durum, not; kaynaklar tanımlı', () => {
  const v = oku('saray-olculer.json');
  assert.equal(v.surum, 1);
  const durumlar = new Set(['dogrulandi', 'celiskili', 'tahmin']);
  const olculer = Object.entries(v.olculer) as [string, Record<string, unknown>][];
  assert.ok(olculer.length > 0);
  for (const [ad, o] of olculer) {
    assert.deepEqual(Object.keys(o).sort(), ['birim', 'deger', 'durum', 'kaynak', 'not'], ad);
    assert.ok(durumlar.has(o.durum as string), `${ad}: durum ${String(o.durum)}`);
    assert.ok(Array.isArray(o.kaynak), `${ad}: kaynak dizi olmalı`);
    for (const k of o.kaynak as string[]) assert.ok(k in v.kaynaklar, `${ad}: bilinmeyen kaynak ${k}`);
    if (o.durum === 'tahmin') assert.equal(o.deger, null, `${ad}: tahmin ölçüsüne kaynaksız sayı yazılmaz`);
    else {
      assert.notEqual(o.deger, null, ad);
      assert.ok((o.kaynak as string[]).length > 0, `${ad}: kaynak yok`);
    }
  }
  assert.deepEqual(v.olculer.taban.deger, [115, 50]);
  assert.equal(v.olculer.taban.durum, 'dogrulandi');
  assert.equal(v.olculer.alan.durum, 'celiskili');
});
