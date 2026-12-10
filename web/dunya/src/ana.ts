// S0 saplaması → P1. 3B dünyanın girişi: modülleri sözleşmedeki giriş fonksiyonlarıyla kurar ve kare
// döngüsünü çalıştırır (MIMARI.md §6.2). İmzalar sabit olduğu için bütünleştirmede bu dosya değişmez;
// modüller kendi index.ts'lerinin içini değiştirir.
//
// URL parametreleri (MIMARI.md §6.9): ?bolge=<id> (varsayılan dogubayazit) · ?veri=v1|sentetik|ornek
// (varsayılan v1; ornek: analitik yüzey, ağ yok) · ?test · ?kamera=<ad> · ?kalite=dusuk|orta|yuksek.
// ?derinlik, ?olcum, ?catlak ve ?sifirla P1/P4/P6'nın işi.

import { Scene, Vector3, WebGLRenderer } from 'three';
import type { BolgeTanimi } from '../../../ortak/sozlesme.ts';
import { ORNEK_BOLGE } from '../../../ortak/test/ornek-bolge.ts';
import { siteAdresi } from './cekirdek/adres.ts';
import type { DunyaBaglami } from './cekirdek/arayuzler.ts';
import { donguDenetimiKur } from './cekirdek/dongu.ts';
import { kademeSec } from './cekirdek/kalite.ts';
import { kareButcesiKur } from './cekirdek/kareButcesi.ts';
import { kayanOrijinKur } from './cekirdek/kayanOrijin.ts';
import { testKancasiKur } from './cekirdek/testKancasi.ts';
import { araziKur } from './arazi/index.ts';
import { arayuzKur } from './arayuz/index.ts';
import { etkilesimKur } from './etkilesim/index.ts';
import { fizikKur } from './fizik/index.ts';
import { girdiKur } from './girdi/index.ts';
import { gorselKur } from './gorsel/index.ts';
import { icerikKur } from './icerik/index.ts';
import { kameraKur } from './kamera/index.ts';
import { kayitKur } from './kayit/index.ts';
import { oyuncuKur } from './oyuncu/index.ts';
import { sesKur } from './ses/index.ts';
import { varlikKur } from './varlik/index.ts';

/** Sabit adım (s): 60 Hz */
const ADIM = 1 / 60;
const EN_COK_ADIM = 5;

const parametre = new URLSearchParams(location.search);
const TEST = parametre.has('test');
const VERI = parametre.get('veri') ?? 'v1';
const BOLGE_ID = parametre.get('bolge') ?? 'dogubayazit';
const KAMERA_ADI = parametre.get('kamera');

const test = TEST ? testKancasiKur() : null;
test?.durum('yukleniyor');

const arayuzKoku = document.getElementById('arayuz') as HTMLElement;
const tuval = document.getElementById('tuval') as HTMLCanvasElement;

async function bolgeYukle(): Promise<{ bolge: BolgeTanimi; veriKoku: string }> {
  if (VERI === 'ornek') return { bolge: ORNEK_BOLGE, veriKoku: '' };
  if (VERI !== 'v1' && VERI !== 'sentetik') throw new Error(`bilinmeyen veri: ${VERI} (v1 | sentetik | ornek)`);
  const veriKoku = `dunya/${VERI}/`;
  const adres = siteAdresi(`${veriKoku}bolge/${BOLGE_ID}.json`);
  const yanit = await fetch(adres).catch(() => null);
  if (!yanit?.ok) {
    throw new Error(
      `Bölge verisi yok: ${veriKoku}bolge/${BOLGE_ID}.json. Veri üretilmediyse ?veri=ornek ile analitik yüzey açılır.`,
    );
  }
  return { bolge: (await yanit.json()) as BolgeTanimi, veriKoku };
}

