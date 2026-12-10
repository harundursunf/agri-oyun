// Oyunun giriş noktası: açılış, haritanın çizilerek belirmesi, ilçe seçimi ve ilçeye giriş.
// Geliştirirken açılışı atlamak için: http://localhost:3000/?atla

import { haritaKur } from './harita.js';
import { isaretleriKur, isaretleriGuncelle, isaretOlcekle } from './isaretler.js';
import { ISARETLER } from './sahneler.js';
import { sahneAc, sahneAcikMi } from './sahne.js';
import { damgaliMi } from './kayit.js';

const $ = (s) => document.querySelector(s);
const svg = $('#harita');
const kagit = $('#kagit');
const giris = $('#giris');
const pafta = $('#pafta');
const ipucu = $('#ipucu');
const geri = $('#geri');

const ATLA = new URLSearchParams(location.search).has('atla');
const AZ_HAREKET = matchMedia('(prefers-reduced-motion: reduce)').matches;

const durum = {
  asama: 'giris', // giris | ciziliyor | harita | yakin
  secili: null, // tıklanarak seçilen ilçe
  uzerinde: null, // fareyle üzerine gelinen ilçe
  gorunum: null, // anlık viewBox
  isaretMesaji: null, // { id, metin }: sahnesi henüz yazılmamış işarete dokununca
};

let H; // harita nesnesi
let veri;

async function baslat() {
  veri = await (await fetch('veri/harita.json')).json();
  H = haritaKur(svg, veri);
  H.isaretler = isaretleriKur(H.katmanlar.kIsaret, H.katmanlar.kIsaretTikla);
  durum.gorunum = [...H.tamGorunum];
  olcekUygula();
  etkilesimKur();

  if (ATLA) {
    giris.remove();
    acilisiBitir();
    // Geliştirme kolaylığı: ?atla&ilce=dogubayazit doğrudan ilçeye girer
    const ilce = new URLSearchParams(location.search).get('ilce');
    if (ilce && H.ilceById[ilce]) ilceyeGir(ilce, true);
    // ?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi doğrudan sahneyi açar
    const sahne = new URLSearchParams(location.search).get('sahne');
    if (sahne && durum.asama === 'yakin') isaretSec(sahne);
    return;
  }
  kagit.classList.add('kapali');
  svg.classList.add('kilitli');
  const ac = () => haritayiAc();
  // Geliştirme kolaylığı: ?oto anlatımı beklemeden çizimi başlatır
  if (new URLSearchParams(location.search).has('oto')) return ac();
  $('#ac').addEventListener('click', ac, { once: true });
  document.addEventListener('keydown', function tus(e) {
    if (durum.asama !== 'giris') return document.removeEventListener('keydown', tus);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ac(); document.removeEventListener('keydown', tus); }
  });
}

// ---------------------------------------------------------------------------
// Açılış: kâğıt açılır, harita mürekkeple çizilir
// ---------------------------------------------------------------------------
const animler = [];
function haritayiAc() {
  if (durum.asama !== 'giris') return;
  durum.asama = 'ciziliyor';
  giris.classList.add('kapaniyor');
  setTimeout(() => giris.remove(), 1000);
  setTimeout(() => {
    kagit.classList.remove('kapali');
    kagit.classList.add('aciliyor');
    cizimiBaslat();
  }, 450);
  // Çizim sürerken bir dokunuş her şeyi hemen tamamlar
  setTimeout(() => {
    const hizlandir = () => {
      if (durum.asama === 'ciziliyor') animler.forEach((a) => a.finish());
    };
    kagit.addEventListener('pointerdown', hizlandir, { once: true });
  }, 700);
}

