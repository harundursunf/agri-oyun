// Saray çevresi 800x800 m yerel yükseklik haritası üretici (ÇEVRE 1a).
// Kullanım (uzakta, 'npm run arazi' sonrasında):
//   node araclar/saray-cevre/yukseklik.ts

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { noktaninKarosu } from '../../ortak/izgara.ts';
import { IZGARA, type Karo, type KatmanListesi } from '../../ortak/sozlesme.ts';
import { karoOku } from '../arazi/karolar.ts';
import { enDerinKaro, karoOrnekle, sayiAnahtari, type YukseklikOrnegi } from '../../web/dunya/src/arazi/ornekle.ts';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const YUKS_KOK = path.join(KOK, 'statik/dunya/v1/yuks');
const CIKTI_JSON = path.join(KOK, 'belgeler/saray/cevre-yukseklik.json');
const CIKTI_BIN = path.join(KOK, 'belgeler/saray/cevre-yukseklik.bin');

// SARAY.md §2.2 ve dogubayazit.json saray yerleşimi
const E0 = 425196.744;
const N0 = 4374861.281;
const H0 = 1936.4;
const GAMMA_DERECE = 25.854;
const GAMMA = (GAMMA_DERECE * Math.PI) / 180;
const COS_G = Math.cos(GAMMA);
const SIN_G = Math.sin(GAMMA);
const OLCEK_K = 0.99967;

const X_MIN = -400;
const X_MAX = 400;
const Y_MIN = -400;
const Y_MAX = 400;
const ADIM = 2;
const NX = Math.round((X_MAX - X_MIN) / ADIM) + 1;
const NY = Math.round((Y_MAX - Y_MIN) / ADIM) + 1;

function yerelToUTM(x: number, y: number): { e: number; n: number } {
  return {
    e: E0 + OLCEK_K * (x * COS_G + y * SIN_G),
    n: N0 + OLCEK_K * (-x * SIN_G + y * COS_G),
  };
}

function karolariYukle(kok: string): Map<number, Karo> {
  const liste = JSON.parse(fs.readFileSync(path.join(kok, 'liste.json'), 'utf8')) as KatmanListesi;
  const harita = new Map<number, Karo>();
  for (const [zs, xy] of Object.entries(liste.karolar)) {
    const z = Number(zs);
    for (const [x, y] of xy) {
      const k = karoOku(path.join(kok, String(z), String(x), `${y}.karo`));
      harita.set(sayiAnahtari(z, x, y), k);
    }
  }
  return harita;
}

function main(): void {
  if (!fs.existsSync(path.join(YUKS_KOK, 'liste.json'))) {
    throw new Error(`Yükseklik karoları yok: ${YUKS_KOK}. Önce 'npm run arazi' çalıştırın.`);
  }
  const karolar = karolariYukle(YUKS_KOK);
  const veri = new Float32Array(NX * NY);
  const gecici: YukseklikOrnegi = { h: 0, dE: 0, dN: 0 };

  const ornekleNokta = (e: number, n: number): { h: number; zKaro: number } => {
    const enDerin = enDerinKaro(noktaninKarosu(e, n, IZGARA.enDerinVeriZ), karolar, IZGARA.enDerinVeriZ);
    if (!enDerin) throw new Error(`Karo bulunamadı: E=${e.toFixed(2)}, N=${n.toFixed(2)}`);
    const k = karolar.get(sayiAnahtari(enDerin.z, enDerin.x, enDerin.y))!;
    const r = karoOrnekle(k, e, n, gecici);
    if (!r) throw new Error(`Örnekleme başarısız: E=${e.toFixed(2)}, N=${n.toFixed(2)}`);
    return { h: r.h, zKaro: enDerin.z };
  };

  let minZ = Infinity;
  let maxZ = -Infinity;
  const zSeviyeleri = new Set<number>();

  for (let iy = 0; iy < NY; iy++) {
    const y = Y_MIN + iy * ADIM;
    for (let ix = 0; ix < NX; ix++) {
      const x = X_MIN + ix * ADIM;
      const { e, n } = yerelToUTM(x, y);
      const { h, zKaro } = ornekleNokta(e, n);
      const zYerel = h - H0;
      veri[iy * NX + ix] = zYerel;
      if (zYerel < minZ) minZ = zYerel;
      if (zYerel > maxZ) maxZ = zYerel;
      zSeviyeleri.add(zKaro);
    }
  }

  const ornekNoktalar = [
    { ad: 'cumle_kapisi', x: 0, y: 0 },
    { ad: 'on_meydan_dogu', x: 25, y: 0 },
    { ad: 'otopark_merkez', x: 36, y: -16 },
    { ad: 'gd_kose', x: -1.13, y: -20.86 },
    { ad: 'guney_egik_orta', x: -50, y: -30 },
    { ad: 'harem_gb', x: -123.25, y: -16.62 },
    { ad: 'muze_cafe_yakini', x: 75, y: -35 },
  ].map((p) => {
    const { e, n } = yerelToUTM(p.x, p.y);
    const { h, zKaro } = ornekleNokta(e, n);
    return {
      ...p,
      e: Number(e.toFixed(3)),
      n: Number(n.toFixed(3)),
      h: Number(h.toFixed(3)),
      zYerel: Number((h - H0).toFixed(3)),
      zKaro,
    };
  });

  fs.mkdirSync(path.dirname(CIKTI_JSON), { recursive: true });
  fs.writeFileSync(CIKTI_BIN, Buffer.from(veri.buffer, veri.byteOffset, veri.byteLength));
  fs.writeFileSync(
    CIKTI_JSON,
    JSON.stringify(
      {
        aciklama: 'İshak Paşa Sarayı çevresi 800x800 m yerel yükseklik haritası (oyun karolarından Catmull-Rom)',
        cerceve: { e0: E0, n0: N0, h0: H0, gammaDerece: GAMMA_DERECE, olcekK: OLCEK_K },
        izgara: {
          xMin: X_MIN,
          xMax: X_MAX,
          yMin: Y_MIN,
          yMax: Y_MAX,
          adim: ADIM,
          nx: NX,
          ny: NY,
          duzen: 'satir_sira_y_sonra_x_float32_le_metre',
          dosya: 'cevre-yukseklik.bin',
        },
        istatistik: {
          minZYerel: Number(minZ.toFixed(3)),
          maxZYerel: Number(maxZ.toFixed(3)),
          kullanilanKaroZ: [...zSeviyeleri].sort((a, b) => a - b),
        },
        dogrulamaNoktalari: ornekNoktalar,
      },
      null,
      2,
    ),
  );

  console.log(`[yukseklik] Yazıldı: ${CIKTI_JSON} ve ${CIKTI_BIN} (${NX}x${NY}, zYerel: ${minZ.toFixed(2)}..${maxZ.toFixed(2)} m)`);
  for (const p of ornekNoktalar) {
    console.log(`  - ${p.ad}: (${p.x}, ${p.y}) -> h=${p.h} m (zYerel=${p.zYerel} m, z=${p.zKaro})`);
  }
}

main();
