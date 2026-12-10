// Model önizleme (P7): bulutta üretilen GLB'leri sabit kamerayla, belirli klip karelerinde gösterir.
// Kullanıcı deneme karakterlerini bu görüntülere bakarak seçer (MIMARI.md §8.2, §15-3). Parametreler
// model.html başında. Işık "inceleme ışığı"dır (yüz okunsun diye güneş 55°'de); oyunun ışığı değildir.

import {
  AnimationMixer, Box3, BoxGeometry, Color, DirectionalLight, EdgesGeometry, HemisphereLight, LineBasicMaterial,
  LineSegments, Mesh, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, SkinnedMesh, SRGBColorSpace, Vector3, WebGLRenderer, type AnimationClip,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

type Gorunum = 'on' | 'yan' | 'arka' | 'ucceyrek' | 'yuz' | 'kus';
const GORUNUMLER: Gorunum[] = ['on', 'yan', 'arka', 'ucceyrek', 'yuz', 'kus'];

interface Panel {
  model: string;
  klip: string | null;
  oran: number | null;
  gorunum: Gorunum;
  sahne: Scene;
  kamera: PerspectiveCamera;
  kok: Object3D;
  mixer: AnimationMixer | null;
  klipNesnesi: AnimationClip | null;
  etiket: HTMLDivElement;
  /** Kamera çerçevesi: dinlenme duruşu ile klibin bütün karelerinin birleşik kutusu (bütün kareler aynı ölçekte
   * görünsün, koşuda arkaya uzanan bacak panelden taşmasın) */
  cerceve: Box3;
  /** tuvaldeki alan: x, y (üstten), genişlik, yükseklik */
  alan: [number, number, number, number];
}

const p = new URLSearchParams(location.search);
const modeller = (p.get('model') ?? 'model/deneme/oyuncu-male1591.glb').split(',').map((x) => x.trim()).filter(Boolean);
const klipAdi = p.get('klip');
const kareler = p.has('kare') ? p.get('kare')!.split(',').map(Number) : [null];
const duragan = p.has('kare');
const carpGoster = p.get('carp') === '1';
const html = document.documentElement;

function hata(ileti: string): void {
  html.dataset.durum = 'hata';
  const h = document.getElementById('hata')!;
  h.textContent = ileti;
  h.style.display = 'block';
  console.error(ileti);
}

const tuval = document.createElement('canvas');
document.body.prepend(tuval);
const cizici = new WebGLRenderer({ canvas: tuval, antialias: true, preserveDrawingBuffer: true });
cizici.setPixelRatio(1);
cizici.setSize(innerWidth, innerHeight, false);
cizici.outputColorSpace = SRGBColorSpace;
cizici.toneMapping = NeutralToneMapping;
cizici.toneMappingExposure = 1.0;
cizici.shadowMap.enabled = true;
cizici.shadowMap.type = PCFShadowMap;
cizici.setScissorTest(true);
const ortam = new PMREMGenerator(cizici).fromScene(new RoomEnvironment(), 0.04).texture;

const yukleyici = new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .setKTX2Loader(new KTX2Loader().setTranscoderPath(new URL('../basis/', location.href).href).detectSupport(cizici));

function adres(yol: string): string {
  return new URL('../' + yol.replace(/^\/+/, ''), location.href).href;
}

/** İskeletli ağların o anki duruştaki köşelerinden (CPU'da deri dönüşümüyle) sınır kutusu. */
function sinirKutusu(kok: Object3D, yalnizIskeletli = true): Box3 {
  kok.updateMatrixWorld(true);
  const kutu = new Box3();
  const v = new Vector3();
  kok.traverse((o) => {
    if (!o.visible) return;
    if (o instanceof SkinnedMesh) {
      o.skeleton.update();
      const konum = o.geometry.getAttribute('position');
      for (let i = 0; i < konum.count; i++) {
        o.getVertexPosition(i, v);
        kutu.expandByPoint(v.applyMatrix4(o.matrixWorld));
      }
    } else if (!yalnizIskeletli && o instanceof Mesh && !o.name.startsWith('carp_')) {
      kutu.expandByObject(o);
    }
  });
  return kutu;
}

function ucgenSay(kok: Object3D): { ucgen: number; cizim: number } {
  let ucgen = 0;
  let cizim = 0;
  kok.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible) return;
    const g = o.geometry;
    ucgen += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    cizim += Array.isArray(o.material) ? o.material.length : 1;
  });
  return { ucgen, cizim };
}

