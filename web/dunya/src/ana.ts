// 3B dünyanın girişi (MIMARI.md §6.2). P1. Modülleri sözleşmedeki giriş fonksiyonlarıyla kurar ve kare
// döngüsünü çalıştırır. İmzalar sabit olduğu için bütünleştirmede bu dosya değişmez; modüller kendi
// index.ts'lerinin içini değiştirir.
//
// URL parametreleri (MIMARI.md §6.9):
//   ?bolge=<id> (varsayılan dogubayazit) · ?veri=v1|sentetik|ornek (varsayılan v1; ornek: analitik yüzey,
//   ağ yok) · ?test · ?kamera=<ad> · ?kalite=dusuk|orta|yuksek · ?derinlik=ters-f32|log|standart ·
//   ?olcum (bolge.olcumYolu boyunca betikli yürüyüş) · ?catlak (test kipinde; gorsel/) · ?ton, ?hdri
//   (gorsel/). ?sifirla P6'nın işi.
//
// Kare sırası (§6.2): girdi → sabit adımlar (oyuncu, fizik) → orijin kaydırma → oyuncu/kamera/etkileşim →
// arazi → görsel güncelle → kare bütçeli kuyruk → çizim → ölçüm. Döngü içinde bellek ayrılmaz.

import { Scene, Vector3 } from 'three';
import type { BolgeTanimi, GirdiDurumu, UtmNokta } from '../../../ortak/sozlesme.ts';
import { ORNEK_BOLGE } from '../../../ortak/test/ornek-bolge.ts';
import { siteAdresi } from './cekirdek/adres.ts';
import type { DunyaBaglami } from './cekirdek/arayuzler.ts';
import { rendererKur, derinlikKipiSec, yetenekleriYokla } from './cekirdek/derinlik.ts';
import {
  ADIM, DOKUNMATIK_FPS, adimPlanla, donguDenetimiKur, duraklamaNedeniMi, kareZamanlayiciKur, sabitSaatAdimi,
  type AdimDurumu,
} from './cekirdek/dongu.ts';
import { gucKur } from './cekirdek/guc.ts';
import {
  altKademe, dinamikCozunurlukKur, gpuButcesi, kademeAdiMi, kademeKaydet, kademeSecimi, oturumOnerisiYaz,
} from './cekirdek/kalite.ts';
import { kareButcesiKur } from './cekirdek/kareButcesi.ts';
import { kayanOrijinKur } from './cekirdek/kayanOrijin.ts';
import { olcumYuruyusuKur } from './cekirdek/olcumYuruyusu.ts';
import { testKancasiKur } from './cekirdek/testKancasi.ts';
import { araziKur } from './arazi/index.ts';
import { arayuzKur } from './arayuz/index.ts';
import { etkilesimKur } from './etkilesim/index.ts';
import { fizikKur } from './fizik/index.ts';
import { girdiKur } from './girdi/index.ts';
import { gorselKur } from './gorsel/index.ts';
import { sadeTarzMi, sadeyeCevir } from './gorsel/sade.ts';
import { icerikKur } from './icerik/index.ts';
import { kameraKur } from './kamera/index.ts';
import { kayitKur } from './kayit/index.ts';
import { oyuncuKur } from './oyuncu/index.ts';
import { sesKur } from './ses/index.ts';
import { varlikKur } from './varlik/index.ts';

const parametre = new URLSearchParams(location.search);
const TEST = parametre.has('test');
const VERI = parametre.get('veri') ?? 'v1';
const BOLGE_ID = parametre.get('bolge') ?? 'dogubayazit';
const KAMERA_ADI = parametre.get('kamera');
const OLCUM = parametre.has('olcum');

const test = TEST ? testKancasiKur() : null;
test?.durum('yukleniyor');
// Ölçüm aracı inen baytları da sayar; kaynak zamanlama tamponu taşmasın
if (TEST) performance.setResourceTimingBufferSize(10_000);

const arayuzKoku = document.getElementById('arayuz') as HTMLElement;
const tuval = document.getElementById('tuval') as HTMLCanvasElement;

/** Hiçbir eylem yok: oyuncu kurulmadan önceki ilk kare ve ölçüm yürüyüşünün tabanı */
const BOS_GIRDI: GirdiDurumu = {
  ileri: 0, sag: 0, kos: false, hizliKos: false, etkilesim: false, menu: false, kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
};

/**
 * Bölge tanımını yükler. Dosya yoksa yol gösterici ileti verir. Vite geliştirme sunucusu olmayan bir yol için
 * de index.html'i 200 ile döndürüyor (SPA yedeği); yanit.ok tek başına yetmez: HTML yanıtı ve JSON olarak
 * çözülemeyen içerik de "veri yok" sayılır (npm start 404 verir).
 */
