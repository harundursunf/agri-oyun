// Bayt sınırlı LRU önbellek (işçinin karo önbelleği; sınır kademenin karoBellekMB'si). Saf kod.
//
// - Toplam bayt hiçbir an sınırı aşmaz: ekleme önce yer açar; sınırdan büyük öğe hiç saklanmaz.
// - al() öğeyi en yeni yapar. Map'in ekleme sırası LRU sırasıdır.

export interface BaytLru<T> {
  al(anahtar: string): T | undefined;
  var(anahtar: string): boolean;
  /** Ekler (varsa değiştirir); öğe saklandıysa true */
  koy(anahtar: string, deger: T, bayt: number): boolean;
  sil(anahtar: string): void;
  temizle(): void;
  readonly bayt: number;
  readonly sayi: number;
  readonly sinir: number;
  /** Şimdiye dek çıkarılan öğe sayısı */
  readonly cikarilan: number;
}

export function baytLruKur<T>(sinirBayt: number, cikinca?: (anahtar: string, deger: T) => void): BaytLru<T> {
  const ogeler = new Map<string, { deger: T; bayt: number }>();
  let toplam = 0;
  let cikarilan = 0;

  const cikar = (anahtar: string) => {
    const o = ogeler.get(anahtar);
    if (!o) return;
    ogeler.delete(anahtar);
    toplam -= o.bayt;
    cikarilan++;
    cikinca?.(anahtar, o.deger);
  };

  return {
    al(anahtar) {
      const o = ogeler.get(anahtar);
      if (!o) return undefined;
      ogeler.delete(anahtar);
      ogeler.set(anahtar, o);
      return o.deger;
    },
    var: (anahtar) => ogeler.has(anahtar),
    koy(anahtar, deger, bayt) {
      if (ogeler.has(anahtar)) {
        const o = ogeler.get(anahtar)!;
        ogeler.delete(anahtar);
        toplam -= o.bayt;
      }
      if (!(bayt >= 0) || bayt > sinirBayt) return false;
      while (toplam + bayt > sinirBayt && ogeler.size > 0) cikar(ogeler.keys().next().value as string);
      ogeler.set(anahtar, { deger, bayt });
      toplam += bayt;
      return true;
    },
    sil(anahtar) {
      const o = ogeler.get(anahtar);
      if (!o) return;
      ogeler.delete(anahtar);
      toplam -= o.bayt;
    },
    temizle() {
      ogeler.clear();
      toplam = 0;
    },
    get bayt() {
      return toplam;
    },
    get sayi() {
      return ogeler.size;
    },
    get sinir() {
      return sinirBayt;
    },
    get cikarilan() {
      return cikarilan;
    },
  };
}
