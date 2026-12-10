// Ağrı il haritasını SVG olarak kurar. Veri: veri/harita.json (araclar/harita-uret.mjs üretir)

import * as ciz from './cizimler.js';

const NS = 'http://www.w3.org/2000/svg';
export function el(etiket, nitelikler = {}, ebeveyn) {
  const e = document.createElementNS(NS, etiket);
  for (const [k, v] of Object.entries(nitelikler)) if (v != null) e.setAttribute(k, v);
  if (ebeveyn) ebeveyn.appendChild(e);
  return e;
}
const parcala = (d) => d.match(/M[^M]+/g) || [];

// Kenar yıkama renkleri: komşu ilçeler aynı rengi almasın
const YIKAMA = {
  merkez: '#c98b7e',
  eleskirt: '#d2a846',
  tutak: '#8e9468',
  hamur: '#c9a06e',
  patnos: '#c98b7e',
  taslicay: '#d2a846',
  dogubayazit: '#c98b7e',
  diyadin: '#8e9468',
};

// Hesaplanan komşu il etiketlerinde elle yapılan küçük kaydırmalar
const KOMSU_DUZELT = {
  'İran': { x: 1530, y: 430 },
  Van: { x: 1010, y: 800 },
  Bitlis: { x: 440, y: 965 },
  Kars: { x: 560, y: 40 },
  'Iğdır': { x: 1080, y: 150 },
  Erzurum: { x: 118, y: 345 },
  'Muş': { x: 190, y: 628 },
};

// İlçe adı kasaba resmine, nehre ya da başka bir resme binmesin diye elle yerleştirilenler.
// (Hesaplanan nokta ilçenin en geniş yeri ama orada çoğu zaman kasaba duruyor.)
const ILCE_ETIKET_DUZELT = {
  dogubayazit: { x: 1185, y: 518 },
  tutak: { x: 455, y: 522 },
  eleskirt: { x: 452, y: 186 },
  taslicay: { x: 791, y: 478, aci: -90 },
  diyadin: { x: 1010, y: 588 },
};

// Murat Nehri yazısının nehir boyunca duracağı yere yakın bir nokta (Merkez ile Taşlıçay arası)
const NEHIR_YAZI_HEDEF = { x: 720, y: 378 };

const MARJ = { sol: 86, ust: 80, sag: 86, alt: 84 };

