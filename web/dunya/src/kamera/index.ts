// S0 saplaması → P5. Takip kamerası (MIMARI.md §6.7).
//
// Saplama: omuz arkasında kol 4 m, hedef ayaktan 1,6 m yukarıda, dikey FOV 60°, dikey açı −35°…+60°.
// Fare/dokunmatik ile döner (g.kameraDx, g.kameraDy). Arazinin içine girmez: fizik.isin ve
// yukseklik() + 0,3 m. Yumuşatma ve prefers-reduced-motion P5'in işi.
//
// yatayYon: kameranın baktığı yatay yön (ızgara kuzeyinden saat yönünde); oyuncu ileri tuşuyla bu yöne gider.

import { PerspectiveCamera, Vector3 } from 'three';
import { yonVektoru, yonuIndirge } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu } from '../../../../ortak/sozlesme.ts';
import type { AraziSistemi, DunyaBaglami, FizikDunyasi, TakipKamerasi } from '../cekirdek/arayuzler.ts';

export const KAMERA = { kol: 4, hedefYuksekligi: 1.6, fov: 60, enAltDerece: -35, enUstDerece: 60, zeminPayi: 0.3 } as const;
const DERECE = Math.PI / 180;

export function kameraKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): TakipKamerasi {
  const kamera = new PerspectiveCamera(KAMERA.fov, innerWidth / Math.max(innerHeight, 1), 0.3, 70_000);
  kamera.name = 'takip-kamerasi';
  let yatayYon = b.bolge.baslangic.yon;
  let dikey = 15 * DERECE; // hedefin üstünden bakış açısı

  const hedef = new Vector3();
  const geri = new Vector3();
  const isinYonu = new Vector3();

  return {
    kamera,
    get yatayYon() {
      return yatayYon;
    },
    guncelle(oyuncuAyak: Readonly<Vector3>, g: Readonly<GirdiDurumu>, _dt: number) {
      yatayYon = yonuIndirge(yatayYon + g.kameraDx);
      dikey = Math.min(KAMERA.enUstDerece * DERECE, Math.max(KAMERA.enAltDerece * DERECE, dikey + g.kameraDy));

      hedef.copy(oyuncuAyak);
      hedef.y += KAMERA.hedefYuksekligi;
      const ileri = yonVektoru(yatayYon);
      geri.set(-ileri.x * Math.cos(dikey), Math.sin(dikey), -ileri.z * Math.cos(dikey));

      // Arazinin içine girmesin: hedeften geriye ışın
      let kol: number = KAMERA.kol;
      isinYonu.copy(geri);
      const vurus = fizik.isin(hedef, isinYonu, KAMERA.kol);
      if (vurus) kol = Math.max(0.5, vurus.mesafe - 0.2);
      kamera.position.copy(hedef).addScaledVector(geri, kol);

      const utm = b.orijin.utmye(kamera.position);
      const zemin = arazi.yukseklik(utm.e, utm.n);
      if (zemin !== null) {
        const enAz = zemin + KAMERA.zeminPayi - b.orijin.orijin.h;
        if (kamera.position.y < enAz) kamera.position.y = enAz;
      }
      kamera.lookAt(hedef);
    },
  };
}
