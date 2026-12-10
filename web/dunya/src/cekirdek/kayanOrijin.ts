// Kayan orijin (MIMARI.md §4.4). three.js skinning'i dünya uzayında yapar ve Rapier f32 çalışır;
// sahne koordinatları orijinin ±1 km çevresinde tutulur.
//
// - Eşik: oyuncu orijinden yatayda 1.000 m ya da düşeyde 1.000 m uzaklaşınca orijin kayar.
// - Yeni orijin: oyuncunun UTM konumunun 1 m'ye yuvarlanmış hâli (yükseklik de).
// - Ne zaman: sabit adımlardan sonra, çizimden önce (ana.ts).
// - Dinleyiciler kayıt sırasıyla çağrılır ve fark vektörünü yerel konumlarına EKLER:
//     yeniYerel = eskiYerel + fark
//   Sıra: arazi düğümleri, yapılar, oyuncu, kamera, Rapier gövdeleri (her gövdeye setTranslation).
//   Dünya nesneleri sahne kökünün doğrudan çocuklarıdır; ortak bir üst grup kaydırılmaz.
// - Kalıcı veri (kayıt, tetik, ağ) her zaman UTM float64'tür; yerel koordinat hiçbir yere yazılmaz.
//
// S0'dan sonra DONAR (MIMARI.md §11.4).

import { Vector3 } from 'three';
import type { UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { KayanOrijin } from './arayuzler.ts';

export const KAYMA_ESIGI_M = 1_000;

export function kayanOrijinKur(ilk: Readonly<UtmNokta>, esik: number = KAYMA_ESIGI_M): KayanOrijin {
  const orijin: UtmNokta = { e: ilk.e, n: ilk.n, h: ilk.h };
  const dinleyiciler: ((fark: Readonly<Vector3>) => void)[] = [];
  const fark = new Vector3();

  return {
    get orijin(): Readonly<UtmNokta> {
      return orijin;
    },

    yerele(p, hedef) {
      return hedef.set(p.e - orijin.e, p.h - orijin.h, -(p.n - orijin.n));
    },

    utmye(v) {
      return { e: orijin.e + v.x, n: orijin.n - v.z, h: orijin.h + v.y };
    },

    gerekirseKaydir(o) {
      if (Math.hypot(o.x, o.z) <= esik && Math.abs(o.y) <= esik) return false;
      const yeniE = Math.round(orijin.e + o.x);
      const yeniN = Math.round(orijin.n - o.z);
      const yeniH = Math.round(orijin.h + o.y);
      // yerel = utm − orijin olduğundan orijin Δ kadar artınca yerel konumlar Δ kadar azalır (z ters)
      fark.set(-(yeniE - orijin.e), -(yeniH - orijin.h), yeniN - orijin.n);
      orijin.e = yeniE;
      orijin.n = yeniN;
      orijin.h = yeniH;
      for (const f of dinleyiciler.slice()) f(fark);
      return true;
    },

    kaydirmaDinle(f) {
      dinleyiciler.push(f);
      return () => {
        const i = dinleyiciler.indexOf(f);
        if (i >= 0) dinleyiciler.splice(i, 1);
      };
    },
  };
}
