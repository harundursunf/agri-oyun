// P5. UAL1 mankeninden geçici oyuncu modeli (MIMARI.md §8.3). npm run model:yer-tutucu
//
// Girdi: <AGRI_ONBELLEK>/quaternius-ual/universal_animation_librarystandard.zip (CC0, sha256 Ek A.1).
//   Önbellekte yoksa KAYNAK.url'den indirilir; sha256 tutmazsa diske yazılmaz ve araç 1 ile çıkar.
//   Zip YALNIZ OKUNUR: içindeki AnimationLibrary_Godot_Standard.glb belleğe açılır (diske yazılmaz),
//   yalnız ayrıştırılır; zipten hiçbir şey çalıştırılmaz.
// İşlem (gltf-transform):
//   - tek mesh ve skin korunur (13.744 üçgen, 53 eklem);
//   - iki parça (gövde, eklem) köşe rengiyle tek malzemede birleştirilir: 1 çizim çağrısı;
//   - dokusuz model olduğu için UV'ler atılır;
//   - klipler Idle_Loop → bekle, Walk_Loop → yuru, Jog_Fwd_Loop → kos, Sprint_Loop → hizli_kos; diğer 42 klip silinir;
//   - dört klipte de dinlenme değerinde sabit kalan kanallar atılır, resample, meshopt.
// Ölçüm (three AnimationMixer, Node'da; web/dunya/src/oyuncu/adim.ts, oyunun yüklemede kullandığı kodun aynısı):
//   temas = parmak kökü (DEF-toe) ya da topuk noktası (bileğin altındaki zemin noktası, ayağa bağlı) dinlenme
//   yüksekliğinin 1 cm içinde. Adım hızı: temas noktasının köke göre geriye hızının ortancası → adim_hizi_m_sn.
//   Bağımsız doğrulama: her temas penceresinde yer değiştirme / süre. Sol ayağın değdiği faz → ayak_fazi.
// Çıktı: statik/model/yer-tutucu.glb ve statik/model/yer-tutucu.bilgi.json.
//
// Çıkış kodu: 0 tamam; 1 girdi ya da denetim hatası.

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { NodeIO, type Accessor, type Animation, type Document, type Node as GNode } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { AnimationMixer, Box3, Vector3, type AnimationClip, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder as UcMeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { yuruyusOlc, type AdimOlcumu } from '../../web/dunya/src/oyuncu/adim.ts';
import { DEPO_KOKU, MODEL, ONBELLEK } from '../yollar.ts';

/** Ek A.1 */
export const KAYNAK = {
  dosya: 'quaternius-ual/universal_animation_librarystandard.zip',
  sha256: '18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2',
  url: 'https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip',
  icerik: 'Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb',
  lisans: 'CC0 1.0 Universal (zip içindeki License.txt)',
} as const;

/** Kaynak klip → oyun klibi (MIMARI.md §8.2) */
export const KLIPLER = { Idle_Loop: 'bekle', Walk_Loop: 'yuru', Jog_Fwd_Loop: 'kos', Sprint_Loop: 'hizli_kos' } as const;
const YURUYUS = ['yuru', 'kos', 'hizli_kos'] as const;
type YuruyusKlibi = (typeof YURUYUS)[number];

/** Mankenin malzemesi: alçı/boyalı ahşap gibi mat; eklemler koyu grafit. Kaynaktaki turuncu-mor yerine
 *  nötr tonlar (geçici karakter; gerçek karakter MPFB'den gelir). Doğrusal renk. */
const RENK = { govde: [0.42, 0.40, 0.37], eklem: [0.055, 0.052, 0.05] } as const;
const PURUZ = 0.72;

const CIKTI_GLB = path.join(MODEL, 'yer-tutucu.glb');
const CIKTI_BILGI = path.join(MODEL, 'yer-tutucu.bilgi.json');

// ---------------------------------------------------------------------------
// Zip (yalnız okuma). Merkez dizinden girdiyi bulur, yerel başlığı atlar, deflate'i bellekte açar.
// ---------------------------------------------------------------------------

/** Zip içindeki adı tam eşleşen girdiyi belleğe açar; CRC32 denetlenir. */
export function zipGirdisi(zip: Buffer, ad: string): Buffer {
  let son = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      son = i;
      break;
    }
  }
  if (son < 0) throw new Error('zip: merkez dizin sonu bulunamadı');
  const sayi = zip.readUInt16LE(son + 10);
  let p = zip.readUInt32LE(son + 16);
  for (let k = 0; k < sayi; k++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: bozuk merkez dizin');
    const yontem = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const sikisik = zip.readUInt32LE(p + 20);
    const acik = zip.readUInt32LE(p + 24);
    const adUz = zip.readUInt16LE(p + 28);
    const ekUz = zip.readUInt16LE(p + 30);
    const yorumUz = zip.readUInt16LE(p + 32);
    const yerel = zip.readUInt32LE(p + 42);
    const girdiAdi = zip.toString('utf8', p + 46, p + 46 + adUz);
    if (girdiAdi === ad) {
      if (zip.readUInt32LE(yerel) !== 0x04034b50) throw new Error('zip: bozuk yerel başlık');
      const bas = yerel + 30 + zip.readUInt16LE(yerel + 26) + zip.readUInt16LE(yerel + 28);
      const ham = zip.subarray(bas, bas + sikisik);
      let veri: Buffer;
      if (yontem === 0) veri = Buffer.from(ham);
      else if (yontem === 8) veri = zlib.inflateRawSync(ham, { maxOutputLength: acik + 1 });
      else throw new Error(`zip: desteklenmeyen sıkıştırma ${yontem}`);
      if (veri.length !== acik) throw new Error(`zip: boyut tutmadı (${veri.length} ≠ ${acik})`);
      if (zlib.crc32(veri) !== crc) throw new Error('zip: CRC32 tutmadı');
      return veri;
    }
    p += 46 + adUz + ekUz + yorumUz;
  }
  throw new Error(`zip: girdi yok: ${ad}`);
}

