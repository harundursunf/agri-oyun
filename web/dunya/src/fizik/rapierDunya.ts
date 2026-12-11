// Rapier dünyası (MIMARI.md §6.7): yükseklik alanları, yapı şekilleri, ışın ve karakter denetleyicisi (KCC).
//
// Rapier modülü dışarıdan verilir (tarayıcıda ilk kareden sonra dinamik import; Node testlerinde doğrudan).
// Bu dosya Rapier'i yalnız TİP olarak içe aktarır; paket çalışma zamanında buradan yüklenmez.
//
// Konum kuralları:
//   - Statik gövdeler (yükseklik alanı, yapı) KONUM_ADIMI'na nicemlenmiş yerel konumla kurulur; orijin
//     kayınca konumlarına fark eklenir. Fark tamsayı metre olduğundan float32'de yuvarlama olmaz.
//   - Karakterin asıl konumu JS tarafında float64 tutulur (Vector3); çarpıştırıcı her adımda buna eşitlenir.
//   - Kalıcı veri her zaman UTM'dir; buradaki yerel konumlar hiçbir yere yazılmaz.

import type RAPIER from '@dimforge/rapier3d-compat';
import type { Collider, KinematicCharacterController, Ray, RigidBody, World } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { yonSahneDonusu } from '../../../../ortak/izgara.ts';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { CarpismaSekli } from '../cekirdek/arayuzler.ts';
import { nicemle, parcaIcinde, yukseklikAlani, type Xyz } from './yukseklikAlani.ts';

export type Rapier = typeof RAPIER;

/** KCC ayarları (MIMARI.md §6.7) */
export const KCC = {
  /** Çarpıştırıcıyla engel arasında bırakılan boşluk (m) */
  ofset: 0.01,
  /** Bundan dik yamaca tırmanılmaz */
  tirmanmaDerece: 45,
  /** Bundan dik yamaçta yerçekimiyle kayar; arası (≤ 45°) durulabilir */
  kaymaDerece: 45,
  /** Otomatik basamak yüksekliği ve basamağın üstünde gereken en az genişlik (m) */
  basamak: 0.3,
  basamakGenislik: 0.2,
  /** Zemine yapışma: inişte bu kadar aşağıdaki zemine kenetlenir (m) */
  yapisma: 0.5,
} as const;

/** Çarpışma grupları: üst 16 bit üyelik, alt 16 bit süzgeç */
export const GRUP = { ZEMIN: 0x0001, KARAKTER: 0x0002, SORGU: 0x0004 } as const;
const grup = (uyelik: number, suzgec: number) => ((uyelik << 16) | suzgec) >>> 0;
/** Arazi ve yapılar: her şeyle */
export const ZEMIN_GRUBU = grup(GRUP.ZEMIN, 0xffff);
/** Karakter: yalnız zeminle (karakterler birbirini itmez) */
export const KARAKTER_GRUBU = grup(GRUP.KARAKTER, GRUP.ZEMIN);
/** Işın ve kamera sorgusu: yalnız zemin; karakterler görünmez */
export const SORGU_GRUBU = grup(GRUP.SORGU, GRUP.ZEMIN);

const DERECE = Math.PI / 180;

export interface IsinSonucu { mesafe: number; nokta: Vector3; normal: Vector3 }

export interface RapierKarakter {
  /** Kapsül merkezi (yerel, float64); dışarıyla paylaşılan nesne */
  readonly konum: Vector3;
  readonly yaricap: number;
  readonly yarimBoy: number;
  hareketEt(istenen: Readonly<Xyz>): { yerde: boolean };
  /** Çarpıştırıcıyı konum'a eşitler (ışınlama, dış kaydırma) */
  esitle(): void;
  birak(): void;
}

