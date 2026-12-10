// Model bütçe denetimi (MIMARI.md §8.5): araclar/model/butce.json'a göre.
//
//   npm run model:denetle -- statik/model/deneme/oyuncu-male1591.glb --butce oyuncu-hafif
//   npm run model:denetle -- statik/model/saray.glb --butce saray
//   npm run model:denetle -- a.glb b.glb --butce oyuncu-generic [--json]
//
// Denetlenen: üçgen, eklem, köşe başına etki, çizim çağrısı, alfa kipleri, klipler, GLB boyutu (WebP ve
// KTX2 sürümü ayrı), GPU doku belleği tahmini, glTF doğrulayıcı hataları, <ad>.bilgi.json'da dolu olması
// gereken alanlar; saray için 'taban' düğümünün ölçüsü (saray-olculer.json ± tolerans) ve carp_* sayısı.
// Çıkış kodu: 0 bütün dosyalar bütçede; 1 aşım ya da hata; 2 kullanım hatası.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { getBounds, NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { ARACLAR, depoYolu } from '../yollar.ts';

export const MB = 1_000_000;

export interface Butce {
  aciklama?: string;
  ucgen_en_cok: number;
  eklem?: number;
  etki_en_cok?: number;
  cizim_en_cok?: number;
  glb_en_cok_mb: number;
  ktx2_glb_en_cok_mb?: number;
  doku_haric?: boolean;
  gpu_doku_ktx2_en_cok_mb?: number;
  alfa_kipleri?: string[];
  klipler?: string[];
  carp_en_az?: number;
  carp_en_cok?: number;
  taban?: { dugum: string; olcu: string; tolerans_m: number };
  bilgi_dolu?: string[];
}

export interface ParcaOzeti {
  dugum: string;
  ucgen: number;
  malzeme: string | null;
  alfa: string;
  ciftYuzlu: boolean;
}

export interface GlbOzeti {
  dosya: string;
  bayt: number;
  dokuBayt: number;
  ktx2: boolean;
  ucgen: number;
  cizim: number;
  parcalar: ParcaOzeti[];
  /** Deri başına eklem sayısı (meshopt nicemlemesi her ağa ayrı deri verir; eklemler ortaktır) */
  eklem: number[];
  /** Bütün derilerdeki farklı eklem düğümü sayısı */
  ortakEklem: number;
  /** Bütün deriler aynı eklem listesini mi kullanıyor */
  eklemlerAyni: boolean;
  etkiEnCok: number;
  klipler: { ad: string; sure: number; kanal: number }[];
  dokular: { ad: string; mime: string; en: number; boy: number; bayt: number }[];
  gpuDokuMb: number;
  carp: { ad: string; min: number[]; max: number[] }[];
  dugumKutulari: Record<string, { min: number[]; max: number[] }>;
  dogrulayici: { hata: number; uyari: number; ilk: string[] };
}

export async function glbOku(yol: string): Promise<Document> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  return io.read(yol);
}

/** Görüntü boyutu: PNG, JPEG, WebP ve KTX2 başlığından (kod çözmeden). */
export function goruntuBoyutu(b: Uint8Array, mime: string): { en: number; boy: number } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (mime === 'image/png') return { en: v.getUint32(16), boy: v.getUint32(20) };
  if (mime === 'image/ktx2') return { en: v.getUint32(20, true), boy: v.getUint32(24, true) };
  if (mime === 'image/webp') {
    const tur = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (tur === 'VP8X') return { en: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), boy: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (tur === 'VP8L') {
      const d = v.getUint32(21, true);
      return { en: (d & 0x3fff) + 1, boy: ((d >> 14) & 0x3fff) + 1 };
    }
    if (tur === 'VP8 ') return { en: v.getUint16(26, true) & 0x3fff, boy: v.getUint16(28, true) & 0x3fff };
  }
  if (mime === 'image/jpeg') {
    let p = 2;
    while (p < b.length) {
      if (b[p] !== 0xff) break;
      const isaret = b[p + 1];
      const uzun = v.getUint16(p + 2);
      if (isaret >= 0xc0 && isaret <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(isaret)) return { en: v.getUint16(p + 7), boy: v.getUint16(p + 5) };
      p += 2 + uzun;
    }
  }
  return { en: 0, boy: 0 };
}