// ---------------------------------------------------------------------------
// Animasyon temizliği
// ---------------------------------------------------------------------------

type Yol = 'translation' | 'rotation' | 'scale';

/** Kanalın bütün anahtarları düğümün dinlenme değerine eşit mi? */
function dinlenmedeSabit(cikti: Accessor, dugum: GNode, yol: Yol): boolean {
  const dinlenme = yol === 'translation' ? dugum.getTranslation() : yol === 'rotation' ? dugum.getRotation() : dugum.getScale();
  const d = dinlenme as number[];
  const el: number[] = [];
  for (let i = 0; i < cikti.getCount(); i++) {
    cikti.getElement(i, el);
    if (yol === 'rotation') {
      const nokta = el[0] * d[0] + el[1] * d[1] + el[2] * d[2] + el[3] * d[3];
      if (Math.abs(nokta) < 1 - 1e-7) return false;
    } else {
      for (let k = 0; k < d.length; k++) if (Math.abs(el[k] - d[k]) > 1e-5) return false;
    }
  }
  return true;
}

/** Dört klipte de dinlenme değerinde sabit kalan kanalları atar (mixer o kemiği zaten dinlenmede bırakır). */
function sabitKanallariAt(animasyonlar: Animation[]): number {
  const anahtar = (d: GNode, y: string) => `${d.getName()}|${y}`;
  const atilamaz = new Set<string>();
  for (const a of animasyonlar) {
    for (const k of a.listChannels()) {
      const d = k.getTargetNode();
      const y = k.getTargetPath() as Yol;
      if (!d) continue;
      const c = k.getSampler()?.getOutput();
      if (!c || !dinlenmedeSabit(c, d, y)) atilamaz.add(anahtar(d, y));
    }
  }
  let atilan = 0;
  for (const a of animasyonlar) {
    for (const k of a.listChannels()) {
      const d = k.getTargetNode();
      if (!d || atilamaz.has(anahtar(d, k.getTargetPath() as string))) continue;
      const s = k.getSampler();
      k.dispose();
      s?.dispose();
      atilan++;
    }
  }
  // Atma kararı dört klip için ortak: her klipte aynı kanal takımı kalır (geçişte bir kemik "sahipsiz" kalmaz)
  return atilan;
}

// ---------------------------------------------------------------------------
// Belge işleme
// ---------------------------------------------------------------------------

