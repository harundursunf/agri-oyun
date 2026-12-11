// Ton eşleme: S2 yüzey yansıması (×10.000, uint16) → 8 bit sRGB makro renk. TEK ve KÜRESELDİR.
//
// Fonksiyon yalnız piksel değerine ve parametrelere bağlıdır: hangi karoda, hangi pencerede ya da hangi komşulukla
// çağrıldığının etkisi yoktur (ton.test.ts). Karo başına ayrı eşleme karolar arasında dikiş çıkarırdı (MIMARI.md §5.5).
//
// Çıktı arazi malzemesinde "makro renk" olarak sRGB → doğrusal çevrilip albedo yerine kullanılır (MIMARI.md §6.5).
// Bu yüzden eşleme bir görüntüleme germesi değil, yansımanın sRGB kodlamasıdır:
//   doğrusal = kenetle((ham − siyah) / (beyaz − siyah), 0, 1);   çıktı = round(255 · sRGB_OETF(doğrusal))
// Parametreler renk/liste.json'da tek takım olarak durur.

export interface TonParametreleri {
  /** ham değer (yansıma × 10.000) → doğrusal 0 */
  siyah: number;
  /** ham değer → doğrusal 1 */
  beyaz: number;
  /** doğrusal → 8 bit kodlama eğrisi */
  egri: 'srgb';
}

/**
 * Üretimin tek parametre takımı: yansıma × 10.000 → siyah 0, beyaz 10.000 (yansıma 1,0), sRGB eğrisi. Kazanç ya da
 * görüntüleme germesi yok: makro renk albedo olarak kullanılıyor (MIMARI.md §6.5).
 */
export const TON: TonParametreleri = { siyah: 0, beyaz: 10000, egri: 'srgb' };

/** sRGB aktarım işlevi (IEC 61966-2-1): doğrusal [0,1] → kodlanmış [0,1] */
export function srgbKodla(x: number): number {
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

/** sRGB kodlanmış [0,1] → doğrusal [0,1] */
export function srgbCoz(y: number): number {
  return y <= 0.04045 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4);
}

/** Tek değer için ton eşleme (ham → 0..255). Ham kesirli olabilir (örnek ortalaması). */
export function tonla(ham: number, p: Readonly<TonParametreleri>): number {
  let d = (ham - p.siyah) / (p.beyaz - p.siyah);
  if (!(d > 0)) d = 0;
  else if (d > 1) d = 1;
  return Math.round(255 * srgbKodla(d));
}

/**
 * Ton eşlemenin tersi: 8 bit sRGB → ham değer (aralığın ortası değil, kodlanmış değerin tam karşılığı).
 * Görsel karşılaştırma için (referans görüntünün germesiyle aynı ölçeğe dönmek).
 */
export function tondanHama(deger8: number, p: Readonly<TonParametreleri>): number {
  return p.siyah + srgbCoz(deger8 / 255) * (p.beyaz - p.siyah);
}

/** Bir dizinin her öğesine tonla(); tonla ile birebir aynı (ayrı yol yok) */
export function diziTonla(ham: ArrayLike<number>, p: Readonly<TonParametreleri>, cikti = new Uint8Array(ham.length)): Uint8Array {
  for (let i = 0; i < ham.length; i++) cikti[i] = tonla(ham[i], p);
  return cikti;
}

/**
 * Ova penceresinin ölçümleri: bant başına yüzdelikler (ham) ve bu yüzdeliklerin eşlemeden sonraki 8 bit değeri.
 * Parametre seçimi bu ölçümlere değil, ürün tanımına dayanır (yansıma × 10.000 → siyah 0, beyaz 10.000); ölçümler
 * kırpılan piksel oranını ve ovanın albedo düzeyini belgelemek için renk/liste.json'a yazılır.
 */
export function yuzdelikOzeti(sirali: ArrayLike<number>[], yuzdelikler: readonly number[], p: Readonly<TonParametreleri>) {
  const ozet: Record<string, { ham: number; ton: number }[]> = {};
  const adlar = ['R', 'G', 'B'];
  sirali.forEach((s, b) => {
    ozet[adlar[b] ?? String(b)] = yuzdelikler.map((y) => {
      const k = (y / 100) * (s.length - 1);
      const a = Math.floor(k);
      const c = Math.min(s.length - 1, a + 1);
      const ham = s[a] + (s[c] - s[a]) * (k - a);
      return { ham: Math.round(ham), ton: tonla(ham, p) };
    });
  });
  return ozet;
}
