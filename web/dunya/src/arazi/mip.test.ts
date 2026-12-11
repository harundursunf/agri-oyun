// mip.ts: renk katmanının mip zinciri (sRGB'ye duyarlı)

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mipZinciri } from './mip.ts';

test('mip: seviye boyları, düz renk korunur, siyah-beyaz ortalaması doğrusal uzayda', () => {
  const boy = 8;
  const duz = new Uint8Array(boy * boy * 4);
  for (let i = 0; i < duz.length; i += 4) duz.set([200, 150, 90, 255], i);
  const z = mipZinciri(duz, boy);
  assert.deepEqual(z.map((s) => s.length / 4), [64, 16, 4, 1]);
  for (const s of z) assert.deepEqual(Array.from(s.subarray(0, 4)), [200, 150, 90, 255]);
  // Dama: siyah ve beyaz → doğrusal 0,5 → sRGB 188
  const dama = new Uint8Array(2 * 2 * 4);
  dama.set([0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
  const m = mipZinciri(dama, 2);
  assert.equal(m[1][0], 188);
  assert.equal(m[1][3], 255);
  // srgb=false: doğrusal ortalama
  assert.equal(mipZinciri(dama, 2, false)[1][0], 128);
});
