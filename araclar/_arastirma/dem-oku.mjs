// DEM karolarını okur: ızgara, nodata, belirli noktaların yüksekliği.
// Kullanım: node dem-oku.mjs <onbellek/dem klasörü>
import { fromFile } from 'geotiff';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const kok = process.argv[2];
const noktalar = {
  agriDagiOSM: [44.303237, 39.702622],     // agri-ham.json (OSM)
  ishakPasa: [44.129098, 39.52038],        // agri-ham.json (OSM)
  dogubayazit: [44.079359, 39.548337],     // agri-ham.json (OSM)
  meteor: [44.402006, 39.420705],
  zorDagi: [43.904028, 39.724221],
  agriMerkez: [43.050489, 39.719125],
  diyadinKap: [43.650085, 39.493047],
};

function mesafeKm(a, b) {
  const R = 6371.0088, r = Math.PI / 180;
  const dlat = (b[1] - a[1]) * r, dlon = (b[0] - a[0]) * r;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dlon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function tifOku(dosya, alt) {
  const tiff = await fromFile(dosya);
  const img = await tiff.getImage();
  const w = img.getWidth(), h = img.getHeight();
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const nod = img.getGDALNoData();
  const fd = img.getFileDirectory();
  const bps = img.getBitsPerSample();
  const sf = img.getSampleFormat();
  const tw = img.getTileWidth(), th = img.getTileHeight();
  const geoKeys = img.getGeoKeys();
  const n = await tiff.getImageCount();
  const r = (await img.readRasters())[0];
  console.log(`\n### ${path.basename(dosya)}`);
  console.log({ genislik: w, yukseklik: h, koken: [ox, oy], cozunurluk: [rx, ry], 'rx*3600': rx * 3600, 'ry*3600': ry * 3600, nodata: nod, bitsPerSample: bps, sampleFormat: sf, karo: [tw, th], goruntuSayisi: n, geoKeys, rasterType: geoKeys.GTRasterTypeGeoKey });
  // nodata ve min/max
  let mn = Infinity, mx = -Infinity, mxI = -1, nodSay = 0, nanSay = 0;
  for (let i = 0; i < r.length; i++) {
    const v = r[i];
    if (Number.isNaN(v)) { nanSay++; continue; }
    if (nod !== null && v === nod) { nodSay++; continue; }
    if (v < mn) mn = v;
    if (v > mx) { mx = v; mxI = i; }
  }
  const mxx = mxI % w, mxy = Math.floor(mxI / w);
  // PixelIsPoint (2): köken = sol üst pikselin MERKEZİ. PixelIsArea (1): köken = köşe.
  const nokta = geoKeys.GTRasterTypeGeoKey === 2;
  const kx = nokta ? ox - rx / 2 : ox, ky = nokta ? oy - ry / 2 : oy; // köşeye çevir
  const mxLon = kx + (mxx + 0.5) * rx, mxLat = ky + (mxy + 0.5) * ry;
  console.log('GDAL_METADATA:', String(fd.GDAL_METADATA || '').slice(0, 800), '| ImageDescription:', fd.ImageDescription, '| Software:', fd.Software, '| DateTime:', fd.DateTime);
  console.log({ min: mn, max: mx, maxKonum: [mxLon.toFixed(5), mxLat.toFixed(5)], nodataPiksel: nodSay, nanPiksel: nanSay });
  return { w, h, ox: kx, oy: ky, rx, ry, r, nod, ad: path.basename(dosya) + ' [' + alt + ']' };
}

function hgtOku(dosya) {
  const buf = zlib.gunzipSync(fs.readFileSync(dosya));
  const n = Math.round(Math.sqrt(buf.length / 2));
  console.log(`\n### ${path.basename(dosya)}: ${buf.length} bayt -> ${n}x${n} int16 big-endian`);
  // Ad N39E044 -> sol alt köşe piksel MERKEZİ (44,39); satır 0 = kuzey (40)
  const r = new Float32Array(n * n);
  let mn = Infinity, mx = -Infinity, mxI = -1, bos = 0;
  for (let i = 0; i < n * n; i++) {
    const v = buf.readInt16BE(i * 2);
    r[i] = v;
    if (v === -32768) { bos++; continue; }
    if (v < mn) mn = v;
    if (v > mx) { mx = v; mxI = i; }
  }
  const res = 1 / (n - 1);
  // merkezleri origin'e çevir: sol üst piksel merkezi (44, 40) -> köşe (44 - res/2, 40 + res/2)
  const ox = 44 - res / 2, oy = 40 + res / 2;
  const mxx = mxI % n, mxy = Math.floor(mxI / n);
  console.log({ min: mn, max: mx, maxKonum: [(ox + (mxx + 0.5) * res).toFixed(5), (oy - (mxy + 0.5) * res).toFixed(5)], bosPiksel: bos });
  return { w: n, h: n, ox, oy, rx: res, ry: -res, r, nod: -32768, ad: path.basename(dosya) };
}

function deger(k, lon, lat) {
  const fx = (lon - k.ox) / k.rx - 0.5, fy = (lat - k.oy) / k.ry - 0.5;
  if (fx < 0 || fy < 0 || fx > k.w - 1 || fy > k.h - 1) return null;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, k.w - 1), y1 = Math.min(y0 + 1, k.h - 1);
  const tx = fx - x0, ty = fy - y0, g = (x, y) => k.r[y * k.w + x];
  const enYakin = g(Math.round(fx), Math.round(fy));
  const bil = (g(x0, y0) * (1 - tx) + g(x1, y0) * tx) * (1 - ty) + (g(x0, y1) * (1 - tx) + g(x1, y1) * tx) * ty;
  return { enYakin, bilineer: +bil.toFixed(1) };
}

