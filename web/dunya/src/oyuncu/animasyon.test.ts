// P5 animasyon testleri: karışım, oynatma oranı, temas fazlı oynatma ve gerçek UAL mankeninde ayak kayması.
//
// Uçtan uca kayma ölçümü: statik/model/yer-tutucu.glb Node'da yüklenir, denetçi sabit hızda sürülür; karakter
// +z'de bu hızla ilerlerken yerdeki ayağın (adim.ts temas tanımı) dünyadaki yatay kayması, temas boyunca
// alınan yola bölünür.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { Vector3, type AnimationClip, type AnimationMixer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AnimationMixer as Mixer } from 'three';
import type { HareketKlibi, KarakterModeli } from '../cekirdek/arayuzler.ts';
import { ayakKemikleriBul, dayanakAyak, dinlenmeOlc, TEMAS, temasNoktalari, yuruyusOlc, type AdimOlcumu, type AyakKemikleri, type Dinlenme } from './adim.ts';
import {
  ANIMASYON, animasyonDenetcisiKur, ayakKaymasi, donguSuresi, fazHizi, karisim, klipPlaniKur, oranlariHesapla,
  oynatmaOrani, YURUYUS_KLIPLERI, type KlipPlani, type YuruyusKlibi,
} from './animasyon.ts';
import { HIZ } from './hareket.ts';

const DEPO = path.resolve(import.meta.dirname, '../../../..');
const DT = 1 / 60;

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

test('tek oran (ayak tablosu yok): hız / adım hızı, [0,75, 1,6]', () => {
  assert.ok(Math.abs(oynatmaOrani(1.4, 1.055) - 1.4 / 1.055) < 1e-12);
  assert.equal(oynatmaOrani(0.1, 5.9), 0.75);
  assert.equal(oynatmaOrani(20, 1), 1.6);
  const p = klipPlaniKur(1.3333, 1.055, null);
  assert.ok(Math.abs(ayakKaymasi(p, 1.4)) < 1e-6);
  // Eski yolun koşudaki kayması: oran 0,75'te kırpılır
  assert.ok(Math.abs(ayakKaymasi(klipPlaniKur(0.9333, 5.9, null), 3.5) - (1 - 3.5 / (0.75 * 5.9))) < 1e-12);
});

/** Sentetik koşu tablosu: iki temas penceresi (0–9 ve 32–41. parçalar), temas hızı 6 m/s */
function sentetikTablo(hiz = 6): Float32Array {
  const t = new Float32Array(TEMAS.kutu).fill(Number.NaN);
  for (let k = 0; k < 10; k++) {
    t[k] = hiz;
    t[k + 32] = hiz;
  }
  return t;
}

test('temas fazlı plan: temas kaymasız, tempo ≥ 1, salınım kenarda yumuşak geçer', () => {
  const p = klipPlaniKur(0.9333, 6, sentetikTablo());
  const r = oranlariHesapla(p, 3.5);
  // Temas parçaları hız / temas hızı
  for (let k = 0; k < 10; k++) assert.ok(Math.abs(r[k] - 3.5 / 6) < 1e-6, `temas ${k}: ${r[k]}`);
  assert.ok(ayakKaymasi(p, 3.5) < 1e-6);
  // Tempo 1 (3,5 / 6 < 1): döngü klibin kendi süresi
  assert.ok(Math.abs(donguSuresi(p, 3.5) - 0.9333) < 1e-4, `döngü ${donguSuresi(p, 3.5)}`);
  // Kenardan uzaktaki salınım parçaları aynı oranda ve temas oranından hızlı; kenarda tekdüze geçiş
  const rf = r[20];
  assert.ok(rf > r[0] && Math.abs(r[25] - rf) < 1e-6);
  assert.ok(r[10] > r[9] && r[11] > r[10] && r[12] > r[11] && r[13] >= r[12] - 1e-6);
  assert.ok(r[31] > r[32] && r[30] > r[31]);
  // Tempo sınırı: çok hızlıda döngü süre / 1,6
  const q = klipPlaniKur(0.9333, 6, sentetikTablo());
  assert.ok(Math.abs(donguSuresi(q, 12) - 0.9333 / 1.6) < 1e-3);
});

test('faz hızı hız ve fazla sürekli; geçiş bantlarında sıçramaz', () => {
  const planlar: Record<YuruyusKlibi, KlipPlani> = {
    yuru: klipPlaniKur(1.3333, 1.055, null),
    kos: klipPlaniKur(0.9333, 5.9, sentetikTablo(5.9)),
    hizli_kos: klipPlaniKur(0.6667, 8.7, sentetikTablo(8.7)),
  };
  const ayak = { yuru: 0.97, kos: 0.05, hizli_kos: 0 };
  for (const faz of [0.02, 0.3, 0.6, 0.9]) {
    let onceki = Number.NaN;
    for (let h = 0.3; h < 6.5; h += 0.01) {
      for (const k of YURUYUS_KLIPLERI) oranlariHesapla(planlar[k], h);
      const f = fazHizi(faz, karisim(h), planlar, ayak);
      if (!Number.isNaN(onceki)) assert.ok(Math.abs(f - onceki) < 0.03, `φ ${faz}, ${h.toFixed(2)} m/s: ${onceki} → ${f}`);
      onceki = f;
    }
  }
});