function anim(hedef, kareler, sure, gecikme, kolaylik = 'ease-out') {
  const a = hedef.animate(kareler, {
    duration: AZ_HAREKET ? 1 : sure,
    delay: AZ_HAREKET ? 0 : gecikme,
    easing: kolaylik,
    fill: 'both',
  });
  animler.push(a);
  return a;
}
const belir = (hedef, sure, gecikme) => anim(hedef, [{ opacity: 0 }, { opacity: 1 }], sure, gecikme);
function ciz(yol, sure, gecikme) {
  const L = yol.getTotalLength();
  yol.style.strokeDasharray = `${L} ${L}`;
  const a = anim(yol, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], sure, gecikme, 'cubic-bezier(.45,.05,.4,1)');
  a.finished.then(() => {
    a.cancel();
    yol.style.strokeDasharray = '';
  });
  return a;
}

function cizimiBaslat() {
  const P = H.parcalar;
  const K = H.katmanlar;
  const T = 350; // kâğıt açılırken biraz bekle

  belir(K.kCerceve, 900, T);
  P.ilSinir.forEach((y) => ciz(y, 2300, T + 250));
  P.iran.forEach((y, i) => belir(y, 900, T + 1500 + i * 30));
  P.icSinir.forEach((y, i) => belir(y, 700, T + 1500 + i * 110));
  belir(K.kZemin, 1400, T + 1300);
  belir(P.van, 1100, T + 1700);
  P.nehir.forEach((y) => ciz(y, 1900, T + 2000));
  P.gol.forEach((g, i) => belir(g, 700, T + 2400 + i * 120));
  P.yikama.forEach((g, i) => belir(g, 1500, T + 2300 + i * 90));

  // Ağrı Dağı aşağıdan yukarı boyanır
  anim(P.dag, [
    { clipPath: 'inset(100% 0 0 0)', opacity: 0.3 },
    { clipPath: 'inset(0 0 0 0)', opacity: 1 },
  ], 1500, T + 2900, 'cubic-bezier(.3,.1,.3,1)');

  P.glif.forEach((g, i) => anim(g, [{ opacity: 0 }, { opacity: 1 }], 450, T + 3300 + i * 90));
  P.yazi.forEach((t, i) => belir(t, 700, T + 3700 + i * 85));
  anim(K.kKartus, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 900, T + 4500);
  // En son dedenin kırmızı halkaları elle çiziliyormuş gibi belirir
  Object.values(H.isaretler).forEach(({ halka, no }, i) => {
    ciz(halka, 650, T + 5200 + i * 420);
    belir(no, 350, T + 5700 + i * 420);
  });

  Promise.all(animler.map((a) => a.finished)).then(acilisiBitir);
}

function acilisiBitir() {
  // Bitmiş animasyonlar son karelerini zorla tutar; kaldır ki CSS (ör. yakın görünümde soluklaşma) işlesin
  animler.forEach((a) => a.cancel());
  animler.length = 0;
  durum.asama = 'harita';
  svg.classList.remove('kilitli');
  ipucu.hidden = false;
}

// ---------------------------------------------------------------------------
// İlçe seçimi
// ---------------------------------------------------------------------------
function etkilesimKur() {
  for (const [id, yol] of Object.entries(H.tiklaYollari)) {
    yol.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') { durum.uzerinde = id; guncelle(); }
    });
    yol.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && durum.uzerinde === id) { durum.uzerinde = null; guncelle(); }
    });
    // İlk tıklama seçer, seçili ilçeye ikinci tıklama içine girer
    yol.addEventListener('click', () => (durum.secili === id ? ilceyeGir(id) : sec(id)));
    yol.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (durum.secili === id) ilceyeGir(id);
        else sec(id);
      }
    });
    yol.addEventListener('focus', () => { durum.uzerinde = id; guncelle(); });
    yol.addEventListener('blur', () => { if (durum.uzerinde === id) { durum.uzerinde = null; guncelle(); } });
  }
  // Dedenin işaretleri (yakın görünümde, o ilçedeyken)
  for (const { alan, veri: i } of Object.values(H.isaretler)) {
    alan.addEventListener('click', () => isaretSec(i.id));
    alan.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); isaretSec(i.id); }
    });
  }
  svg.addEventListener('click', (e) => {
    if (e.target.closest('.isaret-alan')) return;
    const ilce = e.target.closest('.tikla path')?.dataset.ilce;
    // Boş kâğıda tıklamak seçimi kaldırır
    if (durum.asama === 'harita' && !ilce) { durum.secili = null; guncelle(); }
    // Yakın görünümde ilçenin dışına dokunmak il haritasına döndürür
    else if (durum.asama === 'yakin' && ilce !== durum.secili) ilHaritasinaDon();
  });
  pafta.querySelector('.pafta-gir').addEventListener('click', () => {
    const id = durum.uzerinde || durum.secili;
    if (id) ilceyeGir(id);
  });
  geri.addEventListener('click', ilHaritasinaDon);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || sahneAcikMi()) return;
    if (durum.asama === 'yakin') ilHaritasinaDon();
    else if (durum.secili) { durum.secili = null; guncelle(); }
  });
}

