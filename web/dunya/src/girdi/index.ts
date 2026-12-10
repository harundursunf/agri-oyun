// P5. Girdi (MIMARI.md §6.7). Girdi tuş değil eylem üretir (GirdiDurumu); araç, kumanda ve tuş atama bu
// katmana eklenir.
//
// Klavye: WASD/oklar yürü, Shift koş, Shift + Boşluk hızlı koş, E etkileşim, Esc menü.
//   Not: MIMARI.md §6.7 hızlı koşu için Shift+Ctrl diyor. Tarayıcıda Ctrl+W sekmeyi, Ctrl+Shift+W pencereyi
//   kapatır ve sayfa bunu engelleyemez (W basılıyken tuş tekrarı da tetikleyebilir); bu yüzden Ctrl
//   kullanılmadı, Boşluk kullanıldı.
// Fare: sol tuşla sürükleyerek bakış; sürüklemeden tıklayınca imleç kilitlenir (pointer lock), Esc bırakır.
// Dokunmatik (Pointer Events, pointerId ile çoklu dokunma, tuvalde touch-action: none):
//   sol yarıda dinamik çubuk (%85 ötesi koşu, cubuk.ts), sağ yarıda sürükleyerek bakış. Etkileşim düğmesi
//   yalnız bir tetik etkinken görünür. Telefon dik tutulursa "yan çevir" uyarısı (yalnız CSS).
//
// oku() her karede BİR kez çağrılır: o karenin durumunu döner, "yeni basıldı" bayraklarını (etkilesim,
// menu) ve bakış birikimini (kameraDx/Dy) sıfırlar.

import './girdi.css';
import type { GirdiDurumu } from '../../../../ortak/sozlesme.ts';
import type { DunyaBaglami, GirdiSistemi } from '../cekirdek/arayuzler.ts';
import { CUBUK, cubukDurumu, merkeziSurukle } from './cubuk.ts';

/** Bakış duyarlılığı (radyan / CSS pikseli) */
export const DUYARLILIK = { surukle: 0.005, kilit: 0.0022, dokunma: 0.0065 } as const;
/** Bu süre ve kaymanın altındaki fare basışı "tıklama" sayılır (imleci kilitler) */
const TIK = { ms: 250, piksel: 5 } as const;
/** Test kipinde bir kare = bir sabit adım (1/60 s) */
const KARE_HZ = 60;

interface Parmak { id: number; x: number; y: number }

