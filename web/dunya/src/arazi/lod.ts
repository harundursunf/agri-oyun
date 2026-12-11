// Dörtlü ağaç LOD seçimi (MIMARI.md §6.5). Saf kod: three'ye bağlı değil, Node'da test edilir.
//
// - bolge.kokler'den (z=3) başlanır.
// - Bölünme: kameranın düğüm kutusuna (yatayda karo, düşeyde hMin–hMax) uzaklığı < lodKatsayisi × kenar(z).
// - Derinlik sınırı: düğümün bölgesindeki en ince veri z'si + 2, en çok 10 (enDerinZ).
// - İstisna, ZORUNLU İNCE BÖLGE: oyuncunun çevresindeki 3×3 z=10 düğümü LOD'dan bağımsız olarak her zaman
//   kurulur. Onu kesen her düğüm bölünür; böylece ince bölgenin çevresi de z=10'dan z=9'a, z=8'e … adım adım
//   kabalaşır (komşu düğümler arasında en çok bir seviye fark kalır).
// - Görüş konisi dışındakiler çizilmez ve alt ağaçlarına inilmez (zorunlu bölge hariç: o görünmese de kurulur,
//   çünkü fizik ve yukseklik() onu kullanır).
// - Çocuklar hazır değilse ebeveyn çizilir; delik oluşmaz. Bir düğümün çocuklarına ancak görünen (ya da
//   zorunlu bölgeyi kesen) bütün çocukları hazırsa inilir.

import { IZGARA, type KaroAdresi } from '../../../../ortak/sozlesme.ts';
import { sayiAnahtari } from './ornekle.ts';

export const INCE_Z = IZGARA.enDerinCizimZ; // 10

/** Zorunlu ince bölge: z=10 düğümleri x0..x1, y0..y1 (dahil) */
export interface ZorunluBolge { x0: number; y0: number; x1: number; y1: number }

/** Oyuncunun bulunduğu z=10 karosunun çevresindeki 3×3 */
export function zorunluBolge(e: number, n: number): ZorunluBolge {
  const k = IZGARA.kokBoyut / 2 ** INCE_Z;
  const x = Math.floor((e - IZGARA.kokE) / k);
  const y = Math.floor((n - IZGARA.kokN) / k);
  return { x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 };
}

/** z seviyesindeki (x, y) düğümü zorunlu bölgeyi kesiyor mu */
export function zorunluyuKeser(b: Readonly<ZorunluBolge> | null, z: number, x: number, y: number): boolean {
  if (!b) return false;
  const fark = INCE_Z - z;
  const a = 2 ** fark;
  // Düğüm z=10'da [x·a, (x + 1)·a − 1] aralığını kaplar
  return x * a <= b.x1 && (x + 1) * a - 1 >= b.x0 && y * a <= b.y1 && (y + 1) * a - 1 >= b.y0;
}

/** z=10 düğümü zorunlu bölgenin içinde mi */
export function zorunluIcinde(b: Readonly<ZorunluBolge> | null, x: number, y: number): boolean {
  return !!b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
}

export interface Sinir { hMin: number; hMax: number }

export interface LodAyari {
  kokler: readonly KaroAdresi[];
  lodKatsayisi: number;
  /** Düğümün bölünebileceği en derin z (veri z'si + 2, en çok 10); bu z'deki düğüm bölünmez */
  enDerinZ(z: number, x: number, y: number): number;
  /** Düğüm kutusunun yükseklik aralığı; bilinmiyorsa üst düğümünkü (ust) kullanılır */
  sinir(z: number, x: number, y: number, ust: Readonly<Sinir>, cikti: Sinir): void;
  /** Düğüm kurulu ve çizilebilir mi */
  hazir(z: number, x: number, y: number): boolean;
  /** Kutu (UTM) görüş konisinde mi; null: her yön görünür */
  gorunur: ((e0: number, n0: number, e1: number, n1: number, hMin: number, hMax: number) => boolean) | null;
  /**
   * Görüş konisinde olmasa da yüklenip inceltilecek yakın kutu mu (önyükleme). Kamera dönünce yeni görünen
   * yakın arazi kaba düğümle başlayıp sonra incelmesin ("yer oynuyor") diye. Bu düğümler çizilmez, yalnız
   * tutulur; istekleri görünenlerden sonra gelir. Yoksa: yalnız görünenler.
   */
  yakin?: ((e0: number, n0: number, e1: number, n1: number) => boolean) | null;
  zorunlu: ZorunluBolge | null;
}

/** Görünmeyen önyükleme isteklerinin öncelik cezası (m): görünenlerin hepsinden sonra gelsinler */
export const ONYUKLEME_CEZASI = 1e6;

export interface LodIstegi { z: number; x: number; y: number; oncelik: number }

