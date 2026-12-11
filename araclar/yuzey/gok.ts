// Gök (MIMARI.md §5.5 adım 5): Poly Haven 'qwantani_noon_puresky' 1k ve 2k .hdr (CC0), olduğu gibi kopyalanır.
// Güneşin yönü HDRI'nin en parlak pikselinden çıkarılır (Radiance RGBE çözülür; HDRI kırpılmamış, güneş diski en
// parlak bölgedir) ve gok/gok.json'a yazılır.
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
import { dosyaYaz, gunluk, KATMAN_KLASORU, type Kaynaklar } from './arac.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';

export const HDRI = 'qwantani_noon_puresky';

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

export async function gokUret(k: Kaynaklar) {
  const api = k.polyhaven.api;
  const dosyalar = await jsonGetir<ApiDosyalari>(`${api}/files/${HDRI}`, path.join(ONBELLEK, k.polyhaven.onbellek, 'api', `${HDRI}.files.json`));
  const girdiler: { url: string; sha256: string; lisans: string }[] = [];
  const yeniSabitler: Record<string, { url: string; bayt: number; sha256: string }> = {};
  const dosyaKaydi: Record<string, unknown> = {};
  let gunes: Record<string, unknown> = {};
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
    const gb = gunesBul(g);
    const enParlak = uvYonu((gb.x + 0.5) / g.genislik, (gb.y + 0.5) / g.yukseklik);
    const merkez = uvYonu((gb.merkezX + 0.5) / g.genislik, (gb.merkezY + 0.5) / g.yukseklik);
    dosyaKaydi[r] = { dosya: ad, bayt: s.bayt, sha256: s.sha256, boyut: [g.genislik, g.yukseklik], kaynak: { url: f.url, md5: f.md5 } };
    gunes[r] = {
      kaynakPiksel: { x: gb.x, y: gb.y, parlaklik: Math.round(gb.parlaklik) },
      enParlak: { yukseklikDerece: yuvarla3(enParlak.yukseklikDerece), azimutDerece: yuvarla3(enParlak.azimutDerece), yonThree: enParlak.yonThree.map(yuvarla5) },
      diskMerkezi: { x: yuvarla3(gb.merkezX), y: yuvarla3(gb.merkezY), piksel: gb.diskPiksel, yukseklikDerece: yuvarla3(merkez.yukseklikDerece), azimutDerece: yuvarla3(merkez.azimutDerece), yonThree: merkez.yonThree.map(yuvarla5) },
    };
    gunluk(`gök ${r}: en parlak piksel (${gb.x}, ${gb.y}) → yükseklik ${enParlak.yukseklikDerece.toFixed(2)}°, azimut (HDRI çerçevesi) ${enParlak.azimutDerece.toFixed(2)}°`);
  }
  const g2 = gunes['2k'] as { diskMerkezi: { yukseklikDerece: number; azimutDerece: number; yonThree: number[] } };
  // saray (MIMARI.md §4.3): 39,520380 K / 44,129098 D
  const sarayEnlem = 39.52038, sarayBoylam = 44.129098;
  const gamma = (meridyenYakinsamasi(sarayEnlem, sarayBoylam) * 180) / Math.PI;
  const json = {
    surum: 1,
    aciklama: 'Gök: HDRI dosyaları ve güneşin HDRI içindeki yönü (MIMARI.md §5.5 adım 5, §6.6). Çerçeve ve formüller araclar/yuzey/gok.ts başındaki yorumda.',
    hdri: { ad: HDRI, sayfa: `https://polyhaven.com/a/${HDRI}`, lisans: k.polyhaven.lisans, not: 'HDRI Güney Afrika\'da (Qwantani) çekildi; Ağrı\'ya ait değil. Pus ve sis rengi sahnede ayarlanır.' },
    dosyalar: dosyaKaydi,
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
      not: 'HDRI\'deki güneş yüksekliği bu değerlerden farklıysa SunLight hedef yükseklikte, HDRI ortam ışığı olarak kullanılabilir (karar P1\'de).',
    },
  };
  return { json, girdiler, yeniSabitler };
}

function yuvarla3(x: number): number { return Math.round(x * 1000) / 1000; }
function yuvarla5(x: number): number { return Math.round(x * 100000) / 100000; }