async function isle(doc: Document): Promise<{ atilanKanal: number }> {
  const kok = doc.getRoot();

  // 1) Klipler
  const tutulan: Animation[] = [];
  for (const a of kok.listAnimations()) {
    const yeni = (KLIPLER as Record<string, string>)[a.getName()];
    if (yeni) {
      a.setName(yeni);
      tutulan.push(a);
    } else {
      for (const k of a.listChannels()) k.dispose();
      for (const s of a.listSamplers()) s.dispose();
      a.dispose();
    }
  }
  if (tutulan.length !== 4) throw new Error(`4 klip bekleniyordu, ${tutulan.length} bulundu`);

  // 2) Mesh: UV'leri at, köşe rengi ekle, tek malzeme, parçaları birleştir
  const meshler = kok.listMeshes();
  if (meshler.length !== 1) throw new Error(`1 mesh bekleniyordu, ${meshler.length} bulundu`);
  const mesh = meshler[0];
  const malzeme = doc.createMaterial('manken')
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(PURUZ)
    .setMetallicFactor(0);
  const parcalar = mesh.listPrimitives();
  const tampon = kok.listBuffers()[0];
  for (const p of parcalar) {
    for (const s of ['TEXCOORD_0', 'TEXCOORD_1']) p.setAttribute(s, null);
    const eski = p.getMaterial()?.getName() ?? '';
    const r = eski === 'M_Joints' ? RENK.eklem : RENK.govde;
    const n = p.getAttribute('POSITION')!.getCount();
    const renk = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      renk[i * 4] = Math.round(r[0] * 255);
      renk[i * 4 + 1] = Math.round(r[1] * 255);
      renk[i * 4 + 2] = Math.round(r[2] * 255);
      renk[i * 4 + 3] = 255;
    }
    p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(renk).setNormalized(true).setBuffer(tampon));
    p.setMaterial(malzeme);
  }
  const birlesik = joinPrimitives(parcalar);
  for (const p of parcalar) {
    mesh.removePrimitive(p);
    p.dispose();
  }
  mesh.addPrimitive(birlesik);
  for (const m of kok.listMaterials()) if (m !== malzeme) m.dispose();

  // İskeletli mesh düğümü sahne köküne alınır (glTF: üst dönüşümler iskeletli meshi etkilemez;
  // kaynakta üst düğüm "Rig" birim dönüşümlü, doğrulayıcı NODE_SKINNED_MESH_NON_ROOT uyarısı veriyordu)
  const sahne = kok.listScenes()[0];
  for (const d of kok.listNodes()) {
    if (!d.getMesh() || !d.getSkin()) continue;
    const ust = d.getParentNode();
    if (ust) {
      ust.removeChild(d);
      sahne.addChild(d);
    }
  }

  // 3) Kanallar
  const atilanKanal = sabitKanallariAt(tutulan);

  await doc.transform(
    resample({ tolerance: 1e-5 }),
    prune({ keepLeaves: true, keepAttributes: false }),
    dedup(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  return { atilanKanal };
}

// ---------------------------------------------------------------------------
// Ölçüm (three)
// ---------------------------------------------------------------------------

/** Kalçanın (DEF-hips) döngüdeki en büyük yatay kayması (m): klipler yerinde mi */
function kokKaymasi(kok: Object3D, klip: AnimationClip): number {
  const kalca = kok.getObjectByName('DEF-hips');
  if (!kalca) throw new Error('DEF-hips yok');
  const mixer = new AnimationMixer(kok);
  mixer.clipAction(klip).play();
  const ilk = new Vector3();
  const v = new Vector3();
  let kayma = 0;
  for (let i = 0; i < 64; i++) {
    mixer.setTime((i * klip.duration) / 64);
    kok.updateMatrixWorld(true);
    kalca.getWorldPosition(v);
    if (i === 0) ilk.copy(v);
    kayma = Math.max(kayma, Math.hypot(v.x - ilk.x, v.z - ilk.z));
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(kok);
  return kayma;
}

async function olc(glb: Uint8Array): Promise<{
  klipler: { ad: string; sure: number }[]; yuruyus: Record<YuruyusKlibi, AdimOlcumu>; kokKaymasi: Record<YuruyusKlibi, number>;
  boy: number; ayakY: number;
  ucgen: number; kose: number; kemik: number; skin: number; cizimCagrisi: number;
}> {
  await UcMeshoptDecoder.ready;
  const yukleyici = new GLTFLoader().setMeshoptDecoder(UcMeshoptDecoder);
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer;
  const gltf = await yukleyici.parseAsync(ab, '');
  const kok = gltf.scene;
  const skinliler: SkinnedMesh[] = [];
  let ucgen = 0;
  let kose = 0;
  let cizim = 0;
  kok.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isMesh) return;
    cizim++;
    const g = m.geometry;
    kose += g.getAttribute('position').count;
    ucgen += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    if (m.isSkinnedMesh) skinliler.push(m);
  });
  const klipler = gltf.animations.map((k) => ({ ad: k.name, sure: Number(k.duration.toFixed(4)) }));
  const klip = (ad: string) => {
    const k = gltf.animations.find((c) => c.name === ad);
    if (!k) throw new Error(`${ad} klibi yok`);
    return k;
  };

  // Ayak teması: kök henüz dinlenme pozundayken (hiçbir klip oynamadan) ölçülür
  const yuruyus = yuruyusOlc(kok, { yuru: klip('yuru'), kos: klip('kos'), hizli_kos: klip('hizli_kos') }, 240);
  if (!yuruyus) throw new Error('ayak kemikleri yok (DEF-footL/R, DEF-toeL/R)');
  const kayma = { yuru: kokKaymasi(kok, klip('yuru')), kos: kokKaymasi(kok, klip('kos')), hizli_kos: kokKaymasi(kok, klip('hizli_kos')) };

  // Boy: bekle klibinin ilk karesinde iskeletli sınır kutusu
  const bekle = gltf.animations.find((k) => k.name === 'bekle');
  if (!bekle) throw new Error('bekle klibi yok');
  const mixer = new AnimationMixer(kok);
  mixer.clipAction(bekle).play();
  mixer.setTime(0);
  kok.updateMatrixWorld(true);
  const kutu = new Box3();
  for (const m of skinliler) {
    m.computeBoundingBox();
    kutu.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
  }
  mixer.stopAllAction();

  return {
    klipler, yuruyus, kokKaymasi: kayma, boy: kutu.max.y - kutu.min.y, ayakY: kutu.min.y, ucgen, kose,
    kemik: skinliler[0]?.skeleton.bones.length ?? 0, skin: new Set(skinliler.map((s) => s.skeleton)).size, cizimCagrisi: cizim,
  };
}

function gitSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: DEPO_KOKU, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const yuvarla = (x: number, b = 3) => Number(x.toFixed(b));

/** İndirmede kabul edilen en büyük boyut (zip 14,5 MB) */
const EN_BUYUK_INDIRME = 64 * 1024 * 1024;

/**
 * Zip'i önbellekten okur; yoksa KAYNAK.url'den indirir. sha256 tutmazsa dosya diske yazılmaz (indirilen)
 * ya da olduğu gibi bırakılır (önbellekteki) ve hata fırlatılır. İndirilen veri yalnız okunur.
 */
export async function zipHazirla(onbellek: string = ONBELLEK, indir: typeof fetch = fetch): Promise<Buffer> {
  const zipYolu = path.join(onbellek, KAYNAK.dosya);
  const ozet = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
  if (fs.existsSync(zipYolu)) {
    const zip = fs.readFileSync(zipYolu);
    const sha = ozet(zip);
    if (sha !== KAYNAK.sha256) throw new Error(`önbellekteki zip'in sha256'sı tutmadı: ${sha} (${zipYolu}; silip yeniden çalıştırın)`);
    return zip;
  }
  console.log(`önbellekte yok, indiriliyor: ${KAYNAK.url}`);
  const yanit = await indir(KAYNAK.url, { redirect: 'follow', headers: { 'user-agent': 'agri-oyun-arac/1' } });
  if (!yanit.ok) throw new Error(`indirme başarısız: ${yanit.status} ${yanit.statusText} (${KAYNAK.url})`);
  const uzunluk = Number(yanit.headers.get('content-length') ?? 0);
  if (uzunluk > EN_BUYUK_INDIRME) throw new Error(`indirme beklenenden büyük: ${uzunluk} B`);
  const zip = Buffer.from(await yanit.arrayBuffer());
  if (zip.length > EN_BUYUK_INDIRME) throw new Error(`indirme beklenenden büyük: ${zip.length} B`);
  const sha = ozet(zip);
  if (sha !== KAYNAK.sha256) throw new Error(`indirilen zip'in sha256'sı tutmadı: ${sha} (beklenen ${KAYNAK.sha256}); diske yazılmadı`);
  fs.mkdirSync(path.dirname(zipYolu), { recursive: true });
  const gecici = `${zipYolu}.${process.pid}.indiriliyor`;
  fs.writeFileSync(gecici, zip);
  fs.renameSync(gecici, zipYolu);
  console.log(`indirildi: ${zipYolu} (${zip.length} B, sha256 doğrulandı)`);
  return zip;
}

