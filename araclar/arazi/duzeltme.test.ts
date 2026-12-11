// Düzeltme uygulayıcısı (MIMARI.md §5.3 adım 5): platform ve şevi, yol yatağı ve giriş rampası, sıra ve
// etki kutusu; araclar/veri/duzeltmeler.geojson'un biçimi.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ARAC_VERI } from '../yollar.ts';
import {
  duzeltmeleriUygula, duzeltmeUygula, etkiKutusu, gecisAgirligi, platformUzakligi, profilDegeri, rampaUygula, sevZarfi, SONUM_M,
  yolEtkisi, yolParcasiKur, yolProfiliKur, yumusakKirp, type PlatformDuzeltmesi, type YolDuzeltmesi,
} from './duzeltme.ts';

const EGIM = Math.tan((43 * Math.PI) / 180);
const YARMA = Math.tan((20 * Math.PI) / 180);
const PLATFORM: PlatformDuzeltmesi = {
  tur: 'platform', id: 'p', merkez: { e: 1000, n: 2000 }, eksen: Math.PI / 2, // uzun eksen doğu–batı
  uzun: 115, kisa: 50, h: 1935.5, gecis: 15, egim: EGIM, yarmaEgim: YARMA, diz: 0.1, etkiYaricapi: 80,
};

test('gecisAgirligi: içeride 1, geçişte smoothstep, dışarıda 0', () => {
  assert.equal(gecisAgirligi(-3, 15), 1);
  assert.equal(gecisAgirligi(0, 15), 1);
  assert.equal(gecisAgirligi(7.5, 15), 0.5);
  assert.equal(gecisAgirligi(15, 15), 0);
  assert.equal(gecisAgirligi(30, 15), 0);
  assert.ok(gecisAgirligi(3, 15) > gecisAgirligi(6, 15));
});

test('şev zarfı ve yumuşak kırpma: süreklilik, türev sınırları', () => {
  assert.equal(sevZarfi(0, 15, 1), 0);
  assert.equal(sevZarfi(-3, 15, 1), 0);
  assert.ok(Math.abs(sevZarfi(15, 15, 1) - 7.5) < 1e-12);
  assert.ok(Math.abs(sevZarfi(15 + 1e-9, 15, 1) - sevZarfi(15 - 1e-9, 15, 1)) < 1e-6);
  assert.ok(Math.abs(sevZarfi(25, 15, 0.5) - 0.5 * 17.5) < 1e-12);
  for (const k of [0.1, 0.3]) {
    let onceki = yumusakKirp(-3, k);
    for (let u = -3; u <= 3; u += 0.001) {
      const v = yumusakKirp(u, k);
      const turev = (v - onceki) / 0.001;
      assert.ok(turev >= -1e-9 && turev <= 1 + 1e-6, `k=${k} u=${u}: türev ${turev}`);
      // Zarfın eğime katkısı (kırp − u·kırp') ile kırp' toplamı 1'i aşmaz: sonuç eğimi max(ham, şev) ile sınırlı
      if (u > 0) assert.ok(v + (1 - u) * turev <= 1 + 1e-3, `k=${k} u=${u}`);
      assert.ok(Math.abs(v) <= 1 && (Math.abs(u) > 1 - k || v === u));
      onceki = v;
    }
  }
});

