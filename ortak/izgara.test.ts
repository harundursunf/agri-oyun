// izgara.ts testleri: adres ve köşe hesabı, örnek konumu, yerel ↔ UTM, rotation.y = π − yon (MIMARI.md §10.1)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Object3D, Vector3 } from 'three';
import {
  anahtardanAdres, azimut, cocukKarolar, dugumAraligi, KARO_ORNEK, karoAnahtari, karoKosesi, kenar, kosegenliYukseklik,
  noktaninKarosu, parcaYuksekligi,
  ornekIndisi, ornekKonumu, sahneDonusundenYon, ustKaro, utmdenYerele, vektordenYon, veriAraligi, yereldenUtme,
  yonSahneDonusu, yonVektoru,
} from './izgara.ts';
import { IZGARA } from './sozlesme.ts';
import { utmye } from './utm.ts';

const yakin = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;

test('kenar ve aralıklar (MIMARI.md §4.2 tablosu)', () => {
  assert.equal(kenar(0), 245_760);
  assert.equal(kenar(3), 30_720);
  assert.equal(kenar(4), 15_360);
  assert.equal(kenar(5), 7_680);
  assert.equal(kenar(10), 240);
  assert.equal(veriAraligi(5), 30);
  assert.equal(veriAraligi(3), 120);
  assert.equal(dugumAraligi(5, 64), 120);
  assert.equal(dugumAraligi(10, 64), 3.75);
  assert.equal(dugumAraligi(10, 32), 7.5);
  assert.equal(KARO_ORNEK, 259);
});

test('örnek z=5 karoları (MIMARI.md §4.2)', () => {
  const z5 = (e: number, n: number) => { const a = noktaninKarosu(e, n, 5); return [a.x, a.y]; };
  assert.deepEqual(z5(425_142, 4_374_888), [24, 16]);              // saray
  assert.deepEqual(z5(420_898, 4_378_034), [24, 16]);              // Doğubayazıt
  assert.deepEqual(z5(439_846, 4_394_912), [26, 18]);              // Ağrı Dağı zirvesi
  const meteor = utmye(39.420705, 44.402006);
  assert.deepEqual(z5(meteor.e, meteor.n), [27, 14]);              // Meteor Çukuru
});

test('yakın kutu ve ufuk kutusu köşeleri (MIMARI.md §4.3)', () => {
  assert.deepEqual(karoKosesi({ z: 4, x: 10, y: 6 }), { e: 389_600, n: 4_342_160 });
  assert.deepEqual(karoKosesi({ z: 4, x: 16, y: 11 }), { e: 481_760, n: 4_418_960 });
  assert.deepEqual(karoKosesi({ z: 3, x: 4, y: 2 }), { e: 358_880, n: 4_311_440 });
  assert.deepEqual(karoKosesi({ z: 3, x: 8, y: 6 }), { e: 481_760, n: 4_434_320 });
});

test('adres ↔ köşe ↔ anahtar, üst ve çocuklar', () => {
  const a = { z: 7, x: 98, y: 66 };
  const c = karoKosesi(a);
  assert.deepEqual(noktaninKarosu(c.e, c.n, 7), a);
  assert.deepEqual(noktaninKarosu(c.e + kenar(7) - 1e-6, c.n + kenar(7) - 1e-6, 7), a);
  assert.deepEqual(noktaninKarosu(c.e + kenar(7), c.n, 7), { z: 7, x: 99, y: 66 });
  assert.equal(karoAnahtari(a), '7/98/66');
  assert.deepEqual(anahtardanAdres('7/98/66'), a);
  assert.throws(() => anahtardanAdres('7/98'));
  for (const cocuk of cocukKarolar(a)) assert.deepEqual(ustKaro(cocuk), a);
  const [gb, gd, kb, kd] = cocukKarolar(a);
  assert.deepEqual(karoKosesi(gb), c);
  assert.ok(karoKosesi(gd).e > c.e && karoKosesi(kb).n > c.n && karoKosesi(kd).e > c.e);
});

test('örnek konumu: önlük ve paylaşılan kenar', () => {
  const a = { z: 5, x: 24, y: 16 };
  const k = karoKosesi(a);
  assert.deepEqual(ornekKonumu(a, 1, 1), k);                                    // ilk iç örnek köşede
  assert.deepEqual(ornekKonumu(a, 0, 0), { e: k.e - 30, n: k.n - 30 });          // önlük
  assert.deepEqual(ornekKonumu(a, 257, 1), { e: k.e + 7_680, n: k.n });          // doğu kenarı
  // Komşu karonun ilk iç örneği bu karonun doğu kenar örneğiyle aynı noktada
  assert.deepEqual(ornekKonumu({ z: 5, x: 25, y: 16 }, 1, 1), ornekKonumu(a, 257, 1));
  assert.equal(ornekIndisi(2, 3), 2 + 3 * 259);
  assert.equal(ornekIndisi(2, 3, 259, 4, 1), (2 + 3 * 259) * 4 + 1);
});

