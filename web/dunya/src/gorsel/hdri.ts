// HDRI işleme (MIMARI.md §5.5, §6.6). P1.
//
// Poly Haven qwantani_noon_puresky "unclipped": güneşin enerjisi pikselde kırpılmadan duruyor (Poly Haven
// açıklaması: "Free 24K HDRI, unclipped"). Buna dayanarak güneş/gök oranı fotoğrafın kendisinden ölçülür:
//   1. En parlak piksel → güneş yönü (HDRI çerçevesinde; three equirectUv düzeni, dosyanın ilk satırı başucu).
//   2. Güneşin 4–6° çevresindeki halka gökyüzünün yerel düzeyi. 3°'lik diskte bu düzeyin 2 katını aşan fazlalık
//      güneşin dik aydınlığına (Σ (L − L_halka)·dω) eklenir ve piksel halka düzeyine indirilir: güneş ortam
//      ışığından çıkar, SunLight olarak gelir (iki kez sayılmaz, gölgesi olur).
//   3. Gökten yatay aydınlık Σ L·sin(e)·dω ve ufuk rengi (0–4°) ölçülür.
//   4. Ufkun altı Lambert zeminle değiştirilir (L = albedo · E / π): "pure sky" HDRI'lerinde alt yarı gerçek
//      zemin değil; arazinin altından gelen ortam ışığı zeminden yansıyan ışık olmalı.
//   5. Güneş hedef azimuta (öğle, ızgarada 180,55°) döndürülür: dönüş açısı scene.backgroundRotation.y ve
//      environmentRotation.y'ye yazılır. Yükseklik değişmez (HDRI'nin kendi güneş yüksekliği; MIMARI §6.6:
//      "SunLight'ın yönü HDRI güneşiyle aynı").

import { parlaklik } from './gunes.ts';
import { yarimDokuya, zeminDoldur, type GokOlcumu, type Yon } from './gok.ts';

const DERECE = Math.PI / 180;
const DISK_DERECE = 3;
const HALKA_IC = 4;
const HALKA_DIS = 6;

/** Dosya sırasındaki (satır 0 = başucu) pikselin yönü, HDRI çerçevesinde */
function yon(c: number, r: number, W: number, H: number): { d: Yon; el: number } {
  const fi = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
  const el = (0.5 - (r + 0.5) / H) * Math.PI;
  const k = Math.cos(el);
  return { d: { x: k * Math.cos(fi), y: Math.sin(el), z: k * Math.sin(fi) }, el };
}

/** Sahne çerçevesinde ızgara azimutu (derece): atan2(x, −z) */
function azimut(d: Yon): number {
  const a = Math.atan2(d.x, -d.z) / DERECE;
  return a < 0 ? a + 360 : a;
}

/** Y ekseni çevresinde döndürme (three Matrix4.makeRotationY): x' = x·cos + z·sin, z' = −x·sin + z·cos */
function yDondur(d: Yon, aci: number): Yon {
  const c = Math.cos(aci);
  const s = Math.sin(aci);
  return { x: d.x * c + d.z * s, y: d.y, z: -d.x * s + d.z * c };
}

export interface HdriAyari {
  /** Güneşin sahnede olacağı ızgara azimutu (derece) */
  hedefAzimutDerece: number;
  zeminAlbedo: [number, number, number];
}

