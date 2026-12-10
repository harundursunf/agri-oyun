// S0 saplaması → P1. Kalite kademesi seçimi (MIMARI.md §6.10):
// ?kalite= > kayıtlı seçim ('agri-ayarlar-1') > sezgi. Sezgi: pointer: coarse ya da deviceMemory ≤ 4 ise
// düşük, değilse orta. İlk 10 s'deki ölçüme göre düzeltme P1'in işi.

import { KADEMELER, KAYIT_ANAHTARI, type KademeAdi, type KaliteKademesi } from '../../../../ortak/sozlesme.ts';

function kademeAdiMi(s: unknown): s is KademeAdi {
  return s === 'dusuk' || s === 'orta' || s === 'yuksek';
}

export function kademeSec(param: string | null): KaliteKademesi {
  if (kademeAdiMi(param)) return KADEMELER[param];
  try {
    const ayar = JSON.parse(localStorage.getItem(KAYIT_ANAHTARI.ayarlar) ?? 'null') as { kalite?: unknown } | null;
    if (kademeAdiMi(ayar?.kalite)) return KADEMELER[ayar.kalite];
  } catch {
    // bozuk ayar: sezgiye düş
  }
  const bellek = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  return KADEMELER[dokunmatik || (bellek !== undefined && bellek <= 4) ? 'dusuk' : 'orta'];
}
