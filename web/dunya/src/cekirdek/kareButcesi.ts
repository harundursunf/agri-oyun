// Kare bütçeli iş kuyruğu (MIMARI.md §6.2). P1.
//
// Geometri kurma, initTexture, yükseklik alanı ekleme gibi işler kareye yayılır; kuyruk her karede
// kademenin yuklemeButcesiMs'i kadar çalışır.
// - Yüksek öncelik önce; aynı öncelikte ekleme sırası (FIFO).
// - Bir sonraki iş, şimdiye dek geçen süre + tahmini iş süresi bütçeyi aşacaksa başlatılmaz. Tahmin, son
//   işlerin süresinin üstel ortalaması ile son işin süresinin büyüğüdür.
// - İlerleme güvencesi: kuyruk boş değilse her karede EN AZ bir iş çalışır. Tek başına bütçeden uzun bir
//   iş o karede bütçeyi aşar; bu bilinçli (yoksa kuyruk sonsuza dek tıkanırdı).
// - Sınır: işin süresi önceden bilinmez (sözleşmedeki ekle(f, oncelik) tahmin almaz), tahmin geçmişten gelir.
//   Kısa işlerin ardından gelen uzun bir iş de başlatılır ve kareyi aşar (örn. 0,5 + 3 ms, bütçe 2 ms → 3,5 ms).
// - `asim`: bütçenin aşıldığı HER kareyi sayar (tek uzun iş de, kısa + uzun iş de).
// - Saat dışarıdan verilebilir (testler sahte saat kullanır).
// - Hata veren iş konsola yazılır, kuyruk sürer.

import type { KareButcesi } from './arayuzler.ts';

interface Is { f: () => void; oncelik: number; sira: number }

export interface KareButcesiDurumu extends KareButcesi {
  readonly bekleyen: number;
  /** Son calistir çağrısında çalışan iş sayısı ve geçen süre (ms) */
  readonly son: { readonly is: number; readonly ms: number };
  /** Bütçenin aşıldığı kare sayısı (kaç işle aşıldığına bakılmaz) */
  readonly asim: number;
}

/** Üstel ortalama katsayısı */
const ALFA = 0.25;

export function kareButcesiKur(saat: () => number = () => performance.now()): KareButcesiDurumu {
  const isler: Is[] = [];
  let sira = 0;
  let ortalama = 0;
  let asim = 0;
  const son = { is: 0, ms: 0 };

  /** Önceliğe göre ikili arama ile yer: büyük öncelik önde, eşitlikte eski önde */
  function yerBul(oncelik: number): number {
    let a = 0;
    let b = isler.length;
    while (a < b) {
      const m = (a + b) >>> 1;
      if (isler[m].oncelik >= oncelik) a = m + 1;
      else b = m;
    }
    return a;
  }

  return {
    ekle(f, oncelik = 0) {
      isler.splice(yerBul(oncelik), 0, { f, oncelik, sira: sira++ });
    },

    calistir(butceMs) {
      son.is = 0;
      son.ms = 0;
      if (isler.length === 0) return;
      const bas = saat();
      let sonIsMs = 0;
      while (isler.length > 0) {
        if (son.is > 0) {
          const gecen = saat() - bas;
          const tahmin = Math.max(ortalama, sonIsMs);
          if (gecen + tahmin > butceMs + 1e-6) break; // kayan nokta payı
        }
        const is = isler.shift()!;
        const t0 = saat();
        try {
          is.f();
        } catch (h) {
          // Bir iş hatası kuyruğu ve döngüyü durdurmasın; hata yine görünür (test araçları konsol hatasında düşer)
          console.error('kare bütçesi: iş hata verdi', h);
        }
        sonIsMs = saat() - t0;
        ortalama = ortalama === 0 ? sonIsMs : ortalama + ALFA * (sonIsMs - ortalama);
        son.is++;
      }
      son.ms = saat() - bas;
      if (son.ms > butceMs + 1e-6) asim++;
    },

    get bekleyen() {
      return isler.length;
    },
    get son() {
      return son;
    },
    get asim() {
      return asim;
    },
  };
}
