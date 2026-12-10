// P5 oyuncu testleri: hareket modeli ve animasyon karışımı; gerçek fizik modülü (fizik/index.ts) Rapier'i
// Node'da dinamik import ile yükler. 3 km yürüyüşte orijin kayar ve hiçbir adımda konum sıçramaz.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { karoAnahtari, karoKosesi, noktaninKarosu } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import { ANALITIK, analitikYukseklik } from '../../../../ortak/test/analitik-arazi.ts';
import type { DunyaBaglami, FizikDunyasi } from '../cekirdek/arayuzler.ts';
import { kareButcesiKur } from '../cekirdek/kareButcesi.ts';
import { kayanOrijinKur } from '../cekirdek/kayanOrijin.ts';
import { fizikEki, fizikKur } from '../fizik/index.ts';
import { ANIMASYON, ayakKaymasi, fazHizi, karisim, oynatmaOrani } from './animasyon.ts';
import { aciFarki, AYAK_MERKEZ, HIZ, hizdanDurum, KAPSUL, yayaKontrolcuKur, type YayaKontrolcu } from './hareket.ts';

const M = ANALITIK.merkez;
const ORIJIN: UtmNokta = { e: M.e, n: M.n, h: ANALITIK.duzH };
const DT = 1 / 60;

function girdi(d: Partial<GirdiDurumu> = {}): GirdiDurumu {
  return { ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye', ...d };
}

function parca(x: number, y: number, n = 65): CarpismaParcasi {
  const adres = { z: 10, x, y };
  const kose = karoKosesi(adres);
  const aralik = 240 / (n - 1);
  const ham = new Float64Array(n * n);
  let enAz = Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = analitikYukseklik(kose.e + i * aralik, kose.n + j * aralik);
      ham[i + j * n] = h;
      enAz = Math.min(enAz, h);
    }
  }
  const yukseklik = new Float32Array(n * n);
  for (let s = 0; s < n * n; s++) yukseklik[s] = ham[s] - enAz;
  return { anahtar: karoAnahtari(adres), koseE: kose.e, koseN: kose.n, aralik, n, tabanH: enAz, yukseklik };
}

/** Arazinin zorunlu ince bölgesini öykünür: oyuncunun çevresindeki 3×3 z=10 parçası */
function inceBolge(fizik: FizikDunyasi, var_: Map<string, CarpismaParcasi>, e: number, n: number): void {
  const k = noktaninKarosu(e, n, 10);
  const gerekli = new Set<string>();
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const anahtar = karoAnahtari({ z: 10, x: k.x + dx, y: k.y + dy });
      gerekli.add(anahtar);
      if (!var_.has(anahtar)) {
        const p = parca(k.x + dx, k.y + dy);
        var_.set(anahtar, p);
        fizik.araziEkle(p);
      }
    }
  }
  for (const a of [...var_.keys()]) {
    if (!gerekli.has(a)) {
      var_.delete(a);
      fizik.araziCikar(a);
    }
  }
}

interface Dunya { b: DunyaBaglami; fizik: FizikDunyasi; k: YayaKontrolcu; parcalar: Map<string, CarpismaParcasi> }

async function dunyaKur(bas: { dx: number; dn: number }, yon: number): Promise<Dunya> {
  const orijin = kayanOrijinKur(ORIJIN);
  const kuyruk = kareButcesiKur();
  const b = { orijin, kuyruk, test: null } as unknown as DunyaBaglami;
  const fizik = fizikKur(b);
  const parcalar = new Map<string, CarpismaParcasi>();
  const e = M.e + bas.dx;
  const n = M.n + bas.dn;
  inceBolge(fizik, parcalar, e, n);
  const govde = fizik.karakterKur(KAPSUL.yaricap, KAPSUL.yarimBoy);
  const k = yayaKontrolcuKur(govde, orijin);
  k.isinla({ e, n, h: analitikYukseklik(e, n) }, yon);
  await fizikEki(fizik)!.rapierBaslat();
  kuyruk.calistir(1_000);
  return { b, fizik, k, parcalar };
}

