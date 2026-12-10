// OSM anlık görüntüsünden (Overpass JSON, 'out geom') gereken nesneler: saray dış halkası, ana girişler,
// saray yolu parçaları. Koordinatlar UTM 38N'e çevrilir (ortak/utm.ts). Dosya yalnız ayrıştırılır.

import fs from 'node:fs';
import { utmye } from '../../ortak/utm.ts';

export interface OsmNokta { lat: number; lon: number }
export interface OsmEleman {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  nodes?: number[];
  geometry?: OsmNokta[];
  members?: { type: string; ref: number; role: string; geometry?: OsmNokta[] }[];
}
export interface OsmVerisi { elements: OsmEleman[]; osm3s?: { timestamp_osm_base?: string } }

export interface UtmXY { e: number; n: number }

export function osmOku(yol: string): OsmVerisi {
  return JSON.parse(fs.readFileSync(yol, 'utf8')) as OsmVerisi;
}

export function utmXY(p: OsmNokta): UtmXY {
  const u = utmye(p.lat, p.lon);
  return { e: u.e, n: u.n };
}

/** Relation'ın 'outer' üyelerinden dış halka (tek way ya da uç uca eklenen way'ler), UTM. Kapalı halkanın son noktası atılır. */
export function iliskiDisHalkasi(osm: OsmVerisi, id: number): UtmXY[] {
  const r = osm.elements.find((e) => e.type === 'relation' && e.id === id);
  if (!r || !r.members) throw new Error(`OSM relation ${id} yok`);
  const parcalar = r.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry as OsmNokta[]);
  if (parcalar.length === 0) throw new Error(`relation ${id}: outer üye yok`);
  const halka = zincirle(parcalar.map((p) => p.map((q) => [q.lat, q.lon] as [number, number])));
  if (halka.length !== 1) throw new Error(`relation ${id}: dış halka tek parça değil (${halka.length})`);
  const h = halka[0];
  const son = h[h.length - 1];
  if (h.length > 1 && son[0] === h[0][0] && son[1] === h[0][1]) h.pop();
  return h.map(([lat, lon]) => utmXY({ lat, lon }));
}

/** Uç uca eşleşen nokta dizilerini birleştirir (aynı koordinatlı uçlar). Sıra belirleyici. */
function zincirle(parcalar: [number, number][][]): [number, number][][] {
  const kalan = parcalar.map((p) => p.slice());
  const sonuc: [number, number][][] = [];
  const esit = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];
  while (kalan.length) {
    let z = kalan.shift() as [number, number][];
    let degisti = true;
    while (degisti) {
      degisti = false;
      for (let k = 0; k < kalan.length; k++) {
        const p = kalan[k];
        if (esit(z[z.length - 1], p[0])) z = z.concat(p.slice(1));
        else if (esit(z[z.length - 1], p[p.length - 1])) z = z.concat(p.slice(0, -1).reverse());
        else if (esit(z[0], p[p.length - 1])) z = p.concat(z.slice(1));
        else if (esit(z[0], p[0])) z = p.slice().reverse().concat(z.slice(1));
        else continue;
        kalan.splice(k, 1);
        degisti = true;
        break;
      }
    }
    sonuc.push(z);
  }
  return sonuc;
}

export interface OsmGiris { id: number; konum: UtmXY; lat: number; lon: number }

/** entrance=main düğümleri */
export function anaGirisler(osm: OsmVerisi): OsmGiris[] {
  return osm.elements
    .filter((e) => e.type === 'node' && e.tags?.entrance === 'main' && e.lat !== undefined && e.lon !== undefined)
    .map((e) => ({ id: e.id, lat: e.lat as number, lon: e.lon as number, konum: utmXY({ lat: e.lat as number, lon: e.lon as number }) }))
    .sort((a, b) => a.id - b.id);
}

export interface YolSecimi {
  /** etiket eşleşmesi: hepsi tutmalı */
  etiketler: Record<string, string>;
  /** bu etiketlerden biri tutan way atlanır (ör. bridge=yes) */
  atla: Record<string, string>;
}

