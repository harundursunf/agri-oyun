// Başsız tarayıcıda three.js sayfası açar, "HAZIR" başlığını bekler, ekran görüntüsü alır.
// Kullanım: node goruntu.mjs <url> <cikti.png> [gpu|swiftshader]
import { chromium } from 'playwright-core';
const [url, cikti, kip = 'gpu'] = process.argv.slice(2);
const args = kip === 'swiftshader'
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader']
  : ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];
const tarayici = await chromium.launch({ channel: 'msedge', headless: true, args });
const sayfa = await tarayici.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const hatalar = [];
sayfa.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') hatalar.push(m.type() + ': ' + m.text()); });
sayfa.on('pageerror', (e) => hatalar.push('pageerror: ' + e.message));
const t0 = Date.now();
await sayfa.goto(url);
await sayfa.waitForFunction(() => document.title === 'HAZIR' || document.title === 'HATA', null, { timeout: 30000 });
// 60 kare say: kaba FPS
const fps = await sayfa.evaluate(() => new Promise((r) => { let n = 0; const b = performance.now(); const f = () => (++n < 60 ? requestAnimationFrame(f) : r((60 * 1000) / (performance.now() - b))); requestAnimationFrame(f); }));
await sayfa.screenshot({ path: cikti });
console.log(JSON.stringify({ sure_ms: Date.now() - t0, baslik: await sayfa.title(), bilgi: await sayfa.textContent('#bilgi'), raf_fps: Math.round(fps), hatalar }, null, 1));
await tarayici.close();
