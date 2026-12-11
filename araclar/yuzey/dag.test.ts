// Dağ düzeltmesi: kar oranı, itme-çekme doldurma ve karo düzeltmesinin bireşimsel verideki davranışı.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAG_AYAR, dagDuzeltmesiUygula, karOrani, type DagIzgarasi, type DagTablosu } from './dag.ts';
import { itCek } from './suzgec.ts';

const KAYA = [1250, 1060, 880] as const;
const KAR = [7000, 7200, 7500] as const;

test('kar oranı: kar, karışım, parlak kaya, gri kaya', () => {
  const f = (p: readonly number[]) => karOrani(p[0], p[1], p[2], KAYA[0], KAYA[1], KAYA[2], KAR);
  assert.ok(Math.abs(f(KAR) - 1) < 1e-9);
  const karisim = (x: number) => KAYA.map((c, i) => c * (1 - x) + KAR[i] * x);
  assert.ok(Math.abs(f(karisim(0.1)) - 0.1) < 1e-9);
  // gölgedeki kar (yarı parlaklık) hâlâ belirgin
  assert.ok(f(KAR.map((v) => v * 0.5)) > 0.3);
  // %30 daha parlak kaya (renk kayması yok) ve aynı parlaklıkta gri kaya kar sayılmaz (fA altında)
  assert.ok(f(KAYA.map((v) => v * 1.3)) < DAG_AYAR.fA);
  assert.ok(f([1200, 1150, 1100]) < DAG_AYAR.fA);
  // koyu kaya negatif
  assert.ok(f(KAYA.map((v) => v * 0.7)) < 0);
});

test('itme-çekme: sabit ve doğrusal alanda delik doldurma', () => {
  const w = 64, h = 48;
  const deger = new Float32Array(w * h), ag = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = x + y * w;
      const delik = (x - 32) ** 2 + (y - 24) ** 2 < 15 ** 2;
      ag[o] = delik ? 0 : 1;
      deger[o] = (100 + 2 * x) * ag[o];
    }
  }
  const [c] = itCek([deger], ag, w, h, 0.3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = x + y * w;
      if (ag[o]) assert.ok(Math.abs(c[o] - (100 + 2 * x)) < 1e-3);
      else assert.ok(Math.abs(c[o] - (100 + 2 * x)) < 25, `(${x}, ${y}) ${c[o]}`);
    }
  }
  const [s] = itCek([new Float32Array(w * h).fill(0).map((_v, i) => 5 * ag[i])], ag, w, h, 0.3);
  for (let o = 0; o < w * h; o++) assert.ok(Math.abs(s[o] - 5) < 1e-4);
});

test('karo düzeltmesi: kar lekesi çevre rengine iner, ayrıntı kalır, kenarda basamak yok, dışarısı değişmez', () => {
  const W = 160, H = 160, px = 15;
  // ızgara: her yerde izin 1, temiz renk KAYA
  const NI = 60, NJ = 60, ar = 60, E0 = -600, N0 = -600;
  const sabit = (v: number) => new Float32Array(NI * NJ).fill(v);
  const z: DagIzgarasi = { E0, N0, ar, NI, NJ, h: sabit(3500), R: sabit(0), G: sabit(0), B: sabit(0), cR: sabit(KAYA[0]), cG: sabit(KAYA[1]), cB: sabit(KAYA[2]), izin: sabit(1), kar: sabit(0) };
  const t: DagTablosu = {
    doymaEsigi: 2600, maviEsigi: 2100, temizEsigi: 1400, maviOranEsigi: 0.8, karUcu: [...KAR], kural: { altSinirM: 4800, kuzeyFarkM: 500, enDikEgimDerece: 40, gecisM: 400 },
    ayar: DAG_AYAR, analizKutusu: { eMin: 0, nMin: 0, eMax: 0, nMax: 0 }, esikKutusu: { eMin: 0, nMin: 0, eMax: 0, nMax: 0 }, istatistik: {},
  };
  const ham = new Float32Array(W * H * 3);
  const gecerli = new Uint8Array(W * H).fill(1);
  const golge = (x: number, y: number) => 1 + 0.2 * Math.sin(x / 3) * Math.cos(y / 4);
  const kar = (x: number, y: number) => x >= 50 && x < 110 && y >= 40 && y < 120; // dikdörtgen leke (basamaklı kenar)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = x + y * W;
      const c = kar(x, y) ? KAR : KAYA;
      for (let k = 0; k < 3; k++) ham[o * 3 + k] = c[k] * golge(x, y);
    }
  }
  const once = ham.slice();
  const s = dagDuzeltmesiUygula({ ham, gecerli, W, H, eSol: 0, nUst: H * px, px, ic: { x0: 0, y0: 0, x1: W, y1: H } }, t, z);
  assert.equal(s.karli, 60 * 80);
  const L = (o: number) => (ham[o * 3] + ham[o * 3 + 1] + ham[o * 3 + 2]) / 3;
  const kayaL = (KAYA[0] + KAYA[1] + KAYA[2]) / 3;
  // lekenin içi: ortalama kaya parlaklığına yakın, ayrıntı (gölge) korunmuş
  let t1 = 0, t2 = 0, n = 0;
  for (let y = 50; y < 110; y++) for (let x = 60; x < 100; x++) { const v = L(x + y * W); t1 += v; t2 += v * v; n++; }
  const ort = t1 / n, sapma = Math.sqrt(t2 / n - ort * ort);
  assert.ok(Math.abs(ort / kayaL - 1) < 0.05, `ortalama ${ort}`);
  assert.ok(sapma / ort > 0.08, `ayrıntı ${sapma / ort}`);
  // kenar: leke sınırının iki yanındaki sütunların ortalaması arasında basamak yok
  const sutun = (x: number) => { let a = 0; for (let y = 50; y < 110; y++) a += L(x + y * W); return a / 60; };
  assert.ok(Math.abs(sutun(49) / sutun(50) - 1) < 0.06, `${sutun(49)} / ${sutun(50)}`);
  assert.ok(Math.abs(sutun(110) / sutun(109) - 1) < 0.06);
  // lekeden uzak kaya değişmez
  for (const [x, y] of [[10, 10], [150, 150], [20, 80]]) {
    const o = x + y * W;
    for (let k = 0; k < 3; k++) assert.equal(ham[o * 3 + k], once[o * 3 + k]);
  }
  // izin 0 iken hiçbir şey değişmez
  const z0 = { ...z, izin: sabit(0) };
  const ham2 = once.slice();
  dagDuzeltmesiUygula({ ham: ham2, gecerli, W, H, eSol: 0, nUst: H * px, px, ic: { x0: 0, y0: 0, x1: W, y1: H } }, t, z0);
  assert.deepEqual(ham2, once);
});