/** Resmî glTF doğrulayıcı (gltf-transform CLI'ın kullandığı paket). */
export async function dogrula(yol: string): Promise<{ hata: number; uyari: number; ilk: string[] }> {
  const ad = 'gltf-validator';
  const v = (await import(ad)) as {
    default?: { validateBytes: (b: Uint8Array, s?: object) => Promise<ValidatorRaporu> };
    validateBytes?: (b: Uint8Array, s?: object) => Promise<ValidatorRaporu>;
  };
  const f = v.validateBytes ?? v.default?.validateBytes;
  if (!f) throw new Error('gltf-validator yüklenemedi');
  const r = await f(new Uint8Array(fs.readFileSync(yol)), { maxIssues: 1000 });
  const ilk = r.issues.messages.filter((m) => m.severity <= 1).slice(0, 8).map((m) => `${m.code}: ${m.message} (${m.pointer ?? ''})`);
  return { hata: r.issues.numErrors, uyari: r.issues.numWarnings, ilk };
}
interface ValidatorRaporu {
  issues: { numErrors: number; numWarnings: number; messages: { code: string; message: string; severity: number; pointer?: string }[] };
}

export async function glbIncele(yol: string): Promise<GlbOzeti> {
  const doc = await glbOku(yol);
  const kok = doc.getRoot();
  const parcalar: ParcaOzeti[] = [];
  const carp: GlbOzeti['carp'] = [];
  const dugumKutulari: GlbOzeti['dugumKutulari'] = {};
  let etkiEnCok = 0;
  for (const dugum of kok.listNodes()) {
    const ad = dugum.getName();
    const mesh = dugum.getMesh();
    if (!mesh) continue;
    const kutu = getBounds(dugum);
    dugumKutulari[ad] = { min: kutu.min.slice(), max: kutu.max.slice() };
    if (ad.startsWith('carp_')) {
      carp.push({ ad, min: kutu.min.slice(), max: kutu.max.slice() });
      continue;
    }
    for (const p of mesh.listPrimitives()) {
      const ind = p.getIndices();
      const konum = p.getAttribute('POSITION');
      const ucgen = Math.floor((ind ? ind.getCount() : konum?.getCount() ?? 0) / 3);
      const m = p.getMaterial();
      parcalar.push({ dugum: ad, ucgen, malzeme: m?.getName() ?? null, alfa: m?.getAlphaMode() ?? 'OPAQUE', ciftYuzlu: m?.getDoubleSided() ?? false });
      // Köşe başına etki: sıfır olmayan ağırlık sayısı (WEIGHTS_0, WEIGHTS_1 …)
      const agirliklar = p.listSemantics().filter((s) => s.startsWith('WEIGHTS_')).map((s) => p.getAttribute(s)!);
      if (agirliklar.length) {
        const n = agirliklar[0].getCount();
        const e: number[] = [];
        for (let i = 0; i < n; i++) {
          let say = 0;
          for (const a of agirliklar) {
            a.getElement(i, e);
            for (const w of e) if (w > 1e-6) say++;
          }
          if (say > etkiEnCok) etkiEnCok = say;
        }
      }
    }
  }
  const dokular = kok.listTextures().map((t) => {
    const img = t.getImage() ?? new Uint8Array();
    const mime = t.getMimeType();
    return { ad: t.getName() || t.getURI(), mime, ...goruntuBoyutu(img, mime), bayt: img.byteLength };
  });
  const ktx2 = dokular.some((d) => d.mime === 'image/ktx2');
  const gpuDokuMb = dokular.reduce((s, d) => s + d.en * d.boy * (d.mime === 'image/ktx2' ? 1 : 4) * (4 / 3), 0) / MB;
  const klipler = kok.listAnimations().map((a) => ({
    ad: a.getName(),
    sure: Math.max(0, ...a.listSamplers().map((s) => s.getInput()?.getMax([])[0] ?? 0)),
    kanal: a.listChannels().length,
  }));
  return {
    dosya: yol,
    bayt: fs.statSync(yol).size,
    dokuBayt: dokular.reduce((s, d) => s + d.bayt, 0),
    ktx2,
    ucgen: parcalar.reduce((s, p) => s + p.ucgen, 0),
    cizim: parcalar.length,
    parcalar,
    eklem: kok.listSkins().map((s) => s.listJoints().length),
    ortakEklem: new Set(kok.listSkins().flatMap((s) => s.listJoints())).size,
    eklemlerAyni: kok.listSkins().every((s, _, l) => s.listJoints().length === l[0].listJoints().length
      && s.listJoints().every((j, i) => j === l[0].listJoints()[i])),
    etkiEnCok,
    klipler,
    dokular,
    gpuDokuMb: Number(gpuDokuMb.toFixed(2)),
    carp,
    dugumKutulari,
    dogrulayici: await dogrula(yol),
  };
}

