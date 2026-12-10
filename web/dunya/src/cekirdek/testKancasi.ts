// Test kancası (MIMARI.md §6.9). P1. Yalnız ?test ile kurulur.
//
// - Hazır olma sözleşmesi: <html data-durum="yukleniyor|hazir|hata"> (+ data-durum-ayrinti). Sayfa başlığı
//   kullanılmaz (kullanıcıya görünür). 'hazir' koşulunu ana.ts verir: arazi.bosta() doğru ve 3 kare çizildi.
// - window.__agriTest: paketler kendi işlevlerini islevEkle(ad, f) ile kendi modüllerinden ekler; var
//   olanların anlamı değişmez.
// - Kare ölçümleri halka tamponlarda tutulur (bellek ayrılmaz): olcumAl(sifirla?) ile okunur. kareMs,
//   karenin CPU süresidir (güncelleme + çizim komutlarının gönderimi; RAF aralığı DEĞİL, MIMARI.md §10.4).
// - GPU süresi (EXT_disjoint_timer_query_webgl2 varsa) gpuEkle ile gecikmeli eklenir.

import type { TestKancasi } from './arayuzler.ts';

type Islevler = Record<string, (...a: unknown[]) => unknown>;
export type KareKaydi = Parameters<TestKancasi['kaydet']>[0];

declare global {
  interface Window { __agriTest?: Islevler }
}

/** Halka boyu: 60 fps'te ≈ 4,5 dk */
const HALKA = 16_384;

export interface OlcumDokumu {
  /** Döküm alındığında toplam çizilen kare */
  kare: number;
  /** Halkadaki örnekler (en eski önce) */
  kareMs: number[];
  cagri: number[];
  ucgen: number[];
  gpuMs: number[];
  /** Son karenin değerleri */
  doku: number;
  geometri: number;
  /** Halka taştıysa true (en eskiler kayboldu) */
  tasti: boolean;
}

export interface TestKancasiP1 extends TestKancasi {
  readonly son: KareKaydi | null;
  /** GPU süresi (ms), sorgu sonucu gelince */
  gpuEkle(ms: number): void;
  olcumAl(sifirla?: boolean): OlcumDokumu;
}

function halka() {
  return { veri: new Float64Array(HALKA), n: 0, bas: 0 };
}
type Halka = ReturnType<typeof halka>;

function ekle(h: Halka, x: number): void {
  const i = (h.bas + h.n) % HALKA;
  h.veri[i] = x;
  if (h.n < HALKA) h.n++;
  else h.bas = (h.bas + 1) % HALKA;
}

function dok(h: Halka): number[] {
  const d = new Array<number>(h.n);
  for (let k = 0; k < h.n; k++) d[k] = h.veri[(h.bas + k) % HALKA];
  return d;
}

export function testKancasiKur(): TestKancasiP1 {
  const islevler: Islevler = {};
  window.__agriTest = islevler;
  const son: KareKaydi = { kareMs: 0, cagri: 0, ucgen: 0, doku: 0, geometri: 0 };
  let sonVar = false;
  let kareSayisi = 0;
  let tasti = false;
  const kareMs = halka();
  const cagri = halka();
  const ucgen = halka();
  const gpuMs = halka();

  const kancasi: TestKancasiP1 = {
    durum(d, ayrinti) {
      const kok = document.documentElement;
      kok.dataset.durum = d;
      if (ayrinti) kok.dataset.durumAyrinti = ayrinti;
      else delete kok.dataset.durumAyrinti;
    },
    kaydet(o) {
      son.kareMs = o.kareMs;
      son.cagri = o.cagri;
      son.ucgen = o.ucgen;
      son.doku = o.doku;
      son.geometri = o.geometri;
      sonVar = true;
      kareSayisi++;
      if (kareMs.n === HALKA) tasti = true;
      ekle(kareMs, o.kareMs);
      ekle(cagri, o.cagri);
      ekle(ucgen, o.ucgen);
    },
    islevEkle(ad, f) {
      islevler[ad] = f;
    },
    get son() {
      return sonVar ? son : null;
    },
    gpuEkle(ms) {
      ekle(gpuMs, ms);
    },
    olcumAl(sifirla = false) {
      const d: OlcumDokumu = {
        kare: kareSayisi,
        kareMs: dok(kareMs),
        cagri: dok(cagri),
        ucgen: dok(ucgen),
        gpuMs: dok(gpuMs),
        doku: son.doku,
        geometri: son.geometri,
        tasti,
      };
      if (sifirla) {
        for (const h of [kareMs, cagri, ucgen, gpuMs]) {
          h.n = 0;
          h.bas = 0;
        }
        tasti = false;
      }
      return d;
    },
  };
  kancasi.islevEkle('son', () => (sonVar ? { ...son } : null));
  kancasi.islevEkle('olcumAl', (sifirla) => kancasi.olcumAl(sifirla === true));
  return kancasi;
}
