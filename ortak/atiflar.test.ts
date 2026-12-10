// atiflar.ts testleri: zorunlu metinler MIMARI.md §13'teki gibi birebir duruyor mu?
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ATIFLAR, YASAL_NOTLAR } from './atiflar.ts';

const mimari = fs.readFileSync(path.join(import.meta.dirname, '..', 'MIMARI.md'), 'utf8');

test('kimlikler benzersiz, zorunlu metinler dolu', () => {
  const idler = [...ATIFLAR.map((a) => a.id), ...YASAL_NOTLAR.map((y) => y.id)];
  assert.equal(new Set(idler).size, idler.length);
  for (const a of ATIFLAR) assert.ok(a.metin.trim().length > 0 && a.lisans.trim().length > 0, a.id);
});

test('Copernicus 6(b), 6(c) (aslı ve Türkçesi), WorldCover ve OSM metinleri MIMARI.md §13 ile birebir', () => {
  const birebir = [
    ATIFLAR.find((a) => a.id === 'copernicus-dem')?.metin,
    ATIFLAR.find((a) => a.id === 'esa-worldcover')?.metin,
    ATIFLAR.find((a) => a.id === 'openstreetmap')?.metin,
    ...YASAL_NOTLAR.map((y) => y.metin),
  ];
  for (const metin of birebir) {
    assert.ok(metin, 'metin eksik');
    assert.ok(mimari.includes(`"${metin}"`), `MIMARI.md §13'te birebir yok: ${metin}`);
  }
  assert.ok(YASAL_NOTLAR.some((y) => y.dil === 'en') && YASAL_NOTLAR.some((y) => y.dil === 'tr'));
});

test('OpenTopography DOI ve WorldCover DOI yazılı', () => {
  assert.ok(ATIFLAR.some((a) => a.kaynak === 'doi:10.5069/G9028PQB'));
  assert.ok(ATIFLAR.some((a) => a.kaynak?.includes('10.5281/zenodo.7254221')));
});
