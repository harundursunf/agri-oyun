// Dedenin haritaya kırmızı mürekkeple çizdiği halkalar ve numaraları.
// Görünen halkalar yazıların altında kalır; dokunma alanları en üstteki katmandadır.

import { el } from './harita.js';
import { elHalkasi } from './cizimler.js';
import { ISARETLER } from './sahneler.js';
import { damgaliMi } from './kayit.js';

export function isaretleriKur(kGorsel, kTikla) {
  const isaretler = {};
  for (const i of ISARETLER) {
    const { x, y, rx, ry, tohum } = i.halka;
    const g = el('g', { class: 'isaret', 'data-isaret': i.id, 'data-ilce': i.ilce }, kGorsel);
    const halka = el('path', {
      class: 'isaret-halka olcekli', d: elHalkasi(x, y, rx, ry, tohum), 'stroke-width': 2.2, 'data-gen': 2.2,
    }, g);
    // Numara halkanın sağ üstünde, küçük bir mühür içinde
    const nx = x + rx * 0.86 + 6, ny = y - ry * 0.86 - 4;
    const no = el('g', { class: 'isaret-no', transform: `translate(${nx} ${ny})` }, g);
    el('circle', { r: 9.5, class: 'isaret-muhur' }, no);
    el('text', { y: 4.4, 'text-anchor': 'middle', class: 'isaret-sayi' }, no).textContent = i.no;

    const alan = el('ellipse', {
      class: 'isaret-alan', cx: x, cy: y, rx: rx + 8, ry: ry + 8, 'data-isaret': i.id, 'data-ilce': i.ilce,
      role: 'button', tabindex: -1, 'aria-label': `Dedenin ${i.no}. işareti: ${i.ad}`,
    }, kTikla);
    isaretler[i.id] = { g, halka, no, alan, nx, ny, veri: i };
  }
  isaretleriGuncelle(isaretler);
  return isaretler;
}

export function isaretleriGuncelle(isaretler) {
  for (const { g, veri } of Object.values(isaretler)) g.classList.toggle('damgali', damgaliMi(veri.id));
}

// Yakınlaşınca numaralar büyümesin (oran: oyun.js'teki olcekUygula'dan)
export function isaretOlcekle(isaretler, oran) {
  const k = Math.max(oran, 0.55).toFixed(3);
  for (const { no, nx, ny } of Object.values(isaretler)) no.setAttribute('transform', `translate(${nx} ${ny}) scale(${k})`);
}
