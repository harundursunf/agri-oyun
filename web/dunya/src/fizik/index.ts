// P5. Fizik dünyası (MIMARI.md §6.7).
//
// `hazir` ANLAMI (sözleşmedeki "dinamik import + init" yorumundan farklı; sozlesme isteği yapıldı):
//   "fizik kullanılabilir" demektir ve hemen çözülür. Bütün yöntemler (adim, araziEkle, yapiEkle, isin,
//   karakterKur) Rapier'den önce de çalışır. ana.ts (S0 ve P1) `await fizik.hazir`'dan sonra oyuncuyu kurup
//   kare döngüsünü başlatır; hazir Rapier'i bekleseydi döngü Rapier gelene dek durur ve Rapier ilk
//   data-durum="hazir"dan ÖNCE yüklenirdi (P5 kabulü ve §6.7 tersini ister). Rapier'in durumu:
//   fizikEki(f).rapierHazir, fizikEki(f).rapierBekle().
//
// İki kip:
//   1) Yedek (açılıştan Rapier yüklenene dek): karakter, arazinin çarpışma parçalarının üçgenlerine
//      kenetlenir (yedek.ts). Işın da bu üçgenlere atılır.
//   2) Rapier: @dimforge/rapier3d-compat 0.21.0 ilk görüntü hazır olduktan SONRA dinamik import ile yüklenir
//      (≈1,2 MB br). Tetiği oyuncu modülü verir (fizikEki(f).rapierBaslat()): en az 3 kare çizilmiş, arazi
//      boşta ve test kipinde <html data-durum="hazir">. Yüklenince yükseklik alanları, yapı şekilleri ve KCC
//      kurulur; karakterler kaldıkları yerden Rapier'e geçer.
//
// Yükseklik alanı ekleme kare bütçesine yayılır (b.kuyruk). Karakterin altındaki parça henüz eklenmemişse
// o adımda hemen eklenir (karakter boşluğa düşmez). Kayan orijin bütün gövdelere fark ekler (rapierDunya.ts).
//
// Karakter konumu kapsülün merkezidir (yerel).

