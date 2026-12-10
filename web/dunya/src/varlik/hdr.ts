// .hdr (Radiance RGBE) yükleme. P1. HDRLoader dinamik içe aktarılır (ilk paket küçük kalsın).
//
// Döner: HalfFloat RGBA DataTexture, flipY açık (dosyanın ilk satırı = başucu). three'nin eşdikdörtgen
// (equirect) düzeni: u = atan2(z, x)/2π + 0,5; v = asin(y)/π + 0,5 (common.glsl equirectUv).

import { DataUtils, HalfFloatType, type DataTexture } from 'three';

export async function hdrYukle(url: string): Promise<DataTexture> {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const doku = await new HDRLoader().setDataType(HalfFloatType).loadAsync(url);
  doku.name = url.split('/').pop() ?? url;
  return doku;
}

/** HalfFloat → float çözme tablosu (65.536 giriş; bir kez kurulur) */
let tablo: Float32Array | null = null;
export function yarimTablosu(): Float32Array {
  if (!tablo) {
    tablo = new Float32Array(65_536);
    for (let i = 0; i < 65_536; i++) tablo[i] = DataUtils.fromHalfFloat(i);
  }
  return tablo;
}

/** float → HalfFloat (three'nin tablolu dönüşümü) */
export function yarima(x: number): number {
  return DataUtils.toHalfFloat(x);
}
