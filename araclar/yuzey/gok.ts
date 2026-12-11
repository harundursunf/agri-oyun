// Gök (MIMARI.md §5.5 adım 5): Poly Haven 'kloppenheim_05_puresky' 1k ve 2k .hdr (CC0), olduğu gibi kopyalanır; ayrıca
// güneşi silinmiş sürüm (_gunessiz) üretilir. Güneşin yönü HDRI'nin en parlak pikselinden çıkarılır (Radiance RGBE
// çözülür; HDRI kırpılmamış, güneş diski en parlak bölgedir) ve gok/gok.json'a yazılır.
//
// Seçim (gok.json 'secim'): plan qwantani_noon_puresky diyordu; onun güneşi 49,8°'de, Doğubayazıt yaz öğlesi ise
// 64,8–73,8° (gok.json 'hedef'). araclar/yuzey/gok-adaylari.ts Poly Haven'daki bütün Pure Sky HDRI'lerini taradı;
// güneşi 60°'nin üstünde olan açık gökler arasında hedefe en yakını kloppenheim_05_puresky (74,5°).
//
// Güneşsiz sürüm: güneş diski, çevresindeki parlama ve lens ışınları (güneşten açısal uzaklığı θ_maske'den küçük
// pikseller) silinir ve güneş çevresindeki kenar halkasından kutupsal dolguyla (gunesiSil) doldurulur. θ_maske halka istatistiğiyle
// seçilir: taban = güneşten 15–20° halkasının medyan parlaklığı; 0,5°'lik halkalardan en büyük parlaklığı tabanın
// 2 katını aşan son halka + 1° (en az 2°, en çok 15°). Böylece disk, parlama halesi ve lens ışınları birlikte silinir;
// 15°'den uzaktaki parlak pikseller güneşten değil buluttandır. Maskenin dışında 3°'lik yumuşak geçiş (dolgu ile
// özgün arasında). Kutupsal dolgu, itme-çekmenin aksine uzaktaki koyu gökü içeri çekmez (koyu disk + parlak halka olmaz). Doğrudan güneş ışığını sahnedeki SunLight verir; güneşsiz sürüm hem arka plan hem ortam ışığı (IBL) için
// kullanılırsa güneş iki kez sayılmaz ve gökte ikinci bir güneş görünmez.
//
// Çerçeve: eşdikdörtgen görüntü, x sağa, y aşağı; u = (x + 0,5) / W, v = (y + 0,5) / H.
//   yükseklik = 90° − v · 180°
//   three.js r187 equirectUv ile (u = atan(d.z, d.x) / 2π + 0,5; satır 0 = zirve, flipY): φ = (u − 0,5) · 2π,
//   yön d = (cos yük · cos φ, sin yük, cos yük · sin φ); yerel çerçevede (−z kuzey, +x doğu) azimut = atan2(d.x, −d.z).
// P1 sahnede HDRI'yi backgroundRotation / environmentRotation ile döndürüp güneşi istenen azimuta getirir (öğle:
// ızgara azimutu 180° − γ ≈ 180,55°, MIMARI.md §6.6).

import path from 'node:path';
import fs from 'node:fs';
import { meridyenYakinsamasi } from '../../ortak/utm.ts';
import { ONBELLEK } from '../yollar.ts';
import { baytSha256, dosyaYaz, gunluk, KATMAN_KLASORU, YUZEY_CIKTI, type Kaynaklar } from './arac.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';
import { panoYaz } from './onizleme.ts';

export const HDRI = 'kloppenheim_05_puresky';

export interface HdrGoruntusu { genislik: number; yukseklik: number; veri: Float32Array }

