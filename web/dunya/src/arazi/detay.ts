// Detay dokuları (MIMARI.md §5.5, §6.5): 6 katman (otlak, çıplak, tarla, yol, kaya, kar) × diff (+ nor) dizisi.
//
// Kaynak sırası:
//   1. <veriKoku>doku/doku.json (P3; sentetikte araclar/sentetik.ts yazar). Biçim sözleşmede yok; hoşgörülü
//      okunur: katmanlar dizisi (sıra yukarıdaki gibi) ya da ad → katman eşlemesi; her katmanda ölçü (m) ve
//      boy başına dosyalar. Dosyası olmayan boyda en yakın küçük boy kullanılır.
//   2. doku.json yoksa (ya da ?veri=ornek) işçide üretilen döşenebilir sentetik dokular (sentetikVeri.ts).
// Diziyi önce P1'in varlik.dokuDizisi'yle ister (işçide çözer, önbellekler); o yoksa (S0 saplaması) aynı işi
// arazi işçisiyle yapar. Ortalama renk (detay / detayOrtalaması için) doku.json'da yoksa veriden hesaplanır.

import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace,
  UnsignedByteType, type CompressedArrayTexture, type WebGLRenderer,
} from 'three';
import { siteAdresi } from '../cekirdek/adres.ts';
import type { VarlikYukleyici } from '../cekirdek/arayuzler.ts';
import { DETAY_KATMANLARI, SENTETIK_DOKU_OLCUSU, dogrusalOrtalama } from './sentetikVeri.ts';

export interface DetayTakimi {
  diff: DataArrayTexture | CompressedArrayTexture;
  nor: DataArrayTexture | CompressedArrayTexture | null;
  olcekM: number[];
  ortalama: [number, number, number][];
  karRengi: [number, number, number];
  boy: number;
  kaynak: 'doku.json' | 'sentetik-uretim';
  gpuBayt: number;
  birak(): void;
}

/** Detay dokusunu işçiye çözdürür (url) ya da ürettirir; RGBA, satır 0 görüntünün altı */
export type DokuIsteyici = (istek: { url: string | null; uret: { katman: string; harita: 'diff' | 'nor' } | null; boy: number }) => Promise<Uint8Array>;

const BOY_ETIKETI: Record<number, string> = { 512: '512', 1024: '1k', 2048: '2k' };

interface OkunanKatman { olcuM: number; ortalama: [number, number, number] | null; dosyalar: Record<string, { diff?: string; nor?: string }> }

function sayiMi(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

/** doku.json'u hoşgörüyle okur; 6 katmanın hepsi bulunamazsa null */
export function dokuJsonOku(json: unknown): OkunanKatman[] | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, unknown>;
  const ham = j.katmanlar;
  const katmanlar: Record<string, unknown>[] = [];
  if (Array.isArray(ham)) {
    for (const ad of DETAY_KATMANLARI) {
      const k = ham.find((x) => x && typeof x === 'object' && ((x as { ad?: unknown }).ad === ad || (x as { katman?: unknown }).katman === ad));
      if (!k) return null;
      katmanlar.push(k as Record<string, unknown>);
    }
  } else if (ham && typeof ham === 'object') {
    for (const ad of DETAY_KATMANLARI) {
      const k = (ham as Record<string, unknown>)[ad];
      if (!k || typeof k !== 'object') return null;
      katmanlar.push(k as Record<string, unknown>);
    }
  } else {
    return null;
  }
  return katmanlar.map((k, i) => {
    // Ölçü: olcuM (m) ya da Poly Haven dimensions (mm, en büyük kenar)
    let olcuM = SENTETIK_DOKU_OLCUSU[DETAY_KATMANLARI[i]];
    if (sayiMi(k.olcuM)) olcuM = k.olcuM;
    else if (Array.isArray(k.dimensions) && k.dimensions.every(sayiMi)) olcuM = Math.max(...(k.dimensions as number[])) / 1000;
    const o = k.ortalamaDogrusal;
    const ortalama = Array.isArray(o) && o.length === 3 && o.every(sayiMi) ? (o as [number, number, number]) : null;
    const dosyalar: Record<string, { diff?: string; nor?: string }> = {};
    const d = k.dosyalar;
    if (d && typeof d === 'object') {
      for (const [boy, x] of Object.entries(d as Record<string, unknown>)) {
        if (x && typeof x === 'object') {
          const y = x as Record<string, unknown>;
          dosyalar[boy] = {
            diff: typeof y.diff === 'string' ? y.diff : undefined,
            nor: typeof y.nor === 'string' ? y.nor : typeof y.nor_gl === 'string' ? y.nor_gl : undefined,
          };
        }
      }
    }
    return { olcuM, ortalama, dosyalar };
  });
}

