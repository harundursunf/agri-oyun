// S0 saplaması → P4. Arazi sistemi (MIMARI.md §6.5).
//
// Saplama: ortak/test/analitik-arazi.ts yüzeyini oyuncunun çevresinde TEK bir ızgara olarak çizer
// (256 × 256 hücre, 15 m; oyuncu merkezden 600 m uzaklaşınca yeniden kurulur). Gerçek veri (.karo),
// dörtlü ağaç, işçi ve doku havuzları P4'ün işi. veriKoku ne olursa olsun analitik yüzey çizilir.
//
// Çarpışma parçaları: oyuncunun çevresindeki 3×3 z=10 düğümü, n = dugumHucre + 1 örnekle, analitik.
// yukseklik(): parçanın içindeyse parçanın üçgenleri (GB-KD), değilse analitik değer.

import {
  BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, type PerspectiveCamera,
} from 'three';
import { dugumAraligi, karoAnahtari, karoKosesi, kenar, noktaninKarosu, parcaYuksekligi } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import { analitikYukseklik } from '../../../../ortak/test/analitik-arazi.ts';
import type { AraziSistemi, DunyaBaglami } from '../cekirdek/arayuzler.ts';

const HUCRE = 256;
const ARALIK = 15;
const YENIDEN_KUR_M = 600;
const INCE_Z = 10;

type CarpismaHedefi = Parameters<AraziSistemi['carpismaBagla']>[0];

