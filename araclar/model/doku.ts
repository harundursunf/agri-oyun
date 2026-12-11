// Doku işlemleri (P7; sikistir.ts kullanır). Saf fonksiyonlar: RGBA8 tamponlar ve dünya uzayındaki üçgenler.
// Dosya okumaz, sharp ya da gltf-transform kullanmaz; birim testleri doku.test.ts'te.
//
//   yamaUygula   Dokudaki bir bölgeyi (ör. giysideki üçüncü taraf logosu) aynı dokunun düz bir bölgesinden
//                kopyalanan yamayla örter; kenarlar yumuşak karışır, yamanın ortalama rengi çevreye eşlenir.
//   tekRenk      RGB'yi tek renge çeker, alfa korunur (kirpik).
//   deriyeIsle   Gövdeye yakın duran bir parçanın (kaş, saçın kafa derisine yakın katmanı) dokusunu gövde
//                dokusuna, gövdenin UV'sinde yumuşak alfa ile boyar. MASK kesimi (alfa eşiği) kaşı keskin siyah
//                bir çıkartma gibi, saç çizgisini tırtıklı gösteriyordu; deride yumuşak geçiş olur.
// UV kuralı glTF ile aynı: (0, 0) görüntünün sol üstü, v aşağı doğru artar.

export interface Goruntu {
  /** RGBA8, satır satır, üst satır önce */
  veri: Uint8Array;
  en: number;
  boy: number;
}

// ───────────── yama ─────────────

export interface Yama {
  /** Örtülecek bölge [u0, v0, u1, v1] (0–1). Logo bu bölgenin yumuşak kenar payının içinde kalmalı. */
  hedef: [number, number, number, number];
  /** Kopyalanacak aynı boyutlu bölgenin sol üstü [u0, v0] (0–1) */
  kaynak: [number, number];
  /** Kenar yumuşatma payı: bölgenin kısa kenarına oranı (varsayılan 0,2) */
  yumusak?: number;
  /** Yamanın ortalama rengi hedefin kenar payındaki ortalamaya eşlenir (varsayılan açık) */
  renkEsle?: boolean;
  not?: string;
}

function piksel(g: Goruntu, u: number, v: number): [number, number] {
  return [Math.round(u * g.en), Math.round(v * g.boy)];
}

/** Yamayı uygular; değişen piksel sayısını döndürür. Bölge görüntü dışına taşarsa hata verir. */
export function yamaUygula(g: Goruntu, y: Yama): number {
  const [x0, y0] = piksel(g, y.hedef[0], y.hedef[1]);
  const [x1, y1] = piksel(g, y.hedef[2], y.hedef[3]);
  const [kx, ky] = piksel(g, y.kaynak[0], y.kaynak[1]);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) throw new Error(`yama: boş bölge ${JSON.stringify(y.hedef)}`);
  for (const [a, b] of [[x0, y0], [x1, y1], [kx, ky], [kx + w, ky + h]]) {
    if (a < 0 || b < 0 || a > g.en || b > g.boy) throw new Error(`yama: bölge görüntü dışında ${JSON.stringify(y)}`);
  }
  if (kx < x1 && kx + w > x0 && ky < y1 && ky + h > y0) throw new Error(`yama: kaynak hedefle örtüşüyor ${JSON.stringify(y)}`);
  const pay = Math.max(1, (y.yumusak ?? 0.2) * Math.min(w, h));
  const agirlik = (i: number, j: number) => Math.min(1, Math.min(i + 0.5, w - i - 0.5, j + 0.5, h - j - 0.5) / pay);
  // Renk eşleme: kenar payındaki (ağırlık < 1) piksellerin ortalaması, hedefte ve kaynakta
  const fark = [0, 0, 0];
  if (y.renkEsle ?? true) {
    const th = [0, 0, 0];
    const tk = [0, 0, 0];
    let n = 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (agirlik(i, j) >= 1) continue;
        const ph = ((y0 + j) * g.en + x0 + i) * 4;
        const pk = ((ky + j) * g.en + kx + i) * 4;
        for (let c = 0; c < 3; c++) {
          th[c] += g.veri[ph + c];
          tk[c] += g.veri[pk + c];
        }
        n++;
      }
    }
    if (n > 0) for (let c = 0; c < 3; c++) fark[c] = (th[c] - tk[c]) / n;
  }
  let degisen = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = agirlik(i, j);
      const ph = ((y0 + j) * g.en + x0 + i) * 4;
      const pk = ((ky + j) * g.en + kx + i) * 4;
      for (let c = 0; c < 3; c++) {
        const k = Math.min(255, Math.max(0, g.veri[pk + c] + fark[c]));
        g.veri[ph + c] = Math.round(g.veri[ph + c] * (1 - a) + k * a);
      }
      degisen++;
    }
  }
  return degisen;
}