/** <ad>.glb ya da <ad>.ktx2.glb → <ad>.bilgi.json (aynı klasörde) */
export function bilgiYolu(glb: string): string {
  return glb.replace(/(\.ktx2)?\.glb$/i, '.bilgi.json');
}

/** bilgi.json'da noktalı yoldaki alan dolu mu: sayı > 0 ve sonlu; dizi ve nesne boş değil; dizgi boş değil. */
export function alanDolu(nesne: unknown, yol: string): boolean {
  let v: unknown = nesne;
  for (const p of yol.split('.')) {
    if (v === null || typeof v !== 'object') return false;
    v = (v as Record<string, unknown>)[p];
  }
  if (v === null || v === undefined) return false;
  if (typeof v === 'number') return Number.isFinite(v) && v > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return String(v).length > 0;
}

/** saray-olculer.json'un denetimde kullanılan kısmı */
export interface SarayOlculeri {
  olculer: Record<string, { deger: unknown; durum: string }>;
}

/** Saray tabanı: saray-olculer.json'daki [uzun, kısa] (m) */
function tabanOlcusu(v: SarayOlculeri): [number, number] {
  const d = v.olculer.taban.deger as [number, number];
  return [Math.max(...d), Math.min(...d)];
}

export interface DenetimSonucu {
  dosya: string;
  butce: string;
  gecti: boolean;
  hatalar: string[];
  olcum: Record<string, unknown>;
}

/**
 * Bütçe mantığı (dosya okumaz): GLB özeti, bilgi.json içeriği (yoksa null) ve saray ölçüleri (taban denetimi
 * varsa) verilir. Döner: hatalar (boşsa geçti) ve ölçüm özeti.
 */
