// P5 fizik testleri (MIMARI.md §10.1, ilk-dilim-plani P5 kabulü): Node'da gerçek Rapier 0.21.0 ile.
//   - görüntü = fizik: analitik ve rastgele CarpismaParcasi'na 1.000 dikey ışın, fark < 1 cm (n=33 ve n=65)
//   - KCC 30° rampayı çıkar, 50° yamacı çıkamaz, 0,3 m basamağı aşar (0,5 m'yi aşamaz)
//   - 6 m/s'de 1.000 adımda zeminden geçmez (ayak ≥ zemin − 0,05 m)
//   - orijin kaydırılınca gövdelerin UTM konumları korunur

import assert from 'node:assert/strict';
import { test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { karoAnahtari, karoKosesi, noktaninKarosu, parcaYuksekligi } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import { ANALITIK, analitikYukseklik } from '../../../../ortak/test/analitik-arazi.ts';
import { kayanOrijinKur } from '../cekirdek/kayanOrijin.ts';
import { KCC, rapierDunyasiKur, type RapierDunyasi, type RapierKarakter } from './rapierDunya.ts';
import { yedekIsin, yedekZemin } from './yedek.ts';
import { KONUM_ADIMI, nicemle, yukseklikAlani } from './yukseklikAlani.ts';

await RAPIER.init();

const M = ANALITIK.merkez;
/** ORNEK_BOLGE ile aynı orijin (tamsayı) */
const ORIJIN: UtmNokta = { e: M.e, n: M.n, h: ANALITIK.duzH };
const INCE_Z = 10;
const AYAK = KCC.ofset + 0.6 + 0.3;
const DT = 1 / 60;

/** Deterministik sözde rastgele (mulberry32) */
function rastgele(tohum: number): () => number {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** z=10 karosu için çarpışma parçası; arazi saplamasıyla aynı kurgu (tabanH = en düşük örnek) */
function parca(x: number, y: number, n: number, f: (e: number, n: number) => number): CarpismaParcasi {
  const adres = { z: INCE_Z, x, y };
  const kose = karoKosesi(adres);
  const aralik = 240 / (n - 1);
  const ham = new Float64Array(n * n);
  let enAz = Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = f(kose.e + i * aralik, kose.n + j * aralik);
      ham[i + j * n] = h;
      if (h < enAz) enAz = h;
    }
  }
  const yukseklik = new Float32Array(n * n);
  for (let s = 0; s < n * n; s++) yukseklik[s] = ham[s] - enAz;
  return { anahtar: karoAnahtari(adres), koseE: kose.e, koseN: kose.n, aralik, n, tabanH: enAz, yukseklik };
}

/** Merkez karonun çevresindeki 3×3 analitik parça */
function cevre(rd: RapierDunyasi, e: number, n: number, adet = 65): CarpismaParcasi[] {
  const k = noktaninKarosu(e, n, INCE_Z);
  const p: CarpismaParcasi[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) p.push(parca(k.x + dx, k.y + dy, adet, analitikYukseklik));
  for (const q of p) rd.araziEkle(q);
  rd.sorgulariGuncelle();
  return p;
}

function zeminH(parcalar: readonly CarpismaParcasi[], e: number, n: number): number {
  for (const p of parcalar) {
    const h = parcaYuksekligi(p, e, n);
    if (h !== null) return h;
  }
  throw new Error(`parça yok: ${e}, ${n}`);
}

/** Merkeze göre (dx doğu, dn kuzey) ayak noktası → kapsül merkezi (yerel) */
function merkez(parcalar: readonly CarpismaParcasi[], dx: number, dn: number): Vector3 {
  const h = zeminH(parcalar, M.e + dx, M.n + dn);
  return new Vector3(dx, h - ORIJIN.h + AYAK, -dn);
}

