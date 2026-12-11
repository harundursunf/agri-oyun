// Üretilen yükseklik karolarından gölgeli kabartma önizlemeleri (yalnız inceleme için; oyunda kullanılmaz).
//   node araclar/arazi/onizleme.ts [--cikti <klasör>]
// Çıktı: ciktilar/arazi/onizleme/{saray,yakin-z5,ufuk-z3}.png
//   saray:    sarayın çevresi, z=8 (yoksa z=5) bikübik; platform (sarı), saray yolu (mavi), tetik (yeşil),
//             başlangıç (mor nokta) ve ölçüm yolu (mor kesikli); 2 m'lik eş yükselti
//   yakin-z5: yakın kutunun tamamı, z=5; 50 m'lik eş yükselti
//   ufuk-z3:  ufuk kutusunun tamamı, z=3; 100 m'lik eş yükselti

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { BolgeTanimi } from '../../ortak/sozlesme.ts';
import { utmye } from '../../ortak/utm.ts';
import { CIKTILAR, DUNYA_V1 } from '../yollar.ts';
import { argumanlar } from './arac.ts';
import { katmaniOku, type KaroKumesi } from './karolar.ts';

interface Gorunum {
  ad: string;
  merkezE: number;
  merkezN: number;
  yariM: number;
  pikselM: number;
  esYukseltiM: number;
  yukseklik: (e: number, n: number) => number | null;
  katmanlar: boolean;
}

/** Yükseklik renk rampası (m → RGB, 0–1): ova yeşilimsi kahve, yamaç açık kahve, zirve beyaz */
function renk(h: number): [number, number, number] {
  const duraklar: [number, [number, number, number]][] = [
    [800, [0.55, 0.6, 0.45]], [1600, [0.7, 0.66, 0.5]], [2200, [0.66, 0.55, 0.42]], [3200, [0.55, 0.47, 0.4]], [4200, [0.75, 0.73, 0.72]], [5200, [0.97, 0.97, 0.98]],
  ];
  if (h <= duraklar[0][0]) return duraklar[0][1];
  for (let k = 1; k < duraklar.length; k++) {
    if (h <= duraklar[k][0]) {
      const t = (h - duraklar[k - 1][0]) / (duraklar[k][0] - duraklar[k - 1][0]);
      const a = duraklar[k - 1][1], b = duraklar[k][1];
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
    }
  }
  return duraklar[duraklar.length - 1][1];
}

