// denetle.ts: görüntü başlıkları, bilgi.json alanları, bütçe mantığı ve küçük bir GLB'nin incelenmesi (P7).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { alanDolu, butceDenetle, butceOku, glbIncele, goruntuBoyutu, type GlbOzeti } from './denetle.ts';

test('goruntuBoyutu: PNG, JPEG, WebP (kayıplı, kayıpsız, alfalı) ve KTX2 başlıkları', async () => {
  const ham = (en: number, boy: number, kanal: 3 | 4) => sharp(Buffer.alloc(en * boy * kanal, 120), { raw: { width: en, height: boy, channels: kanal } });
  const u8 = (b: Buffer) => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  assert.deepEqual(goruntuBoyutu(u8(await ham(37, 21, 3).png().toBuffer()), 'image/png'), { en: 37, boy: 21 });
  assert.deepEqual(goruntuBoyutu(u8(await ham(33, 17, 3).jpeg().toBuffer()), 'image/jpeg'), { en: 33, boy: 17 });
  assert.deepEqual(goruntuBoyutu(u8(await ham(29, 13, 3).webp().toBuffer()), 'image/webp'), { en: 29, boy: 13 });
  assert.deepEqual(goruntuBoyutu(u8(await ham(31, 15, 3).webp({ lossless: true }).toBuffer()), 'image/webp'), { en: 31, boy: 15 });
  const alfali = u8(await ham(27, 19, 4).webp({ alphaQuality: 50 }).toBuffer());
  assert.deepEqual(goruntuBoyutu(alfali, 'image/webp'), { en: 27, boy: 19 });
  // KTX2: 12 baytlık tanıtıcı, vkFormat, typeSize, pixelWidth (20), pixelHeight (24)
  const ktx = new Uint8Array(80);
  ktx.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(ktx.buffer).setUint32(20, 1024, true);
  new DataView(ktx.buffer).setUint32(24, 512, true);
  assert.deepEqual(goruntuBoyutu(ktx, 'image/ktx2'), { en: 1024, boy: 512 });
  assert.deepEqual(goruntuBoyutu(new Uint8Array(16), 'image/gif'), { en: 0, boy: 0 });
});

test('alanDolu: noktalı yol; sıfır, boş dizi, boş nesne ve boş dizgi dolu sayılmaz', () => {
  const b = { a: { b: 1.2, s: 0, d: [], n: {}, m: '', x: 'y', l: [1] }, z: null };
  assert.equal(alanDolu(b, 'a.b'), true);
  assert.equal(alanDolu(b, 'a.x'), true);
  assert.equal(alanDolu(b, 'a.l'), true);
  for (const y of ['a.s', 'a.d', 'a.n', 'a.m', 'z', 'a.yok', 'a.b.c', 'yok.yok']) assert.equal(alanDolu(b, y), false, y);
  assert.equal(alanDolu(b, 'a.n') || alanDolu({ v: Number.NaN }, 'v') || alanDolu({ v: -1 }, 'v'), false);
});

function oyuncuOzeti(): GlbOzeti {
  return {
    dosya: 'x.glb', bayt: 900_000, dokuBayt: 600_000, ktx2: false, ucgen: 15_000, cizim: 6,
    parcalar: [
      { dugum: 'govde', ucgen: 2200, malzeme: 'govde', alfa: 'OPAQUE', ciftYuzlu: false },
      { dugum: 'sac', ucgen: 5000, malzeme: 'sac', alfa: 'MASK', ciftYuzlu: true },
    ],
    eklem: [53, 53], ortakEklem: 53, eklemlerAyni: true, etkiEnCok: 4,
    klipler: ['bekle', 'yuru', 'kos', 'hizli_kos'].map((ad) => ({ ad, sure: 1, kanal: 159 })),
    dokular: [], gpuDokuMb: 30, carp: [], dugumKutulari: {}, dogrulayici: { hata: 0, uyari: 0, ilk: [] },
  };
}
const oyuncuBilgisi = () => ({ adim_hizi_m_sn: { yuru: 1, kos: 5, hizli_kos: 8 }, boy_m: 1.7, lisans: [{ id: 'makehuman' }] });