export interface RapierDunyasi {
  readonly R: Rapier;
  readonly dunya: World;
  adim(dt: number): void;
  /** Işın ve KCC sorgularının yeni eklenen gövdeleri görmesi için geniş evreyi günceller (adımsız). */
  sorgulariGuncelle(): void;
  araziEkle(p: Readonly<CarpismaParcasi>): void;
  araziCikar(anahtar: string): void;
  araziVar(anahtar: string): boolean;
  /** (e, n)'yi içeren, Rapier'e eklenmiş parçanın anahtarı */
  araziBul(e: number, n: number): string | null;
  readonly araziSayisi: number;
  yapiEkle(id: string, sekiller: readonly CarpismaSekli[], konum: Readonly<UtmNokta>, yon: number): void;
  yapiCikar(id: string): void;
  readonly yapiSayisi: number;
  /** Yerel ışın; yon birim olmak zorunda değil. Dönen nesne bir sonraki isin çağrısına dek geçerlidir. */
  isin(bas: Readonly<Xyz>, yon: Readonly<Xyz>, enCok: number): IsinSonucu | null;
  karakterKur(yaricap: number, yarimBoy: number, konum: Vector3): RapierKarakter;
  /** Kayan orijin: bütün gövdelerin yerel konumuna fark eklenir. */
  kaydir(fark: Readonly<Xyz>): void;
  /** Test: statik gövdelerin Rapier'deki konumundan UTM (anahtar → nokta) */
  govdeUtmleri(): Map<string, UtmNokta>;
  birak(): void;
}

interface AraziGovdesi { parca: Readonly<CarpismaParcasi>; carpistirici: Collider; yerel: Xyz }
interface YapiGovdesi { govde: RigidBody; yerel: Xyz }