async function bolgeYukle(): Promise<{ bolge: BolgeTanimi; veriKoku: string }> {
  if (VERI === 'ornek') return { bolge: ORNEK_BOLGE, veriKoku: '' };
  if (VERI !== 'v1' && VERI !== 'sentetik') throw new Error(`bilinmeyen veri: ${VERI} (v1 | sentetik | ornek)`);
  const veriKoku = `dunya/${VERI}/`;
  const goreli = `${veriKoku}bolge/${BOLGE_ID}.json`;
  const yok = (neden: string) =>
    new Error(`Bölge verisi yok: ${goreli} (${neden}). Veri üretilmediyse ?veri=ornek ile analitik yüzey açılır.`);
  const yanit = await fetch(siteAdresi(goreli)).catch(() => null);
  if (!yanit) throw yok('istek başarısız');
  if (!yanit.ok) throw yok(`HTTP ${yanit.status}`);
  if (/\btext\/html\b/i.test(yanit.headers.get('content-type') ?? '')) throw yok('sunucu HTML döndürdü');
  let bolge: unknown;
  try {
    bolge = await yanit.json();
  } catch {
    throw yok('JSON değil');
  }
  if (!bolge || typeof bolge !== 'object' || !('orijin' in bolge)) throw yok('bölge tanımı değil');
  return { bolge: bolge as BolgeTanimi, veriKoku };
}

