// malzeme.ts ve havuz.ts: gölgelendirici eklerinin hepsi three r187'nin parçalarında yerini buluyor;
// havuz katman LRU'su başvurusu olanı çıkarmıyor. (Gölgelendiricinin derlenmesi tarayıcıda, senaryoda denetlenir.)

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderLib } from 'three';
import { dokuHavuzuKur } from './havuz.ts';
import { araziMalzemesiKur } from './malzeme.ts';

test('malzeme: onBeforeCompile bütün parçaları değiştirir; örnekleyici sayısı ≤ 9', () => {
  for (const nor of [false, true]) {
    const renk = dokuHavuzuKur(2, 16, true);
    const ortu = dokuHavuzuKur(2, 16, false);
    const m = araziMalzemesiKur(renk.doku, ortu.doku, nor);
    const s = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {} as Record<string, unknown> };
    m.malzeme.onBeforeCompile(s as never, null as never);
    assert.ok(s.vertexShader.includes('mat4 agriVeri = getBatchingMatrix'), 'batching_vertex değişmedi');
    assert.ok(!s.vertexShader.includes('#include <batching_vertex>'));
    assert.ok(s.vertexShader.includes('vAgriRenk = vec3('), 'begin_vertex eki yok');
    assert.ok(s.fragmentShader.includes('uniform highp sampler2DArray agriRenk;'));
    assert.ok(s.fragmentShader.includes('diffuseColor.rgb = mix( agriMakro * agriOran'), 'map_fragment eki yok');
    assert.ok(s.fragmentShader.includes('roughnessFactor = mix( roughnessFactor, 0.6, agriKarW );'), 'roughnessmap eki yok');
    assert.ok(s.fragmentShader.includes('normal = normalize( ( viewMatrix * vec4( normalize( agriN + agriNd ), 0.0 ) ).xyz );'), 'normal eki yok');
    // Parça gölgelendiricisinde arazinin kendi örnekleyicileri: renk, örtü, detay (+ normal) = 3–4;
    // ortam ve 2 gölge haritasıyla en çok 7 (≤ 9)
    const kendi = (s.fragmentShader.match(/uniform highp sampler2DArray agri/g) ?? []).length;
    assert.equal(kendi, 4); // AGRI_NOR koşullu tanım dahil
    assert.ok(kendi + 3 <= 9);
    for (const ad of ['agriRenk', 'agriOrtu', 'agriDetay', 'agriOlcek', 'agriKayma', 'agriKar', 'agriOrijinH']) assert.ok(ad in s.uniforms, ad);
    m.orijinAyarla(425_142, 4_374_888, 1_937);
    m.karAyarla({ altSinirM: 4_000, kuzeyFarkM: 100, enDikEgimDerece: 40, gecisM: 100 });
    m.dispose();
    renk.dispose();
    ortu.dispose();
  }
});

test('havuz: başvurusu olan katman çıkarılmaz; dolunca −1; boşalan en eski yeniden kullanılır; vekil veri', () => {
  const h = dokuHavuzuKur(3, 4, true);
  const a = h.ayir(1, 1), b = h.ayir(2, 2), c = h.ayir(3, 3);
  assert.deepEqual([a, b, c].sort(), [0, 1, 2]);
  assert.equal(h.ayir(4, 4), -1, 'hepsinin başvurusu var');
  assert.equal(h.ayir(2, 5), b, 'aynı karo aynı katman');
  h.birak(a);
  const d = h.ayir(4, 6);
  assert.equal(d, a, 'başvurusu biten katman yeniden kullanıldı');
  assert.equal(h.bul(1), -1);
  assert.equal(h.bul(4), a);
  // Renk havuzu: 4² → 3 mip seviyesi
  assert.equal(h.seviye, 3);
  assert.throws(() => h.yaz(d, [new Uint8Array(64)]), /seviye/);
  h.yaz(d, [new Uint8Array(64).fill(7), new Uint8Array(16), new Uint8Array(4)]);
  assert.equal(h.bekleyen, 1);
  // Vekil: three'nin ilk ayırmada okuduğu boş katman
  const img = h.doku.image as unknown as { data: { subarray(x: number, y: number): Uint8Array } };
  assert.equal(img.data.subarray(0, 64).length, 64);
  assert.equal(h.hazirMi(d), false);
  assert.equal(dokuHavuzuKur(2, 259, false).seviye, 1);
  h.dispose();
});