export interface YolParcasiOsm {
  /** parçayı oluşturan way kimlikleri, sırayla */
  wayler: number[];
  noktalar: UtmXY[];
}

/**
 * Etiketleri tutan way'leri seçer, atlananları çıkarır ve ortak uç düğümlerinden zincirler.
 * Her zincir bir yol parçasıdır (atlanan köprüler parçaları ayırır).
 */
export function yolParcalari(osm: OsmVerisi, secim: Readonly<YolSecimi>): { parcalar: YolParcasiOsm[]; atlanan: number[]; secilen: number[] } {
  const wayler = osm.elements
    .filter((e) => e.type === 'way' && e.nodes && e.geometry && Object.entries(secim.etiketler).every(([k, v]) => e.tags?.[k] === v))
    .sort((a, b) => a.id - b.id);
  const atlanan = wayler.filter((w) => Object.entries(secim.atla).some(([k, v]) => w.tags?.[k] === v)).map((w) => w.id);
  const secilen = wayler.filter((w) => !atlanan.includes(w.id));
  // Düğüm kimlikleriyle zincirle
  type Z = { wayler: number[]; dugumler: number[]; geo: OsmNokta[] };
  const kalan: Z[] = secilen.map((w) => ({ wayler: [w.id], dugumler: (w.nodes as number[]).slice(), geo: (w.geometry as OsmNokta[]).slice() }));
  const zincirler: Z[] = [];
  while (kalan.length) {
    const z = kalan.shift() as Z;
    let degisti = true;
    while (degisti) {
      degisti = false;
      for (let k = 0; k < kalan.length; k++) {
        const p = kalan[k];
        const zs = z.dugumler[z.dugumler.length - 1];
        const zb = z.dugumler[0];
        const ps = p.dugumler[p.dugumler.length - 1];
        const pb = p.dugumler[0];
        if (zs === pb) {
          z.dugumler.push(...p.dugumler.slice(1)); z.geo.push(...p.geo.slice(1)); z.wayler.push(...p.wayler);
        } else if (zs === ps) {
          z.dugumler.push(...p.dugumler.slice(0, -1).reverse()); z.geo.push(...p.geo.slice(0, -1).reverse()); z.wayler.push(...p.wayler);
        } else if (zb === ps) {
          z.dugumler.unshift(...p.dugumler.slice(0, -1)); z.geo.unshift(...p.geo.slice(0, -1)); z.wayler.unshift(...p.wayler);
        } else if (zb === pb) {
          z.dugumler.unshift(...p.dugumler.slice(1).reverse()); z.geo.unshift(...p.geo.slice(1).reverse()); z.wayler.unshift(...p.wayler);
        } else continue;
        kalan.splice(k, 1);
        degisti = true;
        break;
      }
    }
    zincirler.push(z);
  }
  return {
    parcalar: zincirler.map((z) => ({ wayler: z.wayler, noktalar: z.geo.map(utmXY) })),
    atlanan,
    secilen: secilen.map((w) => w.id),
  };
}

// ---------------------------------------------------------------------------
// Geometri
// ---------------------------------------------------------------------------

/** Çokgen alanı (m², işaretsiz) */
export function cokgenAlani(p: readonly UtmXY[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j].e + p[i].e) * (p[j].n - p[i].n);
  return Math.abs(a) / 2;
}

/** Çokgenin ağırlık merkezi (alan merkezi). Sayısal kararlılık için ilk köşeye göre hesaplanır. */
export function cokgenAgirlikMerkezi(p: readonly UtmXY[]): UtmXY {
  const o = p[0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const x0 = p[j].e - o.e, y0 = p[j].n - o.n, x1 = p[i].e - o.e, y1 = p[i].n - o.n;
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-9) throw new Error('alanı sıfır olan çokgenin ağırlık merkezi yok');
  return { e: o.e + cx / (3 * a), n: o.n + cy / (3 * a) };
}