/** Sabit yatay hızla yürütür; yerçekimi elle */
function yurut(rd: RapierDunyasi, k: RapierKarakter, yon: { x: number; z: number }, hiz: number, adim: number, gozle?: (i: number) => void): void {
  let dusey = 0;
  for (let i = 0; i < adim; i++) {
    dusey -= 9.81 * DT;
    const { yerde } = k.hareketEt({ x: yon.x * hiz * DT, y: dusey * DT, z: yon.z * hiz * DT });
    if (yerde) dusey = 0;
    rd.adim(DT);
    gozle?.(i);
  }
}

test('yükseklik alanı eşlemesi: sütun öncelikli, satır güneye, nicemlenmiş merkez', () => {
  const p = parca(788, 520, 5, (e, n) => (e - 425_120) * 0.01 + (n - 4_374_800) * 0.1);
  const v = yukseklikAlani(p, ORIJIN);
  assert.equal(v.hucre, 4);
  assert.deepEqual(v.olcek, { x: 240, y: 1, z: 240 });
  // merkez E 425.240, N 4.374.920 → yerel x 98, z −32
  assert.equal(v.konum.x, 98);
  assert.equal(v.konum.z, -32);
  // (i=4, j=0) güneydoğu köşe: satır 4, sütun 4 → indis 4 + 4·5
  assert.ok(Math.abs(v.yukseklik[4 + 4 * 5] + v.konum.y - (p.tabanH + p.yukseklik[4] - ORIJIN.h)) < 1e-4);
  // (i=0, j=4) kuzeybatı köşe: satır 0, sütun 0
  assert.ok(Math.abs(v.yukseklik[0] + v.konum.y - (p.tabanH + p.yukseklik[4 * 5] - ORIJIN.h)) < 1e-4);
  assert.equal(nicemle(0.123456789) % KONUM_ADIMI, 0);
});

for (const n of [33, 65]) {
  test(`görüntü = fizik: 1.000 dikey ışın, n=${n}, fark < 1 cm (analitik tepe ve rastgele yüzey)`, () => {
    const rd = rapierDunyasiKur(RAPIER, { orijin: ORIJIN });
    const r = rastgele(n * 7919);
    // Batıdaki 40 m'lik Gauss tepesi (dx −400) ve köşegen yönünü sert sınayan rastgele yüzey
    const tepe = parca(786, 520, n, analitikYukseklik);
    const gurultu = parca(790, 521, n, (e, nn) => 1_950 + 6 * Math.sin(e * 0.37) * Math.cos(nn * 0.23) + 4 * r());
    rd.araziEkle(tepe);
    rd.araziEkle(gurultu);
    rd.sorgulariGuncelle();
    let enBuyuk = 0;
    for (const p of [tepe, gurultu]) {
      for (let k = 0; k < 1_000; k++) {
        const e = p.koseE + r() * 240;
        const nn = p.koseN + r() * 240;
        const beklenen = parcaYuksekligi(p, e, nn)!;
        const bas = { x: e - ORIJIN.e, y: beklenen - ORIJIN.h + 50, z: -(nn - ORIJIN.n) };
        const v = rd.isin(bas, { x: 0, y: -1, z: 0 }, 200);
        assert.ok(v, `ışın boşa gitti: ${e}, ${nn}`);
        const fark = Math.abs(v.nokta.y + ORIJIN.h - beklenen);
        enBuyuk = Math.max(enBuyuk, fark);
        assert.ok(v.normal.y > 0, 'normal yukarı bakmalı');
      }
    }
    console.log(`  n=${n}: 2 × 1.000 ışın, en büyük fark ${(enBuyuk * 1000).toFixed(3)} mm`);
    assert.ok(enBuyuk < 0.01, `en büyük fark ${enBuyuk} m`);
    rd.birak();
  });
}

test('yedek fizik (Rapier öncesi) aynı üçgenleri kullanır ve ışını zemine düşürür', () => {
  const p = parca(786, 520, 65, analitikYukseklik);
  const zemin = (x: number, z: number) => yedekZemin([p], ORIJIN, x, z);
  const e = p.koseE + 101.3;
  const n = p.koseN + 57.9;
  const h = parcaYuksekligi(p, e, n)! - ORIJIN.h;
  assert.ok(Math.abs(zemin(e - ORIJIN.e, -(n - ORIJIN.n))! - h) < 1e-9);
  const v = yedekIsin(zemin, { x: e - ORIJIN.e, y: h + 20, z: -(n - ORIJIN.n) }, { x: 0, y: -1, z: 0 }, 100);
  assert.ok(v && Math.abs(v.nokta.y - h) < 1e-3, `yedek ışın: ${v?.nokta.y} ≠ ${h}`);
});

