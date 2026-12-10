// Gölge lekesi (MIMARI.md §6.6, §6.7): düşük kademede (gölge haritası yokken) karakterin altında, zemine
// yatırılmış yumuşak kenarlı koyu bir düzlem. Zemin normaline hizalanır; karakter yerden yükseldikçe solar.

import { DataTexture, Mesh, MeshBasicMaterial, PlaneGeometry, RGBAFormat, Quaternion, Vector3, type Vector3Like } from 'three';

const BOY = 64;
/** Leke çapı (m) ve en koyu opaklık [görsel ayar] */
export const LEKE = { cap: 0.95, opaklik: 0.42, sonmeYuksekligi: 1.5 } as const;

function lekeDokusu(): DataTexture {
  const veri = new Uint8Array(BOY * BOY * 4);
  for (let j = 0; j < BOY; j++) {
    for (let i = 0; i < BOY; i++) {
      const x = ((i + 0.5) / BOY) * 2 - 1;
      const y = ((j + 0.5) / BOY) * 2 - 1;
      const r = Math.hypot(x, y);
      // Merkezde dolu, kenara doğru yumuşak düşüş (alfa haritası yeşil kanaldan okunur)
      const t = Math.min(1, Math.max(0, (r - 0.25) / 0.75));
      const a = Math.round(255 * (1 - t * t * (3 - 2 * t)));
      const o = (i + j * BOY) * 4;
      veri[o] = a;
      veri[o + 1] = a;
      veri[o + 2] = a;
      veri[o + 3] = 255;
    }
  }
  const d = new DataTexture(veri, BOY, BOY, RGBAFormat);
  d.needsUpdate = true;
  return d;
}

export interface GolgeLekesi {
  readonly nesne: Mesh;
  /** Zemindeki nokta ve normal (yerel); yukseklik: ayağın zeminden yüksekliği (m) */
  yerlestir(nokta: Readonly<Vector3Like>, normal: Readonly<Vector3Like>, yukseklik: number): void;
  birak(): void;
}

export function golgeLekesiKur(): GolgeLekesi {
  const malzeme = new MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: LEKE.opaklik,
    alphaMap: lekeDokusu(),
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const geo = new PlaneGeometry(LEKE.cap, LEKE.cap);
  geo.rotateX(-Math.PI / 2); // +y'ye bakar
  const nesne = new Mesh(geo, malzeme);
  nesne.name = 'oyuncu-golge-lekesi';
  nesne.renderOrder = 1;
  nesne.visible = false;
  const yukari = new Vector3(0, 1, 0);
  const n = new Vector3();
  const q = new Quaternion();
  return {
    nesne,
    yerlestir(nokta, normal, yukseklik) {
      n.set(normal.x, normal.y, normal.z).normalize();
      q.setFromUnitVectors(yukari, n);
      nesne.quaternion.copy(q);
      nesne.position.set(nokta.x, nokta.y, nokta.z).addScaledVector(n, 0.015);
      const sonum = Math.max(0, 1 - Math.max(0, yukseklik) / LEKE.sonmeYuksekligi);
      malzeme.opacity = LEKE.opaklik * sonum;
      const olcek = 1 + Math.max(0, yukseklik) * 0.25;
      nesne.scale.set(olcek, 1, olcek);
    },
    birak() {
      geo.dispose();
      malzeme.alphaMap?.dispose();
      malzeme.dispose();
    },
  };
}