/** Radiance .hdr (RGBE, 32-bit_rle_rgbe, "-Y H +X W") çözücü. Yeni ve eski RLE ile düz veriyi okur. */
export function hdrCoz(b: Uint8Array): HdrGoruntusu {
  let o = 0;
  const satirOku = () => {
    let s = '';
    while (o < b.length && b[o] !== 0x0a) s += String.fromCharCode(b[o++]);
    o++;
    return s;
  };
  const ilk = satirOku();
  if (!ilk.startsWith('#?')) throw new Error('HDR: sihirli satır yok');
  let bicim = '';
  for (;;) {
    const s = satirOku();
    if (s === '') break;
    if (s.startsWith('FORMAT=')) bicim = s.slice(7);
    if (o >= b.length) throw new Error('HDR: başlık bitmedi');
  }
  if (bicim && bicim !== '32-bit_rle_rgbe') throw new Error(`HDR: biçim ${bicim}`);
  const coz = /^-Y (\d+) \+X (\d+)$/.exec(satirOku().trim());
  if (!coz) throw new Error('HDR: yalnız "-Y H +X W" yönü destekleniyor');
  const H = Number(coz[1]);
  const W = Number(coz[2]);
  const rgbe = new Uint8Array(W * H * 4);
  const satir = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (W >= 8 && W < 32768 && b[o] === 2 && b[o + 1] === 2 && ((b[o + 2] << 8) | b[o + 3]) === W && !(b[o + 2] & 0x80)) {
      o += 4;
      for (let k = 0; k < 4; k++) {
        let x = 0;
        while (x < W) {
          let n = b[o++];
          if (n > 128) {
            n -= 128;
            const v = b[o++];
            for (let i = 0; i < n; i++) satir[(x++) * 4 + k] = v;
          } else {
            for (let i = 0; i < n; i++) satir[(x++) * 4 + k] = b[o++];
          }
        }
      }
      rgbe.set(satir, y * W * 4);
    } else {
      // düz (sıkıştırılmamış) satır
      rgbe.set(b.subarray(o, o + W * 4), y * W * 4);
      o += W * 4;
    }
  }
  const veri = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const e = rgbe[i * 4 + 3];
    if (e === 0) continue;
    const f = Math.pow(2, e - 136); // 2^(e−128) / 256
    veri[i * 3] = (rgbe[i * 4] + 0.5) * f;
    veri[i * 3 + 1] = (rgbe[i * 4 + 1] + 0.5) * f;
    veri[i * 3 + 2] = (rgbe[i * 4 + 2] + 0.5) * f;
  }
  return { genislik: W, yukseklik: H, veri };
}

