// İl poligonuyla 1°x1° (DEM) ve 3°x3° (WorldCover) karo kesişimi + UTM dilim/dönüşüm doğrulaması.
// Kullanım: node karo-utm.mjs <agri-ham.json>
import fs from 'node:fs';
import proj4 from 'proj4';

const ham = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

// --- poligon içinde nokta (çift-tek kuralı, halkalarla) ---
function halkaIcinde(p, h) {
  let ic = false;
  for (let i = 0, j = h.length - 1; i < h.length; j = i++) {
    const [xi, yi] = h[i], [xj, yj] = h[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}
function poligondaMi(p, mp) { // MultiPolygon: [[dış, delik...], ...]
  for (const pol of mp) {
    if (!halkaIcinde(p, pol[0])) continue;
    let delik = false;
    for (let k = 1; k < pol.length; k++) if (halkaIcinde(p, pol[k])) delik = true;
    if (!delik) return true;
  }
  return false;
}

const tumPoligonlar = ham.ilceler.flatMap(i => i.poligonlar);
let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
(function g(a) { if (typeof a[0] === 'number') { mnx = Math.min(mnx, a[0]); mxx = Math.max(mxx, a[0]); mny = Math.min(mny, a[1]); mxy = Math.max(mxy, a[1]); } else a.forEach(g); })(tumPoligonlar);
console.log('İl sınır kutusu (geoBoundaries ADM2 birleşimi):', { bati: mnx, guney: mny, dogu: mxx, kuzey: mxy });

// ~0.005° ızgara örneklemesiyle karo başına il içi nokta sayısı
const adim = 0.005;
const dem = {}, wc = {};
let toplam = 0;
for (let lat = Math.floor(mny / adim) * adim; lat <= mxy; lat += adim) {
  for (let lon = Math.floor(mnx / adim) * adim; lon <= mxx; lon += adim) {
    if (!poligondaMi([lon, lat], tumPoligonlar)) continue;
    toplam++;
    const dk = `N${String(Math.floor(lat)).padStart(2, '0')}E${String(Math.floor(lon)).padStart(3, '0')}`;
    dem[dk] = (dem[dk] || 0) + 1;
    const wk = `N${String(Math.floor(lat / 3) * 3).padStart(2, '0')}E${String(Math.floor(lon / 3) * 3).padStart(3, '0')}`;
    wc[wk] = (wc[wk] || 0) + 1;
  }
}
const yuzde = o => Object.fromEntries(Object.entries(o).sort().map(([k, v]) => [k, `${v} örnek (%${(100 * v / toplam).toFixed(2)})`]));
console.log('1° DEM karoları (il içi örnek payı):', yuzde(dem));
console.log('3° WorldCover karoları:', yuzde(wc));

// --- UTM dilimi ---
const dilim = lon => Math.floor((lon + 180) / 6) + 1;
console.log('UTM dilimi: batı', dilim(mnx), 'doğu', dilim(mxx), '| dilim 38 boylam aralığı:', (38 - 1) * 6 - 180, '..', 38 * 6 - 180);

// --- Elle Transverse Mercator (Krüger serisi, n^6'ya kadar; Karney 2011 / GeographicLib) ---
function wgs84ToUtm(lon, lat, zone = 38) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n, n5 = n4 * n, n6 = n5 * n;
  const A = a / (1 + n) * (1 + n2 / 4 + n4 / 64 + n6 / 256);
  const al = [0,
    n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180 - 127 * n5 / 288 + 7891 * n6 / 37800,
    13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440 + 281 * n5 / 630 - 1983433 * n6 / 1935360,
    61 * n3 / 240 - 103 * n4 / 140 + 15061 * n5 / 26880 + 167603 * n6 / 181440,
    49561 * n4 / 161280 - 179 * n5 / 168 + 6601661 * n6 / 7257600,
    34729 * n5 / 80640 - 3418889 * n6 / 1995840,
    212378941 * n6 / 319334400];
  const r = Math.PI / 180;
  const phi = lat * r, lam = (lon - ((zone - 1) * 6 - 180 + 3)) * r;
  const e = Math.sqrt(f * (2 - f));
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xip = Math.atan2(t, Math.cos(lam)), etap = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let xi = xip, eta = etap;
  for (let j = 1; j <= 6; j++) { xi += al[j] * Math.sin(2 * j * xip) * Math.cosh(2 * j * etap); eta += al[j] * Math.cos(2 * j * xip) * Math.sinh(2 * j * etap); }
  return [500000 + k0 * A * eta, k0 * A * xi];
}

const P = '+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs';
const noktalar = {
  'Ağrı Dağı (Wikidata)': [44.298333, 39.701944],
  'İshak Paşa Sarayı (OSM)': [44.129098, 39.52038],
  'Ağrı merkez (OSM)': [43.050489, 39.719125],
  'il KB köşe': [mnx, mxy], 'il GD köşe': [mxx, mny], 'il GB köşe': [mnx, mny],
  'dilim 38 merkez meridyeni 45E,40N': [45, 40],
};
let enBuyukFark = 0;
for (const [ad, p] of Object.entries(noktalar)) {
  const a = proj4('WGS84', P, p), b = wgs84ToUtm(p[0], p[1]);
  const fark = Math.hypot(a[0] - b[0], a[1] - b[1]);
  enBuyukFark = Math.max(enBuyukFark, fark);
  console.log(ad.padEnd(34), 'proj4:', a.map(v => v.toFixed(3)).join(', ').padEnd(28), '| elle:', b.map(v => v.toFixed(3)).join(', ').padEnd(28), '| fark m:', fark.toExponential(2));
}
console.log('proj4 ile elle formül arasındaki en büyük fark (m):', enBuyukFark);
// geri dönüş testi
const ip = proj4('WGS84', P, [44.129098, 39.52038]);
console.log('İshak Paşa UTM -> WGS84 geri:', proj4(P, 'WGS84', ip));
// İshak Paşa ile Ağrı Dağı arası: UTM düzlem mesafesi vs jeodezik
const ag = proj4('WGS84', P, [44.298333, 39.701944]);
console.log('İshak Paşa–Ağrı Dağı UTM düzlem mesafesi km:', (Math.hypot(ag[0] - ip[0], ag[1] - ip[1]) / 1000).toFixed(3));
