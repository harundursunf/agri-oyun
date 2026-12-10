// OSM alt kümesi: üretimin gerçekten okuduğu OSM nesneleri git'te durur (araclar/arazi/anlik/osm-dogubayazit.json).
//
// Tam Overpass anlık görüntüsü (onbellek/osm/dogubayazit-8km.json, 1,6 MB) yeniden indirilemez: Overpass her zaman
// bugünkü veriyi verir. Bu yüzden temiz makinede ve GitHub'da 'npm run arazi' ham önbellek olmadan çalışsın diye
// gereken alt küme bu araçla tam anlık görüntüden BELİRLEYİCİ olarak çıkarılır ve sha256'sıyla depoya girer.
// Seçim araclar/veri/duzeltmeler.geojson'dan gelir:
//   - 'yol' düzeltmeleri: osmSecim.etiketlerinin hepsini tutan way'ler (köprüler dahil; üretim onları kendisi atlar)
//   - 'platform' düzeltmeleri: 'osm: relation/N' relation'ı ve üye way'leri
//   - entrance=main düğümlerinin hepsi (tetik en yakın girişi seçer, diğerleri raporlanır)
// Nesneler anlık görüntüdeki sırasıyla ve hiçbir alanı değiştirilmeden yazılır.
//
//   node araclar/arazi/osm-alt.ts             tam anlık görüntüden alt kümeyi yazar; sha256 ve baytı basar
//   node araclar/arazi/osm-alt.ts --denetle   yeniden üretir ve git'tekiyle bayt bayt karşılaştırır (fark varsa 1)
// Tam anlık görüntü yalnız ayrıştırılır (güvenilmez veri); içinden hiçbir şey çalıştırılmaz.
//
// Lisans: ODbL 1.0, © OpenStreetMap katkıda bulunanları. Alt küme, ODbL'nin "türetilmiş veritabanı"dır; aynı lisansla
// ve atıfla dağıtılır (dosyadaki osm3s.copyright ve altKume.lisans alanları).

import fs from 'node:fs';
import path from 'node:path';
import { ARAC_VERI, DEPO_KOKU, ONBELLEK } from '../yollar.ts';
import { ANLIK_KLASORU, argumanlar, baytSha256, dosyaSha256, kaynaklariOku } from './arac.ts';
import type { OsmEleman, OsmVerisi } from './osm.ts';

export const OSM_ALT_DOSYASI = path.join(ANLIK_KLASORU, 'osm-dogubayazit.json');

export interface AltKumeSecimi {
  /** her öğe için: etiketlerin hepsini tutan way'ler */
  yollar: Record<string, string>[];
  /** relation kimlikleri; relation ve üye way'leri alınır */
  iliskiler: number[];
  /** her öğe için: etiketlerin hepsini tutan düğümler */
  dugumler: Record<string, string>[];
}

interface DuzeltmeOzelligiOsm {
  id: string;
  tur: string;
  osmSecim?: { etiketler: Record<string, string> };
  osm?: string;
}

/** duzeltmeler.geojson'dan seçim; entrance=main düğümleri her zaman alınır */
export function secimiKur(geo: { features: { properties: DuzeltmeOzelligiOsm }[] }): AltKumeSecimi {
  const s: AltKumeSecimi = { yollar: [], iliskiler: [], dugumler: [{ entrance: 'main' }] };
  for (const { properties: p } of geo.features) {
    if (p.tur === 'yol') {
      if (!p.osmSecim?.etiketler) throw new Error(`duzeltmeler.geojson: ${p.id} osmSecim.etiketler yok`);
      s.yollar.push(p.osmSecim.etiketler);
    } else if (p.tur === 'platform') {
      const m = /^relation\/(\d+)$/.exec(p.osm ?? '');
      if (!m) throw new Error(`duzeltmeler.geojson: ${p.id} osm 'relation/N' değil`);
      s.iliskiler.push(Number(m[1]));
    }
  }
  return s;
}

const tutar = (e: OsmEleman, etiket: Record<string, string>) => Object.entries(etiket).every(([k, v]) => e.tags?.[k] === v);

/**
 * Seçimi tutan nesneler, anlık görüntüdeki sırasıyla. Seçimin bir parçası hiçbir nesne bulamazsa hata verir
 * (alt küme eksik kalmasın).
 */
export function osmAltKumesi(osm: Readonly<OsmVerisi>, s: Readonly<AltKumeSecimi>): OsmEleman[] {
  const uyeWayler = new Set<number>();
  for (const id of s.iliskiler) {
    const r = osm.elements.find((e) => e.type === 'relation' && e.id === id);
    if (!r?.members) throw new Error(`OSM relation ${id} yok`);
    for (const m of r.members) if (m.type === 'way') uyeWayler.add(m.ref);
  }
  const sonuc = osm.elements.filter((e) => {
    if (e.type === 'relation') return s.iliskiler.includes(e.id);
    if (e.type === 'way') return uyeWayler.has(e.id) || s.yollar.some((y) => tutar(e, y));
    return s.dugumler.some((d) => tutar(e, d));
  });
  for (const y of s.yollar) if (!sonuc.some((e) => e.type === 'way' && tutar(e, y))) throw new Error(`OSM: ${JSON.stringify(y)} etiketli way yok`);
  for (const d of s.dugumler) if (!sonuc.some((e) => e.type === 'node' && tutar(e, d))) throw new Error(`OSM: ${JSON.stringify(d)} etiketli düğüm yok`);
  for (const id of uyeWayler) if (!sonuc.some((e) => e.type === 'way' && e.id === id)) throw new Error(`OSM: relation üyesi way ${id} anlık görüntüde yok`);
  return sonuc;
}