export function butceDenetle(o: GlbOzeti, butce: Butce, bilgi: Record<string, unknown> | null, olculer: SarayOlculeri | null = null):
  { gecti: boolean; hatalar: string[]; olcum: Record<string, unknown> } {
  const hatalar: string[] = [];
  const h = (kosul: boolean, ileti: string) => {
    if (!kosul) hatalar.push(ileti);
  };
  const olcum: Record<string, unknown> = {
    bayt: o.bayt, dokuBayt: o.dokuBayt, ktx2: o.ktx2, ucgen: o.ucgen, cizim: o.cizim, eklem: o.eklem, etkiEnCok: o.etkiEnCok,
    alfa: [...new Set(o.parcalar.map((p) => p.alfa))], klipler: o.klipler.map((k) => `${k.ad} ${k.sure.toFixed(3)} s`),
    gpuDokuMb: o.gpuDokuMb, dokular: o.dokular.map((d) => `${d.ad || '?'} ${d.mime} ${d.en}×${d.boy} ${(d.bayt / 1000).toFixed(0)} kB`),
    parcalar: o.parcalar.map((p) => `${p.dugum} ${p.ucgen} ${p.alfa}${p.ciftYuzlu ? ' çift' : ''}`),
    dogrulayici: o.dogrulayici,
  };

  h(o.dogrulayici.hata === 0, `glTF doğrulayıcı: ${o.dogrulayici.hata} hata ${o.dogrulayici.ilk.join(' | ')}`);
  h(o.ucgen <= butce.ucgen_en_cok, `üçgen ${o.ucgen} > ${butce.ucgen_en_cok}`);
  if (butce.cizim_en_cok !== undefined) h(o.cizim <= butce.cizim_en_cok, `çizim çağrısı ${o.cizim} > ${butce.cizim_en_cok}`);
  const boyutSiniri = (o.ktx2 ? butce.ktx2_glb_en_cok_mb ?? butce.glb_en_cok_mb : butce.glb_en_cok_mb) * MB;
  const olculen = butce.doku_haric ? o.bayt - o.dokuBayt : o.bayt;
  olcum.boyutSiniriBayt = boyutSiniri;
  olcum.olculenBayt = olculen;
  h(olculen <= boyutSiniri, `GLB ${(olculen / MB).toFixed(3)} MB${butce.doku_haric ? ' (doku hariç)' : ''} > ${(boyutSiniri / MB).toFixed(2)} MB`);
  if (o.ktx2 && butce.gpu_doku_ktx2_en_cok_mb !== undefined) {
    h(o.gpuDokuMb <= butce.gpu_doku_ktx2_en_cok_mb, `GPU doku ${o.gpuDokuMb} MB > ${butce.gpu_doku_ktx2_en_cok_mb} MB`);
  }
  if (butce.eklem !== undefined) {
    // gltf-transform meshopt nicemlemesi, ters bağ matrislerine ağın nicemleme dönüşümünü katar; bu yüzden her
    // iskeletli ağın kendi derisi olur. Denetlenen: hepsi aynı eklem düğümlerini aynı sırayla kullanır.
    olcum.ortakEklem = o.ortakEklem;
    h(o.eklem.length >= 1, 'deri yok');
    h(o.eklemlerAyni, 'deriler farklı eklemler kullanıyor');
    h(o.ortakEklem === butce.eklem, `eklem ${o.ortakEklem} ≠ ${butce.eklem}`);
  }
  if (butce.etki_en_cok !== undefined) h(o.etkiEnCok <= butce.etki_en_cok, `köşe başına etki ${o.etkiEnCok} > ${butce.etki_en_cok}`);
  if (butce.alfa_kipleri) {
    for (const p of o.parcalar) h(butce.alfa_kipleri.includes(p.alfa), `${p.dugum}: alfa kipi ${p.alfa} (izinli: ${butce.alfa_kipleri.join(', ')})`);
  }
  if (butce.klipler) {
    const adlar = o.klipler.map((k) => k.ad).sort();
    h(JSON.stringify(adlar) === JSON.stringify([...butce.klipler].sort()), `klipler ${adlar.join(',')} ≠ ${butce.klipler.join(',')}`);
    for (const k of o.klipler) h(k.sure > 0 && k.kanal > 0, `${k.ad}: boş klip`);
  }
  if (butce.carp_en_az !== undefined || butce.carp_en_cok !== undefined) {
    olcum.carp = o.carp.length;
    h(o.carp.length >= (butce.carp_en_az ?? 0) && o.carp.length <= (butce.carp_en_cok ?? Infinity),
      `carp_* düğümü ${o.carp.length} (izinli ${butce.carp_en_az ?? 0}–${butce.carp_en_cok ?? '∞'})`);
  }
  if (butce.taban) {
    const k = o.dugumKutulari[butce.taban.dugum];
    if (!k) hatalar.push(`'${butce.taban.dugum}' düğümü yok`);
    else if (!olculer) hatalar.push(`taban ölçüsü okunamadı: ${butce.taban.olcu}`);
    else {
      const x = k.max[0] - k.min[0];
      const z = k.max[2] - k.min[2];
      const [uzun, kisa] = tabanOlcusu(olculer);
      olcum.taban = { x: Number(x.toFixed(4)), z: Number(z.toFixed(4)), beklenen: [uzun, kisa], not: 'yerel +Z giriş cephesi (doğu), boy +Z boyunca' };
      // Modelde boy (uzun kenar) +Z boyunca, en +X boyunca (sozlesme.ts YapiYerlesimi: boy yön boyunca)
      h(Math.abs(z - uzun) <= butce.taban.tolerans_m, `taban boyu (Z) ${z.toFixed(3)} m, beklenen ${uzun} ± ${butce.taban.tolerans_m}`);
      h(Math.abs(x - kisa) <= butce.taban.tolerans_m, `taban eni (X) ${x.toFixed(3)} m, beklenen ${kisa} ± ${butce.taban.tolerans_m}`);
    }
  }
  if (butce.bilgi_dolu?.length) {
    if (!bilgi) hatalar.push('bilgi.json yok');
    else {
      for (const alan of butce.bilgi_dolu) h(alanDolu(bilgi, alan), `bilgi.json: '${alan}' dolu değil`);
      if (butce.taban && olculer) {
        // saray-olculer.json'daki bütün 'tahmin' ve 'celiskili' ölçüler bilgi.json'da listeli olmalı
        for (const durum of ['tahmin', 'celiskili']) {
          const beklenen = Object.entries(olculer.olculer).filter(([, x]) => x.durum === durum).map(([ad]) => ad).sort();
          const bulunan = ((bilgi[durum] ?? []) as { ad: string }[]).map((x) => x.ad).sort();
          olcum[`bilgi_${durum}`] = bulunan;
          h(JSON.stringify(beklenen) === JSON.stringify(bulunan), `bilgi.json '${durum}': ${bulunan.join(',')} ≠ ${beklenen.join(',')}`);
        }
      }
      if (bilgi.adim_hizi_m_sn) olcum.adim_hizi_m_sn = bilgi.adim_hizi_m_sn;
      if (bilgi.boy_m) olcum.boy_m = bilgi.boy_m;
    }
  }
  return { gecti: hatalar.length === 0, hatalar, olcum };
}