test('KCC 30° rampayı çıkar', () => {
  const rd = rapierDunyasiKur(RAPIER, { orijin: ORIJIN });
  const pp = cevre(rd, M.e, M.n);
  const k = rd.karakterKur(0.3, 0.6, merkez(pp, 100, 0));
  // KCC eğimde hareketi yüzeye izdüşürür: 30°'de yatay ilerleme ≈ cos²30° = %75
  yurut(rd, k, { x: 1, z: 0 }, 3.5, 35 * 60);
  const ayak = k.konum.y - AYAK + ORIJIN.h;
  // Rampa dx 120'de başlar, 30 m yükselir (dx ≈ 172), sonra düzlük
  assert.ok(k.konum.x > 175, `rampanın üstüne varamadı: dx ${k.konum.x.toFixed(2)}`);
  assert.ok(Math.abs(ayak - (ANALITIK.duzH + 30)) < 0.3, `ayak ${ayak.toFixed(3)} (beklenen ${ANALITIK.duzH + 30})`);
  rd.birak();
});

test('KCC 50° yamacı çıkamaz', () => {
  const rd = rapierDunyasiKur(RAPIER, { orijin: ORIJIN });
  const pp = cevre(rd, M.e, M.n);
  const k = rd.karakterKur(0.3, 0.6, merkez(pp, 0, 100));
  yurut(rd, k, { x: 0, z: -1 }, 3.5, 10 * 60);
  const dn = -k.konum.z;
  const yukselti = k.konum.y - AYAK;
  // Yamaç dn 120'de başlar, 40 m; ızgara örneklemesiyle ilk hücre kısmi eğimli (≤ 3,75 m genişlik)
  assert.ok(dn < 125, `yamaca girdi: dn ${dn.toFixed(2)}`);
  assert.ok(yukselti < 5, `yamaçta ${yukselti.toFixed(2)} m yükseldi`);
  rd.birak();
});

test('KCC 0,3 m basamağı aşar, 0,5 m basamağı aşamaz', () => {
  const rd = rapierDunyasiKur(RAPIER, { orijin: ORIJIN });
  const pp = cevre(rd, M.e, M.n);
  const kutu = (yukseklik: number) => [{
    tur: 'kutu' as const, merkez: [0, yukseklik / 2, 0] as [number, number, number],
    yarim: [3, yukseklik / 2, 2] as [number, number, number], donus: [0, 0, 0, 1] as [number, number, number, number],
  }];
  rd.yapiEkle('basamak-30', kutu(0.3), { e: M.e - 60, n: M.n - 40, h: ANALITIK.duzH }, 0);
  rd.yapiEkle('basamak-50', kutu(0.5), { e: M.e + 60, n: M.n - 40, h: ANALITIK.duzH }, 0);
  rd.sorgulariGuncelle();
  const a = rd.karakterKur(0.3, 0.6, merkez(pp, -60, -46));
  const b = rd.karakterKur(0.3, 0.6, merkez(pp, 60, -46));
  yurut(rd, a, { x: 0, z: -1 }, 1.4, 5 * 60);
  yurut(rd, b, { x: 0, z: -1 }, 1.4, 5 * 60);
  const ayakA = a.konum.y - AYAK;
  const ayakB = b.konum.y - AYAK;
  assert.ok(Math.abs(ayakA - 0.3) < 0.05 && -a.konum.z > -41, `0,3 m basamak: ayak ${ayakA.toFixed(3)}, dn ${(-a.konum.z).toFixed(2)}`);
  assert.ok(Math.abs(ayakB) < 0.05 && -b.konum.z < -41.5, `0,5 m basamak aşıldı: ayak ${ayakB.toFixed(3)}, dn ${(-b.konum.z).toFixed(2)}`);
  rd.birak();
});

