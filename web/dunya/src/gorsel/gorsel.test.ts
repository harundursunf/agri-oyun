// Görsel hesapların sınaması: güneş konumu, gün ışığı düzeyleri, atmosfer sönümü, ufuk altı zemin.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KADEMELER } from '../../../../ortak/sozlesme.ts';
import { AEROSOL_OLCEK_M, BASVURU_YUKSEKLIGI_M, KOSCHMIEDER, RAYLEIGH_DENIZ, aerosolSonumu, egimCarpani, gecirgenlik } from './atmosfer.ts';
import {
  OGLE_IZGARA_AZIMUTU, SARAY_ENLEM, YAZ_GUNU, basincOrani, disAydinlik, dogrudanDikAydinlik, gokYatayAydinlik, gokYonu,
  gunesEgimi, gunIsigiRengi, havaKutlesi, ogleYuksekligi, parlaklik, yazOglesiGunesi, yondenGok,
} from './gunes.ts';

const yakin = (a: number, b: number, tol: number, ileti?: string) => assert.ok(Math.abs(a - b) <= tol, `${ileti ?? ''} ${a} ≉ ${b} (±${tol})`);

test('güneş: 15 Temmuz eğimi ≈ 21,5°, sarayda öğle yüksekliği ≈ 72°, ızgara azimutu 180,55°', () => {
  yakin(gunesEgimi(YAZ_GUNU), 21.5, 0.2);
  yakin(gunesEgimi(172), 23.45, 0.01, 'gündönümü');
  yakin(ogleYuksekligi(SARAY_ENLEM, YAZ_GUNU), 72.0, 0.2);
  yakin(OGLE_IZGARA_AZIMUTU, 180.55, 0.01);
});

test('hava kütlesi ve ISA basıncı', () => {
  yakin(havaKutlesi(90), 1, 1e-3);
  yakin(havaKutlesi(30), 1.995, 0.01); // Kasten-Young: 30°'de ≈ 1,99
  yakin(basincOrani(0), 1, 1e-12);
  yakin(basincOrani(1937), 0.7907, 0.002);
});

test('IES açık gök: dış aydınlık temmuzda ≈ 123 klx; sarayda doğrudan ≈ 104 klx, gök ≈ 16 klx', () => {
  yakin(disAydinlik(YAZ_GUNU), 123.3, 0.3);
  yakin(disAydinlik(2), 127.5 * 1.034, 1e-9, 'günberi');
  const g = yazOglesiGunesi();
  yakin(g.dikAydinlik, 103.6, 0.5);
  yakin(g.gokAydinligi, 15.9, 0.1);
  yakin(gokYatayAydinlik(90), 16.3, 1e-9);
  // Doğrudan yatay / gök oranı açık gökte 5–8 aralığında
  const oran = (g.dikAydinlik * Math.sin((g.yukseklikDerece * Math.PI) / 180)) / g.gokAydinligi;
  assert.ok(oran > 5 && oran < 8, `${oran}`);
  assert.ok(dogrudanDikAydinlik(72, YAZ_GUNU, 0) < g.dikAydinlik, 'deniz düzeyinde daha az');
});

test('gök yönü: azimut kuzeyden saat yönünde; +x doğu, +z güney', () => {
  const k = gokYonu(0, 0);
  yakin(k.z, -1, 1e-12);
  const d = gokYonu(90, 0);
  yakin(d.x, 1, 1e-12);
  const o = yondenGok(gokYonu(180.55, 72));
  yakin(o.azimutDerece, 180.55, 1e-9);
  yakin(o.yukseklikDerece, 72, 1e-9);
});

test('CIE gün ışığı rengi: 6.504 K ≈ D65 beyazı; 5.772 K sıcak', () => {
  const d65 = gunIsigiRengi(6504);
  for (const k of d65) yakin(k, 1, 0.02);
  const g = gunIsigiRengi(5772);
  yakin(parlaklik(...g), 1, 0.01);
  assert.ok(g[0] > g[1] && g[1] > g[2]);
});

test('atmosfer: ovada (1.591 m) yatay görüşte %2 karşıtlık (Koschmieder), kenar örtüsü hariç', () => {
  for (const ad of ['dusuk', 'orta', 'yuksek'] as const) {
    const V = KADEMELER[ad].gorusM;
    const sM = aerosolSonumu(V);
    const sR = RAYLEIGH_DENIZ[1] * Math.exp(-BASVURU_YUKSEKLIGI_M / 8000);
    yakin((sM + sR) * V, KOSCHMIEDER, 1e-9, ad);
    // Kenar örtüsü başlamadan (0,8 V) yatay geçirgenlik e^(−3,912·0,8)
    const T = gecirgenlik(0.8 * V, BASVURU_YUKSEKLIGI_M, 0, V);
    yakin(T[1], Math.exp(-KOSCHMIEDER * 0.8), 1e-6, ad);
    // Kanal sırası: mavi en çok söner (Rayleigh)
    assert.ok(T[2] < T[1] && T[1] < T[0]);
    // Görüş sınırında tamamen örtülür
    assert.ok(gecirgenlik(V, BASVURU_YUKSEKLIGI_M, 0, V)[1] < 1e-9);
  }
});

test('atmosfer: 25 km ötedeki 5.000 m zirve eteğinden açık görünür (yukarı bakan ışın seyrek havadan geçer)', () => {
  const V = KADEMELER.orta.gorusM;
  const etek = gecirgenlik(25_000, 1_937, 0, V)[1];
  const zirve = gecirgenlik(25_090, 1_937, 3_200, V)[1];
  assert.ok(zirve > etek * 2, `zirve ${zirve}, etek ${egimCarpani(0)} ${etek}`);
  yakin(egimCarpani(1e-6), 1, 1e-6);
  yakin(egimCarpani(3200 / AEROSOL_OLCEK_M), (1 - Math.exp(-3200 / AEROSOL_OLCEK_M)) / (3200 / AEROSOL_OLCEK_M), 1e-12);
});
