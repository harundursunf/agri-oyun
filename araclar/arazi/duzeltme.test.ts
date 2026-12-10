// Düzeltme uygulayıcısı (MIMARI.md §5.3 adım 5): platform, yol yatağı, sıra ve etki kutusu;
// araclar/veri/duzeltmeler.geojson'un biçimi.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ARAC_VERI } from '../yollar.ts';
import {
  duzeltmeEtkisi, duzeltmeleriUygula, etkiKutusu, gecisAgirligi, platformUzakligi, yolParcasiKur, yolProfiliKur,
  type PlatformDuzeltmesi, type YolDuzeltmesi,
} from './duzeltme.ts';

const PLATFORM: PlatformDuzeltmesi = {
  tur: 'platform', id: 'p', merkez: { e: 1000, n: 2000 }, eksen: Math.PI / 2, // uzun eksen doğu–batı
  uzun: 115, kisa: 50, h: 1935.5, gecis: 15,
};

test('gecisAgirligi: içeride 1, geçişte smoothstep, dışarıda 0', () => {
  assert.equal(gecisAgirligi(-3, 15), 1);
  assert.equal(gecisAgirligi(0, 15), 1);
  assert.equal(gecisAgirligi(7.5, 15), 0.5);
  assert.equal(gecisAgirligi(15, 15), 0);
  assert.equal(gecisAgirligi(30, 15), 0);
  assert.ok(gecisAgirligi(3, 15) > gecisAgirligi(6, 15));
});

test('platform: dikdörtgen içinde hedef yükseklik, 15 m dışında taban', () => {
  const taban = 1900;
  // Merkez ve köşeye yakın iç nokta
  assert.equal(duzeltmeleriUygula(taban, { e: 1000, n: 2000 }, [PLATFORM]), 1935.5);
  assert.equal(duzeltmeleriUygula(taban, { e: 1057, n: 2024 }, [PLATFORM]), 1935.5);
  // Doğu kenarından 7,5 m dışarıda yarı yarıya
  assert.ok(Math.abs(duzeltmeleriUygula(taban, { e: 1000 + 57.5 + 7.5, n: 2000 }, [PLATFORM]) - (taban + 0.5 * 35.5)) < 1e-9);
  // Kuzey kenarından 15 m ve daha dışarıda değişmez
  assert.equal(duzeltmeleriUygula(taban, { e: 1000, n: 2000 + 25 + 15 }, [PLATFORM]), taban);
  assert.equal(duzeltmeleriUygula(taban, { e: 1200, n: 2000 }, [PLATFORM]), taban);
  // Döndürülmüş platform: uzun eksen 45°
  const d = { ...PLATFORM, eksen: Math.PI / 4 };
  const u = 57.5 / Math.SQRT2;
  assert.ok(platformUzakligi(d, { e: 1000 + u - 1e-6, n: 2000 + u - 1e-6 }) < 1e-9);
  assert.ok(Math.abs(platformUzakligi(d, { e: 1000 + u + 10 / Math.SQRT2, n: 2000 + u + 10 / Math.SQRT2 }) - 10) < 1e-9);
});

/** Doğuya giden, kuzeye doğru %20 enine eğimli, doğuya %5 boyuna eğimli yamaçta düz yol */
function yamacYolu(): { yol: YolDuzeltmesi; taban: (e: number, n: number) => number } {
  const taban = (e: number, n: number) => 1500 + 0.05 * e + 0.2 * (n - 3000);
  const noktalar = [{ e: 0, n: 3000 }, { e: 200, n: 3000 }, { e: 400, n: 3000 }];
  const p = yolParcasiKur(noktalar);
  const { profil } = yolProfiliKur(p, taban, 2, 30);
  return { yol: { tur: 'yol', id: 'y', parcalar: [{ ...p, profil }], yariGenislik: 4, omuz: 8 }, taban };
}

