// Arazi işçisi (MIMARI.md §6.5). Modül işçi: new Worker(new URL('./isci.ts', import.meta.url), { type: 'module' }).
//
// - Karoları indirir; ilk iki bayt 1f 8b ise DecompressionStream('gzip') ile açar (ortak/karo-bicimi.ts) ve
//   bayt sınırlı LRU önbellekte tutar (sınır kademenin karoBellekMB'si).
// - Düğüm isteğinde en derin yükseklik karosundan (ana iş parçacığı seçer) bikübik örnekle düğüm ağını kurar
//   (agKur.ts): konum, normal, köşe yükseklikleri (z=10'da çarpışma parçası).
// - Renk WebP'lerini createImageBitmap(colorSpaceConversion: 'none') + OffscreenCanvas ile RGBA'ya çözer;
//   görüntü opak olduğu için ön çarpma sorunu yok. Düşük kademede 256'ya küçültülür (resizeWidth).
// - Detay dokularını aynı yolla çözer (dikey çevrilmiş: satır 0 görüntünün altı, P1'in dokuDizisi ile aynı).
// - ?veri=ornek ya da P3 verisi yoksa renk/örtü/detay karolarını üretir (sentetikVeri.ts).
// - Bütün tamponlar transfer edilir.

import { karoAnahtari, karoKosesi, kenar } from '../../../../ortak/izgara.ts';
import { akisGzip, karoCoz } from '../../../../ortak/karo-bicimi.ts';
import type { Karo, KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { dugumAgiKur } from './agKur.ts';
import type { DokuYaniti, DugumYaniti, HataYaniti, IsciIstegi, IsciYaniti, KurIletisi, OzetYaniti, VeriKaynagi } from './isciProtokol.ts';
import { mipZinciri } from './mip.ts';
import { baytLruKur, type BaytLru } from './onbellek.ts';
import { karoOrnekle, type YukseklikOrnegi } from './ornekle.ts';
import {
  DETAY_KATMANLARI, dokuUret, ortuKaroUret, renkUret, yuksKaroUret, type DetayKatmani, type YukseklikIslevi,
} from './sentetikVeri.ts';

const ic = self as unknown as Worker;

let kaynak: VeriKaynagi = { tur: 'analitik' };
let onbellek: BaytLru<Karo> = baytLruKur(64 * 1024 * 1024);
const yolda = new Map<string, Promise<Karo>>();
let indirilen = 0;
let indirilenBayt = 0;

function gonder(y: IsciYaniti, aktar: Transferable[] = []): void {
  ic.postMessage(y, aktar);
}

async function indir(yol: string): Promise<Response> {
  if (kaynak.tur !== 'ag') throw new Error('ağ kaynağı yok');
  const r = await fetch(kaynak.kok + yol);
  if (!r.ok) throw new Error(`${yol}: HTTP ${r.status}`);
  // Vite geliştirme sunucusu olmayan dosyaya index.html döndürür
  if (/\btext\/html\b/i.test(r.headers.get('content-type') ?? '')) throw new Error(`${yol}: dosya yok (HTML yanıtı)`);
  return r;
}

async function karoIndir(katman: 'yuks' | 'ortu', a: Readonly<KaroAdresi>): Promise<Karo> {
  const r = await indir(`${katman}/${karoAnahtari(a)}.karo`);
  const bayt = new Uint8Array(await r.arrayBuffer());
  indirilen++;
  indirilenBayt += bayt.byteLength;
  const k = await karoCoz(bayt, akisGzip);
  if (k.katman !== katman || k.adres.z !== a.z || k.adres.x !== a.x || k.adres.y !== a.y) {
    throw new Error(`${katman}/${karoAnahtari(a)}: başlıktaki adres ${karoAnahtari(k.adres)}`);
  }
  return k;
}

function yuksAl(a: Readonly<KaroAdresi>): Promise<Karo> {
  const anahtar = karoAnahtari(a);
  const var_ = onbellek.al(anahtar);
  if (var_) return Promise.resolve(var_);
  let p = yolda.get(anahtar);
  if (p) return p;
  p = (async () => {
    const k = kaynak.tur === 'analitik' ? yuksKaroUret(a) : await karoIndir('yuks', a);
    onbellek.koy(anahtar, k, k.veri.byteLength + 96);
    return k;
  })();
  yolda.set(anahtar, p);
  const sil = () => yolda.delete(anahtar);
  p.then(sil, sil);
  return p;
}

/** Karonun alanına kenetlenmiş bikübik yükseklik işlevi (üretim için; önlük örnekleri kenara kenetlenir) */
function kenetliYukseklik(k: Karo): YukseklikIslevi {
  const c = karoKosesi(k.adres);
  const kn = kenar(k.adres.z);
  const o: YukseklikOrnegi = { h: 0, dE: 0, dN: 0 };
  return (e, n) => {
    const ee = Math.min(c.e + kn, Math.max(c.e, e));
    const nn = Math.min(c.n + kn, Math.max(c.n, n));
    return karoOrnekle(k, ee, nn, o)?.h ?? 0;
  };
}

async function rgbaCoz(blob: Blob, boy: number, cevir: boolean): Promise<Uint8Array> {
  const bmp = await createImageBitmap(blob, {
    colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: boy, resizeHeight: boy, resizeQuality: 'high',
    imageOrientation: cevir ? 'flipY' : 'from-image',
  });
  const tuval = new OffscreenCanvas(boy, boy);
  const c = tuval.getContext('2d', { willReadFrequently: true });
  if (!c) throw new Error('OffscreenCanvas 2d yok');
  c.drawImage(bmp, 0, 0);
  bmp.close();
  const d = c.getImageData(0, 0, boy, boy).data;
  return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
}

/** Satırları ters çevirir (satır 0 üst → satır 0 alt) */
function dikeyCevir(rgba: Uint8Array, boy: number): Uint8Array {
  const c = new Uint8Array(rgba.length);
  const satir = boy * 4;
  for (let y = 0; y < boy; y++) c.set(rgba.subarray(y * satir, (y + 1) * satir), (boy - 1 - y) * satir);
  return c;
}

async function isle(i: IsciIstegi): Promise<void> {
  switch (i.tur) {
    case 'dugum': {
      const k = await yuksAl(i.yuks);
      const t0 = performance.now();
      const ag = dugumAgiKur(i.adres, i.hucre, (e, n, c) => karoOrnekle(k, e, n, c) !== null);
      const y: DugumYaniti = {
        no: i.no, tur: 'dugum', merkezE: ag.merkezE, merkezN: ag.merkezN, tabanH: ag.tabanH, hMin: ag.hMin, hMax: ag.hMax,
        konum: ag.konum, normal: ag.normal, ebeveyn: ag.ebeveyn, yuzey: ag.yuzey, karoSinir: { hMin: k.hMin, hMax: k.hMax },
        sureMs: performance.now() - t0,
      };
      gonder(y, [ag.konum.buffer, ag.normal.buffer, ag.ebeveyn.buffer, ag.yuzey.yukseklik.buffer]);
      return;
    }
    case 'renk': {
      const t0 = performance.now();
      let rgba: Uint8Array;
      if (!i.uret && kaynak.tur === 'ag') {
        const r = await indir(`renk/${karoAnahtari(i.adres)}.webp`);
        const blob = await r.blob();
        indirilen++;
        indirilenBayt += blob.size;
        rgba = await rgbaCoz(blob, i.boy, false);
      } else if (kaynak.tur === 'analitik') {
        rgba = renkUret(i.adres, i.boy);
      } else {
        if (!i.yuks) throw new Error('renk üretimi için yükseklik karosu verilmedi');
        rgba = renkUret(i.adres, i.boy, kenetliYukseklik(await yuksAl(i.yuks)), false);
      }
      // Havuz katman katman yüklenir; mip zinciri burada (sRGB'ye duyarlı)
      const seviyeler = mipZinciri(rgba, i.boy, true);
      const y: DokuYaniti = { no: i.no, tur: 'rgba', rgba, seviyeler, boy: i.boy, sureMs: performance.now() - t0 };
      gonder(y, seviyeler.map((s) => s.buffer));
      return;
    }
    case 'ortu': {
      const t0 = performance.now();
      let veri: Uint8Array;
      if (!i.uret && kaynak.tur === 'ag') {
        veri = (await karoIndir('ortu', i.adres)).veri as Uint8Array;
      } else if (kaynak.tur === 'analitik') {
        veri = ortuKaroUret(i.adres).veri as Uint8Array;
      } else {
        if (!i.yuks) throw new Error('örtü üretimi için yükseklik karosu verilmedi');
        veri = ortuKaroUret(i.adres, kenetliYukseklik(await yuksAl(i.yuks)), false).veri as Uint8Array;
      }
      const y: DokuYaniti = { no: i.no, tur: 'rgba', rgba: veri, seviyeler: [veri], boy: 259, sureMs: performance.now() - t0 };
      gonder(y, [veri.buffer]);
      return;
    }
    case 'doku': {
      const t0 = performance.now();
      let rgba: Uint8Array;
      if (i.url) {
        const r = await fetch(i.url);
        if (!r.ok) throw new Error(`${i.url}: HTTP ${r.status}`);
        const blob = await r.blob();
        indirilen++;
        indirilenBayt += blob.size;
        rgba = await rgbaCoz(blob, i.boy, true);
      } else if (i.uret && (DETAY_KATMANLARI as readonly string[]).includes(i.uret.katman)) {
        rgba = dikeyCevir(dokuUret(i.uret.katman as DetayKatmani, i.uret.harita, i.boy), i.boy);
      } else {
        throw new Error('doku isteği: url ya da bilinen katman gerekli');
      }
      const y: DokuYaniti = { no: i.no, tur: 'rgba', rgba, seviyeler: [rgba], boy: i.boy, sureMs: performance.now() - t0 };
      gonder(y, [rgba.buffer]);
      return;
    }
    case 'ozet': {
      const y: OzetYaniti = {
        no: i.no, tur: 'ozet', karo: onbellek.sayi, bayt: onbellek.bayt, cikarilan: onbellek.cikarilan, indirilen, indirilenBayt,
      };
      gonder(y);
      return;
    }
  }
}

ic.onmessage = (ev: MessageEvent<KurIletisi | IsciIstegi>) => {
  const m = ev.data;
  if (m.tur === 'kur') {
    kaynak = m.kaynak;
    onbellek = baytLruKur(m.karoBellekBayt);
    return;
  }
  isle(m).catch((h: unknown) => {
    const y: HataYaniti = { no: m.no, tur: 'hata', hata: h instanceof Error ? h.message : String(h) };
    gonder(y);
  });
};
