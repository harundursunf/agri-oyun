// Yaya kontrolcüsü (MIMARI.md §6.7, Kontrolcu tur 'yaya'). Saf hareket modeli: three Vector3 dışında
// tarayıcıya bağlı değil; Node testleri gerçek Rapier ile aynı kodu çalıştırır.
//
// His:
//   - Hız bir hedefe ivmeyle yaklaşır (hızlanma IVME, yavaşlama FREN); anında tam hıza çıkılmaz.
//   - Karakter yüzü dönük olduğu yöne yürür (yan kayma yok, ayak kayması azalır); girdi yönüne sınırlı açısal
//     hızla döner: yavaşken çevik, hızlıyken geniş. Keskin dönüşte (> 34°) hedef hız düşer, dönüş bitince açılır.
//   - Önü kapalıysa (duvar, dik yamaç) istenen hız gerçek hıza iner: koşu "duvara yaslanıp" birikmez.
//   - Yerçekimi elle uygulanır (KCC uygulamaz [belge]); 0,15 s'den uzun yerden kesilip düşerken 'havada'.
//
// Konumlar yereldir; `ayak` karakterin ayak noktasıdır (kapsül altı − KCC ofseti).

import { Vector3 } from 'three';
import { vektordenYon, yonuIndirge, yonVektoru } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { HareketKlibi, KarakterGovdesi, KayanOrijin, Kontrolcu, OyuncuAnlik } from '../cekirdek/arayuzler.ts';

/** Kapsül (MIMARI.md §6.7) */
export const KAPSUL = { yaricap: 0.3, yarimBoy: 0.6 } as const;
/** Hızlar (m/s) [oyun ayarı, MIMARI.md §6.7] */
export const HIZ = { yuru: 1.4, kos: 3.5, hizliKos: 6 } as const;

/** Hareket hissi [oyun ayarı] */
export const HAREKET = {
  /** Hızlanma (m/s²): yürüyüşe 0,16 s, koşuya 0,39 s, hızlı koşuya 0,67 s */
  ivme: 9,
  /** Yavaşlama (m/s²) */
  fren: 16,
  /** Dönüş hızı (rad/s): durağanken ve hızlı koşuda */
  donusDuragan: 14,
  donusHizli: 6.5,
  /** Bu açıdan (rad) büyük dönüşte hedef hız düşer */
  keskinDonus: 0.6,
  /** Keskin dönüşte hedef hızın en düşük oranı (180°) */
  keskinDonusOrani: 0.15,
  yercekimi: 9.81,
  /** Düşerken bu süreden sonra 'havada' (s); basamak inişlerinde titremeyi önler */
  havadaSure: 0.15,
  /** Girdi ölü bölgesi */
  oluBolge: 0.02,
} as const;

/** Yer ile kapsül merkezi arasındaki düşey uzaklık: yarım boy + yarıçap + KCC ofseti (0,01) */
export const AYAK_MERKEZ = KAPSUL.yarimBoy + KAPSUL.yaricap + 0.01;