test('butceDenetle: oyuncu-hafif geçer; her aşım ayrı hata verir', () => {
  const b = butceOku()['oyuncu-hafif'];
  const iyi = butceDenetle(oyuncuOzeti(), b, oyuncuBilgisi());
  assert.deepEqual(iyi.hatalar, []);
  assert.equal(iyi.gecti, true);
  const bozuklar: [string, (o: GlbOzeti) => void, RegExp][] = [
    ['üçgen', (o) => { o.ucgen = 16_001; }, /üçgen 16001 > 16000/],
    ['çizim', (o) => { o.cizim = 8; }, /çizim çağrısı 8 > 7/],
    ['boyut', (o) => { o.bayt = 1_000_001; }, /GLB 1\.000 MB > 1\.00 MB/],
    ['eklem', (o) => { o.ortakEklem = 52; }, /eklem 52 ≠ 53/],
    ['deriler', (o) => { o.eklemlerAyni = false; }, /farklı eklemler/],
    ['deri yok', (o) => { o.eklem = []; }, /deri yok/],
    ['etki', (o) => { o.etkiEnCok = 5; }, /köşe başına etki 5 > 4/],
    ['alfa', (o) => { o.parcalar[1].alfa = 'BLEND'; }, /sac: alfa kipi BLEND/],
    ['klip', (o) => { o.klipler.pop(); }, /klipler bekle,kos,yuru ≠/],
    ['boş klip', (o) => { o.klipler[0].kanal = 0; }, /bekle: boş klip/],
    ['doğrulayıcı', (o) => { o.dogrulayici = { hata: 2, uyari: 0, ilk: ['X'] }; }, /glTF doğrulayıcı: 2 hata/],
  ];
  for (const [ad, boz, beklenen] of bozuklar) {
    const o = oyuncuOzeti();
    boz(o);
    const r = butceDenetle(o, b, oyuncuBilgisi());
    assert.equal(r.gecti, false, ad);
    assert.equal(r.hatalar.length, 1, `${ad}: ${r.hatalar.join(' | ')}`);
    assert.match(r.hatalar[0], beklenen, ad);
  }
  // KTX2 sürümü: 2 MB sınırı ve GPU doku sınırı
  const k = oyuncuOzeti();
  k.ktx2 = true;
  k.bayt = 1_500_000;
  k.gpuDokuMb = 8;
  assert.deepEqual(butceDenetle(k, b, oyuncuBilgisi()).hatalar, []);
  k.gpuDokuMb = 16;
  assert.match(butceDenetle(k, b, oyuncuBilgisi()).hatalar.join(), /GPU doku 16 MB > 15 MB/);
  // bilgi.json: eksik alan ve hiç olmaması
  const eksik = oyuncuBilgisi() as Record<string, unknown>;
  (eksik.adim_hizi_m_sn as Record<string, number>).kos = 0;
  assert.deepEqual(butceDenetle(oyuncuOzeti(), b, eksik).hatalar, ["bilgi.json: 'adim_hizi_m_sn.kos' dolu değil"]);
  assert.deepEqual(butceDenetle(oyuncuOzeti(), b, null).hatalar, ['bilgi.json yok']);
});

