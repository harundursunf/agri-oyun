// Ham OpenStreetMap / geoBoundaries indirmelerinden yalnızca Ağrı haritası için
// gereken parçaları ayıklar ve araclar/veri/agri-ham.json dosyasına yazar.
//
// Kullanım:
//   node araclar/veri-ayikla.mjs <indirme-klasoru>
//
// İndirme klasöründe şunlar olmalı:
//   adm2.geojson  geoBoundaries TUR ADM2 (OSM kaynaklı, ODbL)
//   q2.json       Overpass: yerleşimler, zirveler, göl merkezleri
//   q3.json       Overpass: akarsular, önemli yerler, Van Gölü kıyısı
//   q4.json       Overpass: göl/baraj gölü sınırları

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kaynak = process.argv[2];
if (!kaynak) {
  console.error('Kullanım: node araclar/veri-ayikla.mjs <indirme-klasoru>');
  process.exit(1);
}
const oku = (ad) => JSON.parse(fs.readFileSync(path.join(kaynak, ad), 'utf8'));

const ILCELER = {
  'Ağrı merkez': 'merkez',
  'Doğubayazıt': 'dogubayazit',
  'Patnos': 'patnos',
  'Diyadin': 'diyadin',
  'Eleşkirt': 'eleskirt',
  'Hamur': 'hamur',
  'Taşlıçay': 'taslicay',
  'Tutak': 'tutak',
};
const KOMSU_ILLER = {
  Kars: ['Kağızman', 'Digor', 'Sarıkamış'],
  'Iğdır': ['Tuzluca', 'Iğdır (merkez)', 'Karakoyunlu', 'Aralık'],
  Erzurum: ['Horasan', 'Karayazı', 'Karaçoban'],
  'Muş': ['Bulanık', 'Malazgirt'],
  Bitlis: ['Adilcevaz', 'Ahlat'],
  Van: ['Erciş', 'Çaldıran', 'Muradiye', 'Tuşba', 'İpekyolu', 'Özalp'],
};
const komsuIl = {};
for (const [il, liste] of Object.entries(KOMSU_ILLER)) for (const ilce of liste) komsuIl[ilce] = il;

const yuvarla = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];

// --- İlçe sınırları -------------------------------------------------------
const adm2 = oku('adm2.geojson');
const ilceler = [];
const komsular = [];
for (const f of adm2.features) {
  const ad = f.properties.shapeName;
  const g = f.geometry;
  const poligonlar = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((p) =>
    p.map((halka) => halka.map(yuvarla)),
  );
  if (ILCELER[ad]) ilceler.push({ id: ILCELER[ad], osmAd: ad, poligonlar });
  else if (komsuIl[ad]) komsular.push({ ad, il: komsuIl[ad], poligonlar });
}
if (ilceler.length !== 8) throw new Error(`8 ilçe bekleniyordu, ${ilceler.length} bulundu`);

// --- Douglas-Peucker (derece cinsinden, enlem düzeltmeli) -----------------
const KOS = Math.cos((39.5 * Math.PI) / 180);
function sadelestir(noktalar, tol) {
  if (noktalar.length < 3) return noktalar;
  const uz = (p, a, b) => {
    const ax = a[0] * KOS, ay = a[1], bx = b[0] * KOS, by = b[1], px = p[0] * KOS, py = p[1];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + t * dx - px, ay + t * dy - py);
  };
  const tut = new Uint8Array(noktalar.length);
  tut[0] = tut[noktalar.length - 1] = 1;
  const yigin = [[0, noktalar.length - 1]];
  while (yigin.length) {
    const [i, j] = yigin.pop();
    let enUzak = 0, idx = -1;
    for (let k = i + 1; k < j; k++) {
      const d = uz(noktalar[k], noktalar[i], noktalar[j]);
      if (d > enUzak) { enUzak = d; idx = k; }
    }
    if (enUzak > tol && idx > 0) {
      tut[idx] = 1;
      yigin.push([i, idx], [idx, j]);
    }
  }
  return noktalar.filter((_, k) => tut[k]);
}

// Uç uca eklenebilen yolları zincirler (akarsular, kıyılar için)
function zincirle(yollar) {
  const anahtar = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const kalan = yollar.map((y) => y.slice());
  const sonuc = [];
  while (kalan.length) {
    let zincir = kalan.pop();
    let degisti = true;
    while (degisti) {
      degisti = false;
      for (let i = 0; i < kalan.length; i++) {
        const y = kalan[i];
        const zb = anahtar(zincir[0]), zs = anahtar(zincir[zincir.length - 1]);
        const yb = anahtar(y[0]), ys = anahtar(y[y.length - 1]);
        if (zs === yb) zincir = zincir.concat(y.slice(1));
        else if (zs === ys) zincir = zincir.concat(y.slice(0, -1).reverse());
        else if (zb === ys) zincir = y.concat(zincir.slice(1));
        else if (zb === yb) zincir = y.slice().reverse().concat(zincir.slice(1));
        else continue;
        kalan.splice(i, 1);
        degisti = true;
        break;
      }
    }
    sonuc.push(zincir);
  }
  return sonuc;
}

