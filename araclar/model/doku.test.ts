// doku.ts: logo yaması, tek renk, en yakın nokta ve deriye işleme (P7).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriyeIsle, enYakinNokta, govdeUvOrani, inceUcgenler, isinUcgen, ornekle, tekRenk, yamaUygula, YakinIzgara, type Goruntu, type UcgenAgi } from './doku.ts';

function goruntu(en: number, boy: number, renk: (x: number, y: number) => number[]): Goruntu {
  const veri = new Uint8Array(en * boy * 4);
  for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) veri.set(renk(x, y), (y * en + x) * 4);
  return { veri, en, boy };
}
const piksel = (g: Goruntu, x: number, y: number) => [...g.veri.subarray((y * g.en + x) * 4, (y * g.en + x) * 4 + 4)];

test('yamaUygula: logo kaynak bölgeden örtülür, kenar yumuşak, renk çevreye eşlenir', () => {
  // 80 × 40: zemin mavi (40, 60, 120); sağ yarıda 10 × 10 turuncu logo; sol yarı 10 birim açık (kaynak)
  const g = goruntu(80, 40, (x, y) => {
    if (x >= 55 && x < 65 && y >= 15 && y < 25) return [240, 130, 30, 255];
    return x < 40 ? [50, 70, 130, 255] : [40, 60, 120, 255];
  });
  const n = yamaUygula(g, { hedef: [48 / 80, 8 / 40, 72 / 80, 32 / 40], kaynak: [8 / 80, 8 / 40], yumusak: 0.25 });
  assert.equal(n, 24 * 24);
  // logo kalmadı ve renk eşlemesi sayesinde yama sağ yarının rengi (kaynak 10 birim açık olsa da)
  for (let y = 15; y < 25; y++) for (let x = 55; x < 65; x++) assert.deepEqual(piksel(g, x, y), [40, 60, 120, 255], `${x},${y}`);
  // bölge dışı değişmedi
  assert.deepEqual(piksel(g, 47, 20), [40, 60, 120, 255]);
  assert.deepEqual(piksel(g, 5, 5), [50, 70, 130, 255]);
});

test('yamaUygula: renk eşlemesi kapalıyken kaynak olduğu gibi kopyalanır; kenar payında karışım', () => {
  const g = goruntu(40, 20, (x) => (x < 20 ? [200, 0, 0, 255] : [0, 0, 200, 255]));
  yamaUygula(g, { hedef: [20 / 40, 0, 40 / 40, 20 / 20], kaynak: [0, 0], yumusak: 0.25, renkEsle: false });
  assert.deepEqual(piksel(g, 30, 10), [200, 0, 0, 255]);   // ortada tam kaynak
  const kenar = piksel(g, 20, 10);                          // kenarda karışık
  assert.ok(kenar[0] > 0 && kenar[0] < 200 && kenar[2] > 0 && kenar[2] < 200, String(kenar));
});

test('yamaUygula: hatalı bölge reddedilir', () => {
  const g = goruntu(20, 20, () => [0, 0, 0, 255]);
  assert.throws(() => yamaUygula(g, { hedef: [0.5, 0.5, 0.4, 0.9], kaynak: [0, 0] }), /boş bölge/);
  assert.throws(() => yamaUygula(g, { hedef: [0.5, 0.5, 0.9, 0.9], kaynak: [0.7, 0] }), /görüntü dışında/);
  assert.throws(() => yamaUygula(g, { hedef: [0.4, 0.4, 0.8, 0.8], kaynak: [0.2, 0.3] }), /örtüşüyor/);
});

test('tekRenk: RGB tek renge, alfa korunur', () => {
  const g = goruntu(4, 1, (x) => [x * 60, 10, 20, x * 80]);
  tekRenk(g, [1, 0.5, 0]);
  for (let x = 0; x < 4; x++) assert.deepEqual(piksel(g, x, 0), [255, 128, 0, x * 80]);
});

test('ornekle: çift doğrusal, kenarda kenetli', () => {
  const g = goruntu(2, 1, (x) => (x ? [200, 0, 0, 255] : [0, 0, 0, 255]));
  assert.deepEqual(ornekle(g, 0.5, 0.5), [100, 0, 0, 255]);
  assert.deepEqual(ornekle(g, 0, 0), [0, 0, 0, 255]);
  assert.deepEqual(ornekle(g, 1, 1), [200, 0, 0, 255]);
});

