// Yapı yerleştirme (MIMARI.md §6.8). P6.
//
// - GLB'deki carp_* düğümleri çizilmez: sahneden çıkarılır ve fizik.yapiEkle'ye kutu olarak verilir. Her
//   carp_* düğümünün (ya da altındaki her ağın) geometri sınır kutusu, modelin kök çerçevesinde merkez,
//   yarı boy ve dönüşe çevrilir (öteleme · dönüş · ölçek; makaslama yok sayılır).
// - Model çerçevesi (P7, statik/model/saray.bilgi.json): +Z giriş cephesi (glTF ileri), +Y yukarı, orijin
//   taban merkezi; yerleşimde rotation.y = yonSahneDonusu(yon) = π − yon. Fizik aynı kutuları aynı yönle alır.
// - GLB yoksa geliştirmede taban ölçüsünde tel kafes kutu ve tek kutu çarpıştırıcısı (S0 ile aynı); bu kutu
//   sürüme girmez (index.ts yalnız geliştirmede çağırır).
//
// DOM kullanmaz: Node testinde sahte fizikle (casus) denenir.

import {
  Box3, BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, Matrix4, Plane, Quaternion, Vector3,
  type Mesh, type Object3D,
} from 'three';
import { yonSahneDonusu } from '../../../../ortak/izgara.ts';
import type { YapiYerlesimi } from '../../../../ortak/sozlesme.ts';
import type { CarpismaSekli, FizikDunyasi, KayanOrijin } from '../cekirdek/arayuzler.ts';

export const CARPISMA_ONEKI = 'carp_';
/** Tel kafes yer tutucunun yüksekliği [tahmin; görsel yer tutucu, gerçek ölçü değil] */
export const YER_TUTUCU_YUKSEKLIK = 12;

export interface YapiBaglami {
  sahne: Object3D;
  orijin: KayanOrijin;
}

const agMi = (o: Object3D): o is Mesh => (o as Mesh).isMesh === true && (o as Mesh).geometry !== undefined;

/** Bir ağın geometri sınır kutusu, kökün çerçevesinde kutu şekli olarak */
function agKutusu(ag: Mesh, kokTers: Matrix4): CarpismaSekli | null {
  const g = ag.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const kutu = g.boundingBox;
  if (!kutu || kutu.isEmpty()) return null;
  const m = new Matrix4().multiplyMatrices(kokTers, ag.matrixWorld);
  const konum = new Vector3();
  const donus = new Quaternion();
  const olcek = new Vector3();
  m.decompose(konum, donus, olcek);
  const merkez = kutu.getCenter(new Vector3()).applyMatrix4(m);
  const yarim = kutu.getSize(new Vector3()).multiplyScalar(0.5);
  return {
    tur: 'kutu',
    merkez: [merkez.x, merkez.y, merkez.z],
    yarim: [yarim.x * Math.abs(olcek.x), yarim.y * Math.abs(olcek.y), yarim.z * Math.abs(olcek.z)],
    donus: [donus.x, donus.y, donus.z, donus.w],
  };
}

/**
 * Kökün altındaki carp_* düğümlerini kökün çerçevesinde kutulara çevirir ve onları sahne ağacından çıkarır.
 * İç içe carp_* düğümleri bir kez sayılır (en üstteki ve altındaki bütün ağlar).
 */
export function carpismaKutulari(kok: Object3D): CarpismaSekli[] {
  kok.updateMatrixWorld(true);
  const kokTers = new Matrix4().copy(kok.matrixWorld).invert();
  const kokler: Object3D[] = [];
  kok.traverse((d) => {
    if (d !== kok && d.name.startsWith(CARPISMA_ONEKI) && !kokler.some((k) => altindaMi(d, k))) kokler.push(d);
  });
  const sekiller: CarpismaSekli[] = [];
  for (const c of kokler) {
    c.traverse((d) => {
      if (!agMi(d)) return;
      const s = agKutusu(d, kokTers);
      if (s) sekiller.push(s);
    });
  }
  for (const c of kokler) c.removeFromParent();
  return sekiller;
}

