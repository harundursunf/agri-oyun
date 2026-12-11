// bulut.mjs: dispatch yükü (--kuru, ağa çıkmaz), karakter girdileri ve süre kaydı (P7).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { karakterGirdileri, sureEkle, sureKaydi } from './bulut.mjs';

const BULUT = path.join(import.meta.dirname, 'bulut.mjs');
const kuru = (...arg: string[]) => {
  const r = spawnSync(process.execPath, [BULUT, '--kuru', ...arg, '--ref', 'deneme-dali'], { encoding: 'utf8' });
  return { kod: r.status, yuk: r.status === 0 ? JSON.parse(r.stdout) : null, hata: r.stderr };
};

test('--kuru karakter --proxy male1591: ağa çıkmadan yük, çıkış 0', () => {
  const r = kuru('karakter', '--proxy', 'male1591');
  assert.equal(r.kod, 0, r.hata);
  assert.equal(r.yuk.kuru, true);
  assert.equal(r.yuk.depo, 'harundursunf/agri-oyun');
  assert.equal(r.yuk.is_akisi, 'karakter.yml');
  assert.equal(r.yuk.adres, 'https://api.github.com/repos/harundursunf/agri-oyun/actions/workflows/karakter.yml/dispatches');
  assert.deepEqual(r.yuk.govde, { ref: 'deneme-dali', inputs: { karakterler: 'deneme-erkek', proxy_karsilastirma: 'hayir' } });
});

test('--kuru saray ve varsayılan karakter yükü; bilinmeyen proxy 1, bilinmeyen komut 2 ile çıkar', () => {
  const s = kuru('saray');
  assert.equal(s.kod, 0, s.hata);
  assert.equal(s.yuk.is_akisi, 'saray.yml');
  assert.deepEqual(s.yuk.govde.inputs, { surum: 'v0' });
  const k = kuru('karakter');
  assert.deepEqual(k.yuk.govde.inputs, { karakterler: 'deneme-kadin,deneme-erkek', proxy_karsilastirma: 'evet' });
  const g = kuru('karakter', '--proxy', 'female_generic');
  assert.deepEqual(g.yuk.govde.inputs, { karakterler: 'deneme-kadin@female_generic', proxy_karsilastirma: 'hayir' });
  assert.equal(kuru('karakter', '--proxy', 'yok_proxy').kod, 1);
  assert.equal(spawnSync(process.execPath, [BULUT, 'bilinmeyen'], { encoding: 'utf8' }).status, 2);
});

test('karakterGirdileri: kayıt dışı karakter ve geçersiz karşılaştırma reddedilir', () => {
  const tanim = { karakterler: { a: { proxy: 'p1', karsilastirma_proxy: 'p1_generic' } } };
  assert.deepEqual(karakterGirdileri(tanim, {}), { karakterler: 'a', proxy_karsilastirma: 'evet' });
  assert.deepEqual(karakterGirdileri(tanim, { proxy: 'p1_generic', karsilastirma: 'evet' }), { karakterler: 'a@p1_generic', proxy_karsilastirma: 'evet' });
  assert.throws(() => karakterGirdileri(tanim, { karakterler: 'a,b' }), /yok: b/);
  assert.throws(() => karakterGirdileri(tanim, { karsilastirma: 'belki' }), /evet\|hayir/);
});

test('sureKaydi ve sureEkle: iş başına yukarı yuvarlanan faturalı dakika, aynı kimlik yinelenmez', () => {
  const c = {
    id: 7, run_number: 3, path: '.github/workflows/karakter.yml', head_branch: 'paket/p7-bulut', conclusion: 'success',
    created_at: '2026-12-10T19:00:00Z', run_started_at: '2026-12-10T19:00:05Z', updated_at: '2026-12-10T19:04:30Z',
  };
  const j = [
    { name: 'karakter', conclusion: 'success', started_at: '2026-12-10T19:00:10Z', completed_at: '2026-12-10T19:04:20Z' },
    { name: 'kisa', conclusion: 'success', started_at: '2026-12-10T19:00:10Z', completed_at: '2026-12-10T19:00:20Z' },
    { name: 'baslamadi', conclusion: 'skipped', started_at: null, completed_at: null },
  ];
  const k = sureKaydi(c, j);
  assert.equal(k.is_akisi, 'karakter.yml');
  assert.equal(k.sure_dk, 4.5);
  assert.deepEqual(k.isler.map((x: { sure_dk: number | null }) => x.sure_dk), [4.17, 0.17, null]);
  assert.equal(k.faturali_dk, 5 + 1);
  const v = sureEkle(sureEkle(null, k), { ...k, faturali_dk: 2 });
  assert.equal(v.kosular.length, 1);
  assert.equal(v.toplam_faturali_dk, 2);
  assert.equal(sureEkle(v, { ...k, id: 8 }).toplam_faturali_dk, 8);
});
