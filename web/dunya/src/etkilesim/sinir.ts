// Oynanabilir sınır (MIMARI.md §6.8). P6.
//
// Oyuncu bolge.oynanabilir çokgeninin kenarına yaklaşınca yavaşlatılır ve "Oynanabilir alanın sınırı" yazısı
// çıkar; dışarı adım atılamaz. Görünmez duvar (çarpışma) yok: süzgeç hareket GİRDİSİNİ (ileri, sağ) ölçekler.
//
// Neden girdi: etkileşim modülü oyuncuya ve kameraya erişmez (arayuzler.ts); elinde girdi sistemi ve her
// karenin oyuncu konumu var. Girdinin dünyadaki yönü kamera yönüne bağlıdır (oyuncu "ileri"de kameranın
// baktığı yöne gider: yön = kamera + atan2(sağ, ileri), P5 ve S0 aynı). Süzgeç kamera yönünü TAHMİN eder:
//   - başlangıçta bolge.baslangic.yon (iki kamera da oradan başlar),
//   - her kare + g.kameraDx (elle bakış; kamera da tam bunu ekler),
//   - oyuncu girdiyle ve DÖNMEDEN yürürken (iki ardışık hareketli karede yön aynı) gözlenen yönden düzeltilir:
//     kamera = hareket yönü − girdi açısı. P5 kamerasının kendiliğinden dönüşü de böylece izlenir.
//
// Karar (uzaklık d < yavaslamaM iken):
//   - cosT: girdinin TAHMİNİ yönünün dışarı bileşeni; cosG: son karede GÖZLENEN hareketin dışarı bileşeni
//     (yalnız hareket varsa). c = en büyüğü.
//   - c ≤ 0 (içeri ya da boyuna): dokunulmaz.
//   - d ≤ durmaM ve (cosT ya da cosG) eşiği aşarsa: girdi bu kare sıfırlanır. Eşik sınıra yaklaştıkça 0,2'den
//     0'a iner: sınır boyunca hafif dışarı kayan oyuncu da geçemez. Tahmin doğruysa engel kalıcıdır (her kare
//     aynı sonuç); tahmin yanlışsa gözlem engeller ve iki hareketli karede tahmin düzelir.
//   - aksi hâlde girdi 1 − c·(1 − k) ile ölçeklenir; k uzaklıkla 1'den tabanOran'a iner.
// P5 karakteri yüzünü girdiye doğru döndürerek yürür: sınırda geri dönerken ilk karelerde hâlâ dışarı
// kayar. Gözlem o kareyi durdurur, sonraki kare (tahmin içeri) dönüşe izin verir; dönüş biraz yavaşlar ama
// kilitlenme olmaz [benzetim: etkilesim.test.ts].
//
// Saf kod: three ve DOM kullanmaz.

