// Tetik alanları (MIMARI.md §6.8). P6.
//
// Daire ve çokgen tetikler; titremeyi önlemek için histerezis: girişte tanımdaki alan, etkin tetikten
// çıkışta TETIK_CIKIS_ORANI (1,2) katı. Daire: yarıçap × 1,2 (12 m'de girer, 14,4 m'ye kadar çıkmaz).
// Çokgen: alanı kadar dairenin eşdeğer yarıçapının %20'si kadar dışarı pay.
//
// Saf kod: three ve DOM kullanmaz.

import { TETIK_CIKIS_ORANI, type TetikTanimi, type UtmNokta } from '../../../../ortak/sozlesme.ts';
import { cokgenIcinde, sinirUzakligi, type Cokgen, type SinirNoktasi } from './cokgen.ts';

/** Çokgenin alanı (m², işaretsiz; ayakkabı bağı formülü) */
export function cokgenAlani(noktalar: Cokgen): number {
  let a = 0;
  for (let i = 0, j = noktalar.length - 1; i < noktalar.length; j = i++) {
    a += noktalar[j][0] * noktalar[i][1] - noktalar[i][0] * noktalar[j][1];
  }
  return Math.abs(a) / 2;
}

/** Çokgen tetikten çıkış payı (m): eşdeğer dairenin yarıçapı × (oran − 1) */
export function cokgenCikisPayi(noktalar: Cokgen): number {
  return Math.sqrt(cokgenAlani(noktalar) / Math.PI) * (TETIK_CIKIS_ORANI - 1);
}

const gecici: SinirNoktasi = { mesafe: 0, disE: 0, disN: 0 };

/** Tetiğin içinde mi; etkin tetikse çıkış için daha geniş alan kullanılır (titreme önleme) */
export function tetikIcinde(t: TetikTanimi, p: Readonly<UtmNokta>, etkin: boolean): boolean {
  if (t.alan.tur === 'daire') {
    const r = t.alan.yaricap * (etkin ? TETIK_CIKIS_ORANI : 1);
    return Math.hypot(p.e - t.alan.e, p.n - t.alan.n) <= r;
  }
  if (cokgenIcinde(t.alan.noktalar, p.e, p.n)) return true;
  if (!etkin) return false;
  return -sinirUzakligi(t.alan.noktalar, p.e, p.n, gecici).mesafe <= cokgenCikisPayi(t.alan.noktalar);
}

export interface TetikSecici {
  readonly etkin: TetikTanimi | null;
  /** Oyuncu konumuyla günceller; etkin tetik değiştiyse true */
  guncelle(p: Readonly<UtmNokta>): boolean;
}

/** Etkin tetik içindeyken (çıkış alanıyla) korunur; değilse giriş alanı içindeki ilk tetik etkin olur. */
export function tetikSeciciKur(tetikler: readonly TetikTanimi[]): TetikSecici {
  let etkin: TetikTanimi | null = null;
  return {
    get etkin() {
      return etkin;
    },
    guncelle(p) {
      let yeni: TetikTanimi | null = null;
      if (etkin && tetikIcinde(etkin, p, true)) yeni = etkin;
      else {
        for (const t of tetikler) {
          if (tetikIcinde(t, p, false)) {
            yeni = t;
            break;
          }
        }
      }
      if (yeni === etkin) return false;
      etkin = yeni;
      return true;
    },
  };
}
