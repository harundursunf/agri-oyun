// lod.ts: zorunlu 3×3 z=10 bölgesi her konumda var, bölünme derinlik sınırına uyuyor, kaplama deliksiz ve
// örtüşmesiz, çocuk hazır değilse ebeveyn çizilir. Ayrıca kademe başına düğüm sayısı (bilgi; README'de).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IZGARA, KADEMELER, type KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { kenar } from '../../../../ortak/izgara.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';
import { INCE_Z, bosSecim, lodSec, zorunluBolge, zorunluyuKeser, type LodAyari } from './lod.ts';
import { enDerinKaro, sayiAnahtari } from './ornekle.ts';
import { sentetikKarolar } from './sentetikVeri.ts';

const kume = new Set<number>();
for (const [z, l] of Object.entries(sentetikKarolar('yuks'))) for (const [x, y] of l) kume.add(sayiAnahtari(Number(z), x, y));
const icDerinlik = new Map<number, number>();
for (const s of kume) {
  const y = s % 1024, r = (s - y) / 1024, x = r % 1024, z = (r - x) / 1024;
  for (let zz = z - 1; zz >= 0; zz--) {
    const k = sayiAnahtari(zz, Math.floor(x / 2 ** (z - zz)), Math.floor(y / 2 ** (z - zz)));
    if ((icDerinlik.get(k) ?? -1) < z) icDerinlik.set(k, z);
  }
}
const enDerinZ = (z: number, x: number, y: number) =>
  Math.min(INCE_Z, Math.max(icDerinlik.get(sayiAnahtari(z, x, y)) ?? -1, enDerinKaro({ z, x, y }, kume)?.z ?? -1) + 2);

function ayar(lodKatsayisi: number, hazir: (z: number, x: number, y: number) => boolean, e: number, n: number, gorunur: LodAyari['gorunur'] = null): LodAyari {
  return {
    kokler: ORNEK_BOLGE.kokler, lodKatsayisi, enDerinZ,
    sinir: (_z, _x, _y, ust, c) => { c.hMin = 1_900; c.hMax = 2_000; void ust; },
    hazir, gorunur, zorunlu: zorunluBolge(e, n),
  };
}

const coz = (s: number): KaroAdresi => {
  const y = s % 1024, r = (s - y) / 1024, x = r % 1024;
  return { z: (r - x) / 1024, x, y };
};

test('LOD: zorunlu 3×3 z=10 düğümü her konumda var; kaplama deliksiz ve örtüşmesiz', () => {
  const M = ORNEK_BOLGE.orijin;
  let tohum = 99;
  const r = () => {
    tohum = (Math.imul(tohum, 1_664_525) + 1_013_904_223) >>> 0;
    return tohum / 4_294_967_296;
  };
  for (let s = 0; s < 40; s++) {
    // Oynanabilir alanın içinde (12 × 12 km) rastgele konum
    const e = 417_000 + r() * 12_000, n = 4_371_000 + r() * 12_000;
    const sec = lodSec(ayar(3, () => true, e, n), e, n, M.h + 2, bosSecim());
    const ciz = new Set(sec.ciz);
    const zb = zorunluBolge(e, n);
    for (let y = zb.y0; y <= zb.y1; y++) for (let x = zb.x0; x <= zb.x1; x++) {
      assert.ok(ciz.has(sayiAnahtari(INCE_Z, x, y)), `(${e.toFixed(0)}, ${n.toFixed(0)}): zorunlu 10/${x}/${y} yok`);
    }
    // Alanların toplamı kök alanına eşit ve hiçbir düğüm başka bir çizilen düğümün atası değil
    let alan = 0;
    for (const k of sec.ciz) alan += kenar(coz(k).z) ** 2;
    assert.ok(Math.abs(alan - ORNEK_BOLGE.kokler.length * kenar(3) ** 2) < 1, 'alanlar toplamı');
    for (const k of sec.ciz) {
      let { z, x, y } = coz(k);
      while (z > 3) {
        z--; x = Math.floor(x / 2); y = Math.floor(y / 2);
        assert.ok(!ciz.has(sayiAnahtari(z, x, y)), 'çizilen düğümün atası da çizilmiş');
      }
    }
  }
});

