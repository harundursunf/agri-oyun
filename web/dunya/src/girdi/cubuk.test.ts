// Sanal çubuğun açı ve büyüklük matematiği (P5 kabulü)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUBUK, cubukDurumu, merkeziSurukle } from './cubuk.ts';

const yakin = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;
const R = CUBUK.yaricap;

test('ayarlar plandaki değerler: %85 ötesi koşu, yarıçap 56 px, ölü bölge %12', () => {
  // Plan (P5 ayrıntısı) ve MIMARI.md §6.7: koşu eşiği %85. Sabitten okuyan testler eşik değişince de geçer;
  // bu yüzden değerler burada sayıyla sabitlenir.
  assert.equal(CUBUK.kosEsigi, 0.85);
  assert.equal(CUBUK.yaricap, 56);
  assert.equal(CUBUK.oluBolge, 0.12);
  // Varsayılan ayarla, sayılarla: 56 px'in %84'ü yürüyüş, %86'sı koşu
  assert.equal(cubukDurumu(0, -56 * 0.84).kos, false);
  assert.equal(cubukDurumu(0, -56 * 0.86).kos, true);
  assert.equal(cubukDurumu(0, -56 * 0.6).kos, false);
  // Yürüyüş bölgesinin ortası (%48,5) yarım hız
  assert.ok(yakin(cubukDurumu(0, -56 * 0.485).ileri, 0.5));
});

test('ölü bölgede hareket yok', () => {
  const d = cubukDurumu(R * 0.05, -R * 0.05);
  assert.equal(d.ileri, 0);
  assert.equal(d.sag, 0);
  assert.equal(d.kos, false);
  assert.ok(d.buyukluk > 0 && d.buyukluk < CUBUK.oluBolge);
});

test('açı: yukarı ileri, sağ +π/2, aşağı π, sol −π/2', () => {
  assert.ok(yakin(cubukDurumu(0, -R).aci, 0));
  assert.ok(yakin(cubukDurumu(R, 0).aci, Math.PI / 2));
  assert.ok(yakin(Math.abs(cubukDurumu(0, R).aci), Math.PI));
  assert.ok(yakin(cubukDurumu(-R, 0).aci, -Math.PI / 2));
  const capraz = cubukDurumu(R, -R);
  assert.ok(yakin(capraz.aci, Math.PI / 4));
  assert.ok(yakin(capraz.ileri, capraz.sag) && capraz.ileri > 0);
});

test('büyüklük: yürüyüş bölgesi 0..1\'e açılır, %85 ötesi koşu ve tam büyüklük', () => {
  const esik = cubukDurumu(0, -R * CUBUK.oluBolge);
  assert.ok(yakin(esik.ileri, 0));
  const yari = cubukDurumu(0, -R * ((CUBUK.oluBolge + CUBUK.kosEsigi) / 2));
  assert.ok(yakin(yari.ileri, 0.5), `yarı yol ${yari.ileri}`);
  assert.equal(yari.kos, false);
  const sinirAlti = cubukDurumu(0, -R * (CUBUK.kosEsigi - 1e-6));
  assert.equal(sinirAlti.kos, false);
  assert.ok(sinirAlti.ileri > 0.999);
  const kos = cubukDurumu(R * 0.9 * Math.sin(1), -R * 0.9 * Math.cos(1));
  assert.equal(kos.kos, true);
  assert.ok(yakin(Math.hypot(kos.ileri, kos.sag), 1));
  assert.ok(yakin(kos.aci, 1));
  // Yarıçapın dışı 1'de kırpılır
  const uzak = cubukDurumu(0, -R * 3);
  assert.equal(uzak.buyukluk, 1);
  assert.ok(yakin(uzak.ileri, 1));
});

test('dinamik merkez: parmak yarıçapı aşınca merkez ardından gelir, topuz kenarda kalır', () => {
  const m = merkeziSurukle({ x: 100, y: 100 }, { x: 100 + R + 30, y: 100 }, R);
  assert.ok(yakin(m.x, 130) && yakin(m.y, 100));
  const icerde = merkeziSurukle({ x: 100, y: 100 }, { x: 120, y: 90 }, R);
  assert.deepEqual(icerde, { x: 100, y: 100 });
  const d = cubukDurumu(100 + R + 30 - m.x, 0);
  assert.ok(yakin(d.buyukluk, 1));
});
