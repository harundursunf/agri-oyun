// Sahne: bir yerin resimli sayfası. Solda minyatür, sağda adım adım ilerleyen metin
// (anlatım, dedenin notu, konuşma, seçim, resimde bulma, eşya, damga).
// Akış biçimi için: sahneler.js

import { SAHNELER } from './sahneler.js';
import { sarayResmi, SARAY_PARCALARI, damga } from './resimler.js';
import { elHalkasi } from './cizimler.js';
import { damgala, esyaAl } from './kayit.js';

const RESIMLER = {
  saray: { ciz: sarayResmi, parcalar: SARAY_PARCALARI, aciklama: 'İshak Paşa Sarayı: kayalık sırtın önünde taçkapı, kubbeli cami, minare ve türbe; sırtın üstünde eski kale, uzakta Ağrı Dağı.' },
};

const $ = (s, kok = document) => kok.querySelector(s);
const ekran = $('#sahne');
const resimSvg = $('.sahne-svg', ekran);
const damgaSvg = $('.sahne-damga', ekran);
const akisKutusu = $('.sahne-akis', ekran);
const secenekKutusu = $('.sahne-secenekler', ekran);
const kapatDugmesi = $('.sahne-kapat', ekran);
const AZ_HAREKET = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Yer adına yönelme eki: Doğubayazıt'a, Merkez'e, Patnos'a, Taşlıçay'a
function yonelme(ad) {
  const unluler = ad.toLocaleLowerCase('tr-TR').match(/[aıoueiöü]/g) || ['a'];
  const kalin = 'aıou'.includes(unluler.at(-1));
  const unluyleBiter = /[aıoueiöü]$/i.test(ad.toLocaleLowerCase('tr-TR'));
  return `${ad}'${unluyleBiter ? 'y' : ''}${kalin ? 'a' : 'e'}`;
}

let acik = null; // { id, sahne, kuyruk, kapaninca, bitti }

export const sahneAcikMi = () => Boolean(acik);

export function sahneAc(id, { donusYeri, kapaninca } = {}) {
  const sahne = SAHNELER[id];
  if (!sahne) return false;
  const resim = RESIMLER[sahne.resim];
  acik = { id, sahne, resim, kuyruk: [...sahne.akis], kapaninca, bitti: false };

  $('.sahne-ust', ekran).textContent = sahne.ust;
  $('.sahne-ad', ekran).textContent = sahne.ad;
  $('.sahne-kapat-yazi', kapatDugmesi).textContent = donusYeri ? `${yonelme(donusYeri)} dön` : 'Haritaya dön';
  resimSvg.innerHTML = resim.ciz();
  resimSvg.setAttribute('aria-label', resim.aciklama);
  resimSvg.classList.remove('bul-modu');
  damgaSvg.setAttribute('hidden', ''); // SVG öğesinde .hidden özelliği yok, nitelikle çalışılır
  damgaSvg.classList.remove('basildi');
  akisKutusu.replaceChildren();
  secenekKutusu.replaceChildren();

  ekran.hidden = false;
  ekran.classList.remove('kapaniyor');
  // Sayfa yerine oturduktan sonra ilk satır gelsin
  setTimeout(ilerle, AZ_HAREKET ? 0 : 450);
  return true;
}

export function sahneKapat() {
  if (!acik) return;
  const { kapaninca, bitti, id } = acik;
  acik = null;
  ekran.classList.add('kapaniyor');
  setTimeout(() => { ekran.hidden = true; ekran.classList.remove('kapaniyor'); }, AZ_HAREKET ? 0 : 350);
  kapaninca?.({ id, bitti });
}

// ---------------------------------------------------------------------------
// Akış
// ---------------------------------------------------------------------------
function ilerle() {
  if (!acik) return;
  secenekKutusu.replaceChildren();
  const adim = acik.kuyruk.shift();
  if (!adim) return;
  // Önceki satırlar biraz solar, dikkat yeni satırda kalsın
  for (const e of akisKutusu.children) e.classList.add('gecmis');
  ADIMLAR[adim.tur](adim);
}

// Metin satırından sonra: sıradaki adım seçimse seçenekleri hemen göster, değilse "Devam"
function sonraki() {
  const siradaki = acik?.kuyruk[0];
  if (siradaki?.tur === 'secim') return ilerle();
  dugme('Devam', ilerle, { birincil: true });
}

function satir(sinif, icerik) {
  const p = document.createElement('p');
  p.className = `s-satir ${sinif}`;
  if (typeof icerik === 'string') p.textContent = icerik;
  else p.append(...icerik);
  akisKutusu.append(p);
  requestAnimationFrame(() => akisKutusu.scrollTo({ top: akisKutusu.scrollHeight, behavior: AZ_HAREKET ? 'auto' : 'smooth' }));
  return p;
}

function dugme(metin, tikla, { birincil = false, secenek = false } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = secenek ? 'secenek' : 'dugme';
  if (birincil) b.innerHTML = `${metin} <span aria-hidden="true">→</span>`;
  else b.textContent = metin;
  b.addEventListener('click', (e) => { e.stopPropagation(); tikla(); });
  secenekKutusu.append(b);
  if (birincil || secenekKutusu.children.length === 1) b.focus({ preventScroll: true });
  return b;
}

