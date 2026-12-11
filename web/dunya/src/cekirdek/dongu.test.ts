// Sabit adım planı ve kare hızı sınırları (MIMARI.md §6.2, §6.10).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADIM, BOSTA_FPS, BOSTA_SURE_MS, DOKUNMATIK_FPS, EN_BUYUK_DT, EN_COK_ADIM, adimPlanla, donguDenetimiKur,
  kareZamanlayiciKur, sabitSaatAdimi, type AdimDurumu,
} from './dongu.ts';

const yeni = (): AdimDurumu => ({ biriken: 0, adim: 0, dt: 0 });

test('60 Hz karede tam bir adım; biriken birikmez', () => {
  const d = yeni();
  let toplam = 0;
  for (let i = 0; i < 600; i++) toplam += adimPlanla(d, 1 / 60).adim;
  assert.equal(toplam, 600);
  assert.ok(d.biriken < ADIM);
});

test('sabit adım karede en çok 5; dt 0,1 ile sınırlı', () => {
  for (const dt of [0.05, 0.0834, 0.1, 0.25, 1, 30]) {
    const d = yeni();
    const p = adimPlanla(d, dt);
    assert.ok(p.adim <= EN_COK_ADIM, `dt ${dt}: ${p.adim} adım`);
    assert.ok(p.dt <= EN_BUYUK_DT + 1e-12, `dt ${dt} sınırlanmadı`);
    assert.ok(p.biriken >= 0 && p.biriken < ADIM, `dt ${dt}: biriken ${p.biriken}`);
  }
  // Uzun takılma (sekme uyanması): 5 adım, geri kalan atılır
  const d = yeni();
  assert.equal(adimPlanla(d, 2).adim, EN_COK_ADIM);
  assert.equal(adimPlanla(d, 1 / 60).adim, 1, 'sonraki karede yetişme sarmalı yok');
});

test('30 Hz karede iki adım; 144 Hz karede ortalama 60/144', () => {
  const d = yeni();
  assert.equal(adimPlanla(d, 1 / 30).adim, 2);
  const e = yeni();
  let toplam = 0;
  for (let i = 0; i < 144; i++) toplam += adimPlanla(e, 1 / 144).adim;
  assert.ok(Math.abs(toplam - 60) <= 1, `${toplam}`);
});

test('negatif dt (saat geri) adım üretmez', () => {
  const d = yeni();
  assert.equal(adimPlanla(d, -0.5).adim, 0);
  assert.equal(d.biriken, 0);
});

test('test kipinde saat sabit: her karede tam bir adım', () => {
  const d = yeni();
  d.biriken = 0.01;
  const p = sabitSaatAdimi(d);
  assert.equal(p.adim, 1);
  assert.equal(p.dt, ADIM);
  assert.equal(p.biriken, 0);
});

/** 60 Hz ekranda n kare boyunca kaç kare çizilir */
function say(z: ReturnType<typeof kareZamanlayiciKur>, bas: number, n: number, hz = 60): number {
  let c = 0;
  for (let i = 0; i < n; i++) if (z.cizilsinMi(bas + (i * 1000) / hz)) c++;
  return c;
}

test('kademe sınırı yoksa her kare çizilir', () => {
  const z = kareZamanlayiciKur({ kareSiniri: 0, dokunmatik: false, seyreltme: false });
  assert.equal(say(z, 0, 120), 120);
});

test('mobilde (pointer: coarse) en çok 30 fps', () => {
  const z = kareZamanlayiciKur({ kareSiniri: 60, dokunmatik: true });
  const c = say(z, 0, 120);
  assert.ok(c >= 59 && c <= 61, `${c} kare / 2 s`);
  assert.equal(z.hedefFps(100), DOKUNMATIK_FPS);
});

test('10 s girdi ve hareket yoksa 15 fps; etkinlikle hemen geri döner', () => {
  const z = kareZamanlayiciKur({ kareSiniri: 60, dokunmatik: false });
  z.etkinlik(0);
  assert.equal(say(z, 0, 60), 60, 'ilk saniye tam hız');
  assert.equal(z.hedefFps(BOSTA_SURE_MS + 1), BOSTA_FPS);
  const bosta = say(z, BOSTA_SURE_MS + 100, 120); // 2 s
  assert.ok(bosta >= 29 && bosta <= 31, `boşta ${bosta} kare / 2 s`);
  z.etkinlik(BOSTA_SURE_MS + 3000);
  assert.equal(z.hedefFps(BOSTA_SURE_MS + 3001), 60);
});

test('düşük kademe (30) ile boşta seyreltme birlikte: en küçüğü geçerli', () => {
  const z = kareZamanlayiciKur({ kareSiniri: 30, dokunmatik: false });
  z.etkinlik(0);
  assert.equal(z.hedefFps(1000), 30);
  assert.equal(z.hedefFps(BOSTA_SURE_MS), BOSTA_FPS);
});

test('duraklatma nedenleri: biri etkinken durur, hepsi kalkınca sürer', () => {
  const d = donguDenetimiKur();
  assert.equal(d.durakli, false);
  d.duraklat('gizli');
  d.duraklat('menu');
  d.surdur('gizli');
  assert.equal(d.durakli, true);
  d.surdur('menu');
  assert.equal(d.durakli, false);
});
