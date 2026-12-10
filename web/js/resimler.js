// Sahne resimleri. Haritadaki çizimlerle aynı üslup: Matrakçı Nasuh'un menzil
// minyatürleri gibi gölgesiz, düz renkli, mürekkep konturlu; perspektif yok,
// yapılar cepheden, dağlar tırtıllı katmanlar hâlinde.
// Her resim 800×560'lık bir alana çizilir.

import { agriDagi, tirtilli, sirt, rastgele, insan } from './cizimler.js';

const M = '#2b211a';
export const RESIM_BOYUT = [800, 560];

// Kesme taş duvar: dolgu + yatay sıralar + şaşırtmalı derzler
function tasDuvar(x, y, w, h, { renk = '#e2c48e', sira = 9, tohum = 1 } = {}) {
  const r = rastgele(tohum);
  let derz = '';
  for (let yy = y + sira, i = 0; yy < y + h - 2; yy += sira, i++) {
    derz += `M${x},${yy} H${x + w} `;
    for (let xx = x + (i % 2 ? 9 : 2) + r() * 6; xx < x + w - 3; xx += 15 + r() * 8) derz += `M${xx.toFixed(1)},${yy} v${-sira} `;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${renk}" stroke="${M}" stroke-width="1.1"/>
    <path d="${derz}" fill="none" stroke="${M}" stroke-width=".5" stroke-opacity=".35"/>`;
}

// Sivri kemerli küçük pencere (taban ortası x, alt kenar y)
const pencere = (x, y, w = 7, h = 13) =>
  `M${x - w / 2},${y} V${y - h + w / 2} Q${x - w / 2},${y - h} ${x},${y - h - 2} Q${x + w / 2},${y - h} ${x + w / 2},${y - h + w / 2} V${y} Z`;

// Mazgallı burç tepesi
function mazgal(x, y, w, dis = 6, bosluk = 4, yuk = 5) {
  let d = '';
  for (let xx = x; xx + dis <= x + w + 0.1; xx += dis + bosluk) d += `M${xx},${y} v${-yuk} h${dis} v${yuk} Z `;
  return `<path d="${d}" fill="#d8b98a" stroke="${M}" stroke-width=".9"/>`;
}

// Kavak: ince uzun, minyatürlerdeki servi gibi
const kavak = (x, y, boy = 96) => `
  <path d="M${x},${y} v-8" stroke="${M}" stroke-width="1.6"/>
  <path d="M${x},${y - 6} C${x - 10},${y - boy * 0.35} ${x - 7},${y - boy * 0.75} ${x},${y - boy} C${x + 7},${y - boy * 0.75} ${x + 10},${y - boy * 0.35} ${x},${y - 6} Z" fill="#8e9468" stroke="${M}" stroke-width="1"/>
  <path d="M${x},${y - 10} V${y - boy * 0.85}" stroke="${M}" stroke-width=".6" stroke-opacity=".55"/>
  <path d="M${x},${y - boy * 0.3} l-4,-5 M${x},${y - boy * 0.5} l4,-5 M${x},${y - boy * 0.65} l-3,-4" stroke="${M}" stroke-width=".6" stroke-opacity=".55"/>`;

// Arkadaki kayalık sırt: üst üste binen tırtıllı tepecikler (arkadan öne)
const TABAN = 420;
const tepecik = (x0, x1, px, py, tohum, boy = 19) =>
  tirtilli([[x0, TABAN], [x0 + (px - x0) * 0.22, py + (TABAN - py) * 0.55], [x0 + (px - x0) * 0.62, py + (TABAN - py) * 0.1], [px, py],
    [px + (x1 - px) * 0.36, py + (TABAN - py) * 0.1], [px + (x1 - px) * 0.76, py + (TABAN - py) * 0.52], [x1, TABAN]], { boy, kabarma: 0.27, tohum });
// [x0, x1, tepe x, tepe y, renk, tohum]
const TEPECIKLER = [
  [-40, 290, 104, 142, '#c98b7e', 71],
  [140, 460, 262, 152, '#c9a06e', 72],
  [340, 640, 456, 200, '#d7a58c', 73],
  [-40, 210, 50, 246, '#d9b98b', 74],
  [180, 390, 300, 262, '#c79a7c', 75],
  [400, 590, 500, 278, '#dcb886', 76],
  // eteklerdeki alçak, açık renkli kaya yığınları
  [96, 236, 168, 330, '#e1c497', 77],
  [250, 350, 300, 352, '#e6cc9c', 78],
  [420, 560, 488, 340, '#e1c497', 79],
];
// Tepeciklerin içinde zirveden inen kıvrımlar ve kaya taramaları
const KIVRIMLAR = [
  'M104,150 C96,182 82,208 74,240', 'M104,150 C118,176 136,196 154,218',
  'M262,160 C252,190 240,214 232,246', 'M262,160 C278,184 300,202 322,220',
  'M456,208 C446,232 436,252 430,276', 'M50,254 C62,274 76,288 94,302', 'M300,270 C292,288 282,302 270,316',
].join(' ');
const SIRT_TARAMA = [
  [66, 196, 9, 12], [80, 214, 8, 11], [136, 186, 9, 12], [150, 204, 8, 10], [222, 200, 9, 12], [236, 220, 8, 11],
  [300, 196, 8, 11], [316, 212, 8, 10], [418, 240, 8, 11], [480, 236, 8, 10], [494, 252, 7, 9], [24, 280, 7, 9],
].map(([x, y, dx, dy]) => `M${x},${y} q${dx * 0.3},${dy * 0.6} ${dx},${dy}`).join(' ');

// Resimdeki dokunulabilir parçalar (bul görevi için): sınır kutusu ve adı
export const SARAY_PARCALARI = {
  kale: { x: 60, y: 106, w: 230, h: 70 },
  takkapi: { x: 262, y: 228, w: 90, h: 172 },
  saray: { x: 352, y: 296, w: 66, h: 104 },
  saray2: { x: 522, y: 296, w: 34, h: 104 },
  kubbe: { x: 418, y: 206, w: 104, h: 90 },
  minare: { x: 554, y: 140, w: 32, h: 260 },
  turbe: { x: 590, y: 282, w: 68, h: 118 },
  burc: { x: 118, y: 306, w: 144, h: 94 },
};

export function sarayResmi({ sinif = false, ek = '' } = {}) {
  const kat = [];
  const ekle = (s) => kat.push(s);

  // ---- uzak ova ve Ağrı Dağı
  ekle(`<path d="M0,236 C140,230 300,240 470,232 S720,238 800,232 V560 H0 Z" fill="#e9d6aa"/>`);
  ekle(`<g transform="translate(652 236) scale(.6)">${agriDagi(ek || '-sahne')}</g>`);
  // ova üzerinde küçük tarla çizgileri
  ekle(`<path d="M560,252 h40 M620,258 h34 M676,250 h50 M590,268 h28 M700,266 h40" stroke="${M}" stroke-width=".7" stroke-opacity=".4"/>`);

  // ---- arkadaki kayalık sırt
  ekle(TEPECIKLER.map(([x0, x1, px, py, renk, t]) =>
    `<path d="${tepecik(x0, x1, px, py, t)}" fill="${renk}" stroke="${M}" stroke-width="1.3" stroke-linejoin="round"/>`).join(''));
  ekle(`<path d="${KIVRIMLAR}" fill="none" stroke="${M}" stroke-width=".8" stroke-opacity=".45"/>`);
  ekle(`<path d="${SIRT_TARAMA}" fill="none" stroke="${M}" stroke-width=".9" stroke-linecap="round" stroke-opacity=".6"/>`);
  // kayaya oyulmuş Urartu mezarının kapısı
  ekle(`<path d="M190,226 h11 v14 h-11 Z" fill="#4a3424" stroke="${M}" stroke-width=".8"/><path d="M187,224.5 h17 M188,222 h15" stroke="${M}" stroke-width=".9"/>`);

  // ---- sırtın üstünde eski kale
  ekle(`<g class="r-kale">
    ${tasDuvar(66, 140, 72, 22, { renk: '#d8b98a', sira: 7, tohum: 81 })}
    ${mazgal(66, 140, 72)}
    ${tasDuvar(136, 120, 24, 46, { renk: '#d2b07c', sira: 7, tohum: 82 })}
    ${mazgal(136, 120, 24, 5, 4.5, 5)}
    ${tasDuvar(160, 146, 72, 22, { renk: '#d8b98a', sira: 7, tohum: 83 })}
    ${mazgal(160, 146, 72)}
    ${tasDuvar(230, 150, 56, 20, { renk: '#d2b07c', sira: 7, tohum: 84 })}
    ${mazgal(230, 150, 56)}
    <path d="${pencere(148, 146, 5, 10)}" fill="${M}"/>
  </g>`);

  // ---- taraça (sarayın oturduğu düzlük)
  ekle(tasDuvar(104, 400, 640, 34, { renk: '#d9bf8c', sira: 8.5, tohum: 91 }));

  // ---- sol burç ve sol duvar
  ekle(`<g class="r-burc">
    ${tasDuvar(122, 318, 50, 82, { tohum: 92 })}
    <path d="M134,318 V400 M160,318 V400" stroke="${M}" stroke-width=".6" stroke-opacity=".45"/>
    ${mazgal(122, 318, 50, 6, 5, 6)}
    ${tasDuvar(172, 334, 90, 66, { tohum: 93 })}
    <path d="M172,334 h90" stroke="${M}" stroke-width="2.2"/>
    <path d="${pencere(196, 370)} ${pencere(217, 370)} ${pencere(238, 370)}" fill="#4a3424" stroke="${M}" stroke-width=".7"/>
    <path d="${pencere(147, 360, 6, 11)}" fill="#4a3424"/>
  </g>`);

  // ---- taçkapı
  const tk = [];
  tk.push(tasDuvar(262, 232, 90, 168, { renk: '#e6cb93', sira: 10, tohum: 94 }));
  // çerçeve şeridi: kök boya ve kahve eşkenar dörtgenler
  let bant = '';
  const bantYol = [];
  for (let y = 238; y < 396; y += 10) bantYol.push([268, y], [346, y]);
  for (let x = 274; x < 346; x += 10) bantYol.push([x, 238]);
  for (const [i, [x, y]] of bantYol.entries()) {
    bant += `<path d="M${x},${y - 4} L${x + 4},${y} L${x},${y + 4} L${x - 4},${y} Z" fill="${i % 2 ? '#4a3424' : '#9b2d20'}"/>`;
  }
  tk.push(bant);
  tk.push(`<path d="M274,400 V292 Q274,262 307,246 Q340,262 340,292 V400" fill="#ead6aa" stroke="${M}" stroke-width="1.2"/>`);
  // mukarnas: kemer içinde sıra sıra küçük yuvarlak oyuklar
  let muk = '';
  [[260, 5, 7], [270, 7, 7.5], [280, 8, 7.5]].forEach(([y, n, w]) => {
    const bas = 307 - (n * w) / 2;
    for (let i = 0; i < n; i++) {
      const x = bas + i * w;
      muk += `M${x.toFixed(1)},${y + 9} Q${x.toFixed(1)},${y} ${(x + w / 2).toFixed(1)},${y} Q${(x + w).toFixed(1)},${y} ${(x + w).toFixed(1)},${y + 9} `;
    }
  });
  tk.push(`<path d="${muk}" fill="#dcc08a" stroke="${M}" stroke-width=".7"/>`);
  // kitabe
  tk.push(`<rect x="288" y="304" width="38" height="16" fill="#efe3c9" stroke="${M}" stroke-width=".9"/>
    <path d="M292,309 h30 M292,312.5 h26 M292,316 h29" stroke="${M}" stroke-width=".6" stroke-opacity=".7"/>`);
  // kapı açıklığı
  tk.push(`<path d="M293,400 V346 Q293,330 307,326 Q321,330 321,346 V400 Z" fill="#3a2a1e" stroke="${M}" stroke-width="1"/>`);
  tk.push(`<path d="M262,232 h90" stroke="${M}" stroke-width="2.4"/>`);
  ekle(`<g class="r-takkapi">${tk.join('')}</g>`);

  // ---- caminin kubbesi (ana yapının arkasından yükselir)
  let kaburga = '';
  for (const x of [436, 452, 470, 488, 504]) kaburga += `M${x},262 Q${470 + (x - 470) * 0.55},${226} 470,214 `;
  ekle(`<g class="r-kubbe">
    ${tasDuvar(420, 262, 100, 36, { renk: '#e0c48c', sira: 9, tohum: 95 })}
    <path d="M424,262 C424,226 446,212 470,212 C494,212 516,226 516,262 Z" fill="#9c9488" stroke="${M}" stroke-width="1.2"/>
    <path d="${kaburga}" fill="none" stroke="${M}" stroke-width=".6" stroke-opacity=".5"/>
    <path d="M470,212 V198 M466,201 h8" stroke="${M}" stroke-width="1.1"/>
    <path d="M470,190 a4,4 0 1 0 3,7 a3.2,3.2 0 1 1 -3,-7 Z" fill="#d2a846" stroke="${M}" stroke-width=".6"/>
    <path d="${pencere(436, 290, 6, 12)} ${pencere(454, 290, 6, 12)} ${pencere(486, 290, 6, 12)} ${pencere(504, 290, 6, 12)}" fill="#4a3424"/>
  </g>`);

  // ---- ana yapı: iki sıra pencereli selamlık ve harem
  let pen = '';
  for (let x = 364; x < 552; x += 17) {
    if (x > 410 && x < 520) { pen += `${pencere(x, 336)} `; pen += `${pencere(x, 376, 7, 15)} `; continue; }
    pen += `${pencere(x, 336)} ${pencere(x, 376, 7, 15)} `;
  }
  ekle(`<g class="r-saray">
    ${tasDuvar(352, 298, 204, 102, { tohum: 96 })}
    <path d="M352,298 h204" stroke="${M}" stroke-width="2.4"/>
    <path d="M352,344 h204" stroke="${M}" stroke-width="1" stroke-opacity=".7"/>
    <path d="${pen}" fill="#4a3424" stroke="${M}" stroke-width=".6"/>
  </g>`);

  // ---- minare
  ekle(`<g class="r-minare">
    ${tasDuvar(554, 362, 32, 38, { renk: '#e0c48c', sira: 8, tohum: 97 })}
    <rect x="562" y="200" width="16" height="162" fill="#e8d0a0" stroke="${M}" stroke-width="1.1"/>
    <path d="M562,250 h16 M562,254 h16 M562,300 h16 M562,304 h16" stroke="${M}" stroke-width=".7" stroke-opacity=".7"/>
    <path d="M556,200 h28 l-3,-7 h-22 Z" fill="#d8b98a" stroke="${M}" stroke-width="1"/>
    <path d="M560,193 V186 M565,193 V186 M570,193 V186 M575,193 V186 M580,193 V186 M558,186 h24" stroke="${M}" stroke-width=".8"/>
    <rect x="564" y="168" width="12" height="18" fill="#e8d0a0" stroke="${M}" stroke-width="1"/>
    <path d="M562,168 L570,138 L578,168 Z" fill="#9c9488" stroke="${M}" stroke-width="1"/>
    <path d="M570,138 V130" stroke="${M}" stroke-width="1"/>
  </g>`);

  // ---- türbe: sekizgen gövde, konik külah
  ekle(`<g class="r-turbe">
    ${tasDuvar(596, 338, 56, 62, { renk: '#e6cb93', sira: 8, tohum: 98 })}
    <path d="M610,338 V400 M624,338 V400 M638,338 V400" stroke="${M}" stroke-width=".7" stroke-opacity=".6"/>
    <path d="${pencere(617, 372, 6, 14)} ${pencere(631, 372, 6, 14)}" fill="#4a3424"/>
    <path d="M592,338 h64" stroke="${M}" stroke-width="2"/>
    <path d="M594,338 C600,322 612,302 624,286 C636,302 648,322 654,338 Z" fill="#b5826a" stroke="${M}" stroke-width="1.1"/>
    <path d="M610,338 C614,320 619,304 624,288 M638,338 C634,320 629,304 624,288" fill="none" stroke="${M}" stroke-width=".6" stroke-opacity=".55"/>
    <path d="M624,286 V276" stroke="${M}" stroke-width="1"/>
  </g>`);

  // ---- sağ duvar ve küçük burç
  ekle(`<g class="r-sag">
    ${tasDuvar(652, 354, 52, 46, { tohum: 99 })}
    ${tasDuvar(700, 330, 30, 70, { tohum: 100 })}
    ${mazgal(700, 330, 30, 5, 3.5, 5)}
    <path d="${pencere(678, 388, 6, 12)}" fill="#4a3424"/>
  </g>`);

  // ---- yol: ovadan kapıya kıvrılarak çıkar
  const yol = 'M-10,560 C60,520 120,500 180,484 S280,456 307,434';
  ekle(`<path d="${yol}" fill="none" stroke="${M}" stroke-width="30" stroke-dasharray="1.5 4" stroke-linecap="butt" stroke-opacity=".6"/>`);
  ekle(`<path d="${yol}" fill="none" stroke="#efe3c9" stroke-width="27" stroke-linecap="round"/>`);
  ekle(`<path d="M290,400 h34 v34 h-34 Z" fill="#e6cfa0" stroke="${M}" stroke-width=".9"/><path d="M290,408.5 h34 M290,417 h34 M290,425.5 h34" stroke="${M}" stroke-width=".8"/>`);

  // ---- ön plan: ot tutamları, taşlar, kavaklar
  const r = rastgele(101);
  let ot = '';
  for (let i = 0; i < 34; i++) {
    const x = 20 + r() * 760, y = 450 + r() * 100;
    if (Math.abs(y - (560 - (x + 10) * 0.33)) < 22 && x < 320) continue; // yolun üstüne düşmesin
    ot += `M${x.toFixed(0)},${y.toFixed(0)} l-2,-5 M${(x + 2).toFixed(0)},${y.toFixed(0)} l0,-6 M${(x + 4).toFixed(0)},${y.toFixed(0)} l2,-5 `;
  }
  ekle(`<path d="${ot}" fill="none" stroke="${M}" stroke-width=".8" stroke-linecap="round" stroke-opacity=".55"/>`);
  ekle(kavak(42, 470, 104) + kavak(70, 478, 86) + kavak(752, 468, 100) + kavak(778, 476, 80));

  // ---- insanlar
  if (sinif) {
    // Fotoğraftaki sınıf: kapının önünde yan yana çocuklar ve en kenarda öğretmen
    const renkler = ['#4a3424', '#7d7468', '#9b2d20', '#4a3424', '#8e9468', '#7d7468', '#4a3424', '#c77c46', '#7d7468'];
    renkler.forEach((g, i) => ekle(insan(252 + i * 12, 452 + (i % 2) * 2, 17 + (i % 3), { giysi: g })));
    ekle(insan(366, 454, 27, { giysi: '#2b211a' }));
  } else {
    ekle(insan(366, 400, 25, { giysi: '#4a3424', yon: -1 }));
  }

  // ---- dokunma alanları (görünmez)
  ekle(Object.entries(SARAY_PARCALARI).map(([ad, p]) =>
    `<rect class="parca" data-parca="${ad.replace(/\d$/, '')}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="transparent"/>`).join(''));

  return kat.join('\n');
}

// Pasaport damgası: çift halka, çevresinde yer adı, ortada mekân
export function damga({ ust, alt, orta, tarih, id = 'damga' }) {
  const r = 78;
  return `
    <defs>
      <path id="${id}-ust" d="M-${r - 20},0 A${r - 20},${r - 20} 0 0 1 ${r - 20},0"/>
      <path id="${id}-alt" d="M-${r - 12},0 A${r - 12},${r - 12} 0 0 0 ${r - 12},0"/>
      <filter id="${id}-murekkep" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/>
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.25"/>
        <feComposite in="SourceGraphic" operator="in"/>
      </filter>
    </defs>
    <g filter="url(#${id}-murekkep)" fill="#9b2d20" stroke="#9b2d20">
      <circle r="${r}" fill="none" stroke-width="3.2"/>
      <circle r="${r - 8}" fill="none" stroke-width="1.2"/>
      <circle r="${r - 30}" fill="none" stroke-width="1"/>
      <text class="damga-yazi" stroke="none" font-size="12.5" letter-spacing="3"><textPath href="#${id}-ust" startOffset="50%" text-anchor="middle">${ust}</textPath></text>
      <text class="damga-yazi" stroke="none" font-size="11" letter-spacing="2.4"><textPath href="#${id}-alt" startOffset="50%" text-anchor="middle">${alt}</textPath></text>
      <path d="M-${r - 19},0 l4,-4 4,4 -4,4 Z M${r - 19},0 l-4,-4 -4,4 4,4 Z" stroke="none"/>
      ${orta.map((s, i) => `<text class="damga-orta" stroke="none" text-anchor="middle" font-size="${i ? 11 : 13}" y="${(i - (orta.length - 1) / 2) * 15 + 4}">${s}</text>`).join('')}
      <text class="damga-yazi" stroke="none" text-anchor="middle" font-size="10" y="${r - 38}">${tarih}</text>
    </g>`;
}
