// GLB sıkıştırma (MIMARI.md §8.1 adım 9): Blender çıktısını oyuna hazırlar.
//
//   npm run model:sikistir -- out/ham/oyuncu-male1591.glb --cikti out/karakter [--ktx2 evet|hayir|otomatik]
//
// Adımlar:
//   1. Normal haritaları 512'ye küçültülür (sharp). MASK malzemelerin alfa eşiği <ad>.bilgi.json'daki
//      'alfa_esigi'nden, renk çarpanı 'malzeme_carpani'ndan alınır.
//   2. gltf-transform optimize: --compress meshopt --texture-compress webp --texture-size 1024 --simplify false
//      (birleştirme, düzleştirme, palet ve örnekleme kapalı: parçalar ve adları korunur) → <ad>.glb
//   3. Aynısı --texture-compress ktx2 ile (KTX-Software 'ktx' komutu gerekir; CI'da kurulu) → <ad>.ktx2.glb
//   4. Her çıktı glTF doğrulayıcıdan geçer (hata varsa çıkış 1); 'inspect --format md' → <ad>.inspect.md
//   5. <ad>.bilgi.json çıktı klasörüne kopyalanır, dosya boyutları ve sıkıştırma ayarı eklenir.
// Çıkış kodu: 0 başarılı; 1 doğrulayıcı hatası ya da araç hatası; 2 kullanım hatası.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { DEPO_KOKU, depoYolu } from '../yollar.ts';
import { bilgiYolu, dogrula, glbIncele } from './denetle.ts';

const { values: s, positionals } = parseArgs({
  options: {
    cikti: { type: 'string' },
    ad: { type: 'string' },
    doku: { type: 'string', default: '1024' },
    normal: { type: 'string', default: '512' },
    ktx2: { type: 'string', default: 'otomatik' },
  },
  allowPositionals: true,
});
if (positionals.length !== 1 || !['evet', 'hayir', 'otomatik'].includes(s.ktx2)) {
  console.error('Kullanım: npm run model:sikistir -- <girdi.glb> [--cikti <klasör>] [--ad <ad>] [--doku 1024] [--normal 512] [--ktx2 evet|hayir|otomatik]');
  process.exit(2);
}
const girdi = depoYolu(positionals[0]);
const ad = s.ad ?? path.basename(girdi).replace(/\.glb$/i, '');
const cikti = depoYolu(s.cikti ?? path.dirname(girdi));
fs.mkdirSync(cikti, { recursive: true });
const dokuBoyu = Number(s.doku);
const normalBoyu = Number(s.normal);

// Paket package.json'u dışa açmıyor; kilit dosyasındaki sürüm node_modules'tan çalıştırılır.
const CLI = path.join(DEPO_KOKU, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');

function cli(...arg: string[]): string {
  const r = spawnSync(process.execPath, [CLI, ...arg], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`gltf-transform ${arg[0]} başarısız (${r.status})`);
  }
  return r.stdout;
}

function ktxVar(): boolean {
  const r = spawnSync('ktx', ['--version'], { encoding: 'utf8' });
  return r.status === 0;
}