/** İstenen boy için kullanılacak boy etiketi: varsa kendisi, yoksa en büyük küçüğü, o da yoksa en küçüğü */
export function boySec(istenen: number, mevcut: readonly string[]): { etiket: string; boy: number } | null {
  const boylar = Object.entries(BOY_ETIKETI).filter(([, e]) => mevcut.includes(e)).map(([b, e]) => ({ boy: Number(b), etiket: e }));
  if (boylar.length === 0) return null;
  boylar.sort((a, b) => a.boy - b.boy);
  const tam = boylar.find((b) => b.boy === istenen);
  if (tam) return tam;
  const kucuk = boylar.filter((b) => b.boy < istenen);
  return kucuk.length > 0 ? kucuk[kucuk.length - 1] : boylar[0];
}

function diziKur(veri: Uint8Array, boy: number, sayi: number, renk: boolean, anizotropi: number): DataArrayTexture {
  const d = new DataArrayTexture(veri, boy, boy, sayi);
  d.format = RGBAFormat;
  d.type = UnsignedByteType;
  d.colorSpace = renk ? SRGBColorSpace : NoColorSpace;
  d.wrapS = d.wrapT = RepeatWrapping;
  d.magFilter = LinearFilter;
  d.minFilter = LinearMipmapLinearFilter;
  d.generateMipmaps = true;
  d.anisotropy = anizotropi;
  d.name = renk ? 'arazi-detay-diff' : 'arazi-detay-nor';
  d.needsUpdate = true;
  return d;
}