test('platform: içeride platform yüksekliği; zarfın içindeki zemin değişmez; etki yarıçapının dışında taban', () => {
  const taban = 1900;
  // Merkez ve köşeye yakın iç nokta
  assert.equal(duzeltmeleriUygula(taban, { e: 1000, n: 2000 }, [PLATFORM]), 1935.5);
  assert.equal(duzeltmeleriUygula(taban, { e: 1057, n: 2024 }, [PLATFORM]), 1935.5);
  // Doğu kenarından 7,5 m dışarıda: zemin 35,5 m aşağıda; zarf egim·7,5²/30 = 1,75 m → zemine değil zarfa iner
  const z75 = duzeltmeleriUygula(taban, { e: 1000 + 57.5 + 7.5, n: 2000 }, [PLATFORM]);
  assert.ok(Math.abs(z75 - (1935.5 - sevZarfi(7.5, 15, EGIM))) < 1e-9, `${z75}`);
  // Zemin platforma yakınsa (zarfın içinde) hiç değişmez
  assert.equal(duzeltmeleriUygula(1935.6, { e: 1000 + 57.5 + 10, n: 2000 }, [PLATFORM]), 1935.6);
  // Zemin platformdan yüksekse yarma zarfı (daha yatık) kullanılır
  const y10 = duzeltmeleriUygula(1950, { e: 1000 + 57.5 + 10, n: 2000 }, [PLATFORM]);
  assert.ok(Math.abs(y10 - (1935.5 + sevZarfi(10, 15, YARMA))) < 1e-9, `${y10}`);
  assert.equal(duzeltmeleriUygula(1933, { e: 1000, n: 2000 + 25 + 30 }, [PLATFORM]), 1933);
  // Etki yarıçapının dışında değişmez
  assert.equal(duzeltmeleriUygula(taban, { e: 1000, n: 2000 + 25 + 80 }, [PLATFORM]), taban);
  assert.equal(duzeltmeleriUygula(taban, { e: 1300, n: 2000 }, [PLATFORM]), taban);
  // Döndürülmüş platform: uzun eksen 45°
  const d = { ...PLATFORM, eksen: Math.PI / 4 };
  const u = 57.5 / Math.SQRT2;
  assert.ok(platformUzakligi(d, { e: 1000 + u - 1e-6, n: 2000 + u - 1e-6 }) < 1e-9);
  assert.ok(Math.abs(platformUzakligi(d, { e: 1000 + u + 10 / Math.SQRT2, n: 2000 + u + 10 / Math.SQRT2 }) - 10) < 1e-9);
});

test('platform şevi: dik yamaçta düzeltilmiş eğim max(ham eğim, şev sınırı)\'nı aşmaz ve kenar sürekli', () => {
  // Batıya doğru inen yamaçlar: platformun batı kenarında zemin platformdan 2 m alçak; ilk 20 m'de 0,6 / 1,0 / 1,6
  // eğimle, sonra 0,3 eğimle iner (şev, yarıçap içinde zemine yetişir; yetişmeseydi uret.ts sönüm bandında dururdu)
  for (const hamEgim of [0.6, 1.0, 1.6]) {
    const kenarE = 1000 - 57.5;
    const taban = (e: number) => {
      const d = Math.max(0, kenarE - e);
      return 1933.5 - hamEgim * Math.min(d, 20) - 0.3 * Math.max(0, d - 20) + 0.02 * (e - kenarE);
    };
    let onceki = duzeltmeleriUygula(taban(kenarE), { e: kenarE, n: 2000 }, [PLATFORM]);
    assert.ok(Math.abs(onceki - 1935.5) < 1e-9, 'kenarda platform yüksekliği');
    let enDik = 0;
    for (let d = 0.25; d <= 100; d += 0.25) {
      const e = kenarE - d;
      const h = duzeltmeleriUygula(taban(e), { e, n: 2000 }, [PLATFORM]);
      enDik = Math.max(enDik, Math.abs(onceki - h) / 0.25);
      onceki = h;
    }
    assert.ok(enDik <= Math.max(hamEgim + 0.02, EGIM) + 0.01, `ham eğim ${hamEgim}: en dik ${enDik}`);
    // 80 m'nin ötesinde taban
    assert.equal(duzeltmeleriUygula(taban(kenarE - 85), { e: kenarE - 85, n: 2000 }, [PLATFORM]), taban(kenarE - 85));
  }
});

test('platform: sönüm bandı etki yarıçapının son SONUM_M metresinde', () => {
  // Zarfın hep altında kalan çok derin bir vadi: etki sönüm bandında azalır, yarıçapta sıfır
  const taban = 1000;
  const q = (d: number) => ({ e: 1000 + 57.5 + d, n: 2000 });
  const hedef = (d: number) => 1935.5 - sevZarfi(d, 15, EGIM);
  assert.ok(Math.abs(duzeltmeleriUygula(taban, q(80 - SONUM_M - 1), [PLATFORM]) - hedef(80 - SONUM_M - 1)) < 1e-9);
  const ara = duzeltmeleriUygula(taban, q(80 - SONUM_M / 2), [PLATFORM]);
  assert.ok(ara > taban && ara < hedef(80 - SONUM_M / 2));
  assert.equal(duzeltmeleriUygula(taban, q(80), [PLATFORM]), taban);
});