test('enYakinNokta: iç bölge, köşe ve kenar', () => {
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [1, 0, 0];
  const c: [number, number, number] = [0, 1, 0];
  const r = enYakinNokta([0.25, 0.25, 0.3], a, b, c);
  assert.deepEqual(r.nokta.map((x) => +x.toFixed(9)), [0.25, 0.25, 0]);
  assert.deepEqual(r.agirlik.map((x) => +x.toFixed(9)), [0.5, 0.25, 0.25]);
  assert.deepEqual(enYakinNokta([-1, -1, 0], a, b, c).agirlik, [1, 0, 0]);
  assert.deepEqual(enYakinNokta([2, -0.5, 0], a, b, c).agirlik, [0, 1, 0]);
  const kenar = enYakinNokta([0.5, -1, 0], a, b, c);
  assert.deepEqual(kenar.nokta.map((x) => +x.toFixed(9)), [0.5, 0, 0]);
  const hipo = enYakinNokta([1, 1, 0], a, b, c);
  assert.deepEqual(hipo.nokta.map((x) => +x.toFixed(9)), [0.5, 0.5, 0]);
});

/** z = 0 düzleminde 1 × 1 kare, UV konumla aynı (v aşağı: y = v) */
function kare(uvKaydir = 0): UcgenAgi {
  return {
    konum: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    uv: [0, 0, 1, 0, 1, 1, 0, 1].map((x, i) => (i % 2 === 0 && x === 1 ? x + uvKaydir : x)),
    indis: [0, 1, 2, 0, 2, 3],
  };
}

test('YakinIzgara: uzaklık sınırı içinde UV, dışında null', () => {
  const iz = new YakinIzgara(kare(), 0.05, 0.01);
  const r = iz.bul([0.3, 0.6, 0.005]);
  assert.ok(r);
  assert.ok(Math.abs(r.uv[0] - 0.3) < 1e-9 && Math.abs(r.uv[1] - 0.6) < 1e-9, String(r.uv));
  assert.ok(Math.abs(r.uzaklik - 0.005) < 1e-9);
  assert.equal(iz.bul([0.3, 0.6, 0.03]), null);
  assert.equal(govdeUvOrani(kare()), 1);
});

test('deriyeIsle: yakın parça deriye boyanır; uzak üçgen ve dikişten geçen üçgen atlanır', () => {
  const deri = goruntu(64, 64, () => [200, 160, 140, 255]);
  const kirmizi = goruntu(4, 4, () => [255, 0, 0, 255]);
  // ortada 0,5 × 0,5'lik kare, deriden 5 mm yukarıda; bir de 10 cm yukarıda bir üçgen
  const parca: UcgenAgi = {
    konum: [0.25, 0.25, 0.005, 0.75, 0.25, 0.005, 0.75, 0.75, 0.005, 0.25, 0.75, 0.005, 0.1, 0.1, 0.1, 0.2, 0.1, 0.1, 0.1, 0.2, 0.1],
    uv: [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1],
    indis: [0, 1, 2, 0, 2, 3, 4, 5, 6],
  };
  const r = deriyeIsle(deri, kare(), parca, kirmizi, { enCokUzaklik: 0.01, agirlik: 1 });
  assert.deepEqual({ ucgen: r.ucgen, islenen: r.islenen, uzak: r.uzak, dikis: r.dikis }, { ucgen: 3, islenen: 2, uzak: 1, dikis: 0 });
  assert.deepEqual(piksel(deri, 32, 32), [255, 0, 0, 255]);
  assert.deepEqual(piksel(deri, 4, 4), [200, 160, 140, 255]);
  // yarı ağırlık ve sabit renk
  const deri2 = goruntu(64, 64, () => [200, 160, 140, 255]);
  deriyeIsle(deri2, kare(), parca, kirmizi, { enCokUzaklik: 0.01, agirlik: 0.5, renk: [0, 0, 0] });
  assert.deepEqual(piksel(deri2, 32, 32), [100, 80, 70, 255]);
  // Gövdenin sağ yarısı UV'de 0,5 kaydırılmış (dikiş x = 0,5'te): dikişin iki yanına düşen üçgen atlanır
  const govde: UcgenAgi = {
    konum: [0, 0, 0, 0.5, 0, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 0, 0, 1, 0, 0, 1, 1, 0, 0.5, 1, 0],
    uv: [0, 0, 0.5, 0, 0.5, 1, 0, 1, 1, 0, 1.5, 0, 1.5, 1, 1, 1].map((x) => x / 1.5),
    indis: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
  };
  const dikisli: UcgenAgi = { konum: [0.4, 0.4, 0.002, 0.6, 0.4, 0.002, 0.6, 0.6, 0.002], uv: [0, 0, 1, 0, 1, 1], indis: [0, 1, 2] };
  const r3 = deriyeIsle(goruntu(32, 32, () => [0, 0, 0, 255]), govde, dikisli, kirmizi, { enCokUzaklik: 0.01, agirlik: 1 });
  assert.equal(r3.dikis, 1);
  assert.equal(r3.piksel, 0);
});