test('yol: yatakta enine eğim sıfır, boyuna eğim korunur; omuz dışında taban', () => {
  const { yol, taban } = yamacYolu();
  for (const e of [10, 150, 390]) {
    const orta = duzeltmeleriUygula(taban(e, 3000), { e, n: 3000 }, [yol]);
    for (const dn of [-3.9, -2, 2, 3.9]) {
      const h = duzeltmeleriUygula(taban(e, 3000 + dn), { e, n: 3000 + dn }, [yol]);
      assert.ok(Math.abs(h - orta) < 1e-9, `e=${e} dn=${dn}: enine eğim kalmış (${h - orta})`);
    }
    // Yerel doğrusal uydurma doğrusal profili aynen korur (uçlarda da)
    assert.ok(Math.abs(orta - taban(e, 3000)) < 1e-6, `e=${e}: profil kaymış ${orta - taban(e, 3000)}`);
    // Omuzun (4 + 8 m) dışında değişmez
    assert.equal(duzeltmeleriUygula(taban(e, 3013), { e, n: 3013 }, [yol]), taban(e, 3013));
    // Omuzda ara değer
    const omuz = duzeltmeleriUygula(taban(e, 3008), { e, n: 3008 }, [yol]);
    assert.ok(omuz > orta && omuz < taban(e, 3008));
  }
  // Yolun ucunun ötesinde, parça boyunca uzaklık sınırda kalır
  assert.equal(duzeltmeEtkisi(yol, { e: 420, n: 3000 }).w, 0);
});

test('yol profili: gürültü yumuşatılır', () => {
  const taban = (e: number) => 1500 + 0.05 * e + (Math.round(e / 2) % 2 === 0 ? 1 : -1);
  const p = yolParcasiKur([{ e: 0, n: 0 }, { e: 600, n: 0 }]);
  const { profil, ham } = yolProfiliKur(p, (e) => taban(e), 2, 30);
  let hamSapma = 0, profilSapma = 0;
  for (let k = 0; k < ham.length; k++) {
    const dogru = 1500 + 0.05 * profil.s[k];
    hamSapma = Math.max(hamSapma, Math.abs(ham[k] - dogru));
    profilSapma = Math.max(profilSapma, Math.abs(profil.h[k] - dogru));
  }
  assert.ok(hamSapma >= 1 - 1e-9);
  assert.ok(profilSapma < 0.1, `profil sapması ${profilSapma}`);
});

test('sıra: sonra gelen düzeltme öncekinin üstüne yazar (yol, sonra platform)', () => {
  const { yol } = yamacYolu();
  const p: PlatformDuzeltmesi = { ...PLATFORM, merkez: { e: 200, n: 3000 }, h: 2000 };
  const q = { e: 200, n: 3000 };
  assert.equal(duzeltmeleriUygula(1234, q, [yol, p]), 2000);
  assert.notEqual(duzeltmeleriUygula(1234, q, [p, yol]), 2000);
});

test('etkiKutusu: ağırlığın sıfırdan büyük olduğu her nokta kutunun içinde', () => {
  const { yol } = yamacYolu();
  for (const dz of [PLATFORM, yol]) {
    const k = etkiKutusu(dz);
    const merkez = dz.tur === 'platform' ? dz.merkez : { e: 200, n: 3000 };
    for (let a = 0; a < 360; a += 5) {
      for (let r = 0; r < 400; r += 1) {
        const q = { e: merkez.e + r * Math.cos((a * Math.PI) / 180), n: merkez.n + r * Math.sin((a * Math.PI) / 180) };
        if (duzeltmeEtkisi(dz, q).w > 0) assert.ok(q.e >= k.eMin && q.e <= k.eMax && q.n >= k.nMin && q.n <= k.nMax);
      }
    }
  }
});

test('duzeltmeler.geojson: her öğede id, tür, kaynak ve durum; türün alanları tam', () => {
  const g = JSON.parse(fs.readFileSync(path.join(ARAC_VERI, 'duzeltmeler.geojson'), 'utf8'));
  assert.equal(g.type, 'FeatureCollection');
  assert.ok(g.features.length >= 1);
  const idler = new Set<string>();
  for (const f of g.features) {
    const p = f.properties;
    assert.equal(f.type, 'Feature');
    assert.ok(p.id && !idler.has(p.id), `id ${p.id}`);
    idler.add(p.id);
    assert.ok(typeof p.kaynak === 'string' && p.kaynak.length > 0, `${p.id}: kaynak`);
    assert.ok(p.durum === 'dogrulandi' || p.durum === 'tahmin', `${p.id}: durum`);
    assert.ok(typeof p.aciklama === 'string' && p.aciklama.length > 0, `${p.id}: aciklama`);
    if (p.tur === 'yol') {
      assert.ok(p.osmSecim?.etiketler && p.osmSecim?.atla);
      assert.ok(p.genislikM > 0 && p.omuzM > 0 && p.profil?.adimM > 0 && p.profil?.sigmaM > 0);
    } else {
      assert.equal(p.tur, 'platform');
      assert.match(p.osm, /^relation\/\d+$/);
      assert.ok(p.yukseklik?.icM < p.yukseklik?.disM && p.gecisM > 0);
    }
  }
});
