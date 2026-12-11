// Kayıt servisi (MIMARI.md §6.8). P6.
//
// - YerelKayitDeposu (localStorage) yalnız 'agri-dunya-1'i okur ve yazar (konum + ziyaretler). 2B'nin
//   'agri-kayit-1'ine hiç dokunulmaz; depo başka anahtarı reddeder (depo.ts).
// - Konum: dunyaYaz 2 s geciktirerek, sürekli yürürken 10 s'de bir yazar; sayfa gizlenince ve kapanırken
//   (visibilitychange, pagehide) bekleyen kayıt hemen yazılır. Ziyaret hemen yazılır, ilk tarih korunur.
// - ?sifirla açılışta yalnız 'agri-dunya-1'i siler (acilis.ts).
// - Bozuk JSON ya da kota hatasında oyun çökmez; kayıt o oturumla sınırlı kalır.
// - Backend ayrım noktası: KayitDeposu'nun sunucu gerçeklemesi yazılınca yalnız burası değişir.

import type { KayitServisi } from '../cekirdek/arayuzler.ts';
import { acilisKaydi } from './acilis.ts';
import { kayitServisiKur } from './servis.ts';

export function kayitKur(): KayitServisi {
  const { depo, kayit } = acilisKaydi();
  const servis = kayitServisiKur(depo, kayit);
  // ana.ts pagehide'da bosalt'ı çağırır; gizlenme (sekme değişimi, mobilde arka plan) burada yakalanır.
  // bosalt yalnız bekleyen değişiklik varsa yazar; iki kez çağrılması zararsız.
  const gizlenince = () => {
    if (document.visibilityState === 'hidden') void servis.bosalt();
  };
  document.addEventListener('visibilitychange', gizlenince);
  addEventListener('pagehide', () => void servis.bosalt());
  return servis;
}
