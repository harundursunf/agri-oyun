// Tanı: oyuncunun altındaki ÇİZİLEN arazi düzeyi ve yüksekliği, fizik yüksekliği ve oyuncunun ayak yüksekliği;
// birkaç noktada, kamera dört yöne çevrilerek. "Kamera dönünce araziye gömülme" sorununu ölçmek için.
// node araclar/dogrula/tani-gomulme.ts [--kalite orta] [--gpu yazilim]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CIKTILAR } from '../yollar.ts';
import { acVeBekle, adres, sunucuHazirla, tarayiciAc, type GpuKipi } from './tarayici.ts';

const { values: s } = parseArgs({ options: { kalite: { type: 'string', default: 'orta' }, gpu: { type: 'string', default: 'yazilim' } } });
const cikti = path.join(CIKTILAR, 'tani-gomulme');
fs.mkdirSync(cikti, { recursive: true });
const sunucu = await sunucuHazirla();
const tarayici = await tarayiciAc(s.gpu as GpuKipi);
const kayit: unknown[] = [];
try {
  const p = await tarayici.newPage({ viewport: { width: 960, height: 540 } });
  await acVeBekle(p, adres(sunucu.kok, `dunya/?test&veri=v1&kalite=${s.kalite}&sifirla`), { zamanAsimiMs: 600_000 });
  const t = <T>(ad: string, ...a: unknown[]) => p.evaluate(([n, args]) => (window as unknown as { __agriTest: Record<string, (...x: unknown[]) => unknown> }).__agriTest[n as string](...(args as unknown[])), [ad, a] as const) as Promise<T>;
  const kareBekle = async (n: number) => {
    const h = (await t<number>('kare')) + n;
    while ((await t<number>('kare')) < h) await new Promise((c) => setTimeout(c, 200));
  };
  const bas = await t<{ e: number; n: number; h: number }>('konum');
  const noktalar = [[0, 0], [25, -20], [-30, -35], [40, 30], [10, -60]];
  for (const [de, dn] of noktalar) {
    const e = bas.e + de, n = bas.n + dn;
    await t('isinla', e, n);
    await kareBekle(12);
    for (let y = 0; y < 4; y++) {
      await t('kamera.ayarla', (y * Math.PI) / 2, 14);
      await kareBekle(6);
      const k = await t<{ e: number; n: number; h: number }>('konum');
      const c = await t<{ z: number; h: number; fizik: number | null } | null>('arazi.cizilen', k.e, k.n);
      const satir = { nokta: [de, dn], yon: y * 90, oyuncuH: +k.h.toFixed(3), cizilenZ: c?.z ?? null, cizilenH: c ? +c.h.toFixed(3) : null, fizikH: c?.fizik != null ? +c.fizik.toFixed(3) : null };
      kayit.push(satir);
      console.log(JSON.stringify(satir));
      await p.screenshot({ path: path.join(cikti, `n${de}_${dn}-y${y * 90}.jpg`), type: 'jpeg', quality: 70, timeout: 300_000 });
    }
  }
} finally {
  fs.writeFileSync(path.join(cikti, 'sonuc.json'), JSON.stringify(kayit, null, 1));
  await tarayici.close();
  await sunucu.kapat();
}
