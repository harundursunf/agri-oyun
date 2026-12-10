// Kademe seçim sırası ve dinamik çözünürlük adımları (MIMARI.md §6.10).
import assert from 'node:assert/strict';
import test from 'node:test';
import { KADEMELER } from '../../../../ortak/sozlesme.ts';
import { altKademe, dinamikCozunurlukKur, gpuButcesi, kademeAdiSec, type KademeGirdisi } from './kalite.ts';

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

// ---------------------------------------------------------------------------
// Dinamik çözünürlük: karar GPU süresine ya da gerçek kare aralığına dayanır, CPU süresine değil
// ---------------------------------------------------------------------------

type Dinamik = ReturnType<typeof dinamikCozunurlukKur>;
interface Kare { araMs: number; cpuMs: number; gpuMs?: number }

/**
 * t0'dan başlayarak süre (ms) boyunca kare besler. Her karenin aralığı k.araMs, hedef aralık hedefAraMs.
 * gpuMs verilirse zaman sorgusu sonucu da gelir. Değişen çarpanları döner.
 */
function besle(d: Dinamik, t0: number, sure: number, hedefAraMs: number, k: Kare | ((i: number) => Kare)): { t: number; olcekler: number[] } {
  const olcekler: number[] = [];
  let t = t0;
  for (let i = 0; t < t0 + sure; i++) {
    const x = typeof k === 'function' ? k(i) : k;
    t += x.araMs;
    if (x.gpuMs !== undefined) d.gpu(x.gpuMs);
    if (d.kare(t, x.araMs, hedefAraMs, x.cpuMs)) olcekler.push(d.olcek);
  }
  return { t, olcekler };
}

const ARA30 = 1000 / 30;
const ARA60 = 1000 / 60;

test('GPU bütçesi: etkin kare aralığının %80\'i', () => {
  assert.equal(gpuButcesi(30), ARA30 * 0.8);
  assert.equal(gpuButcesi(60), ARA60 * 0.8);
  assert.equal(gpuButcesi(0), ARA60 * 0.8, 'sınırsız: 60 Hz varsayılır');
});

test('GPU sorgusu: GPU bütçeyi aşınca her 5 s\'de 0,1 iner, 0,6\'da durur, sonra kademe düşer', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  // Kare zamanında (30 fps), CPU hafif; GPU 30 ms (bütçe 26,7)
  const kare = { araMs: ARA30, cpuMs: 3, gpuMs: 30 };
  const { t, olcekler } = besle(d, 0, 20_500, ARA30, kare);
  assert.deepEqual(olcekler, [0.9, 0.8, 0.7, 0.6]);
  assert.equal(d.son.kaynak, 'gpu');
  assert.equal(d.kademeDusur, false, 'henüz en alttaki pencere bitmedi');
  besle(d, t, 5_100, ARA30, kare);
  assert.equal(d.olcek, 0.6, '0,6\'nın altına inmez');
  assert.equal(d.kademeDusur, true);
  assert.equal(d.son.karar, 'en-alt');
});

test('GPU sorgusu: bütçenin %70\'inin altında adım adım 1\'e döner; arada değişmez', () => {
  const butce = gpuButcesi(30);
  const d = dinamikCozunurlukKur({ gpuButceMs: butce });
  let { t } = besle(d, 0, 10_100, ARA30, { araMs: ARA30, cpuMs: 3, gpuMs: butce * 1.2 }); // iki pencere → 0,8
  assert.equal(d.olcek, 0.8);
  ({ t } = besle(d, t, 5_100, ARA30, { araMs: ARA30, cpuMs: 3, gpuMs: butce * 0.9 })); // bütçe içinde, %70'in üstünde
  assert.equal(d.olcek, 0.8);
  const { olcekler } = besle(d, t, 10_100, ARA30, { araMs: ARA30, cpuMs: 3, gpuMs: butce * 0.5 });
  assert.deepEqual(olcekler, [0.9, 1]);
  assert.equal(d.kademeDusur, false);
});