// 1. ön işlem
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});
const doc = await io.read(girdi);
const bilgiGirdi = bilgiYolu(girdi);
const bilgi: Record<string, unknown> = fs.existsSync(bilgiGirdi) ? JSON.parse(fs.readFileSync(bilgiGirdi, 'utf8')) : {};
const esik = (bilgi.alfa_esigi ?? {}) as Record<string, number>;
// Renk çarpanı (ör. sarayda minarenin kırmızı taş sıraları aynı dokuyu kullanır): baseColorFactor
const carpan = (bilgi.malzeme_carpani ?? {}) as Record<string, number[]>;
// Doku rengi (ör. kaş): MASK dokusunun RGB'si tek renge çekilir, alfa korunur. MakeHuman kaş dokusu siyah
// çizgilerden oluşuyor; eşikle kesilince kenarları kapkara ve sert kalıyordu. Tek renkte mip zinciri de koyulaşmaz.
const dokuRengi = (bilgi.doku_rengi ?? {}) as Record<string, number[]>;
for (const m of doc.getRoot().listMaterials()) {
  if (m.getAlphaMode() === 'MASK' && esik[m.getName()] !== undefined) m.setAlphaCutoff(esik[m.getName()]);
  const c = carpan[m.getName()];
  if (c) m.setBaseColorFactor([c[0], c[1], c[2], 1]);
  const r = dokuRengi[m.getName()];
  const t = m.getBaseColorTexture();
  if (r && t?.getImage()) {
    const { data, info } = await sharp(t.getImage()!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const [kr, kg, kb] = r.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
    for (let i = 0; i < data.length; i += 4) {
      data[i] = kr;
      data[i + 1] = kg;
      data[i + 2] = kb;
    }
    t.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
  }
}
await doc.transform(textureCompress({ encoder: sharp, slots: /^normalTexture$/, resize: [normalBoyu, normalBoyu] }));
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'sikistir-'));
const ara = path.join(gecici, `${ad}.glb`);
await io.write(ara, doc);

// 2–3. optimize
const ortak = ['--compress', 'meshopt', '--texture-size', String(dokuBoyu), '--simplify', 'false', '--join', 'false',
  '--flatten', 'false', '--instance', 'false', '--palette', 'false'];
const webp = path.join(cikti, `${ad}.glb`);
cli('optimize', ara, webp, ...ortak, '--texture-compress', 'webp');
const ciktilar = [webp];
const ktxKullan = s.ktx2 === 'evet' || (s.ktx2 === 'otomatik' && ktxVar());
if (s.ktx2 === 'evet' && !ktxVar()) throw new Error("KTX2 istendi ama 'ktx' (KTX-Software 4.4+) bulunamadı");
let ktx2: string | null = null;
if (ktxKullan) {
  ktx2 = path.join(cikti, `${ad}.ktx2.glb`);
  cli('optimize', ara, ktx2, ...ortak, '--texture-compress', 'ktx2');
  ciktilar.push(ktx2);
} else {
  console.warn("uyarı: 'ktx' yok, KTX2 sürümü üretilmedi (CI'da KTX-Software 4.4.2 kurulur)");
}
fs.rmSync(gecici, { recursive: true, force: true });

// 4. doğrulama ve inceleme
let basarili = true;
const dosyalar: Record<string, unknown> = {};
for (const c of ciktilar) {
  const d = await dogrula(c);
  const oz = await glbIncele(c);
  const tur = c === ktx2 ? 'ktx2' : 'webp';
  dosyalar[tur] = { dosya: path.basename(c), bayt: oz.bayt, doku_bayt: oz.dokuBayt, ucgen: oz.ucgen, cizim: oz.cizim, gpu_doku_mb: oz.gpuDokuMb,
    dogrulayici: { hata: d.hata, uyari: d.uyari } };
  console.log(`${path.basename(c)}: ${(oz.bayt / 1e6).toFixed(3)} MB, ${oz.ucgen} üçgen, ${oz.cizim} çizim, doğrulayıcı ${d.hata} hata / ${d.uyari} uyarı`);
  if (d.hata > 0) {
    basarili = false;
    console.error(d.ilk.join('\n'));
  }
}
fs.writeFileSync(path.join(cikti, `${ad}.inspect.md`), cli('inspect', webp, '--format', 'md'));

// 5. bilgi.json
bilgi.sikistirma = {
  arac: 'gltf-transform 4.5.1 optimize',
  ayar: { meshopt: true, doku_en_cok: dokuBoyu, normal_en_cok: normalBoyu, sadelestirme: false },
  dosyalar,
};
fs.writeFileSync(path.join(cikti, `${ad}.bilgi.json`), JSON.stringify(bilgi, null, 1) + '\n');
process.exitCode = basarili ? 0 : 1;
