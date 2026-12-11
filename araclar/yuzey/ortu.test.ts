// Örtü: ağırlıkların toplamı her örnekte 255; .karo gidiş-dönüşü; sınıf eşlemesi; yumuşatma toplamı korur.

import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { KARO_ORNEK } from '../../ortak/izgara.ts';
import { karoAyristir, karoCoz, akisGzip } from '../../ortak/karo-bicimi.ts';
import { agirliklariNicemle, gaussCekirdegi, karoyuKes, ortuKarosuPaketle, seviyeIzgarasi, sinifKanali, yumusat } from './ortu.ts';

function rastgele(tohum: number) {
  let s = tohum >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
}

test('sınıf → kanal eşlemesi (MIMARI.md §5.4)', () => {
  for (const s of [30, 20, 90, 10, 95]) assert.equal(sinifKanali(s), 0);
  for (const s of [60, 100, 70, 80]) assert.equal(sinifKanali(s), 1);
  assert.equal(sinifKanali(40), 2);
  assert.equal(sinifKanali(50), 3);
  assert.equal(sinifKanali(0), 1); // veri yok → çıplak
  assert.equal(sinifKanali(7), 1);
});

test('nicemleme: her örnekte toplam tam 255, rastgele ve köşe durumları', () => {
  const r = rastgele(42);
  const durumlar: number[][] = [[1, 0, 0, 0], [0, 0, 0, 0], [0.25, 0.25, 0.25, 0.25], [1 / 3, 1 / 3, 1 / 3, 0], [0.999, 0.001, 0, 0], [-0.1, 0.5, NaN, 0.6], [1e-9, 1e-9, 1e-9, 1e-9]];
  for (let i = 0; i < 20000; i++) {
    const f = [r(), r(), r(), r()];
    const t = f[0] + f[1] + f[2] + f[3];
    durumlar.push(f.map((x) => x / t));
  }
  for (const f of durumlar) {
    const q = agirliklariNicemle(f[0], f[1], f[2], f[3]);
    const toplam = q[0] + q[1] + q[2] + q[3];
    assert.equal(toplam, 255, `${f} → ${Array.from(q)}`);
    for (let c = 0; c < 4; c++) {
      assert.ok(q[c] >= 0 && q[c] <= 255);
      const x = f[c] > 0 ? f[c] : 0;
      const tt = f.reduce((a, v) => a + (v > 0 ? v : 0), 0) || 1;
      if (f.some((v) => v > 0)) assert.ok(Math.abs(q[c] - (x / tt) * 255) < 1 + 1e-9, `kanal ${c} sapması`);
    }
  }
  // belirleyici: eşit kalanlarda küçük indis önce
  assert.deepEqual(Array.from(agirliklariNicemle(0.25, 0.25, 0.25, 0.25)), [64, 64, 64, 63]);
});

test('Gauss yumuşatma kanal toplamını korur (toplamı 1 olan çekirdek)', () => {
  const c = gaussCekirdegi(1);
  assert.equal(c.length, 7);
  assert.ok(Math.abs(c.reduce((a, v) => a + v, 0) - 1) < 1e-12);
  const r = rastgele(3);
  const w = 40, h = 30;
  const kanallar = [0, 1, 2, 3].map(() => new Float32Array(w * h));
  for (let i = 0; i < w * h; i++) {
    const f = [r(), r(), r(), r()];
    const t = f.reduce((a, v) => a + v, 0);
    for (let k = 0; k < 4; k++) kanallar[k][i] = f[k] / t;
  }
  const y = kanallar.map((k) => yumusat(k, w, h, c));
  for (let i = 0; i < w * h; i++) assert.ok(Math.abs(y[0][i] + y[1][i] + y[2][i] + y[3][i] - 1) < 1e-5);
});

test('örtü .karo gidiş-dönüşü: kesilen karo bayt bayt geri gelir, başlık doğru', async () => {
  const a = { z: 5, x: 24, y: 16 };
  const iz = seviyeIzgarasi(5, [a], 3);
  const r = rastgele(9);
  const oranlar = [0, 1, 2, 3].map(() => new Float32Array(iz.NI * iz.NJ));
  for (let i = 0; i < iz.NI * iz.NJ; i++) {
    const f = [r() * 3, r(), r() * 0.3, r() * 0.5];
    const t = f.reduce((s, v) => s + v, 0);
    for (let k = 0; k < 4; k++) oranlar[k][i] = f[k] / t;
  }
  const veri = karoyuKes(iz, oranlar, a);
  assert.equal(veri.length, KARO_ORNEK * KARO_ORNEK * 4);
  const paket = ortuKarosuPaketle(a, veri);
  assert.equal(paket[0], 0x1f);
  assert.equal(paket[1], 0x8b);
  // node:zlib ile ve tarayıcıdaki akış yoluyla aynı sonuç
  const k1 = karoAyristir(new Uint8Array(zlib.gunzipSync(paket)));
  const k2 = await karoCoz(paket, akisGzip);
  for (const k of [k1, k2]) {
    assert.equal(k.katman, 'ortu');
    assert.deepEqual(k.adres, a);
    assert.equal(k.n, KARO_ORNEK);
    assert.equal(k.kanal, 4);
    assert.deepEqual(Buffer.from(k.veri), Buffer.from(veri));
  }
  for (let i = 0; i < veri.length; i += 4) assert.equal(veri[i] + veri[i + 1] + veri[i + 2] + veri[i + 3], 255);
  // belirleyici paketleme
  assert.deepEqual(Buffer.from(ortuKarosuPaketle(a, veri)), Buffer.from(paket));
});

test('komşu karoların ortak örnekleri aynı seviye ızgarasından gelir ve eşittir', () => {
  const A = { z: 6, x: 47, y: 31 }, B = { z: 6, x: 48, y: 31 }, C = { z: 6, x: 47, y: 32 };
  const iz = seviyeIzgarasi(6, [A, B, C], 3);
  const r = rastgele(11);
  const oranlar = [0, 1, 2, 3].map(() => new Float32Array(iz.NI * iz.NJ).map(() => r()));
  const n = KARO_ORNEK;
  const a = karoyuKes(iz, oranlar, A), b = karoyuKes(iz, oranlar, B), c = karoyuKes(iz, oranlar, C);
  for (let s = 0; s < n; s++) {
    for (let d = 0; d < 3; d++) {
      for (let k = 0; k < 4; k++) {
        assert.equal(a[((256 + d) + s * n) * 4 + k], b[(d + s * n) * 4 + k]);
        assert.equal(a[(s + (256 + d) * n) * 4 + k], c[(s + d * n) * 4 + k]);
      }
    }
  }
});
