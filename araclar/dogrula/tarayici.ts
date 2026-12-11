// goruntu.ts ve senaryo.ts'in ortak parçaları: sunucu, başsız Edge, sayfa açma, hata toplama.
//
// Tarayıcı indirilmez: playwright-core kurulu Edge'i kullanır (channel: 'msedge').
// Görüntü 1280 × 720, deviceScaleFactor 1, reducedMotion 'reduce' (MIMARI.md §10.2).

import net from 'node:net';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { DEPO_KOKU } from '../yollar.ts';

export type GpuKipi = 'yerel' | 'yazilim';
/** hazir: <html data-durum="hazir"> beklenir (3B). yukleme: load + yazı tipleri + sabit süre (2B). */
export type BeklemeKipi = 'hazir' | 'yukleme';

export interface Sunucu {
  /** Sonu '/' ile biten kök adres, örn. http://127.0.0.1:51234/ */
  kok: string;
  kapat(): Promise<void>;
}

/** Boş bir TCP portu bulur. */
async function bosPort(): Promise<number> {
  return new Promise((coz, reddet) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reddet);
    s.listen(0, '127.0.0.1', () => {
      const adres = s.address();
      const port = typeof adres === 'object' && adres ? adres.port : 0;
      s.close(() => coz(port));
    });
  });
}

/**
 * kok verilmişse o sunucuya bağlanır (örn. eski `npm start` ya da `npm start` ile dist/).
 * Verilmemişse depo kökündeki vite.config.ts ile rastgele portta bir Vite geliştirme sunucusu açar.
 */
export async function sunucuHazirla(kok?: string): Promise<Sunucu> {
  if (kok) return { kok: kok.endsWith('/') ? kok : kok + '/', kapat: async () => {} };
  const { createServer } = await import('vite');
  const port = await bosPort();
  const sunucu = await createServer({
    configFile: path.join(DEPO_KOKU, 'vite.config.ts'),
    logLevel: 'warn',
    clearScreen: false,
    server: { host: '127.0.0.1', port, strictPort: true, open: false },
  });
  await sunucu.listen();
  return { kok: `http://127.0.0.1:${port}/`, kapat: () => sunucu.close() };
}

export async function tarayiciAc(gpu: GpuKipi = 'yerel'): Promise<Browser> {
  // yazilim: CI için SwiftShader (MIMARI.md §10.2). WebGPU bayraklarıyla birlikte verilmez.
  const args = gpu === 'yazilim'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--ignore-gpu-blocklist'];
  return chromium.launch({ channel: 'msedge', headless: true, args });
}

/**
 * CSS geçişleri ve animasyonları sayfa yüklenmeden kapatılır (Playwright'ın animations: 'disabled'
 * seçeneğine benzer, ama görüntü anında değil baştan). Neden [ölçüldü, 2026-12-10, eski server.js ile]:
 * 2B'de .y-yer yazılarının opaklık geçişi bitse de Edge "Doğubayazıt" yazısını kimi çalıştırmada
 * ~0,2 px kaymış tarıyor (aynı DOM, aynı getBoundingClientRect); taze sayfaların yaklaşık yarısında
 * 715 piksel fark çıkıyordu. Ayrıca 2B ilçeye girerken paftayı geçişin ortasında ölçüyor; görüntü
 * zamanlamaya bağlı kalıyor. Geçişler ve CSS animasyonları kapalıyken üç 2B sayfasında 8/8 çalıştırma
 * birebir aynı. 2B dosyalarına dokunulmaz; yalnız test tarayıcısına bir <style> eklenir. Web Animations
 * API (element.animate) etkilenmez; 2B onu reducedMotion ile zaten 1 ms'ye indiriyor.
 * Taban görüntüleri (taban/2b-*.png) de bu kipte, taşımadan önceki kodla (0950cbc, eski server.js) alındı.
 */
const GECIS_KAPAT_CSS =
  '*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important}';

/** Sayfa hatalarını toplar: konsol hatası ya da pageerror tek başına başarısızlıktır. */
export async function sayfaAc(tarayici: Browser, hatalar: string[]): Promise<Page> {
  const baglam = await tarayici.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  });
  await baglam.addInitScript((css: string) => {
    const ekle = () => {
      const s = document.createElement('style');
      s.dataset.agriTest = 'gecis-kapat';
      s.textContent = css;
      document.head.append(s);
    };
    if (document.head) ekle();
    else document.addEventListener('DOMContentLoaded', ekle, { once: true });
  }, GECIS_KAPAT_CSS);
  const sayfa = await baglam.newPage();
  sayfa.on('console', (m) => {
    if (m.type() === 'error') hatalar.push(`konsol: ${m.text()}`);
  });
  sayfa.on('pageerror', (h) => hatalar.push(`pageerror: ${h.message}`));
  return sayfa;
}

/** Sayfa adresini kökle birleştirir: 'dunya/?test' → http://…/dunya/?test, '?atla' → http://…/?atla */
export function adres(kok: string, sayfa: string): string {
  if (/^https?:\/\//.test(sayfa)) return sayfa;
  return kok + sayfa.replace(/^\/+/, '');
}

/** Yazılım GPU'sunda (SwiftShader) bütün sahne ≈ 1–4 s/kare: zaman aşımları AGRI_ZAMAN_CARPANI ile çarpılır (varsayılan 1) */
export const ZAMAN_CARPANI = Math.max(1, Number(process.env.AGRI_ZAMAN_CARPANI) || 1);

export interface BeklemeSecenegi {
  bekle?: BeklemeKipi;
  /** Hazır olduktan sonra ek bekleme (ms). yukleme kipinde varsayılan 1500. */
  sureMs?: number;
  zamanAsimiMs?: number;
}

/** Sayfayı açar ve kipe göre hazır olmasını bekler. data-durum="hata" olursa hata fırlatır. */
export async function acVeBekle(sayfa: Page, url: string, s: BeklemeSecenegi = {}): Promise<void> {
  const kip = s.bekle ?? 'hazir';
  const zamanAsimi = (s.zamanAsimiMs ?? 60_000) * ZAMAN_CARPANI;
  await sayfa.goto(url, { waitUntil: 'load', timeout: zamanAsimi });
  if (kip === 'hazir') {
    await sayfa.waitForFunction(
      () => {
        const d = document.documentElement.dataset.durum;
        return d === 'hazir' || d === 'hata';
      },
      null,
      { timeout: zamanAsimi, polling: 100 },
    );
    const [durum, ayrinti] = await sayfa.evaluate(() => [
      document.documentElement.dataset.durum ?? '',
      document.documentElement.dataset.durumAyrinti ?? '',
    ]);
    if (durum !== 'hazir') throw new Error(`sayfa data-durum="${durum}" ${ayrinti}`);
  } else {
    await sayfa.evaluate(() => document.fonts.ready.then(() => undefined));
  }
  const ek = s.sureMs ?? (kip === 'yukleme' ? 1500 : 0);
  if (ek > 0) await sayfa.waitForTimeout(ek);
}