test('6 m/s, 1.000 adım: tepe üstünden inip çıkarken zeminden geçmez (ayak ≥ zemin − 0,05)', () => {
  const rd = rapierDunyasiKur(RAPIER, { orijin: ORIJIN });
  const pp = cevre(rd, M.e - 400, M.n);
  for (const [bas, yon] of [[-460, 1], [-340, -1]] as const) {
    const k = rd.karakterKur(0.3, 0.6, merkez(pp, bas, 3));
    let enKotu = Infinity;
    let enYuksek = -Infinity;
    yurut(rd, k, { x: yon, z: 0 }, 6, 1_000, () => {
      const e = ORIJIN.e + k.konum.x;
      const n = ORIJIN.n - k.konum.z;
      const fark = k.konum.y - AYAK + ORIJIN.h - zeminH(pp, e, n);
      enKotu = Math.min(enKotu, fark);
      enYuksek = Math.max(enYuksek, k.konum.y);
    });
    assert.ok(enKotu >= -0.05, `zeminin ${(-enKotu).toFixed(3)} m altına indi`);
    // 100 m istendi; eğimde yatay ilerleme izdüşümle azalır
    assert.ok(Math.abs(k.konum.x - bas) > 85, `yol alınmadı: ${k.konum.x}`);
    assert.ok(enYuksek > 35, 'tepeye çıkmadı');
    k.birak();
  }
  rd.birak();
});

test('kayan orijin: statik gövdeler ve karakter UTM konumlarını korur', () => {
  for (const ilk of [ORIJIN, { e: 425_142.023, n: 4_374_888.349, h: 1_936.7 }]) {
    const orijin = kayanOrijinKur(ilk);
    const rd = rapierDunyasiKur(RAPIER, orijin);
    orijin.kaydirmaDinle((fark) => rd.kaydir(fark));
    const pp = cevre(rd, M.e, M.n);
    rd.yapiEkle('kutu', [{ tur: 'kutu', merkez: [0, 1, 0], yarim: [2, 1, 2], donus: [0, 0, 0, 1] }],
      { e: M.e + 333.3, n: M.n - 123.4, h: 1_937.25 }, 1.1);
    const k = rd.karakterKur(0.3, 0.6, merkez(pp, 10, 10));
    // Karakter 1,1 km yürümüş gibi: orijin kayar
    k.konum.set(1_100.371, 3.25, -30.2);
    k.esitle();
    const once = rd.govdeUtmleri();
    const karakterOnce = orijin.utmye(k.konum);
    assert.equal(orijin.gerekirseKaydir(k.konum), true);
    const sonra = rd.govdeUtmleri();
    const karakterSonra = orijin.utmye(k.konum);
    assert.ok(Math.hypot(karakterSonra.e - karakterOnce.e, karakterSonra.n - karakterOnce.n, karakterSonra.h - karakterOnce.h) < 1e-6);
    assert.ok(Math.hypot(k.konum.x, k.konum.z) < 1, 'karakter yeni orijinin yanında olmalı');
    const tamsayi = Number.isInteger(ilk.e) && Number.isInteger(ilk.n) && Number.isInteger(ilk.h);
    let enBuyuk = 0;
    for (const [ad, p] of once) {
      const q = sonra.get(ad)!;
      const fark = Math.hypot(q.e - p.e, q.n - p.n, q.h - p.h);
      enBuyuk = Math.max(enBuyuk, fark);
    }
    // Tamsayı orijinde (kayanOrijin ilk kaymadan sonra hep tamsayıdır) Rapier konumları birebir korunur;
    // kesirli ilk orijinde ilk kayma float32 çözünürlüğüyle (≤ 2 km'de 6e-5 m) yuvarlanır.
    if (tamsayi) assert.ok(enBuyuk < 1e-6, `tamsayı orijinde gövde UTM farkı ${enBuyuk}`);
    else assert.ok(enBuyuk < 1e-4, `kesirli orijinde gövde UTM farkı ${enBuyuk}`);
    rd.birak();
  }
});
