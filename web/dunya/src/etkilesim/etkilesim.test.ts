// Etkileşim testleri (MIMARI.md §6.8, §10.1):
//   - tetik: daire, çokgen, histerezis (12 m'de girer, 14,4 m'ye kadar çıkmaz),
//   - oynanabilir sınır: 60 s boyunca sınıra doğru 'ileri' girdisinden sonra oyuncu çokgenin içinde kalır
//     (P5'in yaya hareket modeline benzeyen ivmeli bir benzetimle ve S0 saplaması gibi anlık hızla).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TETIK_CIKIS_ORANI, type GirdiDurumu, type TetikTanimi } from '../../../../ortak/sozlesme.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';
import { cokgenIcinde, sinirUzakligi } from './cokgen.ts';
import { SINIR, sinirSuzgeciKur } from './sinir.ts';
import { cokgenAlani, cokgenCikisPayi, tetikIcinde, tetikSeciciKur } from './tetik.ts';

const DAIRE: TetikTanimi = {
  id: 'd', tur: 'yer', yer: 'ishak-pasa-sarayi', alan: { tur: 'daire', e: 1_000, n: 2_000, yaricap: 12 }, istem: 'i', kaynak: 'k',
};
const KARE: TetikTanimi = {
  id: 'k', tur: 'yer', yer: 'ishak-pasa-sarayi',
  alan: { tur: 'poligon', noktalar: [[0, 0], [20, 0], [20, 20], [0, 20]] }, istem: 'i', kaynak: 'k',
};
const p = (e: number, n: number) => ({ e, n, h: 0 });

test('tetik: daire 12 m içinde girer, dışında girmez', () => {
  assert.equal(tetikIcinde(DAIRE, p(1_000, 2_000), false), true);
  assert.equal(tetikIcinde(DAIRE, p(1_012, 2_000), false), true);
  assert.equal(tetikIcinde(DAIRE, p(1_000, 2_012.01), false), false);
  assert.equal(TETIK_CIKIS_ORANI, 1.2);
});

test('tetik: histerezis — 12 m’de girer, 14,4 m’ye kadar çıkmaz, 14,41 m’de çıkar', () => {
  const s = tetikSeciciKur([DAIRE]);
  // Getter; assert.equal(…, null) daraltması sonraki satırlara taşınmasın
  const etkin = (): string | null => s.etkin?.id ?? null;
  assert.equal(s.guncelle(p(1_013, 2_000)), false);
  assert.equal(etkin(), null);
  assert.equal(s.guncelle(p(1_012, 2_000)), true, '12 m: girer');
  assert.equal(etkin(), 'd');
  for (const r of [12.5, 13, 14, 14.39, 14.4]) {
    assert.equal(s.guncelle(p(1_000 + r, 2_000)), false, `${r} m: çıkmaz`);
    assert.equal(etkin(), 'd');
  }
  assert.equal(s.guncelle(p(1_014.41, 2_000)), true, '14,41 m: çıkar');
  assert.equal(etkin(), null);
  // Yeniden girmek için yine 12 m
  assert.equal(s.guncelle(p(1_013, 2_000)), false);
  assert.equal(etkin(), null);
});

test('tetik: çokgen içi/dışı ve %20 eşdeğer yarıçap kadar çıkış payı', () => {
  assert.equal(tetikIcinde(KARE, p(10, 10), false), true);
  assert.equal(tetikIcinde(KARE, p(21, 10), false), false);
  assert.equal(cokgenAlani((KARE.alan as { noktalar: [number, number][] }).noktalar), 400);
  const pay = cokgenCikisPayi((KARE.alan as { noktalar: [number, number][] }).noktalar);
  assert.ok(Math.abs(pay - Math.sqrt(400 / Math.PI) * 0.2) < 1e-12);
  assert.equal(tetikIcinde(KARE, p(20 + pay - 0.01, 10), true), true);
  assert.equal(tetikIcinde(KARE, p(20 + pay + 0.01, 10), true), false);
  const s = tetikSeciciKur([KARE]);
  assert.equal(s.guncelle(p(20.5, 10)), false);
  assert.equal(s.guncelle(p(19.5, 10)), true);
  assert.equal(s.guncelle(p(20 + pay - 0.05, 10)), false, 'pay içinde çıkmaz');
  assert.equal(s.guncelle(p(20 + pay + 0.05, 10)), true, 'pay dışında çıkar');
});