test('LOD: bölünme derinlik sınırına (veri z + 2) uyuyor; sınırı aşan her düğüm zorunlu bölgeyi keser', () => {
  const M = ORNEK_BOLGE.orijin;
  for (const [e, n] of [[M.e, M.n], [420_898, 4_378_034], [428_000, 4_382_000]]) {
    const sec = lodSec(ayar(3, () => true, e, n), e, n, M.h + 2, bosSecim());
    const zb = zorunluBolge(e, n);
    for (const k of sec.ciz) {
      const a = coz(k);
      const ust = { z: a.z - 1, x: Math.floor(a.x / 2), y: Math.floor(a.y / 2) };
      const sinir = enDerinZ(ust.z, ust.x, ust.y);
      assert.ok(a.z <= sinir || zorunluyuKeser(zb, ust.z, ust.x, ust.y), `${a.z}/${a.x}/${a.y}: sınır ${sinir}`);
      assert.ok(a.z <= INCE_Z);
    }
    // Ebeveyni z=5'ten derin veri içermeyen ve zorunlu bölgeyi kesmeyen düğümler en çok z=7 (zorunlu
    // bölgeyi kesen ebeveynin bütün çocukları, kesmeyenler de, onun yüzünden bölünmüş olabilir)
    const yalnizZ5 = sec.ciz.map(coz).filter((a) => {
      const ust = { z: a.z - 1, x: Math.floor(a.x / 2), y: Math.floor(a.y / 2) };
      if (zorunluyuKeser(zb, ust.z, ust.x, ust.y)) return false;
      return (icDerinlik.get(sayiAnahtari(ust.z, ust.x, ust.y)) ?? -1) <= 5 && enDerinKaro(a, kume)!.z <= 5;
    });
    assert.ok(yalnizZ5.length > 0);
    assert.ok(yalnizZ5.every((a) => a.z <= 7), `z>7: ${JSON.stringify(yalnizZ5.filter((a) => a.z > 7).slice(0, 3))}`);
  }
});

test('LOD: çocuk hazır değilse ebeveyn çizilir ve çocuk istenir', () => {
  const M = ORNEK_BOLGE.orijin;
  // Yalnız z ≤ 4 hazır
  const sec = lodSec(ayar(3, (z) => z <= 4, M.e, M.n), M.e, M.n, M.h + 2, bosSecim());
  assert.ok(sec.ciz.every((k) => coz(k).z <= 4));
  assert.ok(sec.iste.some((i) => i.z === 5));
  // Zorunlu bölge zinciri önce istenir (öncelik çok küçük)
  const enOnce = [...sec.iste].sort((a, b) => a.oncelik - b.oncelik)[0];
  assert.ok(zorunluyuKeser(zorunluBolge(M.e, M.n), enOnce.z, enOnce.x, enOnce.y));
  // Hiçbir şey hazır değil: hiçbir şey çizilmez, kökler istenir
  const bos = lodSec(ayar(3, () => false, M.e, M.n), M.e, M.n, M.h + 2, bosSecim());
  assert.equal(bos.ciz.length, 0);
  assert.equal(bos.iste.filter((i) => i.z === 3).length, ORNEK_BOLGE.kokler.length);
});

