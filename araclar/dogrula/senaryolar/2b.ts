// 2B gerilemesi (MIMARI.md §10.2): taşımadan önce alınan taban görüntüleriyle piksel farkı 0 olmalı.
//   npm run senaryo -- 2b               (Vite geliştirme sunucusu)
//   npm run senaryo -- 2b --kok http://127.0.0.1:3000/   (npm start ile dist/)

import path from 'node:path';
import { karsilastir } from '../karsilastir.ts';
import { TABAN } from '../../yollar.ts';
import type { SenaryoBaglami } from '../tipler.ts';

const SAYFALAR = [
  { ad: 'atla', url: '?atla' },
  { ad: 'ilce-dogubayazit', url: '?atla&ilce=dogubayazit' },
  { ad: 'sahne-ishak-pasa-sarayi', url: '?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi' },
];

export async function calistir(b: SenaryoBaglami): Promise<void> {
  const sonuclar: Record<string, number> = {};
  for (const s of SAYFALAR) {
    await b.ac(s.url, { bekle: 'yukleme' });
    const yol = await b.goruntu(`2b-${s.ad}`);
    const f = await karsilastir(path.join(TABAN, `2b-${s.ad}.png`), yol, path.join(b.cikti, `fark-${s.ad}.png`));
    sonuclar[s.ad] = f.farkliPiksel;
  }
  b.rapor('farkliPiksel', sonuclar);
  for (const [ad, fark] of Object.entries(sonuclar)) b.kanit(fark === 0, `${ad}: ${fark} piksel farklı`);
}
