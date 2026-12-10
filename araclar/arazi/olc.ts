// DSM kabarıklığı (MIMARI.md §5.3 adım 4; ilk dilimde yalnız rapor). Copernicus bir yüzey modeli:
// binalar ve ağaçlar yükseklikte görünür. WorldCover 50 (yapılaşmış) hücrelerinde DSM, çevresindeki
// yapılaşmamış hücrelere uydurulan düzleme göre ölçülür.
//
// Yöntem: oynanabilir alandaki her 30 m ana raster örneği için 10 m WorldCover piksellerinden
// yapılaşmış oranı hesaplanır (örneğin ±15 m çevresi). Oran ≥ 0,5 ise "yapılaşmış", 0 ise "açık".
// Her yapılaşmış örnekte, `yaricap` içindeki açık örneklere en küçük kareler düzlemi uydurulur;
// kabarıklık = DSM − düzlem. Eğimli arazide düzlem, simetrik olmayan komşuluğun kaymasını önler.

import { fromFile } from 'geotiff';
import { cografiye } from '../../ortak/utm.ts';
import { yuzdelik, yuvarla } from './arac.ts';
import { izgaraBilgisi } from './dem.ts';
import { YUKS_OLCEK, type Raster, type UtmKutu } from './raster.ts';

export const YAPILASMIS = 50;

export interface KabariklikRaporu {
  yontem: string;
  alan: UtmKutu;
  worldcoverPencere: [number, number, number, number];
  ornek: number;
  yapilasmis: number;
  acik: number;
  olculen: number;
  kabariklikM: { ortalama: number; medyan: number; p10: number; p90: number; p99: number; enBuyuk: number; enKucuk: number };
  esikM: number;
  oneri: string;
}

/** Bir ızgara örneğinin çevresindeki WorldCover yapılaşmış oranı için pencere okuyucu */
async function yapilasmisOranlari(
  wcDosya: string,
  r: Readonly<Raster>,
  i0: number, i1: number, j0: number, j1: number,
  yariM: number,
): Promise<{ oran: Float32Array; pencere: [number, number, number, number] }> {
  const tif = await fromFile(wcDosya);
  try {
    const img = await tif.getImage();
    const iz = izgaraBilgisi(img);
    // Alanın coğrafi kutusu (+ pay)
    let bati = Infinity, dogu = -Infinity, guney = Infinity, kuzey = -Infinity;
    for (const [i, j] of [[i0, j0], [i1, j0], [i0, j1], [i1, j1]]) {
      const c = cografiye(r.e0 + i * r.aralik, r.n0 + j * r.aralik);
      bati = Math.min(bati, c.boylam); dogu = Math.max(dogu, c.boylam);
      guney = Math.min(guney, c.enlem); kuzey = Math.max(kuzey, c.enlem);
    }
    const pay = 0.002;
    const s0 = Math.max(0, Math.floor((bati - pay - iz.boylam0) / iz.adimBoylam));
    const s1 = Math.min(iz.genislik, Math.ceil((dogu + pay - iz.boylam0) / iz.adimBoylam) + 1);
    const r0 = Math.max(0, Math.floor((kuzey + pay - iz.enlem0) / iz.adimEnlem));
    const r1 = Math.min(iz.yukseklik, Math.ceil((guney - pay - iz.enlem0) / iz.adimEnlem) + 1);
    const pw = s1 - s0;
    const wc = (await img.readRasters({ window: [s0, r0, s1, r1], samples: [0], interleave: true })) as unknown as Uint8Array;
    const gi = i1 - i0 + 1;
    const gj = j1 - j0 + 1;
    const oran = new Float32Array(gi * gj);
    // Yarım pencere, piksel cinsinden (enlem ve boylam adımları farklı metre)
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const e = r.e0 + i * r.aralik;
        const n = r.n0 + j * r.aralik;
        const c = cografiye(e, n);
        const cKuzey = cografiye(e, n + yariM);
        const cDogu = cografiye(e + yariM, n);
        const ds = Math.max(1, Math.floor(Math.abs((cDogu.boylam - c.boylam) / iz.adimBoylam)));
        const dr = Math.max(1, Math.floor(Math.abs((cKuzey.enlem - c.enlem) / iz.adimEnlem)));
        const ps = Math.round((c.boylam - iz.boylam0) / iz.adimBoylam) - s0;
        const pr = Math.round((c.enlem - iz.enlem0) / iz.adimEnlem) - r0;
        let say = 0, yap = 0;
        for (let b = pr - dr; b <= pr + dr; b++) {
          if (b < 0 || b >= r1 - r0) continue;
          for (let a = ps - ds; a <= ps + ds; a++) {
            if (a < 0 || a >= pw) continue;
            say++;
            if (wc[b * pw + a] === YAPILASMIS) yap++;
          }
        }
        oran[(i - i0) + (j - j0) * gi] = say ? yap / say : 0;
      }
    }
    return { oran, pencere: [s0, r0, s1, r1] };
  } finally {
    await (tif as unknown as { close?: () => Promise<void> }).close?.();
  }
}

