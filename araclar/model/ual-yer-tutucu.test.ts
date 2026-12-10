// ual-yer-tutucu.ts: eksik zip'in indirilmesi ve sha256 denetimi (ağa çıkmadan, sahte fetch ile).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { KAYNAK, zipHazirla } from './ual-yer-tutucu.ts';

function geciciKlasor(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ual-yer-tutucu-'));
}

test('önbellekte yoksa KAYNAK.url indirilir; sha256 tutmazsa diske yazılmaz', async () => {
  const kok = geciciKlasor();
  try {
    const istenen: string[] = [];
    const sahte = (async (url: string | URL | Request) => {
      istenen.push(String(url));
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    }) as typeof fetch;
    await assert.rejects(zipHazirla(kok, sahte), /sha256'sı tutmadı/);
    assert.deepEqual(istenen, [KAYNAK.url]);
    assert.equal(fs.existsSync(path.join(kok, KAYNAK.dosya)), false);
    // Yarım dosya da kalmaz
    const klasor = path.join(kok, path.dirname(KAYNAK.dosya));
    assert.ok(!fs.existsSync(klasor) || fs.readdirSync(klasor).length === 0);
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
});

test('indirme hata kodu dönerse araç durur', async () => {
  const kok = geciciKlasor();
  try {
    const sahte = (async () => new Response('yok', { status: 404, statusText: 'Not Found' })) as typeof fetch;
    await assert.rejects(zipHazirla(kok, sahte), /indirme başarısız: 404/);
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
});

test('önbellekteki dosyanın sha256\'sı tutmazsa indirilmez, hata verilir', async () => {
  const kok = geciciKlasor();
  try {
    const yol = path.join(kok, KAYNAK.dosya);
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, 'bozuk');
    let cagrildi = false;
    const sahte = (async () => {
      cagrildi = true;
      return new Response('');
    }) as typeof fetch;
    await assert.rejects(zipHazirla(kok, sahte), /önbellekteki zip/);
    assert.equal(cagrildi, false);
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
});