test('CPU süresi bütçeyi aşsa da kareler zamanında ve GPU hafifse çözünürlük düşmez (eski hata)', () => {
  // Eski karar CPU p95 > cpuP95Ms (düşükte 20 ms) idi: burada CPU 25 ms ama 30 fps tutuyor
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  const { olcekler } = besle(d, 0, 20_000, ARA30, { araMs: ARA30, cpuMs: 25, gpuMs: 8 });
  assert.deepEqual(olcekler, []);
  assert.equal(d.kademeDusur, false);
  const d2 = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) }); // sorgusuz
  assert.deepEqual(besle(d2, 0, 20_000, ARA30, { araMs: ARA30, cpuMs: 25 }).olcekler, []);
});

test('sorgu yoksa: GPU yetişemeyip kareler kaçınca (CPU hafif) çözünürlük düşer (eskiden hiç tetiklenmezdi)', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  // 60 Hz ekranda 30 fps hedefi; GPU yetişemiyor: her kare 3 ekran yenilemesi (50 ms). CPU 2 ms.
  const { olcekler } = besle(d, 0, 20_500, ARA30, { araMs: 50, cpuMs: 2 });
  assert.deepEqual(olcekler, [0.9, 0.8, 0.7, 0.6]);
  assert.equal(d.son.kaynak, 'aralik');
});

test('sorgu yoksa: darboğaz CPU ise çözünürlük düşmez, kademe düşürme önerilir', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  const { olcekler } = besle(d, 0, 10_500, ARA30, { araMs: 50, cpuMs: 45 });
  assert.deepEqual(olcekler, []);
  assert.equal(d.olcek, 1);
  assert.equal(d.kademeDusur, true);
  assert.equal(d.son.karar, 'cpu');
});

test('sorgu yoksa: kaçan kare oranı %5\'in altındaysa (p95) düşmez; boşta seyreltmenin uzun aralığı kaçma sayılmaz', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  // Her 50 karede bir takılma
  const { olcekler } = besle(d, 0, 20_000, ARA30, (i) => ({ araMs: i % 50 === 0 ? 100 : ARA30, cpuMs: 3 }));
  assert.deepEqual(olcekler, []);
  // 15 fps boşta: aralık 66,7 ms ama hedef de 66,7 ms
  assert.deepEqual(besle(d, 20_000, 20_000, 1000 / 15, { araMs: 1000 / 15, cpuMs: 3 }).olcekler, []);
  // 144 Hz ekranda 60 fps hedefinin olağan titremesi (13,9 / 20,8 ms) kaçma değil
  const d2 = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(60) });
  assert.deepEqual(besle(d2, 0, 20_000, ARA60, (i) => ({ araMs: i % 2 ? 1000 / 144 * 2 : 1000 / 144 * 3, cpuMs: 3 })).olcekler, []);
});

test('sorgu yoksa: toparlanma denemesi kare kaçırtırsa geri iner ve sonraki deneme 2, sonra 4 pencere ertelenir', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  // 1,0'da GPU yetişemiyor, 0,9'da yetişiyor: kare aralığı ölçeğe bağlı
  const kare = () => ({ araMs: d.olcek > 0.95 ? 50 : ARA30, cpuMs: 2 });
  const pencereler: number[] = [];
  let t = 0;
  while (d.son.pencere < 12) {
    const p = d.son.pencere;
    while (d.son.pencere === p) {
      const k = kare();
      t += k.araMs;
      d.kare(t, k.araMs, ARA30, k.cpuMs);
    }
    pencereler.push(d.olcek);
  }
  // 1: kaçtı → 0,9 · 2: temiz → dene 1,0 · 3: kaçtı → 0,9 (erteleme 2) · 4, 5: bekle · 6: dene 1,0 · 7: kaçtı → 0,9
  // (erteleme 4) · 8–11: bekle · 12: dene 1,0
  assert.deepEqual(pencereler, [0.9, 1, 0.9, 0.9, 0.9, 1, 0.9, 0.9, 0.9, 0.9, 0.9, 1]);
});

test('pencerede yeterli örnek yoksa karar verilmez', () => {
  const d = dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(30) });
  // 5 s'de 10 kare (500 ms aralık), hepsi kaçmış görünse de < 30 örnek
  assert.deepEqual(besle(d, 0, 20_000, ARA30, { araMs: 500, cpuMs: 2 }).olcekler, []);
  assert.equal(d.son.karar, null);
});