export interface LodSecimi {
  /** Çizilecek düğümler (sayısal anahtar) */
  ciz: number[];
  /**
   * Kurulu kalması gereken ama çizilmeyen düğümler: görünmeyen zorunlu bölge ve kardeşleri henüz hazır
   * olmadığı için ebeveyni çizilen hazır çocuklar.
   */
  tut: number[];
  /** Kurulması istenen düğümler; oncelik küçük olan önce */
  iste: LodIstegi[];
  /**
   * Kısmi çizilen düğümler: anahtar → çeyrek maskesi (bit c = 1: c. çocuk kendi alt ağacıyla çiziliyor, ebeveyn
   * o çeyreği çizmez). Bazı çocukları hazır olmayan düğüm yalnız eksik çeyreklerde çizilir; hazır çocuklar
   * beklemeden çizilir (tek eksik kardeş yüzünden koca bir kaba alan çizilmesin).
   */
  maske: Map<number, number>;
}

export function bosSecim(): LodSecimi {
  return { ciz: [], tut: [], iste: [], maske: new Map() };
}

/** Kameranın (UTM) kutuya uzaklığı (m); içindeyse 0 */
export function kutuUzakligi(e: number, n: number, h: number, e0: number, n0: number, e1: number, n1: number, hMin: number, hMax: number): number {
  const dx = e < e0 ? e0 - e : e > e1 ? e - e1 : 0;
  const dy = n < n0 ? n0 - n : n > n1 ? n - n1 : 0;
  const dz = h < hMin ? hMin - h : h > hMax ? h - hMax : 0;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

const KOK_SINIR: Sinir = { hMin: -500, hMax: 9_000 };

/**
 * LOD seçimi. cikti boşaltılıp doldurulur. Kamera UTM'de (float64).
 * istekEnCok: iste listesine en çok bu kadar düğüm yazılır (öncelik sırası çağıranda yapılır).
 */
export function lodSec(a: Readonly<LodAyari>, ke: number, kn: number, kh: number, cikti: LodSecimi): LodSecimi {
  cikti.ciz.length = 0;
  cikti.tut.length = 0;
  cikti.iste.length = 0;
  cikti.maske.clear();
  const K = a.lodKatsayisi;
  const sinirlar: Sinir[] = [];
  for (let z = 0; z <= INCE_Z + 1; z++) sinirlar.push({ hMin: 0, hMax: 0 });
  const cocukSinir: Sinir[] = [{ hMin: 0, hMax: 0 }, { hMin: 0, hMax: 0 }, { hMin: 0, hMax: 0 }, { hMin: 0, hMax: 0 }];
  const istendi = new Set<number>();

  const iste = (z: number, x: number, y: number, oncelik: number) => {
    const s = sayiAnahtari(z, x, y);
    if (istendi.has(s)) return;
    istendi.add(s);
    cikti.iste.push({ z, x, y, oncelik });
  };

  /**
   * Çocuklarının hepsi hazır olmadığı için ebeveyni çizilen düğümün HAZIR alt ağaçları: çizilmez ama "tut" ile
   * korunur, zorunlu bölgedeki eksikler yine istenir. Yoksa bu alt ağaçlar o karede kullanılmamış sayılıp atılır;
   * kamera dönünce yeni görünen tek bir kaba kardeş yüzünden oyuncunun altındaki ince düğümler bile gidip gelirdi
   * (ölçüm: tani-gomulme, kamera yönüne göre oyuncunun altında z=4..10, 8 m’ye varan yükseklik farkı).
   */
  const tutAgac = (z: number, x: number, y: number, ust: Readonly<Sinir>): void => {
    if (z >= INCE_Z) return;
    const k = IZGARA.kokBoyut / 2 ** z;
    const e0 = IZGARA.kokE + x * k;
    const n0 = IZGARA.kokN + y * k;
    const s: Sinir = { hMin: 0, hMax: 0 };
    a.sinir(z, x, y, ust, s);
    const zorunlu = zorunluyuKeser(a.zorunlu, z, x, y);
    const d = kutuUzakligi(ke, kn, kh, e0, n0, e0 + k, n0 + k, s.hMin, s.hMax);
    if (!(zorunlu || (d < K * k && z < a.enDerinZ(z, x, y)))) return;
    const ck = k / 2;
    for (let c = 0; c < 4; c++) {
      const cx = x * 2 + (c & 1);
      const cy = y * 2 + (c >> 1);
      if (a.hazir(z + 1, cx, cy)) {
        cikti.tut.push(sayiAnahtari(z + 1, cx, cy));
        tutAgac(z + 1, cx, cy, s);
      } else if (zorunluyuKeser(a.zorunlu, z + 1, cx, cy)) {
        const ce0 = IZGARA.kokE + cx * ck;
        const cn0 = IZGARA.kokN + cy * ck;
        iste(z + 1, cx, cy, kutuUzakligi(ke, kn, kh, ce0, cn0, ce0 + ck, cn0 + ck, s.hMin, s.hMax) - 1e9);
      }
    }
  };

  // ustZorunlu: ebeveyn oyuncunun zorunlu zincirinde. Bu zincirin kardeşleri uzaklıktan bağımsız önyüklenir:
  // kamera onlara dönünce hazır olmazlarsa ebeveyn (kaba) oyuncunun üstüne çizilirdi.
  const dolas = (z: number, x: number, y: number, ust: Readonly<Sinir>, ustZorunlu = false): void => {
    const k = IZGARA.kokBoyut / 2 ** z;
    const e0 = IZGARA.kokE + x * k;
    const n0 = IZGARA.kokN + y * k;
    const s = sinirlar[z];
    a.sinir(z, x, y, ust, s);
    const zorunlu = zorunluyuKeser(a.zorunlu, z, x, y);
    const gorunur = a.gorunur === null || a.gorunur(e0, n0, e0 + k, n0 + k, s.hMin, s.hMax);
    const yakin = !gorunur && !zorunlu && (ustZorunlu || (a.yakin?.(e0, n0, e0 + k, n0 + k) ?? false));
    if (!gorunur && !zorunlu && !yakin) return;
    const d = kutuUzakligi(ke, kn, kh, e0, n0, e0 + k, n0 + k, s.hMin, s.hMax);
    // Zorunlu bölgedeki işler önce; sonra kameraya yakın olan; görünmeyen önyüklemeler en son
    const oncelik = (zorunlu ? d - 1e9 : d) + (yakin ? ONYUKLEME_CEZASI : 0);
    const bol = z < INCE_Z && (zorunlu || (d < K * k && z < a.enDerinZ(z, x, y)));
    if (bol) {
      const cz = z + 1;
      const ck = k / 2;
      let hepsiHazir = true;
      let hazirCocuk = 0;
      for (let c = 0; c < 4; c++) {
        const cx = x * 2 + (c & 1);
        const cy = y * 2 + (c >> 1);
        const cs = cocukSinir[c];
        a.sinir(cz, cx, cy, s, cs);
        const ce0 = IZGARA.kokE + cx * ck;
        const cn0 = IZGARA.kokN + cy * ck;
        const czor = zorunluyuKeser(a.zorunlu, cz, cx, cy);
        const cgor = a.gorunur === null || a.gorunur(ce0, cn0, ce0 + ck, cn0 + ck, cs.hMin, cs.hMax);
        const cyakin = !cgor && !czor && (zorunlu || (a.yakin?.(ce0, cn0, ce0 + ck, cn0 + ck) ?? false));
        if (!cgor && !czor && !cyakin) continue;
        if (!a.hazir(cz, cx, cy)) {
          hepsiHazir = false;
          const cd = kutuUzakligi(ke, kn, kh, ce0, cn0, ce0 + ck, cn0 + ck, cs.hMin, cs.hMax);
          iste(cz, cx, cy, (czor ? cd - 1e9 : cd) + (cyakin ? ONYUKLEME_CEZASI : 0));
        } else {
          hazirCocuk |= 1 << c;
        }
      }
      if (!hepsiHazir && a.hazir(z, x, y)) {
        // Kısmi: hazır çocuklar kendi alt ağaçlarıyla çizilir, bu düğüm yalnız eksik çeyreklerde (maske)
        const kopya: Sinir = { hMin: s.hMin, hMax: s.hMax };
        for (let c = 0; c < 4; c++) if (hazirCocuk & (1 << c)) dolas(cz, x * 2 + (c & 1), y * 2 + (c >> 1), kopya, zorunlu);
        const anahtar = sayiAnahtari(z, x, y);
        if (gorunur) {
          cikti.ciz.push(anahtar);
          cikti.maske.set(anahtar, hazirCocuk);
        } else {
          cikti.tut.push(anahtar);
        }
        return;
      }
      if (!hepsiHazir) {
        // Bu düğüm de hazır değil: hazır çocuklar ve alt ağaçları atılmasın diye tutulur (ata çizilir)
        for (let c = 0; c < 4; c++) {
          if (!(hazirCocuk & (1 << c))) continue;
          cikti.tut.push(sayiAnahtari(cz, x * 2 + (c & 1), y * 2 + (c >> 1)));
          tutAgac(cz, x * 2 + (c & 1), y * 2 + (c >> 1), { hMin: s.hMin, hMax: s.hMax });
        }
      }
      if (hepsiHazir) {
        // Sınır nesneleri seviye başına tek; çocuğa inerken bu düğümünkü kopyalanır
        const kopya: Sinir = { hMin: s.hMin, hMax: s.hMax };
        for (let c = 0; c < 4; c++) dolas(cz, x * 2 + (c & 1), y * 2 + (c >> 1), kopya, zorunlu);
        return;
      }
    }
    const anahtar = sayiAnahtari(z, x, y);
    if (a.hazir(z, x, y)) {
      if (gorunur) cikti.ciz.push(anahtar);
      else cikti.tut.push(anahtar);
    } else {
      iste(z, x, y, oncelik);
    }
  };

  for (const kok of a.kokler) dolas(kok.z, kok.x, kok.y, KOK_SINIR);
  return cikti;
}
