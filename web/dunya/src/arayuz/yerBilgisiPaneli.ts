// Yer bilgisi paneli (MIMARI.md §6.8, YerBilgisiPaneli). P6.
//
// - goster(yerId): acilinca kancası (girdi kapanır, ziyaret kaydedilir) → panel açılır. Kapanınca çözülür.
// - Kapanış: E ya da Esc (yakalama evresinde; olay girdi sistemine ve menüye ULAŞMAZ), "Kapat" düğmesi,
//   dokunmatikte panele dokunuş (bağlantı hariç).
// - Her bilgi satırının altında kaynak adı (bağlantı) ve adresi küçük yazıyla görünür.
// - Görsel dil: TASARIM.md kaçınılacaklar listesi (geçiş rengi, buzlu cam, bulanık gölge, emoji, hazır ikon
//   yok); kâğıt ve minyatür üslubu yok. Stil arayuz.css'te.

import type { YerBilgisiTanimi } from '../../../../ortak/sozlesme.ts';
import type { YerBilgisiPaneli } from '../cekirdek/arayuzler.ts';

export interface YerBilgisiPaneliKancalari {
  /** Panel açılmadan hemen önce (girdi kapatılır, ziyaret kaydedilir) */
  acilinca(yerId: string): void;
  /** Panel kapandıktan hemen sonra (girdi açılır) */
  kapaninca(yerId: string): void;
}

export interface YerBilgisiPaneliDenetimi extends YerBilgisiPaneli {
  /** Açık paneldeki yer (kapalıysa null) */
  readonly yer: string | null;
  kapat(): void;
  birak(): void;
}

/** Adresin görünen biçimi: şema olmadan (https:// yazılmaz) */
export function adresGorunumu(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function yerBilgisiPaneliKur(
  kok: HTMLElement, yerler: Readonly<Record<string, YerBilgisiTanimi>>, kancalar: YerBilgisiPaneliKancalari,
): YerBilgisiPaneliDenetimi {
  const panel = document.createElement('section');
  panel.className = 'yer-bilgisi';
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'yer-bilgisi-baslik');

  const ust = document.createElement('p');
  ust.className = 'yer-bilgisi-ust';
  ust.textContent = 'Yer bilgisi';
  const baslik = document.createElement('h2');
  baslik.id = 'yer-bilgisi-baslik';
  baslik.className = 'yer-bilgisi-baslik';
  const liste = document.createElement('ul');
  liste.className = 'yer-bilgisi-satirlar';
  const kapatDugmesi = document.createElement('button');
  kapatDugmesi.type = 'button';
  kapatDugmesi.className = 'yer-bilgisi-kapat';
  kapatDugmesi.append('Kapat');
  const tusIpucu = document.createElement('kbd');
  tusIpucu.textContent = 'E';
  kapatDugmesi.append(tusIpucu);
  const alt = document.createElement('div');
  alt.className = 'yer-bilgisi-alt';
  alt.append(kapatDugmesi);
  panel.append(ust, baslik, liste, alt);
  kok.append(panel);

  let acikYer: string | null = null;
  let coz: (() => void) | null = null;

  function doldur(y: YerBilgisiTanimi): void {
    baslik.textContent = y.ad;
    liste.replaceChildren();
    for (const b of y.bilgiler) {
      const li = document.createElement('li');
      li.className = 'yer-bilgisi-satir';
      const metin = document.createElement('p');
      metin.className = 'yer-bilgisi-metin';
      metin.textContent = b.metin;
      const kaynak = document.createElement('p');
      kaynak.className = 'yer-bilgisi-kaynak';
      const a = document.createElement('a');
      a.href = b.kaynak;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = b.kaynakAdi;
      const adres = document.createElement('span');
      adres.className = 'yer-bilgisi-adres';
      adres.textContent = adresGorunumu(b.kaynak);
      kaynak.append(a, adres);
      li.append(metin, kaynak);
      liste.append(li);
    }
  }

  function kapat(): void {
    if (acikYer === null) return;
    const yer = acikYer;
    acikYer = null;
    panel.hidden = true;
    panel.blur();
    kancalar.kapaninca(yer);
    const c = coz;
    coz = null;
    c?.();
  }

  const tus = (e: KeyboardEvent) => {
    if (acikYer === null || (e.code !== 'KeyE' && e.code !== 'Escape')) return;
    // Basılı tutulan E'nin tekrarı kapatmaz; olay hiçbir durumda girdiye ve menüye ulaşmaz
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) kapat();
  };
  addEventListener('keydown', tus, { capture: true });
  kapatDugmesi.addEventListener('click', kapat);
  panel.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch' && !(e.target as Element | null)?.closest('a, button')) kapat();
  });

  return {
    get acik() {
      return acikYer !== null;
    },
    get yer() {
      return acikYer;
    },
    goster(yerId) {
      const y = yerler[yerId];
      if (!y) {
        console.warn(`yer bilgisi yok: ${yerId} (icerik/yerler.json)`);
        return Promise.resolve();
      }
      if (acikYer !== null) kapat();
      kancalar.acilinca(yerId);
      doldur(y);
      acikYer = yerId;
      panel.hidden = false;
      // İşaretçi kilitliyse (bakış) serbest bırak: bağlantı ve düğme tıklanabilsin
      if (document.pointerLockElement) document.exitPointerLock();
      panel.focus({ preventScroll: true });
      return new Promise<void>((c) => {
        coz = c;
      });
    },
    kapat,
    birak() {
      kapat();
      removeEventListener('keydown', tus, { capture: true });
      panel.remove();
    },
  };
}
