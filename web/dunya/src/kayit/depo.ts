// Yerel kayıt deposu (MIMARI.md §6.8): KayitDeposu'nun localStorage gerçeklemesi. P6.
//
// - Yalnız 'agri-dunya-1'e dokunur. Başka bir anahtar (özellikle 2B'nin 'agri-kayit-1'i) istenirse depolamaya
//   HİÇ gitmeden hata fırlatır: tek yazıcı ilkesi kodla korunur (MIMARI.md §2 karar 15).
// - Depolama yoksa (gizli sekme, engelli çerez) ya da yazma hata verirse (QuotaExceededError) oyun çökmez:
//   değer bellekte tutulur, kayıt o oturumla sınırlı kalır (kalici = false).
// - Yazma ve silme çağrı anında, eşzamanlı yapılır (Promise yalnız arayüz için): pagehide'da bosalt()
//   sayfa kapanmadan diske ulaşır.
//
// DOM'a bağlı değildir; depolama dışarıdan verilir (testte sahtesi).

import { KAYIT_ANAHTARI } from '../../../../ortak/sozlesme.ts';
import type { KayitDeposu } from '../cekirdek/arayuzler.ts';

/** localStorage'ın kullanılan parçası */
export interface DepolamaAlani {
  getItem(anahtar: string): string | null;
  setItem(anahtar: string, deger: string): void;
  removeItem(anahtar: string): void;
}

/** 3B'nin okuyup yazabildiği tek anahtar */
export const IZINLI_ANAHTARLAR: ReadonlySet<string> = new Set([KAYIT_ANAHTARI.dunya]);

export interface YerelKayitDeposu extends KayitDeposu {
  /** Açılışta eşzamanlı okuma (localStorage eşzamanlıdır; KayitServisi okumaları bellekten yapar) */
  okuHemen(anahtar: string): string | null;
  /** Hemen silme (?sifirla, sayfa açılışında) */
  silHemen(anahtar: string): void;
  /** false: depolama yok ya da son yazma başarısız; kayıt bu oturumla sınırlı */
  readonly kalici: boolean;
}

function anahtarDenetle(anahtar: string): void {
  if (!IZINLI_ANAHTARLAR.has(anahtar)) {
    throw new Error(`3B kayıt deposu yalnız ${[...IZINLI_ANAHTARLAR].join(', ')} anahtarına dokunur (istenen: ${anahtar})`);
  }
}

export function yerelKayitDeposuKur(alan: DepolamaAlani | null, uyar: (ileti: string) => void = () => {}): YerelKayitDeposu {
  /** Depolamaya yazılamayan son değerler (oturum boyunca okunur) */
  const bellek = new Map<string, string | null>();
  let kalici = alan !== null;
  let uyarildi = false;
  const uyari = (ileti: string) => {
    if (uyarildi) return;
    uyarildi = true;
    uyar(ileti);
  };

  const depo: YerelKayitDeposu = {
    get kalici() {
      return kalici;
    },
    okuHemen(anahtar) {
      anahtarDenetle(anahtar);
      if (bellek.has(anahtar)) return bellek.get(anahtar) ?? null;
      if (!alan) return null;
      try {
        return alan.getItem(anahtar);
      } catch {
        kalici = false;
        uyari('Kayıt okunamadı; ilerleme bu oturumla sınırlı.');
        return null;
      }
    },
    silHemen(anahtar) {
      anahtarDenetle(anahtar);
      bellek.delete(anahtar);
      if (!alan) return;
      try {
        alan.removeItem(anahtar);
      } catch {
        // Silinemediyse bellekte boş say: bu oturum kaydı görmez
        bellek.set(anahtar, null);
      }
    },
    // Yanlış anahtar programlama hatasıdır: üç işlev de eşzamanlı fırlatır (reddedilmiş Promise değil)
    oku(anahtar) {
      return Promise.resolve(depo.okuHemen(anahtar));
    },
    yaz(anahtar, json) {
      anahtarDenetle(anahtar);
      if (!alan) {
        bellek.set(anahtar, json);
        return Promise.resolve();
      }
      try {
        alan.setItem(anahtar, json);
        bellek.delete(anahtar);
        kalici = true;
      } catch (h) {
        // QuotaExceededError ya da SecurityError: oyun sürer, kayıt bellekte
        bellek.set(anahtar, json);
        kalici = false;
        uyari(`Kayıt yazılamadı (${(h as Error)?.name ?? 'hata'}); ilerleme bu oturumla sınırlı.`);
      }
      return Promise.resolve();
    },
    sil(anahtar) {
      depo.silHemen(anahtar);
      return Promise.resolve();
    },
  };
  return depo;
}
