// blender/*.py'nin Blender'sız öz sınamaları (P7). Python 3 yoksa atlanır; yeniden hedefleme sınaması ayrıca UAL1
// zip'i önbellekte yoksa atlanır (araclar/onbellek/quaternius-ual; AGRI_ONBELLEK ile başka yer verilebilir).
//   python -I blender/saray.py --sina araclar/veri/saray-olculer.json
//   python -I blender/yeniden-hedef.py --sina <UAL1 zip>
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ARAC_VERI, DEPO_KOKU, ONBELLEK } from '../yollar.ts';

function pythonBul(): string | null {
  for (const p of ['python3', 'python']) {
    const r = spawnSync(p, ['-I', '-c', 'import sys; print(sys.version_info[0])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3') return p;
  }
  return null;
}
const PYTHON = pythonBul();
const UAL1 = path.join(ONBELLEK, 'quaternius-ual', 'universal_animation_librarystandard.zip');

function calistir(...arg: string[]) {
  return spawnSync(PYTHON!, ['-I', ...arg], { cwd: DEPO_KOKU, encoding: 'utf8', timeout: 300_000 });
}

test('saray.py --sina: taban 115 × 50, 1–50 carp kutusu, üçgen bütçesi', { skip: PYTHON ? false : 'python 3 yok' }, () => {
  const r = calistir(path.join('blender', 'saray.py'), '--sina', path.join(ARAC_VERI, 'saray-olculer.json'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /hata: yok/);
  const carp = Number(/carp: (\d+)/.exec(r.stdout)?.[1]);
  assert.ok(carp >= 1 && carp <= 50, r.stdout);
});

test('yeniden-hedef.py --sina: dünya ve yön farkı ≈ 0, zemin düzeltmesi yalnız düşey', {
  skip: !PYTHON ? 'python 3 yok' : !fs.existsSync(UAL1) ? `UAL1 önbellekte yok: ${UAL1}` : false,
}, () => {
  const r = calistir(path.join('blender', 'yeniden-hedef.py'), '--sina', UAL1);
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr);
  assert.match(r.stdout, /SONUÇ: geçti/);
  assert.equal((r.stdout.match(/zemin_ek: kalça yalnız düşeyde/g) ?? []).length, 3);
});