// --- Akarsular ve noktalar -----------------------------------------------
const q2 = oku('q2.json');
const q3 = oku('q3.json');
const q4 = oku('q4.json');

const nehirYollari = q3.elements
  .filter((e) => e.type === 'way' && e.tags?.waterway === 'river' && e.tags?.name === 'Murat Nehri')
  .map((e) => e.geometry.map((p) => yuvarla([p.lon, p.lat])));
const murat = zincirle(nehirYollari)
  .map((z) => sadelestir(z, 0.0006))
  .filter((z) => z.length > 2);

// Göller: ilişki üyelerinden halka kur
function iliskidenHalkalar(e) {
  const dis = e.members.filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry.map((p) => yuvarla([p.lon, p.lat])));
  return zincirle(dis).map((z) => sadelestir(z, 0.0002));
}
const goller = q4.elements.map((e) => ({ ad: e.tags.name, halkalar: iliskidenHalkalar(e) }));

// Van Gölü ilişkisi kutuyla kırpılmış geldi: kutu dışındaki düğümler null.
// Null görülen yerde parçayı böl.
function nullaGoreBol(geometri) {
  const parcalar = [];
  let simdiki = [];
  for (const p of geometri) {
    if (!p) { if (simdiki.length > 1) parcalar.push(simdiki); simdiki = []; continue; }
    simdiki.push(yuvarla([p.lon, p.lat]));
  }
  if (simdiki.length > 1) parcalar.push(simdiki);
  return parcalar;
}
const vanIliski = q3.elements.find((e) => e.tags?.name === 'Van Gölü');
const vanKiyi = zincirle(
  vanIliski.members.filter((m) => m.geometry && m.role !== 'inner').flatMap((m) => nullaGoreBol(m.geometry)),
)
  .map((z) => sadelestir(z, 0.0008))
  .filter((z) => z.length > 3);

const ara = (liste, kosul) => liste.find(kosul);
const nokta = (e) => yuvarla([e.lon ?? e.center.lon, e.lat ?? e.center.lat]);

const yerlesimler = q2.elements
  .filter((e) => e.type === 'node' && /^(city|town)$/.test(e.tags?.place || ''))
  .map((e) => ({ ad: e.tags['name:tr'] || e.tags.name, tur: e.tags.place, konum: nokta(e) }))
  .filter((y) => /^[\p{Script=Latin}\s]+$/u.test(y.ad));

const zirve = ara(q2.elements, (e) => e.tags?.natural === 'peak' && Number(e.tags.ele) > 5000);
const zor = ara(q2.elements, (e) => e.tags?.name === 'Zor Dağı');
const saray = ara(q3.elements, (e) => e.tags?.name === 'İshak Paşa Sarayı');
const meteor = ara(q3.elements, (e) => e.tags?.name === 'Meteor Çukuru');
const kaplica = ara(q3.elements, (e) => e.tags?.name === 'Diyadin Kaplıcaları');
const kale = ara(q2.elements, (e) => e.tags?.name === 'Doğubayazıt Kalesi');

const yerler = [
  { id: 'agri-dagi', ad: 'Ağrı Dağı', tur: 'dag', yukseklik: 5137, konum: nokta(zirve) },
  { id: 'zor-dagi', ad: 'Zor Dağı', tur: 'tepe', yukseklik: Number(zor.tags.ele), konum: nokta(zor) },
  { id: 'ishak-pasa-sarayi', ad: 'İshak Paşa Sarayı', tur: 'saray', konum: nokta(saray) },
  { id: 'dogubayazit-kalesi', ad: 'Doğubayazıt Kalesi', tur: 'kale', konum: nokta(kale) },
  { id: 'meteor-cukuru', ad: 'Meteor Çukuru', tur: 'meteor', konum: nokta(meteor) },
  { id: 'diyadin-kaplicalari', ad: 'Diyadin Kaplıcaları', tur: 'kaplica', konum: nokta(kaplica) },
];

const cikti = {
  kaynak: {
    sinirlar: 'geoBoundaries gbOpen TUR ADM2 (OpenStreetMap kaynaklı), ODbL 1.0',
    digerleri: 'OpenStreetMap, Overpass API üzerinden, ODbL 1.0',
    atif: '© OpenStreetMap katkıda bulunanları',
    tarih: new Date().toISOString().slice(0, 10),
  },
  ilceler,
  komsular,
  murat,
  goller,
  vanKiyi,
  yerlesimler,
  yerler,
};

const burasi = path.dirname(fileURLToPath(import.meta.url));
const hedef = path.join(burasi, 'veri', 'agri-ham.json');
fs.mkdirSync(path.dirname(hedef), { recursive: true });
fs.writeFileSync(hedef, JSON.stringify(cikti));
const say = (a) => a.reduce((t, z) => t + z.length, 0);
console.log('yazıldı:', hedef, (fs.statSync(hedef).size / 1024).toFixed(0) + ' KB');
console.log('Murat noktaları:', say(murat), 'zincir:', murat.length);
console.log('Göller:', goller.map((g) => `${g.ad} (${say(g.halkalar)})`).join(', '));
console.log('Van kıyısı:', say(vanKiyi), 'zincir:', vanKiyi.length);
console.log('Yerleşimler:', yerlesimler.map((y) => y.ad).join(', '));
