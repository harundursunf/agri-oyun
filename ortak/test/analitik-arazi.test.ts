// Analitik yüzey ve örnek bölge testleri
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { azimut, noktaninKarosu, karoKosesi, kenar } from '../izgara.ts';
import { ANALITIK, analitikEgim, analitikYukseklik } from './analitik-arazi.ts';
import { ORNEK_BOLGE } from './ornek-bolge.ts';

const M = ANALITIK.merkez;
const h = (dx: number, dn: number) => analitikYukseklik(M.e + dx, M.n + dn);

test('düz alan 1.937 m; tümseklerin etkisi < 1e-4 m', () => {
  for (const [dx, dn] of [[0, 0], [0, -40], [60, -60], [-80, 90], [100, 100]]) {
    assert.ok(Math.abs(h(dx, dn) - ANALITIK.duzH) < 1e-4, `(${dx}, ${dn}) → ${h(dx, dn)}`);
  }
});

test('doğuda 30° rampa, kuzeyde 50° yamaç, güneyde 0,3 m basamak', () => {
  assert.ok(Math.abs(analitikEgim(M.e + 130, M.n) - 30) < 0.01);
  assert.ok(Math.abs(analitikEgim(M.e, M.n + 130) - 50) < 0.01);
  assert.ok(Math.abs(h(250, 0) - (ANALITIK.duzH + 30)) < 1e-4);         // plato
  assert.ok(Math.abs(h(0, 250) - (ANALITIK.duzH + 40)) < 1e-4);
  assert.ok(Math.abs(h(0, -150) - h(0, -90) - 0.3) < 1e-5);              // basamak
  assert.ok(Math.abs(h(0, -250) - ANALITIK.duzH) < 1e-4);
});

test('tepeler ve uzak dağ', () => {
  for (const t of ANALITIK.tepeler) {
    assert.ok(Math.abs(h(t.dx, t.dn) - (ANALITIK.duzH + t.yukseklik)) < 0.5, `${t.dx},${t.dn}`);
  }
  const zirve = analitikYukseklik(ANALITIK.dag.e, ANALITIK.dag.n);
  assert.ok(Math.abs(zirve - (ANALITIK.duzH + 3_000)) < 1e-3);
  // Saraydan dağa ızgara azimutu 36,3°, kasabadan 48,3° (MIMARI.md §4.3)
  const derece = (r: number) => (r * 180) / Math.PI;
  assert.ok(Math.abs(derece(azimut(M, ANALITIK.dag)) - 36.3) < 0.1);
  assert.ok(Math.abs(derece(azimut({ e: 420_898, n: 4_378_034 }, ANALITIK.dag)) - 48.3) < 0.1);
});

test('örnek bölge: tetik başlangıçtan 30 m ileride, başlangıç düzde ve oynanabilir alanda', () => {
  const b = ORNEK_BOLGE;
  const tetik = b.tetikler[0];
  assert.equal(tetik.id, 'ishak-pasa-sarayi');
  assert.equal(tetik.tur, 'yer');
  assert.equal(tetik.yer, 'ishak-pasa-sarayi');
  assert.ok(tetik.alan.tur === 'daire');
  if (tetik.alan.tur !== 'daire') return;
  const uzaklik = Math.hypot(tetik.alan.e - b.baslangic.e, tetik.alan.n - b.baslangic.n);
  assert.ok(Math.abs(uzaklik - 30) < 1e-9, `${uzaklik}`);
  // Başlangıç yönü (0 = kuzey) tetiğe bakıyor
  assert.ok(Math.abs(azimut(b.baslangic, tetik.alan) - b.baslangic.yon) < 1e-9);
  assert.ok(Math.abs(b.baslangic.h - ANALITIK.duzH) < 1e-4);
  const [gb, , kd] = b.oynanabilir;
  assert.ok(b.baslangic.e > gb[0] && b.baslangic.e < kd[0] && b.baslangic.n > gb[1] && b.baslangic.n < kd[1]);
  // Yapı tabanı tetiği kapsamaz
  const y = b.yapilar[0];
  assert.ok(Math.abs(tetik.alan.n - y.konum.n) > y.taban.boy / 2 + tetik.alan.yaricap);
});

test('örnek bölge: 16 z=3 kökü oynanabilir alanı ve başlangıcı kapsar', () => {
  const b = ORNEK_BOLGE;
  assert.equal(b.kokler.length, 16);
  const anahtar = new Set(b.kokler.map((k) => `${k.x}/${k.y}`));
  const bas = noktaninKarosu(b.baslangic.e, b.baslangic.n, 3);
  assert.ok(anahtar.has(`${bas.x}/${bas.y}`));
  for (const [e, n] of b.oynanabilir) {
    const k = noktaninKarosu(e, n, 3);
    assert.ok(anahtar.has(`${k.x}/${k.y}`), `${e},${n}`);
  }
  const ilk = karoKosesi(b.kokler[0]);
  assert.deepEqual(ilk, { e: 358_880, n: 4_311_440 });
  assert.equal(kenar(3) * 4, 122_880);
});
