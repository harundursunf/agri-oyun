// Küçük istatistik yardımcıları (kare süresi yüzdelikleri). Saf; tarayıcıda ve Node'da (araclar/dogrula) çalışır.

/**
 * p yüzdeliği (0–100), en yakın sıra yöntemi: sıralı dizide ⌈p/100 · n⌉. eleman.
 * gecici verilirse sıralama onun içinde yapılır (bellek ayrılmaz); verilmezse kopya alınır.
 */
export function yuzdelik(dizi: ArrayLike<number>, n: number, p: number, gecici?: Float64Array): number {
  if (n <= 0) return Number.NaN;
  const g = gecici && gecici.length >= n ? gecici : new Float64Array(n);
  for (let i = 0; i < n; i++) g[i] = dizi[i];
  const s = g.subarray(0, n).sort();
  const sira = Math.min(n, Math.max(1, Math.ceil((p / 100) * n)));
  return s[sira - 1];
}

export interface Ozet { n: number; ort: number; p50: number; p95: number; p99: number; enAz: number; enCok: number }

export function ozetle(dizi: ArrayLike<number>, n = dizi.length): Ozet {
  if (n <= 0) return { n: 0, ort: Number.NaN, p50: Number.NaN, p95: Number.NaN, p99: Number.NaN, enAz: Number.NaN, enCok: Number.NaN };
  const g = new Float64Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    g[i] = dizi[i];
    top += dizi[i];
  }
  g.sort();
  const sira = (p: number) => g[Math.min(n, Math.max(1, Math.ceil((p / 100) * n))) - 1];
  return { n, ort: top / n, p50: sira(50), p95: sira(95), p99: sira(99), enAz: g[0], enCok: g[n - 1] };
}
