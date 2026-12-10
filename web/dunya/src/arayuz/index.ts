// S0 saplaması → P6. En az arayüz (MIMARI.md §6.8): yükleme ilerlemesi, hata, menü (künye).
//
// Saplama: düz metin. Görsel dil kullanıcıyla ayrıca kararlaştırılır; kâğıt ve minyatür üslubu
// kullanılmaz; TASARIM.md'deki kaçınılacaklar geçerli.

import { ATIFLAR, YASAL_NOTLAR } from '../../../../ortak/atiflar.ts';
import type { Arayuz, DunyaBaglami } from '../cekirdek/arayuzler.ts';

export function arayuzKur(b: DunyaBaglami, kok: HTMLElement): Arayuz {
  const yukleme = document.createElement('div');
  yukleme.className = 'yukleme';
  const satirlar = new Map<string, HTMLParagraphElement>();
  kok.append(yukleme);

  const menu = document.createElement('section');
  menu.className = 'menu';
  menu.hidden = true;
  menu.setAttribute('aria-label', 'Menü');
  const baslik = document.createElement('h2');
  baslik.textContent = 'Menü';
  const kunye = document.createElement('div');
  kunye.className = 'kunye';
  for (const a of ATIFLAR) {
    const p = document.createElement('p');
    p.textContent = `${a.ad}: ${a.metin} (${a.lisans})`;
    kunye.append(p);
  }
  for (const y of YASAL_NOTLAR) {
    const p = document.createElement('p');
    p.lang = y.dil;
    p.textContent = y.metin;
    kunye.append(p);
  }
  const kapat = document.createElement('button');
  kapat.type = 'button';
  kapat.textContent = 'Devam';
  menu.append(baslik, kunye, kapat);
  kok.append(menu);

  const menuKapat = () => {
    menu.hidden = true;
    b.dongu.surdur('menu');
  };
  kapat.addEventListener('click', menuKapat);
  // Döngü dururken guncelle() çağrılmaz; menü kendi tuşunu dinler
  const tus = (e: KeyboardEvent) => {
    if (!menu.hidden && e.code === 'Escape' && !e.repeat) {
      e.stopImmediatePropagation();
      menuKapat();
    }
  };
  addEventListener('keydown', tus, { capture: true });

  return {
    ilerleme(adim, bitti, toplam) {
      let p = satirlar.get(adim);
      if (!p) {
        p = document.createElement('p');
        satirlar.set(adim, p);
        yukleme.append(p);
      }
      p.hidden = toplam === 0;
      p.textContent = `${adim} ${bitti}/${toplam}`;
    },
    yuklemeBitti() {
      yukleme.hidden = true;
    },
    hata(ileti) {
      yukleme.hidden = false;
      const p = document.createElement('p');
      p.className = 'hata';
      p.textContent = ileti;
      yukleme.append(p);
    },
    guncelle(g) {
      if (g.menu && menu.hidden) {
        menu.hidden = false;
        b.dongu.duraklat('menu');
      }
    },
    get menuAcik() {
      return !menu.hidden;
    },
    birak() {
      removeEventListener('keydown', tus, { capture: true });
      yukleme.remove();
      menu.remove();
    },
  };
}