// ---------------------------------------------------------------------------
// Gerçek model: statik/model/yer-tutucu.glb
// ---------------------------------------------------------------------------

interface Yuklu {
  model: KarakterModeli;
  olcum: Record<YuruyusKlibi, AdimOlcumu>;
  kemik: AyakKemikleri;
  dinlenme: Dinlenme;
  bilgi: { adim_hizi_m_sn: Record<YuruyusKlibi, number>; ayak_fazi: Record<YuruyusKlibi, number> };
}

let yukluSoz: Promise<Yuklu> | null = null;
function yukle(): Promise<Yuklu> {
  yukluSoz ??= (async () => {
    const glb = fs.readFileSync(path.join(DEPO, 'statik/model/yer-tutucu.glb'));
    const bilgi = JSON.parse(fs.readFileSync(path.join(DEPO, 'statik/model/yer-tutucu.bilgi.json'), 'utf8'));
    await MeshoptDecoder.ready;
    const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer;
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ab, '');
    const kok = gltf.scene;
    const klip = (ad: HareketKlibi) => gltf.animations.find((c) => c.name === ad) as AnimationClip;
    const kemik = ayakKemikleriBul(kok);
    assert.ok(kemik, 'ayak kemikleri yok');
    const dinlenme = dinlenmeOlc(kok, kemik);
    const olcum = yuruyusOlc(kok, { yuru: klip('yuru'), kos: klip('kos'), hizli_kos: klip('hizli_kos') }, 240);
    assert.ok(olcum);
    const model: KarakterModeli = {
      kok, mixer: new Mixer(kok) as AnimationMixer, boy: 1.78,
      klipler: { bekle: klip('bekle'), yuru: klip('yuru'), kos: klip('kos'), hizli_kos: klip('hizli_kos') },
      adimHizi: bilgi.adim_hizi_m_sn,
    };
    return { model, olcum, kemik, dinlenme, bilgi };
  })();
  return yukluSoz;
}

/**
 * Sabit hızda yerdeki ayakların dünyadaki yatay kayması (m), karakter +z'de `hiz` ile ilerlerken:
 *   - kayma: bütün temaslar / temas boyunca alınan yol;
 *   - dayanak: yalnız dayanak ayak (adim.ts dayanakAyak: tek destekte yerdeki, çift destekte yeni basan öndeki);
 *   - arkaAdimM: çift destekte arkadaki (itişteki) ayağın adım başına kayması (m);
 *   - dongu: döngü/s.
 */
function kaymaOlc(y: Yuklu, hiz: number, temasFazli: boolean): { kayma: number; dayanak: number; arkaAdimM: number; dongu: number } {
  const ayakFazi = { yuru: y.olcum.yuru.solAyakFazi, kos: y.olcum.kos.solAyakFazi, hizli_kos: y.olcum.hizli_kos.solAyakFazi };
  const d = animasyonDenetcisiKur(y.model, ayakFazi, temasFazli ? y.olcum : null);
  const kok = y.model.kok;
  const p = new Vector3();
  const t = new Vector3();
  const onceki: ({ tur: 'parmak' | 'topuk'; z: number } | null)[] = [null, null];
  const yas = [-1, -1];
  let kayma = 0;
  let yol = 0;
  let dKayma = 0;
  let dYol = 0;
  let arka = 0;
  let tur = 0;
  let sonFaz = 0;
  const ISINMA = 180;
  const OLCUM = 240;
  for (let i = -ISINMA; i <= OLCUM; i++) {
    d.guncelle(DT, hiz, false);
    if (i === 0) sonFaz = d.faz;
    if (i > 0) {
      tur += (d.faz - sonFaz + 1) % 1;
      sonFaz = d.faz;
    }
    kok.updateMatrixWorld(true);
    const simdi = [0, 1].map((a) => {
      const r = temasNoktalari(kok, y.kemik, y.dinlenme, a, p, t);
      return r.parmakta ? { tur: 'parmak' as const, z: p.z } : r.topukta ? { tur: 'topuk' as const, z: t.z } : null;
    });
    for (let a = 0; a < 2; a++) yas[a] = simdi[a] ? (onceki[a] ? yas[a] + 1 : 0) : -1;
    const dayanak = dayanakAyak(yas[0], yas[1]);
    const cift = !!(simdi[0] && simdi[1]);
    for (let a = 0; a < 2; a++) {
      const s = simdi[a];
      const o = onceki[a];
      if (i > 0 && s && o && o.tur === s.tur) {
        // Dünyada: karakter +z'de hiz ile ilerler
        const k = Math.abs(s.z + hiz * i * DT - (o.z + hiz * (i - 1) * DT));
        kayma += k;
        yol += hiz * DT;
        if (!cift || dayanak < 0 || a === dayanak) {
          dKayma += k;
          dYol += hiz * DT;
        } else arka += k;
      }
      onceki[a] = s;
    }
  }
  const dongu = tur / (OLCUM * DT);
  return { kayma: kayma / yol, dayanak: dKayma / dYol, arkaAdimM: arka / Math.max(1, Math.round(2 * tur)), dongu };
}