function isikKur(sahne: Scene, boyut: number): void {
  sahne.background = new Color(0x8d8a84);
  sahne.environment = ortam;
  sahne.environmentIntensity = 0.35;
  sahne.add(new HemisphereLight(0xd6dde3, 0x8c7c68, 1.0));
  const gunes = new DirectionalLight(0xfff3e2, 2.6);
  // İnceleme ışığı: önden-soldan, 55° yükseklikte (yaz öğlesinin tepe güneşi yüzü karartırdı)
  const yukseklik = (55 * Math.PI) / 180;
  const azimut = (30 * Math.PI) / 180;
  const uzak = boyut * 3;
  gunes.position.set(Math.sin(azimut) * Math.cos(yukseklik) * uzak, Math.sin(yukseklik) * uzak, Math.cos(azimut) * Math.cos(yukseklik) * uzak);
  gunes.castShadow = true;
  gunes.shadow.mapSize.set(2048, 2048);
  const s = boyut * 0.8;
  Object.assign(gunes.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: uzak * 3 });
  // Gölge sapması gölge haritasının texel boyuyla ölçeklenir: sarayda (≈125 m) sabit 2 cm'lik sapma avlu
  // döşemesinde ve duvarlarda şerit şerit gölge lekesi (shadow acne) bırakıyordu.
  const texel = (2 * s) / 2048;
  gunes.shadow.bias = -0.0004;
  gunes.shadow.normalBias = Math.max(0.02, texel * 1.5);
  sahne.add(gunes);
  const zemin = new Mesh(new PlaneGeometry(boyut * 8, boyut * 8), new MeshStandardMaterial({ color: 0xb3a892, roughness: 1 }));
  zemin.rotation.x = -Math.PI / 2;
  // Önizleme zemini modelin y = 0 yüzeyiyle (sarayın avlu döşemesi) aynı düzlemde olmasın: derinlik çakışması avluda
  // şerit şerit görünüyordu. Karakterde 4 mm, sarayda ≈25 cm aşağıda.
  zemin.position.y = -0.002 * boyut;
  zemin.receiveShadow = true;
  sahne.add(zemin);
}

function kameraKur(panel: Panel): void {
  const k = panel.kamera;
  const kutu = panel.cerceve;
  const merkez = kutu.getCenter(new Vector3());
  const boy = kutu.getSize(new Vector3());
  const yon: Record<Gorunum, Vector3> = {
    on: new Vector3(0, 0.08, 1), yan: new Vector3(1, 0.08, 0), arka: new Vector3(0, 0.08, -1),
    ucceyrek: new Vector3(0.75, 0.15, 1), yuz: new Vector3(0.25, 0.05, 1), kus: new Vector3(0.9, 0.75, 1.1),
  };
  const d = yon[panel.gorunum].clone().normalize();
  if (panel.gorunum === 'yuz') {
    let bas: Object3D | undefined;
    panel.kok.traverse((o) => { if (!bas && /^head$/i.test(o.name)) bas = o; });
    const hedef = bas ? bas.getWorldPosition(new Vector3()).add(new Vector3(0, 0.07, 0)) : new Vector3(merkez.x, kutu.max.y - 0.13, merkez.z);
    k.position.copy(hedef).addScaledVector(d, 0.75);
    k.lookAt(hedef);
  } else if (boy.length() > 20) {
    // Yapılar: sınır küresine sığdır
    const yari = (k.fov * Math.PI) / 360;
    const r = boy.length() / 2;
    const uzaklik = r / Math.sin(Math.min(yari, Math.atan(Math.tan(yari) * k.aspect))) * 0.92;
    k.position.copy(merkez).addScaledVector(d, uzaklik);
    k.lookAt(merkez);
  } else {
    const yari = (k.fov * Math.PI) / 360;
    const yatay = Math.max(boy.x, boy.z);
    const uzaklik = Math.max((boy.y * 0.58) / Math.tan(yari), (yatay * 0.62) / (Math.tan(yari) * k.aspect)) + yatay * 0.5;
    k.position.copy(merkez).addScaledVector(d, uzaklik);
    k.lookAt(merkez);
  }
  k.near = 0.05;
  k.far = 5000;
  k.updateProjectionMatrix();
}