/** RGB'yi tek renge çeker (renk 0–1, sRGB), alfa korunur. */
export function tekRenk(g: Goruntu, renk: number[]): void {
  const [r, gr, b] = renk.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
  for (let i = 0; i < g.veri.length; i += 4) {
    g.veri[i] = r;
    g.veri[i + 1] = gr;
    g.veri[i + 2] = b;
  }
}

/** Çift doğrusal örnekleme (kenarda kenetlenir). Döner: [r, g, b, a] 0–255. */
export function ornekle(g: Goruntu, u: number, v: number): [number, number, number, number] {
  const x = Math.min(g.en - 1, Math.max(0, u * g.en - 0.5));
  const y = Math.min(g.boy - 1, Math.max(0, v * g.boy - 0.5));
  const xa = Math.floor(x);
  const ya = Math.floor(y);
  const xb = Math.min(g.en - 1, xa + 1);
  const yb = Math.min(g.boy - 1, ya + 1);
  const fx = x - xa;
  const fy = y - ya;
  const o: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const p = (yy: number, xx: number) => g.veri[(yy * g.en + xx) * 4 + c];
    o[c] = (p(ya, xa) * (1 - fx) + p(ya, xb) * fx) * (1 - fy) + (p(yb, xa) * (1 - fx) + p(yb, xb) * fx) * fy;
  }
  return o;
}

// ───────────── en yakın nokta ─────────────

export type V3 = [number, number, number];

export interface UcgenAgi {
  /** Dünya konumları, köşe başına xyz */
  konum: Float32Array | number[];
  /** UV, köşe başına uv */
  uv: Float32Array | number[];
  /** Üçgen köşe indisleri */
  indis: Uint32Array | Uint16Array | number[];
}

/** p'ye a-b-c üçgeninin en yakın noktası; ağırlık merkezli koordinatlar (Ericson, Real-Time Collision Detection 5.1.5). */
export function enYakinNokta(p: V3, a: V3, b: V3, c: V3): { nokta: V3; agirlik: V3 } {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const nok = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const sonuc = (u: number, v: number, w: number) => ({
    nokta: [a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w] as V3,
    agirlik: [u, v, w] as V3,
  });
  const d1 = nok(ab, ap);
  const d2 = nok(ac, ap);
  if (d1 <= 0 && d2 <= 0) return sonuc(1, 0, 0);
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = nok(ab, bp);
  const d4 = nok(ac, bp);
  if (d3 >= 0 && d4 <= d3) return sonuc(0, 1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return sonuc(1 - v, v, 0);
  }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = nok(ab, cp);
  const d6 = nok(ac, cp);
  if (d6 >= 0 && d5 <= d6) return sonuc(0, 0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return sonuc(1 - w, 0, w);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return sonuc(0, 1 - w, w);
  }
  const t = 1 / (va + vb + vc);
  const v = vb * t;
  const w = vc * t;
  return sonuc(1 - v - w, v, w);
}

