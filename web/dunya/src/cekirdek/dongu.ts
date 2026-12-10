// S0 saplaması → P1. Duraklatma denetimi (MIMARI.md §6.2, §6.10).
// Nedenlerden herhangi biri etkinse çizim tamamen durur; son kare ekranda kalır.
// 'gizli' visibilitychange ile kendiliğinden yönetilir.

import type { DonguDenetimi, DuraklamaNedeni } from './arayuzler.ts';

export function donguDenetimiKur(): DonguDenetimi & { birak(): void } {
  const nedenler = new Set<DuraklamaNedeni>();
  const gorunurluk = () => {
    if (document.hidden) nedenler.add('gizli');
    else nedenler.delete('gizli');
  };
  document.addEventListener('visibilitychange', gorunurluk);
  gorunurluk();
  return {
    duraklat: (n) => void nedenler.add(n),
    surdur: (n) => void nedenler.delete(n),
    get durakli() {
      return nedenler.size > 0;
    },
    birak: () => document.removeEventListener('visibilitychange', gorunurluk),
  };
}