test('tetik: örnek bölgenin saray tetiği başlangıçtan 30 m ileride, başlangıç tetikte değil', () => {
  const t = ORNEK_BOLGE.tetikler[0];
  assert.equal(t.yer, 'ishak-pasa-sarayi');
  assert.equal(t.istem, 'İshak Paşa Sarayı · incele [E]');
  assert.equal(tetikIcinde(t, ORNEK_BOLGE.baslangic, false), false);
  if (t.alan.tur !== 'daire') throw new Error('daire bekleniyordu');
  assert.equal(tetikIcinde(t, p(t.alan.e, t.alan.n), false), true);
});

test('çokgen: işaretli sınır uzaklığı ve dışarı normali', () => {
  const kare: [number, number][] = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const s = { mesafe: 0, disE: 0, disN: 0 };
  sinirUzakligi(kare, 50, 90, s);
  assert.ok(Math.abs(s.mesafe - 10) < 1e-9 && Math.abs(s.disN - 1) < 1e-9 && Math.abs(s.disE) < 1e-9);
  sinirUzakligi(kare, 50, 103, s);
  assert.ok(Math.abs(s.mesafe + 3) < 1e-9 && Math.abs(s.disN - 1) < 1e-9);
  sinirUzakligi(kare, 2, 50, s);
  assert.ok(Math.abs(s.mesafe - 2) < 1e-9 && Math.abs(s.disE + 1) < 1e-9);
  sinirUzakligi(kare, 50, 100, s);
  assert.ok(Math.abs(s.mesafe) < 1e-9 && Math.abs(s.disN - 1) < 1e-9, 'tam sınırda kenar normali dışarı');
  sinirUzakligi([], 0, 0, s);
  assert.equal(s.mesafe, Number.POSITIVE_INFINITY);
  assert.equal(cokgenIcinde(kare, 50, 50), true);
});

// --- Oynanabilir sınır benzetimi -------------------------------------------------------------------

type Model = 'yaya' | 'anlik';
/** Hızlar (m/s): P5 yaya (oyuncu/hareket.ts) ve S0 saplaması ile aynı */
const HIZ = { yuru: 1.4, kos: 3.5, hizliKos: 6 };

interface Benzetim {
  e: number; n: number; hiz: number; yuz: number;
  adim(g: GirdiDurumu, kameraYonu: number): void;
}

