// Kar kuralı: IoU bilinen maskelerde doğru; kalibrasyon bilinen kuralı geri bulur.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { KarKurali } from '../../ortak/sozlesme.ts';
import { egimVeKuzeylik, iou, karIkili, karKalibreEt, karYumusak, yumusakIou, type KarOrnekleri } from './kar.ts';

test('IoU bilinen maskelerde doğru', () => {
  assert.deepEqual(iou([1, 1, 0, 0], [1, 1, 0, 0]), { kesisim: 2, birlesim: 2, iou: 1 });
  assert.deepEqual(iou([1, 0, 0, 0], [0, 1, 0, 0]), { kesisim: 0, birlesim: 2, iou: 0 });
  assert.deepEqual(iou([1, 1, 1, 0], [0, 1, 1, 1]), { kesisim: 2, birlesim: 4, iou: 0.5 });
  assert.deepEqual(iou([0, 0], [0, 0]), { kesisim: 0, birlesim: 0, iou: 1 });
  assert.deepEqual(iou([true, false, true], [1, 1, 1]), { kesisim: 2, birlesim: 3, iou: 2 / 3 });
  // 10 × 10 ızgarada iki kare: 6×6 ve 6×6, 3 sütun kaydırılmış → kesişim 18, birleşim 54
  const a = new Uint8Array(100), b = new Uint8Array(100);
  for (let y = 2; y < 8; y++) for (let x = 0; x < 6; x++) a[x + y * 10] = 1;
  for (let y = 2; y < 8; y++) for (let x = 3; x < 9; x++) b[x + y * 10] = 1;
  const r = iou(a, b);
  assert.equal(r.kesisim, 18);
  assert.equal(r.birlesim, 54);
  assert.ok(Math.abs(r.iou - 1 / 3) < 1e-12);
  assert.throws(() => iou([1], [1, 0]));
});

test('yumuşak IoU: ikili maskelerde IoU ile aynı', () => {
  const a = [1, 1, 1, 0, 0], b = [0, 1, 1, 1, 0];
  assert.equal(yumusakIou(a, b), iou(a, b).iou);
  assert.equal(yumusakIou([0.5], [0.25]), 0.5);
});

test('eğim ve kuzeylik: kuzeye bakan yamaç +1, güneye −1, düzlük 0', () => {
  // h kuzeye doğru azalıyorsa (∂h/∂n < 0) yamaç kuzeye bakar
  const k = egimVeKuzeylik(0, -1);
  assert.ok(Math.abs(k.egim - 45) < 1e-9);
  assert.ok(Math.abs(k.kuzeylik - 1) < 1e-12);
  assert.ok(Math.abs(egimVeKuzeylik(0, 1).kuzeylik + 1) < 1e-12);
  assert.equal(egimVeKuzeylik(0, 0).kuzeylik, 0);
  assert.ok(Math.abs(egimVeKuzeylik(-1, 0).kuzeylik) < 1e-12); // doğuya bakan
});

/** Koni biçimli sentetik dağ: zirve 5.000 m, yarıçap 8 km'de 2.000 m */
function koni(): KarOrnekleri {
  const N = 121, ar = 60;
  const h = new Float64Array(N * N), egim = new Float64Array(N * N), kuzeylik = new Float64Array(N * N), oran = new Float64Array(N * N);
  const yuk = (x: number, y: number) => 5000 - 3000 * Math.min(1, Math.hypot(x, y) / 8000) + 200 * Math.sin(x / 700) * Math.cos(y / 900);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i - 60) * ar, y = (j - 60) * ar;
      const o = i + j * N;
      h[o] = yuk(x, y);
      const e = egimVeKuzeylik((yuk(x + 1, y) - yuk(x - 1, y)) / 2, (yuk(x, y + 1) - yuk(x, y - 1)) / 2);
      egim[o] = e.egim;
      kuzeylik[o] = e.kuzeylik;
    }
  }
  return { h, egim, kuzeylik, oran };
}

test('kalibrasyon: bilinen kuralla üretilmiş maskeyi geri bulur (IoU ≈ 1)', () => {
  const o = koni();
  const gercek: KarKurali = { altSinirM: 4200, kuzeyFarkM: 250, enDikEgimDerece: 90, gecisM: 0 };
  for (let i = 0; i < o.h.length; i++) o.oran[i] = karIkili(gercek, o.h[i], o.egim[i], o.kuzeylik[i]) ? 1 : 0;
  const s = karKalibreEt(o, { kuzeyFarkM: [0, 125, 250, 375, 500], enDikEgimDerece: [30, 60, 90], gecisM: [0, 50, 100], maskeEsigi: 0.5 });
  assert.ok(s.iou > 0.99, `iou ${s.iou}`);
  assert.equal(s.kural.kuzeyFarkM, 250);
  assert.ok(Math.abs(s.kural.altSinirM - 4200) <= 40, `altSinir ${s.kural.altSinirM}`);
  // geçiş: en iyinin 0,01 içindeki en geniş
  assert.ok(s.yumusakIou >= s.yumusakIouEnYuksek - 0.01 - 1e-12);
  for (const e of s.gecisEgrisi) if (e.gecisM > s.kural.gecisM) assert.ok(e.yumusakIou < s.yumusakIouEnYuksek - 0.01);
});

test('kalibrasyon belirleyici ve yumuşak geçişi yumuşak maskeden seçer', () => {
  const o = koni();
  const gercek: KarKurali = { altSinirM: 4000, kuzeyFarkM: 0, enDikEgimDerece: 90, gecisM: 200 };
  for (let i = 0; i < o.h.length; i++) o.oran[i] = karYumusak(gercek, o.h[i], o.egim[i], o.kuzeylik[i]);
  const arama = { kuzeyFarkM: [0, 100], enDikEgimDerece: [90], gecisM: [0, 100, 200, 300], maskeEsigi: 0.5 };
  const a = karKalibreEt(o, arama);
  const b = karKalibreEt(o, arama);
  assert.deepEqual(a, b);
  // yumuşak IoU eğrisinin tepesi gerçek geçişte
  const tepe = a.gecisEgrisi.reduce((x, e) => (e.yumusakIou > x.yumusakIou ? e : x));
  assert.equal(tepe.gecisM, 200);
  assert.ok(a.kural.gecisM >= 200 && a.kural.gecisM <= 300);
  assert.ok(Math.abs(a.kural.altSinirM - 4000) <= 40);
});