test('deriyeIsle: üst üste binen üçgenler iki kez koyulaştırmaz (katmanda en yüksek alfa)', () => {
  const deri = goruntu(16, 16, () => [200, 200, 200, 255]);
  const yari = goruntu(2, 2, () => [0, 0, 0, 128]);
  const iki: UcgenAgi = {
    konum: [0.1, 0.1, 0.004, 0.9, 0.1, 0.004, 0.9, 0.9, 0.004, 0.1, 0.1, 0.006, 0.9, 0.1, 0.006, 0.9, 0.9, 0.006],
    uv: [0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1],
    indis: [0, 1, 2, 3, 4, 5],
  };
  deriyeIsle(deri, kare(), iki, yari, { enCokUzaklik: 0.01, agirlik: 1 });
  const p = piksel(deri, 12, 6);
  assert.ok(Math.abs(p[0] - 200 * (1 - 128 / 255)) <= 1, String(p));
});

test('isinUcgen ve inceUcgenler: ince kanat (iki yüzü 5 mm arayla) işaretlenir, kalın kutu işaretlenmez', () => {
  assert.equal(isinUcgen([0.2, 0.2, 1], [0, 0, -1], [0, 0, 0], [1, 0, 0], [0, 1, 0]), 1);
  assert.equal(isinUcgen([2, 2, 1], [0, 0, -1], [0, 0, 0], [1, 0, 0], [0, 1, 0]), null);
  // iki paralel kare: z = 0 (yukarı bakar) ve z = −0,005 (aşağı bakar) → ince; 10 cm arayla → değil
  const kanat = (ara: number): UcgenAgi => ({
    konum: [0, 0, 0, 0.1, 0, 0, 0.1, 0.1, 0, 0, 0.1, 0, 0, 0, -ara, 0.1, 0, -ara, 0.1, 0.1, -ara, 0, 0.1, -ara],
    uv: new Array(16).fill(0),
    indis: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6],
  });
  assert.deepEqual([...inceUcgenler(kanat(0.005), 0.015)].sort(), [0, 1, 2, 3]);
  assert.equal(inceUcgenler(kanat(0.1), 0.015).size, 0);
});

test('deriyeIsle: tamUzaklik ötesinde alfa azalır, inceHaric ince parçaya işlemez', () => {
  const kirmizi = goruntu(4, 4, () => [255, 0, 0, 255]);
  const parca = (z: number): UcgenAgi => ({
    konum: [0.25, 0.25, z, 0.75, 0.25, z, 0.75, 0.75, z, 0.25, 0.75, z], uv: [0, 0, 1, 0, 1, 1, 0, 1], indis: [0, 1, 2, 0, 2, 3],
  });
  const d1 = goruntu(32, 32, () => [0, 0, 0, 255]);
  deriyeIsle(d1, kare(), parca(0.015), kirmizi, { enCokUzaklik: 0.02, tamUzaklik: 0.01, agirlik: 1 });
  assert.ok(Math.abs(piksel(d1, 16, 16)[0] - 128) <= 2, String(piksel(d1, 16, 16)));   // yarı yolda yarı alfa
  const d2 = goruntu(32, 32, () => [0, 0, 0, 255]);
  deriyeIsle(d2, kare(), parca(0.005), kirmizi, { enCokUzaklik: 0.02, tamUzaklik: 0.01, agirlik: 1 });
  assert.equal(piksel(d2, 16, 16)[0], 255);
  // gövdeyi 5 mm arayla iki katlı kanat yap: ince → işlenmez
  const govde: UcgenAgi = {
    konum: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, -0.005, 1, 0, -0.005, 1, 1, -0.005, 0, 1, -0.005],
    uv: [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], indis: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6],
  };
  const r = deriyeIsle(goruntu(32, 32, () => [0, 0, 0, 255]), govde, parca(0.003), kirmizi, { enCokUzaklik: 0.006, agirlik: 1, inceHaric: 0.015 });
  assert.equal(r.islenen, 0);
  assert.equal(r.uzak, 2);
});