test('adım ölçümü: araç (bilgi.json) ve çalışma anı aynı değeri bulur; koşu iki yöntemle doğrulanır', async () => {
  const y = await yukle();
  for (const k of YURUYUS_KLIPLERI) {
    const fark = Math.abs(y.olcum[k].adimHizi - y.bilgi.adim_hizi_m_sn[k]) / y.bilgi.adim_hizi_m_sn[k];
    assert.ok(fark < 0.01, `${k}: ölçüm ${y.olcum[k].adimHizi}, bilgi.json ${y.bilgi.adim_hizi_m_sn[k]}`);
    assert.ok(Math.abs(y.olcum[k].solAyakFazi - y.bilgi.ayak_fazi[k]) < 0.01, `${k}: ayak fazı`);
    assert.ok(y.olcum[k].ileri[1] > 0.99, `${k}: ileri +z değil`);
  }
  // Koşu: temas penceresinde yer değiştirme / süre, hız ortancasıyla %3 içinde (sağ ve sol ayak)
  for (const p of y.olcum.kos.pencereler) {
    assert.ok(Math.abs(p.ortalamaHiz / y.olcum.kos.adimHizi - 1) < 0.03, `kos ${p.ayak}: ${p.ortalamaHiz}`);
  }
  // Koşu klibinde ayak döngünün ≈ %28'inde yerde (iki ayak); yürüyüşte hep en az biri yerde
  assert.ok(y.olcum.kos.temasOrani > 0.2 && y.olcum.kos.temasOrani < 0.35, `kos temas ${y.olcum.kos.temasOrani}`);
  assert.equal(y.olcum.yuru.temasOrani, 1);
});

// Yürüyüş klibinde çift destek tutarsız: öndeki topuk 1,2–1,45 m/s, arkadaki parmak 0,15–0,75 m/s süpürüyor;
// hiçbir oran ikisini birden sabitleyemez (toplam kayma oran seçiminden bağımsız; ancak ayak IK'sıyla gider).
// Temas fazlı oynatma dayanak ayağı (tek destekte yerdeki, çift destekte yeni basan öndeki) sabitler: dayanak
// ayağın kayması her yürüyüşte ≈ 0 olmalı. Koşularda çift destek yok.
test('ayak kayması: dayanak ayak her yürüyüşte ≈ 0 (temas fazlı); eski tek oran koşuda %20+ kaydırıyordu', async () => {
  const y = await yukle();
  const sonuc: Record<string, unknown> = {};
  for (const [ad, hiz, sinir] of [['yuru', HIZ.yuru, 0.15], ['kos', HIZ.kos, 0.03], ['hizli_kos', HIZ.hizliKos, 0.05]] as const) {
    const yeni = kaymaOlc(y, hiz, true);
    const eski = kaymaOlc(y, hiz, false);
    sonuc[ad] = {
      hiz, dayanak: Number(yeni.dayanak.toFixed(4)), hepsi: Number(yeni.kayma.toFixed(4)),
      arkaAdimCm: Number((yeni.arkaAdimM * 100).toFixed(1)),
      eskiDayanak: Number(eski.dayanak.toFixed(4)), eskiHepsi: Number(eski.kayma.toFixed(4)), donguHz: Number(yeni.dongu.toFixed(3)),
    };
    assert.ok(yeni.dayanak < 0.03, `${ad} ${hiz} m/s: dayanak ayak kayması ${yeni.dayanak}`);
    assert.ok(yeni.kayma < sinir, `${ad} ${hiz} m/s: toplam kayma ${yeni.kayma}`);
    assert.ok(yeni.dayanak <= eski.dayanak + 1e-3, `${ad}: temas fazlı oynatma eskisinden kötü`);
    // Tempo: koşuda klibin kendi temposundan yavaş değil (ağır çekim yok)
    if (ad !== 'yuru') {
      const kendi = 1 / y.olcum[ad].sure;
      assert.ok(yeni.dongu >= kendi * ANIMASYON.tempo[0] - 0.02, `${ad}: döngü ${yeni.dongu} Hz < ${kendi}`);
    }
  }
  const kosEski = (sonuc.kos as { eskiHepsi: number }).eskiHepsi;
  assert.ok(kosEski > 0.15, `eski yolun koşu kayması beklenenden düşük: ${kosEski}`);
  console.log('ayak kayması', JSON.stringify(sonuc));
});
