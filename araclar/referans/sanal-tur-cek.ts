// Sanal turdan (krpano) başvuru ekran görüntüleri. Tur, bir ziyaretçinin gezdiği gibi gezilir: her sahnede ekran
// fareyle sürüklenerek 4 yöne bakılır, sonra alttaki "sonraki" okuna tıklanır. Görüntüleyicinin iç arayüzü
// kullanılmaz (korumalı tur). Yalnız bakarak kullanılacak başvuru içindir; git'e ve oyuna girmez.
//
// GitHub Actions'ta: node araclar/referans/sanal-tur-cek.ts <tur adresi> [çıktı klasörü] [en çok sahne]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { tarayiciAc } from '../dogrula/tarayici.ts';

const ADRES = process.argv[2];
const CIKTI = process.argv[3] ?? 'ciktilar/sanal-tur';
const EN_COK = Number(process.argv[4] ?? 60);
if (!ADRES) throw new Error('tur adresi gerekli');
fs.mkdirSync(CIKTI, { recursive: true });
const bekle = (ms: number) => new Promise((c) => setTimeout(c, ms));
// 1600 × 900 görünümde: sol panel 240 px; alt çubuğun "sonraki" oku
const PANO = { x: 240, y: 0, width: 1360, height: 900 };
const SONRAKI = { x: 1201, y: 872 };
const iz = async (dosya: string) => sharp(dosya).resize(32, 18, { fit: 'fill' }).raw().toBuffer();
const fark = (a: Buffer, b: Buffer) => {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]);
  return t / a.length;
};

const tarayici = await tarayiciAc('yazilim');
try {
  const ctx = await tarayici.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(ADRES, { waitUntil: 'load', timeout: 180_000 });
  await bekle(20_000);
  let ilkIz: Buffer | null = null;
  const liste: { sira: number; dosyalar: string[] }[] = [];
  for (let i = 0; i < EN_COK; i++) {
    const dosyalar: string[] = [];
    for (let y = 0; y < 4; y++) {
      const dosya = path.join(CIKTI, `${String(i).padStart(2, '0')}-${y}.jpg`);
      await p.screenshot({ path: dosya, type: 'jpeg', quality: 85, clip: PANO, timeout: 120_000 });
      dosyalar.push(path.basename(dosya));
      if (y === 0) {
        const z = await iz(dosya);
        if (!ilkIz) ilkIz = z;
        else if (fark(z, ilkIz) < 4) {
          // Tur başa döndü
          fs.rmSync(dosya);
          dosyalar.pop();
          break;
        }
      }
      // Sürükleyerek dön (≈ çeyrek tur; tam açı önemli değil)
      await p.mouse.move(1300, 450);
      await p.mouse.down();
      await p.mouse.move(500, 450, { steps: 25 });
      await p.mouse.up();
      await bekle(3000);
    }
    if (dosyalar.length === 0) break;
    liste.push({ sira: i, dosyalar });
    console.log(`${i + 1}. sahne: ${dosyalar.length} görüntü`);
    await p.mouse.click(SONRAKI.x, SONRAKI.y);
    await bekle(10_000);
  }
  fs.writeFileSync(path.join(CIKTI, 'sahneler.json'), JSON.stringify({ kaynak: ADRES, uretici: 'Serhat Kalkınma Ajansı (SERKA), sanalturvr.com', not: 'yalnız başvuru; dağıtılmaz', sahneler: liste }, null, 2));
  console.log('sahne:', liste.length);
} finally {
  await tarayici.close();
}
