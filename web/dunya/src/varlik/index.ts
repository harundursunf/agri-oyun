// S0 saplaması → P1. Varlık yükleyici (MIMARI.md §6.1): her URL bir kez yüklenir.
//
// Saplama: glTF (Meshopt/KTX2'siz) ve tekil doku. dokuDizisi ve ortam (HDR → PMREM) P1'in işi.

import type { DataArrayTexture, CompressedArrayTexture, Texture, WebGLRenderer } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { VarlikYukleyici } from '../cekirdek/arayuzler.ts';

export function varlikKur(_renderer: WebGLRenderer): VarlikYukleyici {
  const gltflar = new Map<string, Promise<GLTF>>();
  const dokular = new Map<string, Promise<Texture>>();
  return {
    gltf(url) {
      let p = gltflar.get(url);
      if (!p) {
        p = import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().loadAsync(url));
        gltflar.set(url, p);
      }
      return p;
    },
    doku(url, renk) {
      let p = dokular.get(url);
      if (!p) {
        p = import('three').then(async ({ TextureLoader, SRGBColorSpace }) => {
          const d = await new TextureLoader().loadAsync(url);
          if (renk) d.colorSpace = SRGBColorSpace;
          return d;
        });
        dokular.set(url, p);
      }
      return p;
    },
    dokuDizisi(): Promise<DataArrayTexture | CompressedArrayTexture> {
      return Promise.reject(new Error('varlik.dokuDizisi: S0 saplaması, P1 yazacak'));
    },
    ortam(): Promise<Texture> {
      return Promise.reject(new Error('varlik.ortam: S0 saplaması, P1 yazacak'));
    },
    birak(url) {
      void dokular.get(url)?.then((d) => d.dispose());
      dokular.delete(url);
      gltflar.delete(url);
    },
  };
}