function sec(id) {
  if (durum.asama !== 'harita') return;
  durum.secili = id;
  ipucu.hidden = true;
  guncelle();
}

function guncelle() {
  const goster = durum.asama === 'yakin' ? durum.secili : durum.uzerinde || durum.secili;
  for (const [id, yol] of Object.entries(H.secimYollari)) {
    const acik = id === goster && durum.asama !== 'yakin';
    yol.setAttribute('opacity', acik ? (id === durum.secili ? 1 : 0.75) : 0);
    H.ilceYazilari[id].classList.toggle('etkin', id === goster);
  }
  paftaDoldur(goster);
}

function paftaDoldur(id) {
  if (!id) { pafta.hidden = true; return; }
  const ilce = H.ilceById[id];
  pafta.querySelector('.pafta-ad').textContent = ilce.ad;
  const adlar = Object.fromEntries(veri.yerler.map((y) => [y.id, y.ad]));
  const yerler = [];
  if (id === 'merkez') yerler.push('Ağrı şehri (il merkezi)');
  if (id === 'dogubayazit') yerler.push('Ağrı Dağı');
  for (const y of ilce.yerler) yerler.push(adlar[y] || y);
  const komsular = ilce.komsular.map((k) => H.ilceById[k].ad);
  const dl = pafta.querySelector('.pafta-bilgi');
  dl.replaceChildren();
  const satir = (baslik, deger) => {
    if (!deger) return;
    const dt = document.createElement('dt');
    dt.textContent = baslik;
    const dd = document.createElement('dd');
    dd.textContent = deger;
    dl.append(dt, dd);
  };
  const yakin = durum.asama === 'yakin';
  const isaretler = ISARETLER.filter((i) => i.ilce === id);
  satir('Komşu ilçeler', komsular.join(', '));
  if (!yakin || !isaretler.length) satir('Haritada', [...new Set(yerler)].join(' · '));
  if (isaretler.length && !yakin) satir('Dedenin işaretleri', isaretler.map((i) => i.ad).join(' · '));
  if (isaretler.length && yakin) {
    const dt = document.createElement('dt');
    dt.textContent = 'Dedenin işaretleri';
    const dd = document.createElement('dd');
    const ol = document.createElement('ol');
    ol.className = 'pafta-isaretler';
    for (const i of isaretler) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'isaret-dugme';
      if (damgaliMi(i.id)) b.classList.add('damgali');
      b.innerHTML = '<span class="no"></span><span class="ad"></span><span class="durum"></span>';
      b.querySelector('.no').textContent = i.no;
      b.querySelector('.ad').textContent = i.ad;
      b.querySelector('.durum').textContent = damgaliMi(i.id) ? 'damgalı' : i.sahne ? '' : 'yakında';
      b.addEventListener('click', () => isaretSec(i.id));
      li.append(b);
      ol.append(li);
    }
    dd.append(ol);
    dl.append(dt, dd);
  }
  const not = pafta.querySelector('.pafta-not');
  not.hidden = !yakin;
  if (yakin) {
    const mesaj = durum.isaretMesaji;
    not.textContent = mesaj ? mesaj.metin
      : isaretler.length ? 'Kırmızı halkalara dokun. Haritaya dönmek için ilçenin dışına dokun.'
        : 'Bu ilçenin sahneleri hazırlanıyor. Haritaya dönmek için ilçenin dışına dokun.';
  }
  pafta.querySelector('.pafta-gir').hidden = yakin;
  pafta.hidden = false;
}