export function rapierDunyasiKur(R: Rapier, orijinKaynagi: { readonly orijin: Readonly<UtmNokta> }): RapierDunyasi {
  // Yerçekimini KCC kullanmaz (oyuncu elle uygular); dinamik gövde yok, yine de gerçek değer verilir
  const dunya = new R.World({ x: 0, y: -9.81, z: 0 });
  const araziler = new Map<string, AraziGovdesi>();
  const yapilar = new Map<string, YapiGovdesi>();
  const karakterler = new Set<RapierKarakter>();

  const isin = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }) as Ray;
  const sonuc: IsinSonucu = { mesafe: 0, nokta: new Vector3(), normal: new Vector3() };

  function araziEkle(p: Readonly<CarpismaParcasi>): void {
    araziCikar(p.anahtar);
    const v = yukseklikAlani(p, orijinKaynagi.orijin);
    const tanim = R.ColliderDesc.heightfield(v.hucre, v.hucre, v.yukseklik, v.olcek, R.HeightFieldFlags.FIX_INTERNAL_EDGES)
      .setTranslation(v.konum.x, v.konum.y, v.konum.z)
      .setCollisionGroups(ZEMIN_GRUBU)
      .setFriction(0.8);
    araziler.set(p.anahtar, { parca: p, carpistirici: dunya.createCollider(tanim), yerel: { ...v.konum } });
  }

  function araziCikar(anahtar: string): void {
    const a = araziler.get(anahtar);
    if (!a) return;
    dunya.removeCollider(a.carpistirici, false);
    araziler.delete(anahtar);
  }

  function yapiCikar(id: string): void {
    const y = yapilar.get(id);
    if (!y) return;
    dunya.removeRigidBody(y.govde);
    yapilar.delete(id);
  }

  return {
    R,
    dunya,

    adim(dt) {
      dunya.timestep = dt;
      dunya.step();
    },

    sorgulariGuncelle() {
      // Rapier 0.21'de sorgular geniş evreyi (BVH) kullanır; BVH yalnız step() ile güncellenir.
      // Dinamik gövde olmadığından adım hiçbir şeyi hareket ettirmez.
      dunya.step();
    },

    araziEkle,
    araziCikar,
    araziVar: (anahtar) => araziler.has(anahtar),
    araziBul(e, n) {
      for (const [anahtar, a] of araziler) if (parcaIcinde(a.parca, e, n)) return anahtar;
      return null;
    },
    get araziSayisi() {
      return araziler.size;
    },

    yapiEkle(id, sekiller, konum, yon) {
      yapiCikar(id);
      const o = orijinKaynagi.orijin;
      const yerel = { x: nicemle(konum.e - o.e), y: nicemle(konum.h - o.h), z: nicemle(-(konum.n - o.n)) };
      const d = yonSahneDonusu(yon) / 2;
      const govde = dunya.createRigidBody(
        R.RigidBodyDesc.fixed().setTranslation(yerel.x, yerel.y, yerel.z).setRotation({ x: 0, y: Math.sin(d), z: 0, w: Math.cos(d) }),
      );
      for (const s of sekiller) {
        const tanim = s.tur === 'kutu'
          ? R.ColliderDesc.cuboid(s.yarim[0], s.yarim[1], s.yarim[2])
            .setTranslation(s.merkez[0], s.merkez[1], s.merkez[2])
            .setRotation({ x: s.donus[0], y: s.donus[1], z: s.donus[2], w: s.donus[3] })
          : R.ColliderDesc.trimesh(s.konumlar, s.indisler);
        if (!tanim) throw new Error(`yapı ${id}: geçersiz şekil`);
        dunya.createCollider(tanim.setCollisionGroups(ZEMIN_GRUBU), govde);
      }
      yapilar.set(id, { govde, yerel });
    },
    yapiCikar,
    get yapiSayisi() {
      return yapilar.size;
    },

    isin(bas, yon, enCok) {
      const u = Math.hypot(yon.x, yon.y, yon.z);
      if (!(u > 0) || !(enCok > 0)) return null;
      const dx = yon.x / u;
      const dy = yon.y / u;
      const dz = yon.z / u;
      isin.origin = { x: bas.x, y: bas.y, z: bas.z };
      isin.dir = { x: dx, y: dy, z: dz };
      const v = dunya.castRayAndGetNormal(isin, enCok, true, R.QueryFilterFlags.EXCLUDE_SENSORS, SORGU_GRUBU);
      if (!v) return null;
      const t = v.timeOfImpact;
      sonuc.mesafe = t;
      sonuc.nokta.set(bas.x + dx * t, bas.y + dy * t, bas.z + dz * t);
      sonuc.normal.set(v.normal.x, v.normal.y, v.normal.z);
      return sonuc;
    },

    karakterKur(yaricap, yarimBoy, konum) {
      const carpistirici = dunya.createCollider(
        R.ColliderDesc.capsule(yarimBoy, yaricap).setTranslation(konum.x, konum.y, konum.z).setCollisionGroups(KARAKTER_GRUBU),
      );
      const kcc: KinematicCharacterController = dunya.createCharacterController(KCC.ofset);
      kcc.setUp({ x: 0, y: 1, z: 0 });
      kcc.setMaxSlopeClimbAngle(KCC.tirmanmaDerece * DERECE);
      kcc.setMinSlopeSlideAngle(KCC.kaymaDerece * DERECE);
      kcc.enableAutostep(KCC.basamak, KCC.basamakGenislik, false);
      kcc.enableSnapToGround(KCC.yapisma);
      kcc.setSlideEnabled(true);
      kcc.setApplyImpulsesToDynamicBodies(false);
      const k: RapierKarakter = {
        konum,
        yaricap,
        yarimBoy,
        hareketEt(istenen) {
          carpistirici.setTranslation(konum);
          kcc.computeColliderMovement(carpistirici, istenen, R.QueryFilterFlags.EXCLUDE_SENSORS, KARAKTER_GRUBU);
          const m = kcc.computedMovement();
          konum.x += m.x;
          konum.y += m.y;
          konum.z += m.z;
          carpistirici.setTranslation(konum);
          return { yerde: kcc.computedGrounded() };
        },
        esitle() {
          carpistirici.setTranslation(konum);
        },
        birak() {
          karakterler.delete(k);
          dunya.removeCharacterController(kcc);
          dunya.removeCollider(carpistirici, false);
        },
      };
      karakterler.add(k);
      return k;
    },

    kaydir(fark) {
      for (const a of araziler.values()) {
        a.yerel.x += fark.x;
        a.yerel.y += fark.y;
        a.yerel.z += fark.z;
        a.carpistirici.setTranslation(a.yerel);
      }
      for (const y of yapilar.values()) {
        y.yerel.x += fark.x;
        y.yerel.y += fark.y;
        y.yerel.z += fark.z;
        y.govde.setTranslation(y.yerel, false);
      }
      for (const k of karakterler) {
        k.konum.x += fark.x;
        k.konum.y += fark.y;
        k.konum.z += fark.z;
        k.esitle();
      }
      dunya.propagateModifiedBodyPositionsToColliders();
    },

    govdeUtmleri() {
      const o = orijinKaynagi.orijin;
      const m = new Map<string, UtmNokta>();
      const utm = (t: Xyz): UtmNokta => ({ e: o.e + t.x, n: o.n - t.z, h: o.h + t.y });
      for (const [anahtar, a] of araziler) m.set(`arazi:${anahtar}`, utm(a.carpistirici.translation()));
      for (const [id, y] of yapilar) m.set(`yapi:${id}`, utm(y.govde.translation()));
      let i = 0;
      for (const k of karakterler) m.set(`karakter:${i++}`, utm(k.konum));
      return m;
    },

    birak() {
      for (const k of [...karakterler]) k.birak();
      dunya.free();
      araziler.clear();
      yapilar.clear();
    },
  };
}
