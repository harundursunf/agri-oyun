// ?tarz=sade: düz renkli, köşeli (low-poly) deneme görünümü. Arazi kendi gölgelendiricisinde (arazi/malzeme.ts,
// AGRI_SADE) boyanır; sahnedeki diğer ağlar (yapılar, karakter) üç bantlı çizgi film ışığına (MeshToonMaterial)
// geçirilir, dokuları korunur.
import { DataTexture, MeshToonMaterial, NearestFilter, RedFormat, type Material, type Mesh, type Object3D } from 'three';

export function sadeTarzMi(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('tarz') === 'sade';
}

let bantlar: DataTexture | null = null;
function bantDokusu(): DataTexture {
  if (bantlar) return bantlar;
  bantlar = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat);
  bantlar.minFilter = bantlar.magFilter = NearestFilter;
  bantlar.needsUpdate = true;
  return bantlar;
}

/** Sahnedeki standart malzemeleri çizgi film malzemesine çevirir (arazi hariç; zaten çevrilenler atlanır) */
export function sadeyeCevir(kok: Object3D): void {
  const donusum = new Map<Material, Material>();
  kok.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.material) return;
    const cevir = (mt: Material): Material => {
      const s = mt as Material & { isMeshStandardMaterial?: boolean; name: string };
      if (!s.isMeshStandardMaterial || s.name === 'arazi') return mt;
      let t = donusum.get(mt);
      if (!t) {
        const st = mt as unknown as { color: MeshToonMaterial['color']; map: MeshToonMaterial['map']; transparent: boolean; opacity: number; alphaTest: number; side: MeshToonMaterial['side']; clippingPlanes: MeshToonMaterial['clippingPlanes']; polygonOffset: boolean; polygonOffsetFactor: number; polygonOffsetUnits: number };
        const toon = new MeshToonMaterial({
          color: st.color, map: st.map, gradientMap: bantDokusu(), transparent: st.transparent, opacity: st.opacity,
          alphaTest: st.alphaTest, side: st.side,
        });
        toon.clippingPlanes = st.clippingPlanes;
        toon.polygonOffset = st.polygonOffset;
        toon.polygonOffsetFactor = st.polygonOffsetFactor;
        toon.polygonOffsetUnits = st.polygonOffsetUnits;
        toon.name = `${mt.name}-sade`;
        t = toon;
        donusum.set(mt, t);
      }
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(cevir) : cevir(m.material);
  });
}