/** Yüklenen modeller (model yolu → glTF) */
const gltflar = new Map<string, GLTF>();
const gltfBul = (m: string): GLTF => gltflar.get(m)!;

/** Klibin n anında (iskeletli ağlar) sınır kutularının birleşimi ve en alt noktası. */
function klipKutusu(gltf: GLTF, klip: AnimationClip, n: number): { kutu: Box3; enAlt: number; enAltZaman: number; enUst: number } {
  const kok = SkeletonUtils.clone(gltf.scene);
  const mixer = new AnimationMixer(kok);
  mixer.clipAction(klip).play();
  const kutu = new Box3();
  let enAlt = Infinity;
  let enAltZaman = 0;
  let enUst = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (i / (n - 1)) * klip.duration : 0;
    mixer.setTime(t);
    const k = sinirKutusu(kok);
    kutu.union(k);
    if (k.min.y < enAlt) {
      enAlt = k.min.y;
      enAltZaman = t;
    }
    enUst = Math.max(enUst, k.max.y);
  }
  mixer.stopAllAction();
  return { kutu, enAlt, enAltZaman, enUst };
}

/** Dokularda anizotropik süzme: yatık bakılan döşeme ve duvarlarda mip seviyesi bulanıklaşıp şeritlenmesin. */
function anizotropi(kok: Object3D): void {
  const en = cizici.capabilities.getMaxAnisotropy();
  kok.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const d of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) if (d) d.anisotropy = en;
    }
  });
}

async function kur(): Promise<Panel[]> {
  const gorunumler = (p.get('gorunum') ?? '').split(',').filter(Boolean) as Gorunum[];
  for (const g of gorunumler) if (!GORUNUMLER.includes(g)) throw new Error(`bilinmeyen görünüm: ${g}`);
  for (const m of modeller) {
    const g = await yukleyici.loadAsync(adres(m));
    anizotropi(g.scene);
    gltflar.set(m, g);
  }
  const paneller: Panel[] = [];
  for (const m of modeller) {
    const gltf = gltflar.get(m)!;
    const gl = gorunumler.length ? gorunumler : [/saray/.test(m) ? 'kus' : 'on'] as Gorunum[];
    // Çerçeve model başına bir kez: dinlenme kutusu, klip varsa klibin bütün kareleriyle birleşik
    const cerceve = sinirKutusu(SkeletonUtils.clone(gltf.scene), false);
    const klipNesnesi = klipAdi ? gltf.animations.find((a) => a.name === klipAdi) ?? null : null;
    if (klipAdi && !klipNesnesi) throw new Error(`${m}: klip yok: ${klipAdi} (var: ${gltf.animations.map((a) => a.name).join(', ')})`);
    if (klipNesnesi) cerceve.union(klipKutusu(gltf, klipNesnesi, 24).kutu);
    for (const oran of kareler) {
      for (const gorunum of gl) {
        const kok = SkeletonUtils.clone(gltf.scene);
        let mixer: AnimationMixer | null = null;
        if (klipNesnesi) {
          mixer = new AnimationMixer(kok);
          mixer.clipAction(klipNesnesi).play();
          mixer.setTime((oran ?? 0) * klipNesnesi.duration);
        }
        kok.traverse((o) => {
          if (o instanceof Mesh) {
            if (o.name.startsWith('carp_')) {
              o.visible = false;
              if (carpGoster) {
                const kenar = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: 0x9b2d20 }));
                const k = new Box3().setFromObject(o);
                k.getCenter(kenar.position);
                k.getSize(kenar.scale);
                kok.add(kenar);
              }
              return;
            }
            o.castShadow = true;
            o.receiveShadow = true;
            o.frustumCulled = false;
            // MASK (saç, kaş, kirpik): kenarlar alfa-kapsama ile yumuşar (MSAA açık); oyun da aynısını yapmalı
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
              if (m.alphaTest > 0) m.alphaToCoverage = true;
            }
          }
        });
        const sahne = new Scene();
        sahne.add(kok);
        const kutu = sinirKutusu(kok, false);
        isikKur(sahne, Math.max(2, kutu.getSize(new Vector3()).length()));
        const etiket = document.createElement('div');
        etiket.className = 'etiket';
        document.body.append(etiket);
        paneller.push({ model: m, klip: klipAdi, oran, gorunum, sahne, kamera: new PerspectiveCamera(/saray/.test(m) ? 40 : 28, 1), kok, mixer, klipNesnesi, etiket, cerceve: cerceve.clone(), alan: [0, 0, 1, 1] });
      }
    }
  }
  return paneller;
}