/** Üçgenleri düzgün ızgaraya dağıtır; bir noktaya belirli uzaklık içindeki en yakın yüzey noktasını bulur. */
export class YakinIzgara {
  private hucreler = new Map<string, number[]>();
  private ag: UcgenAgi;
  private hucre: number;
  private enCok: number;
  constructor(ag: UcgenAgi, hucre: number, enCok: number) {
    this.ag = ag;
    this.hucre = hucre;
    this.enCok = enCok;
    const k = ag.konum;
    for (let t = 0; t < ag.indis.length / 3; t++) {
      const mn = [Infinity, Infinity, Infinity];
      const mx = [-Infinity, -Infinity, -Infinity];
      for (let j = 0; j < 3; j++) {
        const i = ag.indis[t * 3 + j];
        for (let e = 0; e < 3; e++) {
          mn[e] = Math.min(mn[e], k[i * 3 + e]);
          mx[e] = Math.max(mx[e], k[i * 3 + e]);
        }
      }
      const a = mn.map((x) => Math.floor((x - enCok) / hucre));
      const b = mx.map((x) => Math.floor((x + enCok) / hucre));
      for (let x = a[0]; x <= b[0]; x++) {
        for (let y = a[1]; y <= b[1]; y++) {
          for (let z = a[2]; z <= b[2]; z++) {
            const anahtar = `${x},${y},${z}`;
            const l = this.hucreler.get(anahtar);
            if (l) l.push(t);
            else this.hucreler.set(anahtar, [t]);
          }
        }
      }
    }
  }

  kose(i: number): V3 {
    const k = this.ag.konum;
    return [k[i * 3], k[i * 3 + 1], k[i * 3 + 2]];
  }

  /** En yakın yüzey noktası (enCok içinde; haric'teki üçgenler sayılmaz): üçgen, ağırlıklar, uzaklık, UV; yoksa null. */
  bul(p: V3, haric?: Set<number>): { ucgen: number; agirlik: V3; uzaklik: number; uv: [number, number] } | null {
    const l = this.hucreler.get(`${Math.floor(p[0] / this.hucre)},${Math.floor(p[1] / this.hucre)},${Math.floor(p[2] / this.hucre)}`);
    if (!l) return null;
    let en: { ucgen: number; agirlik: V3; uzaklik: number } | null = null;
    for (const t of l) {
      if (haric?.has(t)) continue;
      const ix = this.ag.indis;
      const r = enYakinNokta(p, this.kose(ix[t * 3]), this.kose(ix[t * 3 + 1]), this.kose(ix[t * 3 + 2]));
      const d = Math.hypot(r.nokta[0] - p[0], r.nokta[1] - p[1], r.nokta[2] - p[2]);
      if (d <= this.enCok && (!en || d < en.uzaklik)) en = { ucgen: t, agirlik: r.agirlik, uzaklik: d };
    }
    if (!en) return null;
    const ix = this.ag.indis;
    const uv = this.ag.uv;
    const [u, v, w] = en.agirlik;
    const [i0, i1, i2] = [ix[en.ucgen * 3], ix[en.ucgen * 3 + 1], ix[en.ucgen * 3 + 2]];
    return { ...en, uv: [uv[i0 * 2] * u + uv[i1 * 2] * v + uv[i2 * 2] * w, uv[i0 * 2 + 1] * u + uv[i1 * 2 + 1] * v + uv[i2 * 2 + 1] * w] };
  }
}

