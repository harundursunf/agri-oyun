// glTF belgesi üzerinde doku düzeltmeleri (P7; sikistir.ts kullanır). Hesap doku.ts'te; burada belgeden ağ ve
// doku okunur, sonuç dokulara geri yazılır.
//
//   yamalariUygula   bilgi.json 'doku_temizle': { <doku adı>: Yama[] } (ör. giysideki MakeHuman logosu)
//   tekRenkUygula    bilgi.json 'doku_rengi':   { <malzeme>: [r, g, b] } (kirpik)
//   deriyeIsleBelge  bilgi.json 'deriye_isle':  { <malzeme>: DeriIsleme } (kaş, saç çizgisi → gövde dokusu)

import type { Document, Mesh, Node, Primitive, Texture } from '@gltf-transform/core';
import sharp from 'sharp';
import { deriyeIsle, tekRenk, yamaUygula, type DeriSonucu, type Goruntu, type UcgenAgi, type Yama } from './doku.ts';

export async function dokuOku(t: Texture): Promise<Goruntu> {
  const img = t.getImage();
  if (!img) throw new Error(`doku boş: ${t.getName()}`);
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { veri: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), en: info.width, boy: info.height };
}

export async function dokuYaz(t: Texture, g: Goruntu): Promise<void> {
  const png = await sharp(Buffer.from(g.veri.buffer, g.veri.byteOffset, g.veri.byteLength), { raw: { width: g.en, height: g.boy, channels: 4 } }).png().toBuffer();
  t.setImage(new Uint8Array(png)).setMimeType('image/png');
}

type Mat4 = number[];

function carp(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16).fill(0);
  for (let s = 0; s < 4; s++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[s * 4 + r] += a[k * 4 + r] * b[s * 4 + k];
  return o;
}

/**
 * Ağın dinlenme duruşundaki dünya dönüşümü. İskeletli ağda glTF düğüm dönüşümünü yok sayar; bağ duruşunda her eklem
 * için eklem_dünya · ters_bağ aynıdır (meshopt nicemlemesinin ölçeği de ters bağ matrisine katılmıştır).
 */
export function dinlenmeMatrisi(n: Node): Mat4 {
  const deri = n.getSkin();
  if (!deri) return [...n.getWorldMatrix()];
  const ters = deri.getInverseBindMatrices();
  const e: number[] = [];
  if (ters) ters.getElement(0, e);
  else e.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  return carp([...deri.listJoints()[0].getWorldMatrix()], e);
}

/** İlkelin dünya konumları (dinlenme), TEXCOORD_0 ve üçgen indisleri. */
export function ilkelAgi(n: Node, p: Primitive): UcgenAgi {
  const M = dinlenmeMatrisi(n);
  const konum = p.getAttribute('POSITION');
  const uv = p.getAttribute('TEXCOORD_0');
  if (!konum || !uv) throw new Error(`${n.getName()}: POSITION ya da TEXCOORD_0 yok`);
  const n_ = konum.getCount();
  const k = new Float32Array(n_ * 3);
  const t = new Float32Array(n_ * 2);
  const e: number[] = [];
  for (let i = 0; i < n_; i++) {
    konum.getElement(i, e);
    k[i * 3] = M[0] * e[0] + M[4] * e[1] + M[8] * e[2] + M[12];
    k[i * 3 + 1] = M[1] * e[0] + M[5] * e[1] + M[9] * e[2] + M[13];
    k[i * 3 + 2] = M[2] * e[0] + M[6] * e[1] + M[10] * e[2] + M[14];
    uv.getElement(i, e);
    t[i * 2] = e[0];
    t[i * 2 + 1] = e[1];
  }
  const ind = p.getIndices();
  const indis = ind ? Uint32Array.from(ind.getArray() as ArrayLike<number>) : Uint32Array.from({ length: n_ }, (_, i) => i);
  return { konum: k, uv: t, indis };
}

/** Malzeme adına göre ilkeller (düğüm, ağ, ilkel). */
export function malzemeIlkelleri(doc: Document, malzeme: string): { dugum: Node; ag: Mesh; ilkel: Primitive }[] {
  const o: { dugum: Node; ag: Mesh; ilkel: Primitive }[] = [];
  for (const dugum of doc.getRoot().listNodes()) {
    const ag = dugum.getMesh();
    if (!ag) continue;
    for (const ilkel of ag.listPrimitives()) if (ilkel.getMaterial()?.getName() === malzeme) o.push({ dugum, ag, ilkel });
  }
  return o;
}

/** 'doku_temizle': doku adına göre yamalar. Döner: doku adı → değişen piksel. Yapılandırılmış doku belgede yoksa atlanır. */
export async function yamalariUygula(doc: Document, yamalar: Record<string, Yama[]>): Promise<Record<string, number>> {
  const sonuc: Record<string, number> = {};
  for (const t of doc.getRoot().listTextures()) {
    const l = yamalar[t.getName()];
    if (!l?.length) continue;
    const g = await dokuOku(t);
    sonuc[t.getName()] = l.reduce((s, y) => s + yamaUygula(g, y), 0);
    await dokuYaz(t, g);
  }
  return sonuc;
}

