// Oyuncu senaryosunun saf yardımcıları
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rapierModuluMu } from './oyuncu.ts';

test('Rapier modülü ağ kaydında geliştirmede ve yapıda tanınır; kaynak dosyalar sayılmaz', () => {
  // Geliştirme (Vite ön paketleme) ve paketlenmemiş hâli
  assert.ok(rapierModuluMu('http://127.0.0.1:5173/node_modules/.vite/deps/@dimforge_rapier3d-compat.js?v=4f1c2a'));
  assert.ok(rapierModuluMu('http://127.0.0.1:5173/node_modules/@dimforge/rapier3d-compat/rapier.mjs'));
  // Yapı: vite.config.ts'in 'rapier' parçası
  assert.ok(rapierModuluMu('http://127.0.0.1:3105/assets/rapier-BVOi10Q1.js'));
  // Kaynak dosyalar ve başka parçalar değil
  assert.equal(rapierModuluMu('http://127.0.0.1:5173/web/dunya/src/fizik/rapierDunya.ts'), false);
  assert.equal(rapierModuluMu('http://127.0.0.1:5173/web/dunya/src/fizik/rapierDunya.ts?t=1733900000'), false);
  assert.equal(rapierModuluMu('http://127.0.0.1:3105/assets/dunya-Ck3x9.js'), false);
  assert.equal(rapierModuluMu('http://127.0.0.1:3105/model/yer-tutucu.glb'), false);
});
