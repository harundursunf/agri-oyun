// S0 saplaması → P6. Etkileşim (MIMARI.md §6.8).
//
// Saplama: bölgenin tetiklerini izler (daire ve poligon; çıkış yarıçapı girişin TETIK_CIKIS_ORANI katı),
// tetik etkinken girdi.etkilesimDugmesi ile istemi gösterir; E'de ziyareti kaydeder. Yer bilgisi paneli
// (YerBilgisiPaneli, icerik/yerler.json), oynanabilir sınır ve sınır yazısı P6'nın işi.

import { TETIK_CIKIS_ORANI, type TetikTanimi, type UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { DunyaBaglami, EtkilesimSistemi, GirdiSistemi, KayitServisi } from '../cekirdek/arayuzler.ts';

/** Nokta çokgenin içinde mi (ışın sayma) */
function cokgenIcinde(noktalar: readonly [number, number][], e: number, n: number): boolean {
  let ic = false;
  for (let i = 0, j = noktalar.length - 1; i < noktalar.length; j = i++) {
    const [ei, ni] = noktalar[i];
    const [ej, nj] = noktalar[j];
    if (ni > n !== nj > n && e < ((ej - ei) * (n - ni)) / (nj - ni) + ei) ic = !ic;
  }
  return ic;
}

/** Tetiğin içinde mi; etkin tetikse çıkış için daha geniş yarıçap kullanılır (titreme önleme) */
export function tetikIcinde(t: TetikTanimi, p: Readonly<UtmNokta>, etkin: boolean): boolean {
  if (t.alan.tur === 'daire') {
    const r = t.alan.yaricap * (etkin ? TETIK_CIKIS_ORANI : 1);
    return Math.hypot(p.e - t.alan.e, p.n - t.alan.n) <= r;
  }
  return cokgenIcinde(t.alan.noktalar, p.e, p.n);
}

export function etkilesimKur(b: DunyaBaglami, girdi: GirdiSistemi, kayit: KayitServisi): EtkilesimSistemi {
  let etkin: TetikTanimi | null = null;
  return {
    get etkin() {
      return etkin;
    },
    guncelle(oyuncu, g) {
      let yeni: TetikTanimi | null = null;
      if (etkin && tetikIcinde(etkin, oyuncu, true)) yeni = etkin;
      else yeni = b.bolge.tetikler.find((t) => tetikIcinde(t, oyuncu, false)) ?? null;
      if (yeni !== etkin) {
        etkin = yeni;
        girdi.etkilesimDugmesi(etkin !== null, etkin?.istem);
      }
      if (etkin && g.etkilesim) kayit.ziyaretEt(etkin.yer);
    },
  };
}
