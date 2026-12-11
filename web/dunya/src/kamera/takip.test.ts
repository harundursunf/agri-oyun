// Takip kamerası matematiği: kritik sönümlü yay aşmaz ve dt'den bağımsızdır; kol engelde hemen kısalır.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engelliKol, KAMERA, kolGuncelle, kritikSonumlu } from './takip.ts';

test('kritik sönümlü yay: hedefe aşmadan yaklaşır', () => {
  let x = 0;
  let v = 0;
  let onceki = -1;
  for (let i = 0; i < 120; i++) {
    [x, v] = kritikSonumlu(x, v, 10, 11, 1 / 60);
    assert.ok(x <= 10 + 1e-9, `aştı: ${x}`);
    assert.ok(x >= onceki, 'geri gitmemeli');
    onceki = x;
  }
  assert.ok(Math.abs(x - 10) < 1e-3, `2 s'de yaklaşmadı: ${x}`);
});

test('kritik sönümlü yay: kare süresinden bağımsız (60 Hz ile 30 Hz aynı noktaya varır)', () => {
  let a: [number, number] = [0, 0];
  let b: [number, number] = [0, 0];
  for (let i = 0; i < 60; i++) a = kritikSonumlu(a[0], a[1], 5, 6, 1 / 60);
  for (let i = 0; i < 30; i++) b = kritikSonumlu(b[0], b[1], 5, 6, 1 / 30);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9, `${a[0]} ≠ ${b[0]}`);
});

test('kol: engel yaklaşınca hemen kısalır, kalkınca yavaşça açılır', () => {
  assert.equal(kolGuncelle(4, 1.2, 1 / 60), 1.2);
  const acilan = kolGuncelle(1.2, 4, 1 / 60);
  assert.ok(acilan > 1.2 && acilan < 1.4, `açılma ${acilan}`);
  assert.equal(engelliKol(null), KAMERA.kol);
  assert.equal(engelliKol(2), 2 - KAMERA.engelPayi);
  assert.equal(engelliKol(0.1), KAMERA.enKisaKol);
  assert.equal(engelliKol(10), KAMERA.kol);
});

test('zeminKolGuncelle: küçük kısalmayı yok sayar, büyüğünü yumuşak yapar, açılmada kolGuncelle gibi', async () => {
  const { zeminKolGuncelle, kolGuncelle, KAMERA } = await import('./takip.ts');
  // Histerezis içinde: değişmez
  assert.equal(zeminKolGuncelle(4, 4 - KAMERA.kolHisterezis / 2, 1 / 60), 4);
  // Büyük kısalma: tek karede hedefe atlamaz ama hedefe doğru gider
  const k1 = zeminKolGuncelle(4, 2, 1 / 60);
  assert.ok(k1 < 4 && k1 > 2, `tek kare: ${k1}`);
  // 0,5 s sonra hedefe histerezis payı kadar yakın (payın içinde durur; engelPayi 0,3 m bunu karşılar)
  let k = 4;
  for (let i = 0; i < 30; i++) k = zeminKolGuncelle(k, 2, 1 / 60);
  assert.ok(k - 2 <= KAMERA.kolHisterezis && k >= 2, `0,5 s: ${k}`);
  // Açılma kolGuncelle ile aynı
  assert.equal(zeminKolGuncelle(2, 4, 1 / 60), kolGuncelle(2, 4, 1 / 60));
});
