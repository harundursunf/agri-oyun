// Üretim tarihi duvar saatinden alınmaz (MIMARI.md §5.1: aynı girdiden aynı sha256, hangi gün çalışırsa çalışsın).

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { DEPO_KOKU } from '../yollar.ts';
import { uretimTarihi } from './arac.ts';
import { saatiKaydir } from './saat-kaydir.ts';

/** SOURCE_DATE_EPOCH'u geçici olarak ayarlar ya da kaldırır */
function sdeIle<T>(deger: string | undefined, f: () => T): T {
  const eski = process.env.SOURCE_DATE_EPOCH;
  if (deger === undefined) delete process.env.SOURCE_DATE_EPOCH;
  else process.env.SOURCE_DATE_EPOCH = deger;
  try {
    return f();
  } finally {
    if (eski === undefined) delete process.env.SOURCE_DATE_EPOCH;
    else process.env.SOURCE_DATE_EPOCH = eski;
  }
}

test('uretimTarihi: SOURCE_DATE_EPOCH verilmişse ondan (UTC gün)', () => {
  assert.deepEqual(sdeIle('86399', () => uretimTarihi('2000-01-01')), { tarih: '1970-01-01', kaynak: 'SOURCE_DATE_EPOCH' });
  assert.deepEqual(sdeIle('86400', () => uretimTarihi('2000-01-01')), { tarih: '1970-01-02', kaynak: 'SOURCE_DATE_EPOCH' });
});

test('uretimTarihi: yoksa HEAD commit tarihi; git yoksa yedek', () => {
  const r = sdeIle(undefined, () => uretimTarihi('2000-01-01T00:00:00Z'));
  let ct: string | null = null;
  try {
    ct = execFileSync('git', ['log', '-1', '--format=%ct', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    // git yok
  }
  if (ct && /^\d+$/.test(ct)) assert.deepEqual(r, { tarih: new Date(Number(ct) * 1000).toISOString().slice(0, 10), kaynak: 'git HEAD' });
  else assert.deepEqual(r, { tarih: '2000-01-01', kaynak: 'yedek' });
});

test('uretimTarihi: duvar saati 400 gün kaydırılınca aynı sonuç', () => {
  const once = sdeIle(undefined, () => uretimTarihi('2000-01-01'));
  const gercek = Date.now();
  const geriAl = saatiKaydir(400 * 86_400_000);
  let sonra;
  try {
    // kayma gerçekten etkili: hem Date.now() hem argümansız new Date()
    assert.ok(Date.now() - gercek > 399 * 86_400_000);
    assert.ok(new Date().getTime() - gercek > 399 * 86_400_000);
    // açık zaman damgalı tarih kaymaz
    assert.equal(new Date(0).toISOString(), '1970-01-01T00:00:00.000Z');
    sonra = sdeIle(undefined, () => uretimTarihi('2000-01-01'));
  } finally {
    geriAl();
  }
  assert.ok(Math.abs(Date.now() - gercek) < 60_000, 'saat geri alınmadı');
  assert.deepEqual(sonra, once);
});
