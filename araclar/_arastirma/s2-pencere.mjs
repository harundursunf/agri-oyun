// ESA WorldCover S2 RGBNIR 2021 kompozitinden (COG, HTTP aralık isteğiyle) küçük pencere okur, PNG yazar.
// Kullanım: node s2-pencere.mjs <çıktı.png> <lon> <lat> <yarıKm>
import { fromUrl } from 'geotiff';
import fs from 'node:fs';
import zlib from 'node:zlib';

const URL = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N39/ESA_WorldCover_10m_2021_v200_N39E044_S2RGBNIR.tif';
const [cikti, lonS, latS, yariS] = process.argv.slice(2);
const lon = +lonS, lat = +latS, yari = +yariS;

const tiff = await fromUrl(URL);
const img = await tiff.getImage();
const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
const fd = img.getFileDirectory();
console.log({ genislik: img.getWidth(), yukseklik: img.getHeight(), koken: [ox, oy], cozunurluk: [rx, ry], '1/rx': 1 / rx, bant: img.getSamplesPerPixel(), bps: img.getBitsPerSample(), nodata: img.getGDALNoData(), overview: (await tiff.getImageCount()) - 1, karo: [img.getTileWidth(), img.getTileHeight()] });
console.log('GDAL_METADATA:', String(fd.GDAL_METADATA || '').replace(/\s+/g, ' ').slice(0, 1500));

const dLat = yari / 111.0, dLon = yari / (111.32 * Math.cos(lat * Math.PI / 180));
const x0 = Math.floor((lon - dLon - ox) / rx), x1 = Math.ceil((lon + dLon - ox) / rx);
const y0 = Math.floor((lat + dLat - oy) / ry), y1 = Math.ceil((lat - dLat - oy) / ry);
const t0 = Date.now();
const r = await img.readRasters({ window: [x0, y0, x1, y1] });
const w = x1 - x0, h = y1 - y0;
console.log(`pencere ${w}x${h}, ${Date.now() - t0} ms`);
// bant sırası B02(mavi), B03(yeşil), B04(kırmızı), B08(NIR) — istatistik
for (let b = 0; b < r.length; b++) {
  let mn = Infinity, mx = -Infinity, s = 0;
  for (const v of r[b]) { if (v < mn) mn = v; if (v > mx) mx = v; s += v; }
  console.log(`bant ${b}: min ${mn} max ${mx} ort ${(s / r[b].length).toFixed(1)}`);
}
// RGB = B04,B03,B02; basit doğrusal germe (yansıma*10000 varsayımı, 0..2500 -> 0..255)
const R = r[0], G = r[1], B = r[2]; // deneysel: bant0=kırmızı (ortalamalar R>G>B)
const satir = Buffer.alloc((w * 3 + 1) * h);
for (let y = 0; y < h; y++) {
  satir[y * (w * 3 + 1)] = 0;
  for (let x = 0; x < w; x++) {
    const i = y * w + x, o = y * (w * 3 + 1) + 1 + x * 3;
    const g = v => Math.max(0, Math.min(255, Math.round(255 * Math.pow(v / 2500, 1 / 1.6))));
    satir[o] = g(R[i]); satir[o + 1] = g(G[i]); satir[o + 2] = g(B[i]);
  }
}
const crc = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
const parca = (tip, veri) => { const l = Buffer.alloc(4); l.writeUInt32BE(veri.length); const tv = Buffer.concat([Buffer.from(tip), veri]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(tv)); return Buffer.concat([l, tv, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(cikti, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parca('IHDR', ihdr), parca('IDAT', zlib.deflateSync(satir)), parca('IEND', Buffer.alloc(0))]));
console.log('yazıldı', cikti);
