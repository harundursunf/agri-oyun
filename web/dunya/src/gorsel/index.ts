// S0 saplaması → P1. Görsel sistem (MIMARI.md §6.6).
//
// Saplama: yarıküre ışığı + güneyden öğle güneşi (DirectionalLight), düz gök rengi, doğrusal sis,
// standart derinlik. HDRI/PMREM, SunLight gölgesi, FogExp2, ton eşleme seçimi ve derinlik kipleri
// (ters-f32, log) P1'in işi. Renkler yer tutucu; gerçek renk veriden gelecek (TASARIM.md).

import { Color, DirectionalLight, Fog, HemisphereLight, NeutralToneMapping } from 'three';
import { yonVektoru } from '../../../../ortak/izgara.ts';
import type { DunyaBaglami, GorselSistem } from '../cekirdek/arayuzler.ts';

/** Öğle güneşinin ızgara azimutu ≈ 180,55° (MIMARI.md §6.6) ve yaklaşık yaz öğlesi yüksekliği [tahmin] */
const GUNES = { azimutDerece: 180.55, yukseklikDerece: 70 };

export async function gorselKur(b: DunyaBaglami): Promise<GorselSistem> {
  const gok = new Color(0xc4cdd3);
  b.sahne.background = gok;
  b.sahne.fog = new Fog(gok, 1_200, 1_850);
  b.renderer.toneMapping = NeutralToneMapping;

  b.sahne.add(new HemisphereLight(0xdde3e8, 0x8a7a62, 1.4));
  const gunes = new DirectionalLight(0xfff4e6, 2.2);
  const yon = yonVektoru((GUNES.azimutDerece * Math.PI) / 180);
  const y = (GUNES.yukseklikDerece * Math.PI) / 180;
  // Işık güneşten hedefe; konum güneşin yönünde
  gunes.position.set(yon.x * Math.cos(y), Math.sin(y), yon.z * Math.cos(y)).multiplyScalar(1000);
  b.sahne.add(gunes);

  return {
    derinlikKipi: 'standart',
    guncelle() {},
    ciz(sahne, kamera) {
      b.renderer.render(sahne, kamera);
    },
  };
}
