// Yer bilgisi verisinin (icerik/yerler.json) doğrulaması (MIMARI.md §6.8). P6.
// Hem çalışma zamanı (yerler.ts) hem Node testi kullanır. Saf kod: three ve DOM kullanmaz.
//
// Kurallar:
//   - kök: yer kimliği → YerBilgisiTanimi; anahtar = id,
//   - ad dolu; 2–4 bilgi satırı; her satırda metin, kaynak (https adresi) ve kaynakAdi dolu,
//   - tanıtım dili yok (TASARIM.md kaçınılacaklar: "eşsiz", "büyülü" …),
//   - kaynaklar arasında çelişen bilgiler yazılmaz: saray için bitiş yılı (1784/1785), oda sayısı (366/116)
//     ve alan (5.750/7.600 m²) metinde geçemez (MIMARI.md §6.8).

import type { YerBilgisiTanimi } from '../../../../ortak/sozlesme.ts';

export const BILGI_SATIRI = { enAz: 2, enCok: 4 } as const;

/** Tanıtım dili (küçük harfle aranır) */
export const TANITIM_SOZCUKLERI = ['eşsiz', 'büyülü', 'muhteşem', 'harika', 'büyüleyici', 'nefes kesen', 'keşfet', 'mutlaka'] as const;

/** Kaynaklar arasında çelişen sayılar (MIMARI.md §6.8); metinde hiç geçmez */
export const CELISKILI_SAYILAR = ['1784', '1785', '366', '116', '5.750', '5750', '7.600', '7600'] as const;

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const doluMetin = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;

export interface YerDogrulama {
  yerler: Record<string, YerBilgisiTanimi>;
  hatalar: string[];
}

export function yerleriDogrula(x: unknown): YerDogrulama {
  const hatalar: string[] = [];
  const yerler: Record<string, YerBilgisiTanimi> = {};
  if (!nesneMi(x)) return { yerler, hatalar: ['kök bir nesne olmalı (yer kimliği → tanım)'] };
  for (const [anahtar, y] of Object.entries(x)) {
    const h = (ileti: string) => hatalar.push(`${anahtar}: ${ileti}`);
    if (!nesneMi(y)) {
      h('tanım nesne değil');
      continue;
    }
    if (y.id !== anahtar) h(`id (${String(y.id)}) anahtarla aynı olmalı`);
    if (!doluMetin(y.ad)) h('ad boş');
    if (!Array.isArray(y.bilgiler)) {
      h('bilgiler dizi değil');
      continue;
    }
    if (y.bilgiler.length < BILGI_SATIRI.enAz || y.bilgiler.length > BILGI_SATIRI.enCok) {
      h(`${BILGI_SATIRI.enAz}–${BILGI_SATIRI.enCok} bilgi satırı olmalı (${y.bilgiler.length})`);
    }
    const bilgiler: YerBilgisiTanimi['bilgiler'] = [];
    y.bilgiler.forEach((b: unknown, i: number) => {
      const hs = (ileti: string) => h(`bilgiler[${i}]: ${ileti}`);
      if (!nesneMi(b)) return hs('nesne değil');
      if (!doluMetin(b.metin)) hs('metin boş');
      if (!doluMetin(b.kaynak)) hs('kaynak boş');
      else if (!/^https:\/\/[^\s/]+\.[^\s/]+\/\S*$/.test(b.kaynak)) hs(`kaynak https adresi olmalı: ${b.kaynak}`);
      if (!doluMetin(b.kaynakAdi)) hs('kaynakAdi boş');
      if (doluMetin(b.metin)) {
        const kucuk = b.metin.toLocaleLowerCase('tr');
        for (const s of TANITIM_SOZCUKLERI) if (kucuk.includes(s)) hs(`tanıtım dili: "${s}"`);
        for (const s of CELISKILI_SAYILAR) if (b.metin.includes(s)) hs(`kaynaklar arasında çelişen sayı: ${s}`);
      }
      if (doluMetin(b.metin) && doluMetin(b.kaynak) && doluMetin(b.kaynakAdi)) {
        bilgiler.push({ metin: b.metin.trim(), kaynak: b.kaynak.trim(), kaynakAdi: b.kaynakAdi.trim() });
      }
    });
    if (doluMetin(y.ad)) yerler[anahtar] = { id: anahtar, ad: y.ad.trim(), bilgiler };
  }
  return { yerler, hatalar };
}