import { Vector3 } from 'three';
import type { CarpismaParcasi, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { CarpismaSekli, DunyaBaglami, FizikDunyasi, KarakterGovdesi } from '../cekirdek/arayuzler.ts';
import { KCC, rapierDunyasiKur, type IsinSonucu, type RapierDunyasi, type RapierKarakter } from './rapierDunya.ts';
import { yedekIsin, yedekZemin } from './yedek.ts';
import { parcaIcinde } from './yukseklikAlani.ts';

export { KCC } from './rapierDunya.ts';

/** Sözleşmenin dışında kalan, yalnız P5 modüllerinin kullandığı ek denetim. */
export interface FizikEki {
  readonly rapierHazir: boolean;
  readonly rapierYukleniyor: boolean;
  /** Rapier'i yükler ve dünyayı kurar; ikinci çağrı aynı sözü döner. */
  rapierBaslat(): Promise<void>;
  /** Rapier kurulunca çözülür; yüklemeyi BAŞLATMAZ (başlatan oyuncu modülüdür) */
  rapierBekle(): Promise<void>;
  /** Test kipinde fizik.adim süreleri (ms) */
  readonly adimOlcumu: { toplamMs: number; adet: number; enCokMs: number };
  olcumuSifirla(): void;
  durum(): Record<string, unknown>;
}

const ekler = new WeakMap<FizikDunyasi, FizikEki>();
export function fizikEki(f: FizikDunyasi): FizikEki | null {
  return ekler.get(f) ?? null;
}

interface Govde extends KarakterGovdesi {
  readonly konum: Vector3;
  readonly yaricap: number;
  readonly yarimBoy: number;
  rapier: RapierKarakter | null;
}

export function fizikKur(b: DunyaBaglami): FizikDunyasi {
  const parcalar = new Map<string, CarpismaParcasi>();
  /** Rapier'e eklenmiş parçalar (kimlik denetimi için) */
  const eklenen = new Map<string, CarpismaParcasi>();
  const yapilar = new Map<string, { sekiller: CarpismaSekli[]; konum: UtmNokta; yon: number }>();
  const govdeler: Govde[] = [];
  let rd: RapierDunyasi | null = null;
  let yukleme: Promise<void> | null = null;
  let rapierCoz: () => void = () => {};
  const rapierSozu = new Promise<void>((coz) => {
    rapierCoz = coz;
  });
  let yuklemeMs = Number.NaN;
  let yuklemeBasi = Number.NaN;
  const olcum = { toplamMs: 0, adet: 0, enCokMs: 0 };
  const yedekSonuc: IsinSonucu = { mesafe: 0, nokta: new Vector3(), normal: new Vector3() };

  b.orijin.kaydirmaDinle((fark) => {
    if (rd) rd.kaydir(fark); // Rapier'deki karakterler de burada kayar
    for (const g of govdeler) if (!g.rapier) g.konum.add(fark);
  });

  const zemin = (x: number, z: number) => yedekZemin(parcalar.values(), b.orijin.orijin, x, z);

  function rapiereEkle(p: CarpismaParcasi): void {
    if (!rd) return;
    rd.araziEkle(p);
    eklenen.set(p.anahtar, p);
  }

  function kuyrugaEkle(p: CarpismaParcasi): void {
    b.kuyruk.ekle(() => {
      // Bu arada çıkarıldıysa ya da yenisi geldiyse eklenmez
      if (!rd || parcalar.get(p.anahtar) !== p || eklenen.get(p.anahtar) === p) return;
      rapiereEkle(p);
    }, 1);
  }

  /** Karakterin altındaki parça Rapier'de yoksa hemen ekler; altında hiç veri yoksa false. */
  function altindakiArazi(g: Govde): boolean {
    if (!rd) return false;
    const o = b.orijin.orijin;
    const e = o.e + g.konum.x;
    const n = o.n - g.konum.z;
    if (rd.araziBul(e, n) !== null) return true;
    for (const p of parcalar.values()) {
      if (parcaIcinde(p, e, n)) {
        rapiereEkle(p);
        rd.sorgulariGuncelle();
        return true;
      }
    }
    return false;
  }

  function rapierBaslat(): Promise<void> {
    if (yukleme) return yukleme;
    yuklemeBasi = performance.now();
    yukleme = (async () => {
      const modul = await import('@dimforge/rapier3d-compat');
      const R = modul.default;
      await R.init();
      const dunya = rapierDunyasiKur(R, b.orijin);
      rd = dunya;
      // Karakterlerin altındaki parçalar hemen, diğerleri kare bütçesiyle
      for (const g of govdeler) {
        const o = b.orijin.orijin;
        const e = o.e + g.konum.x;
        const n = o.n - g.konum.z;
        for (const p of parcalar.values()) if (parcaIcinde(p, e, n) && eklenen.get(p.anahtar) !== p) rapiereEkle(p);
      }
      for (const p of parcalar.values()) if (eklenen.get(p.anahtar) !== p) kuyrugaEkle(p);
      for (const [id, y] of yapilar) dunya.yapiEkle(id, y.sekiller, y.konum, y.yon);
      dunya.sorgulariGuncelle();
      for (const g of govdeler) g.rapier = dunya.karakterKur(g.yaricap, g.yarimBoy, g.konum);
      yuklemeMs = performance.now() - yuklemeBasi;
      rapierCoz();
    })();
    return yukleme;
  }

  const fizik: FizikDunyasi = {
    /** Fizik kullanılabilir (yedek kip); Rapier'i beklemez. Bkz. dosya başı. */
    hazir: Promise.resolve(),

    adim(dt) {
      if (!rd) return;
      if (b.test) {
        const t0 = performance.now();
        rd.adim(dt);
        const s = performance.now() - t0;
        olcum.toplamMs += s;
        olcum.adet++;
        if (s > olcum.enCokMs) olcum.enCokMs = s;
      } else {
        rd.adim(dt);
      }
    },

    araziEkle(p) {
      parcalar.set(p.anahtar, p);
      if (rd && eklenen.get(p.anahtar) !== p) kuyrugaEkle(p);
    },
    araziCikar(anahtar) {
      parcalar.delete(anahtar);
      eklenen.delete(anahtar);
      rd?.araziCikar(anahtar);
    },

    yapiEkle(id, sekiller, konum, yon) {
      yapilar.set(id, { sekiller: [...sekiller], konum: { ...konum }, yon });
      rd?.yapiEkle(id, sekiller, konum, yon);
    },
    yapiCikar(id) {
      yapilar.delete(id);
      rd?.yapiCikar(id);
    },

    isin(bas, yon, enCok) {
      if (rd) return rd.isin(bas, yon, enCok);
      const v = yedekIsin(zemin, bas, yon, enCok);
      if (!v) return null;
      yedekSonuc.mesafe = v.mesafe;
      yedekSonuc.nokta.set(v.nokta.x, v.nokta.y, v.nokta.z);
      yedekSonuc.normal.set(v.normal.x, v.normal.y, v.normal.z);
      return yedekSonuc;
    },

    karakterKur(yaricap, yarimBoy): KarakterGovdesi {
      const konum = new Vector3();
      const altUzaklik = yarimBoy + yaricap + KCC.ofset;
      const g: Govde = {
        konum,
        yaricap,
        yarimBoy,
        rapier: null,
        hareketEt(istenen) {
          if (g.rapier && altindakiArazi(g)) return g.rapier.hareketEt(istenen);
          // Yedek kip ya da altında veri yok: yatay hareket, zemine kenetlenme
          konum.x += istenen.x;
          konum.z += istenen.z;
          const h = zemin(konum.x, konum.z);
          if (h !== null) konum.y = h + altUzaklik;
          g.rapier?.esitle();
          return { yerde: true };
        },
        isinla(yerel) {
          konum.copy(yerel);
          if (g.rapier) {
            altindakiArazi(g);
            g.rapier.esitle();
          } else {
            const h = zemin(konum.x, konum.z);
            if (h !== null && konum.y < h + altUzaklik) konum.y = h + altUzaklik;
          }
        },
      };
      if (rd) g.rapier = rd.karakterKur(yaricap, yarimBoy, konum);
      govdeler.push(g);
      return g;
    },
  };

  const ek: FizikEki = {
    get rapierHazir() {
      return rd !== null;
    },
    get rapierYukleniyor() {
      return yukleme !== null && rd === null;
    },
    rapierBaslat,
    rapierBekle: () => rapierSozu,
    adimOlcumu: olcum,
    olcumuSifirla() {
      olcum.toplamMs = 0;
      olcum.adet = 0;
      olcum.enCokMs = 0;
    },
    durum() {
      return {
        kip: rd ? 'rapier' : 'yedek',
        yuklemeBasladiMs: Number.isNaN(yuklemeBasi) ? null : Math.round(yuklemeBasi),
        yuklemeMs: Number.isNaN(yuklemeMs) ? null : Math.round(yuklemeMs),
        parca: parcalar.size,
        rapierdekiParca: rd?.araziSayisi ?? 0,
        yapi: yapilar.size,
        govde: govdeler.length,
        adim: { ...olcum, ortalamaMs: olcum.adet ? olcum.toplamMs / olcum.adet : null },
      };
    },
  };
  ekler.set(fizik, ek);

  b.test?.islevEkle('fizik.durum', () => ek.durum());
  return fizik;
}