test('açı farkı ve hız → durum', () => {
  assert.ok(Math.abs(aciFarki(0.1, 2 * Math.PI - 0.1) - 0.2) < 1e-12);
  assert.ok(Math.abs(aciFarki(Math.PI, 0) - Math.PI) < 1e-12);
  assert.equal(hizdanDurum(0), 'bekle');
  assert.equal(hizdanDurum(HIZ.yuru), 'yuru');
  assert.equal(hizdanDurum(HIZ.kos), 'kos');
  assert.equal(hizdanDurum(HIZ.hizliKos), 'hizli_kos');
});

test('animasyon karışımı: ağırlıklar toplamı 1; oyun hızlarında tek klip', () => {
  for (let h = 0; h <= 7; h += 0.05) {
    const w = karisim(h);
    const t = w.bekle + w.yuru + w.kos + w.hizli_kos;
    assert.ok(Math.abs(t - 1) < 1e-12, `${h}: toplam ${t}`);
  }
  assert.equal(karisim(0).bekle, 1);
  assert.equal(karisim(HIZ.yuru).yuru, 1);
  assert.equal(karisim(HIZ.kos).kos, 1);
  assert.equal(karisim(HIZ.hizliKos).hizli_kos, 1);
});

test('oynatma oranı: hız / adım hızı, sınırlar içinde; yürüyüşte ayak kaymaz', () => {
  // UAL yürüyüşü 1,055 m/s (bilgi.json): 1,4 m/s'de oran 1,33, kayma 0
  assert.ok(Math.abs(oynatmaOrani(1.4, 1.055) - 1.4 / 1.055) < 1e-12);
  assert.ok(Math.abs(ayakKaymasi(1.4, 1.055)) < 1e-12);
  assert.equal(oynatmaOrani(0.1, 5.894), ANIMASYON.enAzOran);
  assert.equal(oynatmaOrani(20, 1), ANIMASYON.enCokOran);
  const sure = { yuru: 1.3333, kos: 0.9333, hizli_kos: 0.6667 };
  const adim = { yuru: 1.055, kos: 5.894, hizli_kos: 8.989 };
  // Faz hızı hızla birlikte süreklidir (geçiş bantlarında sıçramaz)
  let onceki = fazHizi(0.3, karisim(0.3), sure, adim);
  for (let h = 0.31; h < 6.5; h += 0.01) {
    const f = fazHizi(h, karisim(h), sure, adim);
    assert.ok(Math.abs(f - onceki) < 0.02, `${h.toFixed(2)} m/s'de faz hızı sıçradı: ${onceki} → ${f}`);
    onceki = f;
  }
});

test('10 s ileri (yürüyüş) 13–15 m yol alır; hızlanma ve yavaşlama ani değildir', async () => {
  const d = await dunyaKur({ dx: 60, dn: -40 }, 0);
  const bas = d.k.anlik().konum;
  let ilkAdimHizi = 0;
  for (let i = 0; i < 600; i++) {
    d.k.sabitAdim(DT, girdi({ ileri: 1 }), 0);
    d.fizik.adim(DT);
    if (i === 0) ilkAdimHizi = d.k.yatayHiz;
  }
  const son = d.k.anlik().konum;
  const yol = Math.hypot(son.e - bas.e, son.n - bas.n);
  assert.ok(yol >= 13 && yol <= 15, `10 s'de ${yol.toFixed(3)} m`);
  assert.ok(son.n > bas.n + 13, 'yön 0 kuzey');
  assert.ok(ilkAdimHizi < HIZ.yuru * 0.5, `ilk adımda tam hız: ${ilkAdimHizi}`);
  // Bırakınca birkaç adımda durur
  for (let i = 0; i < 30; i++) {
    d.k.sabitAdim(DT, girdi(), 0);
    d.fizik.adim(DT);
  }
  assert.ok(d.k.yatayHiz < 0.01, `durmadı: ${d.k.yatayHiz}`);
});

