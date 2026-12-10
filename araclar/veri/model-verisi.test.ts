// P7'nin elle yazılan model verileri: saray-olculer.json'daki model_v0 (kütle modeli tahminleri ve dokular) ve
// karakterler.json. (saray-olculer.json'un ölçü biçimi veri.test.ts'te denetlenir.) Sahibi P7.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const oku = (ad: string) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, ad), 'utf8'));

test('saray-olculer.json model_v0: her sayı tahmin etiketli, yerleşim tabanın içinde, dokular CC0 kaynaktan', () => {
  const v = oku('saray-olculer.json');
  const m = v.model_v0;
  assert.ok(m && typeof m.not === 'string' && m.not.length > 0, 'model_v0.not');
  const uzun = Math.max(...v.olculer.taban.deger);
  const kisa = Math.min(...v.olculer.taban.deger);
  for (const [ad, t] of Object.entries(m.tahminler) as [string, Record<string, unknown>][]) {
    assert.deepEqual(Object.keys(t).sort(), ['birim', 'deger', 'durum', 'kaynak', 'not'], ad);
    assert.equal(t.durum, 'tahmin', `${ad}: model sayısı tahmin olarak etiketlenmeli`);
    assert.notEqual(t.deger, null, ad);
    for (const k of t.kaynak as string[]) assert.ok(k in v.kaynaklar, `${ad}: bilinmeyen kaynak ${k}`);
  }
  for (const ad of ['birinci_avlu', 'ikinci_avlu', 'cami', 'mutfak']) {
    const [x0, x1, z0, z1] = m.tahminler[ad].deger as number[];
    assert.ok(x0 < x1 && z0 < z1, `${ad}: boş dikdörtgen`);
    assert.ok(x0 >= -kisa / 2 && x1 <= kisa / 2 && z0 >= -uzun / 2 && z1 <= uzun / 2, `${ad}: taban dışında`);
  }
  for (const [ad, d] of Object.entries(m.dokular) as [string, { karo_m: number; indir: { url: string; md5: string }[] }][]) {
    assert.ok(d.karo_m > 0, ad);
    for (const i of d.indir) {
      assert.match(i.url, /^https:\/\/dl\.polyhaven\.org\//, `${ad}: yalnız Poly Haven (CC0)`);
      assert.match(i.md5, /^[0-9a-f]{32}$/, ad);
    }
  }
});

test('karakterler.json: iki deneme karakteri, varlık adları ve bulut girdileri', () => {
  const v = oku('karakterler.json');
  assert.equal(v.surum, 1);
  assert.deepEqual(Object.keys(v.karakterler).sort(), ['deneme-erkek', 'deneme-kadin']);
  assert.equal(v.karakterler['deneme-kadin'].proxy, 'female1605');
  assert.equal(v.karakterler['deneme-erkek'].proxy, 'male1591');
  assert.equal(v.ortak.iskelet, 'game_engine');
  assert.deepEqual(Object.keys(v.ortak.klipler).sort(), ['bekle', 'hizli_kos', 'kos', 'yuru']);
  for (const [ad, k] of Object.entries(v.karakterler) as [string, Record<string, unknown>][]) {
    assert.match(String(k.karsilastirma_proxy), /_generic$/, ad);
    for (const alan of ['ten', 'sac', 'kas', 'kirpik']) assert.equal(typeof k[alan], 'string', `${ad}.${alan}`);
    const giysiler = k.giysiler as { varlik: string; parca: string }[];
    assert.ok(giysiler.length >= 1, `${ad}: giysi yok`);
    for (const g of giysiler) assert.ok(['giysi', 'ayakkabi'].includes(g.parca), `${ad}: ${g.parca}`);
  }
});

test('karakterler.json: logolu varlık ya kullanılmaz ya da dokusu doku_temizle ile yamalanır; yamalar geçerli', () => {
  const v = oku('karakterler.json');
  const logolu = v.ortak.logolu_varliklar as Record<string, string>;
  const yamalar = v.ortak.doku_temizle.dokular as Record<string, { hedef: number[]; kaynak: number[]; yumusak?: number }[]>;
  assert.ok(Object.keys(logolu).length > 1 && typeof logolu.not === 'string');
  for (const [ad, k] of Object.entries(v.karakterler) as [string, { giysiler: { varlik: string }[] }][]) {
    for (const g of k.giysiler) {
      if (!(g.varlik in logolu)) continue;
      assert.ok(!/kullanılmaz/.test(logolu[g.varlik]), `${ad}: ${g.varlik} logolu, kullanılmaz`);
      assert.ok(yamalar[`${g.varlik}_diffuse`]?.length, `${ad}: ${g.varlik} logolu ama doku_temizle'de yaması yok`);
    }
  }
  for (const [doku, l] of Object.entries(yamalar)) {
    for (const y of l) {
      const [u0, v0, u1, v1] = y.hedef;
      const [ku, kv] = y.kaynak;
      assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u0 < u1 && v0 < v1, `${doku}: hedef ${y.hedef}`);
      assert.ok(ku >= 0 && kv >= 0 && ku + (u1 - u0) <= 1 && kv + (v1 - v0) <= 1, `${doku}: kaynak görüntü dışında`);
      const ortusur = ku < u1 && ku + (u1 - u0) > u0 && kv < v1 && kv + (v1 - v0) > v0;
      assert.ok(!ortusur, `${doku}: kaynak hedefle örtüşüyor`);
    }
  }
});

test('karakterler.json: deriye işleme, paça payı ve oyun hızları', () => {
  const o = oku('karakterler.json').ortak;
  for (const [ad, d] of Object.entries(o.deriye_isle.parcalar) as [string, Record<string, number | boolean>][]) {
    assert.ok(o.alfa.maske.includes(ad), `${ad}: yalnız MASK parçalar deriye işlenir`);
    assert.ok((d.en_cok_uzaklik_m as number) > 0 && (d.en_cok_uzaklik_m as number) <= 0.05, `${ad}: en_cok_uzaklik_m`);
    assert.ok((d.agirlik as number) > 0 && (d.agirlik as number) <= 1, `${ad}: agirlik`);
  }
  assert.ok(o.paca_payi_m > 0 && o.paca_payi_m < 0.05);
  // MIMARI.md §6.7 [oyun ayarı]: yürü 1,4, koş 3,5, hızlı koş 6 m/s
  assert.deepEqual([o.oyun_hizlari.yuru, o.oyun_hizlari.kos, o.oyun_hizlari.hizli_kos], [1.4, 3.5, 6]);
});

test('saray-olculer.json: taç kapı nişi geçidi içine alır ve kütlenin içinde kalır', () => {
  const t = oku('saray-olculer.json').model_v0.tahminler.tac_kapi.deger;
  assert.ok(t.x0 < t.nis_x0 && t.nis_x0 < t.gecit_x0 && t.gecit_x0 < t.gecit_x1 && t.gecit_x1 < t.nis_x1 && t.nis_x1 < t.x1);
  assert.ok(t.gecit_yukseklik < t.nis_omuz && t.nis_omuz < t.nis_tepe && t.nis_tepe < t.yukseklik);
  assert.ok(t.nis_derinlik > 0 && t.nis_derinlik < t.derinlik);
});