async function ana(): Promise<void> {
  const zip = await zipHazirla();
  const glbHam = zipGirdisi(zip, KAYNAK.icerik);
  console.log(`girdi: ${KAYNAK.icerik} (${glbHam.length} B, sha256 doğrulandı)`);

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(glbHam));
  const { atilanKanal } = await isle(doc);
  const cikti = await io.writeBinary(doc);

  const o = await olc(cikti);
  const hatalar: string[] = [];
  if (o.skin !== 1) hatalar.push(`skin ${o.skin} ≠ 1`);
  if (o.kemik !== 53) hatalar.push(`eklem ${o.kemik} ≠ 53`);
  if (o.ucgen !== 13_744) hatalar.push(`üçgen ${o.ucgen} ≠ 13.744`);
  const adlar = o.klipler.map((k) => k.ad).sort().join(',');
  if (adlar !== 'bekle,hizli_kos,kos,yuru') hatalar.push(`klipler: ${adlar}`);
  if (cikti.byteLength > 0.6 * 1024 * 1024) hatalar.push(`GLB ${cikti.byteLength} B > 0,6 MB`);
  const uyarilar: string[] = [];
  for (const ad of YURUYUS) {
    const y = o.yuruyus[ad];
    const v = y.adimHizi;
    // Kaba ölçüm hatası (yanlış kemik, yanlış eksen): insan yürüyüşü ve koşusu için anlamsız değer
    if (!(v >= 0.3 && v <= 12)) hatalar.push(`${ad} adım hızı ${v} m/s anlamsız (0,3–12 dışında)`);
    // Planın beklediği aralık (ilk-dilim-plani.json, P5 kabulü): dışındaysa uyarılır; ölçüm değiştirilmez
    else if (!(v >= 0.5 && v <= 8)) uyarilar.push(`${ad} adım hızı ${v.toFixed(3)} m/s, planın beklediği 0,5–8 aralığının dışında`);
    // Bağımsız doğrulama: iki ayağın temas pencereleri (yer değiştirme / süre) bulunmalı ve en az biri
    // ortancanın %10'u içinde olmalı (yanlış kemik, yanlış temas tanımı bunu bozar)
    const ayaklar = new Set(y.pencereler.map((p) => p.ayak));
    if (ayaklar.size !== 2) hatalar.push(`${ad}: iki ayağın temas penceresi yok`);
    if (!y.pencereler.some((p) => Math.abs(p.ortalamaHiz / v - 1) < 0.1)) {
      hatalar.push(`${ad}: temas pencerelerinin ortalama hızı ortancayla uyuşmuyor (${y.pencereler.map((p) => p.ortalamaHiz.toFixed(2))})`);
    }
    // Model +z'ye bakmalı (glTF; yonSahneDonusu bunu varsayar)
    if (!(y.ileri[1] > 0.95)) hatalar.push(`${ad}: ileri ekseni +z değil (${y.ileri})`);
    if (!(o.kokKaymasi[ad] < 0.1)) hatalar.push(`${ad}: kök yerinde değil (kalça ${o.kokKaymasi[ad]} m kayıyor)`);
  }
  if (!(o.boy > 1.5 && o.boy < 2.0)) hatalar.push(`boy ${o.boy} m (1,5–2,0 bekleniyordu)`);

  fs.mkdirSync(MODEL, { recursive: true });
  fs.writeFileSync(CIKTI_GLB, cikti);
  const bilgi = {
    surum: 1,
    model: 'model/yer-tutucu.glb',
    ad: 'Geçici oyuncu: UAL1 mankeni (Quaternius)',
    kaynak: { ...KAYNAK },
    lisans: [
      'Universal Animation Library [Standard] mankeni ve animasyonları: Quaternius, CC0 1.0 (kamu malı). ' +
        KAYNAK.url,
    ],
    ucgen: o.ucgen,
    kose: o.kose,
    kemik: o.kemik,
    skin: o.skin,
    cizimCagrisi: o.cizimCagrisi,
    bayt: cikti.byteLength,
    malzeme: { not: 'köşe rengi; kaynaktaki turuncu/mor yerine nötr mat tonlar', govde: RENK.govde, eklem: RENK.eklem, puruz: PURUZ },
    klipler: o.klipler.map((k) => ({ ...k, kaynak: Object.entries(KLIPLER).find(([, v]) => v === k.ad)?.[0] ?? '' })),
    adim_hizi_m_sn: Object.fromEntries(YURUYUS.map((a) => [a, yuvarla(o.yuruyus[a].adimHizi)])),
    ayak_fazi: Object.fromEntries(YURUYUS.map((a) => [a, yuvarla(o.yuruyus[a].solAyakFazi, 4)])),
    boy: yuvarla(o.boy),
    ayak_y: yuvarla(o.ayakY),
    ileri: '+z',
    olcum: {
      yontem:
        'web/dunya/src/oyuncu/adim.ts; three AnimationMixer, 240 Hz, kök uzayı, zemin y = 0. Temas: parmak kökü (DEF-toe) ' +
        'dinlenme yüksekliğinin 1 cm içinde YA DA topuk noktası (dinlenmede bileğin altındaki zemin noktası, DEF-foot\'a bağlı) ' +
        '1 cm içinde. Temas noktası: parmak yerdeyse parmak kökü, değilse topuk. adimHizi = temas noktasının köke göre ' +
        'geriye hızının ortancası (iki ayak). Doğrulama: her temas penceresinde yer değiştirme / süre (pencereler[].ortalamaHiz); ' +
        'adimBoyuM = adimHizi · süre / 2 (oran 1). Oyun aynı kodla yüklemede parça tablosu çıkarır (temas fazlı oynatma).',
      klipler: Object.fromEntries(YURUYUS.map((a) => {
        const y = o.yuruyus[a];
        return [a, {
          adimHizi: yuvarla(y.adimHizi, 4), hizYayilimi: yuvarla(y.hizYayilimi, 4), temasOrani: yuvarla(y.temasOrani),
          solAyakFazi: yuvarla(y.solAyakFazi, 4), ileri: y.ileri.map((v) => yuvarla(v, 4)), kokKaymasiM: yuvarla(o.kokKaymasi[a], 4),
          adimBoyuM: yuvarla((y.adimHizi * y.sure) / 2),
          pencereler: y.pencereler.map((p) => ({
            ayak: p.ayak, bas: yuvarla(p.bas, 4), son: yuvarla(p.son, 4), sure: yuvarla(p.sure, 4), yolM: yuvarla(p.yolM, 4),
            ortalamaHiz: yuvarla(p.ortalamaHiz, 4),
          })),
        }];
      })),
      atilanSabitKanal: atilanKanal,
      uyarilar,
    },
    uretim: { tarih: new Date().toISOString().slice(0, 10), arac: 'araclar/model/ual-yer-tutucu.ts', gitSha: gitSha() },
  };
  fs.writeFileSync(CIKTI_BILGI, JSON.stringify(bilgi, null, 2) + '\n');
  console.log(JSON.stringify({ glb: path.relative(DEPO_KOKU, CIKTI_GLB), bayt: cikti.byteLength, ...bilgi.adim_hizi_m_sn, boy: bilgi.boy, ucgen: o.ucgen, kemik: o.kemik, klipler: adlar }, null, 1));
  for (const u of uyarilar) console.warn('UYARI:', u);
  if (hatalar.length) {
    for (const h of hatalar) console.error('HATA:', h);
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  ana().catch((h: unknown) => {
    console.error(h instanceof Error ? h.stack : h);
    process.exitCode = 1;
  });
}
