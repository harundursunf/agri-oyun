// Güç politikası ve dayanıklılık (MIMARI.md §6.10). P1.
//
// - Sekme gizlenince (visibilitychange) çizim tamamen durur: dongu.duraklat('gizli'); kayıt boşaltılır.
// - WebGL bağlamı kaybolunca (mobilde jetsam, sürücü sıfırlaması) konum kaydedilir (KayitServisi.bosalt)
//   ve sayfa yeniden yüklenir. Kısa sürede üst üste kayıp olursa (yeniden yükleme döngüsü) yüklemez, hata
//   gösterir.
// - powerPreference ve kare hızı sınırları derinlik.ts (rendererKur) ve dongu.ts'te.

import type { DonguDenetimi } from './arayuzler.ts';

/** Bu süre içinde (ms) bu kadar kayıp olursa yeniden yüklenmez */
const KAYIP_PENCERESI_MS = 60_000;
const KAYIP_SINIRI = 3;
const KAYIP_ANAHTARI = 'agri-baglam-kayiplari';
/** bosalt'ı en çok bu kadar bekle (ms); kayıt takılırsa da yeniden yüklensin */
const BOSALT_BEKLEME_MS = 1_500;

export interface GucSecenekleri {
  tuval: HTMLCanvasElement;
  dongu: DonguDenetimi;
  /** Kayıt servisi henüz kurulmamış olabilir: çağrı anında sorulur */
  kayitBosalt: () => Promise<void> | void;
  /** Yeniden yüklenmeyecekse kullanıcıya gösterilecek hata */
  hata: (ileti: string) => void;
  /** Bağlam kaybında yeniden yükleme (test: sayılır) */
  yenidenYukle?: () => void;
}

function kayiplariOku(): number[] {
  try {
    const d = JSON.parse(sessionStorage.getItem(KAYIP_ANAHTARI) ?? '[]') as unknown;
    return Array.isArray(d) ? d.filter((x): x is number => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

function kayiplariYaz(d: number[]): void {
  try {
    sessionStorage.setItem(KAYIP_ANAHTARI, JSON.stringify(d));
  } catch {
    // önemsiz
  }
}

async function zamanSinirli(p: Promise<void> | void, ms: number): Promise<void> {
  await Promise.race([Promise.resolve(p).catch(() => undefined), new Promise<void>((coz) => setTimeout(coz, ms))]);
}

export function gucKur(s: GucSecenekleri): { birak(): void } {
  const gorunurluk = () => {
    if (document.hidden) {
      s.dongu.duraklat('gizli');
      void zamanSinirli(s.kayitBosalt(), BOSALT_BEKLEME_MS);
    } else {
      s.dongu.surdur('gizli');
    }
  };

  const baglamKaybi = (e: Event) => {
    // Varsayılanı engellemek tarayıcıya "geri yüklenecek" der; biz yeniden yükleyeceğiz, gerek yok
    void e;
    s.dongu.duraklat('gizli');
    const simdi = Date.now();
    const kayiplar = kayiplariOku().filter((t) => simdi - t < KAYIP_PENCERESI_MS);
    kayiplar.push(simdi);
    kayiplariYaz(kayiplar);
    if (kayiplar.length > KAYIP_SINIRI) {
      s.hata('Grafik bağlamı kısa sürede birkaç kez kayboldu. Sayfayı kendiniz yenileyin ya da düşük kaliteyi seçin.');
      return;
    }
    void zamanSinirli(s.kayitBosalt(), BOSALT_BEKLEME_MS).then(() => (s.yenidenYukle ?? (() => location.reload()))());
  };

  document.addEventListener('visibilitychange', gorunurluk);
  s.tuval.addEventListener('webglcontextlost', baglamKaybi);
  gorunurluk();

  return {
    birak() {
      document.removeEventListener('visibilitychange', gorunurluk);
      s.tuval.removeEventListener('webglcontextlost', baglamKaybi);
    },
  };
}
