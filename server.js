// Basit statik sunucu. İleride oyuncu hesapları, kayıt ve puan tablosu buraya eklenecek.
//   npm start          → http://localhost:3000
//   PORT=8080 npm start

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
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
};

const sunucu = http.createServer(async (istek, yanit) => {
  try {
    const url = new URL(istek.url, 'http://yerel');
    let yol = decodeURIComponent(url.pathname);
    if (yol.endsWith('/')) yol += 'index.html';
    const dosya = path.normalize(path.join(KOK, yol));
    if (!dosya.startsWith(KOK + path.sep)) {
      yanit.writeHead(403).end('Yasak');
      return;
    }
    const icerik = await fs.readFile(dosya);
    yanit.writeHead(200, {
      'Content-Type': TURLER[path.extname(dosya).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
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

sunucu.listen(PORT, () => console.log(`Ağrı oyunu: http://localhost:${PORT}`));
