// Işık ve atmosfer denemesi (P1). gorsel/ modülünü oyundaki gibi kurar (aynı derinlik kipi, çizim hattı, gök,
// güneş, gölge, sis, ton eşleme) ve uzak bir dağı da gösteren kutupsal bir arazi ağı çizer. Amaç: uzak
// yamaçların maviye ve pusa kaçmasını, gök/güneş dengesini ve gölgeleri büyük ölçekte görmek.
//
// Arazi: ortak/test/analitik-arazi.ts (saray çevresinde düz alan; Ağrı Dağı zirvesinin konumunda 3.000 m'lik
// Gauss tümseği). GERÇEK VERİ DEĞİL; renkler de yalnız deneme içindir (eğime göre kaya, yüksekte açık renk).
// Gerçek arazi P4'ün (web/dunya/src/arazi/), gerçek renk P3'ün işi.
//
// URL: ?azimut=36.3 (bakış, ızgara kuzeyinden derece; varsayılan Ağrı Dağı yönü) · ?egim=3 (derece) ·
//      ?kalite=dusuk|orta|yuksek · ?ton=aces|agx|notr · ?derinlik=… · ?hdri=<site yolu> · ?test (data-durum)

import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3,
} from 'three';
import { KADEMELER, type KademeAdi } from '../../ortak/sozlesme.ts';
import { ANALITIK, analitikYukseklik } from '../../ortak/test/analitik-arazi.ts';
import { ORNEK_BOLGE } from '../../ortak/test/ornek-bolge.ts';
import type { DunyaBaglami } from '../dunya/src/cekirdek/arayuzler.ts';
import { derinlikKipiSec, rendererKur, yetenekleriYokla } from '../dunya/src/cekirdek/derinlik.ts';
import { donguDenetimiKur } from '../dunya/src/cekirdek/dongu.ts';
import { kareButcesiKur } from '../dunya/src/cekirdek/kareButcesi.ts';
import { kayanOrijinKur } from '../dunya/src/cekirdek/kayanOrijin.ts';
import { testKancasiKur } from '../dunya/src/cekirdek/testKancasi.ts';
import { gorselKur } from '../dunya/src/gorsel/index.ts';
import { sesKur } from '../dunya/src/ses/index.ts';
import { varlikKur } from '../dunya/src/varlik/index.ts';

const p = new URLSearchParams(location.search);
const test = p.has('test') ? testKancasiKur() : null;
test?.durum('yukleniyor');
const DERECE = Math.PI / 180;

