// Betikli ölçüm yürüyüşü (?olcum; MIMARI.md §6.9, §10.4). P1.
//
// Oyuncu yolun ilk noktasına ışınlanır, sonra bolge.olcumYolu boyunca hızlı koşar (girdi: ileri + hızlı koş;
// hareket yönü sıradaki noktaya; karo akışını da zorlasın diye en hızlı kip). Kamera
// yürüme yönüne yumuşakça döner. Bir noktaya 3 s'lik kare boyunca yaklaşılamazsa (yapı, dik yamaç) oyuncu
// o noktaya ışınlanır; böylece ölçüm takılmaz. Yol bitince başa döner. Ağ ve arazi yüklemesi, fizik,
// animasyon ve çizim gerçek oyundaki gibi çalışır; ölçülen budur.

import { azimut, yonuIndirge } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { AraziSistemi } from './arayuzler.ts';

/** Noktaya bu kadar yaklaşınca sıradakine geçilir (m) */
const VARIS_M = 2;
/** Bu kadar kare ilerleme olmazsa ışınla (test kipinde 60 kare = 1 s) */
const TAKILMA_KARE = 180;
/** Kamera dönüş hızı sınırı (radyan / kare) */
const KAMERA_DONUS = 0.05;

export interface OlcumYuruyusu {
  /** Bu karenin girdisi; yon bu çağrıda güncellenir */
  girdi(konum: Readonly<UtmNokta>, kameraYonu: number): Readonly<GirdiDurumu>;
  /** Hareket yönü (ızgara kuzeyinden saat yönünde) */
  readonly yon: number;
  durum(): { hedef: number; tur: number; isinlama: number };
}

export function olcumYuruyusuKur(
  yol: readonly UtmNokta[], arazi: Pick<AraziSistemi, 'yukseklik'>, isinla: (p: UtmNokta, yon: number) => void,
): OlcumYuruyusu {
  if (yol.length < 2) throw new Error('olcumYolu en az iki nokta olmalı');
  const g: GirdiDurumu = {
    ileri: 1, sag: 0, kos: true, hizliKos: true, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
  };
  let hedef = 1;
  let tur = 0;
  let isinlama = 0;
  let yon = azimut(yol[0], yol[1]);
  let enYakin = Infinity;
  let ilerlemesiz = 0;
  isinla({ ...yol[0], h: arazi.yukseklik(yol[0].e, yol[0].n) ?? yol[0].h }, yon);

  function ilerle(): void {
    hedef++;
    if (hedef >= yol.length) {
      hedef = 1;
      tur++;
    }
    enYakin = Infinity;
    ilerlemesiz = 0;
  }

  return {
    girdi(konum, kameraYonu) {
      let h = yol[hedef];
      let mesafe = Math.hypot(h.e - konum.e, h.n - konum.n);
      if (mesafe < VARIS_M) {
        ilerle();
        h = yol[hedef];
        mesafe = Math.hypot(h.e - konum.e, h.n - konum.n);
      }
      if (mesafe < enYakin - 0.25) {
        enYakin = mesafe;
        ilerlemesiz = 0;
      } else if (++ilerlemesiz > TAKILMA_KARE) {
        isinla({ e: h.e, n: h.n, h: arazi.yukseklik(h.e, h.n) ?? h.h }, yon);
        isinlama++;
        ilerle();
        h = yol[hedef];
      }
      yon = azimut(konum, h);
      // Kamerayı yürüme yönüne yaklaştır: fark [−π, π)
      const fark = yonuIndirge(yon - kameraYonu + Math.PI) - Math.PI;
      g.kameraDx = Math.max(-KAMERA_DONUS, Math.min(KAMERA_DONUS, fark));
      return g;
    },
    get yon() {
      return yon;
    },
    durum: () => ({ hedef, tur, isinlama }),
  };
}