/** veri: HDRLoader FloatType RGBA, dosya sırasında. Yerinde değiştirilir. */
export function hdriIsle(veri: Float32Array, W: number, H: number, a: HdriAyari): GokOlcumu {
  const dOmegaSabit = ((2 * Math.PI) / W) * (Math.PI / H);

  // 1. En parlak piksel
  let enIyi = -1;
  let enIyiL = -Infinity;
  for (let p = 0, o = 0; p < W * H; p++, o += 4) {
    const L = parlaklik(veri[o], veri[o + 1], veri[o + 2]);
    if (L > enIyiL) {
      enIyiL = L;
      enIyi = p;
    }
  }
  const gc = enIyi % W;
  const gr = Math.floor(enIyi / W);
  const g = yon(gc, gr, W, H).d;

  // Güneşin çevresindeki satırlar (kutba yakınsa bütün sütunlar zaten taranır)
  const rBas = Math.max(0, Math.floor(gr - (HALKA_DIS / 180) * H) - 1);
  const rBit = Math.min(H - 1, Math.ceil(gr + (HALKA_DIS / 180) * H) + 1);
  const cosDisk = Math.cos(DISK_DERECE * DERECE);
  const cosIc = Math.cos(HALKA_IC * DERECE);
  const cosDis = Math.cos(HALKA_DIS * DERECE);

  // 2a. Halka: yerel gök düzeyi
  const halka = [0, 0, 0];
  let halkaN = 0;
  for (let r = rBas; r <= rBit; r++) {
    for (let c = 0; c < W; c++) {
      const { d } = yon(c, r, W, H);
      const cd = d.x * g.x + d.y * g.y + d.z * g.z;
      if (cd <= cosIc && cd >= cosDis) {
        const o = (c + r * W) * 4;
        halka[0] += veri[o];
        halka[1] += veri[o + 1];
        halka[2] += veri[o + 2];
        halkaN++;
      }
    }
  }
  for (let k = 0; k < 3; k++) halka[k] /= Math.max(1, halkaN);
  const halkaL = parlaklik(halka[0], halka[1], halka[2]);

  // 2b. Disk: fazlalık güneşe, piksel halka düzeyine
  const gunesRgb = [0, 0, 0];
  for (let r = rBas; r <= rBit; r++) {
    for (let c = 0; c < W; c++) {
      const { d, el } = yon(c, r, W, H);
      const cd = d.x * g.x + d.y * g.y + d.z * g.z;
      if (cd < cosDisk) continue;
      const o = (c + r * W) * 4;
      if (parlaklik(veri[o], veri[o + 1], veri[o + 2]) <= 2 * halkaL) continue;
      const dOmega = dOmegaSabit * Math.cos(el);
      for (let k = 0; k < 3; k++) {
        gunesRgb[k] += Math.max(0, veri[o + k] - halka[k]) * dOmega;
        veri[o + k] = halka[k];
      }
    }
  }
  const gunesAydinligi = parlaklik(gunesRgb[0], gunesRgb[1], gunesRgb[2]);
  const gunesRengi: [number, number, number] = gunesAydinligi > 0
    ? [gunesRgb[0] / gunesAydinligi, gunesRgb[1] / gunesAydinligi, gunesRgb[2] / gunesAydinligi]
    : [1, 1, 1];

  // 3. Gökten yatay aydınlık ve ufuk rengi (güneş çıkarıldıktan sonra)
  let gokYatay = 0;
  const gokRgb = [0, 0, 0];
  const ufuk = [0, 0, 0];
  let ufukW = 0;
  for (let r = 0; r < H / 2; r++) {
    const el = (0.5 - (r + 0.5) / H) * Math.PI;
    const dOmega = dOmegaSabit * Math.cos(el);
    const sinE = Math.sin(el);
    for (let c = 0; c < W; c++) {
      const o = (c + r * W) * 4;
      const R = veri[o], G = veri[o + 1], B = veri[o + 2];
      gokYatay += parlaklik(R, G, B) * sinE * dOmega;
      gokRgb[0] += R * sinE * dOmega;
      gokRgb[1] += G * sinE * dOmega;
      gokRgb[2] += B * sinE * dOmega;
      if (el < 4 * DERECE) {
        const w = Math.cos(el);
        ufuk[0] += R * w;
        ufuk[1] += G * w;
        ufuk[2] += B * w;
        ufukW += w;
      }
    }
  }

  // 4. Zemin (dosya sırasında alt yarı)
  const gunesY = yon(gc, gr, W, H).el;
  const sinA = Math.sin(gunesY);
  zeminDoldur(veri, W, H, a.zeminAlbedo, [
    gunesAydinligi * sinA * gunesRengi[0] + gokRgb[0],
    gunesAydinligi * sinA * gunesRengi[1] + gokRgb[1],
    gunesAydinligi * sinA * gunesRengi[2] + gokRgb[2],
  ], H / 2, H);

  // 5. Döndürme: three'de environmentRotation.y = θ, dünyadaki yön d için dokuda R_y(−θ)·d'ye bakar; yani
  // dokudaki güneş g dünyada R_y(θ)·g'de görünür. R_y(θ) azimutu θ kadar azaltır → θ = A_hdri − A_hedef.
  const aHdri = azimut(g);
  const donusY = (aHdri - a.hedefAzimutDerece) * DERECE;
  const gunesYonu = yDondur(g, donusY);

  return {
    kaynak: 'hdri',
    doku: yarimDokuya(veri, W, H, true),
    donusY,
    gunesYonu,
    gunesRengi,
    gunesAydinligi,
    gokAydinligiYatay: gokYatay,
    ufukRengi: [ufuk[0] / ufukW, ufuk[1] / ufukW, ufuk[2] / ufukW],
    gunesAzimutDerece: azimut(gunesYonu),
    gunesYukseklikDerece: gunesY / DERECE,
  };
}
