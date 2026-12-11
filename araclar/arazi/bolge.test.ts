// Bölge dosyası (statik/dunya/v1/bolge/dogubayazit.json) BolgeTanimi'ne uyar.
// Üretilen dosya git dışıdır (npm run arazi). Alan testleri hiçbir zaman atlanmaz: üretilen dosya yoksa (CI gibi)
// git'teki anlık görüntü (araclar/arazi/anlik/dogubayazit.json) denetlenir. Üretilen dosya varsa ikisinin
// uretim dışındaki her alanı aynı olmalı; değilse anlık görüntü eskidir: npm run arazi -- --anlik.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { BolgeTanimi, UtmNokta } from '../../ortak/sozlesme.ts';
import { utmye } from '../../ortak/utm.ts';
import { DUNYA_V1 } from '../yollar.ts';
import { ANLIK_KLASORU } from './arac.ts';
import { kutuCokgendeMi } from './bolge.ts';

const URETILEN = path.join(DUNYA_V1, 'bolge', 'dogubayazit.json');
const ANLIK = path.join(ANLIK_KLASORU, 'dogubayazit.json');
const URETILEN_VAR = fs.existsSync(URETILEN);
/** Denetlenen dosya: üretilen varsa o, yoksa git'teki anlık görüntü */
const DOSYA = URETILEN_VAR ? URETILEN : ANLIK;

test(`bölge dosyası okunuyor (${URETILEN_VAR ? 'üretilen: statik/dunya/v1/bolge' : 'anlık görüntü: araclar/arazi/anlik'})`, () => {
  assert.ok(fs.existsSync(DOSYA), `${DOSYA} yok`);
});

// Karşılaştırma yalnız üretilen dosya varken anlamlıdır (CI'da yoktur); o zaman tanımlanır, atlanmış test bırakmaz.
if (URETILEN_VAR) {
  test('anlık görüntü üretilen bölge dosyasıyla aynı (uretim alanı dışında)', () => {
    const { uretim: _u1, ...uretilen } = JSON.parse(fs.readFileSync(URETILEN, 'utf8')) as BolgeTanimi;
    const { uretim: _u2, ...anlik } = JSON.parse(fs.readFileSync(ANLIK, 'utf8')) as BolgeTanimi;
    assert.deepEqual(anlik, uretilen, 'araclar/arazi/anlik/dogubayazit.json eski: npm run arazi -- --anlik');
  });
}

const sayiMi = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const utmMi = (p: UtmNokta) => sayiMi(p.e) && sayiMi(p.n) && sayiMi(p.h) && p.e > 200_000 && p.e < 800_000 && p.n > 4_000_000 && p.n < 4_600_000 && p.h > 500 && p.h < 6000;

test('kutuCokgendeMi: içerideki kutu, kesen kutu', () => {
  const kare = [{ e: 0, n: 0 }, { e: 100, n: 0 }, { e: 100, n: 100 }, { e: 0, n: 100 }];
  assert.equal(kutuCokgendeMi({ eMin: 10, eMax: 90, nMin: 10, nMax: 90 }, kare), true);
  assert.equal(kutuCokgendeMi({ eMin: 10, eMax: 110, nMin: 10, nMax: 90 }, kare), false);
  // Çentikli çokgen: köşeler içeride ama bir kenar kutuyu kesiyor
  const centik = [{ e: 0, n: 0 }, { e: 100, n: 0 }, { e: 100, n: 100 }, { e: 50, n: 40 }, { e: 0, n: 100 }];
  assert.equal(kutuCokgendeMi({ eMin: 10, eMax: 90, nMin: 10, nMax: 60 }, centik), false);
});

test('dogubayazit.json: BolgeTanimi alanları ve türleri', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.equal(b.surum, 1);
  assert.equal(b.id, 'dogubayazit');
  assert.equal(typeof b.ad, 'string');
  assert.equal(b.ilce, 'dogubayazit');
  assert.ok(utmMi(b.orijin) && utmMi(b.baslangic) && sayiMi(b.baslangic.yon));
  assert.ok(b.baslangic.yon >= 0 && b.baslangic.yon < 2 * Math.PI);
  assert.ok(b.gorusYaricapi > 10_000);
  assert.ok(b.oynanabilir.length >= 3 && b.oynanabilir.every(([e, n]) => sayiMi(e) && sayiMi(n)));
  assert.ok(b.olcumYolu.length >= 2 && b.olcumYolu.every(utmMi));
  for (const [ad, k] of Object.entries(b.testKameralari)) assert.ok(utmMi(k.konum) && utmMi(k.hedef), ad);
  assert.ok(b.uretim.tarih && b.uretim.arac && b.uretim.girdiler.length > 0);
  for (const g of b.uretim.girdiler) assert.match(g.sha256, /^[0-9a-f]{64}$/);
});

test('dogubayazit.json: kökler 16 adet z=3 karosu (ufuk kutusu x 4–7, y 2–5)', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.equal(b.kokler.length, 16);
  const beklenen = new Set<string>();
  for (let x = 4; x <= 7; x++) for (let y = 2; y <= 5; y++) beklenen.add(`3/${x}/${y}`);
  assert.deepEqual(new Set(b.kokler.map((k) => `${k.z}/${k.x}/${k.y}`)), beklenen);
});

