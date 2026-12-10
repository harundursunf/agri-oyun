// S0 saplaması → P5. Fizik dünyası (MIMARI.md §6.7).
//
// Saplama yalnız zemine kenetler: arazinin verdiği çarpışma parçalarının üçgenlerinden (GB-KD) yüksekliği
// okur ve karakteri zemine oturtur. Rapier (dinamik import, yükseklik alanı, KCC), yapı çarpışması,
// eğim sınırı ve otomatik basamak P5'in işi. Karakter konumu kapsülün merkezidir (yerel).

import { Vector3 } from 'three';
import { parcaYuksekligi } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { CarpismaSekli, DunyaBaglami, FizikDunyasi, KarakterGovdesi } from '../cekirdek/arayuzler.ts';

export function fizikKur(b: DunyaBaglami): FizikDunyasi {
  const parcalar = new Map<string, CarpismaParcasi>();
  const yapilar = new Map<string, { sekiller: CarpismaSekli[]; konum: UtmNokta; yon: number }>();
  const govdeler: Vector3[] = [];

  b.orijin.kaydirmaDinle((fark) => {
    for (const k of govdeler) k.add(fark);
  });

  /** Yerel (x, z)'deki zemin yüksekliği (yerel y); parça yoksa null */
  function zemin(x: number, z: number): number | null {
    const o = b.orijin.orijin;
    const e = o.e + x;
    const n = o.n - z;
    for (const p of parcalar.values()) {
      const h = parcaYuksekligi(p, e, n);
      if (h !== null) return h - o.h;
    }
    return null;
  }

  return {
    hazir: Promise.resolve(),

    adim(_dt) {
      // Saplamada gövdeler hareketEt içinde hemen kenetlenir
    },

    araziEkle(p) {
      parcalar.set(p.anahtar, p);
    },
    araziCikar(anahtar) {
      parcalar.delete(anahtar);
    },

    yapiEkle(id, sekiller, konum, yon) {
      yapilar.set(id, { sekiller, konum: { ...konum }, yon });
    },
    yapiCikar(id) {
      yapilar.delete(id);
    },

    isin(bas, yon, enCok) {
      // Zemine karşı adım adım ilerleme + ikiye bölme (saplama; yapılar yok sayılır)
      const d = new Vector3().copy(yon).normalize();
      const p = new Vector3();
      const ustte = (t: number) => {
        p.copy(bas).addScaledVector(d, t);
        const h = zemin(p.x, p.z);
        return h === null || p.y > h;
      };
      if (!ustte(0)) return null;
      const adim = 1;
      let onceki = 0;
      for (let t = adim; t <= enCok + 1e-9; t += adim) {
        if (!ustte(Math.min(t, enCok))) {
          let a = onceki;
          let c = Math.min(t, enCok);
          for (let k = 0; k < 30; k++) {
            const m = (a + c) / 2;
            if (ustte(m)) a = m;
            else c = m;
          }
          const nokta = new Vector3().copy(bas).addScaledVector(d, c);
          const hx = (zemin(nokta.x + 0.5, nokta.z) ?? nokta.y) - (zemin(nokta.x - 0.5, nokta.z) ?? nokta.y);
          const hz = (zemin(nokta.x, nokta.z + 0.5) ?? nokta.y) - (zemin(nokta.x, nokta.z - 0.5) ?? nokta.y);
          return { mesafe: c, nokta, normal: new Vector3(-hx, 1, -hz).normalize() };
        }
        onceki = t;
      }
      return null;
    },

    karakterKur(yaricap, yarimBoy): KarakterGovdesi {
      const konum = new Vector3();
      govdeler.push(konum);
      const altUzaklik = yarimBoy + yaricap;
      return {
        konum,
        hareketEt(istenen) {
          konum.x += istenen.x;
          konum.z += istenen.z;
          const h = zemin(konum.x, konum.z);
          // Parça yoksa düşey bileşen yok sayılır (saplama: düşüş yok)
          if (h !== null) konum.y = h + altUzaklik;
          return { yerde: true };
        },
        isinla(yerel) {
          konum.copy(yerel);
          const h = zemin(konum.x, konum.z);
          if (h !== null) konum.y = h + altUzaklik;
        },
      };
    },
  };
}
