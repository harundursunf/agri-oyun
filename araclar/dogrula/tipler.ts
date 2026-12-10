// Senaryo bağlamı (MIMARI.md §10.2). Her paket kendi senaryosunu araclar/dogrula/senaryolar/<paket>.ts
// dosyasına yazar ve `export async function calistir(b: SenaryoBaglami)` dışa aktarır:
//
//   import type { SenaryoBaglami } from '../tipler.ts';
//   export async function calistir(b: SenaryoBaglami) {
//     await b.ac(b.dunyaAdresi());
//     const once = await b.testIslevi<UtmNokta>('konum');
//     await b.basKlavye('ileri', 2000);
//     b.kanit(..., 'oyuncu ilerlemedi');
//     await b.goruntu('sonra');
//   }
//
// Çalıştırma: npm run senaryo -- <ad> [--veri ornek|sentetik|v1] [--kademe dusuk|orta|yuksek]
//             [--yavaslat 4] [--kok <url>] [--gpu yerel|yazilim]

import type { Page } from 'playwright-core';
import type { BeklemeKipi } from './tarayici.ts';

export interface SenaryoSecenekleri {
  /** ?veri= (varsayılan ornek: analitik yüzey, ağ yok) */
  veri: 'ornek' | 'sentetik' | 'v1';
  /** ?kalite= ; verilmezse sayfa kendi seçer */
  kademe?: 'dusuk' | 'orta' | 'yuksek';
  /** CDP Emulation.setCPUThrottlingRate (mobil vekili: 4) */
  yavaslat?: number;
}

export interface SenaryoBaglami {
  /** playwright-core sayfası (1280 × 720, reducedMotion 'reduce') */
  sayfa: Page;
  /** Sunucunun kök adresi, '/' ile biter */
  kok: string;
  secenekler: Readonly<SenaryoSecenekleri>;
  /** Senaryonun çıktı klasörü: ciktilar/senaryo/<ad>/ */
  cikti: string;
  /** Şimdiye dek toplanan konsol hataları ve pageerror'lar; senaryo sonunda boş değilse başarısız */
  readonly hatalar: string[];

  /**
   * Seçeneklere göre 3B dünya adresi: 'dunya/?test&veri=<veri>[&kalite=<kademe>]' + ek.
   * ek '&' ile başlamalı, örn. '&kamera=ust'.
   */
  dunyaAdresi(ek?: string): string;
  /** Köke göre adresi açar ve bekler (varsayılan: data-durum="hazir"; 2B için bekle: 'yukleme'). */
  ac(url: string, s?: { bekle?: BeklemeKipi; sureMs?: number }): Promise<void>;
  /** Ekran görüntüsü: <cikti>/<ad>.png; yolu döner. */
  goruntu(ad: string): Promise<string>;
  /** window.__agriTest[ad](...arg) çağırır ve sonucu döner (yalnız ?test sayfalarında). */
  testIslevi<T = unknown>(ad: string, ...arg: unknown[]): Promise<T>;
  bekle(ms: number): Promise<void>;
  /**
   * Bir tuşu ms boyunca basılı tutar. Eylem adı (ileri, geri, sol, sag, kos, etkilesim, menu) ya da
   * Playwright tuş adı ('KeyW', 'ArrowUp', 'Shift' …) verilebilir.
   */
  basKlavye(tus: string, ms: number): Promise<void>;
  /** Koşul yanlışsa senaryoyu iletiyle başarısız yapar. */
  kanit(kosul: unknown, ileti: string): asserts kosul;
  /** Son karenin ölçümü (TestKancasi.kaydet): kareMs, cagri, ucgen, doku, geometri */
  olc(): Promise<{ kareMs: number; cagri: number; ucgen: number; doku: number; geometri: number } | null>;
  /** Senaryo raporuna bir alan ekler (çıktı JSON'unda görünür). */
  rapor(ad: string, deger: unknown): void;
}

export type SenaryoIslevi = (b: SenaryoBaglami) => Promise<void>;

/** Eylem adı → Playwright tuşu (girdi saplamasının klavye eşlemesi, MIMARI.md §6.7) */
export const EYLEM_TUSLARI: Readonly<Record<string, string>> = {
  ileri: 'KeyW',
  geri: 'KeyS',
  sol: 'KeyA',
  sag: 'KeyD',
  kos: 'Shift',
  etkilesim: 'KeyE',
  menu: 'Escape',
};