const ADIMLAR = {
  anlati(a) {
    satir('s-anlati', a.metin);
    sonraki();
  },
  not(a) {
    satir('s-not', a.metin);
    sonraki();
  },
  konusma(a) {
    const kim = document.createElement('span');
    kim.className = 'kim';
    kim.textContent = a.kim;
    satir('s-konusma', [kim, document.createTextNode(a.metin)]);
    sonraki();
  },
  secim(a) {
    for (const s of a.secenekler) {
      dugme(s.metin, () => {
        for (const e of akisKutusu.children) e.classList.add('gecmis');
        satir('s-oyuncu', s.metin);
        acik.kuyruk.unshift(...(s.cevap || []));
        ilerle();
      }, { secenek: true });
    }
  },
  bul(a) {
    satir('s-gorev', a.istem);
    const ipucu = satir('s-ipucu', '');
    ipucu.hidden = true;
    resimSvg.classList.add('bul-modu');
    const dinle = (e) => {
      const parca = e.target.closest?.('.parca')?.dataset.parca;
      if (!parca) return;
      if (parca === a.hedef) {
        resimSvg.removeEventListener('click', dinle);
        resimSvg.classList.remove('bul-modu');
        ipucu.remove();
        halkaCiz(a.hedef);
        acik.kuyruk.unshift(...(a.bulununca || []));
        setTimeout(ilerle, AZ_HAREKET ? 0 : 700);
      } else {
        ipucu.hidden = false;
        ipucu.textContent = a.ipuclari?.[parca] || 'Orası değil.';
        ipucu.classList.remove('titre');
        void ipucu.offsetWidth; // animasyonu yeniden başlat
        ipucu.classList.add('titre');
      }
    };
    resimSvg.addEventListener('click', dinle);
    // Klavyeyle oynayanlar için parçalar düğme olarak da seçilebilir
    for (const ad of Object.keys(a.ipuclari || {}).concat(a.hedef)) {
      const r = resimSvg.querySelector(`.parca[data-parca="${ad}"]`);
      if (!r) continue;
      r.setAttribute('tabindex', '0');
      r.setAttribute('role', 'button');
      r.setAttribute('aria-label', PARCA_ADLARI[ad] || ad);
      r.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
      });
    }
  },
  esya(a) {
    esyaAl(a.id);
    const kart = document.createElement('div');
    kart.className = 'esya-kart';
    kart.innerHTML = `
      <div class="esya-ic">
        <div class="esya-on">
          <svg class="esya-foto" viewBox="60 150 680 400" aria-hidden="true">${acik.resim.ciz({ sinif: true, ek: '-foto' })}</svg>
        </div>
        <div class="esya-arka">${a.arka.map((s, i) => `<p class="${i ? 'esya-not' : 'esya-tarih'}"></p>`).join('')}</div>
      </div>`;
    kart.querySelectorAll('.esya-arka p').forEach((p, i) => { p.textContent = a.arka[i]; });
    const yazi = document.createElement('div');
    yazi.className = 'esya-yazi';
    const ad = document.createElement('span');
    ad.className = 'kim';
    ad.textContent = a.ad;
    yazi.append(ad, document.createTextNode(a.aciklama));
    satir('s-esya', [kart, yazi]);
    dugme('Fotoğrafı çevir', () => {
      kart.classList.add('cevrildi');
      yazi.lastChild.textContent = 'Arkasında dedemin yazısı var.';
      secenekKutusu.replaceChildren();
      dugme('Devam', ilerle, { birincil: true });
    }, { birincil: true });
  },
  damga() {
    const s = acik.sahne;
    const tarih = new Date().toLocaleDateString('tr-TR');
    damgaSvg.innerHTML = damga({ ...s.damga, tarih, id: `damga-${acik.id}` });
    damgaSvg.removeAttribute('hidden');
    damgaSvg.classList.remove('basildi');
    void damgaSvg.getBoundingClientRect();
    damgaSvg.classList.add('basildi');
    damgala(acik.id);
    acik.bitti = true;
    satir('s-anlati', 'Pasaportuma ilk damga basıldı.');
    sonraki();
  },
  son(a) {
    satir('s-son', a.metin);
    dugme($('.sahne-kapat-yazi', kapatDugmesi).textContent, sahneKapat, { birincil: true });
  },
};

const PARCA_ADLARI = {
  kale: 'Sırttaki kale', takkapi: 'Taçkapı', saray: 'Sarayın odaları', kubbe: 'Caminin kubbesi',
  minare: 'Minare', turbe: 'Türbe', burc: 'Burç ve duvar',
};

// Bulunan yerin çevresine dedeninki gibi kırmızı bir halka çizilir
function halkaCiz(ad) {
  const p = acik.resim.parcalar[ad];
  const yol = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  yol.setAttribute('d', elHalkasi(p.x + p.w / 2, p.y + p.h / 2 + 4, p.w / 2 + 16, p.h / 2 + 12, 7));
  yol.setAttribute('class', 'bulunan-halka');
  resimSvg.append(yol);
  const L = yol.getTotalLength();
  yol.style.strokeDasharray = `${L} ${L}`;
  yol.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: AZ_HAREKET ? 1 : 650, easing: 'cubic-bezier(.5,.1,.4,1)', fill: 'forwards' });
}

// Metnin boş bir yerine dokunmak "Devam" ile aynı
$('.sahne-metin', ekran).addEventListener('click', (e) => {
  if (e.target.closest('button')) return;
  const devam = secenekKutusu.querySelector('.dugme');
  if (devam && secenekKutusu.children.length === 1 && devam.textContent.startsWith('Devam')) devam.click();
});
kapatDugmesi.addEventListener('click', sahneKapat);
document.addEventListener('keydown', (e) => {
  if (acik && e.key === 'Escape') { e.stopImmediatePropagation(); sahneKapat(); }
}, true);