function yerelMax(k, lon, lat, yaricapKm) {
  let best = -Infinity, bl = null;
  const dLat = yaricapKm / 111.2, dLon = yaricapKm / (111.32 * Math.cos(lat * Math.PI / 180));
  for (let y = 0; y < k.h; y++) {
    const la = k.oy + (y + 0.5) * k.ry;
    if (Math.abs(la - lat) > dLat) continue;
    for (let x = 0; x < k.w; x++) {
      const lo = k.ox + (x + 0.5) * k.rx;
      if (Math.abs(lo - lon) > dLon) continue;
      const v = k.r[y * k.w + x];
      if (v === k.nod || Number.isNaN(v)) continue;
      if (v > best) { best = v; bl = [lo, la]; }
    }
  }
  return bl ? { max: +best.toFixed(1), konum: [+bl[0].toFixed(5), +bl[1].toFixed(5)], osmNoktasinaKm: +mesafeKm([lon, lat], bl).toFixed(3) } : null;
}

const karolar = [];
for (const alt of ['glo90', 'glo30', 'glo30-opentopo']) {
  const d = path.join(kok, alt);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) if (f.endsWith('.tif')) karolar.push(await tifOku(path.join(d, f), alt));
}
const sk = path.join(kok, 'skadi', 'N39E044.hgt.gz');
if (fs.existsSync(sk)) karolar.push(hgtOku(sk));

console.log('\n### Noktalar');
for (const k of karolar) {
  for (const [ad, p] of Object.entries(noktalar)) {
    const v = deger(k, p[0], p[1]);
    if (v) console.log(k.ad.padEnd(46), ad.padEnd(12), JSON.stringify(v));
  }
  if (deger(k, ...noktalar.agriDagiOSM)) console.log(k.ad.padEnd(46), 'AğrıDağı 3km içinde max', JSON.stringify(yerelMax(k, ...noktalar.agriDagiOSM, 3)));
  if (deger(k, ...noktalar.zorDagi)) console.log(k.ad.padEnd(46), 'ZorDağı 2km içinde max', JSON.stringify(yerelMax(k, ...noktalar.zorDagi, 2)));
}
