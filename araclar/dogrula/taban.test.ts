// 2B taban seçimi ve kabul ölçütü (araclar/dogrula/taban.ts): Windows tam 0, Linux yalnız ±2 düzeylik gürültü.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { TABAN } from '../yollar.ts';
import { IKI_BOYUT_SAYFALARI, farkKabulMu, farkSiniri, tabanGpuKipi, tabanKlasoru } from './taban.ts';

test('platforma göre taban klasörü ve tarayıcı kipi', () => {
  assert.equal(tabanKlasoru('win32'), TABAN);
  assert.equal(tabanKlasoru('linux'), path.join(TABAN, 'linux'));
  assert.equal(tabanKlasoru('darwin'), TABAN, 'kendi tabanı olmayan platform Windows tabanına düşer');
  assert.equal(tabanGpuKipi('linux'), 'yazilim');
  assert.equal(tabanGpuKipi('win32'), 'yerel');
});

test('her platform klasöründe üç 2B görüntüsü var', () => {
  for (const klasor of [tabanKlasoru('win32'), tabanKlasoru('linux')]) {
    for (const s of IKI_BOYUT_SAYFALARI) assert.ok(fs.existsSync(path.join(klasor, `2b-${s.ad}.png`)), `${klasor}: 2b-${s.ad}.png`);
  }
});

test('Windows: tam 0; tek piksellik 1 düzey fark bile geçmez', () => {
  const s = farkSiniri('win32');
  assert.equal(farkKabulMu({ farkliPiksel: 0, enBuyukFark: 0 }, s), true);
  assert.equal(farkKabulMu({ farkliPiksel: 1, enBuyukFark: 1 }, s), false);
});

test('Linux: ölçülen tarama gürültüsü geçer, gerileme biçimleri geçmez', () => {
  const s = farkSiniri('linux');
  assert.equal(farkKabulMu({ farkliPiksel: 0, enBuyukFark: 0 }, s), true);
  // sahne, y = 701 satırı: 1.236 / 1.256 / 1.490 piksel, ±2 düzey [ölçüldü]
  for (const n of [1236, 1256, 1490]) assert.equal(farkKabulMu({ farkliPiksel: n, enBuyukFark: 2 }, s), true, `${n}`);
  // soğuk sunucuda atla: 5.879 piksel, ±14 → yeniden denenir
  assert.equal(farkKabulMu({ farkliPiksel: 5879, enBuyukFark: 14 }, s), false);
  // tek bir belirgin piksel farkı
  assert.equal(farkKabulMu({ farkliPiksel: 1, enBuyukFark: 3 }, s), false);
  // geniş alanda hafif kayma
  assert.equal(farkKabulMu({ farkliPiksel: s.enCokPiksel + 1, enBuyukFark: 1 }, s), false);
  // Windows tabanıyla Linux görüntüsü (yazı tipleri farklı)
  assert.equal(farkKabulMu({ farkliPiksel: 404_005, enBuyukFark: 255 }, s), false);
});