test('LOD: görüş konisi dışı çizilmez ama zorunlu bölge kurulu tutulur (bilgi: kademe başına düğüm sayısı)', () => {
  const B = ORNEK_BOLGE.baslangic;
  // Yatay görüş açısı ≈ 92° (16:9, düşey 60°), kuzeye bakış; düz bir kama ile yaklaşık koni
  const kama = (yonDerece: number): LodAyari['gorunur'] => (e0, n0, e1, n1) => {
    if (B.e >= e0 && B.e <= e1 && B.n >= n0 && B.n <= n1) return true;
    for (const [e, n] of [[e0, n0], [e1, n0], [e0, n1], [e1, n1], [(e0 + e1) / 2, n0], [(e0 + e1) / 2, n1], [e0, (n0 + n1) / 2], [e1, (n0 + n1) / 2]]) {
      let a = (Math.atan2(e - B.e, n - B.n) * 180) / Math.PI - yonDerece;
      a = ((a + 540) % 360) - 180;
      if (Math.abs(a) <= 46) return true;
    }
    return false;
  };
  const sonuc: Record<string, number> = {};
  for (const ad of ['dusuk', 'orta', 'yuksek'] as const) {
    let enCok = 0;
    for (const yon of [0, 45, 90, 180, 270]) {
      const sec = lodSec(ayar(KADEMELER[ad].lodKatsayisi, () => true, B.e, B.n, kama(yon)), B.e, B.n, B.h + 2, bosSecim());
      enCok = Math.max(enCok, sec.ciz.length);
      if (yon === 180) {
        // Oyuncu kuzeyde değil; güneye bakarken zorunlu bölgenin kuzey sırası görünmeyebilir ama tutulur
        const tum = new Set([...sec.ciz, ...sec.tut]);
        const zb = zorunluBolge(B.e, B.n);
        for (let y = zb.y0; y <= zb.y1; y++) for (let x = zb.x0; x <= zb.x1; x++) assert.ok(tum.has(sayiAnahtari(INCE_Z, x, y)));
      }
    }
    sonuc[ad] = enCok;
  }
  console.log(`# LOD düğüm sayısı (başlangıçtan, 5 yön, en çok): ${JSON.stringify(sonuc)}`);
  assert.ok(sonuc.orta > 0);
  void IZGARA;
});

test('LOD önyükleme: görüş dışındaki yakın kutular istenir ve tutulur ama çizilmez; istekleri görünenlerden sonra', () => {
  const M = ORNEK_BOLGE.orijin;
  const e = M.e, n = M.n;
  // Görüş konisi: yalnız kameranın doğusu (e1 > e). Batısı görünmez.
  const gorunur: LodAyari['gorunur'] = (e0, _n0, e1) => e1 > e;
  const yakin: NonNullable<LodAyari['yakin']> = (e0, n0, e1, n1) => {
    const dx = e < e0 ? e0 - e : e > e1 ? e - e1 : 0;
    const dy = n < n0 ? n0 - n : n > n1 ? n - n1 : 0;
    return dx * dx + dy * dy < 1000 * 1000;
  };
  // En ince seviye dışında her şey hazır: z=10 düğümleri istenir
  const incesizHazir = (z: number) => z < INCE_Z;
  const onyuklemesiz = lodSec(ayar(3, incesizHazir, e, n, gorunur), e, n, M.h + 2, bosSecim());
  const onyuklemeli = lodSec({ ...ayar(3, incesizHazir, e, n, gorunur), yakin }, e, n, M.h + 2, bosSecim());
  const bati = <T extends { x: number; z: number }>(l: T[]) => l.filter((i) => IZGARA.kokE + (i.x + 1) * kenar(i.z) <= e);
  assert.ok(bati(onyuklemeli.iste).length > bati(onyuklemesiz.iste).length, 'batıdaki yakın kutular istenmeli');
  const enKotuGorunen = Math.max(...onyuklemeli.iste.filter((i) => IZGARA.kokE + (i.x + 1) * kenar(i.z) > e).map((i) => i.oncelik));
  for (const i of bati(onyuklemeli.iste)) {
    if (zorunluyuKeser(zorunluBolge(e, n), i.z, i.x, i.y)) continue;
    assert.ok(i.oncelik > enKotuGorunen, 'önyükleme istekleri görünenlerden sonra gelmeli');
  }
  // Hepsi hazırken: görünmeyen yakın düğümler çizilmez, tutulur
  const hazir = lodSec({ ...ayar(3, () => true, e, n, gorunur), yakin }, e, n, M.h + 2, bosSecim());
  for (const s of hazir.ciz) {
    const a = coz(s);
    if (zorunluyuKeser(zorunluBolge(e, n), a.z, a.x, a.y)) continue;
    assert.ok(IZGARA.kokE + (a.x + 1) * kenar(a.z) > e, `${a.z}/${a.x}/${a.y} görünmediği hâlde çizildi`);
  }
});