/** Dışbükey zarf (Andrew), saat yönünün tersine */
export function disbukeyZarf(noktalar: readonly UtmXY[]): UtmXY[] {
  const p = noktalar.slice().sort((a, b) => a.e - b.e || a.n - b.n);
  if (p.length < 3) return p;
  const capraz = (o: UtmXY, a: UtmXY, b: UtmXY) => (a.e - o.e) * (b.n - o.n) - (a.n - o.n) * (b.e - o.e);
  const alt: UtmXY[] = [];
  for (const q of p) {
    while (alt.length >= 2 && capraz(alt[alt.length - 2], alt[alt.length - 1], q) <= 0) alt.pop();
    alt.push(q);
  }
  const ust: UtmXY[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (ust.length >= 2 && capraz(ust[ust.length - 2], ust[ust.length - 1], q) <= 0) ust.pop();
    ust.push(q);
  }
  ust.pop();
  alt.pop();
  return alt.concat(ust);
}

export interface Dikdortgen {
  merkez: UtmXY;
  /** uzun eksenin ızgara azimutu (radyan, [0, π)) */
  uzunEksen: number;
  uzun: number;
  kisa: number;
  alan: number;
}

/** En küçük alanlı çevreleyen dikdörtgen (zarfın kenar yönleri denenir) */
export function enKucukDikdortgen(noktalar: readonly UtmXY[]): Dikdortgen {
  const z = disbukeyZarf(noktalar);
  let enIyi: Dikdortgen | null = null;
  for (let k = 0; k < z.length; k++) {
    const a = z[k];
    const b = z[(k + 1) % z.length];
    const L = Math.hypot(b.e - a.e, b.n - a.n);
    if (L === 0) continue;
    const ux = (b.e - a.e) / L;
    const uy = (b.n - a.n) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const q of z) {
      const u = q.e * ux + q.n * uy;
      const v = -q.e * uy + q.n * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const alan = (u1 - u0) * (v1 - v0);
    if (enIyi && alan >= enIyi.alan) continue;
    const um = (u0 + u1) / 2;
    const vm = (v0 + v1) / 2;
    const merkez = { e: um * ux - vm * uy, n: um * uy + vm * ux };
    const du = u1 - u0;
    const dv = v1 - v0;
    // Uzun eksenin yön vektörü
    const [ex, ey] = du >= dv ? [ux, uy] : [-uy, ux];
    let az = Math.atan2(ex, ey); // ızgara kuzeyinden saat yönünde
    az = ((az % Math.PI) + Math.PI) % Math.PI;
    enIyi = { merkez, uzunEksen: az, uzun: Math.max(du, dv), kisa: Math.min(du, dv), alan };
  }
  if (!enIyi) throw new Error('dikdörtgen kurulamadı');
  return enIyi;
}

/** Nokta çokgende mi (çift-tek kuralı) */
export function cokgendeMi(p: UtmXY, c: readonly UtmXY[]): boolean {
  let ic = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const a = c[i], b = c[j];
    if (a.n > p.n !== b.n > p.n && p.e < ((b.e - a.e) * (p.n - a.n)) / (b.n - a.n) + a.e) ic = !ic;
  }
  return ic;
}

/** Noktanın çokgen kenarına en kısa uzaklığı */
export function cokgenKenarUzakligi(p: UtmXY, c: readonly UtmXY[]): number {
  let d = Infinity;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) d = Math.min(d, parcaUzakligi(p, c[j], c[i]).d);
  return d;
}

/** Noktanın [a, b] doğru parçasına uzaklığı ve izdüşüm oranı t ∈ [0, 1] */
export function parcaUzakligi(p: UtmXY, a: UtmXY, b: UtmXY): { d: number; t: number } {
  const dx = b.e - a.e;
  const dy = b.n - a.n;
  const L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return { d: Math.hypot(p.e - (a.e + t * dx), p.n - (a.n + t * dy)), t };
}
