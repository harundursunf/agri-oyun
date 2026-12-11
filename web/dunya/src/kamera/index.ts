// P5. Takip kamerası (MIMARI.md §6.7).
//
// - Omuz arkasında kol 4 m, hedef ayaktan 1,6 m yukarıda, dikey FOV 60°, dikey açı −35°…+60°.
// - Bakış girdisi (g.kameraDx/Dy) doğrudan uygulanır; hedef takibi kritik sönümlü yayla yumuşar
//   (yatayda çevik, düşeyde basamak sıçramalarını yutar). Işınlama yumuşatılmaz.
// - Çarpışmada yaklaşma: hedeften kameraya üç ışın (merkez, sol, sağ; fizik.isin); engel yaklaşınca kol
//   hemen kısalır, kalkınca yavaşça açılır. Ayrıca kamera yukseklik() + 0,3 m'nin altına inmez.
// - Oyuncu ileri giderken ve 1,2 s elle bakılmadıysa kamera yavaşça hareket yönünün arkasına döner.
// - prefers-reduced-motion: yumuşatma azalır (yay 4 kat sert), kendiliğinden dönüş kapanır.
//
// yatayYon: kameranın baktığı yatay yön (ızgara kuzeyinden saat yönünde); oyuncu ileri tuşuyla bu yöne gider.

import { PerspectiveCamera, Vector3 } from 'three';
import { vektordenYon, yonuIndirge, yonVektoru } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu } from '../../../../ortak/sozlesme.ts';
import type { AraziSistemi, DunyaBaglami, FizikDunyasi, TakipKamerasi } from '../cekirdek/arayuzler.ts';
import { aciFarki } from '../oyuncu/hareket.ts';
import { engelliKol, KAMERA, kolGuncelle, kritikSonumlu, sinirla, zeminKolGuncelle } from './takip.ts';

export { KAMERA } from './takip.ts';

const DERECE = Math.PI / 180;
/** Yan ışınların hedeften yatay kayması (m): yakın plan kenarlarının duvara girmemesi için */
const YAN_ISIN = 0.22;