test('LOD: bir kaba kardeş hazır değilken oyuncunun altındaki hazır ince düğümler atılmaz (tut)', () => {
  const M = ORNEK_BOLGE.orijin;
  const e = M.e, n = M.n;
  const zb = zorunluBolge(e, n);
  // Zorunlu bölgenin z=6 atasının bir kardeşi hazır değil (yeni görünen kaba kardeş)
  const ax = zb.x0 >> 4, ay = zb.y0 >> 4;
  const hazir = (z: number, x: number, y: number) => !(z === 6 && x === (ax ^ 1) && y === ay);
  const sec = lodSec(ayar(3, hazir, e, n), e, n, M.h + 2, bosSecim());
  const korunan = new Set([...sec.ciz, ...sec.tut]);
  for (let y = zb.y0; y <= zb.y1; y++) for (let x = zb.x0; x <= zb.x1; x++) {
    assert.ok(korunan.has(sayiAnahtari(INCE_Z, x, y)), `zorunlu 10/${x}/${y} ne çiziliyor ne tutuluyor`);
  }
});

test('LOD: oyuncunun zorunlu zincirinin kardeşleri, görünmeseler ve uzak olsalar da önyüklenir', () => {
  const M = ORNEK_BOLGE.orijin;
  const e = M.e, n = M.n;
  const zb = zorunluBolge(e, n);
  // Hiçbir şey görünmüyor (kamera boşluğa bakıyor), önyükleme yarıçapı yok; yalnız z ≤ 9 hazır
  const sec = lodSec({ ...ayar(3, (z) => z <= 6, e, n, () => false), yakin: null }, e, n, M.h + 2, bosSecim());
  const istenen = new Set(sec.iste.map((i) => sayiAnahtari(i.z, i.x, i.y)));
  // z=7 atasının üç kardeşi de istenmeli
  const ax = zb.x0 >> 3, ay = zb.y0 >> 3;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
    const kx = (ax & ~1) + (((ax & 1) + dx) & 1), ky = (ay & ~1) + (((ay & 1) + dy) & 1);
    if (kx === ax && ky === ay) continue;
    assert.ok(istenen.has(sayiAnahtari(7, kx, ky)), `7/${kx}/${ky} istenmedi`);
  }
});

test('LOD kısmi çizim: bir çocuk hazır değilse hazır kardeşler çizilir, ebeveyn yalnız eksik çeyrekte (maske)', () => {
  const M = ORNEK_BOLGE.orijin;
  const e = M.e, n = M.n;
  const zb = zorunluBolge(e, n);
  // Zorunlu bölgenin z=6 atasının bir kardeşi hazır değil
  const ax = zb.x0 >> 4, ay = zb.y0 >> 4;
  const eksik = sayiAnahtari(6, ax ^ 1, ay);
  const hazir = (z: number, x: number, y: number) => sayiAnahtari(z, x, y) !== eksik;
  const sec = lodSec(ayar(3, hazir, e, n), e, n, M.h + 2, bosSecim());
  const ciz = new Set(sec.ciz);
  // Oyuncunun altındaki ince düğümler çiziliyor (eskiden kaba ebeveyn çiziliyordu)
  for (let y = zb.y0; y <= zb.y1; y++) for (let x = zb.x0; x <= zb.x1; x++) {
    assert.ok(ciz.has(sayiAnahtari(INCE_Z, x, y)), `zorunlu 10/${x}/${y} çizilmiyor`);
  }
  // Eksik çocuğun ebeveyni maskeyle çiziliyor; maske eksik çocuğun bitini içermiyor
  const ebeveyn = sayiAnahtari(5, ax >> 1, ay >> 1);
  assert.ok(ciz.has(ebeveyn), 'ebeveyn çizilmiyor');
  const m = sec.maske.get(ebeveyn) ?? -1;
  const eksikBit = 1 << (((ax ^ 1) & 1) + ((ay & 1) << 1));
  assert.ok(m >= 0 && (m & eksikBit) === 0 && m !== 0, `maske ${m}`);
});
