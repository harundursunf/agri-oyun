// Gök: RGBE çözücü ve güneş yönü (sentetik HDR'de bilinen piksel).

import assert from 'node:assert/strict';
import test from 'node:test';
import { gunesBul, gunesiSil, gunesMaskesiAcisi, hdrCoz, hdrKodla, ogleGunesYuksekligi, parlaklik, uvYonu } from './gok.ts';

/** RGBE kodlama (tek piksel) */
function rgbe(r: number, g: number, b: number): number[] {
  const m = Math.max(r, g, b);
  if (m < 1e-32) return [0, 0, 0, 0];
  const e = Math.ceil(Math.log2(m) + 1e-9);
  const f = 256 / 2 ** e;
  return [Math.min(255, Math.floor(r * f)), Math.min(255, Math.floor(g * f)), Math.min(255, Math.floor(b * f)), e + 128];
}

function sentetikHdr(W: number, H: number, gunesX: number, gunesY: number, rle: boolean): Uint8Array {
  const bas = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`;
  const parca: number[] = [...Buffer.from(bas, 'latin1')];
  for (let y = 0; y < H; y++) {
    const satir: number[][] = [];
    for (let x = 0; x < W; x++) {
      const gok = 0.5 + 0.3 * (1 - y / H);
      const d = Math.hypot(x - gunesX, y - gunesY);
      const L = d < 1.5 ? 50000 / (1 + d * d) : gok;
      satir.push(rgbe(L, L * 0.98, L * 0.95));
    }
    if (rle) {
      parca.push(2, 2, (W >> 8) & 0xff, W & 0xff);
      for (let k = 0; k < 4; k++) {
        // basit: 128'lik düz parçalar
        for (let x = 0; x < W; x += 128) {
          const n = Math.min(128, W - x);
          parca.push(n);
          for (let i = 0; i < n; i++) parca.push(satir[x + i][k]);
        }
      }
    } else {
      for (const p of satir) parca.push(...p);
    }
  }
  return new Uint8Array(parca);
}

test('RGBE çözücü: düz ve RLE satırlar aynı sonucu verir', () => {
  for (const rle of [false, true]) {
    const g = hdrCoz(sentetikHdr(64, 32, 40, 10, rle));
    assert.equal(g.genislik, 64);
    assert.equal(g.yukseklik, 32);
    const i = (40 + 10 * 64) * 3;
    assert.ok(g.veri[i] > 40000 && g.veri[i] < 60000, `güneş ${g.veri[i]}`);
  }
  const a = hdrCoz(sentetikHdr(64, 32, 40, 10, false));
  const b = hdrCoz(sentetikHdr(64, 32, 40, 10, true));
  assert.deepEqual(Array.from(a.veri), Array.from(b.veri));
});

test('güneş: en parlak piksel ve disk merkezi bilinen konumda', () => {
  const g = hdrCoz(sentetikHdr(128, 64, 96, 16, true));
  const s = gunesBul(g);
  assert.equal(s.x, 96);
  assert.equal(s.y, 16);
  assert.ok(Math.abs(s.merkezX - 96) < 0.01 && Math.abs(s.merkezY - 16) < 0.01);
});

test('uv → yön: üst satır zirve, orta satır ufuk; three.js equirectUv ile tutarlı', () => {
  assert.ok(Math.abs(uvYonu(0.5, 0).yukseklikDerece - 90) < 1e-9);
  assert.ok(Math.abs(uvYonu(0.3, 0.5).yukseklikDerece) < 1e-9);
  // three: u = atan(d.z, d.x)/2π + 0,5 ve v_three = asin(d.y)/π + 0,5 (= 1 − v_görüntü)
  for (const [u, v] of [[0.1, 0.3], [0.62, 0.2], [0.9, 0.45]]) {
    const d = uvYonu(u, v).yonThree;
    const uu = Math.atan2(d[2], d[0]) / (2 * Math.PI) + 0.5;
    const vv = Math.asin(d[1]) / Math.PI + 0.5;
    assert.ok(Math.abs(uu - u) < 1e-9);
    assert.ok(Math.abs(vv - (1 - v)) < 1e-9);
  }
  // u = 0,25 → φ = −π/2 → d = (0, ·, −1): kuzey (−z), azimut 0
  assert.ok(Math.abs(uvYonu(0.25, 0.5).azimutDerece) < 1e-9 || Math.abs(uvYonu(0.25, 0.5).azimutDerece - 360) < 1e-9);
  assert.ok(Math.abs(uvYonu(0.5, 0.5).azimutDerece - 90) < 1e-9); // +x doğu
});

test('öğle güneşi yüksekliği: Doğubayazıt yazın 60–75°', () => {
  const t = ogleGunesYuksekligi(39.52, 196);
  assert.ok(t > 70 && t < 74, `${t}`);
  const a = ogleGunesYuksekligi(39.52, 227);
  assert.ok(a > 60 && a < 67, `${a}`);
});

test('RGBE kodlayıcı: kodla → çöz gidiş-dönüşü (göreli hata < 1/128), tekrar dizileri ve düz parçalar', () => {
  const W = 300, H = 7;
  const veri = new Float32Array(W * H * 3);
  let t = 12345;
  const rast = () => ((t = (t * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < W * H; i++) {
    const x = i % W;
    const v = x < 100 ? 0.37 : x < 200 ? rast() * 1000 : 2 ** Math.floor(rast() * 20 - 10);
    for (let k = 0; k < 3; k++) veri[i * 3 + k] = v * (1 - 0.1 * k);
  }
  veri.fill(0, 0, 9); // siyah piksel
  const g = hdrCoz(hdrKodla({ genislik: W, yukseklik: H, veri }));
  assert.equal(g.genislik, W);
  assert.equal(g.yukseklik, H);
  for (let i = 0; i < veri.length; i++) {
    const m = Math.max(veri[i - (i % 3)], veri[i - (i % 3) + 1], veri[i - (i % 3) + 2]);
    if (m === 0) { assert.equal(g.veri[i], 0); continue; }
    assert.ok(Math.abs(g.veri[i] - veri[i]) <= m / 128, `${i}: ${g.veri[i]} ≠ ${veri[i]}`);
  }
});

test('güneş silme: disk ve çevresindeki parlama silinir, uzak gök değişmez', () => {
  const g = hdrCoz(sentetikHdr(512, 256, 300, 40, true));
  const gb = gunesBul(g);
  const yon = uvYonu((gb.merkezX + 0.5) / g.genislik, (gb.merkezY + 0.5) / g.yukseklik).yonThree;
  const m = gunesMaskesiAcisi(g, yon);
  assert.ok(m.aciDerece >= 2 && m.aciDerece <= 6, `maske ${m.aciDerece}`);
  const s = gunesiSil(g, yon, m.aciDerece);
  const kalan = gunesBul(s.goruntu);
  assert.ok(kalan.parlaklik < 1, `kalan ${kalan.parlaklik}`);
  assert.ok(s.silinenPay > 0.5, `silinen pay ${s.silinenPay}`);
  // güneşten uzak bir piksel aynı; silinen bölge gök düzeyinde
  const i = (20 + 100 * 512) * 3;
  assert.equal(s.goruntu.veri[i], g.veri[i]);
  const j = (300 + 40 * 512) * 3;
  const L = parlaklik(s.goruntu.veri[j], s.goruntu.veri[j + 1], s.goruntu.veri[j + 2]);
  assert.ok(L > 0.5 && L < 0.9, `dolgu ${L}`);
});