export async function denetle(yol: string, butceAdi: string, butce: Butce): Promise<DenetimSonucu> {
  const o = await glbIncele(yol);
  const by = bilgiYolu(yol);
  const bilgi = fs.existsSync(by) ? (JSON.parse(fs.readFileSync(by, 'utf8')) as Record<string, unknown>) : null;
  const olculer = butce.taban ? (JSON.parse(fs.readFileSync(depoYolu(butce.taban.olcu), 'utf8')) as SarayOlculeri) : null;
  const r = butceDenetle(o, butce, bilgi, olculer);
  if (butce.bilgi_dolu?.length && !bilgi) r.hatalar.splice(r.hatalar.indexOf('bilgi.json yok'), 1, `bilgi.json yok: ${by}`);
  return { dosya: yol, butce: butceAdi, ...r };
}

export function butceOku(): Record<string, Butce> {
  return JSON.parse(fs.readFileSync(path.join(ARACLAR, 'model', 'butce.json'), 'utf8')).butceler;
}

async function ana(): Promise<void> {
  const { values: s, positionals } = parseArgs({
    options: { butce: { type: 'string' }, json: { type: 'boolean', default: false } },
    allowPositionals: true,
  });
  const butceler = butceOku();
  if (!positionals.length || !s.butce || !(s.butce in butceler)) {
    console.error(`Kullanım: npm run model:denetle -- <glb...> --butce ${Object.keys(butceler).join('|')}`);
    process.exit(2);
  }
  let hepsi = true;
  const sonuclar: DenetimSonucu[] = [];
  for (const p of positionals) {
    const yol = depoYolu(p);
    if (!fs.existsSync(yol)) {
      console.error(`dosya yok: ${yol}`);
      process.exit(2);
    }
    const r = await denetle(yol, s.butce, butceler[s.butce]);
    sonuclar.push(r);
    hepsi &&= r.gecti;
    if (!s.json) {
      console.log(`${r.gecti ? 'GEÇTİ' : 'KALDI'}  ${path.relative(process.cwd(), yol)}  [${s.butce}]`);
      for (const [k, v] of Object.entries(r.olcum)) console.log(`  ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
      for (const e of r.hatalar) console.log(`  ✗ ${e}`);
    }
  }
  if (s.json) console.log(JSON.stringify(sonuclar, null, 1));
  process.exitCode = hepsi ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await ana();