/** Işın–üçgen kesişimi (Möller–Trumbore): ışın boyunca uzaklık ya da null. */
export function isinUcgen(o: V3, d: V3, a: V3, b: V3, c: V3): number | null {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return null;
  const t0 = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const u = (t0[0] * p[0] + t0[1] * p[1] + t0[2] * p[2]) / det;
  if (u < 0 || u > 1) return null;
  const q = [t0[1] * e1[2] - t0[2] * e1[1], t0[2] * e1[0] - t0[0] * e1[2], t0[0] * e1[1] - t0[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return null;
  return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}

/**
 * İnce kanat gibi duran üçgenler (kulak, parmak): ağırlık merkezinden normal boyunca (iki yöne) giden ışın 'kalinlik'
 * içinde gövdenin başka bir yüzeyine çarpıyorsa. Saç bu üçgenlere işlenmez: saç kartları kulağın üstüne yaslanıyor
 * ve kulağı koyu boyuyordu.
 */
export function inceUcgenler(ag: UcgenAgi, kalinlik: number): Set<number> {
  const k = ag.konum;
  const kose = (i: number): V3 => [k[i * 3], k[i * 3 + 1], k[i * 3 + 2]];
  const hucre = Math.max(kalinlik, 0.005);
  const hucreler = new Map<string, number[]>();
  const n = ag.indis.length / 3;
  for (let t = 0; t < n; t++) {
    const p = [kose(ag.indis[t * 3]), kose(ag.indis[t * 3 + 1]), kose(ag.indis[t * 3 + 2])];
    const a = [0, 1, 2].map((e) => Math.floor(Math.min(p[0][e], p[1][e], p[2][e]) / hucre));
    const b = [0, 1, 2].map((e) => Math.floor(Math.max(p[0][e], p[1][e], p[2][e]) / hucre));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) {
      const anahtar = `${x},${y},${z}`;
      const l = hucreler.get(anahtar);
      if (l) l.push(t);
      else hucreler.set(anahtar, [t]);
    }
  }
  const ince = new Set<number>();
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [kose(ag.indis[t * 3]), kose(ag.indis[t * 3 + 1]), kose(ag.indis[t * 3 + 2])];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const uz = Math.hypot(nr[0], nr[1], nr[2]);
    if (uz < 1e-12) continue;
    const o: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    // İki yön: üçgen sırası (dışa/içe bakış) ağdan ağa değişebilir
    yon: for (const isaret of [-1, 1]) {
      const d: V3 = [(isaret * nr[0]) / uz, (isaret * nr[1]) / uz, (isaret * nr[2]) / uz];
      const son = [o[0] + d[0] * kalinlik, o[1] + d[1] * kalinlik, o[2] + d[2] * kalinlik];
      const mn = [0, 1, 2].map((e) => Math.floor(Math.min(o[e], son[e]) / hucre));
      const mx = [0, 1, 2].map((e) => Math.floor(Math.max(o[e], son[e]) / hucre));
      const gorulen = new Set<number>();
      for (let x = mn[0]; x <= mx[0]; x++) for (let y = mn[1]; y <= mx[1]; y++) for (let z = mn[2]; z <= mx[2]; z++) {
        for (const u of hucreler.get(`${x},${y},${z}`) ?? []) {
          if (u === t || gorulen.has(u)) continue;
          gorulen.add(u);
          const h = isinUcgen(o, d, kose(ag.indis[u * 3]), kose(ag.indis[u * 3 + 1]), kose(ag.indis[u * 3 + 2]));
          if (h !== null && h > 1e-4 && h <= kalinlik) {
            ince.add(t);
            break yon;
          }
        }
      }
    }
  }
  return ince;
}

// ───────────── deriye işleme ─────────────

export interface DeriAyari {
  /** Gövde yüzeyine en çok bu uzaklıktaki (m) köşeler izdüşürülür; üç köşesi de içindeyse üçgen işlenir. */
  enCokUzaklik: number;
  /**
   * Bu uzaklığa (m) kadar alfa tam, ötesinde enCokUzaklik'e doğru doğrusal azalır (varsayılan enCokUzaklik: azalma
   * yok). Saçın kafa derisinden uzak katmanları kulak gibi çıkıntılara koyu leke bırakmasın.
   */
  tamUzaklik?: number;
  /** Bu kalınlıktan (m) ince gövde parçalarına (kulak, parmak) işlenmez; yoksa her yere işlenir */
  inceHaric?: number;
  /** Sabit renk (0–1, sRGB); yoksa kaynak dokunun rengi */
  renk?: number[] | null;
  /** Kaynak rengi bu oranla koyulaştırılır (1 = olduğu gibi) */
  koyulastir?: number;
  /** Alfa çarpanı (0–1) */
  agirlik: number;
  /**
   * UV dikişi sınırı: izdüşen üçgenin bir kenarında (UV uzunluğu / dünya uzunluğu) oranı gövdenin ortanca oranının
   * bu katından büyükse üçgen dikişten geçiyor sayılır ve atlanır (varsayılan 3).
   */
  dikisKati?: number;
  /** Ortalama alfa bu kazançla çarpılır (1'de kenetlenir); ince kıl dokusu ortalamada soluk kalmasın */
  kazanc?: number;
  /** Piksel başına alt örnek (kenar başına; varsayılan 4 → 16 örnek). Kaynak doku küçültülürken kıllar kaybolmasın. */
  altOrnek?: number;
}

