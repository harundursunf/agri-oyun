// onbellek.ts: LRU bayt sınırı hiç aşılmaz

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baytLruKur } from './onbellek.ts';

test('LRU bayt sınırı aşılmaz; en eski çıkar; al() tazeler; sınırdan büyük öğe saklanmaz', () => {
  const cikan: string[] = [];
  const lru = baytLruKur<number>(1_000, (a) => cikan.push(a));
  let tohum = 7;
  const r = () => {
    tohum = (Math.imul(tohum, 48_271) + 1) % 2_147_483_647;
    return tohum / 2_147_483_647;
  };
  for (let i = 0; i < 2_000; i++) {
    const bayt = Math.floor(r() * 400);
    lru.koy(`k${i % 37}`, i, bayt);
    if (r() < 0.3) lru.al(`k${Math.floor(r() * 37)}`);
    assert.ok(lru.bayt <= 1_000, `adım ${i}: ${lru.bayt} bayt`);
  }
  lru.temizle();
  lru.koy('a', 1, 400);
  lru.koy('b', 2, 400);
  lru.al('a');
  lru.koy('c', 3, 400); // b çıkmalı (a tazelendi)
  assert.equal(lru.var('b'), false);
  assert.equal(lru.var('a'), true);
  assert.equal(lru.var('c'), true);
  assert.equal(lru.koy('dev', 4, 1_001), false);
  assert.equal(lru.var('dev'), false);
  assert.equal(lru.bayt, 800);
  assert.ok(cikan.includes('b'));
});
