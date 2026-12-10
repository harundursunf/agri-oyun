// S0 yürüyen iskelet senaryosu: 3B dünya analitik veriyle açılır, oyuncu 2 s ileri yürür, konum değişir.
// Her paket kendi modülünü değiştirdikten sonra bunun hâlâ geçtiğini görebilir:
//   npm run senaryo -- iskelet

import type { UtmNokta } from '../../../ortak/sozlesme.ts';
import type { SenaryoBaglami } from '../tipler.ts';

export async function calistir(b: SenaryoBaglami): Promise<void> {
  await b.ac(b.dunyaAdresi());

  const once = await b.testIslevi<UtmNokta>('konum');
  const kademe = await b.testIslevi<string>('kademe');
  b.kanit(['dusuk', 'orta', 'yuksek'].includes(kademe), `kademe ${kademe}`);
  await b.goruntu('once');

  await b.basKlavye('ileri', 2000);
  await b.bekle(100);
  const sonra = await b.testIslevi<UtmNokta>('konum');
  const yol = Math.hypot(sonra.e - once.e, sonra.n - once.n);
  b.rapor('yuruyus', { once, sonra, yolM: Number(yol.toFixed(2)) });
  // 2 s yürüme (1,4 m/s) ≈ 2,8 m; başsız tarayıcıda kare hızı oynayabilir
  b.kanit(yol > 1, `oyuncu ilerlemedi: ${yol.toFixed(3)} m`);
  b.kanit(sonra.n > once.n, 'başlangıç yönü kuzey; oyuncu kuzeye gitmeli');
  b.kanit(Number.isFinite(sonra.h) && Math.abs(sonra.h - once.h) < 1, `oyuncu zeminden ayrıldı: ${once.h} → ${sonra.h}`);
  await b.goruntu('sonra');

  // Işınlama: 1,5 km doğuya; kayan orijin kaymalı, oyuncu zemine kenetlenmeli
  const hedef = { e: once.e + 1_500, n: once.n };
  const varis = await b.testIslevi<UtmNokta>('isinla', hedef.e, hedef.n);
  b.kanit(Math.abs(varis.e - hedef.e) < 1e-6 && Math.abs(varis.n - hedef.n) < 1e-6, 'ışınlama konumu tutmadı');
  await b.bekle(200);
  const orijin = await b.testIslevi<UtmNokta>('orijin');
  b.kanit(Math.hypot(orijin.e - hedef.e, orijin.n - hedef.n) < 2, `orijin kaymadı: ${JSON.stringify(orijin)}`);
  const kare = await b.olc();
  b.kanit(kare !== null && kare.cagri > 0, 'çizim çağrısı yok');
  b.rapor('olcum', kare);
}