/** (−π, π] aralığında a − b */
export function aciFarki(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Yatay hıza göre hareket durumu (animasyon ve OyuncuAnlik için) */
export function hizdanDurum(yatayHiz: number): HareketKlibi {
  if (yatayHiz < 0.1) return 'bekle';
  if (yatayHiz < (HIZ.yuru + HIZ.kos) / 2) return 'yuru';
  if (yatayHiz < (HIZ.kos + HIZ.hizliKos) / 2) return 'kos';
  return 'hizli_kos';
}

export interface YayaKontrolcu extends Kontrolcu {
  /** Son sabit adımdaki ayak noktası (yerel) */
  readonly ayak: Vector3;
  /** Bir önceki sabit adımdaki ayak noktası (ara değerleme için) */
  readonly oncekiAyak: Vector3;
  readonly yon: number;
  readonly oncekiYon: number;
  /** Son adımda gerçekleşen yatay hız (m/s) */
  readonly yatayHiz: number;
  /** Kontrolcünün istediği yatay hız (m/s) */
  readonly istenenHiz: number;
  readonly yerde: boolean;
  readonly durum: HareketKlibi | 'havada';
}

export function yayaKontrolcuKur(govde: KarakterGovdesi, orijin: KayanOrijin): YayaKontrolcu {
  const ayak = new Vector3();
  const oncekiAyak = new Vector3();
  const merkezFarki = new Vector3(0, AYAK_MERKEZ, 0);
  const istenen = new Vector3();
  const gecici = new Vector3();
  const gercekHiz = new Vector3();
  let yon = 0;
  let oncekiYon = 0;
  let hiz = 0;
  let dusey = 0;
  let yatayHiz = 0;
  let yerde = true;
  let kesikSure = 0;
  let durum: HareketKlibi | 'havada' = 'bekle';

  orijin.kaydirmaDinle((fark) => {
    ayak.add(fark);
    oncekiAyak.add(fark);
  });

  const k: YayaKontrolcu = {
    tur: 'yaya',
    ayak,
    oncekiAyak,
    get yon() {
      return yon;
    },
    get oncekiYon() {
      return oncekiYon;
    },
    get yatayHiz() {
      return yatayHiz;
    },
    get istenenHiz() {
      return hiz;
    },
    get yerde() {
      return yerde;
    },
    get durum() {
      return durum;
    },

    sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number) {
      oncekiAyak.copy(ayak);
      oncekiYon = yon;

      // Girdi: kameranın yatay yönüne göre
      const buyukluk = Math.min(1, Math.hypot(g.ileri, g.sag));
      let hedefHiz = 0;
      if (buyukluk > HAREKET.oluBolge) {
        const ileri = yonVektoru(kameraYonu);
        const sag = yonVektoru(kameraYonu + Math.PI / 2);
        const hedefYon = vektordenYon(ileri.x * g.ileri + sag.x * g.sag, ileri.z * g.ileri + sag.z * g.sag);
        const fark = aciFarki(hedefYon, yon);
        const t = Math.min(1, hiz / HIZ.hizliKos);
        const donus = (HAREKET.donusDuragan + (HAREKET.donusHizli - HAREKET.donusDuragan) * t) * dt;
        yon = yonuIndirge(yon + Math.max(-donus, Math.min(donus, fark)));
        const kalan = Math.abs(aciFarki(hedefYon, yon));
        const keskinlik = kalan <= HAREKET.keskinDonus
          ? 1
          : 1 - (1 - HAREKET.keskinDonusOrani) * ((kalan - HAREKET.keskinDonus) / (Math.PI - HAREKET.keskinDonus));
        const yuruyus = g.hizliKos ? HIZ.hizliKos : g.kos ? HIZ.kos : HIZ.yuru;
        hedefHiz = yuruyus * buyukluk * keskinlik;
      }
      hiz = hedefHiz > hiz ? Math.min(hedefHiz, hiz + HAREKET.ivme * dt) : Math.max(hedefHiz, hiz - HAREKET.fren * dt);

      // Yerçekimi elle (KCC uygulamaz)
      dusey -= HAREKET.yercekimi * dt;
      const v = yonVektoru(yon);
      istenen.set(v.x * hiz * dt, dusey * dt, v.z * hiz * dt);
      const sonuc = govde.hareketEt(istenen, dt);
      ayak.copy(govde.konum).sub(merkezFarki);

      gercekHiz.subVectors(ayak, oncekiAyak).divideScalar(dt);
      yatayHiz = Math.hypot(gercekHiz.x, gercekHiz.z);
      yerde = sonuc.yerde;
      if (yerde) {
        dusey = 0;
        kesikSure = 0;
      } else {
        kesikSure += dt;
      }
      // Önü kapalı: istenen hız gerçekleşene iner. KCC eğimde hareketi yüzeye izdüşürür (yatay ilerleme
      // ≈ cos²θ: 30°'de %75, 45°'de %50); eşik %35 olduğundan tırmanılabilir eğim engel sayılmaz.
      if (hiz > 0.5 && yatayHiz < 0.35 * hiz) hiz = Math.max(yatayHiz, hiz - HAREKET.fren * dt);

      durum = kesikSure > HAREKET.havadaSure && gercekHiz.y < -1 ? 'havada' : hizdanDurum(yatayHiz);
    },

    anlik(): OyuncuAnlik {
      return { konum: orijin.utmye(ayak), hiz: [gercekHiz.x, gercekHiz.y, gercekHiz.z], yon, durum };
    },

    isinla(p: Readonly<UtmNokta>, yeniYon: number) {
      orijin.yerele(p, gecici).add(merkezFarki);
      govde.isinla(gecici);
      ayak.copy(govde.konum).sub(merkezFarki);
      oncekiAyak.copy(ayak);
      gercekHiz.set(0, 0, 0);
      hiz = 0;
      dusey = 0;
      yatayHiz = 0;
      kesikSure = 0;
      yerde = true;
      durum = 'bekle';
      yon = yonuIndirge(yeniYon);
      oncekiYon = yon;
    },
  };
  return k;
}