/** yön: kuzeyden saat yönünde (ortak/izgara.ts); dünya vektörü (e, n) = (sin, cos) */
function benzetimKur(model: Model, e: number, n: number, yuz: number): Benzetim {
  const dt = 1 / 60;
  const b: Benzetim = {
    e, n, hiz: 0, yuz,
    adim(g, kameraYonu) {
      const buyukluk = Math.min(1, Math.hypot(g.ileri, g.sag));
      const sinir = g.hizliKos ? HIZ.hizliKos : g.kos ? HIZ.kos : HIZ.yuru;
      const hedefYon = kameraYonu + Math.atan2(g.sag, g.ileri);
      if (model === 'anlik') {
        b.hiz = buyukluk * sinir;
        if (buyukluk > 1e-3) b.yuz = hedefYon;
      } else {
        // P5 benzeri: hız hedefe ivmeyle (9 m/s²) yaklaşır, frenle (16 m/s²) düşer; yüz girdiye 14 rad/s döner
        const hedef = buyukluk > 0.02 ? sinir * buyukluk : 0;
        b.hiz = hedef > b.hiz ? Math.min(hedef, b.hiz + 9 * dt) : Math.max(hedef, b.hiz - 16 * dt);
        if (buyukluk > 0.02) {
          let fark = ((hedefYon - b.yuz + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
          const enCok = 14 * dt;
          fark = Math.max(-enCok, Math.min(enCok, fark));
          b.yuz += fark;
        }
      }
      b.e += Math.sin(b.yuz) * b.hiz * dt;
      b.n += Math.cos(b.yuz) * b.hiz * dt;
    },
  };
  return b;
}

const GIRDI = (ek: Partial<GirdiDurumu> = {}): GirdiDurumu => ({
  ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye', ...ek,
});

/** Örnek bölgenin oynanabilir kutusu (12 × 12 km) */
const COKGEN = ORNEK_BOLGE.oynanabilir;
const KUZEY = 4_383_000;

/** ana.ts sırası: girdi.oku (süzgeç) → sabit adım → etkilesim.guncelle (konum) */
function kos(model: Model, bas: { e: number; n: number; yuz: number }, kamera: number, g: Partial<GirdiDurumu>, kare: number) {
  const s = sinirSuzgeciKur(COKGEN);
  const o = benzetimKur(model, bas.e, bas.n, bas.yuz);
  s.konum(p(o.e, o.n));
  let enAzMesafe = Number.POSITIVE_INFINITY;
  let uyariGoruldu = false;
  const girdi = GIRDI();
  for (let i = 0; i < kare; i++) {
    Object.assign(girdi, GIRDI(g));
    s.suz(girdi);
    o.adim(girdi, kamera);
    s.konum(p(o.e, o.n));
    enAzMesafe = Math.min(enAzMesafe, s.mesafe);
    uyariGoruldu ||= s.uyari;
  }
  return { o, s, enAzMesafe, uyariGoruldu };
}

const ALTMIS_SN = 60 * 60;

for (const model of ['yaya', 'anlik'] as const) {
  for (const [ad, g] of [['yürüyüş', {}], ['koşu', { kos: true }], ['hızlı koşu', { kos: true, hizliKos: true }]] as const) {
    test(`sınır (${model}, ${ad}): 60 s kuzeye 'ileri' → çokgenin içinde kalır, yavaşlar ve durur`, () => {
      const r = kos(model, { e: 425_142, n: KUZEY - 40, yuz: 0 }, 0, { ileri: 1, ...g }, ALTMIS_SN);
      assert.ok(cokgenIcinde(COKGEN, r.o.e, r.o.n), `dışarı çıktı: n=${r.o.n}`);
      assert.ok(r.enAzMesafe > 0, `en az mesafe ${r.enAzMesafe}`);
      assert.ok(r.s.mesafe < SINIR.durmaM + 1, `sınıra yaklaşmadı: ${r.s.mesafe.toFixed(2)} m`);
      assert.ok(r.uyariGoruldu && r.s.uyari, 'sınır yazısı görünmeli');
      assert.ok(r.o.hiz < 0.05, `durmadı: ${r.o.hiz} m/s`);
    });
  }
  test(`sınır (${model}): sığ açıyla (sınıra 10° yaklaşarak) 60 s hızlı koşu → içeride kalır`, () => {
    // Kamera kuzeydoğuya 80°: hareket doğuya, kuzey bileşeni küçük
    const r = kos(model, { e: 420_000, n: KUZEY - 8, yuz: (80 * Math.PI) / 180 }, (80 * Math.PI) / 180, { ileri: 1, kos: true, hizliKos: true }, ALTMIS_SN);
    assert.ok(cokgenIcinde(COKGEN, r.o.e, r.o.n), `dışarı çıktı: n=${r.o.n}`);
    assert.ok(r.enAzMesafe > 0, `en az mesafe ${r.enAzMesafe}`);
  });
  test(`sınır (${model}): köşeye çapraz 60 s → içeride kalır`, () => {
    const r = kos(model, { e: 429_000 - 30, n: KUZEY - 30, yuz: Math.PI / 4 }, Math.PI / 4, { ileri: 1, kos: true }, ALTMIS_SN);
    assert.ok(cokgenIcinde(COKGEN, r.o.e, r.o.n) && r.enAzMesafe > 0, `dışarı çıktı: ${r.o.e}, ${r.o.n}`);
  });
}

test('sınır: sınırda durdurulan oyuncu geri (içeri) yürüyebilir, sınıra paralel yürüyebilir', () => {
  const s = sinirSuzgeciKur(COKGEN);
  const o = benzetimKur('yaya', 425_142, KUZEY - 10, 0);
  const g = GIRDI();
  const adim = (ek: Partial<GirdiDurumu>, kare: number) => {
    for (let i = 0; i < kare; i++) {
      Object.assign(g, GIRDI(ek));
      s.suz(g);
      o.adim(g, 0);
      s.konum(p(o.e, o.n));
    }
  };
  adim({ ileri: 1 }, 1_500);
  const durma = s.mesafe;
  assert.ok(durma > 0 && durma < SINIR.durmaM + 1, `durma ${durma}`);
  // Geri: içeri doğru serbest
  adim({ ileri: -1 }, 300);
  assert.ok(s.mesafe > durma + 3, `geri gidemedi: ${s.mesafe}`);
  // Yeniden sınıra, sonra yana (doğu, sınıra paralel)
  adim({ ileri: 1 }, 1_500);
  assert.ok(s.mesafe > 0 && s.mesafe < SINIR.durmaM + 1, `yeniden durma ${s.mesafe}`);
  const e0 = o.e;
  adim({ sag: 1 }, 600);
  assert.ok(o.e - e0 > 5, `sınır boyunca yürüyemedi: ${o.e - e0} m`);
  assert.ok(s.mesafe > 0);
});

test('sınır: dışarıdan (eski kayıt, ışınlama) yalnız içeri yürünür', () => {
  const s = sinirSuzgeciKur(COKGEN);
  const o = benzetimKur('yaya', 425_142, KUZEY + 3, 0);
  const g = GIRDI();
  s.konum(p(o.e, o.n));
  for (let i = 0; i < 600; i++) {
    Object.assign(g, GIRDI({ ileri: 1 }));
    s.suz(g);
    o.adim(g, 0);
    s.konum(p(o.e, o.n));
  }
  assert.ok(o.n < KUZEY + 3.1, `daha da dışarı gitti: ${o.n - KUZEY} m`);
  for (let i = 0; i < 600; i++) {
    Object.assign(g, GIRDI({ ileri: -1 }));
    s.suz(g);
    o.adim(g, 0);
    s.konum(p(o.e, o.n));
  }
  assert.ok(s.mesafe > 0, `içeri giremedi: ${s.mesafe}`);
});

test('sınır: uzakta girdiye dokunulmaz', () => {
  const s = sinirSuzgeciKur(COKGEN);
  s.konum(p(425_142, 4_374_848));
  s.konum(p(425_142, 4_374_849));
  const g = GIRDI({ ileri: 1, sag: 0.5 });
  s.suz(g);
  assert.equal(g.ileri, 1);
  assert.equal(g.sag, 0.5);
  assert.equal(s.uyari, false);
});

test('sınır: kamera tahmini elle bakışı (kameraDx) izler ve düz yürüyüşten düzelir', () => {
  const s = sinirSuzgeciKur(COKGEN, 0);
  const g = GIRDI({ kameraDx: 0.5 });
  s.suz(g);
  assert.equal(s.kameraTahmini, 0.5);
  // Gerçek kamera 1,2 rad; oyuncu 'ileri' ile dönmeden yürür → iki hareketli karede tahmin 1,2 olur
  const o = benzetimKur('anlik', 425_142, 4_374_848, 1.2);
  s.konum(p(o.e, o.n));
  for (let i = 0; i < 3; i++) {
    Object.assign(g, GIRDI({ ileri: 1 }));
    s.suz(g);
    o.adim(g, 1.2);
    s.konum(p(o.e, o.n));
  }
  assert.ok(Math.abs(s.kameraTahmini - 1.2) < 1e-6, `tahmin ${s.kameraTahmini}`);
});
