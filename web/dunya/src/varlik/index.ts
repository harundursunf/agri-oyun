// Varlık yükleyici (MIMARI.md §6.1, §6.4). P1.
//
// - glTF: GLTFLoader + MeshoptDecoder + KTX2Loader (detectSupport ile GPU'nun sıkıştırma biçimi seçilir).
//   Basis dönüştürücüsü: three r187'de KTX2Loader onu new URL(…, import.meta.url) ile kendisi gösteriyor; Vite
//   paketleyip hash'li adla assets/'e koyuyor (değişmez önbellek, Capacitor'da çevrimdışı). Bu yüzden yol
//   verilmez; postinstall'ın statik/basis/ kopyası yalnız yolu elle veren sayfalar için durur.
// - doku(url): .ktx2 ise KTX2Loader, değilse TextureLoader; renk dokusu sRGB.
// - dokuDizisi(urller): JPG/WebP katmanları işçide (dokuIsci.ts) OffscreenCanvas ile çözülür ve tek bir
//   DataArrayTexture'a konur. İleride KTX2 dizileriyle CompressedArrayTexture.
// - ortam(url): .hdr → PMREM (HDR yükleme varlik/hdr.ts).
// - Her anahtar bir kez yüklenir; her istek başvuru sayacını bir artırır, birak() bir azaltır, sıfırda GPU
//   kaynakları bırakılır. Anahtar url'dir; dokuDizisi için dokuDizisiAnahtari(...) (dönen dokunun
//   userData.varlikAnahtari'nda da yazar).
// - Bütün yükleyiciler dinamik içe aktarılır: dunya sayfasının ilk JS'i küçük kalır (araclar/dogrula/boyut.ts).