test('rampa: girişte hedef yükseklik ve sıfır eğim, rampa başında değer ve eğim sürekli, ötesi değişmez', () => {
  const p = yolParcasiKur([{ e: 0, n: 0 }, { e: 400, n: 0 }]);
  // Girişten uzaklaştıkça %4 inen yol; girişin önünde 3 m'lik kabarıklık
  const taban = (e: number) => 1935 - 0.04 * e + (e < 60 ? 3 * Math.sin((Math.PI * e) / 60) : 0);
  const { profil } = yolProfiliKur(p, (e) => taban(e), 2, 30);
  const r = rampaUygula(profil, 1935.5, 100);
  assert.ok(Math.abs(profilDegeri(r, 0) - 1935.5) < 1e-9);
  assert.ok(Math.abs(profilDegeri(r, 2) - 1935.5) < 0.01, 'girişte eğim sıfıra yakın');
  for (let k = 0; k < r.s.length; k++) if (r.s[k] >= 100) assert.equal(r.h[k], profil.h[k]);
  // 100 m'de değer ve eğim sürekli
  assert.ok(Math.abs(profilDegeri(r, 99) - profilDegeri(profil, 99)) < 0.02);
  // Rampa içinde tümsek yok: değerler uçların arasında (±2 cm)
  const lo = Math.min(1935.5, profilDegeri(profil, 100)) - 0.02, hi = Math.max(1935.5, profilDegeri(profil, 100)) + 0.02;
  for (let k = 0; k < r.s.length && r.s[k] < 100; k++) assert.ok(r.h[k] >= lo && r.h[k] <= hi, `s=${r.s[k]}: ${r.h[k]}`);
});

/** Doğuya giden, kuzeye doğru %20 enine eğimli, doğuya %5 boyuna eğimli yamaçta düz yol */
function yamacYolu(): { yol: YolDuzeltmesi; taban: (e: number, n: number) => number } {
  const taban = (e: number, n: number) => 1500 + 0.05 * e + 0.2 * (n - 3000);
  const noktalar = [{ e: 0, n: 3000 }, { e: 200, n: 3000 }, { e: 400, n: 3000 }];
  const p = yolParcasiKur(noktalar);
  const { profil } = yolProfiliKur(p, taban, 2, 30);
  return { yol: { tur: 'yol', id: 'y', parcalar: [{ ...p, profil }], yariGenislik: 4, omuz: 8 }, taban };
}

test('yol: yatakta enine eğim sıfır, boyuna eğim korunur; omuz dışında taban', () => {
  const { yol, taban } = yamacYolu();
  for (const e of [10, 150, 390]) {
    const orta = duzeltmeleriUygula(taban(e, 3000), { e, n: 3000 }, [yol]);
    for (const dn of [-3.9, -2, 2, 3.9]) {
      const h = duzeltmeleriUygula(taban(e, 3000 + dn), { e, n: 3000 + dn }, [yol]);
      assert.ok(Math.abs(h - orta) < 1e-9, `e=${e} dn=${dn}: enine eğim kalmış (${h - orta})`);
    }
    // Yerel doğrusal uydurma doğrusal profili aynen korur (uçlarda da)
    assert.ok(Math.abs(orta - taban(e, 3000)) < 1e-6, `e=${e}: profil kaymış ${orta - taban(e, 3000)}`);
    // Omuzun (4 + 8 m) dışında değişmez
    assert.equal(duzeltmeleriUygula(taban(e, 3013), { e, n: 3013 }, [yol]), taban(e, 3013));
    // Omuzda ara değer
    const omuz = duzeltmeleriUygula(taban(e, 3008), { e, n: 3008 }, [yol]);
    assert.ok(omuz > orta && omuz < taban(e, 3008));
  }
  // Yolun ucunun ötesinde, parça boyunca uzaklık sınırda kalır
  assert.equal(yolEtkisi(yol, { e: 420, n: 3000 }).w, 0);
});

