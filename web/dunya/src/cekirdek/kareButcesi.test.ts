// Kare bütçeli iş kuyruğu (MIMARI.md §6.2): bütçeyi aşmaz, öncelik sırası, ilerleme güvencesi.
import assert from 'node:assert/strict';
import test from 'node:test';
import { kareButcesiKur } from './kareButcesi.ts';

/** Sahte saat: işler süresi kadar ilerletir */
function sahteSaat() {
  const s = { t: 0 };
  return { s, saat: () => s.t };
}

test('eşit süreli işlerde karede çalışan toplam süre bütçeyi aşmaz', () => {
  for (const [isMs, butce] of [[1, 3.5], [1, 3], [0.4, 2], [0.7, 1.5], [2, 2]] as const) {
    const { s, saat } = sahteSaat();
    const k = kareButcesiKur(saat);
    for (let i = 0; i < 100; i++) k.ekle(() => { s.t += isMs; });
    let kare = 0;
    while (k.bekleyen > 0 && kare < 1000) {
      k.calistir(butce);
      assert.ok(k.son.ms <= butce + 1e-9, `iş ${isMs} ms, bütçe ${butce}: karede ${k.son.ms} ms`);
      assert.ok(k.son.is >= 1, 'her karede en az bir iş');
      kare++;
    }
    assert.equal(k.bekleyen, 0);
    assert.equal(kare, Math.ceil(100 / Math.max(1, Math.floor(butce / isMs + 1e-9))));
  }
});

test('değişken süreli işlerde tahmin bütçeyi korur; yalnız tek başına uzun iş aşar', () => {
  const { s, saat } = sahteSaat();
  const k = kareButcesiKur(saat);
  const sureler = [0.5, 0.5, 0.5, 0.5, 3, 0.5, 0.5, 0.5, 0.5, 0.5];
  for (const ms of sureler) k.ekle(() => { s.t += ms; });
  const butce = 2;
  let asan = 0;
  while (k.bekleyen > 0) {
    k.calistir(butce);
    if (k.son.ms > butce) {
      asan++;
      assert.equal(k.son.is, 1, 'bütçeyi yalnız tek başına uzun iş aşabilir');
    }
  }
  assert.equal(asan, 1);
  assert.equal(k.asim, 1);
});

test('öncelik: yüksek önce, eşitlikte ekleme sırası', () => {
  const { saat } = sahteSaat();
  const k = kareButcesiKur(saat);
  const sira: string[] = [];
  k.ekle(() => sira.push('a0'));
  k.ekle(() => sira.push('b5'), 5);
  k.ekle(() => sira.push('c0'));
  k.ekle(() => sira.push('d5'), 5);
  k.ekle(() => sira.push('e9'), 9);
  k.ekle(() => sira.push('f-1'), -1);
  k.calistir(100);
  assert.deepEqual(sira, ['e9', 'b5', 'd5', 'a0', 'c0', 'f-1']);
});

test('boş kuyruk ve hata veren iş', () => {
  const { s, saat } = sahteSaat();
  const k = kareButcesiKur(saat);
  k.calistir(2);
  assert.equal(k.son.is, 0);
  const eski = console.error;
  const hatalar: unknown[] = [];
  console.error = (...a: unknown[]) => void hatalar.push(a);
  try {
    k.ekle(() => { throw new Error('bozuk'); });
    k.ekle(() => { s.t += 0.1; });
    k.calistir(2);
  } finally {
    console.error = eski;
  }
  assert.equal(k.bekleyen, 0, 'hata kuyruğu durdurmaz');
  assert.equal(hatalar.length, 1);
});
