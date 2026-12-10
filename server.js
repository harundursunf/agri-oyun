// Derlenmiş oyunu (dist/) sunan statik sunucu. Önce `npm run build`.
//   npm start          → http://localhost:3000        (2B prototip)
//                         http://localhost:3000/dunya/ (3B dünya)
//   PORT=8080 npm start
//
// Geliştirmede bunun yerine `npm run dev` (Vite) kullanılır; Vite /api isteklerini buraya yönlendirir.
// Backend gelince kodu sunucu/ altına yazılır ve /api/ buradan oraya bağlanır (MIMARI.md §0, §12).

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const PORT = Number(process.env.PORT) || 3000;

const TURLER = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.karo': 'application/octet-stream',
};

/** Hash'li dosyalar (assets/*) ve sürümlü dünya verisi (dunya/v1/…) hiç değişmez. */
function onbellekBasligi(yol) {
  if (yol.endsWith('.html')) return 'no-cache';
  if (/^\/assets\//.test(yol) || /^\/dunya\/v\d+\//.test(yol)) return 'public, max-age=31536000, immutable';
  return 'no-cache';
}

const sunucu = http.createServer(async (istek, yanit) => {
  try {
    const url = new URL(istek.url, 'http://yerel');
    let yol = decodeURIComponent(url.pathname);

    // Backend gelene kadar bütün /api istekleri 404
    if (yol === '/api' || yol.startsWith('/api/')) {
      yanit.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' }).end('{"hata":"api yok"}');
      return;
    }

    if (yol.endsWith('/')) yol += 'index.html';
    const dosya = path.normalize(path.join(KOK, yol));
    if (!dosya.startsWith(KOK + path.sep)) {
      yanit.writeHead(403).end('Yasak');
      return;
    }

    const bilgi = await fs.stat(dosya).catch(() => null);
    if (bilgi?.isDirectory()) {
      // /dunya → /dunya/ (göreli yollar sayfaya göre çözülür)
      yanit.writeHead(301, { Location: url.pathname + '/' + url.search }).end();
      return;
    }

    const icerik = await fs.readFile(dosya);
    yanit.writeHead(200, {
      'Content-Type': TURLER[path.extname(dosya).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': onbellekBasligi(yol),
    });
    yanit.end(icerik);
  } catch (hata) {
    if (hata.code === 'ENOENT' || hata.code === 'EISDIR') yanit.writeHead(404).end('Bulunamadı');
    else {
      console.error(hata);
      yanit.writeHead(500).end('Sunucu hatası');
    }
  }
});

sunucu.listen(PORT, () => console.log(`Ağrı oyunu: http://localhost:${PORT}  (dist/; önce npm run build)`));
