// araclar/veri/agri-ham.json dosyasından oyunun kullandığı hazır haritayı üretir:
// statik/veri/harita.json
//
// Kullanım:  node araclar/harita-uret.mjs
//
// Ne yapar?
//  - Enlem/boylamı ekran koordinatına çevirir (enlem düzeltmeli eşdikdörtgen izdüşüm).
//  - Çizgileri sık noktalarla doldurup konuma bağlı hafif bir "el titremesi" ekler.
//    Titreme konumdan hesaplandığı için iki ilçenin ortak sınırı ikisinde de aynı
//    yerden geçer, çift çizgi oluşmaz.
//  - İl dış sınırını, ilçeler arası iç sınırları ve İran sınırını ayrı çizgiler olarak çıkarır.
//  - Her ilçe için etiketin en rahat sığacağı noktayı bulur.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = path.dirname(fileURLToPath(import.meta.url));
const ham = JSON.parse(fs.readFileSync(path.join(burasi, 'veri', 'agri-ham.json'), 'utf8'));

// ---------------------------------------------------------------------------
// İzdüşüm
// ---------------------------------------------------------------------------
const CERCEVE = { batı: 42.0, doğu: 44.75, güney: 38.78, kuzey: 40.12 };
const ORTA_ENLEM = (CERCEVE.güney + CERCEVE.kuzey) / 2;
const KOS = Math.cos((ORTA_ENLEM * Math.PI) / 180);
const GENISLIK = 1600;
const K = GENISLIK / ((CERCEVE.doğu - CERCEVE.batı) * KOS); // piksel / enlem derecesi
const YUKSEKLIK = Math.round((CERCEVE.kuzey - CERCEVE.güney) * K);
const izd = ([lon, lat]) => [(lon - CERCEVE.batı) * KOS * K, (CERCEVE.kuzey - lat) * K];
const PX_KM = K / 111.32;