import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PMREMGenerator, RepeatWrapping,
  SRGBColorSpace, TextureLoader, UnsignedByteType, RGBAFormat,
} from 'three';
import type { CompressedArrayTexture, Material, Mesh, Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import type { VarlikYukleyici } from '../cekirdek/arayuzler.ts';
import { hdrYukle } from './hdr.ts';

interface Kayit {
  sayac: number;
  vaat: Promise<unknown>;
  /** Sayaç sıfıra inince */
  bosalt(): void;
}

export function dokuDizisiAnahtari(urller: readonly string[], renk: boolean, boy: number): string {
  return `dizi:${boy}:${renk ? 'srgb' : 'dogrusal'}:${urller.join('|')}`;
}

/** Bir glTF sahnesinin GPU kaynaklarını bırakır */
function gltfBirak(g: GLTF): void {
  const dokular = new Set<Texture>();
  const malzemeler = new Set<Material>();
  g.scene.traverse((n) => {
    const m = n as Mesh;
    if (m.geometry) m.geometry.dispose();
    const ml = m.material;
    if (ml) for (const x of Array.isArray(ml) ? ml : [ml]) malzemeler.add(x);
  });
  for (const m of malzemeler) {
    for (const deger of Object.values(m)) if ((deger as Texture | null)?.isTexture) dokular.add(deger as Texture);
    m.dispose();
  }
  for (const d of dokular) d.dispose();
}

export function varlikKur(renderer: WebGLRenderer): VarlikYukleyici {
  const kayitlar = new Map<string, Kayit>();

  function al<T>(anahtar: string, yukle: () => Promise<T>, bosalt: (d: T) => void): Promise<T> {
    let k = kayitlar.get(anahtar);
    if (!k) {
      const vaat = yukle();
      const yeni: Kayit = {
        sayac: 0,
        vaat,
        bosalt: () => void vaat.then(bosalt, () => undefined),
      };
      // Yükleme başarısızsa kayıt silinir: sonraki istek yeniden dener
      vaat.catch(() => {
        if (kayitlar.get(anahtar) === yeni) kayitlar.delete(anahtar);
      });
      kayitlar.set(anahtar, yeni);
      k = yeni;
    }
    k.sayac++;
    return k.vaat as Promise<T>;
  }

  let ktx2: Promise<KTX2Loader> | null = null;
  function ktx2Al(): Promise<KTX2Loader> {
    ktx2 ??= import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => new KTX2Loader().detectSupport(renderer));
    return ktx2;
  }

  let gltfYukleyici: Promise<GLTFLoader> | null = null;
  function gltfAl(): Promise<GLTFLoader> {
    gltfYukleyici ??= Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      ktx2Al(),
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }, k]) => {
      const y = new GLTFLoader();
      y.setMeshoptDecoder(MeshoptDecoder);
      y.setKTX2Loader(k);
      return y;
    });
    return gltfYukleyici;
  }

  // dokuDizisi işçisi: tek işçi, istekler kimlikle eşlenir
  let isci: Worker | null = null;
  let kimlikSayaci = 0;
  const bekleyenler = new Map<number, { coz: (v: Uint8ClampedArray) => void; reddet: (h: Error) => void }>();
  function katmanCoz(url: string, boy: number): Promise<Uint8ClampedArray> {
    if (!isci) {
      isci = new Worker(new URL('./dokuIsci.ts', import.meta.url), { type: 'module', name: 'doku-isci' });
      isci.onmessage = (e: MessageEvent<{ kimlik: number; veri?: Uint8ClampedArray; hata?: string }>) => {
        const b = bekleyenler.get(e.data.kimlik);
        if (!b) return;
        bekleyenler.delete(e.data.kimlik);
        if (e.data.veri) b.coz(e.data.veri);
        else b.reddet(new Error(`doku çözülemedi: ${e.data.hata ?? '?'}`));
      };
    }
    const kimlik = ++kimlikSayaci;
    return new Promise((coz, reddet) => {
      bekleyenler.set(kimlik, { coz, reddet });
      // İşçi sayfanın adresine göre değil kendi adresine göre çözer: mutlak adres gönderilir
      isci!.postMessage({ kimlik, url: new URL(url, location.href).href, boy });
    });
  }

  const pmremHedefleri = new WeakMap<Texture, WebGLRenderTarget>();

  return {
    gltf(url) {
      return al(url, async () => (await gltfAl()).loadAsync(url), gltfBirak);
    },

    doku(url, renk) {
      return al<Texture>(
        url,
        async () => {
          const d = /\.ktx2$/i.test(url) ? await (await ktx2Al()).loadAsync(url) : await new TextureLoader().loadAsync(url);
          d.colorSpace = renk ? SRGBColorSpace : NoColorSpace;
          d.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          d.userData.varlikAnahtari = url;
          return d;
        },
        (d) => d.dispose(),
      );
    },

    dokuDizisi(urller, renk, boy): Promise<DataArrayTexture | CompressedArrayTexture> {
      const anahtar = dokuDizisiAnahtari(urller, renk, boy);
      return al<DataArrayTexture>(
        anahtar,
        async () => {
          if (urller.length === 0) throw new Error('dokuDizisi: boş liste');
          const katman = boy * boy * 4;
          const veri = new Uint8Array(katman * urller.length);
          const parcalar = await Promise.all(urller.map((u) => katmanCoz(u, boy)));
          parcalar.forEach((p, i) => veri.set(p, i * katman));
          const d = new DataArrayTexture(veri, boy, boy, urller.length);
          d.format = RGBAFormat;
          d.type = UnsignedByteType;
          d.colorSpace = renk ? SRGBColorSpace : NoColorSpace;
          d.wrapS = d.wrapT = RepeatWrapping;
          d.magFilter = LinearFilter;
          d.minFilter = LinearMipmapLinearFilter;
          d.generateMipmaps = true;
          d.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          d.userData.varlikAnahtari = anahtar;
          d.needsUpdate = true;
          return d;
        },
        (d) => d.dispose(),
      );
    },

    ortam(url) {
      return al<Texture>(
        url,
        async () => {
          const esdik = await hdrYukle(url);
          const pmrem = new PMREMGenerator(renderer);
          try {
            const hedef = pmrem.fromEquirectangular(esdik);
            hedef.texture.userData.varlikAnahtari = url;
            pmremHedefleri.set(hedef.texture, hedef);
            return hedef.texture;
          } finally {
            pmrem.dispose();
            esdik.dispose();
          }
        },
        (d) => (pmremHedefleri.get(d) ?? d).dispose(),
      );
    },

    birak(anahtar) {
      const k = kayitlar.get(anahtar);
      if (!k) return;
      k.sayac--;
      if (k.sayac <= 0) {
        kayitlar.delete(anahtar);
        k.bosalt();
      }
    },
  };
}
