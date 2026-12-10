// S0 saplaması → P6. Kayıt servisi (MIMARI.md §6.8).
//
// Saplama: her şey bellekte; sayfa yenilenince kaybolur. localStorage'a hiç dokunmaz. P6,
// YerelKayitDeposu ile yalnız 'agri-dunya-1'i okuyup yazar; 'agri-kayit-1'e (2B) asla dokunmaz.

import type { DunyaKaydi } from '../../../../ortak/sozlesme.ts';
import type { KayitServisi } from '../cekirdek/arayuzler.ts';

export function kayitKur(): KayitServisi {
  let dunya: Omit<DunyaKaydi, 'ziyaretler'> | null = null;
  const ziyaretler: Record<string, string> = {};
  return {
    dunyaOku(bolge) {
      return dunya && dunya.bolge === bolge ? { ...dunya, ziyaretler: { ...ziyaretler } } : null;
    },
    dunyaYaz(k) {
      dunya = { ...k, konum: { ...k.konum } };
    },
    ziyaretler: () => ziyaretler,
    ziyaretEt(yerId) {
      if (!(yerId in ziyaretler)) ziyaretler[yerId] = new Date().toISOString();
    },
    bosalt: async () => {},
  };
}