// ---------------------------------------------------------------------------
// İlçeye gir / il haritasına dön (görünüm yumuşakça yakınlaşır)
// ---------------------------------------------------------------------------
function ilceyeGir(id, aninda = false) {
  if (durum.asama !== 'harita') return;
  const ilce = H.ilceById[id];
  durum.secili = id;
  durum.uzerinde = null;
  durum.asama = 'yakin';

  const [x0, y0, x1, y1] = ilce.kutu;
  // Doğubayazıt'ta Ağrı Dağı da görünsün
  const ust = id === 'dogubayazit' ? Math.min(y0, 150) : y0;
  const bosluk = 70;
  const hedef = [x0 - bosluk, ust - bosluk, x1 - x0 + bosluk * 2, y1 - ust + bosluk * 2];

  H.sisYolu.setAttribute('d', `M-200,-200H${H.W + 200}V${H.H + 200}H-200Z${ilce.d}`);
  for (const g of svg.querySelectorAll('[data-ilce]')) g.classList.toggle('bu-ilcede', g.dataset.ilce === id);
  for (const { alan, veri: i } of Object.values(H.isaretler)) alan.setAttribute('tabindex', i.ilce === id ? 0 : -1);
  durum.isaretMesaji = null;
  svg.classList.add('yakin');
  geri.hidden = false;
  ipucu.hidden = true;
  guncelle();
  gorunumeGit(hedef, aninda);
}

// Dedenin bir işaretine dokunuldu: sahnesi varsa açılır
function isaretSec(id) {
  if (durum.asama !== 'yakin' || sahneAcikMi()) return;
  const i = ISARETLER.find((v) => v.id === id);
  if (!i || i.ilce !== durum.secili) return;
  if (i.sahne) {
    durum.isaretMesaji = null;
    const acildi = sahneAc(i.sahne, {
      donusYeri: H.ilceById[i.ilce].ad,
      kapaninca: () => {
        isaretleriGuncelle(H.isaretler);
        geri.hidden = false;
        guncelle();
      },
    });
    if (acildi) {
      pafta.hidden = true;
      geri.hidden = true;
      return;
    }
  }
  durum.isaretMesaji = { id, metin: `${i.no}. işaretin (${i.ad}) sahnesi bir sonraki adımda yazılacak.` };
  guncelle();
}

function ilHaritasinaDon() {
  if (durum.asama !== 'yakin') return;
  durum.asama = 'harita';
  durum.isaretMesaji = null;
  svg.classList.remove('yakin');
  for (const { alan } of Object.values(H.isaretler)) alan.setAttribute('tabindex', -1);
  geri.hidden = true;
  gorunumeGit(H.tamGorunum);
  guncelle();
}

