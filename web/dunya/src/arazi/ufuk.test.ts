// ufuk.ts: ufuk açısı ve görünürlük (silüet testi ve "Ağrı Dağı görünüyor mu" raporu için)

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { egrilikDususu, gorunurluk, ornekMesafeleri, ufukAcisi } from './ufuk.ts';

test('ufuk: düz zeminde açı negatif, tek dağda azimut ve açı doğru', () => {
  const duz = () => 1_000;
  const m = ornekMesafeleri(30_000);
  const a = ufukAcisi(0, 0, 1_100, 45, duz, m);
  // En büyük açı en uzak noktada: atan(−100 / 30.000)
  assert.ok(Math.abs(a.aci - (Math.atan(-100 / m[m.length - 1]) * 180) / Math.PI) < 1e-9);
  // 20 km doğuda 2.000 m'lik dar dağ
  const dag = (e: number, n: number) => 1_000 + 2_000 * Math.exp(-((e - 20_000) ** 2 + n ** 2) / (2 * 800 ** 2));
  const acilar = [];
  for (let az = 0; az <= 180; az += 1) acilar.push(ufukAcisi(0, 0, 1_000, az, dag, m).aci);
  const enIyi = acilar.indexOf(Math.max(...acilar));
  assert.equal(enIyi, 90);
  assert.ok(Math.abs(acilar[90] - (Math.atan(2_000 / 20_000) * 180) / Math.PI) < 0.05);
  // Veri biterse ışın durur
  const yarim = (e: number) => (e > 10_000 ? null : 1_000);
  assert.ok(ufukAcisi(0, 0, 1_000, 90, yarim, m).sonMesafe <= 10_000);
});

test('görünürlük: aradaki sırt dağı örterse görünmez; dağın kendi eteği zirveyi örtse de dağ görünür', () => {
  const hedef = { e: 25_000, n: 0 };
  // 25 km'de 3.000 m'lik geniş Gauss dağı (σ = 4 km): zirveden 1 km öncesi zirveden daha büyük açıda
  const dagH = (e: number, n: number) => 1_000 + 2_000 * Math.exp(-((e - 25_000) ** 2 + n ** 2) / (2 * 4_000 ** 2));
  const g0 = gorunurluk({ e: 0, n: 0, h: 1_002 }, hedef, dagH)!;
  assert.equal(g0.gorunur, true);
  assert.equal(g0.zirveAradanYuksek, true);
  assert.ok(g0.dag.aci >= g0.hedefAcisi, 'etek zirveden büyük açıda');
  // 5 km'de 1.600 m'lik sırt (≈ 7,1°): dağın silüeti (≈ 4,6°) altta kalır
  const sirtli = (e: number, n: number) => (Math.abs(e - 5_000) < 200 ? 1_600 : dagH(e, n));
  const g = gorunurluk({ e: 0, n: 0, h: 1_002 }, hedef, sirtli)!;
  assert.ok(Math.abs(g.arada.aci - (Math.atan(598 / 4_800) * 180) / Math.PI) < 0.05, `arada ${g.arada.aci}`);
  assert.equal(g.gorunur, false);
  assert.ok(g.gorunenDikeyM < 0);
  // Alçak sırt: dağ görünür, görünen kısım yüzlerce metre
  const alcak = (e: number, n: number) => (Math.abs(e - 5_000) < 200 ? 1_100 : dagH(e, n));
  const g2 = gorunurluk({ e: 0, n: 0, h: 1_002 }, hedef, alcak)!;
  assert.equal(g2.gorunur, true);
  assert.ok(g2.gorunenDikeyM > 1_000, `görünen ${g2.gorunenDikeyM}`);
  assert.ok(Math.abs(egrilikDususu(25_000) - (25_000 ** 2 * 0.87) / (2 * 6_371_000)) < 1e-9);
  const g3 = gorunurluk({ e: 0, n: 0, h: 1_002 }, hedef, alcak, true)!;
  assert.ok(g3.gorunenDikeyM < g2.gorunenDikeyM);
});