async function baslat(): Promise<void> {
  const kademe = kademeSec(parametre.get('kalite'));
  const renderer = new WebGLRenderer({
    canvas: tuval,
    antialias: true,
    powerPreference: kademe.ad === 'dusuk' ? 'default' : 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, kademe.pikselOrani));
  renderer.setSize(innerWidth, innerHeight, false);

  const dongu = donguDenetimiKur();
  const kuyruk = kareButcesiKur();
  const sahne = new Scene();
  const { bolge, veriKoku } = await bolgeYukle();

  const b: DunyaBaglami = {
    renderer, sahne, kademe, bolge, veriKoku, test, dongu, kuyruk,
    orijin: kayanOrijinKur(bolge.orijin),
    varlik: varlikKur(renderer),
    ses: sesKur(),
  };

  const arayuz = arayuzKur(b, arayuzKoku);
  arayuz.ilerleme('Arazi', 0, 1);
  const gorsel = await gorselKur(b);
  const arazi = araziKur(b);
  const fizik = fizikKur(b);
  arazi.carpismaBagla({ ekle: (p) => fizik.araziEkle(p), cikar: (a) => fizik.araziCikar(a) });
  await arazi.hazirla(bolge.baslangic, kademe.gorusM, (oran) => arayuz.ilerleme('Arazi', Math.round(oran * 100), 100));
  await fizik.hazir;

  const oyuncu = await oyuncuKur(b, fizik, arazi);
  oyuncu.isinla(bolge.baslangic, bolge.baslangic.yon);
  const kamera = kameraKur(b, fizik, arazi);
  const girdi = girdiKur(b, tuval);
  const kayit = kayitKur();
  const etkilesim = etkilesimKur(b, girdi, kayit);
  await icerikKur(b, fizik, arazi);

  const boyutla = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.kamera.aspect = innerWidth / Math.max(innerHeight, 1);
    kamera.kamera.updateProjectionMatrix();
  };
  addEventListener('resize', boyutla);
  boyutla();

  // ?kamera=<ad>: testKameralari'ndan sabit bakış
  const sabitBakis = KAMERA_ADI ? bolge.testKameralari[KAMERA_ADI] : undefined;
  if (KAMERA_ADI && !sabitBakis) throw new Error(`bilinmeyen test kamerası: ${KAMERA_ADI}`);
  const bakisHedefi = new Vector3();

  if (test) {
    test.islevEkle('konum', () => ({ ...oyuncu.konum }));
    test.islevEkle('anlik', () => oyuncu.anlik());
    test.islevEkle('isinla', (e, n, h, yon) => {
      const ee = Number(e);
      const nn = Number(n);
      const hh = h === undefined || h === null ? (arazi.yukseklik(ee, nn) ?? oyuncu.konum.h) : Number(h);
      arazi.oyuncuKonumu({ e: ee, n: nn, h: hh });
      oyuncu.isinla({ e: ee, n: nn, h: hh }, yon === undefined ? oyuncu.yon : Number(yon));
      return { ...oyuncu.konum };
    });
    test.islevEkle('kademe', () => kademe.ad);
    test.islevEkle('orijin', () => ({ ...b.orijin.orijin }));
    test.islevEkle('arazi', () => arazi.ozet());
    test.islevEkle('yukseklik', (e, n) => arazi.yukseklik(Number(e), Number(n)));
    test.islevEkle('etkin', () => etkilesim.etkin?.id ?? null);
    test.islevEkle('ziyaretler', () => ({ ...kayit.ziyaretler() }));
    test.islevEkle('kare', () => kareSayisi);
    test.islevEkle('cizim', () => ({ ...renderer.info.render }));
  }

  let biriken = 0;
  let onceki = performance.now();
  let kareSayisi = 0;
  let hazir = false;

  function kare(simdi: number): void {
    requestAnimationFrame(kare);
    if (dongu.durakli) {
      onceki = simdi;
      return;
    }
    const gercekDt = (simdi - onceki) / 1000;
    onceki = simdi;
    // ?test: saat sabit; her karede tam bir adım (belirleyici)
    const dt = TEST ? ADIM : Math.min(gercekDt, 0.1);
    biriken = TEST ? ADIM : biriken + dt;

    // Girdi karede bir kez okunur: "yeni basıldı" bayrakları ve bakış birikimi bu karenindir
    const g = girdi.oku();
    let adim = 0;
    while (biriken >= ADIM && adim < EN_COK_ADIM) {
      oyuncu.sabitAdim(ADIM, g, kamera.yatayYon);
      fizik.adim(ADIM);
      biriken -= ADIM;
      adim++;
    }
    if (adim === EN_COK_ADIM) biriken = 0; // geri kalırsa yetişmeye çalışma

    b.orijin.gerekirseKaydir(oyuncu.nesne.position);
    oyuncu.kare(dt, biriken / ADIM);
    kamera.guncelle(oyuncu.nesne.position, g, dt);
    if (sabitBakis) {
      b.orijin.yerele(sabitBakis.konum, kamera.kamera.position);
      kamera.kamera.lookAt(b.orijin.yerele(sabitBakis.hedef, bakisHedefi));
    }
    etkilesim.guncelle(oyuncu.konum, g);
    arazi.oyuncuKonumu(oyuncu.konum);
    arazi.guncelle(kamera.kamera);
    arayuz.guncelle(g);
    gorsel.guncelle(kamera.kamera);
    kuyruk.calistir(kademe.yuklemeButcesiMs);
    gorsel.ciz(sahne, kamera.kamera);

    const bilgi = renderer.info;
    test?.kaydet({
      kareMs: gercekDt * 1000, cagri: bilgi.render.calls, ucgen: bilgi.render.triangles,
      doku: bilgi.memory.textures, geometri: bilgi.memory.geometries,
    });
    kareSayisi++;
    if (!hazir && kareSayisi >= 3 && arazi.bosta()) {
      hazir = true;
      arayuz.yuklemeBitti();
      test?.durum('hazir');
    }
  }
  requestAnimationFrame(kare);

  addEventListener('pagehide', () => void kayit.bosalt());
}

baslat().catch((h: unknown) => {
  const ileti = h instanceof Error ? h.message : String(h);
  console.error('Dünya başlatılamadı:', h);
  test?.durum('hata', ileti);
  const p = document.createElement('p');
  p.className = 'hata';
  p.textContent = ileti;
  arayuzKoku.append(p);
});
