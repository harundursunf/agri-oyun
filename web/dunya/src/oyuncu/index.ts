// S0 saplaması → P5. Oyuncu (MIMARI.md §6.7, §8.3).
//
// Saplama: kapsül (r 0,3 m, yarım boy 0,6 m), 'yaya' kontrolcüsü, kameraya göre WASD hareketi, hızlar
// yürü 1,4 / koş 3,5 / hızlı koş 6 m/s [oyun ayarı]. Karakter modeli (UAL mankeni, sonra MPFB),
// animasyon ve KCC ayarları P5'in işi.
//
// nesne.position oyuncunun AYAK noktasıdır (yerel); kamera hedefi bunun 1,6 m üstü.

import { CapsuleGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { yonSahneDonusu, yonVektoru, vektordenYon } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type {
  AraziSistemi, DunyaBaglami, FizikDunyasi, HareketKlibi, Kontrolcu, OyuncuAnlik, OyuncuSistemi,
} from '../cekirdek/arayuzler.ts';

export const KAPSUL = { yaricap: 0.3, yarimBoy: 0.6 } as const;
export const HIZ = { yuru: 1.4, kos: 3.5, hizliKos: 6 } as const;
const YERCEKIMI = 9.81;

export async function oyuncuKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): Promise<OyuncuSistemi> {
  await fizik.hazir;
  const govde = fizik.karakterKur(KAPSUL.yaricap, KAPSUL.yarimBoy);
  const merkezYuksekligi = KAPSUL.yarimBoy + KAPSUL.yaricap;

  const nesne = new Group();
  nesne.name = 'oyuncu';
  const kapsul = new Mesh(
    new CapsuleGeometry(KAPSUL.yaricap, KAPSUL.yarimBoy * 2, 4, 12),
    new MeshStandardMaterial({ color: 0x6f5a48, roughness: 0.8 }),
  );
  kapsul.position.y = merkezYuksekligi;
  kapsul.castShadow = true;
  nesne.add(kapsul);
  // Yönü göstermek için küçük bir burun (+z ileri, glTF gibi)
  const burun = new Mesh(new CapsuleGeometry(0.06, 0.12, 2, 6), new MeshStandardMaterial({ color: 0x2b2420 }));
  burun.rotation.x = Math.PI / 2;
  burun.position.set(0, 1.5, 0.28);
  nesne.add(burun);
  b.sahne.add(nesne);

  const onceki = new Vector3();
  const simdiki = new Vector3();
  const hiz = new Vector3();
  const istenen = new Vector3();
  let yon = 0;
  let durum: HareketKlibi | 'havada' = 'bekle';

  b.orijin.kaydirmaDinle((fark) => {
    onceki.add(fark);
    simdiki.add(fark);
    nesne.position.add(fark);
  });

  const ayaktanMerkeze = new Vector3(0, merkezYuksekligi, 0);
  const gecici = new Vector3();

  function ayakGuncelle(): void {
    simdiki.copy(govde.konum).sub(ayaktanMerkeze);
  }

  const kontrolcu: Kontrolcu = {
    tur: 'yaya',
    sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number) {
      onceki.copy(simdiki);
      const ileri = yonVektoru(kameraYonu);
      const sag = yonVektoru(kameraYonu + Math.PI / 2);
      let vx = ileri.x * g.ileri + sag.x * g.sag;
      let vz = ileri.z * g.ileri + sag.z * g.sag;
      const uzunluk = Math.hypot(vx, vz);
      if (uzunluk > 1) {
        vx /= uzunluk;
        vz /= uzunluk;
      }
      const sinir = g.hizliKos ? HIZ.hizliKos : g.kos ? HIZ.kos : HIZ.yuru;
      hiz.x = vx * sinir;
      hiz.z = vz * sinir;
      hiz.y -= YERCEKIMI * dt;
      istenen.set(hiz.x * dt, hiz.y * dt, hiz.z * dt);
      const { yerde } = govde.hareketEt(istenen, dt);
      if (yerde) hiz.y = 0;
      ayakGuncelle();
      if (uzunluk > 1e-3) yon = vektordenYon(vx, vz);
      durum = !yerde ? 'havada' : uzunluk < 1e-3 ? 'bekle' : g.hizliKos ? 'hizli_kos' : g.kos ? 'kos' : 'yuru';
    },
    anlik(): OyuncuAnlik {
      return { konum: b.orijin.utmye(simdiki), hiz: [hiz.x, hiz.y, hiz.z], yon, durum };
    },
    isinla(p: Readonly<UtmNokta>, yeniYon: number) {
      b.orijin.yerele(p, gecici).add(ayaktanMerkeze);
      govde.isinla(gecici);
      ayakGuncelle();
      onceki.copy(simdiki);
      nesne.position.copy(simdiki);
      hiz.set(0, 0, 0);
      yon = yeniYon;
      nesne.rotation.y = yonSahneDonusu(yon);
    },
  };

  // arazi saplaması zemini zaten veriyor; Rapier gelene kadar P5 arazi.yukseklik() ile kenetler (§6.7)
  void arazi;

  return {
    nesne,
    get konum() {
      return b.orijin.utmye(simdiki);
    },
    get yon() {
      return yon;
    },
    kontrolcu,
    isinla: (p, y) => kontrolcu.isinla(p, y),
    sabitAdim: (dt, g, ky) => kontrolcu.sabitAdim(dt, g, ky),
    kare(_dt, alfa) {
      nesne.position.lerpVectors(onceki, simdiki, Math.min(Math.max(alfa, 0), 1));
      nesne.rotation.y = yonSahneDonusu(yon);
    },
    anlik: () => kontrolcu.anlik(),
  };
}