export function girdiKur(b: DunyaBaglami, tuval: HTMLElement): GirdiSistemi {
  const kok = document.getElementById('arayuz') ?? document.body;
  tuval.style.touchAction = 'none';

  const basili = new Set<string>();
  let etkilesimBasildi = false;
  let menuBasildi = false;
  let dx = 0;
  let dy = 0;
  let acik = true;
  let kaynak: GirdiDurumu['kaynak'] = 'klavye';

  let fare: { id: number; x: number; y: number; t: number; kayma: number } | null = null;
  let cubuk: { id: number; merkez: { x: number; y: number }; parmak: { x: number; y: number } } | null = null;
  let bakis: Parmak | null = null;
  let benzetilen: { d: Partial<GirdiDurumu>; kalan: number } | null = null;

  const durum: GirdiDurumu = {
    ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
  };

  // --- Arayüz öğeleri ---
  const cubukEl = document.createElement('div');
  cubukEl.className = 'p5-cubuk';
  cubukEl.hidden = true;
  const topuzEl = document.createElement('div');
  topuzEl.className = 'p5-cubuk-topuz';
  topuzEl.hidden = true;
  const yanCevir = document.createElement('p');
  yanCevir.className = 'p5-yan-cevir';
  yanCevir.textContent = 'Telefonu yan çevirin: dünya yatay ekran için düzenlendi.';
  const dugme = document.createElement('button');
  dugme.type = 'button';
  dugme.className = 'etkilesim-dugmesi';
  dugme.hidden = true;
  dugme.addEventListener('click', () => {
    if (acik) etkilesimBasildi = true;
    dugme.blur(); // odakta kalırsa Boşluk tuşu düğmeye basar
  });
  kok.append(cubukEl, topuzEl, yanCevir, dugme);

  function cubukGoster(): void {
    if (!cubuk) {
      cubukEl.hidden = true;
      topuzEl.hidden = true;
      return;
    }
    const { merkez, parmak } = cubuk;
    const ddx = parmak.x - merkez.x;
    const ddy = parmak.y - merkez.y;
    const r = Math.hypot(ddx, ddy);
    const k = r > CUBUK.yaricap ? CUBUK.yaricap / r : 1;
    cubukEl.hidden = false;
    topuzEl.hidden = false;
    cubukEl.style.transform = `translate(${merkez.x}px, ${merkez.y}px)`;
    topuzEl.style.transform = `translate(${merkez.x + ddx * k}px, ${merkez.y + ddy * k}px)`;
    if (r / CUBUK.yaricap >= CUBUK.kosEsigi) topuzEl.dataset.kos = '';
    else delete topuzEl.dataset.kos;
  }

  function dokunmalariBirak(): void {
    cubuk = null;
    bakis = null;
    fare = null;
    cubukGoster();
  }

  // --- Klavye ---
  const oyunTusu = (kod: string) =>
    kod === 'Space' || kod.startsWith('Arrow') || kod === 'KeyW' || kod === 'KeyA' || kod === 'KeyS' || kod === 'KeyD';
  const duzenlenebilir = (h: EventTarget | null) =>
    h instanceof HTMLElement && (h.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(h.tagName));

  const tusBas = (e: KeyboardEvent) => {
    if (acik && oyunTusu(e.code) && !duzenlenebilir(e.target)) e.preventDefault();
    if (e.repeat) return;
    basili.add(e.code);
    kaynak = 'klavye';
    if (e.code === 'KeyE') etkilesimBasildi = true;
    if (e.code === 'Escape') menuBasildi = true;
  };
  const tusBirak = (e: KeyboardEvent) => void basili.delete(e.code);
  const odakKaybi = () => {
    basili.clear();
    dokunmalariBirak();
  };

  // --- İşaretçi (fare ve dokunma) ---
  const kilitli = () => document.pointerLockElement === tuval;

  const isaretciBas = (e: PointerEvent) => {
    if (!acik) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0 || kilitli()) return;
      fare = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), kayma: 0 };
      tuval.setPointerCapture(e.pointerId);
      return;
    }
    kaynak = 'dokunmatik';
    if (!cubuk && e.clientX < innerWidth / 2) {
      cubuk = { id: e.pointerId, merkez: { x: e.clientX, y: e.clientY }, parmak: { x: e.clientX, y: e.clientY } };
      cubukGoster();
    } else if (!bakis) {
      bakis = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else {
      return;
    }
    tuval.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const isaretciOynat = (e: PointerEvent) => {
    if (!acik) return;
    if (e.pointerType === 'mouse') {
      if (kilitli()) {
        dx += e.movementX * DUYARLILIK.kilit;
        dy += e.movementY * DUYARLILIK.kilit;
      } else if (fare && fare.id === e.pointerId) {
        dx += e.movementX * DUYARLILIK.surukle;
        dy += e.movementY * DUYARLILIK.surukle;
        fare.kayma += Math.abs(e.movementX) + Math.abs(e.movementY);
      }
      return;
    }
    if (cubuk && cubuk.id === e.pointerId) {
      cubuk.parmak = { x: e.clientX, y: e.clientY };
      cubuk.merkez = merkeziSurukle(cubuk.merkez, cubuk.parmak, CUBUK.yaricap);
    } else if (bakis && bakis.id === e.pointerId) {
      dx += (e.clientX - bakis.x) * DUYARLILIK.dokunma;
      dy += (e.clientY - bakis.y) * DUYARLILIK.dokunma;
      bakis.x = e.clientX;
      bakis.y = e.clientY;
    }
  };

  const isaretciBirak = (e: PointerEvent) => {
    if (fare && fare.id === e.pointerId) {
      const tik = e.type === 'pointerup' && performance.now() - fare.t < TIK.ms && fare.kayma < TIK.piksel;
      fare = null;
      if (tik && acik && !kilitli() && typeof tuval.requestPointerLock === 'function') {
        // Başsız tarayıcıda ya da izin yoksa reddedilebilir; oyun sürükleyerek bakışla sürer
        void Promise.resolve()
          .then(() => tuval.requestPointerLock())
          .catch(() => {});
      }
      return;
    }
    if (cubuk && cubuk.id === e.pointerId) {
      cubuk = null;
      cubukGoster();
    }
    if (bakis && bakis.id === e.pointerId) bakis = null;
  };

  addEventListener('keydown', tusBas);
  addEventListener('keyup', tusBirak);
  addEventListener('blur', odakKaybi);
  tuval.addEventListener('pointerdown', isaretciBas);
  tuval.addEventListener('pointermove', isaretciOynat);
  tuval.addEventListener('pointerup', isaretciBirak);
  tuval.addEventListener('pointercancel', isaretciBirak);
  tuval.addEventListener('lostpointercapture', isaretciBirak);

  const var1 = (...kodlar: string[]) => (kodlar.some((k) => basili.has(k)) ? 1 : 0);

  function sifirla(): void {
    durum.ileri = 0;
    durum.sag = 0;
    durum.kos = false;
    durum.hizliKos = false;
    durum.etkilesim = false;
    durum.menu = false;
    durum.kameraDx = 0;
    durum.kameraDy = 0;
  }

  const sistem: GirdiSistemi = {
    oku() {
      sifirla();
      if (!acik) {
        // Kapalıyken (panel, menü) oyuncu girdisi yok; paneli kendi denetimleri kapatır (S0 ile aynı anlam)
      } else if (benzetilen && benzetilen.kalan > 0) {
        Object.assign(durum, benzetilen.d);
        benzetilen.kalan--;
        if (benzetilen.kalan <= 0) benzetilen = null;
      } else {
        let ileri = var1('KeyW', 'ArrowUp') - var1('KeyS', 'ArrowDown');
        let sag = var1('KeyD', 'ArrowRight') - var1('KeyA', 'ArrowLeft');
        const shift = basili.has('ShiftLeft') || basili.has('ShiftRight');
        let kos = shift;
        if (cubuk) {
          const c = cubukDurumu(cubuk.parmak.x - cubuk.merkez.x, cubuk.parmak.y - cubuk.merkez.y);
          ileri += c.ileri;
          sag += c.sag;
          kos ||= c.kos;
        }
        durum.ileri = Math.max(-1, Math.min(1, ileri));
        durum.sag = Math.max(-1, Math.min(1, sag));
        durum.kos = kos;
        durum.hizliKos = shift && basili.has('Space');
        durum.etkilesim = etkilesimBasildi;
        durum.menu = menuBasildi;
        durum.kameraDx = dx;
        durum.kameraDy = dy;
      }
      durum.kaynak = kaynak;
      etkilesimBasildi = false;
      menuBasildi = false;
      dx = 0;
      dy = 0;
      cubukGoster();
      return durum;
    },

    etkinlik(a) {
      acik = a;
      if (!a) {
        basili.clear();
        benzetilen = null;
        dokunmalariBirak();
        if (kilitli()) document.exitPointerLock();
      }
    },

    etkilesimDugmesi(gorunur, etiket) {
      dugme.hidden = !gorunur;
      if (etiket !== undefined) dugme.textContent = etiket;
    },

    birak() {
      removeEventListener('keydown', tusBas);
      removeEventListener('keyup', tusBirak);
      removeEventListener('blur', odakKaybi);
      tuval.removeEventListener('pointerdown', isaretciBas);
      tuval.removeEventListener('pointermove', isaretciOynat);
      tuval.removeEventListener('pointerup', isaretciBirak);
      tuval.removeEventListener('pointercancel', isaretciBirak);
      tuval.removeEventListener('lostpointercapture', isaretciBirak);
      cubukEl.remove();
      topuzEl.remove();
      yanCevir.remove();
      dugme.remove();
    },
  };

  if (b.test) {
    /** Betikli girdi: verilen durum `sure` saniye boyunca (test kipinde sure·60 kare) gerçek girdinin yerine geçer */
    b.test.islevEkle('girdi.benzet', (d, sure) => {
      const kalan = Math.max(1, Math.round(Number(sure ?? 0) * KARE_HZ));
      benzetilen = { d: { ...(d as Partial<GirdiDurumu>) }, kalan };
      return kalan;
    });
    b.test.islevEkle('girdi.durum', () => ({
      ...durum,
      acik,
      benzetKalan: benzetilen?.kalan ?? 0,
      cubuk: cubuk ? { merkez: { ...cubuk.merkez }, parmak: { ...cubuk.parmak } } : null,
      bakis: bakis !== null,
      kilitli: kilitli(),
    }));
  }

  return sistem;
}