export function kameraKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): TakipKamerasi {
  const kamera = new PerspectiveCamera(KAMERA.fov, innerWidth / Math.max(innerHeight, 1), 0.2, 70_000);
  kamera.name = 'takip-kamerasi';
  let yatayYon = yonuIndirge(b.bolge.baslangic.yon);
  let dikey = KAMERA.ilkDikeyDerece * DERECE;
  let kol: number = KAMERA.kol;
  let kolHedef: number = KAMERA.kol;
  /** Kolun en uzun hâli; yalnız test kipinde kamera.ayarla ile kısaltılabilir (uzaklık testi yakın plan) */
  let kolUst: number = KAMERA.kol;
  let elleBakisSonrasi = 0;
  let ilk = true;
  let zeminFarki = Number.NaN;
  let otomatikDonus = true;

  const hareketAz = matchMedia('(prefers-reduced-motion: reduce)');
  let azaltilmis = hareketAz.matches;
  hareketAz.addEventListener('change', () => {
    azaltilmis = hareketAz.matches;
  });

  /** Yumuşatılmış hedef (yerel) ve hızı */
  const pivot = new Vector3();
  const pivotHiz = new Vector3();
  const istenen = new Vector3();
  const geri = new Vector3();
  const bas = new Vector3();
  const yan = new Vector3();

  b.orijin.kaydirmaDinle((fark) => {
    pivot.add(fark);
    kamera.position.add(fark);
  });

  /**
   * Merkez ışını ve iki yan ışın. Merkez ışını karakteri görmeyi belirler: neye çarparsa çarpsın kol anında kısalır
   * (yoksa bir tümsek karakterin bacaklarını örter, "araziye gömülmüş" görünür). Yan ışınlar yalnız kameranın
   * duvara sürtmemesi içindir: duvara çarparlarsa anında, zemine (tümsek) çarparlarsa yumuşak kısalır (dönerken
   * zıplama olmasın).
   */
  const engelSonucu = { mesafe: 0, zemin: false };
  function engel(): typeof engelSonucu | null {
    let bulundu = false;
    const ust = kolUst + KAMERA.engelPayi;
    for (const k of [0, -1, 1]) {
      bas.copy(pivot).addScaledVector(yan, k * YAN_ISIN);
      const v = fizik.isin(bas, geri, ust);
      if (v && (!bulundu || v.mesafe < engelSonucu.mesafe)) {
        engelSonucu.mesafe = v.mesafe;
        engelSonucu.zemin = k !== 0 && v.normal.y > KAMERA.zeminNormalY;
        bulundu = true;
      }
    }
    return bulundu ? engelSonucu : null;
  }

  const sistem: TakipKamerasi = {
    kamera,
    get yatayYon() {
      return yatayYon;
    },

    guncelle(oyuncuAyak: Readonly<Vector3>, g: Readonly<GirdiDurumu>, dt: number) {
      // 1) Bakış girdisi
      const elle = g.kameraDx !== 0 || g.kameraDy !== 0;
      yatayYon = yonuIndirge(yatayYon + g.kameraDx);
      dikey = sinirla(dikey + g.kameraDy, KAMERA.enAltDerece * DERECE, KAMERA.enUstDerece * DERECE);
      elleBakisSonrasi = elle ? 0 : elleBakisSonrasi + dt;

      // 2) Hedef takibi
      istenen.copy(oyuncuAyak);
      istenen.y += KAMERA.hedefYuksekligi;
      if (ilk || pivot.distanceTo(istenen) > KAMERA.isinlamaEsigi) {
        pivot.copy(istenen);
        pivotHiz.set(0, 0, 0);
        ilk = false;
      } else if (dt > 0) {
        const kat = azaltilmis ? KAMERA.azaltilmisKat : 1;
        const wy = KAMERA.yatayOmega * kat;
        const wd = KAMERA.duseyOmega * kat;
        [pivot.x, pivotHiz.x] = kritikSonumlu(pivot.x, pivotHiz.x, istenen.x, wy, dt);
        [pivot.z, pivotHiz.z] = kritikSonumlu(pivot.z, pivotHiz.z, istenen.z, wy, dt);
        [pivot.y, pivotHiz.y] = kritikSonumlu(pivot.y, pivotHiz.y, istenen.y, wd, dt);
      }

      // 3) Kendiliğinden arkaya dönüş: ileri giderken, elle bakılmıyorken
      const yatayHiz = Math.hypot(pivotHiz.x, pivotHiz.z);
      if (otomatikDonus && !azaltilmis && dt > 0 && g.ileri > 0.3 && yatayHiz > 1 && elleBakisSonrasi > KAMERA.otoBekleme) {
        const fark = aciFarki(vektordenYon(pivotHiz.x, pivotHiz.z), yatayYon);
        if (Math.abs(fark) < Math.PI / 3) {
          const azami = KAMERA.otoHiz * Math.min(1, yatayHiz / 6) * dt;
          yatayYon = yonuIndirge(yatayYon + sinirla(fark, -azami, azami));
        }
      }

      // 4) Kol ve çarpışma
      const ileri = yonVektoru(yatayYon);
      const c = Math.cos(dikey);
      geri.set(-ileri.x * c, Math.sin(dikey), -ileri.z * c);
      yan.set(-ileri.z, 0, ileri.x); // yatay, sağa
      // Duvara çarpınca kol anında kısalır (kamera duvarın içine girmez); zemine çarpınca yumuşak (zıplamasın)
      const e = engel();
      kolHedef = engelliKol(e ? e.mesafe : null, kolUst);
      if (dt <= 0) kol = Math.min(kol, kolHedef);
      else kol = e?.zemin ? zeminKolGuncelle(kol, kolHedef, dt) : kolGuncelle(kol, kolHedef, dt);
      kamera.position.copy(pivot).addScaledVector(geri, kol);

      // 5) Zemin payı: yukseklik() + 0,3 m
      const o = b.orijin.orijin;
      const zemin = arazi.yukseklik(o.e + kamera.position.x, o.n - kamera.position.z);
      if (zemin !== null) {
        const enAz = zemin + KAMERA.zeminPayi - o.h;
        if (kamera.position.y < enAz) kamera.position.y = enAz;
        zeminFarki = kamera.position.y - (zemin - o.h);
      } else {
        zeminFarki = Number.NaN;
      }
      kamera.lookAt(pivot);
    },
  };

  if (b.test) {
    b.test.islevEkle('kamera.durum', () => {
      const o = b.orijin.orijin;
      return {
        konum: b.orijin.utmye(kamera.position),
        hedef: b.orijin.utmye(pivot),
        yatayYon,
        dikeyDerece: dikey / DERECE,
        kol,
        kolHedef,
        zeminFarki,
        zemin: arazi.yukseklik(o.e + kamera.position.x, o.n - kamera.position.z),
        azaltilmisHareket: azaltilmis,
        otomatikDonus,
      };
    });
    /**
     * Sabit bakış (görüntü testleri): yatay yön (radyan), dikey açı (derece), isteğe bağlı kol (m, en çok 4);
     * kendiliğinden dönüş kapanır
     */
    b.test.islevEkle('kamera.ayarla', (yon, dikeyDerece, kolM) => {
      if (kolM !== undefined && kolM !== null) {
        kolUst = sinirla(Number(kolM), KAMERA.enKisaKol, KAMERA.kol);
        kol = Math.min(kol, kolUst);
      }
      if (yon !== undefined && yon !== null) yatayYon = yonuIndirge(Number(yon));
      if (dikeyDerece !== undefined && dikeyDerece !== null) {
        dikey = sinirla(Number(dikeyDerece) * DERECE, KAMERA.enAltDerece * DERECE, KAMERA.enUstDerece * DERECE);
      }
      otomatikDonus = false;
      return { yatayYon, dikeyDerece: dikey / DERECE, kolUst };
    });
  }

  return sistem;
}
