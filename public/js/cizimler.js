// El çizimi harita resimleri. Hepsi kendi yerel koordinatlarında tanımlı:
// (0,0) noktası resmin yere bastığı yer, yukarı doğru y eksi.
// Üslup: Matrakçı Nasuh'un menzil minyatürleri gibi, gölgesiz, katmanlı dağlar,
// düz çatılı evler, mürekkep kontur.

const M = '#2b211a'; // mürekkep

// Tekrarlanabilir rastgele sayı (her açılışta aynı çizim çıksın)
export function rastgele(tohum) {
  return () => {
    tohum = (tohum + 0x6d2b79f5) | 0;
    let t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Minyatür dağ kenarı: soldan sağa giden bir çizgiyi, dışa doğru kabaran küçük
// yuvarlak tırtıllara çevirir ve tabanı kapatır.
export function tirtilli(noktalar, { boy = 15, kabarma = 0.42, tohum = 1 } = {}) {
  const r = rastgele(tohum);
  let d = `M${noktalar[0][0]},${noktalar[0][1]}`;
  for (let i = 0; i < noktalar.length - 1; i++) {
    const [ax, ay] = noktalar[i], [bx, by] = noktalar[i + 1];
    const uz = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(uz / boy));
    const nx = (by - ay) / uz, ny = -(bx - ax) / uz; // dışa bakan normal
    for (let j = 0; j < n; j++) {
      const sx = ax + ((bx - ax) * j) / n, sy = ay + ((by - ay) * j) / n;
      const ex = ax + ((bx - ax) * (j + 1)) / n, ey = ay + ((by - ay) * (j + 1)) / n;
      const h = (uz / n) * kabarma * (0.65 + 0.7 * r());
      const cx = (sx + ex) / 2 + nx * h, cy = (sy + ey) / 2 + ny * h;
      d += ` Q${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`;
    }
  }
  return d + ' Z';
}
// Tabanı (x0..x1) ve tepesi (px,py) verilen alçak kaya yığını
export const yigin = (x0, x1, px, py, tohum, boy = 9) =>
  tirtilli([[x0, 0], [x0 + (px - x0) * 0.45, py * 0.72], [px, py], [px + (x1 - px) * 0.55, py * 0.7], [x1, 0]], { boy, kabarma: 0.3, tohum });
// Zirveden eteğe inen sırt
export const sirt = (noktalar, tohum) => tirtilli(noktalar, { boy: 9, kabarma: 0.26, tohum });

// ---------------------------------------------------------------------------
// Ağrı Dağı: Büyük ve Küçük Ağrı, karlı tepe, Çin bulutu motifi
// ---------------------------------------------------------------------------
const BUYUK = tirtilli(
  [[-165, 0], [-122, -32], [-90, -60], [-58, -94], [-28, -126], [-6, -140], [14, -138], [40, -110], [74, -72], [102, -46], [122, -38], [140, -16], [156, 0]],
  { boy: 10, kabarma: 0.3, tohum: 3 },
);
const KUCUK = tirtilli(
  [[90, 0], [116, -32], [140, -68], [156, -92], [168, -86], [196, -42], [220, -12], [242, 0]],
  { boy: 9, kabarma: 0.3, tohum: 9 },
);
const BUYUK_YIGINLAR = [
  [sirt([[-150, 0], [-104, -38], [-64, -78], [-30, -110], [-34, -76], [-56, -38], [-74, 0]], 21), '#d7a58c'],
  [sirt([[-74, 0], [-44, -50], [-16, -98], [2, -112], [12, -76], [26, -34], [42, 0]], 22), '#c9a06e'],
  [sirt([[22, 0], [42, -44], [58, -84], [72, -76], [100, -42], [128, -14], [148, 0]], 23), '#d8ab8e'],
  [yigin(-128, -24, -78, -26, 24), '#e1c497'],
  [yigin(-22, 50, 14, -30, 25), '#dcb886'],
  [yigin(58, 140, 100, -22, 26), '#c79a7c'],
];
const KUCUK_YIGINLAR = [
  [sirt([[100, 0], [124, -30], [144, -66], [156, -78], [160, -52], [168, -24], [176, 0]], 31), '#c9a06e'],
  [yigin(160, 238, 198, -30, 32), '#d9b98b'],
];
// Kar: kırpma ile dağın içinde kalır, alt kenarı damla damla
const BUYUK_KAR = 'M-220,-300 H220 V-100 ' +
  'C60,-100 56,-88 48,-92 C40,-96 36,-84 28,-90 C20,-96 14,-86 6,-94 C-2,-100 -8,-88 -16,-96 ' +
  'C-24,-102 -30,-92 -38,-99 C-46,-104 -52,-97 -60,-100 H-220 Z';
const KUCUK_KAR = 'M100,-200 H260 V-76 C180,-76 176,-70 170,-73 C164,-77 160,-68 154,-74 C150,-78 146,-74 140,-76 H100 Z';
const BULUT =
  'M-150,-112 c6,-9 18,-10 24,-3 c5,-8 17,-9 22,-1 c6,-6 16,-4 18,3 c4,-2 9,0 10,4 ' +
  'c-6,4 -14,4 -19,0 c-6,6 -18,7 -24,0 c-7,6 -20,6 -25,-2 c-3,2 -6,2 -6,-1 z';
const BULUT_KIVRIM = 'M-150,-112 c-7,2 -10,9 -5,13 c4,3 9,0 7,-4 c-1,-2 -4,-2 -4,0';
const TARAMA = [
  [30, -82, 8, 10], [41, -74, 8, 9], [52, -64, 7, 9], [63, -55, 7, 8], [24, -66, 7, 9],
  [36, -56, 7, 8], [48, -46, 6, 8], [72, -44, 6, 7], [86, -36, 5, 7], [18, -46, 6, 8],
  [30, -36, 6, 7], [60, -28, 5, 6], [98, -26, 5, 6], [112, -20, 5, 6],
  [176, -62, 6, 8], [186, -49, 6, 7], [170, -45, 5, 7], [197, -34, 5, 6], [183, -30, 5, 6], [208, -18, 4, 5],
]
  .map(([x, y, dx, dy]) => `M${x},${y} q${dx * 0.3},${dy * 0.6} ${dx},${dy}`)
  .join(' ');
const YER_CIZGISI = 'M-178,2 C-150,6 -120,-1 -90,3 S-30,6 0,3 S60,7 100,3 S180,6 252,2';
const OTLAR = [-140, -96, -52, 18, 70, 128, 196, 232]
  .map((x) => `M${x},2 l-2,-5 M${x + 2},2 l0,-6 M${x + 4},2 l2,-5`)
  .join(' ');

const yiginlar = (liste, kirp) =>
  liste.map(([d, renk]) => `<path d="${d}" fill="${renk}" stroke="${M}" stroke-width=".8" stroke-opacity=".6" clip-path="url(#${kirp})"/>`).join('');

// ek: aynı resim sayfada birden çok kez kullanılırsa kırpma kimlikleri çakışmasın diye
export function agriDagi(ek = '') {
  return `
    <defs>
      <clipPath id="kirp-buyuk-agri${ek}"><path d="${BUYUK}"/></clipPath>
      <clipPath id="kirp-kucuk-agri${ek}"><path d="${KUCUK}"/></clipPath>
    </defs>
    <g class="dag-kucuk">
      <path d="${KUCUK}" fill="#b8896a"/>
      ${yiginlar(KUCUK_YIGINLAR, 'kirp-kucuk-agri' + ek)}
      <path d="${KUCUK_KAR}" fill="#f5eee0" stroke="${M}" stroke-width="1" clip-path="url(#kirp-kucuk-agri${ek})"/>
      <path d="${KUCUK}" fill="none" stroke="${M}" stroke-width="1.3" stroke-linejoin="round"/>
    </g>
    <g class="dag-buyuk">
      <path d="${BUYUK}" fill="#c98b7e"/>
      ${yiginlar(BUYUK_YIGINLAR, 'kirp-buyuk-agri' + ek)}
      <path d="${BUYUK_KAR}" fill="#f7f1e4" stroke="${M}" stroke-width="1.1" clip-path="url(#kirp-buyuk-agri${ek})"/>
      <path d="${BUYUK}" fill="none" stroke="${M}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M-30,-118 q4,-4 8,-5 M-8,-130 q4,-3 9,-2 M14,-124 q4,1 8,5" fill="none" stroke="${M}" stroke-width=".7" stroke-opacity=".45"/>
    </g>
    <path d="${TARAMA}" fill="none" stroke="${M}" stroke-width=".9" stroke-linecap="round" stroke-opacity=".7"/>
    <path d="${YER_CIZGISI}" fill="none" stroke="${M}" stroke-width="1" stroke-opacity=".6"/>
    <path d="${OTLAR}" fill="none" stroke="${M}" stroke-width=".8" stroke-linecap="round" stroke-opacity=".55"/>
    <g class="bulut">
      <path d="${BULUT}" fill="#f2e8d4" stroke="${M}" stroke-width="1"/>
      <path d="${BULUT_KIVRIM}" fill="none" stroke="${M}" stroke-width="1"/>
    </g>`;
}

// ---------------------------------------------------------------------------
// Küçük dağ (Zor Dağı gibi)
// ---------------------------------------------------------------------------
const TEPE = tirtilli([[-38, 0], [-24, -18], [-10, -28], [2, -22], [16, -31], [30, -18], [44, 0]], { boy: 7, kabarma: 0.3, tohum: 41 });
export function tepe() {
  return `
    <path d="${TEPE}" fill="#c79a7c"/>
    <path d="${yigin(-34, 10, -12, -16, 42, 7)}" fill="#d9b98b" stroke="${M}" stroke-width=".7" stroke-opacity=".6"/>
    <path d="${yigin(0, 42, 20, -15, 43, 7)}" fill="#cfa877" stroke="${M}" stroke-width=".7" stroke-opacity=".6"/>
    <path d="${TEPE}" fill="none" stroke="${M}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M14,-20 l4,5 M22,-15 l4,5 M30,-10 l3,5" fill="none" stroke="${M}" stroke-width=".8" stroke-opacity=".6"/>
    <path d="M-44,1 C-20,4 10,-1 50,2" fill="none" stroke="${M}" stroke-width=".8" stroke-opacity=".5"/>`;
}

// ---------------------------------------------------------------------------
// Yerleşimler
// ---------------------------------------------------------------------------
const NOKTA = `<circle r="2.2" fill="${M}"/>`;

// İl merkezi: kubbeli cami, minare, düz damlı evler
export function ilMerkezi() {
  return `
    <g transform="translate(0 -4) scale(1.3)">
      <rect x="-23" y="-8" width="10" height="6" fill="#e6cfa6" stroke="${M}" stroke-width=".8"/>
      <rect x="-21" y="-5.5" width="2" height="3.5" fill="${M}"/>
      <rect x="-10" y="-13" width="20" height="11" fill="#e6cfa6" stroke="${M}" stroke-width=".9"/>
      <path d="M-7,-13 A7,7 0 0 1 7,-13 Z" fill="#9c9488" stroke="${M}" stroke-width=".9"/>
      <path d="M0,-20 v-3" stroke="${M}" stroke-width=".8"/>
      <path d="M-6,-6 a2,2 0 0 1 4,0 v4 h-4 Z M2,-6 a2,2 0 0 1 4,0 v4 h-4 Z" fill="${M}"/>
      <rect x="11" y="-25" width="3" height="23" fill="#efe3c9" stroke="${M}" stroke-width=".8"/>
      <path d="M10.4,-25 L12.5,-32 L14.6,-25 Z" fill="#9c9488" stroke="${M}" stroke-width=".7"/>
      <path d="M10.6,-18 h3.8" stroke="${M}" stroke-width=".7"/>
      <rect x="16" y="-7" width="9" height="5" fill="#e6cfa6" stroke="${M}" stroke-width=".8"/>
    </g>
    ${NOKTA}`;
}

// İlçe merkezi: iki düz damlı ev
export function ilceMerkezi() {
  return `
    <g transform="translate(0 -4)">
      <rect x="-9" y="-10" width="10" height="8" fill="#e6cfa6" stroke="${M}" stroke-width=".9"/>
      <rect x="-10" y="-11" width="12" height="1.6" fill="${M}"/>
      <rect x="-6" y="-6.5" width="2.4" height="4.5" fill="${M}"/>
      <rect x="1" y="-7" width="9" height="5" fill="#ead8b5" stroke="${M}" stroke-width=".9"/>
      <rect x="0.2" y="-8" width="10.6" height="1.4" fill="${M}"/>
      <rect x="5" y="-5.3" width="2" height="2" fill="${M}"/>
    </g>
    ${NOKTA}`;
}

// İshak Paşa Sarayı: tepe üstünde kubbe ve minare
export function saray() {
  return `
    <path d="M-20,0 C-14,-7 -7,-10 0,-10 C8,-10 15,-7 21,0 Z" fill="#c98b7e" stroke="${M}" stroke-width=".9"/>
    <rect x="-11" y="-20" width="19" height="10" fill="#d9b36a" stroke="${M}" stroke-width=".9"/>
    <path d="M-11,-20 h19" stroke="${M}" stroke-width="1.4"/>
    <path d="M-5,-20 A4.8,4.8 0 0 1 4.6,-20 Z" fill="#9c9488" stroke="${M}" stroke-width=".9"/>
    <path d="M-0.2,-24.8 v-3" stroke="${M}" stroke-width=".8"/>
    <path d="M-8,-14 a1.6,1.6 0 0 1 3.2,0 v3.4 h-3.2 Z M-1.6,-14 a1.6,1.6 0 0 1 3.2,0 v3.4 h-3.2 Z" fill="${M}"/>
    <rect x="9" y="-31" width="2.8" height="21" fill="#efe3c9" stroke="${M}" stroke-width=".8"/>
    <path d="M8.5,-31 L10.4,-37 L12.3,-31 Z" fill="#9c9488" stroke="${M}" stroke-width=".7"/>
    <path d="M8.8,-24 h3.2" stroke="${M}" stroke-width=".7"/>`;
}

// Meteor Çukuru: kenarı taranmış çukur
export function meteor() {
  const cizgiler = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const x1 = Math.cos(a) * 9.5, y1 = Math.sin(a) * 5.2;
    const x2 = Math.cos(a) * 13, y2 = Math.sin(a) * 7.4;
    return `M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`;
  }).join(' ');
  return `
    <g transform="translate(0 -4)">
      <ellipse rx="9.5" ry="5.2" fill="#cdb48c" stroke="${M}" stroke-width=".9"/>
      <ellipse rx="5" ry="2.6" cy=".8" fill="#9c8466" stroke="${M}" stroke-width=".6" stroke-opacity=".7"/>
      <path d="${cizgiler}" stroke="${M}" stroke-width=".7" stroke-opacity=".75"/>
    </g>`;
}