test('butceDenetle: saray tabanı ± tolerans, carp_* sayısı, tahmin ve çelişkili listeleri', () => {
  const b = butceOku().saray;
  const olculer = {
    olculer: {
      taban: { deger: [115, 50], durum: 'dogrulandi' },
      minare: { deger: null, durum: 'tahmin' },
      alan: { deger: 7600, durum: 'celiskili' },
    },
  };
  const ozet = (x: number, z: number, carp: number): GlbOzeti => ({
    ...oyuncuOzeti(), ucgen: 1000, cizim: 4, bayt: 1_400_000, dokuBayt: 1_000_000, eklem: [], ortakEklem: 0, klipler: [],
    parcalar: [{ dugum: 'yapi', ucgen: 1000, malzeme: 'tas', alfa: 'OPAQUE', ciftYuzlu: false }],
    carp: Array.from({ length: carp }, (_, i) => ({ ad: `carp_${i}`, min: [0, 0, 0], max: [1, 1, 1] })),
    dugumKutulari: { taban: { min: [-x / 2, -4, -z / 2], max: [x / 2, 0, z / 2] } },
  });
  const bilgi = { tahmin: [{ ad: 'minare' }], celiskili: [{ ad: 'alan' }], tahminler: [{ ad: 'tac_kapi' }], lisans: [{ id: 'poly-haven' }] };
  assert.deepEqual(butceDenetle(ozet(50.05, 114.95, 17), b, bilgi, olculer).hatalar, []);
  assert.match(butceDenetle(ozet(50, 115.2, 17), b, bilgi, olculer).hatalar.join(), /taban boyu \(Z\) 115\.200 m/);
  assert.match(butceDenetle(ozet(49.8, 115, 17), b, bilgi, olculer).hatalar.join(), /taban eni \(X\) 49\.800 m/);
  assert.match(butceDenetle(ozet(50, 115, 0), b, bilgi, olculer).hatalar.join(), /carp_\* düğümü 0/);
  assert.match(butceDenetle(ozet(50, 115, 51), b, bilgi, olculer).hatalar.join(), /carp_\* düğümü 51/);
  assert.match(butceDenetle(ozet(50, 115, 17), b, { ...bilgi, tahmin: [] }, olculer).hatalar.join(), /'tahmin':  ≠ minare/);
  // doku hariç boyut: 1,4 MB GLB'nin 1,0 MB'ı doku → 0,4 MB ≤ 1,5
  const r = butceDenetle(ozet(50, 115, 17), b, bilgi, olculer);
  assert.equal(r.olcum.olculenBayt, 400_000);
  const yok = ozet(50, 115, 17);
  yok.dugumKutulari = {};
  assert.match(butceDenetle(yok, b, bilgi, olculer).hatalar.join(), /'taban' düğümü yok/);
});

test('glbIncele: küçük GLB (taban, yapı, iki carp_ kutusu) ve doğrulayıcı', async () => {
  const doc = new Document();
  const tampon = doc.createBuffer();
  const kutu = (ad: string, mn: number[], mx: number[]) => {
    const k: number[] = [];
    for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]]) k.push(x, y, z);
    const konum = doc.createAccessor().setType('VEC3').setArray(new Float32Array(k)).setBuffer(tampon);
    const indis = doc.createAccessor().setType('SCALAR').setBuffer(tampon).setArray(new Uint16Array([
      0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]));
    const m = doc.createMaterial(ad);
    const ilkel = doc.createPrimitive().setAttribute('POSITION', konum).setIndices(indis).setMaterial(m);
    return doc.createNode(ad).setMesh(doc.createMesh(ad).addPrimitive(ilkel));
  };
  const sahne = doc.createScene();
  sahne.addChild(kutu('taban', [-25, -4, -57.5], [25, 0, 57.5]));
  sahne.addChild(kutu('yapi', [-5, 0, -5], [5, 9, 5]));
  sahne.addChild(kutu('carp_a', [-5, 0, -5], [5, 9, 5]));
  sahne.addChild(kutu('carp_b', [0, 0, 0], [1, 1, 1]));
  const yol = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'denetle-')), 'kucuk.glb');
  await new NodeIO().write(yol, doc);
  const o = await glbIncele(yol);
  assert.equal(o.ucgen, 24);                 // carp_* sayılmaz
  assert.equal(o.cizim, 2);
  assert.deepEqual(o.carp.map((c) => c.ad).sort(), ['carp_a', 'carp_b']);
  assert.deepEqual(o.dugumKutulari.taban, { min: [-25, -4, -57.5], max: [25, 0, 57.5] });
  assert.equal(o.dogrulayici.hata, 0);
  assert.equal(o.bayt, fs.statSync(yol).size);
  fs.rmSync(path.dirname(yol), { recursive: true, force: true });
});
