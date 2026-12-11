// Etkileşim (MIMARI.md §6.8). P6.
//
// - Tetik: bölgenin tetikleri (daire ve çokgen, histerezisli; tetik.ts). Etkin tetikte istem çıkar
//   (girdi.etkilesimDugmesi; ör. "İshak Paşa Sarayı · incele [E]"). E ya da dokunuşla YerBilgisiPaneli açılır:
//   girdi kapanır, ziyaret kaydedilir (kayit.ziyaretEt, hemen yazılır). Kapanınca (E, Esc, dokunuş) girdi geri
//   gelir. Panel kendiliğinden yeniden açılmaz; istem, oyuncu tetikten çıkıp yeniden girene dek görünmez.
// - Oynanabilir sınır: yaklaşınca yavaşlatma ve "Oynanabilir alanın sınırı" yazısı; dışarı adım atılamaz.
//   Süzgeç girdi sisteminin oku() çıktısına uygulanır (sinir.ts): etkileşim modülü oyuncuya erişmediği için
//   girdi.oku sarmalanır. ana.ts aynı girdi nesnesini her karede okur; başka bir değişiklik gerekmez.
// - Konum kaydı: oyuncu 0,1 m'den çok yer değiştirince kayit.dunyaYaz (servis 2 s geciktirir, 10 s'de bir
//   yazar; pagehide ve gizlenmede bosaltılır). Yön, son yer değiştirmenin azimutundan (ışınlamalar hariç).
//
// Test kancası (yalnız ?test): tetikler(), oynanabilir(), yerBilgisi(), yerBilgisiKapat(), sinir(), kayitBosalt().

import { azimut } from '../../../../ortak/izgara.ts';
import type { DunyaKaydi, GirdiDurumu, TetikTanimi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import { sinirYazisiKur } from '../arayuz/sinirYazisi.ts';
import { yerBilgisiPaneliKur } from '../arayuz/yerBilgisiPaneli.ts';
import type { DunyaBaglami, EtkilesimSistemi, GirdiSistemi, KayitServisi } from '../cekirdek/arayuzler.ts';
import { YERLER } from '../icerik/yerler.ts';
import { sinirSuzgeciKur } from './sinir.ts';
import { tetikSeciciKur } from './tetik.ts';

export { tetikIcinde } from './tetik.ts';

/** Konum kaydı için en küçük yatay yer değiştirme (m) */
const KAYIT_ADIMI_M = 0.1;
/** Konum kaydı için en küçük düşey değişim (m); düşerken yerleşme titreşimi kayıt tetiklemesin */
const KAYIT_DUSEY_M = 0.5;
/** Bir karede bundan uzun yatay yer değiştirme ışınlamadır; yön ondan çıkarılmaz (m) */
const ISINLAMA_M = 5;

export function etkilesimKur(b: DunyaBaglami, girdi: GirdiSistemi, kayit: KayitServisi): EtkilesimSistemi {
  const kok = document.getElementById('arayuz') ?? document.body;
  const secici = tetikSeciciKur(b.bolge.tetikler);
  const sinir = sinirSuzgeciKur(b.bolge.oynanabilir, b.bolge.baslangic.yon);
  const yazi = sinirYazisiKur(kok);

  /** Panel kapandıktan sonra, oyuncu çıkıp yeniden girene dek istemi gösterilmeyen tetik */
  let tuketilen: string | null = null;

  const panel = yerBilgisiPaneliKur(kok, YERLER, {
    acilinca(yerId) {
      girdi.etkinlik(false);
      girdi.etkilesimDugmesi(false);
      kayit.ziyaretEt(yerId);
    },
    kapaninca() {
      girdi.etkinlik(true);
      istemGuncelle();
    },
  });

  function istemGuncelle(): void {
    const t = secici.etkin;
    const gorunur = t !== null && !panel.acik && tuketilen !== t.id;
    girdi.etkilesimDugmesi(gorunur, gorunur ? t.istem : undefined);
  }

  // Oynanabilir sınır: girdi.oku'nun çıktısı süzülür (kopyası; girdinin iç durumu değişmez)
  const suzulmus: GirdiDurumu = {
    ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
  };
  const asilOku = girdi.oku.bind(girdi);
  girdi.oku = () => {
    Object.assign(suzulmus, asilOku());
    sinir.suz(suzulmus);
    return suzulmus;
  };

  // Konum kaydı (döngüde bellek ayrılmaz; zaman metni yalnız kayıtta üretilir)
  const konumKaydi: Omit<DunyaKaydi, 'ziyaretler'> = {
    surum: 1, bolge: b.bolge.id, konum: { e: 0, n: 0, h: 0 }, yon: b.bolge.baslangic.yon, zaman: '',
  };
  const referans = { e: Number.NaN, n: Number.NaN, h: Number.NaN };

  function konumKaydet(p: Readonly<UtmNokta>, zorla: boolean): void {
    if (Number.isNaN(referans.e)) {
      // İlk kare: başlangıç (ya da geri yüklenen) konum; değişmeden yazılmaz
      referans.e = p.e;
      referans.n = p.n;
      referans.h = p.h;
      if (!zorla) return;
    }
    const yatay = Math.hypot(p.e - referans.e, p.n - referans.n);
    if (!zorla && yatay < KAYIT_ADIMI_M && Math.abs(p.h - referans.h) < KAYIT_DUSEY_M) return;
    if (yatay >= KAYIT_ADIMI_M && yatay < ISINLAMA_M) konumKaydi.yon = azimut(referans, p);
    konumKaydi.konum.e = p.e;
    konumKaydi.konum.n = p.n;
    konumKaydi.konum.h = p.h;
    konumKaydi.zaman = new Date().toISOString();
    kayit.dunyaYaz(konumKaydi);
    referans.e = p.e;
    referans.n = p.n;
    referans.h = p.h;
  }

  function ac(t: TetikTanimi, oyuncu: Readonly<UtmNokta>): void {
    // Ziyaret yazması güncel konumu da taşısın
    konumKaydet(oyuncu, true);
    tuketilen = t.id;
    void panel.goster(t.yer);
  }

  if (b.test) {
    b.test.islevEkle('tetikler', () => structuredClone(b.bolge.tetikler));
    b.test.islevEkle('yerBilgisi', () => ({ acik: panel.acik, yer: panel.yer }));
    b.test.islevEkle('yerBilgisiKapat', () => panel.kapat());
    b.test.islevEkle('oynanabilir', () => structuredClone(b.bolge.oynanabilir));
    b.test.islevEkle('sinir', () => ({
      mesafe: sinir.mesafe, uyari: sinir.uyari, engelli: sinir.engelli, yazi: yazi.gorunur, kameraTahmini: sinir.kameraTahmini,
    }));
    b.test.islevEkle('kayitBosalt', () => kayit.bosalt());
  }

  return {
    get etkin() {
      return secici.etkin;
    },
    guncelle(oyuncu, g) {
      sinir.konum(oyuncu);
      yazi.goster(sinir.uyari && !panel.acik);
      konumKaydet(oyuncu, false);
      if (panel.acik) return;
      if (secici.guncelle(oyuncu)) {
        tuketilen = null;
        istemGuncelle();
      }
      const t = secici.etkin;
      if (t && g.etkilesim && tuketilen !== t.id) ac(t, oyuncu);
    },
  };
}