test('yol profili: gürültü yumuşatılır', () => {
  const taban = (e: number) => 1500 + 0.05 * e + (Math.round(e / 2) % 2 === 0 ? 1 : -1);
  const p = yolParcasiKur([{ e: 0, n: 0 }, { e: 600, n: 0 }]);
  const { profil, ham } = yolProfiliKur(p, (e) => taban(e), 2, 30);
  let hamSapma = 0, profilSapma = 0;
  for (let k = 0; k < ham.length; k++) {
    const dogru = 1500 + 0.05 * profil.s[k];
    hamSapma = Math.max(hamSapma, Math.abs(ham[k] - dogru));
    profilSapma = Math.max(profilSapma, Math.abs(profil.h[k] - dogru));
  }
  assert.ok(hamSapma >= 1 - 1e-9);
  assert.ok(profilSapma < 0.1, `profil sapması ${profilSapma}`);
});

test('sıra: sonra gelen düzeltme öncekinin üstüne yazar (yol, sonra platform)', () => {
  assert.equal(duzeltmeUygula(PLATFORM, { e: 1000, n: 2000 }, 0), 1935.5);
  const { yol } = yamacYolu();
  const p: PlatformDuzeltmesi = { ...PLATFORM, merkez: { e: 200, n: 3000 }, h: 2000 };
  const q = { e: 200, n: 3000 };
  assert.equal(duzeltmeleriUygula(1234, q, [yol, p]), 2000);
  assert.notEqual(duzeltmeleriUygula(1234, q, [p, yol]), 2000);
});

test('etkiKutusu: düzeltmenin değiştirdiği her nokta kutunun içinde', () => {
  const { yol } = yamacYolu();
  for (const dz of [PLATFORM, yol]) {
    const k = etkiKutusu(dz);
    const merkez = dz.tur === 'platform' ? dz.merkez : { e: 200, n: 3000 };
    let degisen = 0;
    for (let a = 0; a < 360; a += 5) {
      for (let r = 0; r < 400; r += 1) {
        const q = { e: merkez.e + r * Math.cos((a * Math.PI) / 180), n: merkez.n + r * Math.sin((a * Math.PI) / 180) };
        // Platformdan çok aşağıdaki zemin: zarf her yerde bağlar
        if (duzeltmeUygula(dz, q, 500) !== 500) {
          degisen++;
          assert.ok(q.e >= k.eMin && q.e <= k.eMax && q.n >= k.nMin && q.n <= k.nMax);
        }
      }
    }
    assert.ok(degisen > 0);
  }
});

test('duzeltmeler.geojson: her öğede id, tür, kaynak ve durum; türün alanları tam', () => {
  const g = JSON.parse(fs.readFileSync(path.join(ARAC_VERI, 'duzeltmeler.geojson'), 'utf8'));
  assert.equal(g.type, 'FeatureCollection');
  assert.ok(g.features.length >= 1);
  const idler = new Set<string>();
  for (const f of g.features) {
    const p = f.properties;
    assert.equal(f.type, 'Feature');
    assert.ok(p.id && !idler.has(p.id), `id ${p.id}`);
    idler.add(p.id);
    assert.ok(typeof p.kaynak === 'string' && p.kaynak.length > 0, `${p.id}: kaynak`);
    assert.ok(p.durum === 'dogrulandi' || p.durum === 'tahmin', `${p.id}: durum`);
    assert.ok(typeof p.aciklama === 'string' && p.aciklama.length > 0, `${p.id}: aciklama`);
    if (p.tur === 'yol') {
      assert.ok(p.osmSecim?.etiketler && p.osmSecim?.atla);
      assert.ok(p.genislikM > 0 && p.omuzM > 0 && p.profil?.adimM > 0 && p.profil?.sigmaM > 0);
      if (p.girisBaglantisi) {
        assert.match(p.girisBaglantisi.giris, /^node\/\d+$/);
        assert.ok(p.girisBaglantisi.rampaM > 0 && typeof p.girisBaglantisi.platform === 'string');
      }
    } else {
      assert.equal(p.tur, 'platform');
      assert.match(p.osm, /^relation\/\d+$/);
      assert.ok(['agirlik-merkezi', 'en-kucuk-dikdortgen'].includes(p.merkez));
      assert.ok(p.yukseklik?.icM < p.yukseklik?.disM && p.gecisM > 0);
      for (const a of [p.sev.dolguEgimSiniriDerece, p.sev.yarmaEgimSiniriDerece]) assert.ok(a > 0 && a < 90);
      assert.ok(p.sev.diz > 0 && p.sev.diz < 1);
      assert.ok(p.sev.etkiYaricapiM > p.gecisM + SONUM_M);
    }
  }
});