function yerlesim(paneller: Panel[]): void {
  const satir = modeller.length;
  const sutun = Math.ceil(paneller.length / satir);
  const W = innerWidth;
  const H = innerHeight;
  cizici.setSize(W, H, false);
  paneller.forEach((pn, i) => {
    const x = (i % sutun) * (W / sutun);
    const y = Math.floor(i / sutun) * (H / satir);
    pn.kamera.aspect = W / sutun / (H / satir);
    pn.alan = [x, y, W / sutun, H / satir];
    kameraKur(pn);
    pn.etiket.style.left = `${x + 8}px`;
    pn.etiket.style.top = `${y + 8}px`;
    const { ucgen } = ucgenSay(pn.kok);
    const ad = pn.model.split('/').pop()!.replace(/\.glb$/, '');
    const zaman = pn.klipNesnesi && pn.oran !== null ? ` · ${pn.oran.toLocaleString('tr-TR')} (${(pn.oran * pn.klipNesnesi.duration).toFixed(2)} s)` : '';
    pn.etiket.textContent = `${ad} · ${pn.klip ?? 'dinlenme'}${zaman} · ${pn.gorunum} · ${Math.round(ucgen).toLocaleString('tr-TR')} üçgen`;
  });
}

function ciz(paneller: Panel[]): void {
  const H = innerHeight;
  for (const pn of paneller) {
    const [x, y, w, h] = pn.alan;
    cizici.setViewport(x, H - y - h, w, h);
    cizici.setScissor(x, H - y - h, w, h);
    cizici.render(pn.sahne, pn.kamera);
  }
}

try {
  const paneller = await kur();
  yerlesim(paneller);
  ciz(paneller);
  const kutuOzeti = (i = 0) => {
    const k = sinirKutusu(paneller[i].kok);
    const s = k.getSize(new Vector3());
    return { min: k.min.toArray(), max: k.max.toArray(), boy: s.y, en: s.x, derinlik: s.z };
  };
  (window as unknown as { __agriTest: unknown }).__agriTest = {
    model: {
      sinirKutusu: kutuOzeti,
      paneller: () => paneller.map((pn, i) => ({
        model: pn.model, klip: pn.klip, oran: pn.oran, gorunum: pn.gorunum, ...ucgenSay(pn.kok),
        sure: pn.klipNesnesi?.duration ?? null, kutu: kutuOzeti(i),
      })),
      /** Panelin klibinde 30 fps'lik her karede iskeletli ağların en alt ve en üst noktası (m). */
      klipTabani: (i = 0) => {
        const pn = paneller[i];
        if (!pn.klipNesnesi) return null;
        const n = Math.round(pn.klipNesnesi.duration * 30) + 1;
        const r = klipKutusu(gltfBul(pn.model), pn.klipNesnesi, n);
        return { kare: n, enAlt: r.enAlt, enAltZaman: r.enAltZaman, enUst: r.enUst };
      },
    },
  };
  addEventListener('resize', () => { yerlesim(paneller); ciz(paneller); });
  if (!duragan && paneller.some((pn) => pn.mixer)) {
    let once = performance.now();
    const dongu = (t: number) => {
      const dt = (t - once) / 1000;
      once = t;
      for (const pn of paneller) pn.mixer?.update(dt);
      ciz(paneller);
      requestAnimationFrame(dongu);
    };
    requestAnimationFrame(dongu);
  }
  requestAnimationFrame(() => { html.dataset.durum = 'hazir'; });
} catch (h) {
  hata(`model yüklenemedi: ${(h as Error).message}`);
}
