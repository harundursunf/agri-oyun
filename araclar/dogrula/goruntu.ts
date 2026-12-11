// Başsız Edge ile bir sayfanın ekran görüntüsünü alır (MIMARI.md §10.2).
//
// Kullanım:
//   npm run goruntu -- --sayfa "dunya/?test&veri=ornek"
//   npm run goruntu -- --sayfa "?atla" --bekle yukleme --taban araclar/dogrula/taban/2b-atla.png
//   npm run goruntu -- --kok http://127.0.0.1:3000/ --sayfa "dunya/?test&veri=ornek" --gpu yazilim
//
// Seçenekler:
//   --sayfa <yol>        köke göre sayfa (varsayılan "dunya/?test&veri=ornek")
//   --cikti <png>        varsayılan ciktilar/goruntu/<sayfa>.png
//   --kok <url>          var olan sunucu; verilmezse rastgele portta Vite geliştirme sunucusu açılır
//   --gpu yerel|yazilim  yazilim = SwiftShader (CI)
//   --bekle hazir|yukleme  hazir: <html data-durum="hazir">; yukleme: load + yazı tipleri + --sure (2B)
//   --sure <ms>          hazır olduktan sonra ek bekleme (yukleme kipinde varsayılan 1500)
//   --taban <png>        alınan görüntüyü bununla piksel piksel karşılaştırır; fark > --esik ise çıkış 1
//   --esik <sayı>        izin verilen farklı piksel sayısı (varsayılan 0)
//   --fark <png>         farklı pikselleri gösteren görüntü
//
// Çıkış kodu: 0 başarılı; 1 konsol hatası, pageerror, data-durum="hata", zaman aşımı,
// tek renkli görüntü (hazir kipinde) ya da tabanla fark.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CIKTILAR, depoYolu } from '../yollar.ts';
import { acVeBekle, adres, sayfaAc, sunucuHazirla, tarayiciAc, ZAMAN_CARPANI, type BeklemeKipi, type GpuKipi } from './tarayici.ts';

const { values: s } = parseArgs({
  options: {
    sayfa: { type: 'string', default: 'dunya/?test&veri=ornek' },
    cikti: { type: 'string' },
    kok: { type: 'string' },
    gpu: { type: 'string', default: 'yerel' },
    bekle: { type: 'string', default: 'hazir' },
    sure: { type: 'string' },
    taban: { type: 'string' },
    esik: { type: 'string', default: '0' },
    fark: { type: 'string' },
    'zaman-asimi': { type: 'string', default: '60000' },
  },
  allowPositionals: false,
});

if (s.gpu !== 'yerel' && s.gpu !== 'yazilim') throw new Error('--gpu yerel|yazilim');
if (s.bekle !== 'hazir' && s.bekle !== 'yukleme') throw new Error('--bekle hazir|yukleme');

/** Sayfa yolundan dosya adı: "dunya/?test&veri=ornek" → "dunya-test-veri-ornek" */
function dosyaAdi(sayfa: string): string {
  return sayfa.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'kok';
}

const cikti = depoYolu(s.cikti ?? path.join(CIKTILAR, 'goruntu', `${dosyaAdi(s.sayfa)}.png`));
fs.mkdirSync(path.dirname(cikti), { recursive: true });

const hatalar: string[] = [];
const rapor: Record<string, unknown> = { sayfa: s.sayfa, cikti };
const t0 = performance.now();
const sunucu = await sunucuHazirla(s.kok);
const tarayici = await tarayiciAc(s.gpu as GpuKipi);
let basarili = true;
try {
  const sayfa = await sayfaAc(tarayici, hatalar);
  const url = adres(sunucu.kok, s.sayfa);
  rapor.url = url;
  try {
    await acVeBekle(sayfa, url, {
      bekle: s.bekle as BeklemeKipi,
      sureMs: s.sure === undefined ? undefined : Number(s.sure),
      zamanAsimiMs: Number(s['zaman-asimi']),
    });
  } catch (h) {
    hatalar.push(`bekleme: ${(h as Error).message}`);
  }
  // Yazılım GPU'sunda tek kare saniyeler sürebilir: varsayılan 30 s yetmeyebilir
  await sayfa.screenshot({ path: cikti, timeout: 30_000 * ZAMAN_CARPANI });
  rapor.sureMs = Math.round(performance.now() - t0);
  rapor.bayt = fs.statSync(cikti).size;

  const { default: sharp } = await import('sharp');
  const ist = await sharp(cikti).stats();
  const tekRenk = ist.channels.slice(0, 3).every((k) => k.min === k.max);
  rapor.tekRenk = tekRenk;
  if (rapor.bayt === 0) hatalar.push('görüntü dosyası boş');
  if (tekRenk && s.bekle === 'hazir') hatalar.push('görüntü tek renk: hiçbir şey çizilmemiş');

  if (s.taban) {
    const { karsilastir } = await import('./karsilastir.ts');
    const f = await karsilastir(depoYolu(s.taban), cikti, s.fark ? depoYolu(s.fark) : undefined);
    rapor.fark = f;
    if (!(f.farkliPiksel <= Number(s.esik))) {
      hatalar.push(`taban farkı: ${f.farkliPiksel} piksel (eşik ${s.esik})`);
    }
  }
} finally {
  await tarayici.close();
  await sunucu.kapat();
}

rapor.hatalar = hatalar;
if (hatalar.length > 0) basarili = false;
console.log(JSON.stringify(rapor, null, 1));
process.exitCode = basarili ? 0 : 1;
