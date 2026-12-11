// agKur.ts: düğüm ağı, etek halkası, paylaşılan indis, köşegen GB-KD, görüntü = çarpışma parçası,
// yukseklik() ile çizilen üçgenlerin aynılığı (MIMARI.md §6.5, plan P4 kabul ölçütleri)

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { karoKosesi, kenar, parcaYuksekligi } from '../../../../ortak/izgara.ts';
import type { KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { dugumAgiKur, etekDerinligi, etekKaynagi, etekKoseSayisi, izgaraKoseSayisi, paylasilanIndis, type DugumAgi } from './agKur.ts';
import { enDerinKaro, karoOrnekle, sayiAnahtari } from './ornekle.ts';
import { sentetikKarolar, yuksKaroUret } from './sentetikVeri.ts';

/** Sentetik veriden düğüm kurar (işçinin yaptığı gibi: en derin karodan bikübik) */
function kur(adres: KaroAdresi, hucre: number): DugumAgi {
  const kume = new Set<number>();
  for (const [z, l] of Object.entries(sentetikKarolar('yuks'))) for (const [x, y] of l) kume.add(sayiAnahtari(Number(z), x, y));
  const ka = enDerinKaro(adres, kume)!;
  const k = yuksKaroUret(ka);
  return dugumAgiKur(adres, hucre, (e, n, c) => karoOrnekle(k, e, n, c) !== null);
}

/** Saray çevresinde z=10 düğümü (rampa: E +120…+300 m, z=8 verisi) */
const Z10: KaroAdresi = { z: 10, x: Math.floor((425_142 + 200 - 236_000) / 240), y: Math.floor((4_374_888 - 4_250_000) / 240) };

test('agKur: köşe sayısı (h+1)², etek halkası, konum düğüm merkezine göre', () => {
  for (const hucre of [32, 64]) {
    const ag = kur(Z10, hucre);
    const k = hucre + 1;
    assert.equal(izgaraKoseSayisi(hucre), k * k);
    assert.equal(ag.konum.length, (k * k + etekKoseSayisi(hucre)) * 3);
    assert.equal(ag.normal.length, ag.konum.length);
    assert.equal(ag.yuzey.yukseklik.length, k * k);
    assert.equal(ag.yuzey.n, k);
    const aralik = kenar(10) / hucre;
    assert.equal(ag.yuzey.aralik, aralik);
    // Köşeler düğüm merkezine göre ±kenar/2
    assert.equal(ag.konum[0], -kenar(10) / 2);
    assert.equal(ag.konum[2], kenar(10) / 2);
    const kose = karoKosesi(Z10);
    assert.equal(ag.merkezE, kose.e + kenar(10) / 2);
    // Etek: kaynak köşenin aynısı, 2 × aralık aşağıda
    const etek = etekDerinligi(aralik);
    for (let t = 0; t < etekKoseSayisi(hucre); t++) {
      const kaynak = etekKaynagi(hucre, t);
      const h = k * k + t;
      assert.equal(ag.konum[h * 3], ag.konum[kaynak * 3]);
      assert.equal(ag.konum[h * 3 + 2], ag.konum[kaynak * 3 + 2]);
      assert.ok(Math.abs(ag.konum[h * 3 + 1] - (ag.konum[kaynak * 3 + 1] - etek)) < 1e-3);
      // Kaynak köşe gerçekten kenarda
      const i = kaynak % k, j = Math.floor(kaynak / k);
      assert.ok(i === 0 || j === 0 || i === hucre || j === hucre);
    }
  }
});

test('agKur: indis paylaşımı, köşegen GB-KD, üçgen yönleri', () => {
  for (const hucre of [32, 64]) {
    const a = paylasilanIndis(hucre);
    const b = paylasilanIndis(hucre);
    assert.deepEqual(a, b, 'her düğümde aynı indis');
    const k = hucre + 1;
    const toplamKose = k * k + 4 * k;
    assert.equal(a.length, (2 * hucre * hucre + 8 * hucre) * 3);
    assert.ok(a.every((v) => v < toplamKose));
    // Izgara hücreleri: GB-GD-KD ve GB-KD-KB; GD-KB köşegeni hiç yok
    for (let j = 0; j < hucre; j++) {
      for (let i = 0; i < hucre; i++) {
        const c = (i + j * hucre) * 6;
        const gb = i + j * k;
        assert.deepEqual(Array.from(a.subarray(c, c + 6)), [gb, gb + 1, gb + k + 1, gb, gb + k + 1, gb + k]);
      }
    }
    // Yön: ağ üçgenleri yukarı, etek üçgenleri dışa bakar
    const ag = kur(Z10, hucre);
    const p = ag.konum;
    const v = (s: number) => [p[s * 3], p[s * 3 + 1], p[s * 3 + 2]];
    for (let t = 0; t < a.length; t += 3) {
      const [x0, y0, z0] = v(a[t]), [x1, y1, z1] = v(a[t + 1]), [x2, y2, z2] = v(a[t + 2]);
      const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0, wx = x2 - x0, wy = y2 - y0, wz = z2 - z0;
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      if (t < 2 * hucre * hucre * 3) {
        assert.ok(ny > 0, 'ağ üçgeni yukarı bakmalı');
      } else {
        // Etek: dış normal, üçgen merkezinin düğüm merkezinden uzaklaşma yönünde
        const cx = (x0 + x1 + x2) / 3, cz = (z0 + z1 + z2) / 3;
        assert.ok(nx * cx + nz * cz > 0, 'etek üçgeni dışa bakmalı');
      }
    }
  }
});

test('agKur: CarpismaParcasi.yukseklik + tabanH ile düğüm köşe yükseklikleri arasındaki fark 0 (n=33 ve 65)', () => {
  for (const hucre of [32, 64]) {
    const ag = kur(Z10, hucre);
    const p = ag.yuzey;
    assert.equal(p.n, hucre + 1);
    assert.equal(p.anahtar, `10/${Z10.x}/${Z10.y}`);
    let fark = 0;
    for (let s = 0; s < p.n * p.n; s++) {
      fark = Math.max(fark, Math.abs(p.yukseklik[s] - ag.konum[s * 3 + 1]));
      const i = s % p.n, j = Math.floor(s / p.n);
      const h = parcaYuksekligi(p, p.koseE + i * p.aralik, p.koseN + j * p.aralik)!;
      assert.ok(Math.abs(h - (p.tabanH + ag.konum[s * 3 + 1])) < 1e-9, `köşe (${i}, ${j})`);
    }
    assert.equal(fark, 0, 'görüntü ve çarpışma aynı Float32 değerleri');
    assert.equal(p.tabanH, ag.tabanH);
  }
});

/** Çizilen üçgenlerden (paylaşılan indis + konum) doğrudan yükseklik: noktayı içeren üçgeni arar */
function cizilenYukseklik(ag: DugumAgi, indis: Uint16Array | Uint32Array, e: number, n: number): number | null {
  const x = e - ag.merkezE, z = -(n - ag.merkezN);
  const p = ag.konum;
  const ucgenSayisi = 2 * ag.hucre * ag.hucre;
  for (let t = 0; t < ucgenSayisi * 3; t += 3) {
    const a = indis[t], b = indis[t + 1], c = indis[t + 2];
    const ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3], bz = p[b * 3 + 2], cx = p[c * 3], cz = p[c * 3 + 2];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
    const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    const l3 = 1 - l1 - l2;
    if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) {
      return ag.tabanH + l1 * p[a * 3 + 1] + l2 * p[b * 3 + 1] + l3 * p[c * 3 + 1];
    }
  }
  return null;
}

