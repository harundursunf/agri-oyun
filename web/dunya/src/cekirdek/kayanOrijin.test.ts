// kayanOrijin testleri: kaydırmadan sonra UTM konumları < 1e-6 m korunur (MIMARI.md §10.1)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { KAYMA_ESIGI_M, kayanOrijinKur } from './kayanOrijin.ts';

const SARAY = { e: 425_142.023, n: 4_374_888.349, h: 1_936.7 };

test('yerele ve utmye birbirinin tersi; eksenler x doğu, y yukarı, z güney', () => {
  const o = kayanOrijinKur(SARAY);
  const v = o.yerele({ e: SARAY.e + 10, n: SARAY.n + 20, h: SARAY.h + 3 }, new Vector3());
  assert.ok(Math.abs(v.x - 10) < 1e-9 && Math.abs(v.y - 3) < 1e-9 && Math.abs(v.z + 20) < 1e-9);
  const p = o.utmye(v);
  assert.ok(Math.abs(p.e - (SARAY.e + 10)) < 1e-9 && Math.abs(p.n - (SARAY.n + 20)) < 1e-9);
});

test('eşiğin altında kaymaz; yatayda ya da düşeyde eşiği aşınca kayar', () => {
  const o = kayanOrijinKur(SARAY);
  let cagri = 0;
  o.kaydirmaDinle(() => cagri++);
  assert.equal(o.gerekirseKaydir(new Vector3(700, 0, -700)), false);   // 990 m
  assert.equal(o.gerekirseKaydir(new Vector3(0, 999, 0)), false);
  assert.equal(cagri, 0);
  assert.equal(o.gerekirseKaydir(new Vector3(800, 0, -800)), true);    // 1.131 m
  assert.equal(cagri, 1);
  assert.equal(o.gerekirseKaydir(new Vector3(0, KAYMA_ESIGI_M + 1, 0)), true);
  assert.equal(cagri, 2);
});

test('yeni orijin oyuncunun UTM konumunun 1 m\'ye yuvarlanmış hâli', () => {
  const o = kayanOrijinKur(SARAY);
  const oyuncu = new Vector3(1_500.4, 12.6, -250.7);
  const utm = o.utmye(oyuncu);
  o.gerekirseKaydir(oyuncu);
  assert.deepEqual(o.orijin, { e: Math.round(utm.e), n: Math.round(utm.n), h: Math.round(utm.h) });
});

test('kaydırmadan sonra bütün nesnelerin UTM konumu < 1e-6 m korunur (20 km yürüyüş)', () => {
  const o = kayanOrijinKur(SARAY);
  // Saraydan uzak dağa doğru dağılmış nesneler
  const utmler = [
    SARAY,
    { e: 425_200.5, n: 4_374_900.25, h: 1_940.125 },
    { e: 439_846.04, n: 4_394_912.067, h: 5_118.7 },
    { e: 430_000.001, n: 4_380_000.999, h: 2_100.5 },
  ];
  const nesneler = utmler.map((p) => o.yerele(p, new Vector3()));
  const oyuncu = new Vector3();
  o.kaydirmaDinle((fark) => {
    for (const v of nesneler) v.add(fark);
    oyuncu.add(fark);
  });
  // Oyuncu kuzeydoğuya 20 km, yukarı 3 km yürür; her adımda gerekirse kaydırılır
  let kayma = 0;
  const adim = new Vector3(3.1, 0.6, -4.2);
  for (let i = 0; i < 5_000; i++) {
    oyuncu.add(adim);
    if (o.gerekirseKaydir(oyuncu)) kayma++;
    assert.ok(Math.hypot(oyuncu.x, oyuncu.z) <= KAYMA_ESIGI_M + 10 && Math.abs(oyuncu.y) <= KAYMA_ESIGI_M + 10);
  }
  assert.ok(kayma >= 20, `kayma ${kayma}`);
  utmler.forEach((p, i) => {
    const q = o.utmye(nesneler[i]);
    const hata = Math.max(Math.abs(q.e - p.e), Math.abs(q.n - p.n), Math.abs(q.h - p.h));
    assert.ok(hata < 1e-6, `nesne ${i}: ${hata} m`);
  });
  // Oyuncunun UTM'si, adımların toplamıyla aynı
  const beklenen = { e: SARAY.e + 5_000 * 3.1, n: SARAY.n + 5_000 * 4.2, h: SARAY.h + 5_000 * 0.6 };
  const q = o.utmye(oyuncu);
  assert.ok(Math.abs(q.e - beklenen.e) < 1e-6 && Math.abs(q.n - beklenen.n) < 1e-6 && Math.abs(q.h - beklenen.h) < 1e-6);
});

test('dinleyiciden çıkılabilir; sıra kayıt sırasıdır', () => {
  const o = kayanOrijinKur(SARAY);
  const sira: string[] = [];
  o.kaydirmaDinle(() => sira.push('arazi'));
  const cik = o.kaydirmaDinle(() => sira.push('yapi'));
  o.kaydirmaDinle(() => sira.push('oyuncu'));
  o.gerekirseKaydir(new Vector3(2_000, 0, 0));
  assert.deepEqual(sira, ['arazi', 'yapi', 'oyuncu']);
  cik();
  o.gerekirseKaydir(new Vector3(2_000, 0, 0));
  assert.deepEqual(sira, ['arazi', 'yapi', 'oyuncu', 'arazi', 'oyuncu']);
});