function altindaMi(d: Object3D, ust: Object3D): boolean {
  for (let p = d.parent; p; p = p.parent) if (p === ust) return true;
  return false;
}

/** carp_* yoksa yedek: görünen modelin kök çerçevesindeki sınır kutusu (tek kutu) */
function modelKutusu(kok: Object3D): CarpismaSekli | null {
  kok.updateMatrixWorld(true);
  const kokTers = new Matrix4().copy(kok.matrixWorld).invert();
  const toplam = new Box3();
  const gecici = new Box3();
  kok.traverse((d) => {
    if (!agMi(d)) return;
    if (!d.geometry.boundingBox) d.geometry.computeBoundingBox();
    if (!d.geometry.boundingBox) return;
    gecici.copy(d.geometry.boundingBox).applyMatrix4(new Matrix4().multiplyMatrices(kokTers, d.matrixWorld));
    toplam.union(gecici);
  });
  if (toplam.isEmpty()) return null;
  const merkez = toplam.getCenter(new Vector3());
  const yarim = toplam.getSize(new Vector3()).multiplyScalar(0.5);
  return { tur: 'kutu', merkez: [merkez.x, merkez.y, merkez.z], yarim: [yarim.x, yarim.y, yarim.z], donus: [0, 0, 0, 1] };
}

/** Kökü sahneye yerleştirir: UTM → yerel konum, yön, orijin kayması dinleyicisi */
function sahneyeKoy(ctx: YapiBaglami, kok: Object3D, y: YapiYerlesimi, zemin: number): void {
  kok.name = `yapi-${y.id}`;
  ctx.orijin.yerele({ e: y.konum.e, n: y.konum.n, h: zemin }, kok.position);
  kok.rotation.set(0, yonSahneDonusu(y.yon), 0);
  ctx.sahne.add(kok);
  ctx.orijin.kaydirmaDinle((fark) => kok.position.add(fark));
  if (y.kes?.length) kesmeUygula(ctx, kok, y.kes, zemin);
}

/**
 * Yapının y.kes noktasından kes.yon doğrultusundaki kısmını çizmez (dünya uzayında kırpma düzlemi, gölge dahil).
 * Düzlem kayan orijinle birlikte kaydırılır. Yalnız görüntü: çarpışma kutuları değişmez.
 */
function kesmeUygula(ctx: YapiBaglami, kok: Object3D, kesler: NonNullable<YapiYerlesimi['kes']>, zemin: number): void {
  // three: herhangi bir düzlemde işaretli uzaklığı negatif olan nokta kırpılır (clipIntersection = false: birleşim)
  const duzlemler = kesler.map((kes) => {
    // Ufki yön: doğu +x, kuzey −z (ortak/izgara.ts yonVektoru ile aynı); normal içeri (−yon) bakar
    const yon = new Vector3(Math.sin(kes.yon), 0, -Math.cos(kes.yon));
    const nokta = ctx.orijin.yerele({ e: kes.e, n: kes.n, h: zemin }, new Vector3());
    return new Plane().setFromNormalAndCoplanarPoint(yon.negate(), nokta);
  });
  kok.traverse((d) => {
    if (!agMi(d)) return;
    const liste = Array.isArray(d.material) ? d.material : [d.material];
    for (const m of liste) {
      m.clippingPlanes = duzlemler;
      m.clipIntersection = false;
      m.clipShadows = true;
    }
  });
  ctx.orijin.kaydirmaDinle((fark) => {
    for (const p of duzlemler) p.translate(fark);
  });
}

/**
 * GLB kökünü yerleştirir. carp_* düğümleri çıkarılıp fizik.yapiEkle'ye kutu olarak verilir; hiç yoksa
 * modelin sınır kutusu kullanılır. Döner: verilen çarpışma şekilleri.
 */