test('yukseklik(): 1.000 rastgele noktada çizilen üçgenlerle fark < 1 mm', () => {
  const hucre = 32;
  const ag = kur(Z10, hucre);
  const indis = paylasilanIndis(hucre);
  const kose = karoKosesi(Z10);
  let tohum = 12_345;
  const rastgele = () => {
    tohum = (Math.imul(tohum, 1_103_515_245) + 12_345) >>> 0;
    return tohum / 4_294_967_296;
  };
  let enBuyuk = 0;
  for (let s = 0; s < 1_000; s++) {
    const e = kose.e + rastgele() * kenar(10);
    const n = kose.n + rastgele() * kenar(10);
    const a = parcaYuksekligi(ag.yuzey, e, n)!;
    const b = cizilenYukseklik(ag, indis, e, n)!;
    enBuyuk = Math.max(enBuyuk, Math.abs(a - b));
  }
  assert.ok(enBuyuk < 1e-3, `en büyük fark ${enBuyuk} m`);
});

test('agKur: komşu düğümlerin ortak kenar köşeleri aynı yükseklikte (aynı karo, aynı örnek)', () => {
  const a = kur(Z10, 64);
  const b = kur({ z: 10, x: Z10.x + 1, y: Z10.y }, 64);
  const k = 65;
  for (let j = 0; j < k; j++) {
    const ha = a.tabanH + a.yuzey.yukseklik[64 + j * k];
    const hb = b.tabanH + b.yuzey.yukseklik[j * k];
    assert.ok(Math.abs(ha - hb) < 1e-3, `kenar köşesi ${j}: ${ha} ≠ ${hb}`);
  }
});

test('ebeveynYuksekligi: düzlemde kendisi; tek indisli köşede komşu çift köşelerin ortalaması; etek aşağıda', async () => {
  const { ebeveynYuksekligi, etekKaynagi, izgaraKoseSayisi } = await import('./agKur.ts');
  const hucre = 4, k = hucre + 1, etek = 2;
  // Eğik düzlem: üst düğümün yüzeyi de aynı düzlem
  const duz = new Float32Array(k * k);
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) duz[i + j * k] = 3 * i + 5 * j;
  const e1 = ebeveynYuksekligi(duz, hucre, etek);
  for (let s = 0; s < k * k; s++) assert.ok(Math.abs(e1[s] - duz[s]) < 1e-5, `düzlem ${s}`);
  // Tek indisli köşede tepe: üst düğüm onu görmez
  const tepe = new Float32Array(k * k);
  tepe[1 + 2 * k] = 10; // (1, 2): i tek, j çift
  const e2 = ebeveynYuksekligi(tepe, hucre, etek);
  assert.equal(e2[1 + 2 * k], 0);
  assert.equal(e2[0 + 2 * k], 0);
  // Etek köşeleri: kaynak köşeninkinin etek kadar altı
  const iz = izgaraKoseSayisi(hucre);
  for (let t = 0; t < 4 * k; t++) assert.ok(Math.abs(e1[iz + t] - (e1[etekKaynagi(hucre, t)] - etek)) < 1e-5);
});