test('yerel ↔ UTM: x doğu, y yukarı, z güney', () => {
  const o = { e: 425_142, n: 4_374_888, h: 1_937 };
  const v = utmdenYerele({ e: 425_152, n: 4_374_898, h: 1_940 }, o, { x: 0, y: 0, z: 0 });
  assert.deepEqual(v, { x: 10, y: 3, z: -10 });
  assert.deepEqual(yereldenUtme(v, o), { e: 425_152, n: 4_374_898, h: 1_940 });
  const t = utmdenYerele({ e: 425_000, n: 4_375_000, h: 2_000 }, o, new Vector3());
  assert.ok(t instanceof Vector3 && t.x === -142 && t.z === -112);
});

test('rotation.y = π − yon: +z\'ye bakan model yon doğrultusuna döner', () => {
  const m = new Object3D();
  for (const yon of [0, Math.PI / 2, Math.PI, 1.234, 5.5]) {
    m.rotation.set(0, yonSahneDonusu(yon), 0);
    m.updateMatrixWorld(true);
    const bakis = new Vector3(0, 0, 1).applyQuaternion(m.quaternion);   // glTF ileri ekseni +z
    const beklenen = yonVektoru(yon);
    assert.ok(yakin(bakis.x, beklenen.x, 1e-12) && yakin(bakis.z, beklenen.z, 1e-12), `yon ${yon}`);
    assert.ok(yakin(sahneDonusundenYon(m.rotation.y), yon, 1e-12));
  }
  assert.deepEqual(yonVektoru(0), { x: 0, z: -1 });                       // kuzey −z
  assert.ok(yakin(yonVektoru(Math.PI / 2).x, 1) && yakin(yonVektoru(Math.PI / 2).z, 0)); // doğu +x
  assert.ok(yakin(vektordenYon(1, 0), Math.PI / 2));
  assert.ok(yakin(vektordenYon(0, 1), Math.PI));
  assert.ok(yakin(azimut({ e: 0, n: 0 }, { e: 0, n: 10 }), 0));
  assert.ok(yakin(azimut({ e: 0, n: 0 }, { e: -10, n: 0 }), 1.5 * Math.PI));
});

test('saraydan Ağrı Dağı zirvesine ızgara azimutu ≈ 36,3° (MIMARI.md §4.3)', () => {
  const saray = { e: 425_142, n: 4_374_888 };
  const zirve = { e: 439_846, n: 4_394_912 };
  const derece = (azimut(saray, zirve) * 180) / Math.PI;
  assert.ok(Math.abs(derece - 36.3) < 0.1, `${derece}`);
  assert.ok(Math.abs(Math.hypot(zirve.e - saray.e, zirve.n - saray.n) - 24_840) < 10);
});

test('IZGARA sabitleri', () => {
  assert.equal(IZGARA.kokBoyut, 256 * 960);
  assert.equal(IZGARA.kokE, 236_000);
  assert.equal(IZGARA.kokN, 4_250_000);
});

test('GB-KD köşegeni: köşelerde değerler, köşegende iki üçgen aynı, parça dışı null', () => {
  const [hGB, hGD, hKB, hKD] = [1, 2, 4, 8];
  assert.equal(kosegenliYukseklik(hGB, hGD, hKB, hKD, 0, 0), 1);
  assert.equal(kosegenliYukseklik(hGB, hGD, hKB, hKD, 1, 0), 2);
  assert.equal(kosegenliYukseklik(hGB, hGD, hKB, hKD, 0, 1), 4);
  assert.equal(kosegenliYukseklik(hGB, hGD, hKB, hKD, 1, 1), 8);
  // Köşegen üzerinde (u = v) GB-KD doğrusu: 1 + t·7
  for (const t of [0.25, 0.5, 0.75]) {
    assert.ok(yakin(kosegenliYukseklik(hGB, hGD, hKB, hKD, t, t), 1 + 7 * t));
    assert.ok(yakin(kosegenliYukseklik(hGB, hGD, hKB, hKD, t, t + 1e-12), 1 + 7 * t, 1e-9));
  }
  // Diğer köşegende (GD-KB) değil: orta nokta GB-KD ortalaması
  assert.ok(yakin(kosegenliYukseklik(hGB, hGD, hKB, hKD, 0.5, 0.5), (hGB + hKD) / 2));

  const n = 3;
  const p = {
    anahtar: '10/0/0', koseE: 1000, koseN: 2000, aralik: 2, n, tabanH: 1937.5,
    yukseklik: new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]),
  };
  assert.equal(parcaYuksekligi(p, 1000, 2000), 1937.5);
  assert.equal(parcaYuksekligi(p, 1004, 2004), 1937.5 + 8);                  // kuzeydoğu köşe
  assert.equal(parcaYuksekligi(p, 1002, 2002), 1937.5 + 4);                  // orta örnek
  assert.equal(parcaYuksekligi(p, 999.9, 2000), null);
  assert.equal(parcaYuksekligi(p, 1000, 2004.1), null);
});
