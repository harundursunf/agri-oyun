// MakeHuman GLB → oyun GLB: malzeme düzeltme + doku küçültme/WebP + meshopt. node oyun-karakter.mjs <girdi> <cikti>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [girdi, cikti] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(girdi);
for (const m of doc.getRoot().listMaterials()) {
  const ad = m.getName().toLowerCase();
  const tuylu = /eyebrow|eyelash|short0|hair|high-poly|low-poly/.test(ad);
  if (tuylu) { m.setAlphaMode('MASK').setAlphaCutoff(0.45).setDoubleSided(true); }
  else { m.setAlphaMode('OPAQUE').setDoubleSided(false); }
}
await doc.transform(
  dedup(), prune(), resample(), weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(cikti, doc);
console.log('yazildi', cikti);