import type { GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import { sinirUzakligi, type Cokgen, type SinirNoktasi } from './cokgen.ts';

export interface SinirAyari {
  /** Bu uzaklıktan (m) içeride yavaşlama başlar */
  yavaslamaM: number;
  /** Bu uzaklıkta (m) dışarı hareket durur */
  durmaM: number;
  /** Bu uzaklıkta (m) sınır yazısı görünür */
  yaziM: number;
  /** Durmadan hemen önceki en düşük girdi oranı (sonsuz yaklaşmayı önler) */
  tabanOran: number;
  /** Bir karede bundan uzun yer değiştirme ışınlama sayılır (m) */
  isinlamaM: number;
}

/** [oyun ayarı] Hızlı koşuda (6 m/s) durma mesafesi ≈ 1,5² / (2·16) ≈ 0,07 m, durmaM'nin çok altında */
export const SINIR: SinirAyari = { yavaslamaM: 15, durmaM: 3, yaziM: 25, tabanOran: 0.25, isinlamaM: 5 };

/** Dönmeden yürüme: iki hareketli kare arasındaki yön farkı bundan küçük (rad) */
const DUZ_YURUYUS = 0.01;

export interface SinirSuzgeci {
  /** Her kare oyuncunun konumuyla (etkilesim.guncelle) */
  konum(p: Readonly<UtmNokta>): void;
  /** Girdiyi yerinde süzer (ileri, sag); girdi.oku()'dan hemen sonra, karede bir kez */
  suz(g: GirdiDurumu): void;
  /** Sınır yazısı görünsün mü */
  readonly uyari: boolean;
  /** Sınıra işaretli uzaklık (m; içeride +) */
  readonly mesafe: number;
  /** Son karede girdi sıfırlandı mı */
  readonly engelli: boolean;
  /** Kamera yönü tahmini (rad; test ve tanı) */
  readonly kameraTahmini: number;
}

/** (−π, π] aralığında a − b */
function aciFarki(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

export function sinirSuzgeciKur(cokgen: Cokgen, ilkKameraYonu = 0, ayar: SinirAyari = SINIR): SinirSuzgeci {
  const s: SinirNoktasi = { mesafe: Number.POSITIVE_INFINITY, disE: 0, disN: 0 };
  let sonE = Number.NaN;
  let sonN = Number.NaN;
  let kamera = ilkKameraYonu;
  /** Son karede hareket var mı ve yönü */
  let hareketli = false;
  let hareketYonu = 0;
  /** Son hareketli karenin yönü (dönüş denetimi; ışınlamada sıfırlanır) */
  let oncekiHareketYonu = Number.NaN;
  /** Bu karenin (süzülmüş, sıfır değilse) girdi açısı; konum() aynı karenin yer değiştirmesiyle eşler */
  let girdiAcisi = Number.NaN;
  let engelli = false;

  return {
    konum(p) {
      const de = p.e - sonE;
      const dn = p.n - sonN;
      const l = Math.hypot(de, dn);
      sonE = p.e;
      sonN = p.n;
      if (l > 1e-4 && l < ayar.isinlamaM) {
        hareketYonu = Math.atan2(de, dn);
        hareketli = true;
        // Girdiyle ve dönmeden yürüyor: kamera = hareket yönü − girdi açısı
        if (!Number.isNaN(girdiAcisi) && !Number.isNaN(oncekiHareketYonu) &&
          Math.abs(aciFarki(hareketYonu, oncekiHareketYonu)) < DUZ_YURUYUS) {
          kamera = hareketYonu - girdiAcisi;
        }
        oncekiHareketYonu = hareketYonu;
      } else {
        hareketli = false;
        if (!(l <= 1e-4)) oncekiHareketYonu = Number.NaN; // ilk kare ya da ışınlama
      }
      sinirUzakligi(cokgen, p.e, p.n, s);
    },
    suz(g) {
      engelli = false;
      kamera += g.kameraDx;
      const ileri = g.ileri;
      const sag = g.sag;
      const girdiVar = Math.abs(ileri) > 1e-6 || Math.abs(sag) > 1e-6;
      const aci = girdiVar ? Math.atan2(sag, ileri) : Number.NaN;
      girdiAcisi = aci;
      if (!girdiVar || s.mesafe >= ayar.yavaslamaM) return;

      const yon = kamera + aci;
      const cosT = Math.sin(yon) * s.disE + Math.cos(yon) * s.disN;
      const cosG = hareketli ? Math.sin(hareketYonu) * s.disE + Math.cos(hareketYonu) * s.disN : Number.NEGATIVE_INFINITY;
      const c = Math.max(cosT, cosG);
      if (c <= 0) return;
      if (s.mesafe <= ayar.durmaM) {
        const esik = (0.2 * Math.max(0, s.mesafe)) / ayar.durmaM;
        if (cosT > esik || cosG > esik) {
          g.ileri = 0;
          g.sag = 0;
          girdiAcisi = Number.NaN;
          engelli = true;
          return;
        }
      }
      const oran = (s.mesafe - ayar.durmaM) / (ayar.yavaslamaM - ayar.durmaM);
      const k = ayar.tabanOran + (1 - ayar.tabanOran) * Math.min(1, Math.max(0, oran));
      const olcek = 1 - Math.min(1, c) * (1 - k);
      g.ileri = ileri * olcek;
      g.sag = sag * olcek;
    },
    get uyari() {
      return s.mesafe < ayar.yaziM;
    },
    get mesafe() {
      return s.mesafe;
    },
    get engelli() {
      return engelli;
    },
    get kameraTahmini() {
      return kamera;
    },
  };
}
