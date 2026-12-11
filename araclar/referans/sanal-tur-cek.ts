// Sanal turdan (krpano) başvuru ekran görüntüleri: tur kendi görüntüleyicisinde, bir ziyaretçinin gezdiği gibi
// alttaki "sonraki" düğmesiyle sahne sahne gezilir; her sahnede 4 yatay yöne bakılır. Yalnız bakarak kullanılacak
// başvuru içindir; görüntüler git'e ve oyuna girmez (ciktilar/ → yerelde araclar/onbellek/).
//
// GitHub Actions'ta: node araclar/referans/sanal-tur-cek.ts <tur adresi> [çıktı klasörü] [en çok sahne]
import fs from 'node:fs';
import path from 'node:path';
import { tarayiciAc } from '../dogrula/tarayici.ts';

const ADRES = process.argv[2];
const CIKTI = process.argv[3] ?? 'ciktilar/sanal-tur';
const EN_COK = Number(process.argv[4] ?? 80);
if (!ADRES) throw new Error('tur adresi gerekli');
fs.mkdirSync(CIKTI, { recursive: true });
const bekle = (ms: number) => new Promise((c) => setTimeout(c, ms));
const ad = (s: string) => s.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
type K = { get(n: string): unknown; call(c: string): void };
// 1600 × 900 görünümde: sol panel 240 px; alt çubuğun "sonraki" oku
const PANO = { x: 240, y: 0, width: 1360, height: 900 };
const SONRAKI = { x: 1201, y: 872 };

const tarayici = await tarayiciAc('yazilim');
try {
  const ctx = await tarayici.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(ADRES, { waitUntil: 'load', timeout: 180_000 });
  const al = (n: string) => p.evaluate((nn) => String((document.getElementById('krpanoSWFObject') as unknown as K).get(nn) ?? ''), n);
  const cagir = (c: string) => p.evaluate((cc) => (document.getElementById('krpanoSWFObject') as unknown as K).call(cc), c);
  await p.waitForFunction(() => {
    const k = document.getElementById('krpanoSWFObject') as unknown as K | null;
    return !!k && typeof k.get === 'function' && !!k.get('xml.scene');
  }, null, { timeout: 180_000, polling: 500 });
  await bekle(8000);
  const ilk = await al('xml.scene');
  const liste: { sira: number; ad: string; baslik: string; dosyalar: string[] }[] = [];
  for (let i = 0; i < EN_COK; i++) {
    const sahne = await al('xml.scene');
    if (i > 0 && sahne === ilk) break;
    const baslik = (await al(`scene[${sahne}].title`)) || sahne;
    const dosyalar: string[] = [];
    for (const h of [0, 90, 180, 270]) {
      await cagir(`lookat(${h}, 0, 100)`);
      await bekle(2500);
      const dosya = path.join(CIKTI, `${String(i).padStart(2, '0')}-${ad(baslik)}-${h}.jpg`);
      await p.screenshot({ path: dosya, type: 'jpeg', quality: 85, clip: PANO, timeout: 120_000 });
      dosyalar.push(path.basename(dosya));
    }
    liste.push({ sira: i, ad: sahne, baslik, dosyalar });
    console.log(`${i + 1}: ${baslik} (${sahne})`);
    // Sonraki sahne: ziyaretçinin tıkladığı alt ok
    await p.mouse.click(SONRAKI.x, SONRAKI.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 60_000 && (await al('xml.scene')) === sahne) await bekle(500);
    await bekle(6000);
  }
  fs.writeFileSync(path.join(CIKTI, 'sahneler.json'), JSON.stringify({ kaynak: ADRES, uretici: 'Serhat Kalkınma Ajansı (SERKA), sanalturvr.com', not: 'yalnız başvuru; dağıtılmaz', sahneler: liste }, null, 2));
  console.log('sahne:', liste.length);
} finally {
  await tarayici.close();
}
