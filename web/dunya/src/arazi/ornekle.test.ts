// ornekle.ts: bikübik örnekleme ve en derin karo seçimi (MIMARI.md §10.1 "ornekle (P4)")

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { karoKosesi, kenar } from '../../../../ortak/izgara.ts';
import { akisGzip, karoCoz, karoKodla, karoPaketle } from '../../../../ortak/karo-bicimi.ts';
import type { Karo, KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { catmullRom, enDerinKaro, karoOrnekle, sayiAnahtari } from './ornekle.ts';
import { YUKS_OLCEK, yuksKaroUret } from './sentetikVeri.ts';

/** Pürüzsüz ama doğrusal olmayan bir yüzey (gerçek veriye benzesin diye birkaç ölçekli) */
const yuzey = (e: number, n: number) =>
  1_900 + 120 * Math.sin(e / 2_300) * Math.cos(n / 1_700) + 15 * Math.sin((e + 2 * n) / 310) + 0.004 * (e - 420_000);

test('ornekle: karo kenarının iki yanında değer ve birinci türev eşit (1e-6)', () => {
  for (const z of [5, 8]) {
    const a: KaroAdresi = { z, x: z === 5 ? 24 : 196, y: z === 5 ? 16 : 129 };
    const dogu = yuksKaroUret({ z, x: a.x + 1, y: a.y }, yuzey);
    const kuzey = yuksKaroUret({ z, x: a.x, y: a.y + 1 }, yuzey);
    const ka = yuksKaroUret(a, yuzey);
    const c = karoKosesi(a);
    const kn = kenar(z);
    let enBuyuk = 0;
    for (let s = 0; s <= 200; s++) {
      const t = s / 200;
      // Doğu kenarı (A'nın doğusu = doğu komşunun batısı)
      const e = c.e + kn, n = c.n + t * kn;
      const p = karoOrnekle(ka, e, n)!;
      const q = karoOrnekle(dogu, e, n)!;
      // Kuzey kenarı
      const e2 = c.e + t * kn, n2 = c.n + kn;
      const r = karoOrnekle(ka, e2, n2)!;
      const u = karoOrnekle(kuzey, e2, n2)!;
      for (const [x, y] of [[p, q], [r, u]] as const) {
        enBuyuk = Math.max(enBuyuk, Math.abs(x.h - y.h), Math.abs(x.dE - y.dE), Math.abs(x.dN - y.dN));
      }
    }
    assert.ok(enBuyuk < 1e-6, `z=${z}: kenarda en büyük fark ${enBuyuk}`);
  }
});

test('ornekle: doğrusal yüzeyi birebir verir, türev doğru, alan dışı null', () => {
  const a: KaroAdresi = { z: 6, x: 49, y: 32 };
  // Örnek biriminde doğrusal (u16'da tam sayı kalsın): h = 1000 + 0,3·i + 0,2·j m
  const d = kenar(6) / 256;
  const c = karoKosesi(a);
  const k = yuksKaroUret(a, (e, n) => 1_000 + (0.3 * (e - c.e)) / d + (0.2 * (n - c.n)) / d);
  for (let s = 0; s < 500; s++) {
    const e = c.e + ((s * 7919) % 1000) / 1000 * kenar(6);
    const n = c.n + ((s * 104_729) % 1000) / 1000 * kenar(6);
    const o = karoOrnekle(k, e, n)!;
    // Karoda h = ham·ölçek; ölçek f32 (0,1 → 0,10000000149…), yüzey ham biriminde doğrusal
    const beklenen = YUKS_OLCEK * (10_000 + (3 * (e - c.e)) / d + (2 * (n - c.n)) / d);
    assert.ok(Math.abs(o.h - beklenen) < 1e-6, `h ${o.h} ≠ ${beklenen}`);
    assert.ok(Math.abs(o.dE - (3 * YUKS_OLCEK) / d) < 1e-9 && Math.abs(o.dN - (2 * YUKS_OLCEK) / d) < 1e-9);
  }
  assert.equal(karoOrnekle(k, c.e - 1, c.n + 10), null);
  assert.equal(karoOrnekle(k, c.e + 10, c.n + kenar(6) + 1), null);
  assert.equal(catmullRom(1, 2, 3, 4, 0.5), 2.5);
});

test('ornekle: en derin mevcut veri karosu seçilir', () => {
  const kume = new Set([sayiAnahtari(3, 6, 4), sayiAnahtari(5, 24, 16), sayiAnahtari(8, 196, 129)]);
  // z=10 düğümü z=8 karosunun içinde
  assert.deepEqual(enDerinKaro({ z: 10, x: 196 * 4 + 1, y: 129 * 4 + 3 }, kume), { z: 8, x: 196, y: 129 });
  // z=8 karosunun yanındaki z=10 düğümü: z=5 karosuna düşer
  assert.deepEqual(enDerinKaro({ z: 10, x: 197 * 4, y: 129 * 4 }, kume), { z: 5, x: 24, y: 16 });
  // z=7 düğümü (z=8 karosundan büyük) kendisini kapsayan z=5'i alır
  assert.deepEqual(enDerinKaro({ z: 7, x: 98, y: 64 }, kume), { z: 5, x: 24, y: 16 });
  // z=4 düğümü: z=3 kökü
  assert.deepEqual(enDerinKaro({ z: 4, x: 12, y: 8 }, kume), { z: 3, x: 6, y: 4 });
  assert.equal(enDerinKaro({ z: 4, x: 2, y: 2 }, kume), null);
  // enCokZ sınırı (renk z ≤ 5)
  assert.deepEqual(enDerinKaro({ z: 10, x: 196 * 4, y: 129 * 4 }, kume, 5), { z: 5, x: 24, y: 16 });
});

test('karo: gzip\'li ve önceden açılmış karo yolları aynı karoyu verir', async () => {
  const k: Karo = yuksKaroUret({ z: 5, x: 24, y: 16 });
  const gz = await karoPaketle(k, akisGzip);
  assert.equal(gz[0], 0x1f);
  assert.equal(gz[1], 0x8b);
  const ac = karoKodla(k);
  const ciftGz = await akisGzip.sikistir(gz);
  for (const bayt of [gz, ac, ciftGz]) {
    const c = await karoCoz(bayt, akisGzip);
    assert.deepEqual(c.adres, k.adres);
    assert.equal(c.hMin, k.hMin);
    assert.equal(c.hMax, k.hMax);
    assert.deepEqual(Array.from(c.veri), Array.from(k.veri));
    // Örnekleme de aynı
    const kc = karoKosesi(k.adres);
    assert.deepEqual(karoOrnekle(c, kc.e + 1234.5, kc.n + 4321.25), karoOrnekle(k, kc.e + 1234.5, kc.n + 4321.25));
  }
});