// Kamera: görünüm (viewBox) yumuşakça hedefe kayar. Yazılar önce solar, hareket boyunca
// gizli kalır, inişte yeniden belirir (ayrıntısı oyun.css'te, "Kamera hareketi").
const YAZI_SOLMA = 160; // ms, oyun.css'teki .yazi-gizli geçişiyle aynı
let gorunumAnim = 0;
let kalkisZamani = 0;
function gorunumeGit(hedef, aninda = false) {
  cancelAnimationFrame(gorunumAnim);
  clearTimeout(kalkisZamani);
  if (aninda || AZ_HAREKET) {
    durum.gorunum = [...hedef];
    svg.setAttribute('viewBox', hedef.join(' '));
    svg.classList.remove('yazi-gizli', 'yazi-yok');
    olcekUygula();
    return;
  }
  const sure = 1000;
  const kolay = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let bas;
  let t0 = null;
  const adim = (simdi) => {
    t0 ??= simdi;
    const t = Math.min(1, (simdi - t0) / sure);
    const e = kolay(t);
    durum.gorunum = bas.map((v, i) => v + (hedef[i] - v) * e);
    svg.setAttribute('viewBox', durum.gorunum.map((v) => v.toFixed(2)).join(' '));
    olcekUygula(false);
    if (t < 1) gorunumAnim = requestAnimationFrame(adim);
    else inis();
  };
  const kalkis = () => {
    bas = [...durum.gorunum];
    svg.classList.add('yazi-yok');
    gorunumAnim = requestAnimationFrame(adim);
  };
  // Hareket yarıda kesildiyse yazılar zaten gizli: beklemeden yeni hedefe dön
  if (svg.classList.contains('yazi-yok')) return kalkis();
  svg.classList.add('yazi-gizli');
  kalkisZamani = setTimeout(kalkis, YAZI_SOLMA);
}

function inis() {
  olcekUygula();
  svg.classList.remove('yazi-yok');
  // Yazılar görünmez hâlde geri gelir; bir kare sonra solukluk kalkar ki belirme geçişi işlesin
  gorunumAnim = requestAnimationFrame(() => {
    gorunumAnim = requestAnimationFrame(() => svg.classList.remove('yazi-gizli'));
  });
}

// Yakınlaşınca çizgiler kalınlaşmasın, yazılar büyümesin
let olcekliYollar = null;
let svgBoyut = null; // [genişlik, yükseklik]; her karede ölçüp düzeni zorlamamak için saklanır
new ResizeObserver(([g]) => {
  svgBoyut = [g.contentRect.width, g.contentRect.height];
  if (H) olcekUygula();
}).observe(svg);

function olcekUygula(yazilarla = true) {
  if (!svgBoyut) {
    const r = svg.getBoundingClientRect();
    svgBoyut = [r.width, r.height];
  }
  // oran: tam görünümdeki ekran ölçeği / şimdiki ekran ölçeği (1 = tam görünüm, küçüldükçe yakın)
  const [w, h] = svgBoyut;
  const olcek = (g) => Math.min(w / g[2], h / g[3]);
  const oran = olcek(H.tamGorunum) / olcek(durum.gorunum);
  olcekliYollar ||= [...svg.querySelectorAll('.olcekli')];
  for (const y of olcekliYollar) {
    y.setAttribute('stroke-width', (Number(y.dataset.gen) * Math.max(oran, 0.45)).toFixed(2));
    if (y.classList.contains('noktali')) y.setAttribute('stroke-dasharray', `0.1 ${(5.2 * oran).toFixed(2)}`);
    if (y.classList.contains('kesikli')) y.setAttribute('stroke-dasharray', [11, 4, 2, 4].map((v) => (v * oran).toFixed(2)).join(' '));
  }
  if (H.isaretler) isaretOlcekle(H.isaretler, oran);
  // Kamera hareket ederken yazılar gizli; boyutları inişte bir kez ayarlanır
  if (!yazilarla) return;
  const boy = 21 * oran;
  for (const t of H.yerYazilari) {
    t.style.fontSize = `${boy.toFixed(2)}px`;
    t.style.strokeWidth = `${(3.5 * oran).toFixed(2)}px`;
    t.setAttribute('dx', ((t.dataset.yon === 'sol' ? -17 : 15) * oran).toFixed(2));
    t.setAttribute('dy', (6 * oran).toFixed(2));
  }
}

baslat().catch((hata) => {
  console.error(hata);
  document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;top:1rem;left:1rem;font-style:italic">Harita yüklenemedi. Sunucunun çalıştığından emin ol.</p>');
});