export function haritaKur(svg, veri) {
  const W = veri.boyut.genislik;
  const H = veri.boyut.yukseklik;
  const tamGorunum = [-MARJ.sol, -MARJ.ust, W + MARJ.sol + MARJ.sag, H + MARJ.ust + MARJ.alt];
  svg.setAttribute('viewBox', tamGorunum.join(' '));
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  const ilceById = Object.fromEntries(veri.ilceler.map((i) => [i.id, i]));
  const tumIlceD = veri.ilceler.map((i) => i.d).join('');

  // ---------------------------------------------------------------- defs
  const defs = el('defs', {}, svg);
  defs.innerHTML = `
    <clipPath id="kirp-cerceve"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
    <clipPath id="kirp-il"><path d="${tumIlceD}"/></clipPath>
    ${veri.ilceler.map((i) => `<clipPath id="kirp-${i.id}"><path d="${i.d}"/></clipPath>`).join('')}
    <clipPath id="kirp-van"><path d="${veri.van.dolu}"/></clipPath>
    ${veri.goller.map((g, n) => `<clipPath id="kirp-gol-${n}"><path d="${g.d}"/></clipPath>`).join('')}
    <pattern id="tarama-secim" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
      <path d="M0,0 V7" stroke="#9b2d20" stroke-width="1.3" stroke-opacity=".5"/>
    </pattern>
    <pattern id="kilim" width="18" height="9" patternUnits="userSpaceOnUse">
      <path d="M0 4.5 4.5 0 9 4.5 4.5 9Z" fill="#9b2d20"/><path d="M4.5 2.6 6.4 4.5 4.5 6.4 2.6 4.5Z" fill="#efe3c9"/>
      <path d="M9 4.5 13.5 0 18 4.5 13.5 9Z" fill="#4a3424"/><path d="M13.5 3.2 14.8 4.5 13.5 5.8 12.2 4.5Z" fill="#d2a846"/>
    </pattern>`;

  // ---------------------------------------------------------------- katmanlar
  const sahne = el('g', { class: 'sahne', 'clip-path': 'url(#kirp-cerceve)' }, svg);
  const k = (ad, ebeveyn = sahne) => el('g', { class: ad }, ebeveyn);
  const kVan = k('katman-van');
  const kZemin = k('katman-zemin');
  const kYikama = k('katman-yikama');
  const kSu = k('katman-su');
  const kIcSinir = k('katman-ic-sinir');
  const kIlSinir = k('katman-il-sinir');
  const kSecim = k('katman-secim secim');
  const kSis = k('katman-sis sis');
  const kDag = k('katman-dag');
  const kGlif = k('katman-glif');
  const kIsaret = k('katman-isaret'); // dedenin kırmızı halkaları (isaretler.js doldurur)
  const kSuYazi = k('katman-su-yazi');
  const kIlceYazi = k('katman-ilce-yazi');
  const kYerYazi = k('katman-yer-yazi');
  const kTikla = k('katman-tikla tikla');
  const kIsaretTikla = k('katman-isaret-tikla');
  const kCerceve = el('g', { class: 'katman-cerceve' }, svg);
  const kKartus = el('g', { class: 'katman-kartus' }, svg);

  const parcalar = { ilSinir: [], icSinir: [], iran: [], nehir: [], yikama: [], gol: [], glif: [], yazi: [], dag: null };

  // ---------------------------------------------------------------- Van Gölü
  el('path', { d: veri.van.dolu, fill: '#a7bcae' }, kVan);
  // Gravür haritalardaki kıyıya paralel su çizgileri
  const vanCizgi = el('g', { 'clip-path': 'url(#kirp-van)' }, kVan);
  for (const [gen, op] of [[34, 0.35], [22, 0.45], [12, 0.6]]) {
    el('path', { d: veri.van.kiyi, fill: 'none', stroke: '#46695f', 'stroke-width': gen, 'stroke-opacity': op }, vanCizgi);
    el('path', { d: veri.van.kiyi, fill: 'none', stroke: '#a7bcae', 'stroke-width': gen - 1.3 }, vanCizgi);
  }
  el('path', { d: veri.van.kiyi, fill: 'none', stroke: '#2b211a', 'stroke-width': 1.3, class: 'olcekli', 'data-gen': 1.3 }, kVan);
  parcalar.van = kVan;

  // ---------------------------------------------------------------- il zemini (biraz daha açık kâğıt)
  el('path', { d: tumIlceD, fill: '#f3e9d3', 'fill-opacity': 0.5 }, kZemin);

  // ---------------------------------------------------------------- ilçe kenar yıkamaları
  for (const ilce of veri.ilceler) {
    const g = el('g', { 'clip-path': `url(#kirp-${ilce.id})`, 'data-ilce': ilce.id }, kYikama);
    el('path', { d: ilce.d, fill: YIKAMA[ilce.id], 'fill-opacity': 0.07, stroke: YIKAMA[ilce.id], 'stroke-width': 26, 'stroke-opacity': 0.3 }, g);
    el('path', { d: ilce.d, fill: 'none', stroke: YIKAMA[ilce.id], 'stroke-width': 8, 'stroke-opacity': 0.5 }, g);
    parcalar.yikama.push(g);
  }
  // İl sınırı boyunca içeride kök boya şerit
  const serit = el('g', { 'clip-path': 'url(#kirp-il)' }, kYikama);
  el('path', { d: veri.sinirlar.disTum, fill: 'none', stroke: '#9b2d20', 'stroke-width': 13, 'stroke-opacity': 0.2 }, serit);
  parcalar.yikama.push(serit);

  // ---------------------------------------------------------------- su: göller ve Murat
  veri.goller.forEach((g, n) => {
    const grup = el('g', { 'data-ilce': g.ilce || '' }, kSu);
    el('path', { d: g.d, fill: '#a7bcae' }, grup);
    const c = el('g', { 'clip-path': `url(#kirp-gol-${n})` }, grup);
    el('path', { d: g.d, fill: 'none', stroke: '#46695f', 'stroke-width': 6, 'stroke-opacity': 0.45 }, c);
    el('path', { d: g.d, fill: 'none', stroke: '#a7bcae', 'stroke-width': 4.8 }, c);
    el('path', { d: g.d, fill: 'none', stroke: '#2b211a', 'stroke-width': 1, class: 'olcekli', 'data-gen': 1 }, grup);
    parcalar.gol.push(grup);
  });
  for (const d of parcala(veri.nehir.d)) {
    const a = el('path', { d, fill: 'none', stroke: '#a7bcae', 'stroke-width': 4.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'olcekli', 'data-gen': 4.2 }, kSu);
    const b = el('path', { d, fill: 'none', stroke: '#46695f', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'olcekli', 'data-gen': 1.2 }, kSu);
    parcalar.nehir.push(a, b);
  }

  // ---------------------------------------------------------------- sınırlar
  for (const d of parcala(veri.sinirlar.ic)) {
    parcalar.icSinir.push(
      el('path', { d, fill: 'none', stroke: '#2b211a', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 5.2', class: 'olcekli noktali', 'data-gen': 1.5 }, kIcSinir),
    );
  }
  for (const d of parcala(veri.sinirlar.il)) {
    // Elle çizilmiş görünüm için ikinci, hafif kaymış ince çizgi
    const golge = el('path', { d, fill: 'none', stroke: '#2b211a', 'stroke-width': 0.9, 'stroke-opacity': 0.35, transform: 'translate(.9 .7)', class: 'olcekli', 'data-gen': 0.9 }, kIlSinir);
    const ana = el('path', { d, fill: 'none', stroke: '#2b211a', 'stroke-width': 2.3, 'stroke-linejoin': 'round', class: 'olcekli', 'data-gen': 2.3 }, kIlSinir);
    parcalar.ilSinir.push(ana, golge);
  }
  for (const d of parcala(veri.sinirlar.iran)) {
    const serit = el('path', { d, fill: 'none', stroke: '#9b2d20', 'stroke-width': 9, 'stroke-opacity': 0.22 }, kIlSinir);
    const ana = el('path', { d, fill: 'none', stroke: '#2b211a', 'stroke-width': 2.1, 'stroke-dasharray': '11 4 2 4', class: 'olcekli kesikli', 'data-gen': 2.1 }, kIlSinir);
    parcalar.iran.push(serit, ana);
  }

  // ---------------------------------------------------------------- seçim katmanı ve sis
  const secimYollari = {};
  for (const ilce of veri.ilceler) {
    secimYollari[ilce.id] = el('path', {
      d: ilce.d, fill: 'url(#tarama-secim)', stroke: '#9b2d20', 'stroke-width': 2.6, 'stroke-linejoin': 'round',
      opacity: 0, class: 'olcekli', 'data-gen': 2.6,
    }, kSecim);
  }
  const sisYolu = el('path', { d: '', fill: '#e9dcc0', 'fill-opacity': 0.82, 'fill-rule': 'evenodd' }, kSis);

  // ---------------------------------------------------------------- dağlar
  const dag = veri.yerler.find((y) => y.id === 'agri-dagi');
  const dagG = el('g', { class: 'glif dag', 'data-ilce': 'dogubayazit', transform: `translate(${dag.x} ${dag.y + 22}) scale(.84)` }, kDag);
  dagG.innerHTML = ciz.agriDagi();
  parcalar.dag = dagG;
  const dagYazi = el('g', { class: 'glif-yazi', 'data-ilce': 'dogubayazit' }, kDag);
  el('text', { x: dag.x + 30, y: dag.y + 46, 'text-anchor': 'middle', class: 'y-dag' }, dagYazi).textContent = 'AĞRI DAĞI';
  el('text', { x: dag.x + 30, y: dag.y + 63, 'text-anchor': 'middle', class: 'y-dag-not' }, dagYazi).textContent = `${dag.yukseklik.toLocaleString('tr-TR')} metre`;
  parcalar.yazi.push(dagYazi);

  for (const y of veri.yerler.filter((v) => v.tur === 'tepe')) {
    const g = el('g', { class: 'glif', 'data-ilce': y.ilce, transform: `translate(${y.x} ${y.y + 8})` }, kDag);
    g.innerHTML = ciz.tepe();
    parcalar.glif.push(g);
  }

  // ---------------------------------------------------------------- yerleşimler ve önemli yerler
  for (const y of veri.yerlesimler) {
    const g = el('g', { class: 'glif', 'data-ilce': y.ilce, transform: `translate(${y.x} ${y.y})` }, kGlif);
    g.innerHTML = y.tur === 'il' ? ciz.ilMerkezi() : ciz.ilceMerkezi();
    parcalar.glif.push(g);
    if (y.tur === 'il') {
      const t = el('text', { x: y.x + 28, y: y.y + 5, class: 'y-sehir', 'data-ilce': y.ilce }, kGlif);
      t.textContent = y.ad;
      parcalar.yazi.push(t);
    }
  }
  const GLIF = { saray: ciz.saray, meteor: ciz.meteor, kaplica: ciz.kaplica };
  for (const y of veri.yerler.filter((v) => GLIF[v.tur])) {
    const g = el('g', { class: 'glif', 'data-ilce': y.ilce, transform: `translate(${y.x} ${y.y})` }, kGlif);
    g.innerHTML = GLIF[y.tur]();
    parcalar.glif.push(g);
  }

  // ---------------------------------------------------------------- su yazıları
  const nehirYazi = nehirEtiketi(kSuYazi, veri.nehir.d, 'Murat Nehri', NEHIR_YAZI_HEDEF);
  if (nehirYazi) parcalar.yazi.push(nehirYazi);
  const vanT = el('text', { x: veri.van.etiket.x, y: veri.van.etiket.y, 'text-anchor': 'middle', class: 'y-su y-su-icinde', style: 'font-size:21px;letter-spacing:.12em' }, kSuYazi);
  vanT.textContent = 'Van Gölü';
  parcalar.yazi.push(vanT);
  const balik = veri.goller.find((g) => g.ad === 'Balık Gölü');
  if (balik) {
    const t = el('text', { x: balik.x + 20, y: balik.y + 5, class: 'y-su', style: 'font-size:14px' }, kSuYazi);
    t.textContent = 'Balık Gölü';
    parcalar.yazi.push(t);
  }

  // ---------------------------------------------------------------- ilçe ve komşu il yazıları
  const ilceYazilari = {};
  for (const ilce of veri.ilceler) {
    const boy = Math.max(17, Math.min(27, ilce.etiket.bosluk * 0.22));
    const yer = ILCE_ETIKET_DUZELT[ilce.id] || ilce.etiket;
    const t = el('text', {
      x: yer.x, y: yer.y + boy * 0.35, 'text-anchor': 'middle', class: 'y-ilce', style: `font-size:${boy.toFixed(1)}px`,
      transform: yer.aci ? `rotate(${yer.aci} ${yer.x} ${yer.y})` : null,
    }, kIlceYazi);
    t.textContent = ilce.ad;
    ilceYazilari[ilce.id] = t;
    parcalar.yazi.push(t);
  }
  for (const k of veri.komsuEtiketleri) {
    const p = KOMSU_DUZELT[k.il] || k;
    const t = el('text', { x: p.x, y: p.y, 'text-anchor': 'middle', class: 'y-komsu', style: k.il === 'İran' ? 'font-size:20px' : null }, kIlceYazi);
    t.textContent = k.il.toLocaleUpperCase('tr-TR');
    parcalar.yazi.push(t);
  }

  // ---------------------------------------------------------------- yakın görünümde çıkan yer yazıları
  const yerYazilari = [];
  const yerYazisi = (x, y, metin, ilce, yon = 'sag') => {
    if (!metin) return;
    const t = el('text', { x, y, class: 'y-yer', 'data-ilce': ilce, 'data-yon': yon, 'text-anchor': yon === 'sol' ? 'end' : 'start' }, kYerYazi);
    t.textContent = metin;
    yerYazilari.push(t);
  };
  for (const y of veri.yerler) {
    if (y.tur === 'dag' || y.tur === 'kale') continue;
    yerYazisi(y.x, y.y, y.ad, y.ilce);
  }
  for (const g of veri.goller) if (g.ilce) yerYazisi(g.x + 6, g.y, g.ad, g.ilce);
  // Kasaba adları resmin soluna: sağ tarafta çoğu zaman başka bir yer var (ör. İshak Paşa Sarayı)
  for (const y of veri.yerlesimler) if (y.tur !== 'il') yerYazisi(y.x, y.y, y.ad, y.ilce, 'sol');

  // ---------------------------------------------------------------- tıklama katmanı
  const tiklaYollari = {};
  for (const ilce of veri.ilceler) {
    tiklaYollari[ilce.id] = el('path', {
      d: ilce.d, 'data-ilce': ilce.id, tabindex: 0, role: 'button', 'aria-label': `${ilce.ad} ilçesi`,
    }, kTikla);
  }

  // ---------------------------------------------------------------- çerçeve, derece çizgisi
  cerceveCiz(kCerceve, veri, W, H);
  kartusCiz(kKartus, veri, W, H);

  return {
    tamGorunum, ilceById, secimYollari, sisYolu, ilceYazilari, yerYazilari, tiklaYollari,
    parcalar, katmanlar: { kCerceve, kKartus, kVan, kSu, kDag, kGlif, kSuYazi, kIlceYazi, kYikama, kZemin, kIsaret, kIsaretTikla },
    W, H,
  };
}

// Nehir adını akış boyunca yazdırır (eski haritalardaki gibi). Yazının okunur kalması için
// nehrin batıdan doğuya giden yumuşatılmış bir kopyası kullanılır.
function nehirEtiketi(kat, d, metin, hedef) {
  const parcalar = parcala(d);
  if (!parcalar.length) return null;
  const enUzun = parcalar.reduce((a, b) => (b.length > a.length ? b : a));
  const gecici = el('path', { d: enUzun }, kat);
  const L = gecici.getTotalLength();
  const yaziBoyu = 150;
  // Hedef noktaya en yakın yeri bul
  let merkez = 0, enYakin = Infinity;
  for (let s = 0; s <= L; s += 6) {
    const p = gecici.getPointAtLength(s);
    const u = Math.hypot(p.x - hedef.x, p.y - hedef.y);
    if (u < enYakin) { enYakin = u; merkez = s; }
  }
  const noktalar = [];
  for (let s = merkez - yaziBoyu / 2 - 40; s <= merkez + yaziBoyu / 2 + 40; s += 12) {
    const p = gecici.getPointAtLength(Math.max(0, Math.min(L, s)));
    noktalar.push([p.x, p.y]);
  }
  gecici.remove();
  // kaydırmalı ortalama ile yumuşat
  const yumusak = noktalar.map((_, i) => {
    let sx = 0, sy = 0, n = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(noktalar.length - 1, i + 3); j++) { sx += noktalar[j][0]; sy += noktalar[j][1]; n++; }
    return [sx / n, sy / n];
  });
  if (yumusak[0][0] > yumusak[yumusak.length - 1][0]) yumusak.reverse();
  const id = 'nehir-yolu';
  el('path', { id, d: 'M' + yumusak.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L'), fill: 'none' }, kat.ownerSVGElement.querySelector('defs'));
  const t = el('text', { class: 'y-su', style: 'font-size:16px;letter-spacing:.14em', dy: -7 }, kat);
  const tp = el('textPath', { href: `#${id}`, startOffset: '50%', 'text-anchor': 'middle' }, t);
  tp.textContent = metin;
  return t;
}

function cerceveCiz(kat, veri, W, H) {
  const { batı, doğu, güney, kuzey, kos, k } = veri.izdusum;
  const x = (lon) => (lon - batı) * kos * k;
  const y = (lat) => (kuzey - lat) * k;
  const g = (ad) => el('g', { class: ad }, kat);

  // Derece şeridi: 10 dakikalık aralıklarla siyah/açık bölmeler
  const serit = g('derece-seridi');
  const S0 = -11, S1 = -3; // şerit iç/dış uzaklık
  const bolmeler = (bas, son) => {
    const sinirlar = [bas];
    for (let v = Math.ceil(bas * 6 + 1e-9) / 6; v < son - 1e-9; v += 1 / 6) sinirlar.push(v);
    sinirlar.push(son);
    return sinirlar;
  };
  const lonB = bolmeler(batı, doğu);
  for (let i = 0; i < lonB.length - 1; i++) {
    if (Math.floor(lonB[i] * 6 + 1e-6) % 2) continue;
    const x0 = x(lonB[i]), x1 = x(lonB[i + 1]);
    el('rect', { x: x0, y: S0, width: x1 - x0, height: S1 - S0, fill: '#2b211a' }, serit);
    el('rect', { x: x0, y: H - S1, width: x1 - x0, height: S1 - S0, fill: '#2b211a' }, serit);
  }
  const latB = bolmeler(güney, kuzey);
  for (let i = 0; i < latB.length - 1; i++) {
    if (Math.floor(latB[i] * 6 + 1e-6) % 2) continue;
    const y0 = y(latB[i + 1]), y1 = y(latB[i]);
    el('rect', { x: S0, y: y0, width: S1 - S0, height: y1 - y0, fill: '#2b211a' }, serit);
    el('rect', { x: W - S1, y: y0, width: S1 - S0, height: y1 - y0, fill: '#2b211a' }, serit);
  }
  el('rect', { x: 0, y: 0, width: W, height: H, fill: 'none', stroke: '#2b211a', 'stroke-width': 1.1 }, serit);
  el('rect', { x: S0, y: S0, width: W - 2 * S0, height: H - 2 * S0, fill: 'none', stroke: '#2b211a', 'stroke-width': 0.8 }, serit);
  el('rect', { x: S0 - 5, y: S0 - 5, width: W - 2 * S0 + 10, height: H - 2 * S0 + 10, fill: 'none', stroke: '#2b211a', 'stroke-width': 1.8 }, serit);

  // Derece yazıları (her 30 dakikada bir)
  const yazilar = g('derece-yazilari');
  const derece = (v) => {
    const d = Math.floor(v + 1e-9);
    const dk = Math.round((v - d) * 60);
    return `${d}°${dk ? dk + '′' : ''}`;
  };
  for (let lon = Math.ceil(batı * 2) / 2; lon < doğu; lon += 0.5) {
    if (lon <= batı + 0.01) continue;
    el('text', { x: x(lon), y: -24, 'text-anchor': 'middle', class: 'y-cerceve' }, yazilar).textContent = derece(lon);
    el('text', { x: x(lon), y: H + 34, 'text-anchor': 'middle', class: 'y-cerceve' }, yazilar).textContent = derece(lon);
  }
  for (let lat = Math.ceil(güney * 2) / 2; lat < kuzey; lat += 0.5) {
    el('text', { x: -24, y: y(lat), 'text-anchor': 'middle', transform: `rotate(-90 -24 ${y(lat)})`, class: 'y-cerceve' }, yazilar).textContent = derece(lat);
    el('text', { x: W + 24, y: y(lat), 'text-anchor': 'middle', transform: `rotate(90 ${W + 24} ${y(lat)})`, class: 'y-cerceve' }, yazilar).textContent = derece(lat);
  }
  el('text', { x: W + 16, y: H + 62, 'text-anchor': 'end', class: 'y-kaynak' }, kat).textContent =
    'Sınırlar, akarsular ve göller: © OpenStreetMap katkıda bulunanları (ODbL)';
}

function kartusCiz(kat, veri, W, H) {
  const x0 = 1226, y0 = 752, w = 338, h = 226;
  const g = el('g', { class: 'kartus' }, kat);
  el('rect', { x: x0, y: y0, width: w, height: h, fill: '#efe3c9', stroke: '#2b211a', 'stroke-width': 1.6 }, g);
  el('rect', { x: x0 + 6, y: y0 + 6, width: w - 12, height: h - 12, fill: 'none', stroke: '#2b211a', 'stroke-width': 0.7 }, g);
  // köşe süsleri
  for (const [cx, cy] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]]) {
    el('path', { d: `M${cx},${cy - 7} L${cx + 7},${cy} L${cx},${cy + 7} L${cx - 7},${cy} Z`, fill: '#9b2d20', stroke: '#2b211a', 'stroke-width': 0.8 }, g);
  }
  const orta = x0 + w / 2 + 14;
  el('text', { x: orta, y: y0 + 86, 'text-anchor': 'middle', class: 'kartus-baslik' }, g).textContent = 'AĞRI';
  el('text', { x: orta, y: y0 + 116, 'text-anchor': 'middle', class: 'kartus-alt' }, g).textContent = 'il ve ilçeleri';
  el('rect', { x: orta - 81, y: y0 + 130, width: 162, height: 9, fill: 'url(#kilim)' }, g);

  // Kuzey oku
  const ok = el('g', { transform: `translate(${x0 + 40} ${y0 + 86})` }, g);
  ok.innerHTML = ciz.kuzeyOku();

  // Ölçek çubuğu
  const pxKm = veri.izdusum.pxKm;
  const sx = orta - (30 * pxKm) / 2, sy = y0 + 172;
  for (let i = 0; i < 3; i++) {
    el('rect', { x: sx + i * 10 * pxKm, y: sy, width: 10 * pxKm, height: 6, fill: i % 2 ? '#efe3c9' : '#2b211a', stroke: '#2b211a', 'stroke-width': 0.8 }, g);
  }
  for (let i = 0; i <= 3; i++) {
    el('text', { x: sx + i * 10 * pxKm, y: sy + 22, 'text-anchor': 'middle', class: 'kartus-olcek' }, g).textContent = i === 3 ? '30 km' : String(i * 10);
  }
}
