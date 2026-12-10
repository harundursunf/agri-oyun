// S0 saplaması → P1. Kare bütçeli iş kuyruğu (MIMARI.md §6.2): geometri kurma, initTexture,
// yükseklik alanı ekleme gibi işler kareye yayılır. Yüksek öncelik önce çalışır.

import type { KareButcesi } from './arayuzler.ts';

interface Is { f: () => void; oncelik: number; sira: number }

export function kareButcesiKur(): KareButcesi & { readonly bekleyen: number } {
  const isler: Is[] = [];
  let sira = 0;
  return {
    ekle(f, oncelik = 0) {
      isler.push({ f, oncelik, sira: sira++ });
      isler.sort((a, b) => b.oncelik - a.oncelik || a.sira - b.sira);
    },
    calistir(butceMs) {
      const bas = performance.now();
      // En az bir iş her karede çalışır; yoksa büyük bir iş kuyruğu sonsuza dek tıkar
      while (isler.length > 0) {
        const is = isler.shift()!;
        is.f();
        if (performance.now() - bas >= butceMs) break;
      }
    },
    get bekleyen() {
      return isler.length;
    },
  };
}