test('dogubayazit.json: tetik OSM node 14122206741 konumunda (≤ 1 m), 12 m, yer kimliği', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.equal(b.tetikler.length, 1);
  const t = b.tetikler[0];
  assert.equal(t.tur, 'yer');
  assert.equal(t.yer, 'ishak-pasa-sarayi');
  assert.equal(t.kaynak, 'osm:node/14122206741');
  assert.equal(t.istem, 'İshak Paşa Sarayı · incele [E]');
  assert.equal(t.alan.tur, 'daire');
  if (t.alan.tur !== 'daire') return;
  const p = utmye(39.5201409, 44.1297376); // OSM node 14122206741 (MIMARI.md §6.8)
  assert.ok(Math.hypot(t.alan.e - p.e, t.alan.n - p.n) <= 1);
  assert.equal(t.alan.yaricap, 12);
});

test('dogubayazit.json: saray yapısı 115 × 50, girişe bakar, platform yüksekliğinde', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.equal(b.yapilar.length, 1);
  const y = b.yapilar[0];
  assert.equal(y.id, 'ishak-pasa-sarayi');
  assert.equal(y.model, 'model/saray.glb');
  assert.equal(y.durum, 'taslak');
  // en yöne dik (cephe = doğu kısa kenar), boy yön boyunca
  assert.deepEqual(y.taban, { en: 50, boy: 115 });
  assert.equal(y.olcuKaynagi, 'araclar/veri/saray-olculer.json#taban');
  assert.equal(y.konum.h, b.orijin.h);
  // Giriş (tetik) yapının önünde: yön vektörüyle merkezden girişe vektör aynı yönde
  const t = b.tetikler[0].alan;
  if (t.tur !== 'daire') return;
  const ileri = (t.e - y.konum.e) * Math.sin(y.yon) + (t.n - y.konum.n) * Math.cos(y.yon);
  assert.ok(ileri > 40, `giriş yapının önünde değil: ${ileri}`);
  // Yapı merkezi orijine yakın (orijin bolgeler.json'dan, merkez OSM dikdörtgeninden)
  assert.ok(Math.hypot(y.konum.e - b.orijin.e, y.konum.n - b.orijin.n) < 10);
});

test('dogubayazit.json: düzeltmelerin her öğesinde kaynak ve durum dolu', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.ok(b.duzeltmeler.length >= 2);
  for (const d of b.duzeltmeler) {
    assert.ok(d.id && d.aciklama, JSON.stringify(d));
    assert.ok(typeof d.kaynak === 'string' && d.kaynak.length > 0, `${d.id}: kaynak`);
    assert.ok(d.durum === 'dogrulandi' || d.durum === 'tahmin', `${d.id}: durum`);
  }
  assert.deepEqual(b.duzeltmeler.map((d) => d.id).sort(), ['saray-platformu', 'saray-yolu']);
});

test('dogubayazit.json: test kameraları ve ölçüm yolu', () => {
  const b = JSON.parse(fs.readFileSync(DOSYA, 'utf8')) as BolgeTanimi;
  assert.deepEqual(Object.keys(b.testKameralari).sort(), ['dogubayazit-300m', 'karakter', 'saray-onu', 'ust-2km']);
  // dogubayazit-300m kasabanın üstünden zirveye bakar: hedef Wikidata zirvesi
  const z = utmye(39.701944, 44.298333);
  const k = b.testKameralari['dogubayazit-300m'];
  assert.ok(Math.hypot(k.hedef.e - z.e, k.hedef.n - z.n) < 1 && k.hedef.h > 5100);
  // Ölçüm yolu saray yolunda başlar ve tetikte biter; başlangıç aynı yolun üstündedir (bir parçasına ≤ 0,5 m)
  const son = b.olcumYolu[b.olcumYolu.length - 1];
  let enYakin = Infinity;
  for (let i = 1; i < b.olcumYolu.length; i++) {
    const a = b.olcumYolu[i - 1];
    const c = b.olcumYolu[i];
    const dx = c.e - a.e;
    const dy = c.n - a.n;
    const u = Math.max(0, Math.min(1, ((b.baslangic.e - a.e) * dx + (b.baslangic.n - a.n) * dy) / (dx * dx + dy * dy || 1)));
    enYakin = Math.min(enYakin, Math.hypot(b.baslangic.e - (a.e + u * dx), b.baslangic.n - (a.n + u * dy)));
  }
  assert.ok(enYakin < 0.5, `başlangıç ölçüm yoluna ${enYakin.toFixed(2)} m`);
  const t = b.tetikler[0].alan;
  if (t.tur === 'daire') assert.ok(Math.hypot(son.e - t.e, son.n - t.n) < 0.01);
  for (let i = 1; i < b.olcumYolu.length; i++) {
    const a = b.olcumYolu[i - 1], c = b.olcumYolu[i];
    const d = Math.hypot(c.e - a.e, c.n - a.n);
    assert.ok(d <= 25.01 && d > 0.01, `ölçüm yolu ${i}: ${d} m`);
  }
});
