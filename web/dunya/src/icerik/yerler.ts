// Yer bilgileri (icerik/yerler.json) çalışma zamanında. P6.
// JSON metin olarak paketlenir (?raw; ağ isteği yok) ve yüklenirken doğrulanır. Geçersiz satır gösterilmez;
// hata konsola uyarı olarak yazılır (Node testi yerler.test.ts aynı denetimi CI'da zorunlu tutar).

import ham from './yerler.json?raw';
import type { YerBilgisiTanimi } from '../../../../ortak/sozlesme.ts';
import { yerleriDogrula } from './yerDogrula.ts';

function yukle(): Readonly<Record<string, YerBilgisiTanimi>> {
  let x: unknown;
  try {
    x = JSON.parse(ham);
  } catch (h) {
    console.warn('yerler.json çözülemedi:', h);
    return {};
  }
  const { yerler, hatalar } = yerleriDogrula(x);
  if (hatalar.length) console.warn(`yerler.json: ${hatalar.join('; ')}`);
  return yerler;
}

export const YERLER = yukle();