/** Kutupsal ağ: halkalar üstel aralıklı (yakında ince, uzakta kaba); köşe başına renk */
function araziAgi(merkez: { e: number; n: number; h: number }, rEnAz: number, rEnCok: number, halka: number, dilim: number): BufferGeometry {
  const konum = new Float32Array((halka * dilim + 1) * 3);
  const renk = new Float32Array((halka * dilim + 1) * 3);
  const yukseklik = (e: number, n: number) => analitikYukseklik(e, n);
  const boya = (i: number, e: number, n: number, h: number) => {
    const d = 3;
    const egim = Math.hypot(yukseklik(e + d, n) - yukseklik(e - d, n), yukseklik(e, n + d) - yukseklik(e, n - d)) / (2 * d);
    // Deneme renkleri (doğrusal): kuru ot, kaya, yükseklerde açık renk
    let r = 0.3, g = 0.25, b = 0.17;
    const kaya = Math.min(1, Math.max(0, (egim - 0.35) / 0.3));
    r += (0.2 - r) * kaya; g += (0.18 - g) * kaya; b += (0.16 - b) * kaya;
    const ust = Math.min(1, Math.max(0, (h - 4_300) / 300));
    r += (0.75 - r) * ust; g += (0.77 - g) * ust; b += (0.8 - b) * ust;
    renk[i * 3] = r; renk[i * 3 + 1] = g; renk[i * 3 + 2] = b;
  };
  konum[0] = 0; konum[1] = yukseklik(merkez.e, merkez.n) - merkez.h; konum[2] = 0;
  boya(0, merkez.e, merkez.n, konum[1] + merkez.h);
  const oran = Math.log(rEnCok / rEnAz);
  for (let j = 0; j < halka; j++) {
    const r = rEnAz * Math.exp((oran * j) / (halka - 1));
    for (let k = 0; k < dilim; k++) {
      const a = (2 * Math.PI * k) / dilim;
      const de = r * Math.sin(a);
      const dn = r * Math.cos(a);
      const h = yukseklik(merkez.e + de, merkez.n + dn);
      const i = 1 + j * dilim + k;
      konum[i * 3] = de; konum[i * 3 + 1] = h - merkez.h; konum[i * 3 + 2] = -dn;
      boya(i, merkez.e + de, merkez.n + dn, h);
    }
  }
  const indis: number[] = [];
  for (let k = 0; k < dilim; k++) indis.push(0, 1 + ((k + 1) % dilim), 1 + k);
  for (let j = 0; j < halka - 1; j++) {
    for (let k = 0; k < dilim; k++) {
      const a = 1 + j * dilim + k, b = 1 + j * dilim + ((k + 1) % dilim);
      const c = a + dilim, d = b + dilim;
      indis.push(a, b, d, a, d, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(konum, 3));
  geo.setAttribute('color', new BufferAttribute(renk, 3));
  geo.setIndex(indis);
  geo.computeVertexNormals();
  return geo;
}

async function baslat(): Promise<void> {
  const kalite = p.get('kalite');
  const kademe = KADEMELER[(kalite === 'dusuk' || kalite === 'yuksek' ? kalite : 'orta') as KademeAdi];
  const tuval = document.getElementById('tuval') as HTMLCanvasElement;
  const y = yetenekleriYokla();
  const renderer = rendererKur(tuval, derinlikKipiSec(p.get('derinlik'), y), kademe, y);
  renderer.setPixelRatio(Math.min(devicePixelRatio, kademe.pikselOrani));
  renderer.setSize(innerWidth, innerHeight, false);
  const sahne = new Scene();
  const bolge = ORNEK_BOLGE;
  const b: DunyaBaglami = {
    renderer, sahne, kademe, bolge, veriKoku: '', test, dongu: donguDenetimiKur(), kuyruk: kareButcesiKur(),
    orijin: kayanOrijinKur(bolge.orijin), varlik: varlikKur(renderer), ses: sesKur(),
  };
  const gorsel = await gorselKur(b);

  const merkez = { e: ANALITIK.merkez.e, n: ANALITIK.merkez.n, h: bolge.orijin.h };
  const arazi = new Mesh(araziAgi(merkez, 2, 60_000, 320, 720), new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  arazi.receiveShadow = true;
  sahne.add(arazi);
  // Ölçek için 1,8 m'lik kapsül (gölge düşürür)
  const insan = new Mesh(new CapsuleGeometry(0.3, 1.2, 4, 12), new MeshStandardMaterial({ color: 0x6a5646, roughness: 0.8 }));
  insan.position.set(1.2, analitikYukseklik(merkez.e + 1.2, merkez.n + 6) - merkez.h + 0.9, -6);
  insan.castShadow = true;
  sahne.add(insan);

  const kamera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 70_000);
  const azimut = Number(p.get('azimut') ?? 36.3) * DERECE;
  const egim = Number(p.get('egim') ?? 3) * DERECE;
  kamera.position.set(0, analitikYukseklik(merkez.e, merkez.n) - merkez.h + 1.7, 0);
  kamera.lookAt(new Vector3(Math.sin(azimut) * Math.cos(egim), Math.sin(egim), -Math.cos(azimut) * Math.cos(egim)).add(kamera.position));
  const boyutla = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.aspect = innerWidth / Math.max(innerHeight, 1);
    kamera.updateProjectionMatrix();
  };
  addEventListener('resize', boyutla);

  let kare = 0;
  const ciz = () => {
    requestAnimationFrame(ciz);
    gorsel.guncelle(kamera);
    renderer.info.reset();
    gorsel.ciz(sahne, kamera);
    if (++kare === 3) test?.durum('hazir');
  };
  requestAnimationFrame(ciz);
}

baslat().catch((h: unknown) => {
  console.error('ışık denemesi:', h);
  test?.durum('hata', h instanceof Error ? h.message : String(h));
});