export function yapiYerlestir(
  ctx: YapiBaglami, fizik: Pick<FizikDunyasi, 'yapiEkle'>, y: YapiYerlesimi, zemin: number, kok: Object3D,
): CarpismaSekli[] {
  // Kutular kök henüz yerleştirilmeden, kendi çerçevesinde hesaplanır
  let sekiller = carpismaKutulari(kok);
  if (sekiller.length === 0) {
    const yedek = modelKutusu(kok);
    sekiller = yedek ? [yedek] : [];
  }
  kok.traverse((d) => {
    if (agMi(d)) {
      d.castShadow = true;
      d.receiveShadow = true;
    }
  });
  if (y.zemin) sekiller = sekiller.concat(zeminOrtusu(kok));
  sahneyeKoy(ctx, kok, y, zemin);
  if (sekiller.length) fizik.yapiEkle(y.id, sekiller, { e: y.konum.e, n: y.konum.n, h: zemin }, y.yon);
  return sekiller;
}

/**
 * Zemin örtüsü: görünür ağlar kökün çerçevesinde tek üçgen kümesi olarak çarpıştırıcıya verilir (oyuncu meydanın
 * taşına basar, arazinin içine gömülmez); malzemelere derinlik kaydırma verilir (arazi ile aynı yükseklikte
 * titreşmez, "gidip gelme" olmaz). Gölge düşürmez (yere yapışık örtü).
 */
export function zeminOrtusu(kok: Object3D): CarpismaSekli[] {
  kok.updateMatrixWorld(true);
  const kokTers = new Matrix4().copy(kok.matrixWorld).invert();
  const m = new Matrix4();
  const v = new Vector3();
  const konum: number[] = [];
  const indis: number[] = [];
  kok.traverse((d) => {
    if (!agMi(d) || d.name.startsWith(CARPISMA_ONEKI)) return;
    const g = d.geometry;
    const p = g.getAttribute('position');
    if (!p) return;
    m.multiplyMatrices(kokTers, d.matrixWorld);
    const taban = konum.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
      konum.push(v.x, v.y, v.z);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) indis.push(taban + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) indis.push(taban + i);
    d.castShadow = false;
    const liste = Array.isArray(d.material) ? d.material : [d.material];
    for (const mt of liste) {
      mt.polygonOffset = true;
      mt.polygonOffsetFactor = -2;
      mt.polygonOffsetUnits = -4;
    }
  });
  if (indis.length === 0) return [];
  return [{ tur: 'ucgenler', konumlar: new Float32Array(konum), indisler: new Uint32Array(indis) }];
}

/** GLB yokken geliştirme yer tutucusu: taban ölçüsünde tel kafes kutu ve tek kutu çarpıştırıcısı */
export function telKafesYerlestir(ctx: YapiBaglami, fizik: Pick<FizikDunyasi, 'yapiEkle'>, y: YapiYerlesimi, zemin: number): void {
  const H = YER_TUTUCU_YUKSEKLIK;
  const kutu = new LineSegments(new EdgesGeometry(new BoxGeometry(y.taban.en, H, y.taban.boy)), new LineBasicMaterial({ color: 0x3a2f28 }));
  // Kutunun merkezi zeminden H/2 yukarıda: tabanı zemine oturur
  kutu.name = `yapi-${y.id}`;
  ctx.orijin.yerele({ e: y.konum.e, n: y.konum.n, h: zemin + H / 2 }, kutu.position);
  kutu.rotation.set(0, yonSahneDonusu(y.yon), 0);
  ctx.sahne.add(kutu);
  ctx.orijin.kaydirmaDinle((fark) => kutu.position.add(fark));
  fizik.yapiEkle(
    y.id,
    [{ tur: 'kutu', merkez: [0, H / 2, 0], yarim: [y.taban.en / 2, H / 2, y.taban.boy / 2], donus: [0, 0, 0, 1] }],
    { e: y.konum.e, n: y.konum.n, h: zemin },
    y.yon,
  );
}