export interface AltKumeBilgisi {
  kaynak: { dosya: string; sha256: string; bayt: number; sorgu: string; zaman: string };
  arac: string;
  secim: AltKumeSecimi;
  lisans: string;
}

/**
 * Alt küme dosyasının metni: Overpass JSON biçimi (version, generator, osm3s, elements) + altKume bilgisi.
 * Her nesne tek satır (git'te okunur ve satır satır karşılaştırılır); sonda satır sonu.
 */
export function altKumeMetni(osm: Readonly<OsmVerisi> & { version?: number; generator?: string }, elemanlar: readonly OsmEleman[], bilgi: AltKumeBilgisi): string {
  const bas = JSON.stringify({ version: osm.version, generator: osm.generator, osm3s: osm.osm3s, altKume: bilgi }, null, 2);
  const govde = elemanlar.map((e) => `    ${JSON.stringify(e)}`).join(',\n');
  return `${bas.slice(0, -2)},\n  "elements": [\n${govde}\n  ]\n}\n`;
}

/** Tam anlık görüntüden alt küme metnini kurar (kaynaklar.json'daki osm.kaynak sha256'sı denetlenir) */
export async function altKumeUret(): Promise<{ metin: string; eleman: number }> {
  const k = kaynaklariOku().osm;
  if (!k.kaynak?.dosya || !k.kaynak.sha256) throw new Error("kaynaklar.json: osm.kaynak (tam anlık görüntü) yok");
  const yol = path.join(ONBELLEK, k.kaynak.dosya);
  if (!fs.existsSync(yol)) throw new Error(`${yol} yok: tam anlık görüntü yalnız ana makinenin önbelleğinde (yeniden indirilemez)`);
  const sha = await dosyaSha256(yol);
  if (sha !== k.kaynak.sha256) throw new Error(`${yol}: sha256 ${sha}, beklenen ${k.kaynak.sha256}`);
  const osm = JSON.parse(fs.readFileSync(yol, 'utf8')) as OsmVerisi & { version?: number; generator?: string };
  const geo = JSON.parse(fs.readFileSync(path.join(ARAC_VERI, 'duzeltmeler.geojson'), 'utf8')) as { features: { properties: DuzeltmeOzelligiOsm }[] };
  const secim = secimiKur(geo);
  const elemanlar = osmAltKumesi(osm, secim);
  const bilgi: AltKumeBilgisi = {
    kaynak: { dosya: k.kaynak.dosya, sha256: sha, bayt: fs.statSync(yol).size, sorgu: k.kaynak.sorgu ?? '', zaman: osm.osm3s?.timestamp_osm_base ?? '' },
    arac: 'araclar/arazi/osm-alt.ts',
    secim,
    lisans: k.lisans ?? 'ODbL 1.0; © OpenStreetMap katkıda bulunanları',
  };
  return { metin: altKumeMetni(osm, elemanlar, bilgi), eleman: elemanlar.length };
}

if (import.meta.main) {
  const arg = argumanlar();
  try {
    const { metin, eleman } = await altKumeUret();
    const goreli = path.relative(DEPO_KOKU, OSM_ALT_DOSYASI).replaceAll('\\', '/');
    const sha = baytSha256(metin);
    const bayt = Buffer.byteLength(metin);
    const k = kaynaklariOku().osm;
    if (arg.var('denetle')) {
      const git = fs.existsSync(OSM_ALT_DOSYASI) ? fs.readFileSync(OSM_ALT_DOSYASI, 'utf8') : null;
      const ayni = git === metin && k.sha256 === sha && k.bayt === bayt;
      console.log(`${ayni ? 'AYNI' : 'FARKLI'}: ${goreli} (${eleman} nesne, ${bayt} bayt, sha256 ${sha}; kaynaklar.json ${k.sha256})`);
      process.exit(ayni ? 0 : 1);
    }
    fs.mkdirSync(path.dirname(OSM_ALT_DOSYASI), { recursive: true });
    fs.writeFileSync(OSM_ALT_DOSYASI, metin);
    console.log(`${goreli}: ${eleman} nesne, ${bayt} bayt, sha256 ${sha}`);
    if (k.sha256 !== sha || k.bayt !== bayt) console.log('kaynaklar.json osm.sha256 ve osm.bayt bu değerlerle güncellenmeli');
  } catch (h) {
    console.error(h instanceof Error ? h.message : h);
    process.exit(1);
  }
}