export async function kabariklikOlc(
  wcDosya: string,
  z5: Readonly<Raster>,
  alan: Readonly<UtmKutu>,
  yaricapM = 300,
  esikM = 2,
): Promise<KabariklikRaporu> {
  // Alanın içindeki ızgara örnekleri (kenarlar ızgaraya oturmak zorunda değil)
  const bas = { i: Math.ceil((alan.eMin - z5.e0) / z5.aralik), j: Math.ceil((alan.nMin - z5.n0) / z5.aralik) };
  const son = { i: Math.floor((alan.eMax - z5.e0) / z5.aralik), j: Math.floor((alan.nMax - z5.n0) / z5.aralik) };
  if (bas.i < 0 || bas.j < 0 || son.i >= z5.genislik || son.j >= z5.yukseklik || son.i < bas.i || son.j < bas.j) {
    throw new Error('kabarıklık alanı ana rasterin dışında');
  }
  const R = Math.ceil(yaricapM / z5.aralik);
  // Düzlem için komşuluk alanın dışına da taşar
  const i0 = Math.max(0, bas.i - R), i1 = Math.min(z5.genislik - 1, son.i + R);
  const j0 = Math.max(0, bas.j - R), j1 = Math.min(z5.yukseklik - 1, son.j + R);
  const { oran, pencere } = await yapilasmisOranlari(wcDosya, z5, i0, i1, j0, j1, z5.aralik / 2);
  const gi = i1 - i0 + 1;
  const h = (i: number, j: number) => z5.veri[i + j * z5.genislik] * YUKS_OLCEK;
  const o = (i: number, j: number) => oran[(i - i0) + (j - j0) * gi];

  const kabariklik: number[] = [];
  let ornek = 0, yapilasmis = 0, acik = 0;
  for (let j = bas.j; j <= son.j; j++) {
    for (let i = bas.i; i <= son.i; i++) {
      ornek++;
      const oo = o(i, j);
      if (oo === 0) acik++;
      if (oo < 0.5) continue;
      yapilasmis++;
      // Açık komşulara düzlem: h = a + b·dx + c·dy (dx, dy örnek cinsinden)
      let S = 0, Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sh = 0, Sxh = 0, Syh = 0;
      for (let b = -R; b <= R; b++) {
        const jj = j + b;
        if (jj < j0 || jj > j1) continue;
        for (let a = -R; a <= R; a++) {
          if (a * a + b * b > R * R) continue;
          const ii = i + a;
          if (ii < i0 || ii > i1 || o(ii, jj) !== 0) continue;
          const v = h(ii, jj);
          S++; Sx += a; Sy += b; Sxx += a * a; Syy += b * b; Sxy += a * b; Sh += v; Sxh += a * v; Syh += b * v;
        }
      }
      if (S < 20) continue;
      // 3×3 normal denklemler (Cramer)
      const M = [[S, Sx, Sy], [Sx, Sxx, Sxy], [Sy, Sxy, Syy]];
      const Y = [Sh, Sxh, Syh];
      const det = (m: number[][]) =>
        m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const D = det(M);
      if (Math.abs(D) < 1e-9) continue;
      const Ma = [[Y[0], M[0][1], M[0][2]], [Y[1], M[1][1], M[1][2]], [Y[2], M[2][1], M[2][2]]];
      const a0 = det(Ma) / D;
      kabariklik.push(h(i, j) - a0);
    }
  }
  const ort = kabariklik.reduce((t, x) => t + x, 0) / Math.max(1, kabariklik.length);
  const medyan = yuzdelik(kabariklik, 50);
  return {
    yontem: `WorldCover 50 oranı ≥ 0,5 olan 30 m örneklerde DSM − (${yaricapM} m içindeki açık [oran 0] örneklere en küçük kareler düzlemi)`,
    alan: { ...alan },
    worldcoverPencere: pencere,
    ornek,
    yapilasmis,
    acik,
    olculen: kabariklik.length,
    kabariklikM: {
      ortalama: yuvarla(ort),
      medyan: yuvarla(medyan),
      p10: yuvarla(yuzdelik(kabariklik, 10)),
      p90: yuvarla(yuzdelik(kabariklik, 90)),
      p99: yuvarla(yuzdelik(kabariklik, 99)),
      enBuyuk: yuvarla(Math.max(...kabariklik)),
      enKucuk: yuvarla(Math.min(...kabariklik)),
    },
    esikM,
    oneri: medyan > esikM
      ? `medyan kabarıklık ${yuvarla(medyan)} m > ${esikM} m: sonraki dilimde yapılaşmış alanlarda morfolojik açma önerilir (MIMARI.md §5.3)`
      : `medyan kabarıklık ${yuvarla(medyan)} m ≤ ${esikM} m: açma gerekmiyor`,
  };
}
