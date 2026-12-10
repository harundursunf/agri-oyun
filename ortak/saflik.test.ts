// ortak/ saf kalmalı: three, DOM ve node:* içe aktarmaz (MIMARI.md §3). Testler (*.test.ts) hariç.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

function dosyalar(klasor: string): string[] {
  const sonuc: string[] = [];
  for (const g of fs.readdirSync(klasor, { withFileTypes: true })) {
    const yol = path.join(klasor, g.name);
    if (g.isDirectory()) sonuc.push(...dosyalar(yol));
    else if (g.name.endsWith('.ts') && !g.name.endsWith('.test.ts')) sonuc.push(yol);
  }
  return sonuc;
}

test('ortak/ dosyaları three, node:* ve DOM kullanmaz', () => {
  const yasak = [
    { ad: 'three', desen: /from\s+['"]three(\/[^'"]*)?['"]/ },
    { ad: 'node:*', desen: /from\s+['"]node:/ },
    { ad: 'Node yerleşik modülü', desen: /from\s+['"](fs|path|zlib|url|os|child_process)['"]/ },
    { ad: 'DOM', desen: /\b(document|window|localStorage|HTMLElement|navigator)\b/ },
  ];
  const liste = dosyalar(import.meta.dirname);
  assert.ok(liste.length >= 6);
  for (const dosya of liste) {
    // Yorum satırlarını atla
    const kod = fs.readFileSync(dosya, 'utf8').split('\n').filter((s) => !/^\s*(\/\/|\*|\/\*)/.test(s)).join('\n');
    for (const y of yasak) assert.ok(!y.desen.test(kod), `${path.relative(import.meta.dirname, dosya)}: ${y.ad} kullanılmış`);
  }
});
