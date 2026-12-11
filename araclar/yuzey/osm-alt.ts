// Yol boyası için OSM alt kümesi: üretimin okuduğu nesneler git'te durur (araclar/yuzey/anlik/osm-saray-yolu.json).
//
// Tam Overpass anlık görüntüsü (onbellek/osm/dogubayazit-8km.json) yeniden indirilemez (Overpass her zaman bugünkü
// veriyi verir). Bu yüzden temiz makinede ve GitHub'da 'npm run yuzey' ham OSM olmadan çalışsın diye gereken nesneler
// bu araçla BELİRLEYİCİ olarak çıkarılır ve sha256'sıyla depoya girer (kaynaklar.json 'osm'). Seçim:
//   - etiketleri ref=04-28 ve name="İshak Paşa Sarayı yolu" olan way'ler (köprüler dahil)
//   - saray ana girişi node 14122206741 (entrance=main; bolgeler.json tetiğinin kaynağı)
// Nesneler anlık görüntüdeki sırasıyla ve hiç değiştirilmeden yazılır.
//
//   node araclar/yuzey/osm-alt.ts             tam anlık görüntüden alt kümeyi yazar; sha256 ve baytı basar
//   node araclar/yuzey/osm-alt.ts --denetle   yeniden üretir ve git'tekiyle karşılaştırır (fark varsa 1)
//
// Lisans: ODbL 1.0, © OpenStreetMap katkıda bulunanları. Alt küme türetilmiş veritabanıdır; aynı lisansla dağıtılır.

import fs from 'node:fs';
import path from 'node:path';
import { ONBELLEK } from '../yollar.ts';
import { ANLIK_KLASORU, argumanlar, baytSha256 } from './arac.ts';

export const OSM_ALT_DOSYASI = path.join(ANLIK_KLASORU, 'osm-saray-yolu.json');
export const TAM_ANLIK = 'osm/dogubayazit-8km.json';

export const SECIM = {
  yol: { ref: '04-28', name: 'İshak Paşa Sarayı yolu' } as Record<string, string>,
  giris: 14122206741,
};

export interface OsmEleman {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  [k: string]: unknown;
}
export interface OsmVerisi { version?: number; generator?: string; osm3s?: Record<string, string>; elements: OsmEleman[]; [k: string]: unknown }

export function altKume(osm: Readonly<OsmVerisi>): OsmEleman[] {
  const tutar = (e: OsmEleman) => Object.entries(SECIM.yol).every(([k, v]) => e.tags?.[k] === v);
  const l = osm.elements.filter((e) => (e.type === 'way' && tutar(e)) || (e.type === 'node' && e.id === SECIM.giris));
  if (!l.some((e) => e.type === 'way')) throw new Error('OSM: saray yolu way\'i yok');
  if (!l.some((e) => e.type === 'node')) throw new Error(`OSM: node ${SECIM.giris} yok`);
  return l;
}

export function altKumeMetni(osm: Readonly<OsmVerisi>, kaynakSha: string, kaynakBayt: number): string {
  const l = altKume(osm);
  const cikti = {
    version: osm.version,
    generator: osm.generator,
    osm3s: osm.osm3s,
    altKume: {
      kaynak: { dosya: TAM_ANLIK, sha256: kaynakSha, bayt: kaynakBayt, zaman: osm.osm3s?.timestamp_osm_base },
      arac: 'araclar/yuzey/osm-alt.ts',
      secim: SECIM,
      lisans: 'ODbL 1.0; © OpenStreetMap katkıda bulunanları',
    },
    elements: l,
  };
  // her öğe tek satırda: küçük ve satır satır karşılaştırılabilir
  const govde = l.map((e) => '    ' + JSON.stringify(e)).join(',\n');
  const bas = JSON.stringify({ ...cikti, elements: [] }, null, 2).replace(/"elements": \[\]\n\}$/, '"elements": [\n');
  return `${bas}${govde}\n  ]\n}\n`;
}

if (import.meta.main) {
  const a = argumanlar();
  const tam = path.join(ONBELLEK, TAM_ANLIK);
  const ham = fs.readFileSync(tam);
  const metin = altKumeMetni(JSON.parse(ham.toString('utf8')) as OsmVerisi, baytSha256(ham), ham.byteLength);
  if (a.var('denetle')) {
    const git = fs.readFileSync(OSM_ALT_DOSYASI, 'utf8');
    if (git !== metin) {
      console.error('osm-alt: git\'teki alt küme yeniden üretilenle aynı değil');
      process.exit(1);
    }
    console.log('osm-alt: aynı');
  } else {
    fs.mkdirSync(ANLIK_KLASORU, { recursive: true });
    fs.writeFileSync(OSM_ALT_DOSYASI, metin);
    console.log(`${OSM_ALT_DOSYASI}: ${Buffer.byteLength(metin)} bayt, sha256 ${baytSha256(metin)}`);
  }
}