// Kaplıca: havuz ve yükselen buhar
export function kaplica() {
  return `
    <ellipse cy="-2" rx="9" ry="3.4" fill="#a7bcae" stroke="${M}" stroke-width=".9"/>
    <path d="M-4,-6 c-2.5,-3 2.5,-5 0,-8 c-2.5,-3 2.5,-5 0,-8 M1,-6 c-2.5,-3 2.5,-5 0,-8 c-2.5,-3 2.5,-5 0,-8 M6,-6 c-2.5,-3 2.5,-5 0,-8"
      fill="none" stroke="${M}" stroke-width=".9" stroke-linecap="round" stroke-opacity=".8"/>`;
}

// ---------------------------------------------------------------------------
// Dedenin kırmızı mürekkep halkası: kalem kâğıttan kalkmadan bir tur atar,
// başladığı yeri biraz geçer ve hafifçe içe kayar (gerçek bir el halkası gibi).
// ---------------------------------------------------------------------------
export function elHalkasi(cx, cy, rx, ry, tohum = 1) {
  const r = rastgele(tohum);
  const bas = -Math.PI * (0.6 + 0.12 * r());
  const tur = Math.PI * 2 * (1.07 + 0.05 * r());
  const f1 = r() * 6, f2 = r() * 6;
  const n = 30;
  const p = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = bas + tur * t;
    const k = 1 + 0.05 * Math.sin(a * 2 + f1) + 0.03 * Math.sin(a * 3 + f2) - 0.08 * t;
    p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  // Catmull-Rom eğrisini kübik Bezier'e çevir
  const s = (q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  let d = `M${s(p[0])}`;
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(n, i + 2)];
    d += ` C${s([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${s([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${s(c)}`;
  }
  return d;
}

