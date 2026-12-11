// "Oynanabilir alanın sınırı" yazısı (MIMARI.md §6.8). P6. Kurgu metni yok; yalnız durum.

export const SINIR_METNI = 'Oynanabilir alanın sınırı';

export interface SinirYazisi {
  goster(evet: boolean): void;
  readonly gorunur: boolean;
  birak(): void;
}

export function sinirYazisiKur(kok: HTMLElement): SinirYazisi {
  const p = document.createElement('p');
  p.className = 'sinir-yazisi';
  p.setAttribute('role', 'status');
  p.textContent = SINIR_METNI;
  p.hidden = true;
  kok.append(p);
  return {
    goster(evet) {
      // Yalnız değişince DOM'a dokunulur (her kare çağrılır)
      if (p.hidden === evet) p.hidden = !evet;
    },
    get gorunur() {
      return !p.hidden;
    },
    birak() {
      p.remove();
    },
  };
}