test('dönüş: girdi yönüne sınırlı açısal hızla döner; keskin dönüşte yavaşlar', async () => {
  const d = await dunyaKur({ dx: 60, dn: -40 }, 0);
  for (let i = 0; i < 120; i++) {
    d.k.sabitAdim(DT, girdi({ ileri: 1, kos: true }), 0);
    d.fizik.adim(DT);
  }
  assert.ok(Math.abs(d.k.yatayHiz - HIZ.kos) < 0.05, `koşu hızı ${d.k.yatayHiz}`);
  // Geri dön (180°): ilk adımlarda hız düşer, yön anında dönmez
  d.k.sabitAdim(DT, girdi({ ileri: -1, kos: true }), 0);
  d.fizik.adim(DT);
  assert.ok(Math.abs(aciFarki(d.k.yon, 0)) < 0.3, 'yön tek adımda dönmemeli');
  let enDusuk = Infinity;
  for (let i = 0; i < 60; i++) {
    d.k.sabitAdim(DT, girdi({ ileri: -1, kos: true }), 0);
    d.fizik.adim(DT);
    enDusuk = Math.min(enDusuk, d.k.yatayHiz);
  }
  assert.ok(enDusuk < HIZ.kos * 0.75, `keskin dönüşte yavaşlamadı: ${enDusuk}`);
  assert.ok(Math.abs(aciFarki(d.k.yon, Math.PI)) < 1e-6, `1 s sonra güneye dönmüş olmalı: ${d.k.yon}`);
  assert.ok(Math.abs(d.k.yatayHiz - HIZ.kos) < 0.05, 'dönüşten sonra hız geri gelir');
});

test('3 km düz yürüyüş: orijin en az 3 kez kayar, hiçbir adımda konum sıçraması (> 0,2 m) yok', async () => {
  // dx 60 boyunca güneye: rampa, yamaç, basamak ve tepelerin dışında düz alan
  const d = await dunyaKur({ dx: 60, dn: -40 }, Math.PI);
  const nesne = new Vector3().copy(d.k.ayak);
  let kayma = 0;
  d.b.orijin.kaydirmaDinle((fark) => {
    nesne.add(fark);
    kayma++;
  });
  const bas = d.k.anlik().konum;
  let onceki = d.b.orijin.utmye(nesne);
  let enBuyuk = 0;
  let sure = 0;
  let adim = 0;
  const g = girdi({ ileri: 1, kos: true, hizliKos: true });
  for (;;) {
    const t0 = performance.now();
    d.k.sabitAdim(DT, g, Math.PI);
    d.fizik.adim(DT);
    sure += performance.now() - t0;
    adim++;
    d.b.orijin.gerekirseKaydir(nesne);
    nesne.copy(d.k.oncekiAyak); // ana.ts test kipi: alfa 0
    const simdi = d.b.orijin.utmye(nesne);
    enBuyuk = Math.max(enBuyuk, Math.hypot(simdi.e - onceki.e, simdi.n - onceki.n, simdi.h - onceki.h));
    onceki = simdi;
    const k = d.k.anlik().konum;
    inceBolge(d.fizik, d.parcalar, k.e, k.n);
    d.b.kuyruk.calistir(2);
    if (Math.hypot(k.e - bas.e, k.n - bas.n) >= 3_050 || adim > 40_000) break;
  }
  const son = d.k.anlik().konum;
  assert.ok(kayma >= 3, `orijin ${kayma} kez kaydı`);
  assert.ok(enBuyuk <= 0.2, `en büyük adım ${enBuyuk} m`);
  assert.ok(Math.abs(son.h - ANALITIK.duzH) < 0.05, `düz alanda yükseklik ${son.h}`);
  assert.ok(Math.abs(son.e - bas.e) < 0.5, `yön sapması ${son.e - bas.e}`);
  const ort = sure / adim;
  console.log(`  3 km: ${adim} adım, ${kayma} kayma, en büyük adım ${enBuyuk.toFixed(4)} m, sabitAdim+adim ort. ${ort.toFixed(4)} ms`);
  assert.ok(ort < 0.5, `sabitAdim + fizik.adim ortalaması ${ort} ms`);
  // Düz alanda ayak zeminde: kapsül merkezi zeminin AYAK_MERKEZ (0,91 m) üstünde
  const zeminYerel = analitikYukseklik(son.e, son.n) - d.b.orijin.orijin.h;
  assert.ok(Math.abs(d.k.ayak.y - zeminYerel) < 0.02, `ayak zeminden ${d.k.ayak.y - zeminYerel} m`);
  assert.ok(AYAK_MERKEZ > KAPSUL.yarimBoy + KAPSUL.yaricap);
});