// Minyatürlerdeki gibi küçük, düz renkli insan: (x, y) ayakların bastığı yer
export function insan(x, y, boy = 26, { giysi = '#4a3424', bas = '#2b211a', yon = 1 } = {}) {
  const k = boy / 26;
  return `
    <g transform="translate(${x} ${y}) scale(${(k * yon).toFixed(3)} ${k.toFixed(3)})">
      <path d="M-2.4,0 L-1.6,-8 M2.4,0 L1.6,-8" stroke="${M}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M-5,-7 C-5.5,-12 -4.5,-17 -3.6,-19 L3.6,-19 C4.5,-17 5.5,-12 5,-7 Z" fill="${giysi}" stroke="${M}" stroke-width=".8"/>
      <circle cy="-22" r="3.3" fill="#d9b38c" stroke="${M}" stroke-width=".7"/>
      <path d="M-3.6,-23.4 C-3.4,-26.6 3.4,-26.6 3.6,-23.4 Z" fill="${bas}"/>
    </g>`;
}

// Kuzey oku
export function kuzeyOku() {
  return `
    <path d="M0,-30 L6,6 L0,0 L-6,6 Z" fill="${M}"/>
    <path d="M0,-30 L-6,6 L0,0 Z" fill="#efe3c9" stroke="${M}" stroke-width=".9"/>
    <text y="-36" text-anchor="middle" class="y-dag" style="font-size:15px;letter-spacing:0">K</text>`;
}
