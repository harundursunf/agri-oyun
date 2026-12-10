// ESA WorldCover 2021 v200 karosundan pencere okuyup sınıf yüzdeleri çıkarır.
// Kullanım: node worldcover-oku.mjs <karo.tif> <agri-ham.json>
import { fromFile } from 'geotiff';
import fs from 'node:fs';

const SINIF = { 0: 'veri yok', 10: 'Ağaç örtüsü', 20: 'Çalılık', 30: 'Otlak', 40: 'Tarım arazisi', 50: 'Yapılaşmış', 60: 'Çıplak/seyrek bitki', 70: 'Kar ve buz', 80: 'Kalıcı su', 90: 'Otsu sulak alan', 95: 'Mangrov', 100: 'Yosun ve liken' };

const tiff = await fromFile(process.argv[2]);
const img = await tiff.getImage();
const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
const gk = img.getGeoKeys();
console.log({ genislik: img.getWidth(), yukseklik: img.getHeight(), koken: [ox, oy], cozunurluk: [rx, ry], '1/rx': 1 / rx, nodata: img.getGDALNoData(), rasterType: gk.GTRasterTypeGeoKey, bps: img.getBitsPerSample(), karo: [img.getTileWidth(), img.getTileHeight()], overviewSayisi: (await tiff.getImageCount()) - 1 });

function kutu(merkez, yariKm) {
  const [lon, lat] = merkez;
  const dLat = yariKm / 111.0, dLon = yariKm / (111.32 * Math.cos(lat * Math.PI / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

async function pencere(ad, bb) {
  const x0 = Math.floor((bb[0] - ox) / rx), x1 = Math.ceil((bb[2] - ox) / rx);
  const y0 = Math.floor((bb[3] - oy) / ry), y1 = Math.ceil((bb[1] - oy) / ry);
  const r = (await img.readRasters({ window: [x0, y0, x1, y1] }))[0];
  const say = {};
  for (const v of r) say[v] = (say[v] || 0) + 1;
  const n = r.length;
  console.log(`\n## ${ad}: bbox ${bb.map(v => v.toFixed(4)).join(', ')} | ${x1 - x0}x${y1 - y0} piksel`);
  for (const [k, v] of Object.entries(say).sort((a, b) => b[1] - a[1])) console.log(`  ${String(k).padStart(3)} ${(SINIF[k] || '?').padEnd(22)} %${(100 * v / n).toFixed(2)}`);
  return r;
}

// Doğubayazıt (OSM) ile İshak Paşa Sarayı (OSM) arasının ortası, 6x6 km
const dogu = [44.079359, 39.548337], saray = [44.129098, 39.52038];
const orta = [(dogu[0] + saray[0]) / 2, (dogu[1] + saray[1]) / 2];
await pencere('Doğubayazıt–İshak Paşa 6x6 km (merkez ' + orta.map(v => v.toFixed(4)) + ')', kutu(orta, 3));
await pencere('İshak Paşa Sarayı çevresi 2x2 km', kutu(saray, 1));
await pencere('Ağrı Dağı zirvesi 4x4 km (Wikidata koordinatı)', kutu([44.298333, 39.701944], 2));

// İl geneli: kaba bir overview ile, il poligonu maskeli
const ham = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
function halkaIcinde(p, h) { let ic = false; for (let i = 0, j = h.length - 1; i < h.length; j = i++) { const [xi, yi] = h[i], [xj, yj] = h[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ic = !ic; } return ic; }
const pols = ham.ilceler.flatMap(i => i.poligonlar);
const icinde = p => pols.some(pol => halkaIcinde(p, pol[0]) && !pol.slice(1).some(h => halkaIcinde(p, h)));
const ov = await tiff.getImage(3); // 3. overview
const ow = ov.getWidth(), oh = ov.getHeight();
const orr = (await ov.readRasters())[0];
const orx = 3 / ow, ory = -3 / oh;
const say = {}; let n = 0;
for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
  const p = [ox + (x + 0.5) * orx, oy + (y + 0.5) * ory];
  if (p[1] < 39 || !icinde(p)) continue; // bu karo yalnız 39-42K
  const v = orr[y * ow + x]; say[v] = (say[v] || 0) + 1; n++;
}
console.log(`\n## İl geneli (yalnız bu karonun kapsadığı 39°K kuzeyi, overview ${ow}x${oh}, ~${(3 / ow * 111000 * 0.77).toFixed(0)} m piksel, kaba)`);
for (const [k, v] of Object.entries(say).sort((a, b) => b[1] - a[1])) console.log(`  ${String(k).padStart(3)} ${(SINIF[k] || '?').padEnd(22)} %${(100 * v / n).toFixed(2)}`);