export function araziKur(b: DunyaBaglami): AraziSistemi {
  const grup = new Group();
  grup.name = 'arazi';
  b.sahne.add(grup);

  const malzeme = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  let izgara: Mesh | null = null;
  /** Izgaranın merkezi (UTM, ARALIK'a hizalı) */
  let merkez = { e: Number.NaN, n: Number.NaN };

  const parcalar = new Map<string, CarpismaParcasi>();
  let hedef: CarpismaHedefi | null = null;

  const cikKaydirma = b.orijin.kaydirmaDinle((fark) => {
    if (izgara) izgara.position.add(fark);
  });

  /** Analitik yüzeyden ızgara geometrisi; köşegen GB-KD (HUCRE_KOSEGENI) */
  function izgaraKur(e: number, n: number): void {
    const ce = Math.round(e / ARALIK) * ARALIK;
    const cn = Math.round(n / ARALIK) * ARALIK;
    merkez = { e: ce, n: cn };
    const tabanH = analitikYukseklik(ce, cn);
    const k = HUCRE + 1;
    const konum = new Float32Array(k * k * 3);
    const renk = new Float32Array(k * k * 3);
    const yer = new Color(0x9c8f74);
    const kaya = new Color(0x7a7268);
    const c = new Color();
    for (let j = 0; j < k; j++) {
      for (let i = 0; i < k; i++) {
        const de = (i - HUCRE / 2) * ARALIK;
        const dn = (j - HUCRE / 2) * ARALIK;
        const h = analitikYukseklik(ce + de, cn + dn);
        const o = (i + j * k) * 3;
        konum[o] = de;
        konum[o + 1] = h - tabanH;
        konum[o + 2] = -dn;
        // Eğime göre kaya rengi + 60 m'lik dünya ızgarasına bağlı hafif dama (hareket görünsün diye)
        const he = analitikYukseklik(ce + de + 1, cn + dn) - h;
        const hn = analitikYukseklik(ce + de, cn + dn + 1) - h;
        const egim = Math.min(1, Math.hypot(he, hn) / Math.tan((35 * Math.PI) / 180));
        c.copy(yer).lerp(kaya, egim);
        const dama = (Math.floor((ce + de) / 60) + Math.floor((cn + dn) / 60)) & 1;
        c.multiplyScalar(dama ? 0.92 : 1);
        renk[o] = c.r;
        renk[o + 1] = c.g;
        renk[o + 2] = c.b;
      }
    }
    const indis = new Uint32Array(HUCRE * HUCRE * 6);
    let p = 0;
    for (let j = 0; j < HUCRE; j++) {
      for (let i = 0; i < HUCRE; i++) {
        const gb = i + j * k;
        const gd = gb + 1;
        const kb = gb + k;
        const kd = kb + 1;
        // GB-GD-KD ve GB-KD-KB: yukarıdan bakınca saat yönünün tersi
        indis[p++] = gb; indis[p++] = gd; indis[p++] = kd;
        indis[p++] = gb; indis[p++] = kd; indis[p++] = kb;
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(konum, 3));
    geo.setAttribute('color', new BufferAttribute(renk, 3));
    geo.setIndex(new BufferAttribute(indis, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    if (izgara) {
      izgara.geometry.dispose();
      izgara.geometry = geo;
    } else {
      izgara = new Mesh(geo, malzeme);
      izgara.name = 'arazi-izgara';
      izgara.receiveShadow = true;
      grup.add(izgara);
    }
    b.orijin.yerele({ e: ce, n: cn, h: tabanH }, izgara.position);
  }

  function parcaKur(x: number, y: number): CarpismaParcasi {
    const adres = { z: INCE_Z, x, y };
    const kose = karoKosesi(adres);
    const aralik = dugumAraligi(INCE_Z, b.kademe.dugumHucre);
    const n = b.kademe.dugumHucre + 1;
    const ham = new Float64Array(n * n);
    let enAz = Infinity;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const h = analitikYukseklik(kose.e + i * aralik, kose.n + j * aralik);
        ham[i + j * n] = h;
        if (h < enAz) enAz = h;
      }
    }
    const yukseklik = new Float32Array(n * n);
    for (let s = 0; s < n * n; s++) yukseklik[s] = ham[s] - enAz;
    return { anahtar: karoAnahtari(adres), koseE: kose.e, koseN: kose.n, aralik, n, tabanH: enAz, yukseklik };
  }

  function inceBolgeyiGuncelle(e: number, n: number): void {
    const merkezKaro = noktaninKarosu(e, n, INCE_Z);
    const gerekli = new Set<string>();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = merkezKaro.x + dx;
        const y = merkezKaro.y + dy;
        const anahtar = karoAnahtari({ z: INCE_Z, x, y });
        gerekli.add(anahtar);
        if (!parcalar.has(anahtar)) {
          const p = parcaKur(x, y);
          parcalar.set(anahtar, p);
          hedef?.ekle(p);
        }
      }
    }
    for (const anahtar of [...parcalar.keys()]) {
      if (!gerekli.has(anahtar)) {
        parcalar.delete(anahtar);
        hedef?.cikar(anahtar);
      }
    }
  }

  return {
    grup,

    async hazirla(m: Readonly<UtmNokta>, _yaricap: number, ilerleme?: (oran: number) => void) {
      izgaraKur(m.e, m.n);
      inceBolgeyiGuncelle(m.e, m.n);
      ilerleme?.(1);
    },

    guncelle(_kamera: PerspectiveCamera) {
      // Saplamada LOD yok
    },

    oyuncuKonumu(p) {
      if (!(Math.hypot(p.e - merkez.e, p.n - merkez.n) < YENIDEN_KUR_M)) izgaraKur(p.e, p.n);
      inceBolgeyiGuncelle(p.e, p.n);
    },

    yukseklik(e, n) {
      const z10 = noktaninKarosu(e, n, INCE_Z);
      const p = parcalar.get(karoAnahtari(z10));
      return (p && parcaYuksekligi(p, e, n)) ?? analitikYukseklik(e, n);
    },

    carpismaBagla(h) {
      hedef = h;
      for (const p of parcalar.values()) h.ekle(p);
    },

    bosta: () => true,

    ozet() {
      const geo = izgara?.geometry;
      const bayt = geo
        ? (geo.getAttribute('position').array.byteLength + geo.getAttribute('color').array.byteLength +
          (geo.index?.array.byteLength ?? 0))
        : 0;
      return { dugum: izgara ? 1 : 0, veriKaro: 0, jsBayt: bayt, gpuBayt: bayt, bekleyen: 0, cagri: izgara ? 1 : 0 };
    },

    birak() {
      cikKaydirma();
      izgara?.geometry.dispose();
      malzeme.dispose();
      b.sahne.remove(grup);
      for (const anahtar of parcalar.keys()) hedef?.cikar(anahtar);
      parcalar.clear();
    },
  };
}

/** z=10 düğüm kenarı (m); testler ve senaryolar için */
export const INCE_DUGUM_KENARI = kenar(INCE_Z);