export interface DeriSonucu {
  ucgen: number;
  islenen: number;
  uzak: number;
  dikis: number;
  piksel: number;
}

/** Gövde kenarlarında (UV uzunluğu / dünya uzunluğu) oranının ortancası: dokunun metre başına yoğunluğu. */
export function govdeUvOrani(ag: UcgenAgi): number {
  const oranlar: number[] = [];
  const k = ag.konum;
  for (let t = 0; t < ag.indis.length / 3; t++) {
    for (let j = 0; j < 3; j++) {
      const a = ag.indis[t * 3 + j];
      const b = ag.indis[t * 3 + ((j + 1) % 3)];
      const boy = Math.hypot(k[a * 3] - k[b * 3], k[a * 3 + 1] - k[b * 3 + 1], k[a * 3 + 2] - k[b * 3 + 2]);
      if (boy > 1e-6) oranlar.push(Math.hypot(ag.uv[a * 2] - ag.uv[b * 2], ag.uv[a * 2 + 1] - ag.uv[b * 2 + 1]) / boy);
    }
  }
  if (!oranlar.length) return 1;
  oranlar.sort((x, y) => x - y);
  return oranlar[oranlar.length >> 1];
}

/**
 * kaynak ağının üçgenlerini gövdenin UV'sine izdüşürüp kaynak dokusunu deri dokusuna boyar (yerinde değiştirir).
 * Her piksel için katmandaki en yüksek alfa alınır (üst üste binen üçgenler iki kez koyulaştırmaz), sonra
 * deri = deri · (1 − a) + renk · a.
 */
