// Kademe seçim sırası ve dinamik çözünürlük adımları (MIMARI.md §6.10).
import assert from 'node:assert/strict';
import test from 'node:test';
import { KADEMELER } from '../../../../ortak/sozlesme.ts';
import { altKademe, dinamikCozunurlukKur, kademeAdiSec, type KademeGirdisi } from './kalite.ts';

const taban: KademeGirdisi = { param: null, ayarlar: null, oneri: null, dokunmatik: false, bellekGB: 8 };

test('seçim sırası: ?kalite > agri-ayarlar-1 > oturum önerisi > sezgi', () => {
  const hepsi = { ...taban, param: 'yuksek', ayarlar: '{"kalite":"dusuk"}', oneri: 'orta' };
  assert.deepEqual(kademeAdiSec(hepsi), { ad: 'yuksek', kaynak: 'param' });
  assert.deepEqual(kademeAdiSec({ ...hepsi, param: null }), { ad: 'dusuk', kaynak: 'kayit' });
  assert.deepEqual(kademeAdiSec({ ...hepsi, param: null, ayarlar: null }), { ad: 'orta', kaynak: 'oneri' });
  assert.deepEqual(kademeAdiSec(taban), { ad: 'orta', kaynak: 'sezgi' });
});

test('geçersiz ?kalite ve bozuk ayar sonrakine düşer', () => {
  assert.equal(kademeAdiSec({ ...taban, param: 'ultra', ayarlar: '{"kalite":"yuksek"}' }).ad, 'yuksek');
  assert.equal(kademeAdiSec({ ...taban, ayarlar: '{bozuk' }).kaynak, 'sezgi');
  assert.equal(kademeAdiSec({ ...taban, ayarlar: '"orta"' }).kaynak, 'sezgi');
  assert.equal(kademeAdiSec({ ...taban, ayarlar: '{"kalite":"cok"}' }).kaynak, 'sezgi');
});

test('sezgi: dokunmatik ya da deviceMemory ≤ 4 ise düşük, değilse orta', () => {
  assert.equal(kademeAdiSec({ ...taban, dokunmatik: true }).ad, 'dusuk');
  assert.equal(kademeAdiSec({ ...taban, bellekGB: 4 }).ad, 'dusuk');
  assert.equal(kademeAdiSec({ ...taban, bellekGB: 2 }).ad, 'dusuk');
  assert.equal(kademeAdiSec({ ...taban, bellekGB: 8 }).ad, 'orta');
  assert.equal(kademeAdiSec({ ...taban, bellekGB: undefined }).ad, 'orta');
});

test('alt kademe', () => {
  assert.equal(altKademe('yuksek'), 'orta');
  assert.equal(altKademe('orta'), 'dusuk');
  assert.equal(altKademe('dusuk'), null);
});

/** t0'dan başlayarak süre (ms) boyunca 60 Hz'te kareMs örnekleri verir; değişen kararları döner */
function besle(d: ReturnType<typeof dinamikCozunurlukKur>, t0: number, sure: number, kareMs: number): { t: number; olcekler: number[] } {
  const olcekler: number[] = [];
  let t = t0;
  for (; t < t0 + sure; t += 1000 / 60) if (d.ornekle(t, kareMs)) olcekler.push(d.olcek);
  return { t, olcekler };
}

test('dinamik çözünürlük: bütçe aşılınca her 5 s\'de 0,1 iner, 0,6\'da durur, sonra kademe düşer', () => {
  const butce = KADEMELER.dusuk.cpuP95Ms;
  const d = dinamikCozunurlukKur({ hedefMs: butce });
  const { t, olcekler } = besle(d, 0, 21_000, butce * 1.5);
  assert.deepEqual(olcekler, [0.9, 0.8, 0.7, 0.6]);
  assert.equal(d.olcek, 0.6);
  assert.equal(d.kademeDusur, false, 'henüz en alttaki pencere bitmedi');
  besle(d, t, 5_100, butce * 1.5);
  assert.equal(d.olcek, 0.6, '0,6\'nın altına inmez');
  assert.equal(d.kademeDusur, true);
});

test('dinamik çözünürlük: bütçenin %70\'inin altında adım adım 1\'e döner; arada değişmez', () => {
  const butce = 20;
  const d = dinamikCozunurlukKur({ hedefMs: butce });
  let { t } = besle(d, 0, 10_100, 30); // iki pencere → 0,8
  assert.equal(d.olcek, 0.8);
  ({ t } = besle(d, t, 5_100, butce * 0.9)); // bütçe içinde ama %70'in üstünde: değişmez
  assert.equal(d.olcek, 0.8);
  const { olcekler } = besle(d, t, 10_100, butce * 0.5);
  assert.deepEqual(olcekler, [0.9, 1]);
  assert.equal(d.kademeDusur, false);
});

test('dinamik çözünürlük: p95 kullanılır, ara sıra takılma tek başına düşürmez', () => {
  const d = dinamikCozunurlukKur({ hedefMs: 10 });
  let t = 0;
  let degisti = false;
  for (let i = 0; i < 320; i++, t += 1000 / 60) degisti = d.ornekle(t, i % 50 === 0 ? 40 : 5) || degisti;
  assert.equal(degisti, false);
  assert.equal(d.olcek, 1);
});
