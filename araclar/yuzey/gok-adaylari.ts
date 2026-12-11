// Gök seçimi için aday taraması: Poly Haven'daki bütün "Pure Sky" HDRI'lerinin (gökyüzü yalnız, yer yok) 1k .hdr'ını
// indirir, güneşi en parlak pikselden bulur (gok.ts gunesBul) ve yüksekliğe göre sıralar. Üretime girmez; seçim
// gok.ts HDRI sabitinde, gerekçe gok.json 'secim' alanında.
//   node araclar/yuzey/gok-adaylari.ts            → ciktilar/yuzey/gok-adaylari.json ve gok-adaylari.png
//
// Hedef (gok.json 'hedef'): Doğubayazıt yaz öğlesi güneş yüksekliği 64,8–73,8°. Pano, en yüksek güneşli adayları
// basit ton eşlemeyle (pozlama gök medyanına göre, Reinhard, sRGB) gösterir: gökte bulut var mı, gözle bakılır.
// İndirilen dosyalar güvenilmez veridir: yalnız RGBE çözücüyle ayrıştırılır.

import fs from 'node:fs';
import path from 'node:path';
import { ONBELLEK } from '../yollar.ts';
import { jsonYaz, kaynaklariOku, YUZEY_CIKTI } from './arac.ts';
import { gunesBul, hdrCoz, parlaklik, uvYonu, type HdrGoruntusu } from './gok.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';
import { boyutla, panoYaz } from './onizleme.ts';

const k = kaynaklariOku();
const api = k.polyhaven.api;
const kok = path.join(ONBELLEK, k.polyhaven.onbellek);
const liste = await jsonGetir<Record<string, { name: string; tags?: string[]; date_taken?: number }>>(`${api}/assets?t=hdris`, path.join(kok, 'api', 'hdris.json'));
const adlar = Object.keys(liste).filter((a) => a.endsWith('_puresky')).sort();
console.log(`${adlar.length} pure sky HDRI`);

/** Gökyüzü önizlemesi: gök (yükseklik > 5°) parlaklık medyanı 0,18'e pozlanır, Reinhard, sRGB */
function onizleme(g: Readonly<HdrGoruntusu>): Uint8Array {
  const L: number[] = [];
  for (let y = 0; y < Math.floor(g.yukseklik * 0.47); y += 2) {
    for (let x = 0; x < g.genislik; x += 4) {
      const i = (x + y * g.genislik) * 3;
      L.push(parlaklik(g.veri[i], g.veri[i + 1], g.veri[i + 2]));
    }
  }
  L.sort((a, b) => a - b);
  const pozlama = 0.18 / Math.max(1e-6, L[Math.floor(L.length / 2)]);
  const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const c = new Uint8Array(g.genislik * g.yukseklik * 3);
  for (let i = 0; i < c.length; i++) {
    const v = g.veri[i] * pozlama;
    c[i] = Math.round(255 * Math.min(1, srgb(v / (1 + v))));
  }
  return c;
}

const sonuc: { ad: string; yukseklikDerece: number; azimutDerece: number; tepeParlaklik: number; gokMedyani: number; diskPiksel: number }[] = [];
const goruntuler = new Map<string, Uint8Array>();
for (const ad of adlar) {
  try {
    const d = await jsonGetir<{ hdri: Record<string, Record<string, { url: string; md5: string; size: number }>> }>(`${api}/files/${ad}`, path.join(kok, 'api', `${ad}.files.json`));
    const f = d.hdri['1k']?.hdr;
    if (!f) continue;
    const yol = path.join(kok, 'adaylar', path.basename(new URL(f.url).pathname));
    await dosyaIndir(f.url, yol, { bayt: f.size, md5: f.md5 });
    const g = hdrCoz(new Uint8Array(fs.readFileSync(yol)));
    const gb = gunesBul(g);
    const m = uvYonu((gb.merkezX + 0.5) / g.genislik, (gb.merkezY + 0.5) / g.yukseklik);
    const ust: number[] = [];
    for (let i = 0; i < g.genislik * Math.floor(g.yukseklik * 0.47); i += 7) ust.push(parlaklik(g.veri[i * 3], g.veri[i * 3 + 1], g.veri[i * 3 + 2]));
    ust.sort((a, b) => a - b);
    const r = { ad, yukseklikDerece: Math.round(m.yukseklikDerece * 100) / 100, azimutDerece: Math.round(m.azimutDerece * 100) / 100, tepeParlaklik: Math.round(gb.parlaklik), gokMedyani: Math.round(ust[Math.floor(ust.length / 2)] * 1000) / 1000, diskPiksel: gb.diskPiksel };
    sonuc.push(r);
    if (r.yukseklikDerece >= 50) goruntuler.set(ad, onizleme(g));
    console.log(`${ad}: güneş ${r.yukseklikDerece}°, tepe ${r.tepeParlaklik}, gök medyanı ${r.gokMedyani}`);
    fs.rmSync(yol);
  } catch (h) {
    console.log(`${ad}: atlandı (${(h as Error).message})`);
  }
}
sonuc.sort((a, b) => b.yukseklikDerece - a.yukseklikDerece);
jsonYaz(path.join(YUZEY_CIKTI, 'gok-adaylari.json'), { tarih: new Date().toISOString().slice(0, 10), hedefDerece: [64.8, 73.8], adaylar: sonuc });
const panolar = [];
for (const r of sonuc.filter((x) => goruntuler.has(x.ad)).slice(0, 16)) {
  const rgb = goruntuler.get(r.ad)!;
  panolar.push({ rgb: await boyutla(rgb, 1024, 512, 512, 256), w: 512, h: 256, baslik: `${r.ad}: güneş ${r.yukseklikDerece}°` });
}
if (panolar.length) await panoYaz(path.join(YUZEY_CIKTI, 'gok-adaylari.png'), panolar, 2, 'Poly Haven Pure Sky adayları (güneş ≥ 50°, yüksekliğe göre; hedef 64,8–73,8°)');
console.log(`yazıldı: ciktilar/yuzey/gok-adaylari.json (${sonuc.length}), gok-adaylari.png (${panolar.length})`);