export function deriyeIsle(deri: Goruntu, govde: UcgenAgi, kaynak: UcgenAgi, kaynakDoku: Goruntu, ayar: DeriAyari): DeriSonucu {
  const izgara = new YakinIzgara(govde, Math.max(0.01, ayar.enCokUzaklik * 2), ayar.enCokUzaklik);
  const haric = ayar.inceHaric ? inceUcgenler(govde, ayar.inceHaric) : undefined;
  const enCokOran = govdeUvOrani(govde) * (ayar.dikisKati ?? 3);
  const W = deri.en;
  const H = deri.boy;
  const katmanA = new Float32Array(W * H);
  const katmanR = new Uint8ClampedArray(W * H * 3);
  const sonuc: DeriSonucu = { ucgen: kaynak.indis.length / 3, islenen: 0, uzak: 0, dikis: 0, piksel: 0 };
  const izdusum = new Map<number, [number, number, number] | null>();
  const kk = kaynak.konum;
  const izdus = (i: number) => {
    if (!izdusum.has(i)) {
      const r = izgara.bul([kk[i * 3], kk[i * 3 + 1], kk[i * 3 + 2]], haric);
      izdusum.set(i, r ? [r.uv[0], r.uv[1], r.uzaklik] : null);
    }
    return izdusum.get(i)!;
  };
  const tam = Math.min(ayar.tamUzaklik ?? ayar.enCokUzaklik, ayar.enCokUzaklik);
  const solma = (u: number) => (u <= tam ? 1 : Math.max(0, 1 - (u - tam) / Math.max(1e-9, ayar.enCokUzaklik - tam)));
  const koyu = ayar.koyulastir ?? 1;
  const kazanc = ayar.kazanc ?? 1;
  const n = Math.max(1, Math.round(ayar.altOrnek ?? 4));
  const sabit = ayar.renk ? ayar.renk.map((x) => Math.min(1, Math.max(0, x)) * 255) : null;
  for (let t = 0; t < sonuc.ucgen; t++) {
    const ix = [kaynak.indis[t * 3], kaynak.indis[t * 3 + 1], kaynak.indis[t * 3 + 2]];
    const g = ix.map(izdus);
    if (g.some((x) => x === null)) {
      sonuc.uzak++;
      continue;
    }
    const d = g as [number, number, number][];
    let dikis = false;
    for (let j = 0; j < 3; j++) {
      const a = ix[j];
      const b = ix[(j + 1) % 3];
      const uvBoy = Math.hypot(d[j][0] - d[(j + 1) % 3][0], d[j][1] - d[(j + 1) % 3][1]);
      const boy = Math.hypot(kk[a * 3] - kk[b * 3], kk[a * 3 + 1] - kk[b * 3 + 1], kk[a * 3 + 2] - kk[b * 3 + 2]);
      if (uvBoy > enCokOran * Math.max(boy, 1e-4)) dikis = true;
    }
    if (dikis) {
      sonuc.dikis++;
      continue;
    }
    // Piksel uzayında üçgen; kaynak UV'si ağırlık merkezli ara değerlemeyle
    const px = d.map(([u, v]) => [u * W, v * H]);
    const alan = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
    if (Math.abs(alan) < 1e-9) continue;
    sonuc.islenen++;
    const ku = ix.map((i) => [kaynak.uv[i * 2], kaynak.uv[i * 2 + 1]]);
    const xa = Math.max(0, Math.floor(Math.min(px[0][0], px[1][0], px[2][0])));
    const xb = Math.min(W - 1, Math.ceil(Math.max(px[0][0], px[1][0], px[2][0])));
    const ya = Math.max(0, Math.floor(Math.min(px[0][1], px[1][1], px[2][1])));
    const yb = Math.min(H - 1, Math.ceil(Math.max(px[0][1], px[1][1], px[2][1])));
    // Yaklaşık yarım piksellik pay: komşu üçgenler arasında boşluk kalmasın
    const e = -Math.min(0.25, 0.7 / Math.sqrt(Math.abs(alan)));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        // Alt örnekler: üçgenin içine düşenlerin ortalaması (kenar pikselleri komşu üçgenle soluklaşmasın)
        let say = 0;
        let ta = 0;
        const tr = [0, 0, 0];
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) {
            const cx = x + (i + 0.5) / n;
            const cy = y + (j + 0.5) / n;
            const w0 = ((px[1][0] - cx) * (px[2][1] - cy) - (px[2][0] - cx) * (px[1][1] - cy)) / alan;
            const w1 = ((px[2][0] - cx) * (px[0][1] - cy) - (px[0][0] - cx) * (px[2][1] - cy)) / alan;
            const w2 = 1 - w0 - w1;
            if (w0 < e || w1 < e || w2 < e) continue;
            const s = ornekle(kaynakDoku, ku[0][0] * w0 + ku[1][0] * w1 + ku[2][0] * w2, ku[0][1] * w0 + ku[1][1] * w1 + ku[2][1] * w2);
            const a = (s[3] / 255) * solma(d[0][2] * w0 + d[1][2] * w1 + d[2][2] * w2);
            say++;
            ta += a;
            for (let c = 0; c < 3; c++) tr[c] += s[c] * a;
          }
        }
        if (!say || ta <= 0) continue;
        const a = Math.min(1, (ta / say) * kazanc) * ayar.agirlik;
        const p = y * W + x;
        if (a > katmanA[p]) {
          katmanA[p] = a;
          for (let c = 0; c < 3; c++) katmanR[p * 3 + c] = sabit ? sabit[c] : (tr[c] / ta) * koyu;
        }
      }
    }
  }
  for (let p = 0; p < W * H; p++) {
    const a = katmanA[p];
    if (a <= 0) continue;
    sonuc.piksel++;
    for (let c = 0; c < 3; c++) deri.veri[p * 4 + c] = Math.round(deri.veri[p * 4 + c] * (1 - a) + katmanR[p * 3 + c] * a);
  }
  return sonuc;
}