export async function detayYukle(o: {
  renderer: WebGLRenderer; varlik: VarlikYukleyici; veriKoku: string; analitik: boolean;
  istenenBoy: number; normalli: boolean; isteyici: DokuIsteyici;
}): Promise<DetayTakimi> {
  const anizotropi = Math.min(8, o.renderer.capabilities.getMaxAnisotropy());
  let katmanlar: OkunanKatman[] | null = null;
  let kok = '';
  if (!o.analitik) {
    kok = siteAdresi(`${o.veriKoku}doku/`);
    const r = await fetch(`${kok}doku.json`).catch(() => null);
    if (r?.ok && !/\btext\/html\b/i.test(r.headers.get('content-type') ?? '')) {
      katmanlar = dokuJsonOku(await r.json().catch(() => null));
    }
  }

  const veriDizisi = async (parcalar: Uint8Array[], boy: number, renk: boolean) => {
    const katman = boy * boy * 4;
    const veri = new Uint8Array(katman * parcalar.length);
    parcalar.forEach((p, i) => veri.set(p, i * katman));
    const d = diziKur(veri, boy, parcalar.length, renk, anizotropi);
    o.renderer.initTexture(d);
    // Yüklendikten sonra CPU kopyası tutulmaz (yeniden yükleme istenmez)
    (d.image as { data: Uint8Array | null }).data = null;
    return d;
  };

  if (katmanlar) {
    const ortak = DETAY_KATMANLARI.map((_, i) => Object.keys(katmanlar![i].dosyalar)).reduce((a, b) => a.filter((x) => b.includes(x)));
    const secim = boySec(o.istenenBoy, ortak);
    if (secim) {
      const url = (i: number, h: 'diff' | 'nor') => {
        const y = katmanlar![i].dosyalar[secim.etiket][h];
        return y ? new URL(y, kok).href : null;
      };
      const diffUrller = DETAY_KATMANLARI.map((_, i) => url(i, 'diff'));
      const norUrller = DETAY_KATMANLARI.map((_, i) => url(i, 'nor'));
      if (diffUrller.every((u) => u !== null)) {
        const yukle = async (urller: string[], renk: boolean): Promise<{ d: DataArrayTexture | CompressedArrayTexture; veri: Uint8Array[] | null; varlikli: boolean }> => {
          try {
            const d = await o.varlik.dokuDizisi(urller, renk, secim.boy);
            return { d, veri: null, varlikli: true };
          } catch {
            const parcalar = await Promise.all(urller.map((u) => o.isteyici({ url: u, uret: null, boy: secim.boy })));
            return { d: await veriDizisi(parcalar, secim.boy, renk), veri: parcalar, varlikli: false };
          }
        };
        const diff = await yukle(diffUrller as string[], true);
        const nor = o.normalli && norUrller.every((u) => u !== null) ? await yukle(norUrller as string[], false) : null;
        // Ortalama: doku.json'da yoksa veriden (P1 yolunda dizinin image.data'sı)
        let ortalama = katmanlar.map((k) => k.ortalama);
        if (ortalama.some((x) => x === null)) {
          const veri = diff.veri ?? (() => {
            const ham = (diff.d.image as { data?: Uint8Array | null }).data;
            if (!ham) return null;
            const kb = secim.boy * secim.boy * 4;
            return DETAY_KATMANLARI.map((_, i) => ham.subarray(i * kb, (i + 1) * kb));
          })();
          ortalama = ortalama.map((x, i) => x ?? (veri ? dogrusalOrtalama(veri[i]) : [0.3, 0.3, 0.3]));
        }
        const ort = ortalama as [number, number, number][];
        const anahtarlar = [diff, nor].filter((x) => x?.varlikli).map((x) => (x!.d.userData as { varlikAnahtari?: string }).varlikAnahtari);
        const tek = secim.boy * secim.boy * 4 * 6 * (4 / 3);
        return {
          diff: diff.d, nor: nor?.d ?? null, olcekM: katmanlar.map((k) => k.olcuM), ortalama: ort, karRengi: ort[5], boy: secim.boy,
          kaynak: 'doku.json', gpuBayt: Math.round(tek * (nor ? 2 : 1)),
          birak() {
            for (const a of anahtarlar) if (a) o.varlik.birak(a);
            if (!diff.varlikli) diff.d.dispose();
            if (nor && !nor.varlikli) nor.d.dispose();
          },
        };
      }
    }
  }

  // Üretim: 512, döşenebilir
  const boy = 512;
  const diffVeri = await Promise.all(DETAY_KATMANLARI.map((k) => o.isteyici({ url: null, uret: { katman: k, harita: 'diff' }, boy })));
  const norVeri = o.normalli
    ? await Promise.all(DETAY_KATMANLARI.map((k) => o.isteyici({ url: null, uret: { katman: k, harita: 'nor' }, boy })))
    : null;
  const ortalama = diffVeri.map((v) => dogrusalOrtalama(v));
  const diff = await veriDizisi(diffVeri, boy, true);
  const nor = norVeri ? await veriDizisi(norVeri, boy, false) : null;
  return {
    diff, nor, olcekM: DETAY_KATMANLARI.map((k) => SENTETIK_DOKU_OLCUSU[k]), ortalama, karRengi: ortalama[5], boy,
    kaynak: 'sentetik-uretim', gpuBayt: Math.round(boy * boy * 4 * 6 * (4 / 3) * (nor ? 2 : 1)),
    birak() {
      diff.dispose();
      nor?.dispose();
    },
  };
}
