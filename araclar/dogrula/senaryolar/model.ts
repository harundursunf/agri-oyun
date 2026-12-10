// P7 senaryosu: bulutta üretilen modeller web/deneme/model.html'de açılır, insan kontrolü için PNG'ler
// ciktilar/model/ altına yazılır (MIMARI.md §8.2; kullanıcı deneme karakterlerini bunlara bakıp seçer).
//   npm run senaryo -- model
// Her karakter: önden, yandan, arkadan, üç çeyrek, yüz; yürüme (0, ¼, ½, ¾) ayrı ayrı ve yan yana; koşu şeridi.
// Denetlenen: sayfa hatasız açılır, iskeletli ağın sınır kutusu yüksekliği 1,5–2,0 m, dinlenme duruşunda ve
// her klipte (30 fps'lik bütün kareler) ayakkabı tabanı zeminde: en alt nokta 0 ± 1 cm. Saray: kuş bakışı ve
// giriş cephesi.

import fs from 'node:fs';
import path from 'node:path';
import { CIKTILAR, MODEL } from '../../yollar.ts';
import type { SenaryoBaglami } from '../tipler.ts';

const KARAKTERLER = ['oyuncu-female1605', 'oyuncu-male1591', 'oyuncu-female_generic', 'oyuncu-male_generic'];
const KLIPLER = ['bekle', 'yuru', 'kos', 'hizli_kos'];
/** Ayakkabı tabanı ile zemin arasındaki izin (m): 0 ± 1 cm */
const TABAN_IZNI = 0.01;
const CIKTI = path.join(CIKTILAR, 'model');

interface Kutu { min: number[]; max: number[]; boy: number; en: number; derinlik: number }
interface PanelBilgisi { model: string; klip: string | null; oran: number | null; ucgen: number; cizim: number; sure: number | null; kutu: Kutu }

export async function calistir(b: SenaryoBaglami): Promise<void> {
  fs.mkdirSync(CIKTI, { recursive: true });
  const yazilan: string[] = [];
  const goruntu = async (ad: string) => {
    const yol = path.join(CIKTI, `${ad}.png`);
    await b.sayfa.screenshot({ path: yol });
    yazilan.push(yol);
  };
  const ac = async (sorgu: string) => {
    await b.ac(`deneme/model.html?${sorgu}`);
    const durum = await b.sayfa.evaluate(() => document.documentElement.dataset.durum);
    b.kanit(durum === 'hazir', `${sorgu}: data-durum ${durum}`);
  };
  const paneller = () => b.sayfa.evaluate(() =>
    (window as unknown as { __agriTest: { model: { paneller: () => unknown } } }).__agriTest.model.paneller()) as Promise<PanelBilgisi[]>;
  const klipTabani = () => b.sayfa.evaluate(() =>
    (window as unknown as { __agriTest: { model: { klipTabani: () => unknown } } }).__agriTest.model.klipTabani()) as
    Promise<{ kare: number; enAlt: number; enAltZaman: number; enUst: number } | null>;

  const olcum: Record<string, unknown> = {};
  for (const k of KARAKTERLER) {
    const glb = path.join(MODEL, 'deneme', `${k}.glb`);
    if (!fs.existsSync(glb)) {
      olcum[k] = 'yok';
      continue;
    }
    const m = `model=model/deneme/${k}.glb`;
    await ac(`${m}&gorunum=on`);
    const [dinlenme] = await paneller();
    b.kanit(dinlenme.kutu.boy >= 1.5 && dinlenme.kutu.boy <= 2.0, `${k}: boy ${dinlenme.kutu.boy.toFixed(3)} m (1,5–2,0 bekleniyordu)`);
    b.kanit(Math.abs(dinlenme.kutu.min[1]) <= TABAN_IZNI, `${k}: dinlenme duruşunda ayakkabı tabanı ${(dinlenme.kutu.min[1] * 100).toFixed(1)} cm (0 ± 1 cm)`);
    await goruntu(`${k}-on`);
    for (const g of ['yan', 'arka', 'ucceyrek', 'yuz']) {
      await ac(`${m}&gorunum=${g}`);
      await goruntu(`${k}-${g}`);
    }
    // Klipler: hepsi var; her klipte bütün karelerin en alt noktası (ayakkabı tabanı) 0 ± 1 cm: ne gömülür ne havada
    const klipOlcum: Record<string, unknown> = {};
    for (const klip of KLIPLER) {
      await ac(`${m}&klip=${klip}&kare=0,0.25,0.5,0.75&gorunum=yan`);
      const p = await paneller();
      const t = await klipTabani();
      const boylar = p.map((x) => Number(x.kutu.boy.toFixed(3)));
      klipOlcum[klip] = { sure: p[0].sure, kare: t?.kare, enAltM: t ? Number(t.enAlt.toFixed(4)) : null, enAltS: t ? Number(t.enAltZaman.toFixed(3)) : null, boylar };
      b.kanit(t !== null && Math.abs(t.enAlt) <= TABAN_IZNI,
        `${k} ${klip}: ayakkabı tabanı en alt ${t ? (t.enAlt * 100).toFixed(1) : '?'} cm (0 ± 1 cm, ${t?.kare} kare)`);
      if (klip !== 'bekle') await goruntu(`${k}-${klip}-serit`);
    }
    for (const oran of [0, 0.25, 0.5, 0.75]) {
      await ac(`${m}&klip=yuru&kare=${oran}&gorunum=yan`);
      await goruntu(`${k}-yuru-${String(oran).replace('.', '')}`);
    }
    await ac(`${m}&klip=yuru&kare=0,0.25,0.5,0.75&gorunum=on`);
    await goruntu(`${k}-yuru-on-serit`);
    olcum[k] = { boyM: Number(dinlenme.kutu.boy.toFixed(3)), ucgen: dinlenme.ucgen, cizim: dinlenme.cizim, klipler: klipOlcum };
  }
  // Karşılaştırma: aynı karakterin hafif ve generic vekil ağı yan yana
  for (const [a, c] of [['oyuncu-female1605', 'oyuncu-female_generic'], ['oyuncu-male1591', 'oyuncu-male_generic']]) {
    if (!fs.existsSync(path.join(MODEL, 'deneme', `${a}.glb`)) || !fs.existsSync(path.join(MODEL, 'deneme', `${c}.glb`))) continue;
    await ac(`model=model/deneme/${a}.glb,model/deneme/${c}.glb&gorunum=on,yuz`);
    await goruntu(`karsilastir-${a.replace('oyuncu-', '')}-${c.replace('oyuncu-', '')}`);
  }
  if (fs.existsSync(path.join(MODEL, 'deneme', 'oyuncu-female1605.glb')) && fs.existsSync(path.join(MODEL, 'deneme', 'oyuncu-male1591.glb'))) {
    await ac('model=model/deneme/oyuncu-female1605.glb,model/deneme/oyuncu-male1591.glb&gorunum=on,yan,yuz');
    await goruntu('secim-kadin-erkek');
  }
  if (fs.existsSync(path.join(MODEL, 'saray.glb'))) {
    await ac('model=model/saray.glb&gorunum=kus,on');
    await goruntu('saray-kus-on');
    await ac('model=model/saray.glb&gorunum=kus&carp=1');
    await goruntu('saray-carp');
    olcum.saray = (await paneller()).map((x) => ({ ucgen: x.ucgen, cizim: x.cizim }));
  }
  b.rapor('olcum', olcum);
  b.rapor('png', yazilan);
}
