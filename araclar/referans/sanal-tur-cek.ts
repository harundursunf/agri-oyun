// Sanal turdan (krpano) başvuru ekran görüntüleri: her sahne için 4 yatay yönde bakış. Yalnız bakarak kullanılacak
// başvuru içindir; görüntüler git'e ve oyuna girmez (ciktilar/ → yerelde araclar/onbellek/). Tur kendi
// görüntüleyicisinde, bir ziyaretçinin gezdiği gibi gezilir; sunucuyu yormamak için sahneler sırayla ve beklemeli.
//
// GitHub Actions'ta: node araclar/referans/sanal-tur-cek.ts <tur adresi> [çıktı klasörü]
import fs from 'node:fs';
import path from 'node:path';
import { tarayiciAc } from '../dogrula/tarayici.ts';

const ADRES = process.argv[2];
const CIKTI = process.argv[3] ?? 'ciktilar/sanal-tur';
if (!ADRES) throw new Error('tur adresi gerekli');
fs.mkdirSync(CIKTI, { recursive: true });
const bekle = (ms: number) => new Promise((c) => setTimeout(c, ms));
const ad = (s: string) => s.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

type K = { get(n: string): unknown; call(c: string): void };
const tarayici = await tarayiciAc('yazilim');
try {
  const ctx = await tarayici.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  p.on('console', (m) => console.log('konsol:', m.type(), m.text().slice(0, 200)));
  p.on('pageerror', (h) => console.log('pageerror:', String(h).slice(0, 300)));
  await p.goto(ADRES, { waitUntil: 'load', timeout: 180_000 });
  // Tanı: görüntüleyici nesnesi hangi kimlikle geldi
  await bekle(20_000);
  await p.screenshot({ path: path.join(CIKTI, '_tani.jpg'), type: 'jpeg', quality: 80 });
  console.log('kimlikler:', await p.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id + ':' + e.tagName).join(' ')));
  console.log('sahne sayısı:', await p.evaluate(() => {
    const k = document.getElementById('krpanoSWFObject') as unknown as K | null;
    try { return k && typeof k.get === 'function' ? String(k.get('scene.count')) : 'nesne yok'; } catch (h) { return 'hata ' + String(h); }
  }));
  await p.waitForFunction(() => {
    const k = document.getElementById('krpanoSWFObject') as unknown as K | null;
    return !!k && typeof k.get === 'function' && Number(k.get('scene.count')) > 0;
  }, null, { timeout: 180_000, polling: 500 });
  const sahneler = await p.evaluate(() => {
    const k = document.getElementById('krpanoSWFObject') as unknown as K;
    const n = Number(k.get('scene.count'));
    return Array.from({ length: n }, (_, i) => ({ ad: String(k.get(`scene[${i}].name`)), baslik: String(k.get(`scene[${i}].title`) ?? '') }));
  });
  console.log('sahne:', sahneler.length, flush());
  const liste: { sira: number; ad: string; baslik: string; dosyalar: string[] }[] = [];
  for (const [i, s] of sahneler.entries()) {
    await p.evaluate((n) => (document.getElementById('krpanoSWFObject') as unknown as K).call(`loadscene(${n}, null, MERGE, BLEND(0))`), s.ad);
    await p.waitForFunction((n) => {
      const k = document.getElementById('krpanoSWFObject') as unknown as K;
      return k.get('xml.scene') === n && Number(k.get('progress.progress')) >= 1;
    }, s.ad, { timeout: 120_000, polling: 500 }).catch(() => console.log('  yükleme beklemesi doldu:', s.ad));
    const dosyalar: string[] = [];
    for (const h of [0, 90, 180, 270]) {
      await p.evaluate((hh) => (document.getElementById('krpanoSWFObject') as unknown as K).call(`lookat(${hh}, 0, 100)`), h);
      await bekle(2500);
      const dosya = path.join(CIKTI, `${String(i).padStart(2, '0')}-${ad(s.baslik || s.ad)}-${h}.jpg`);
      await p.screenshot({ path: dosya, type: 'jpeg', quality: 85, timeout: 120_000 });
      dosyalar.push(path.basename(dosya));
    }
    liste.push({ sira: i, ad: s.ad, baslik: s.baslik, dosyalar });
    console.log(`${i + 1}/${sahneler.length}`, s.baslik || s.ad, flush());
    await bekle(1500);
  }
  fs.writeFileSync(path.join(CIKTI, 'sahneler.json'), JSON.stringify({ kaynak: ADRES, tarih: new Date().toISOString(), sahneler: liste }, null, 2));
} finally {
  await tarayici.close();
}
function flush(): string { return ''; }
