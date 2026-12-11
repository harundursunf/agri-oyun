// Doku seçimini gözle karşılaştırmak için: doku-secimi.json'daki seçilen ve alternatif varlıkların Poly Haven küçük
// resimleri tek panoda (ciktilar/yuzey/doku-adaylari.png). Üretime girmez.
//   node araclar/yuzey/doku-adaylari.ts

import path from 'node:path';
import { ONBELLEK } from '../yollar.ts';
import { DOKU_SECIMI, jsonOku, kaynaklariOku, YUZEY_CIKTI } from './arac.ts';
import type { DokuSecimi } from './doku.ts';
import { dosyaIndir, jsonGetir } from './indir.ts';
import { boyutla, panoYaz, rgbOku } from './onizleme.ts';

const k = kaynaklariOku();
const secim = jsonOku<DokuSecimi>(DOKU_SECIMI);
const panolar = [];
for (const kat of secim.katmanlar) {
  for (const [i, v] of [kat.varlik, ...(kat.alternatifler ?? []).map((a) => a.varlik)].entries()) {
    const bilgi = await jsonGetir<{ thumbnail_url: string; dimensions?: number[] }>(`${k.polyhaven.api}/info/${v}`, path.join(ONBELLEK, k.polyhaven.onbellek, 'api', `${v}.info.json`));
    const hedef = path.join(ONBELLEK, k.polyhaven.onbellek, 'kucuk', `${v}.webp`);
    await dosyaIndir(bilgi.thumbnail_url, hedef);
    const r = await rgbOku(hedef);
    const olcu = bilgi.dimensions ? `${(bilgi.dimensions[0] / 1000).toFixed(1)} m` : '?';
    panolar.push({ rgb: await boyutla(r.rgb, r.w, r.h, 256, 256), w: 256, h: 256, baslik: `${i === 0 ? '✓ ' : ''}${kat.ad}: ${v} (${olcu})` });
  }
}
await panoYaz(path.join(YUZEY_CIKTI, 'doku-adaylari.png'), panolar, 4, 'Detay doku adayları (✓ seçilen; Poly Haven küçük resimleri)');
console.log('yazıldı: ciktilar/yuzey/doku-adaylari.png');