export function parlaklik(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Eşdikdörtgen (u, v) → yükseklik ve three.js yerel çerçevesinde yön ve azimut */
export function uvYonu(u: number, v: number) {
  const yuk = (90 - v * 180) * (Math.PI / 180);
  const fi = (u - 0.5) * 2 * Math.PI;
  const d = [Math.cos(yuk) * Math.cos(fi), Math.sin(yuk), Math.cos(yuk) * Math.sin(fi)] as [number, number, number];
  let az = (Math.atan2(d[0], -d[2]) * 180) / Math.PI;
  if (az < 0) az += 360;
  return { yukseklikDerece: (yuk * 180) / Math.PI, azimutDerece: az, yonThree: d };
}

/** En parlak piksel ve çevresinin (en parlak değerin yarısını aşan pikseller, ±r) parlaklık ağırlıklı merkezi */
export function gunesBul(g: Readonly<HdrGoruntusu>, r = 8) {
  let enX = 0, enY = 0, enL = -1;
  for (let y = 0; y < g.yukseklik; y++) {
    for (let x = 0; x < g.genislik; x++) {
      const i = (x + y * g.genislik) * 3;
      const L = parlaklik(g.veri[i], g.veri[i + 1], g.veri[i + 2]);
      if (L > enL) { enL = L; enX = x; enY = y; }
    }
  }
  let tx = 0, ty = 0, tw = 0, say = 0;
  for (let dy = -r; dy <= r; dy++) {
    const y = enY + dy;
    if (y < 0 || y >= g.yukseklik) continue;
    for (let dx = -r; dx <= r; dx++) {
      const x = (enX + dx + g.genislik) % g.genislik;
      const i = (x + y * g.genislik) * 3;
      const L = parlaklik(g.veri[i], g.veri[i + 1], g.veri[i + 2]);
      if (L < enL / 2) continue;
      tx += (enX + dx) * L; ty += y * L; tw += L; say++;
    }
  }
  return { x: enX, y: enY, parlaklik: enL, merkezX: tx / tw, merkezY: ty / tw, diskPiksel: say };
}

/** Radiance .hdr kodlayıcı: "-Y H +X W", yeni tür RLE satırlar (8 ≤ W < 32768), değilse düz satırlar */
export function hdrKodla(g: Readonly<HdrGoruntusu>): Uint8Array {
  const W = g.genislik, H = g.yukseklik;
  const bas = new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`);
  const cikti: number[] = Array.from(bas);
  const kanal = [new Uint8Array(W), new Uint8Array(W), new Uint8Array(W), new Uint8Array(W)];
  const rle = W >= 8 && W < 32768;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (x + y * W) * 3;
      const r = g.veri[i], gg = g.veri[i + 1], b = g.veri[i + 2];
      const m = Math.max(r, gg, b);
      if (!(m > 1e-32)) { kanal[0][x] = kanal[1][x] = kanal[2][x] = kanal[3][x] = 0; continue; }
      let e = Math.floor(Math.log2(m)) + 1;
      if (m / 2 ** e >= 1) e++;
      else if (m / 2 ** e < 0.5) e--;
      const f = 256 / 2 ** e;
      kanal[0][x] = Math.min(255, Math.floor(r * f));
      kanal[1][x] = Math.min(255, Math.floor(gg * f));
      kanal[2][x] = Math.min(255, Math.floor(b * f));
      kanal[3][x] = e + 128;
    }
    if (!rle) {
      for (let x = 0; x < W; x++) cikti.push(kanal[0][x], kanal[1][x], kanal[2][x], kanal[3][x]);
      continue;
    }
    cikti.push(2, 2, (W >> 8) & 0xff, W & 0xff);
    for (const d of kanal) {
      let i = 0;
      while (i < W) {
        // i'den sonra en az 4 uzunlukta ilk tekrar dizisini bul
        let j = i, tekrar = 0;
        while (j < W) {
          tekrar = 1;
          while (j + tekrar < W && tekrar < 127 && d[j + tekrar] === d[j]) tekrar++;
          if (tekrar >= 4) break;
          j += tekrar;
        }
        if (j >= W) { j = W; tekrar = 0; }
        while (i < j) {
          const n = Math.min(128, j - i);
          cikti.push(n);
          for (let k = 0; k < n; k++) cikti.push(d[i + k]);
          i += n;
        }
        if (tekrar >= 4) {
          cikti.push(128 + tekrar, d[j]);
          i = j + tekrar;
        }
      }
    }
  }
  return Uint8Array.from(cikti);
}

/** Güneşten açısal uzaklık (derece) dizisi */
function gunesUzakligi(g: Readonly<HdrGoruntusu>, gunes: readonly number[]): Float32Array {
  const W = g.genislik, H = g.yukseklik;
  const a = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = uvYonu((x + 0.5) / W, (y + 0.5) / H).yonThree;
      const c = Math.max(-1, Math.min(1, d[0] * gunes[0] + d[1] * gunes[1] + d[2] * gunes[2]));
      a[x + y * W] = (Math.acos(c) * 180) / Math.PI;
    }
  }
  return a;
}

export const GUNES_MASKESI = { halkaDerece: 0.5, oran: 2, payDerece: 1, enAzDerece: 2, enCokDerece: 15, gecisDerece: 3, tabanDerece: [15, 20] } as const;

/** θ_maske (gok.ts başındaki tanım): halka başına en büyük parlaklık / taban */
export function gunesMaskesiAcisi(g: Readonly<HdrGoruntusu>, gunes: readonly number[]): { aciDerece: number; halkalar: number[]; taban: number } {
  const a = gunesUzakligi(g, gunes);
  const M = GUNES_MASKESI;
  const n = Math.ceil(M.enCokDerece / M.halkaDerece);
  const enBuyuk = new Float64Array(n);
  const sayi = new Uint32Array(n);
  const tabanL: number[] = [];
  for (let i = 0; i < a.length; i++) {
    const L = parlaklik(g.veri[i * 3], g.veri[i * 3 + 1], g.veri[i * 3 + 2]);
    const k = Math.floor(a[i] / M.halkaDerece);
    if (k < n) {
      if (L > enBuyuk[k]) enBuyuk[k] = L;
      sayi[k]++;
    } else if (a[i] >= M.tabanDerece[0] && a[i] < M.tabanDerece[1]) tabanL.push(L);
  }
  tabanL.sort((x, y) => x - y);
  const taban = tabanL.length ? tabanL[Math.floor(tabanL.length / 2)] : 0;
  // çok az pikselli halkalar (diskin içi) maskede sayılır
  const oranlar = Array.from(enBuyuk, (m, k) => (sayi[k] < 3 ? Infinity : m / Math.max(1e-9, taban)));
  let son = -1;
  for (let k = 0; k < n; k++) if (oranlar[k] >= M.oran) son = k;
  const aci = Math.min(M.enCokDerece, Math.max(M.enAzDerece, (son + 1) * M.halkaDerece + M.payDerece));
  return { aciDerece: aci, halkalar: oranlar.map((o) => (Number.isFinite(o) ? Math.round(o * 100) / 100 : -1)), taban: Math.round(taban * 1000) / 1000 };
}

/**
 * Güneşi siler (kutupsal dolgu). Güneş yönü çevresinde konum açısı ψ; kenar halkası θ ∈ [aci + gecis, aci + gecis + 1°)
 * pikselleri ψ'nin 1°'lik dilimlerinde ortalanır (boş dilim komşulardan, sonra ±5° dairesel yumuşatma): K(ψ).
 * θ < aci + gecis pikselleri dolgu = ort(K) + (K(ψ) − ort(K)) · θ / (aci + gecis) ile değişir (merkezde tek değer,
 * kenarda halkanın değeri; ışınsal yönde düz, hale ve ışın yok); [aci, aci + gecis) aralığında özgünle smoothstep ile
 * karışır. Silinen ışık payını da döner.
 */
export function gunesiSil(g: Readonly<HdrGoruntusu>, gunes: readonly number[], aciDerece: number): { goruntu: HdrGoruntusu; silinenPay: number } {
  const W = g.genislik, H = g.yukseklik;
  const gecis = GUNES_MASKESI.gecisDerece;
  const dis = aciDerece + gecis;
  const n = Math.hypot(gunes[0], gunes[1], gunes[2]);
  const s = [gunes[0] / n, gunes[1] / n, gunes[2] / n];
  const yuk = Math.abs(s[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let e1 = [yuk[1] * s[2] - yuk[2] * s[1], yuk[2] * s[0] - yuk[0] * s[2], yuk[0] * s[1] - yuk[1] * s[0]];
  const n1 = Math.hypot(e1[0], e1[1], e1[2]);
  e1 = e1.map((v) => v / n1);
  const e2 = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const DILIM = 360;
  const toplam = new Float64Array(DILIM * 3), sayi = new Uint32Array(DILIM);
  const teta = new Float32Array(W * H).fill(999), psi = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = uvYonu((x + 0.5) / W, (y + 0.5) / H).yonThree;
      const c = Math.max(-1, Math.min(1, d[0] * s[0] + d[1] * s[1] + d[2] * s[2]));
      const t = (Math.acos(c) * 180) / Math.PI;
      if (t >= dis + 1) continue;
      const i = x + y * W;
      teta[i] = t;
      let p = (Math.atan2(d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2], d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2]) * 180) / Math.PI;
      if (p < 0) p += 360;
      psi[i] = p;
      if (t >= dis) {
        const k = Math.min(DILIM - 1, Math.floor(p));
        for (let j = 0; j < 3; j++) toplam[k * 3 + j] += g.veri[i * 3 + j];
        sayi[k]++;
      }
    }
  }
  // kenar değeri K(ψ): boş dilimler en yakın dolu dilimden, sonra ±5° dairesel ortalama
  let K = new Float64Array(DILIM * 3);
  const dolu: number[] = [];
  for (let k = 0; k < DILIM; k++) if (sayi[k]) { dolu.push(k); for (let j = 0; j < 3; j++) K[k * 3 + j] = toplam[k * 3 + j] / sayi[k]; }
  if (!dolu.length) throw new Error('güneş silme: kenar halkasında piksel yok');
  for (let k = 0; k < DILIM; k++) {
    if (sayi[k]) continue;
    let en = dolu[0], enU = 999;
    for (const q of dolu) { const u = Math.min(Math.abs(q - k), DILIM - Math.abs(q - k)); if (u < enU) { enU = u; en = q; } }
    for (let j = 0; j < 3; j++) K[k * 3 + j] = K[en * 3 + j];
  }
  const Ky = new Float64Array(DILIM * 3);
  for (let k = 0; k < DILIM; k++) {
    for (let m = -5; m <= 5; m++) for (let j = 0; j < 3; j++) Ky[k * 3 + j] += K[(((k + m) % DILIM + DILIM) % DILIM) * 3 + j] / 11;
  }
  K = Ky;
  const ort = [0, 0, 0];
  for (let k = 0; k < DILIM; k++) for (let j = 0; j < 3; j++) ort[j] += K[k * 3 + j] / DILIM;
  const veri = new Float32Array(g.veri);
  let once = 0, sonra = 0;
  for (let y = 0; y < H; y++) {
    const yk = (Math.PI / 2) - ((y + 0.5) / H) * Math.PI;
    const ka = Math.cos(yk);
    for (let x = 0; x < W; x++) {
      const i = x + y * W;
      const t = teta[i];
      if (t < dis) {
        const w = smoothstepG(aciDerece, dis, t);
        const p = psi[i] - 0.5;
        const k0 = ((Math.floor(p) % DILIM) + DILIM) % DILIM, k1 = (k0 + 1) % DILIM, u = p - Math.floor(p);
        const r = Math.min(1, t / dis);
        for (let j = 0; j < 3; j++) {
          const kv = K[k0 * 3 + j] * (1 - u) + K[k1 * 3 + j] * u;
          const doldur = ort[j] + (kv - ort[j]) * r;
          veri[i * 3 + j] = g.veri[i * 3 + j] * w + doldur * (1 - w);
        }
      }
      if (yk > 0) {
        once += ka * parlaklik(g.veri[i * 3], g.veri[i * 3 + 1], g.veri[i * 3 + 2]);
        sonra += ka * parlaklik(veri[i * 3], veri[i * 3 + 1], veri[i * 3 + 2]);
      }
    }
  }
  return { goruntu: { genislik: W, yukseklik: H, veri }, silinenPay: once > 0 ? 1 - sonra / once : 0 };
}

function smoothstepG(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** İnsan kontrolü için önizleme: gök (üst yarı) parlaklık medyanı 0,18'e pozlanır, Reinhard, sRGB */
export function hdrOnizleme(g: Readonly<HdrGoruntusu>, pozlama?: number): { rgb: Uint8Array; pozlama: number } {
  if (pozlama === undefined) {
    const L: number[] = [];
    for (let y = 0; y < Math.floor(g.yukseklik * 0.47); y += 2) {
      for (let x = 0; x < g.genislik; x += 4) {
        const i = (x + y * g.genislik) * 3;
        L.push(parlaklik(g.veri[i], g.veri[i + 1], g.veri[i + 2]));
      }
    }
    L.sort((a, b) => a - b);
    pozlama = 0.18 / Math.max(1e-6, L[Math.floor(L.length / 2)]);
  }
  const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const c = new Uint8Array(g.genislik * g.yukseklik * 3);
  for (let i = 0; i < c.length; i++) {
    const v = g.veri[i] * pozlama;
    c[i] = Math.round(255 * Math.min(1, srgb(v / (1 + v))));
  }
  return { rgb: c, pozlama };
}

/**
 * Güneş yüksekliği (derece) yerel güneş öğlesinde: NOAA yaklaşık formülleriyle sapma açısı [hesap].
 * Gün yılın günü (1–366).
 */
export function ogleGunesYuksekligi(enlemDerece: number, gun: number): number {
  const g = ((2 * Math.PI) / 365) * (gun - 1);
  const sapma = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  return 90 - Math.abs(enlemDerece - (sapma * 180) / Math.PI);
}

interface ApiDosyalari { hdri: Record<string, Record<string, { url: string; md5: string; size: number }>> }

interface ApiBilgisi { name?: string; authors?: Record<string, string>; date_taken?: number; coords?: number[]; categories?: string[] }

export async function gokUret(k: Kaynaklar) {
  const api = k.polyhaven.api;
  const onb = path.join(ONBELLEK, k.polyhaven.onbellek, 'api');
  const dosyalar = await jsonGetir<ApiDosyalari>(`${api}/files/${HDRI}`, path.join(onb, `${HDRI}.files.json`));
  const bilgi = await jsonGetir<ApiBilgisi>(`${api}/info/${HDRI}`, path.join(onb, `${HDRI}.info.json`));
  const girdiler: { url: string; sha256: string; lisans: string }[] = [];
  const yeniSabitler: Record<string, { url: string; bayt: number; sha256: string }> = {};
  const dosyaKaydi: Record<string, unknown> = {};
  const gunes: Record<string, unknown> = {};
  const goruntuler: Record<string, HdrGoruntusu> = {};
  const yonler: Record<string, number[]> = {};
  for (const r of ['1k', '2k'] as const) {
    const f = dosyalar.hdri[r]?.hdr;
    if (!f) throw new Error(`${HDRI}: ${r} hdr yok`);
    const asil = path.join(ONBELLEK, k.polyhaven.onbellek, HDRI, path.basename(new URL(f.url).pathname));
    const sabit = k.polyhaven.sabitler[f.url];
    const s = await dosyaIndir(f.url, asil, { bayt: f.size, md5: f.md5, sha256: sabit?.sha256 });
    if (!sabit) yeniSabitler[f.url] = { url: f.url, bayt: s.bayt, sha256: s.sha256 };
    girdiler.push({ url: f.url, sha256: s.sha256, lisans: k.polyhaven.lisans });
    const b = new Uint8Array(fs.readFileSync(asil));
    const ad = `${HDRI}_${r}.hdr`;
    dosyaYaz(path.join(KATMAN_KLASORU.gok, ad), b);
    const g = hdrCoz(b);
    goruntuler[r] = g;
    const gb = gunesBul(g);
    const enParlak = uvYonu((gb.x + 0.5) / g.genislik, (gb.y + 0.5) / g.yukseklik);
    const merkez = uvYonu((gb.merkezX + 0.5) / g.genislik, (gb.merkezY + 0.5) / g.yukseklik);
    yonler[r] = merkez.yonThree;
    dosyaKaydi[r] = { dosya: ad, bayt: s.bayt, sha256: s.sha256, boyut: [g.genislik, g.yukseklik], kaynak: { url: f.url, md5: f.md5 } };
    gunes[r] = {
      kaynakPiksel: { x: gb.x, y: gb.y, parlaklik: Math.round(gb.parlaklik) },
      enParlak: { yukseklikDerece: yuvarla3(enParlak.yukseklikDerece), azimutDerece: yuvarla3(enParlak.azimutDerece), yonThree: enParlak.yonThree.map(yuvarla5) },
      diskMerkezi: { x: yuvarla3(gb.merkezX), y: yuvarla3(gb.merkezY), piksel: gb.diskPiksel, yukseklikDerece: yuvarla3(merkez.yukseklikDerece), azimutDerece: yuvarla3(merkez.azimutDerece), yonThree: merkez.yonThree.map(yuvarla5) },
    };
    gunluk(`gök ${r}: en parlak piksel (${gb.x}, ${gb.y}) → yükseklik ${enParlak.yukseklikDerece.toFixed(2)}°, azimut (HDRI çerçevesi) ${enParlak.azimutDerece.toFixed(2)}°`);
  }
  // güneşsiz sürüm: maske açısı 2k'den, iki çözünürlükte aynı
  const maske = gunesMaskesiAcisi(goruntuler['2k'], yonler['2k']);
  const gunessiz: Record<string, unknown> = {};
  const silinmis: Record<string, HdrGoruntusu> = {};
  for (const r of ['1k', '2k'] as const) {
    const sil = gunesiSil(goruntuler[r], yonler[r], maske.aciDerece);
    silinmis[r] = sil.goruntu;
    const b = hdrKodla(sil.goruntu);
    const ad = `${HDRI}_gunessiz_${r}.hdr`;
    dosyaYaz(path.join(KATMAN_KLASORU.gok, ad), b);
    const kalan = gunesBul(sil.goruntu);
    gunessiz[r] = { dosya: ad, bayt: b.byteLength, sha256: baytSha256(b), silinenIsikPayi: yuvarla3(sil.silinenPay), kalanEnParlak: Math.round(kalan.parlaklik) };
    gunluk(`gök ${r} güneşsiz: maske ${maske.aciDerece}°, üst yarıküre ışığının %${(100 * sil.silinenPay).toFixed(1)}'i silindi, kalan en parlak ${kalan.parlaklik.toFixed(2)}`);
  }
  await gokOnizlemesi(goruntuler, silinmis, yonler['2k'], maske.aciDerece);
  const g2 = gunes['2k'] as { diskMerkezi: { yukseklikDerece: number; azimutDerece: number; yonThree: number[] } };
  // saray (MIMARI.md §4.3): 39,520380 K / 44,129098 D
  const sarayEnlem = 39.52038, sarayBoylam = 44.129098;
  const gamma = (meridyenYakinsamasi(sarayEnlem, sarayBoylam) * 180) / Math.PI;
  const tarihMetni = bilgi.date_taken ? new Date(bilgi.date_taken * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : null;
  const json = {
    surum: 1,
    aciklama: 'Gök: HDRI dosyaları, güneşsiz sürümü ve güneşin HDRI içindeki yönü (MIMARI.md §5.5 adım 5, §6.6). Çerçeve, seçim ve güneş silme tanımı araclar/yuzey/gok.ts başındaki yorumda.',
    hdri: {
      ad: HDRI, sayfa: `https://polyhaven.com/a/${HDRI}`, lisans: k.polyhaven.lisans,
      api: { ad: bilgi.name ?? null, yazarlar: bilgi.authors ?? null, cekim: tarihMetni, koordinat: bilgi.coords ?? null, kategoriler: bilgi.categories ?? null, kaynak: `${api}/info/${HDRI}` },
      not: 'HDRI Ağrı\'ya ait değil: Poly Haven\'ın koordinatı ve çekim zamanı yukarıda (API). Gökte dağınık küçük bulutlar var (Poly Haven kategorisi "partly cloudy"); ufka yakın pus ve sis rengi sahnede ayarlanır.',
    },
    secim: {
      neden: 'Plan qwantani_noon_puresky diyordu; onun güneşi 49,8°, Doğubayazıt yaz öğlesi hedefi 64,8–73,8° (aşağıda). araclar/yuzey/gok-adaylari.ts Poly Haven\'daki 59 Pure Sky HDRI\'sini taradı (uzak koşu 48738687571): güneşi 50°\'nin üstünde olanlar qwantani_night (84,2°, gece/ay), kloppenheim_05 (74,5°), mud_road (61,7°, kapalı), qwantani_moon_noon (60,6°, açık), kloppenheim_03 (58,6°, bulutlu), pizzo_pernice (53,1°, açık), farm_field (51,1°, bulutlu), qwantani_noon (49,8°). Hedefe en yakın ve gökü büyük ölçüde açık olan kloppenheim_05_puresky seçildi.',
      alternatif: { ad: 'qwantani_moon_noon_puresky', gunesDerece: 60.64, not: 'bulutsuz ama güneşi Ağustos öğlesinden 4°, Temmuz öğlesinden 11° alçak' },
    },
    dosyalar: dosyaKaydi,
    gunessiz: {
      dosyalar: gunessiz,
      maskeAciDerece: maske.aciDerece,
      halkaOranlari: maske.halkalar,
      taban: maske.taban,
      tanim: 'güneşten açısal uzaklığı maskeAciDerece + 3°\'den küçük pikseller güneş çevresindeki kenar halkasından kutupsal dolguyla değiştirilir, son 3° özgünle karışır (araclar/yuzey/gok.ts gunesiSil); maske açısı: taban = güneşten 15–20° halkasının medyan parlaklığı; 0,5°\'lik halkalarda en büyük parlaklığın tabanın 2 katını son kez aştığı halka + 1° (2–15°)',
      kullanim: 'Öneri (karar P1\'de): arka plan ve ortam ışığı (PMREM) için güneşsiz sürüm, doğrudan ışık için SunLight (hedef yönde). Böylece güneş iki kez sayılmaz, HDRI\'deki lens ışınları görünmez; gökte güneş diski isteniyorsa SunLight yönünde ayrıca çizilir. Özgün (güneşli) dosya arka planda kullanılırsa güneşi 74,5°\'de, SunLight\'ın Temmuz öğlesi yönüne 2,4° yakın (azimut backgroundRotation ile).',
    },
    gunes: {
      yukseklikDerece: g2.diskMerkezi.yukseklikDerece,
      azimutDerece: g2.diskMerkezi.azimutDerece,
      yonThree: g2.diskMerkezi.yonThree,
      kaynak: '2k HDRI, en parlak pikselin çevresinde (en parlak değerin yarısını aşan pikseller) parlaklık ağırlıklı merkez',
      cozunurlukler: gunes,
      cerceve: 'eşdikdörtgen; u = (x + 0,5)/W, v = (y + 0,5)/H; yükseklik = 90° − 180°·v; three.js r187 equirectUv: φ = (u − 0,5)·2π, d = (cos yük·cos φ, sin yük, cos yük·sin φ); azimut yerel çerçevede (−z kuzey, +x doğu) saat yönünde, döndürülmemiş HDRI için',
    },
    hedef: {
      aciklama: 'Doğubayazıt yaz öğlesi için hedef güneş yönü [hesap]: NOAA sapma açısı yaklaşığıyla yerel güneş öğlesi yüksekliği; öğle azimutu coğrafi 180°, ızgara azimutu 180° − γ (γ: meridyen yakınsaması, ortak/utm.ts).',
      yer: { ad: 'İshak Paşa Sarayı', enlem: sarayEnlem, boylam: sarayBoylam },
      meridyenYakinsamasiDerece: yuvarla3(gamma),
      ogleIzgaraAzimutuDerece: yuvarla3(180 - gamma),
      ogleYuksekligiDerece: {
        '15 Haziran': yuvarla3(ogleGunesYuksekligi(sarayEnlem, 166)),
        '15 Temmuz': yuvarla3(ogleGunesYuksekligi(sarayEnlem, 196)),
        '15 Ağustos': yuvarla3(ogleGunesYuksekligi(sarayEnlem, 227)),
      },
      hdriFarkiDerece: { '15 Haziran': yuvarla3(g2.diskMerkezi.yukseklikDerece - ogleGunesYuksekligi(sarayEnlem, 166)), '15 Temmuz': yuvarla3(g2.diskMerkezi.yukseklikDerece - ogleGunesYuksekligi(sarayEnlem, 196)), '15 Ağustos': yuvarla3(g2.diskMerkezi.yukseklikDerece - ogleGunesYuksekligi(sarayEnlem, 227)) },
    },
  };
  return { json, girdiler, yeniSabitler };
}

/** ciktilar/yuzey/gok-onizleme.png: özgün ve güneşsiz (1k, aynı pozlama), 2k'de güneş çevresi yakın plan */
async function gokOnizlemesi(asil: Record<string, HdrGoruntusu>, silinmis: Record<string, HdrGoruntusu>, gunes: readonly number[], aci: number): Promise<void> {
  const a1 = hdrOnizleme(asil['1k']);
  const s1 = hdrOnizleme(silinmis['1k'], a1.pozlama);
  const W = asil['1k'].genislik, H = asil['1k'].yukseklik;
  // 2k yakın plan: güneş merkezli 480 × 240 piksel
  const g2 = asil['2k'];
  const u = (Math.atan2(gunes[2], gunes[0]) / (2 * Math.PI) + 0.5) * g2.genislik;
  const v = (1 - (Math.asin(gunes[1]) / Math.PI + 0.5)) * g2.yukseklik;
  const kes = (g: HdrGoruntusu) => {
    const kw = 480, kh = 240;
    const x0 = Math.round(u - kw / 2), y0 = Math.max(0, Math.min(g.yukseklik - kh, Math.round(v - kh / 2)));
    const veri = new Float32Array(kw * kh * 3);
    for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) {
      const xx = (((x0 + x) % g.genislik) + g.genislik) % g.genislik;
      for (let k = 0; k < 3; k++) veri[(x + y * kw) * 3 + k] = g.veri[(xx + (y0 + y) * g.genislik) * 3 + k];
    }
    return { genislik: kw, yukseklik: kh, veri };
  };
  const a2 = hdrOnizleme(kes(g2), a1.pozlama);
  const s2 = hdrOnizleme(kes(silinmis['2k']), a1.pozlama);
  await panoYaz(path.join(YUZEY_CIKTI, 'gok-onizleme.png'), [
    { rgb: a1.rgb, w: W, h: H, baslik: `${HDRI} 1k (özgün)` },
    { rgb: s1.rgb, w: W, h: H, baslik: `güneşsiz 1k (maske ${aci}°)` },
    { rgb: a2.rgb, w: 480, h: 240, baslik: '2k, güneş çevresi (özgün)' },
    { rgb: s2.rgb, w: 480, h: 240, baslik: '2k, güneş çevresi (güneşsiz)' },
  ], 2, 'Gök: önizleme pozlaması gök medyanına göre, Reinhard, sRGB (ikisi aynı pozlamayla)');
}

function yuvarla3(x: number): number { return Math.round(x * 1000) / 1000; }
function yuvarla5(x: number): number { return Math.round(x * 100000) / 100000; }
