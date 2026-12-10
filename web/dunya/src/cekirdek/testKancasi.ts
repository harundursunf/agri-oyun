// S0 saplaması → P1. Test kancası (MIMARI.md §6.9). Yalnız ?test ile kurulur.
// Hazır olma sözleşmesi: <html data-durum="hazir">. Sayfa başlığı kullanılmaz (kullanıcıya görünür).

import type { TestKancasi } from './arayuzler.ts';

type Islevler = Record<string, (...a: unknown[]) => unknown>;
type KareKaydi = Parameters<TestKancasi['kaydet']>[0];

declare global {
  interface Window { __agriTest?: Islevler }
}

export function testKancasiKur(): TestKancasi & { readonly son: KareKaydi | null } {
  const islevler: Islevler = {};
  window.__agriTest = islevler;
  let son: KareKaydi | null = null;
  const kancasi = {
    durum(d: 'yukleniyor' | 'hazir' | 'hata', ayrinti?: string) {
      const kok = document.documentElement;
      kok.dataset.durum = d;
      if (ayrinti) kok.dataset.durumAyrinti = ayrinti;
      else delete kok.dataset.durumAyrinti;
    },
    kaydet(o: KareKaydi) {
      son = o;
    },
    islevEkle(ad: string, f: (...a: unknown[]) => unknown) {
      islevler[ad] = f;
    },
    get son() {
      return son;
    },
  };
  kancasi.islevEkle('son', () => son);
  return kancasi;
}
