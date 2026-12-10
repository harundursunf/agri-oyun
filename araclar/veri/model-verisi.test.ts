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
