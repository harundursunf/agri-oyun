// Yol boyası (örtü A kanalı, z=7–8): "İshak Paşa Sarayı yolu" (OSM ref 04-28) şeridinin örnek hücresini kaplama oranı.
// Genişlik 8 m [tahmin: OSM'de width yok; P2'nin yol yatağıyla aynı]. Yolun saraya yakın ucu ana girişe (OSM node
// 14122206741) düz bir parçayla uzatılır: OSM'de yol girişin ≈ 44 m güneydoğusunda bitiyor (P2 de aynısını yapıyor).
// Köprüler de boyanır: köprünün altındaki zemin değil, yolun sürekliliği görünür (yatak düzeltmesi köprüleri atlar).

import fs from 'node:fs';
import { utmye } from '../../ortak/utm.ts';
import { kaynakYolu, type KaynakDosyasi } from './arac.ts';
import { SECIM, type OsmVerisi } from './osm-alt.ts';

export interface YolParcasi { ax: number; ay: number; bx: number; by: number }

export interface YolGeometrisi {
  parcalar: YolParcasi[];
  /** UTM sınır kutusu */
  eMin: number; eMax: number; nMin: number; nMax: number;
  wayler: number[];
  girisBaglantisiM: number;
}

/** OSM alt kümesinden yol parçaları (UTM) ve girişe bağlantı */
export function yolGeometrisi(osmKaynak: Readonly<KaynakDosyasi>): YolGeometrisi {
  const osm = JSON.parse(fs.readFileSync(kaynakYolu(osmKaynak), 'utf8')) as OsmVerisi;
  const parcalar: YolParcasi[] = [];
  const wayler: number[] = [];
  const noktalar: { e: number; n: number }[] = [];
  for (const el of osm.elements) {
    if (el.type !== 'way' || !el.geometry) continue;
    if (!Object.entries(SECIM.yol).every(([k, v]) => el.tags?.[k] === v)) continue;
    wayler.push(el.id);
    const p = el.geometry.map((g) => utmye(g.lat, g.lon));
    for (let i = 1; i < p.length; i++) parcalar.push({ ax: p[i - 1].e, ay: p[i - 1].n, bx: p[i].e, by: p[i].n });
    noktalar.push(p[0], p[p.length - 1]);
  }
  const giris = osm.elements.find((e) => e.type === 'node' && e.id === SECIM.giris);
  if (!giris || giris.lat === undefined || giris.lon === undefined) throw new Error('OSM: giriş düğümü yok');
  const g = utmye(giris.lat, giris.lon);
  // girişe en yakın way ucu
  let enYakin = noktalar[0];
  let d = Infinity;
  for (const q of noktalar) {
    const u = Math.hypot(q.e - g.e, q.n - g.n);
    if (u < d) { d = u; enYakin = q; }
  }
  parcalar.push({ ax: enYakin.e, ay: enYakin.n, bx: g.e, by: g.n });
  let eMin = Infinity, eMax = -Infinity, nMin = Infinity, nMax = -Infinity;
  for (const s of parcalar) {
    eMin = Math.min(eMin, s.ax, s.bx); eMax = Math.max(eMax, s.ax, s.bx);
    nMin = Math.min(nMin, s.ay, s.by); nMax = Math.max(nMax, s.ay, s.by);
  }
  return { parcalar, eMin, eMax, nMin, nMax, wayler, girisBaglantisiM: d };
}

/** Noktanın parçaya uzaklığının karesi */
export function parcaUzakligi2(s: Readonly<YolParcasi>, x: number, y: number): number {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((x - s.ax) * dx + (y - s.ay) * dy) / l2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const px = s.ax + t * dx - x;
  const py = s.ay + t * dy - y;
  return px * px + py * py;
}

/** Noktanın yola uzaklığı (m) */
export function yolUzakligi(y: Readonly<YolGeometrisi>, e: number, n: number): number {
  let d2 = Infinity;
  for (const s of y.parcalar) {
    const u = parcaUzakligi2(s, e, n);
    if (u < d2) d2 = u;
  }
  return Math.sqrt(d2);
}

/**
 * (e, n) merkezli, kenarı 'aralik' olan hücrenin yol şeridi (yarı genişlik 'yari') tarafından kaplanma oranı:
 * k × k alt örnekle. Hücre merkezi şeritten yeterince uzaksa 0 (hızlı yol).
 */
export function yolKaplamasi(y: Readonly<YolGeometrisi>, e: number, n: number, aralik: number, yari: number, k = 8): number {
  if (yolUzakligi(y, e, n) > yari + aralik * 0.7072) return 0;
  let ic = 0;
  for (let b = 0; b < k; b++) {
    for (let a = 0; a < k; a++) {
      const x = e + ((a + 0.5) / k - 0.5) * aralik;
      const q = n + ((b + 0.5) / k - 0.5) * aralik;
      if (yolUzakligi(y, x, q) <= yari) ic++;
    }
  }
  return ic / (k * k);
}
