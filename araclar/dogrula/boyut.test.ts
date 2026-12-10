// boyut.ts kuralları: Rapier yalnız dinamik (MIMARI.md §6.7), Rapier dışı parça ≤ 500 kB, bütçe toplamı.
// Gerçek derleme yerine geçici klasörde küçük bir sahte dist kurulur.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PARCA_SINIRI, buyukParcalar, rapierMi, sayfaBoyutu } from './boyut.ts';

/** dosyalar: dist'e göreli yol → içerik */
function sahteDist(dosyalar: Record<string, string>): string {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'agri-boyut-'));
  for (const [goreli, icerik] of Object.entries(dosyalar)) {
    const yol = path.join(kok, goreli);
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, icerik);
  }
  test.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  return kok;
}

const HTML = '<!doctype html><script type="module" crossorigin src="../assets/dunya-a1.js"></script>';
/** wasm-bindgen yapıştırıcısının küçültülmüş hâline benzer */
const RAPIER = 'let w;export function yeni(){return w.rawcolliderset_new()}export default {}';

test('Rapier dinamik içe aktarılınca ayrı ve bütçe dışı; kural ihlali yok', () => {
  const dist = sahteDist({
    'dunya/index.html': HTML,
    'assets/dunya-a1.js': 'import{t}from"./three-b2.js";const f=()=>import("./rapier-c3.js");export{f,t}',
    'assets/three-b2.js': 'export const t=1;',
    'assets/rapier-c3.js': RAPIER,
  });
  const r = sayfaBoyutu('dunya', 300, dist);
  assert.deepEqual(r.ilk.map((a) => a.dosya).sort(), ['assets/dunya-a1.js', 'assets/three-b2.js']);
  assert.deepEqual(r.rapier.map((a) => a.dosya), ['assets/rapier-c3.js']);
  assert.deepEqual(r.ertelenen, []);
  assert.deepEqual(r.hatalar, []);
  assert.equal(r.gecti, true);
});

test('Rapier durağan içe aktarılırsa (ilk yüklemede) hata ve geçmez', () => {
  const dist = sahteDist({
    'dunya/index.html': HTML,
    'assets/dunya-a1.js': 'import"./rapier-c3.js";export const x=1',
    'assets/rapier-c3.js': RAPIER,
  });
  const r = sayfaBoyutu('dunya', 300, dist);
  assert.equal(r.gecti, false);
  assert.equal(r.hatalar.length, 1);
  assert.match(r.hatalar[0], /rapier-c3\.js: Rapier ilk yüklemeye girmiş/);
});

test('Rapier adı değişse ya da başka parçaya karışsa da içeriğinden tanınır', () => {
  const dist = sahteDist({
    'dunya/index.html': HTML,
    'assets/dunya-a1.js': 'import{yeni}from"./fizik-d4.js";export{yeni}',
    'assets/fizik-d4.js': RAPIER,
  });
  assert.equal(rapierMi(path.join(dist, 'assets/fizik-d4.js')), true);
  assert.equal(rapierMi(path.join(dist, 'assets/dunya-a1.js')), false);
  const r = sayfaBoyutu('dunya', 300, dist);
  assert.equal(r.gecti, false);
  assert.match(r.hatalar[0], /fizik-d4\.js/);
});

test('bütçe: Rapier hariç gzip toplamı bütçeyi aşarsa geçmez', () => {
  // Sıkışmayan içerik: rastgele baytların onaltılık yazımı (≈ yarı oranda sıkışır)
  let rastgele = '';
  let x = 12345;
  for (let i = 0; i < 40_000; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    rastgele += (x >>> 16).toString(16);
  }
  const dist = sahteDist({
    'dunya/index.html': HTML,
    'assets/dunya-a1.js': `export const v="${rastgele}"`,
  });
  const r = sayfaBoyutu('dunya', 1, dist); // 1 KB bütçe
  assert.ok(r.gz.rapierHaric > 1000);
  assert.equal(r.gecti, false);
  assert.deepEqual(r.hatalar, []);
});

test('Rapier dışında 500 kB\'ı aşan parça bildirilir; Rapier bildirilmez', () => {
  const buyuk = `export const v="${'a'.repeat(PARCA_SINIRI)}"`;
  const dist = sahteDist({
    'assets/three-b2.js': buyuk,
    'assets/rapier-c3.js': RAPIER + `;const g="${'b'.repeat(PARCA_SINIRI)}"`,
    'assets/kucuk-e5.js': 'export const k=1',
  });
  assert.deepEqual(buyukParcalar(dist).map((a) => a.dosya), ['assets/three-b2.js']);
});
