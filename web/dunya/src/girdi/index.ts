// S0 saplaması → P5. Girdi (MIMARI.md §6.7). Girdi tuş değil eylem üretir.
//
// Saplama: klavye WASD/oklar, Shift koşu, Shift+Ctrl hızlı koşu, E etkileşim, Esc menü; fare sürükleyerek
// bakış. Dokunmatik çubuk, pointer lock ve kumanda P5'in işi.
//
// oku() her karede BİR kez çağrılır: o karenin durumunu döner, "yeni basıldı" bayraklarını (etkilesim,
// menu) ve bakış birikimini (kameraDx/Dy) sıfırlar.

import type { GirdiDurumu } from '../../../../ortak/sozlesme.ts';
import type { DunyaBaglami, GirdiSistemi } from '../cekirdek/arayuzler.ts';

const FARE_DUYARLILIGI = 0.005; // radyan / piksel

export function girdiKur(_b: DunyaBaglami, tuval: HTMLElement): GirdiSistemi {
  const basili = new Set<string>();
  let etkilesimBasildi = false;
  let menuBasildi = false;
  let dx = 0;
  let dy = 0;
  let acik = true;
  let surukleme: number | null = null;

  const durum: GirdiDurumu = {
    ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
  };

  const tusBas = (e: KeyboardEvent) => {
    if (e.repeat) return;
    basili.add(e.code);
    if (e.code === 'KeyE') etkilesimBasildi = true;
    if (e.code === 'Escape') menuBasildi = true;
  };
  const tusBirak = (e: KeyboardEvent) => void basili.delete(e.code);
  const temizle = () => basili.clear();
  const isaretciBas = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    surukleme = e.pointerId;
    tuval.setPointerCapture(e.pointerId);
  };
  const isaretciOynat = (e: PointerEvent) => {
    if (surukleme !== e.pointerId) return;
    dx += e.movementX * FARE_DUYARLILIGI;
    dy += e.movementY * FARE_DUYARLILIGI;
  };
  const isaretciBirak = (e: PointerEvent) => {
    if (surukleme === e.pointerId) surukleme = null;
  };

  addEventListener('keydown', tusBas);
  addEventListener('keyup', tusBirak);
  addEventListener('blur', temizle);
  tuval.addEventListener('pointerdown', isaretciBas);
  tuval.addEventListener('pointermove', isaretciOynat);
  tuval.addEventListener('pointerup', isaretciBirak);
  tuval.addEventListener('pointercancel', isaretciBirak);

  // Etkileşim düğmesi: yalnız bir tetik etkinken görünür (dokunmatikte dokunulur)
  const dugme = document.createElement('button');
  dugme.type = 'button';
  dugme.className = 'etkilesim-dugmesi';
  dugme.hidden = true;
  dugme.addEventListener('click', () => {
    etkilesimBasildi = true;
  });
  (document.getElementById('arayuz') ?? document.body).append(dugme);

  const var1 = (...kodlar: string[]) => (kodlar.some((k) => basili.has(k)) ? 1 : 0);

  return {
    oku() {
      if (!acik) {
        durum.ileri = 0; durum.sag = 0; durum.kos = false; durum.hizliKos = false;
        durum.etkilesim = false; durum.menu = false; durum.kameraDx = 0; durum.kameraDy = 0;
      } else {
        durum.ileri = var1('KeyW', 'ArrowUp') - var1('KeyS', 'ArrowDown');
        durum.sag = var1('KeyD', 'ArrowRight') - var1('KeyA', 'ArrowLeft');
        const shift = basili.has('ShiftLeft') || basili.has('ShiftRight');
        const ctrl = basili.has('ControlLeft') || basili.has('ControlRight');
        durum.kos = shift;
        durum.hizliKos = shift && ctrl;
        durum.etkilesim = etkilesimBasildi;
        durum.menu = menuBasildi;
        durum.kameraDx = dx;
        durum.kameraDy = dy;
      }
      etkilesimBasildi = false;
      menuBasildi = false;
      dx = 0;
      dy = 0;
      return durum;
    },
    etkinlik(a) {
      acik = a;
      if (!a) basili.clear();
    },
    etkilesimDugmesi(gorunur, etiket) {
      dugme.hidden = !gorunur;
      if (etiket !== undefined) dugme.textContent = etiket;
    },
    birak() {
      removeEventListener('keydown', tusBas);
      removeEventListener('keyup', tusBirak);
      removeEventListener('blur', temizle);
      tuval.removeEventListener('pointerdown', isaretciBas);
      tuval.removeEventListener('pointermove', isaretciOynat);
      tuval.removeEventListener('pointerup', isaretciBirak);
      tuval.removeEventListener('pointercancel', isaretciBirak);
      dugme.remove();
    },
  };
}