async function baslat(): Promise<void> {
  const { kademe, kaynak: kademeKaynagi } = kademeSecimi(parametre.get('kalite'));
  const yetenek = yetenekleriYokla();
  if (!yetenek.webgl2) throw new Error('Bu tarayıcıda WebGL2 açılamadı; 3B dünya için WebGL2 gerekir.');
  const derinlikKipi = derinlikKipiSec(parametre.get('derinlik'), yetenek);
  const renderer = rendererKur(tuval, derinlikKipi, kademe, yetenek);
  const temelPikselOrani = Math.min(devicePixelRatio, kademe.pikselOrani);
  renderer.setPixelRatio(temelPikselOrani);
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
  // Kayıt servisi sonra kurulur; güç politikası onu çağrı anında sorar
  let kayitBosalt: (() => Promise<void>) | null = null;
  gucKur({
    tuval, dongu,
    kayitBosalt: () => kayitBosalt?.(),
    hata: (ileti) => arayuz.hata(ileti),
  });

  arayuz.ilerleme('Arazi', 0, 1);
  const gorsel = await gorselKur(b);
  const arazi = araziKur(b);
  const fizik = fizikKur(b);
  arazi.carpismaBagla({ ekle: (p) => fizik.araziEkle(p), cikar: (a) => fizik.araziCikar(a) });
  await arazi.hazirla(bolge.baslangic, kademe.gorusM, (oran) => arayuz.ilerleme('Arazi', Math.round(oran * 100), 100));

  const kamera = kameraKur(b, fizik, arazi);
  const girdi = girdiKur(b, tuval);
  const boyutla = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.kamera.aspect = innerWidth / Math.max(innerHeight, 1);
    kamera.kamera.updateProjectionMatrix();
  };
  addEventListener('resize', boyutla);
  boyutla();

  // İlk kare Rapier'i beklemez (MIMARI.md §6.7): oyuncu yokken kamera başlangıç noktasına bakar
  const baslangicYerel = b.orijin.yerele(bolge.baslangic, new Vector3());
  kamera.guncelle(baslangicYerel, BOS_GIRDI, 0);
  gorsel.guncelle(kamera.kamera);
  renderer.info.reset();
  gorsel.ciz(sahne, kamera.kamera);

  await fizik.hazir;
  const oyuncu = await oyuncuKur(b, fizik, arazi);
  oyuncu.isinla(bolge.baslangic, bolge.baslangic.yon);
  const kayit = kayitKur();
  kayitBosalt = () => kayit.bosalt();
  const etkilesim = etkilesimKur(b, girdi, kayit);
  await icerikKur(b, fizik, arazi);
  // ?tarz=sade: yapılar ve karakter çizgi film ışığına (deneme)
  if (sadeTarzMi()) sadeyeCevir(sahne);

  // ?kamera=<ad>: testKameralari'ndan sabit bakış
  const sabitBakis = KAMERA_ADI ? bolge.testKameralari[KAMERA_ADI] : undefined;
  if (KAMERA_ADI && !sabitBakis) throw new Error(`bilinmeyen test kamerası: ${KAMERA_ADI}`);
  const bakisHedefi = new Vector3();

  // ?olcum: bolge.olcumYolu boyunca betikli yürüyüş (araclar/dogrula/olcum.ts)
  const yuruyus = OLCUM
    ? olcumYuruyusuKur(bolge.olcumYolu, arazi, (p, y) => {
      arazi.oyuncuKonumu(p);
      oyuncu.isinla(p, y);
    })
    : null;

  // Kare zamanlaması: kademe sınırı, mobilde 30, 10 s boşta 15 fps. Test kipinde saat sabit.
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  const zamanlayici = kareZamanlayiciKur({ kareSiniri: kademe.kareSiniri, dokunmatik, seyreltme: !OLCUM });
  // Dinamik çözünürlük: yalnız kademede açıksa, test kipi dışında. Karar GPU süresine (zaman sorgusu) ya da
  // gerçek kare aralığına dayanır, CPU süresine değil (cekirdek/kalite.ts). GPU bütçesi etkin kare hızından
  // (boşta seyreltme hariç).
  const etkinFps = dokunmatik && (kademe.kareSiniri === 0 || kademe.kareSiniri > DOKUNMATIK_FPS) ? DOKUNMATIK_FPS : kademe.kareSiniri;
  const dinamik = kademe.dinamikCozunurluk && !TEST ? dinamikCozunurlukKur({ gpuButceMs: gpuButcesi(etkinFps) }) : null;
  if (dinamik) gorsel.gpuDinle((ms) => dinamik.gpu(ms));
  let kademeOnerildi = false;

  const adimDurumu: AdimDurumu = { biriken: 0, adim: 0, dt: 0 };
  let onceki = performance.now();
  let kareSayisi = 0;
  let hazir = false;
  const sonOyuncu = new Vector3();
  const sonKamera = new Vector3();
  const kareKaydi = { kareMs: 0, cagri: 0, ucgen: 0, doku: 0, geometri: 0 };

  function kare(simdi: number): void {
    requestAnimationFrame(kare);
    if (dongu.durakli) {
      onceki = simdi;
      return;
    }
    if (!zamanlayici.cizilsinMi(simdi)) return;
    const t0 = performance.now();
    // Önceki ÇİZİLEN kareden bu yana (kare hızı sınırının atladığı RAF'lar dahil): gerçek kare aralığı
    const araMs = simdi - onceki;
    const gercekDt = araMs / 1000;
    onceki = simdi;
    const d = TEST ? sabitSaatAdimi(adimDurumu) : adimPlanla(adimDurumu, gercekDt);

    // Girdi karede bir kez okunur: "yeni basıldı" bayrakları ve bakış birikimi bu karenindir
    let g = girdi.oku();
    let kameraYonu = kamera.yatayYon;
    if (yuruyus) {
      g = yuruyus.girdi(oyuncu.konum, kamera.yatayYon);
      kameraYonu = yuruyus.yon;
    }
    for (let i = 0; i < d.adim; i++) {
      oyuncu.sabitAdim(ADIM, g, kameraYonu);
      fizik.adim(ADIM);
    }

    b.orijin.gerekirseKaydir(oyuncu.nesne.position);
    oyuncu.kare(d.dt, d.biriken / ADIM);
    kamera.guncelle(oyuncu.nesne.position, g, d.dt);
    if (sabitBakis) {
      b.orijin.yerele(sabitBakis.konum, kamera.kamera.position);
      kamera.kamera.lookAt(b.orijin.yerele(sabitBakis.hedef, bakisHedefi));
    }
    const konum = oyuncu.konum;
    etkilesim.guncelle(konum, g);
    arazi.oyuncuKonumu(konum);
    arazi.guncelle(kamera.kamera);
    arayuz.guncelle(g);
    gorsel.guncelle(kamera.kamera);
    kuyruk.calistir(kademe.yuklemeButcesiMs);
    renderer.info.reset();
    gorsel.ciz(sahne, kamera.kamera);
    const kareMs = performance.now() - t0;

    // Etkinlik: girdi, oyuncu ya da kamera hareketi, bekleyen yükleme → seyreltme yok
    const hareket = sonOyuncu.distanceToSquared(oyuncu.nesne.position) > 1e-6 ||
      sonKamera.distanceToSquared(kamera.kamera.position) > 1e-6;
    if (hareket || g.ileri !== 0 || g.sag !== 0 || g.kameraDx !== 0 || g.kameraDy !== 0 || g.etkilesim || g.menu ||
      kuyruk.bekleyen > 0 || !arazi.bosta()) zamanlayici.etkinlik(simdi);
    sonOyuncu.copy(oyuncu.nesne.position);
    sonKamera.copy(kamera.kamera.position);

    if (dinamik) {
      const hedefFps = zamanlayici.hedefFps(simdi);
      if (dinamik.kare(simdi, araMs, 1000 / (hedefFps > 0 ? hedefFps : 60), kareMs)) {
        renderer.setPixelRatio(temelPikselOrani * dinamik.olcek);
      }
    }
    if (dinamik?.kademeDusur && !kademeOnerildi && kademeKaynagi === 'sezgi') {
      const alt = altKademe(kademe.ad);
      if (alt) oturumOnerisiYaz(alt);
      kademeOnerildi = true;
    }

    if (test) {
      const bilgi = renderer.info;
      kareKaydi.kareMs = kareMs;
      kareKaydi.cagri = bilgi.render.calls;
      kareKaydi.ucgen = bilgi.render.triangles;
      kareKaydi.doku = bilgi.memory.textures;
      kareKaydi.geometri = bilgi.memory.geometries;
      test.kaydet(kareKaydi);
    }
    kareSayisi++;
    if (!hazir && kareSayisi >= 3 && arazi.bosta()) {
      hazir = true;
      arayuz.yuklemeBitti();
      test?.durum('hazir');
    }
  }

  if (test) {
    // S0 işlevleri (anlamları değişmez)
    test.islevEkle('konum', () => ({ ...oyuncu.konum }));
    test.islevEkle('anlik', () => oyuncu.anlik());
    test.islevEkle('isinla', (e, n, h, yon) => {
      const ee = Number(e);
      const nn = Number(n);
      const hh = h === undefined || h === null ? (arazi.yukseklik(ee, nn) ?? oyuncu.konum.h) : Number(h);
      const p: UtmNokta = { e: ee, n: nn, h: hh };
      arazi.oyuncuKonumu(p);
      oyuncu.isinla(p, yon === undefined ? oyuncu.yon : Number(yon));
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

    // P1
    test.islevEkle('duraklat', (n) => {
      if (!duraklamaNedeniMi(n)) throw new Error(`duraklama nedeni: ${String(n)} (gizli | menu)`);
      dongu.duraklat(n);
      return dongu.durakli;
    });
    test.islevEkle('surdur', (n) => {
      if (!duraklamaNedeniMi(n)) throw new Error(`duraklama nedeni: ${String(n)} (gizli | menu)`);
      dongu.surdur(n);
      return dongu.durakli;
    });
    test.islevEkle('durakli', () => dongu.durakli);
    test.islevEkle('kademeKaynagi', () => kademeKaynagi);
    // Menüdeki kalite seçiminin yaptığı (P6'nın menüsü kademeKaydet'i çağırır)
    test.islevEkle('kaliteSec', (ad) => {
      if (ad !== null && !kademeAdiMi(ad)) throw new Error(`kademe: ${String(ad)}`);
      return kademeKaydet(ad);
    });
    test.islevEkle('baglamKaybet', () => {
      const uzanti = renderer.getContext().getExtension('WEBGL_lose_context');
      if (!uzanti) throw new Error('WEBGL_lose_context yok');
      uzanti.loseContext();
      return true;
    });
    test.islevEkle('kareHizi', () => zamanlayici.hedefFps(performance.now()));
    test.islevEkle('pikselOrani', () => renderer.getPixelRatio());
    test.islevEkle('kuyruk', () => ({ bekleyen: kuyruk.bekleyen, son: { ...kuyruk.son }, asim: kuyruk.asim }));
    test.islevEkle('olcumYolu', () => (yuruyus ? yuruyus.durum() : null));
    test.islevEkle('dokuDizisiDene', async (boy) => {
      // İki tek renkli katman: işçi çözümü, sıra ve dikey çevirme denetimi
      const n = Number(boy) || 64;
      const url = async (renk: string) => {
        const t = new OffscreenCanvas(n, n);
        const c = t.getContext('2d')!;
        c.fillStyle = renk;
        c.fillRect(0, 0, n, n);
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, n, n / 4); // üst çeyrek beyaz: çevirme sınanır
        return URL.createObjectURL(await t.convertToBlob({ type: 'image/png' }));
      };
      const urller = [await url('#ff0000'), await url('#0000ff')];
      const d = await b.varlik.dokuDizisi(urller, true, n);
      const veri = (d.image as { data: Uint8Array }).data;
      const katman = n * n * 4;
      const piksel = (k: number, x: number, y: number) => Array.from(veri.subarray(k * katman + (x + y * n) * 4, k * katman + (x + y * n) * 4 + 4));
      const sonuc = {
        derinlik: (d.image as { depth: number }).depth,
        boy: (d.image as { width: number }).width,
        // flipY: satır 0 görüntünün altı olmalı (renkli), son satır üstü (beyaz)
        k0alt: piksel(0, 1, 1), k0ust: piksel(0, 1, n - 2), k1alt: piksel(1, 1, 1),
      };
      b.varlik.birak((d.userData as { varlikAnahtari: string }).varlikAnahtari);
      for (const u of urller) URL.revokeObjectURL(u);
      return sonuc;
    });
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