/** 'doku_rengi': malzemenin taban rengi dokusu tek renge (alfa korunur). */
export async function tekRenkUygula(doc: Document, renkler: Record<string, number[]>): Promise<string[]> {
  const yapilan: string[] = [];
  for (const m of doc.getRoot().listMaterials()) {
    const r = renkler[m.getName()];
    const t = m.getBaseColorTexture();
    if (!r || !t) continue;
    const g = await dokuOku(t);
    tekRenk(g, r);
    await dokuYaz(t, g);
    yapilan.push(m.getName());
  }
  return yapilan;
}

export interface DeriIsleme {
  /** Gövde yüzeyine en çok bu uzaklıktaki (m) üçgenler işlenir */
  en_cok_uzaklik_m: number;
  /** Bu uzaklığa kadar alfa tam, ötesinde en_cok_uzaklik_m'ye doğru azalır */
  tam_uzaklik_m?: number;
  /** Bu kalınlıktan ince gövde parçalarına (kulak) işlenmez */
  ince_haric_m?: number;
  /** Alfa çarpanı */
  agirlik: number;
  /** Sabit renk (0–1, sRGB); yoksa parçanın kendi dokusu */
  renk?: number[] | null;
  /** Doku rengi çarpanı (1 = olduğu gibi) */
  koyulastir?: number;
  /** Ortalama alfa kazancı (ince kıllar soluk kalmasın) */
  kazanc?: number;
  /** İşledikten sonra parça GLB'den çıkarılır (kaş: artık deride) */
  parcayi_sil?: boolean;
  not?: string;
}

/**
 * 'deriye_isle': her parça (malzeme adı) gövdenin ('govde') taban rengi dokusuna boyanır. Gövde dokusu bir kez
 * okunup bir kez yazılır. parcayi_sil verilen parçanın ilkelleri silinir (boş kalan ağ ve düğüm de).
 */
export async function deriyeIsleBelge(doc: Document, isler: Record<string, DeriIsleme>, govdeAdi = 'govde'): Promise<Record<string, DeriSonucu & { silindi: boolean }>> {
  const sonuc: Record<string, DeriSonucu & { silindi: boolean }> = {};
  const adlar = Object.keys(isler);
  if (!adlar.length) return sonuc;
  const govdeler = malzemeIlkelleri(doc, govdeAdi);
  if (govdeler.length !== 1) throw new Error(`deriye işleme: '${govdeAdi}' malzemeli tek ilkel bekleniyordu, ${govdeler.length} var`);
  const { dugum: gd, ilkel: gi } = govdeler[0];
  const deriDokusu = gi.getMaterial()?.getBaseColorTexture();
  if (!deriDokusu) throw new Error('deriye işleme: gövdenin taban rengi dokusu yok');
  const govde = ilkelAgi(gd, gi);
  const deri = await dokuOku(deriDokusu);
  for (const ad of adlar) {
    const is = isler[ad];
    const parcalar = malzemeIlkelleri(doc, ad);
    if (!parcalar.length) throw new Error(`deriye işleme: '${ad}' malzemeli parça yok`);
    const toplam: DeriSonucu & { silindi: boolean } = { ucgen: 0, islenen: 0, uzak: 0, dikis: 0, piksel: 0, silindi: false };
    for (const { dugum, ilkel } of parcalar) {
      const doku = ilkel.getMaterial()?.getBaseColorTexture();
      if (!doku) throw new Error(`deriye işleme: '${ad}' dokusuz`);
      const r = deriyeIsle(deri, govde, ilkelAgi(dugum, ilkel), await dokuOku(doku), {
        enCokUzaklik: is.en_cok_uzaklik_m, tamUzaklik: is.tam_uzaklik_m, inceHaric: is.ince_haric_m, agirlik: is.agirlik, renk: is.renk ?? null, koyulastir: is.koyulastir ?? 1, kazanc: is.kazanc ?? 1,
      });
      for (const k of ['ucgen', 'islenen', 'uzak', 'dikis', 'piksel'] as const) toplam[k] += r[k];
    }
    if (toplam.islenen === 0) throw new Error(`deriye işleme: '${ad}' parçasından hiçbir üçgen gövdeye izdüşmedi`);
    if (is.parcayi_sil) {
      for (const { dugum, ag, ilkel } of parcalar) {
        ilkel.dispose();
        if (!ag.listPrimitives().length) {
          ag.dispose();
          dugum.dispose();
        }
      }
      toplam.silindi = true;
    }
    sonuc[ad] = toplam;
  }
  await dokuYaz(deriDokusu, deri);
  return sonuc;
}