// ---------------------------------------------------------------------------
// Konuma bağlı yumuşak gürültü (el titremesi için)
// ---------------------------------------------------------------------------
function karma(ix, iy, tohum) {
  let h = (ix * 374761393 + iy * 668265263 + tohum * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function degerGurultu(x, y, tohum) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = karma(ix, iy, tohum), b = karma(ix + 1, iy, tohum);
  const c = karma(ix, iy + 1, tohum), d = karma(ix + 1, iy + 1, tohum);
  return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 2 - 1;
}
function titret([x, y], genlik = 1.6) {
  const f = 1 / 38;
  const dx = degerGurultu(x * f, y * f, 11) + 0.45 * degerGurultu(x * f * 3.1, y * f * 3.1, 23);
  const dy = degerGurultu(x * f, y * f, 37) + 0.45 * degerGurultu(x * f * 3.1, y * f * 3.1, 41);
  return [x + dx * genlik, y + dy * genlik];
}

// İki nokta arasını sabit aralıklarla doldurur. Ara noktalar yöne bağlı değildir
// (a→b ile b→a aynı noktaları üretir), bu yüzden ortak sınırlar birebir örtüşür.
const ARALIK = 5;
function doldur(noktalar, kapali) {
  const cikti = [];
  const n = noktalar.length;
  const son = kapali ? n : n - 1;
  for (let i = 0; i < son; i++) {
    const a = noktalar[i], b = noktalar[(i + 1) % n];
    const uz = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const adim = Math.max(1, Math.ceil(uz / ARALIK));
    for (let s = 0; s < adim; s++) {
      const t = s / adim;
      cikti.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (!kapali) cikti.push(noktalar[n - 1]);
  return cikti;
}
const sayi = (v) => (Math.round(v * 10) / 10).toString();
function yol(noktalar, kapali, genlik) {
  const pts = doldur(noktalar, kapali).map((p) => titret(p, genlik));
  return 'M' + pts.map((p) => sayi(p[0]) + ',' + sayi(p[1])).join('L') + (kapali ? 'Z' : '');
}

// ---------------------------------------------------------------------------
// Geometri yardımcıları
// ---------------------------------------------------------------------------
function icinde([x, y], halka) {
  let ic = false;
  for (let i = 0, j = halka.length - 1; i < halka.length; j = i++) {
    const [xi, yi] = halka[i], [xj, yj] = halka[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}
function segmentUzaklik(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
}
function alan(halka) {
  let s = 0;
  for (let i = 0, j = halka.length - 1; i < halka.length; j = i++) s += (halka[j][0] + halka[i][0]) * (halka[j][1] - halka[i][1]);
  return Math.abs(s / 2);
}
function kutu(halka) {
  const k = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of halka) { k[0] = Math.min(k[0], x); k[1] = Math.min(k[1], y); k[2] = Math.max(k[2], x); k[3] = Math.max(k[3], y); }
  return k;
}
// Etiket yeri: çokgenin içinde kenarlara en uzak nokta (kaba ızgara + iki inceltme)
function etiketYeri(halka) {
  const [x0, y0, x1, y1] = kutu(halka);
  const kenarUzaklik = (p) => {
    let m = Infinity;
    for (let i = 0, j = halka.length - 1; i < halka.length; j = i++) m = Math.min(m, segmentUzaklik(p, halka[j], halka[i]));
    return m;
  };
  let en = null, enD = -1;
  let adim = Math.max(x1 - x0, y1 - y0) / 40;
  const tara = (ax, ay, bx, by) => {
    for (let x = ax; x <= bx; x += adim)
      for (let y = ay; y <= by; y += adim) {
        const p = [x, y];
        if (!icinde(p, halka)) continue;
        const d = kenarUzaklik(p);
        if (d > enD) { enD = d; en = p; }
      }
  };
  tara(x0, y0, x1, y1);
  for (let r = 0; r < 2; r++) {
    const [cx, cy] = en;
    const yari = adim * 2;
    adim /= 8;
    tara(cx - yari, cy - yari, cx + yari, cy + yari);
  }
  return { x: en[0], y: en[1], bosluk: enD };
}

// ---------------------------------------------------------------------------
// İlçeler
// ---------------------------------------------------------------------------
const ADLAR = {
  merkez: 'Merkez', dogubayazit: 'Doğubayazıt', patnos: 'Patnos', diyadin: 'Diyadin',
  eleskirt: 'Eleşkirt', hamur: 'Hamur', taslicay: 'Taşlıçay', tutak: 'Tutak',
};
const anahtar = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);

const ilceler = ham.ilceler.map((ilce) => {
  // Her ilçe tek parçalı; en büyük halkayı dış halka kabul et
  const halkalar = ilce.poligonlar.flat();
  const dis = halkalar.reduce((a, b) => (b.length > a.length ? b : a));
  const lonlat = dis.slice(0, -1); // son nokta ilkinin tekrarı
  const ekran = lonlat.map(izd);
  return { id: ilce.id, ad: ADLAR[ilce.id], lonlat, ekran };
});

// Kenar sahipliği: her kenar hangi ilçelere ait?
const kenarlar = new Map();
for (const ilce of ilceler) {
  const n = ilce.lonlat.length;
  for (let i = 0; i < n; i++) {
    const a = ilce.lonlat[i], b = ilce.lonlat[(i + 1) % n];
    const ka = anahtar(a), kb = anahtar(b);
    const k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    if (!kenarlar.has(k)) kenarlar.set(k, { a, b, sahipler: new Set() });
    kenarlar.get(k).sahipler.add(ilce.id);
  }
}

// Komşu il kenarları (dış sınırın hangi ile baktığını bulmak için)
const komsuKenar = new Map();
const komsuHalkalar = [];
for (const k of ham.komsular) {
  for (const halka of k.poligonlar.flat()) {
    komsuHalkalar.push({ il: k.il, halka });
    for (let i = 0; i < halka.length - 1; i++) {
      const ka = anahtar(halka[i]), kb = anahtar(halka[i + 1]);
      komsuKenar.set(ka < kb ? ka + '|' + kb : kb + '|' + ka, k.il);
    }
  }
}
function disKenarIli(kenar, anahtarStr) {
  if (komsuKenar.has(anahtarStr)) return komsuKenar.get(anahtarStr);
  const m = [(kenar.a[0] + kenar.b[0]) / 2, (kenar.a[1] + kenar.b[1]) / 2];
  let enIl = null, enD = Infinity;
  for (const { il, halka } of komsuHalkalar) {
    for (let i = 0; i < halka.length - 1; i++) {
      const d = segmentUzaklik(m, halka[i], halka[i + 1]);
      if (d < enD) { enD = d; enIl = il; }
    }
  }
  return enD < 0.003 ? enIl : 'İran';
}

// Kenarları sınıflandır ve zincirle
const siniflar = { ic: [], il: [], iran: [] };
const komsuOrta = {}; // komşu il → kenar orta noktaları (etiket için)
for (const [k, kenar] of kenarlar) {
  if (kenar.sahipler.size === 2) { siniflar.ic.push(kenar); continue; }
  const il = disKenarIli(kenar, k);
  (il === 'İran' ? siniflar.iran : siniflar.il).push(kenar);
  (komsuOrta[il] ||= []).push(izd([(kenar.a[0] + kenar.b[0]) / 2, (kenar.a[1] + kenar.b[1]) / 2]));
}
function zincirler(kenarListesi) {
  const komsu = new Map();
  const ekle = (p, q) => {
    const kp = anahtar(p);
    if (!komsu.has(kp)) komsu.set(kp, { p, liste: [] });
    komsu.get(kp).liste.push(q);
  };
  for (const { a, b } of kenarListesi) { ekle(a, b); ekle(b, a); }
  const kullanildi = new Set();
  const kenarK = (p, q) => { const a = anahtar(p), b = anahtar(q); return a < b ? a + '|' + b : b + '|' + a; };
  const sonuc = [];
  const yuru = (bas) => {
    const z = [bas];
    let simdiki = bas;
    for (;;) {
      const sonraki = komsu.get(anahtar(simdiki)).liste.find((q) => !kullanildi.has(kenarK(simdiki, q)));
      if (!sonraki) break;
      kullanildi.add(kenarK(simdiki, sonraki));
      z.push(sonraki);
      simdiki = sonraki;
    }
    return z;
  };
  // Önce uçlardan başla (derecesi 2 olmayan düğümler), sonra kalan halkalar
  for (const { p, liste } of komsu.values()) if (liste.length !== 2) while (liste.some((q) => !kullanildi.has(kenarK(p, q)))) sonuc.push(yuru(p));
  for (const { p, liste } of komsu.values()) while (liste.some((q) => !kullanildi.has(kenarK(p, q)))) sonuc.push(yuru(p));
  return sonuc.filter((z) => z.length > 1);
}
const sinirYolu = (kenarListesi, genlik) =>
  zincirler(kenarListesi)
    .map((z) => {
      const kapali = anahtar(z[0]) === anahtar(z[z.length - 1]);
      const pts = (kapali ? z.slice(0, -1) : z).map(izd);
      return yol(pts, kapali, genlik);
    })
    .join('');

const sinirlar = {
  ic: sinirYolu(siniflar.ic, 1.6),
  il: sinirYolu(siniflar.il, 1.6),
  iran: sinirYolu(siniflar.iran, 1.6),
};
// İl dış sınırı tek parça (İran dahil): yıkama şeridi ve maske için
const disSinirTum = sinirYolu([...siniflar.il, ...siniflar.iran], 1.6);

// Komşu etiketleri: ortak sınırın ortasından dışarı doğru it
const ilMerkezi = (() => {
  let sx = 0, sy = 0, n = 0;
  for (const ilce of ilceler) for (const p of ilce.ekran) { sx += p[0]; sy += p[1]; n++; }
  return [sx / n, sy / n];
})();
const komsuEtiketleri = Object.entries(komsuOrta)
  .filter(([, l]) => l.length >= 8)
  .map(([il, l]) => {
    const ox = l.reduce((t, p) => t + p[0], 0) / l.length;
    const oy = l.reduce((t, p) => t + p[1], 0) / l.length;
    const dx = ox - ilMerkezi[0], dy = oy - ilMerkezi[1];
    const u = Math.hypot(dx, dy) || 1;
    return { il, x: Math.round(ox + (dx / u) * 70), y: Math.round(oy + (dy / u) * 70), kenarSayisi: l.length };
  });

// ---------------------------------------------------------------------------
// Su: Murat Nehri, göller, Van Gölü
// ---------------------------------------------------------------------------
const hangiIlce = (lonlat) => {
  const p = izd(lonlat);
  const ilce = ilceler.find((i) => icinde(p, i.ekran));
  return ilce ? ilce.id : null;
};

const muratIlceleri = {};
for (const z of ham.murat) for (const p of z) { const id = hangiIlce(p); if (id) muratIlceleri[id] = (muratIlceleri[id] || 0) + 1; }
const nehir = {
  ad: 'Murat Nehri',
  d: ham.murat.map((z) => yol(z.map(izd), false, 1.0)).join(''),
  ilceler: Object.entries(muratIlceleri).filter(([, n]) => n >= 5).map(([id]) => id),
};
// Nehir etiketi için en uzun zincirin ortasında, yatay sayılabilecek bir yer
const muratEtiket = (() => {
  const z = ham.murat.reduce((a, b) => (b.length > a.length ? b : a)).map(izd);
  const i = Math.floor(z.length * 0.42);
  const a = z[Math.max(0, i - 6)], b = z[Math.min(z.length - 1, i + 6)];
  let aci = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (aci > 90) aci -= 180; if (aci < -90) aci += 180;
  return { x: Math.round(z[i][0]), y: Math.round(z[i][1]), aci: Math.round(aci) };
})();

const goller = ham.goller.map((g) => {
  const halkalar = g.halkalar.map((h) => h.map(izd));
  const enBuyuk = halkalar.reduce((a, b) => (alan(b) > alan(a) ? b : a));
  const [x0, y0, x1, y1] = kutu(enBuyuk);
  const merkezLonLat = g.halkalar[0][Math.floor(g.halkalar[0].length / 2)];
  return {
    ad: g.ad,
    d: halkalar.map((h) => yol(h, true, 0.8)).join(''),
    x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2),
    ilce: hangiIlce([
      g.halkalar[0].reduce((t, p) => t + p[0], 0) / g.halkalar[0].length,
      g.halkalar[0].reduce((t, p) => t + p[1], 0) / g.halkalar[0].length,
    ]) ?? hangiIlce(merkezLonLat),
  };
});

// Van Gölü: kırpılmış kıyı çizgisini güneyden kapatarak doldurulabilir yap
const van = (() => {
  const z = ham.vanKiyi.reduce((a, b) => (b.length > a.length ? b : a));
  let pts = z.map(izd);
  if (pts[0][0] > pts[pts.length - 1][0]) pts = pts.reverse(); // batıdan doğuya
  const kiyi = yol(pts, false, 1.0);
  const altY = YUKSEKLIK + 200;
  const dolu = kiyi + `L${sayi(pts[pts.length - 1][0])},${altY}L${sayi(pts[0][0])},${altY}Z`;
  // Etiket: kıyının en kuzeye çıktığı koyun (Erciş tarafı) biraz güneyinde, suyun üstünde
  const gorunen = pts.filter((p) => p[1] < YUKSEKLIK && p[0] > 0 && p[0] < GENISLIK);
  const enKuzey = gorunen.reduce((a, b) => (b[1] < a[1] ? b : a), gorunen[0]);
  return { kiyi, dolu, etiket: { x: Math.round(enKuzey[0]), y: Math.round(Math.min(YUKSEKLIK - 22, enKuzey[1] + 70)) } };
})();

// ---------------------------------------------------------------------------
// Yerleşimler ve önemli yerler
// ---------------------------------------------------------------------------
const ILCE_MERKEZI = { merkez: 'Ağrı', dogubayazit: 'Doğubayazıt', patnos: 'Patnos', diyadin: 'Diyadin', eleskirt: 'Eleşkirt', hamur: 'Hamur', taslicay: 'Taşlıçay', tutak: 'Tutak' };
const yerlesimler = [];
for (const [id, ad] of Object.entries(ILCE_MERKEZI)) {
  const y = ham.yerlesimler.find((v) => v.ad === ad);
  if (!y) throw new Error('Yerleşim bulunamadı: ' + ad);
  const [x, yy] = izd(y.konum);
  const icindeki = hangiIlce(y.konum);
  if (icindeki !== id) console.warn(`Uyarı: ${ad} noktası ${id} yerine ${icindeki} içinde görünüyor`);
  yerlesimler.push({ ad, ilce: id, tur: id === 'merkez' ? 'il' : 'ilce', x: Math.round(x * 10) / 10, y: Math.round(yy * 10) / 10 });
}

const yerler = ham.yerler.map((y) => {
  const [x, yy] = izd(y.konum);
  return { ...y, konum: undefined, x: Math.round(x * 10) / 10, y: Math.round(yy * 10) / 10, ilce: hangiIlce(y.konum) };
});

// ---------------------------------------------------------------------------
// İlçe çıktısı
// ---------------------------------------------------------------------------
const ilceCikti = ilceler.map((ilce) => {
  const etiket = etiketYeri(ilce.ekran);
  const komsular = new Set();
  for (const kenar of siniflar.ic) if (kenar.sahipler.has(ilce.id)) for (const s of kenar.sahipler) if (s !== ilce.id) komsular.add(s);
  const k = kutu(ilce.ekran);
  return {
    id: ilce.id,
    ad: ilce.ad,
    d: yol(ilce.ekran, true, 1.6),
    etiket: { x: Math.round(etiket.x), y: Math.round(etiket.y), bosluk: Math.round(etiket.bosluk) },
    kutu: k.map((v) => Math.round(v)),
    alanKm2: Math.round(alan(ilce.ekran) / (PX_KM * PX_KM)),
    komsular: [...komsular],
    yerler: [
      ...yerler.filter((y) => y.ilce === ilce.id).map((y) => y.id),
      ...goller.filter((g) => g.ilce === ilce.id).map((g) => g.ad),
      ...(nehir.ilceler.includes(ilce.id) ? ['Murat Nehri'] : []),
    ],
  };
});

const cikti = {
  surum: 1,
  kaynak: ham.kaynak,
  boyut: { genislik: GENISLIK, yukseklik: YUKSEKLIK },
  izdusum: { ...CERCEVE, kos: KOS, k: K, pxKm: PX_KM },
  ilceler: ilceCikti,
  sinirlar: { ...sinirlar, disTum: disSinirTum },
  komsuEtiketleri,
  nehir: { ...nehir, etiket: muratEtiket },
  goller,
  van,
  yerlesimler,
  yerler,
};

const hedef = path.join(burasi, '..', 'statik', 'veri', 'harita.json');
fs.mkdirSync(path.dirname(hedef), { recursive: true });
fs.writeFileSync(hedef, JSON.stringify(cikti));
console.log('yazıldı:', path.resolve(hedef), (fs.statSync(hedef).size / 1024).toFixed(0) + ' KB');
console.log('boyut:', GENISLIK, 'x', YUKSEKLIK, ' px/km:', PX_KM.toFixed(2));
for (const i of ilceCikti) console.log(`  ${i.ad.padEnd(12)} ~${i.alanKm2} km²  etiket(${i.etiket.x},${i.etiket.y}) boşluk ${i.etiket.bosluk}  komşu: ${i.komsular.join(',')}  yerler: ${i.yerler.join(', ')}`);
console.log('komşu etiketleri:', komsuEtiketleri.map((k) => `${k.il}(${k.x},${k.y},${k.kenarSayisi})`).join(' '));
console.log('göller:', goller.map((g) => `${g.ad}→${g.ilce}`).join(', '));
console.log('yerler:', yerler.map((y) => `${y.ad}→${y.ilce} (${y.x},${y.y})`).join(', '));
console.log('Murat ilçeleri:', nehir.ilceler.join(', '), ' etiket:', JSON.stringify(muratEtiket));
console.log('Van etiketi:', JSON.stringify(van.etiket));
