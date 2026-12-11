// postinstall: three'nin KTX2 (Basis) dönüştürücüsünü statik/basis/ altına kopyalar (git dışı). S0 → P1.
// Not (P1, three r187): KTX2Loader dönüştürücüyü kendisi new URL(…, import.meta.url) ile gösteriyor; Vite onu
// hash'li adla assets/'e paketliyor ve 3B dünya (web/dunya/src/varlik/) yol VERMEDEN onu kullanıyor. Bu kopya
// yalnız setTranscoderPath('…/basis/') ile yolu elle veren sayfalar için durur; bütünleştirmede kimse
// kullanmıyorsa kaldırılabilir (MIMARI.md §3).
//   node araclar/kopyala-basis.ts

import fs from 'node:fs';
import path from 'node:path';
import { DEPO_KOKU, STATIK } from './yollar.ts';

const kaynak = path.join(DEPO_KOKU, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'basis');
const hedef = path.join(STATIK, 'basis');
const dosyalar = ['basis_transcoder.js', 'basis_transcoder.wasm'];

if (!fs.existsSync(kaynak)) {
  // three kurulmamışsa kurulumu bozma; yalnız uyar
  console.warn(`kopyala-basis: ${kaynak} yok, atlandı`);
} else {
  fs.mkdirSync(hedef, { recursive: true });
  for (const d of dosyalar) fs.copyFileSync(path.join(kaynak, d), path.join(hedef, d));
  console.log(`kopyala-basis: ${dosyalar.length} dosya → ${path.relative(DEPO_KOKU, hedef)}`);
}