async function ciz(g: Gorunum, bolge: BolgeTanimi | null, geo: { features: { geometry: { type: string; coordinates: number[][] | number[][][] } }[] } | null, dosya: string): Promise<void> {
  const W = Math.round((2 * g.yariM) / g.pikselM);
  const H = new Float64Array(W * W).fill(NaN);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const v = g.yukseklik(g.merkezE - g.yariM + (x + 0.5) * g.pikselM, g.merkezN + g.yariM - (y + 0.5) * g.pikselM);
      if (v !== null) H[x + y * W] = v;
    }
  }
  const img = Buffer.alloc(W * W * 3);
  // Güneş kuzeybatıdan, 45° (kartografik gelenek)
  const az = (315 * Math.PI) / 180, el = (45 * Math.PI) / 180;
  const L = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const o = (x + y * W) * 3;
      const h = H[x + y * W];
      if (Number.isNaN(h)) continue;
      const hx0 = H[Math.max(0, x - 1) + y * W], hx1 = H[Math.min(W - 1, x + 1) + y * W];
      const hy0 = H[x + Math.max(0, y - 1) * W], hy1 = H[x + Math.min(W - 1, y + 1) * W];
      const dzdx = ((Number.isNaN(hx1) ? h : hx1) - (Number.isNaN(hx0) ? h : hx0)) / (2 * g.pikselM);
      const dzdy = ((Number.isNaN(hy0) ? h : hy0) - (Number.isNaN(hy1) ? h : hy1)) / (2 * g.pikselM);
      const nl = Math.hypot(dzdx, dzdy, 1);
      const s = Math.max(0, (-dzdx * L[0] - dzdy * L[1] + L[2]) / nl);
      const c = Math.floor(h / g.esYukseltiM);
      const es = (!Number.isNaN(hx1) && Math.floor(hx1 / g.esYukseltiM) !== c) || (!Number.isNaN(hy1) && Math.floor(hy1 / g.esYukseltiM) !== c);
      const k = (0.3 + 0.7 * s) * (es ? 0.75 : 1);
      const [r, gg, b] = renk(h);
      img[o] = Math.min(255, Math.round(255 * r * k));
      img[o + 1] = Math.min(255, Math.round(255 * gg * k));
      img[o + 2] = Math.min(255, Math.round(255 * b * k));
    }
  }
  const pix = (e: number, n: number) => [(e - (g.merkezE - g.yariM)) / g.pikselM, (g.merkezN + g.yariM - n) / g.pikselM];
  const svg: string[] = [];
  if (g.katmanlar && geo && bolge) {
    for (const f of geo.features) {
      const halkalar = (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][];
      for (const c of halkalar) {
        const pts = c.map(([lon, lat]) => { const u = utmye(lat, lon); return pix(u.e, u.n).map((q) => q.toFixed(1)).join(','); }).join(' ');
        svg.push(`<polyline points="${pts}" fill="none" stroke="${f.geometry.type === 'LineString' ? '#1f5fd6' : '#f2c200'}" stroke-width="2"/>`);
      }
    }
    const t = bolge.tetikler[0].alan;
    if (t.tur === 'daire') {
      const [tx, ty] = pix(t.e, t.n);
      svg.push(`<circle cx="${tx}" cy="${ty}" r="${t.yaricap / g.pikselM}" fill="none" stroke="#0a9b3c" stroke-width="2"/>`);
    }
    const yol = bolge.olcumYolu.map((q) => pix(q.e, q.n).map((z) => z.toFixed(1)).join(',')).join(' ');
    svg.push(`<polyline points="${yol}" fill="none" stroke="#b01ab0" stroke-width="1.5" stroke-dasharray="4,3"/>`);
    const [bx, by] = pix(bolge.baslangic.e, bolge.baslangic.n);
    svg.push(`<circle cx="${bx}" cy="${by}" r="5" fill="#b01ab0"/>`);
  }
  const ust = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}">${svg.join('')}</svg>`);
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  await sharp(img, { raw: { width: W, height: W, channels: 3 } }).composite([{ input: ust }]).png().toFile(dosya);
}

if (import.meta.main) {
  const arg = argumanlar();
  const kok = path.resolve(arg.deger('kaynak') ?? DUNYA_V1);
  const cikti = path.resolve(arg.deger('cikti') ?? path.join(CIKTILAR, 'arazi', 'onizleme'));
  const { kumeler } = katmaniOku(path.join(kok, 'yuks'));
  const bolge = JSON.parse(fs.readFileSync(path.join(kok, 'bolge', 'dogubayazit.json'), 'utf8')) as BolgeTanimi;
  const geoYolu = path.join(CIKTILAR, 'arazi', 'duzeltmeler-uygulanan.geojson');
  const geo = fs.existsSync(geoYolu) ? JSON.parse(fs.readFileSync(geoYolu, 'utf8')) : null;
  const z = (k: number) => kumeler.get(k) as KaroKumesi;
  const ince = (e: number, n: number) => kumeler.get(8)?.bikubik(e, n) ?? z(5).bikubik(e, n);
  const yapi = bolge.yapilar[0].konum;
  const gorunumler: Gorunum[] = [
    { ad: 'saray', merkezE: yapi.e - 250, merkezN: yapi.n - 150, yariM: 600, pikselM: 1.5, esYukseltiM: 2, yukseklik: ince, katmanlar: true },
    { ad: 'yakin-z5', merkezE: 435_680, merkezN: 4_380_560, yariM: 38_400, pikselM: 60, esYukseltiM: 50, yukseklik: (e, n) => z(5).bikubik(e, n), katmanlar: false },
    { ad: 'ufuk-z3', merkezE: 420_320, merkezN: 4_372_880, yariM: 61_440, pikselM: 120, esYukseltiM: 100, yukseklik: (e, n) => z(3).bikubik(e, n), katmanlar: false },
  ];
  for (const g of gorunumler) {
    const dosya = path.join(cikti, `${g.ad}.png`);
    await ciz(g, bolge, geo, dosya);
    console.log(dosya);
  }
}
