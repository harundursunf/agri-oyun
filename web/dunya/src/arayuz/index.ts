// En az arayüz (MIMARI.md §6.8): yükleme ilerlemesi, hata, menü (kalite, künye, 2B prototip). P6.
//
// - Yükleme ilerlemesi yalnız gerçek sayılarla ("Arazi 12/30").
// - Menü (Esc; döngü duraklar): kalite seçimi, künye, "2B prototip" geliştirme bağlantısı, Devam.
//   Kalite seçimi sayfayı ?kalite=<ad> ile yeniden açar (konum pagehide'da kaydedilir ve geri gelir). P1'in
//   kalıcı seçim işlevi (kademeKaydet, agri-ayarlar-1) bütünleştirmede buraya bağlanır.
// - Künye: ortak/atiflar.ts'teki satırlar BİREBİR (Copernicus 6(b), 6(c) aslı ve Türkçesi, WorldCover, OSM
//   …), ayrıca modellerin .bilgi.json lisans satırları (icerik/modeller.ts'teki var olan dosyalar).
// - Görsel dil sade ve okunaklı; TASARIM.md kaçınılacakları (geçiş rengi, buzlu cam, bulanık gölge, emoji,
//   hazır ikon) ve kâğıt/minyatür üslubu yok. Stil arayuz.css'te.
//
// Kayıtlı konumun geri yüklenmesi de buradan başlar (kayit/acilis.ts'teki gerekçe): arayuzKur, P6'nın
// oyuncu ışınlanmadan önce çalışan tek giriş noktasıdır.

import './arayuz.css';
import { ATIFLAR, YASAL_NOTLAR } from '../../../../ortak/atiflar.ts';
import type { KademeAdi } from '../../../../ortak/sozlesme.ts';
import { siteAdresi } from '../cekirdek/adres.ts';
import type { Arayuz, DunyaBaglami } from '../cekirdek/arayuzler.ts';
import { KUNYE_BILGI_DOSYALARI } from '../icerik/modeller.ts';
import { acilisKonumunuUygula } from '../kayit/acilis.ts';

const KADEMELER: readonly { ad: KademeAdi; etiket: string }[] = [
  { ad: 'dusuk', etiket: 'Düşük' },
  { ad: 'orta', etiket: 'Orta' },
  { ad: 'yuksek', etiket: 'Yüksek' },
];

function el<K extends keyof HTMLElementTagNameMap>(etiket: K, sinif?: string, metin?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin !== undefined) e.textContent = metin;
  return e;
}

/** .bilgi.json'daki lisans satırları: metin dizisi (P5) ya da { metin } nesneleri (P7) */
export function lisansSatirlari(bilgi: unknown): string[] {
  const l = (bilgi as { lisans?: unknown } | null)?.lisans;
  if (!Array.isArray(l)) return [];
  const satirlar: string[] = [];
  for (const s of l) {
    if (typeof s === 'string' && s.trim()) satirlar.push(s.trim());
    else if (s && typeof s === 'object' && typeof (s as { metin?: unknown }).metin === 'string') satirlar.push((s as { metin: string }).metin);
  }
  return satirlar;
}

export function arayuzKur(b: DunyaBaglami, kok: HTMLElement): Arayuz {
  acilisKonumunuUygula(b.bolge, b.test !== null);

  const yukleme = el('div', 'yukleme');
  const satirlar = new Map<string, HTMLParagraphElement>();
  kok.append(yukleme);

  // Menü
  const menu = el('section', 'oyun-menusu');
  menu.hidden = true;
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Menü');
  const sutun = el('div', 'oyun-menusu-sutun');
  const baslik = el('h2', 'oyun-menusu-baslik', 'Duraklatıldı');

  const kaliteBolum = el('section', 'oyun-menusu-bolum');
  kaliteBolum.append(el('h3', undefined, 'Kalite'));
  const kaliteSecim = el('div', 'kalite-secim');
  kaliteSecim.setAttribute('role', 'group');
  kaliteSecim.setAttribute('aria-label', 'Kalite');
  for (const k of KADEMELER) {
    const d = el('button', undefined, k.etiket);
    d.type = 'button';
    d.dataset.kademe = k.ad;
    d.setAttribute('aria-pressed', String(k.ad === b.kademe.ad));
    d.addEventListener('click', () => {
      if (k.ad === b.kademe.ad) return;
      const adres = new URL(location.href);
      adres.searchParams.set('kalite', k.ad);
      adres.searchParams.delete('sifirla');
      location.assign(adres.href);
    });
    kaliteSecim.append(d);
  }
  kaliteBolum.append(kaliteSecim, el('p', 'oyun-menusu-not', 'Kalite değişince sayfa yeniden yüklenir; konum korunur.'));

  const kunyeBolum = el('section', 'oyun-menusu-bolum');
  kunyeBolum.append(el('h3', undefined, 'Künye'));
  const kunye = el('div', 'kunye-listesi');
  for (const a of ATIFLAR) {
    const p = el('p', 'kunye-satir');
    p.dataset.atif = a.id;
    p.append(el('span', 'kunye-ad', a.ad), el('span', 'kunye-metin', a.metin), el('span', 'kunye-lisans', a.lisans));
    kunye.append(p);
  }
  for (const y of YASAL_NOTLAR) {
    const p = el('p', 'kunye-satir kunye-yasal', y.metin);
    p.lang = y.dil;
    p.dataset.atif = y.id;
    kunye.append(p);
  }
  const modelKunyesi = el('div', 'kunye-modeller');
  kunye.append(modelKunyesi);
  kunyeBolum.append(kunye);

  const alt = el('div', 'oyun-menusu-alt');
  const devam = el('button', 'oyun-menusu-devam', 'Devam');
  devam.type = 'button';
  devam.append(el('kbd', undefined, 'Esc'));
  const ikiBoyut = el('a', 'oyun-menusu-bag', '2B prototip (geliştirme)');
  ikiBoyut.href = siteAdresi('');
  alt.append(devam, ikiBoyut);

  sutun.append(baslik, kaliteBolum, kunyeBolum, alt);
  menu.append(sutun);
  kok.append(menu);

  let modellerYuklendi = false;
  function modelLisanslariniYukle(): void {
    if (modellerYuklendi) return;
    modellerYuklendi = true;
    for (const dosya of KUNYE_BILGI_DOSYALARI) {
      fetch(siteAdresi(dosya))
        .then((y) => (y.ok ? y.json() : null))
        .then((bilgi: unknown) => {
          for (const s of lisansSatirlari(bilgi)) modelKunyesi.append(el('p', 'kunye-satir', `${dosya.replace(/^model\//, '')}: ${s}`));
        })
        .catch(() => {});
    }
  }

  const menuAc = () => {
    if (!menu.hidden) return;
    menu.hidden = false;
    b.dongu.duraklat('menu');
    if (document.pointerLockElement) document.exitPointerLock();
    modelLisanslariniYukle();
    devam.focus({ preventScroll: true });
  };
  const menuKapat = () => {
    if (menu.hidden) return;
    menu.hidden = true;
    devam.blur();
    b.dongu.surdur('menu');
  };
  devam.addEventListener('click', menuKapat);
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
        p = el('p');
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
      yukleme.append(el('p', 'hata', ileti));
    },
    guncelle(g) {
      if (g.menu) menuAc();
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
