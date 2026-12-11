// Görüntü süzgeçleri (dağ düzeltmesi ve gökteki güneş silme için): Gauss, en büyük, 3 × 3 medyan, itme-çekme
// doldurma. Hepsi tek kanallı Float32Array (satır satır, w × h) üstünde; kenarlarda en yakın örnek (kenetleme).

import { gaussCekirdegi, yumusat } from './ortu.ts';

/** σ (örnek) Gauss bulanıklığı; σ ≤ 0 ise kopya */
export function gaussBulanik(d: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (!(sigma > 0)) return d.slice();
  return yumusat(d, w, h, gaussCekirdegi(sigma));
}

/** Kare pencerede (2r + 1) en büyük değer; ayrılabilir */
export function enBuyukSuzgec(d: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r <= 0) return d.slice();
  const ara = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const s = y * w;
    for (let x = 0; x < w; x++) {
      let m = -Infinity;
      const a = Math.max(0, x - r), b = Math.min(w - 1, x + r);
      for (let k = a; k <= b; k++) if (d[s + k] > m) m = d[s + k];
      ara[s + x] = m;
    }
  }
  const c = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - r), b = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let m = -Infinity;
      for (let k = a; k <= b; k++) if (ara[k * w + x] > m) m = ara[k * w + x];
      c[y * w + x] = m;
    }
  }
  return c;
}

/** 3 × 3 medyan (kenarda pencere içeri kenetlenir) */
export function medyan3(d: Float32Array, w: number, h: number): Float32Array {
  const c = new Float32Array(w * h);
  const p = new Float32Array(9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) p[n++] = d[yy * w + Math.min(w - 1, Math.max(0, x + dx))];
      }
      // ekleme sıralaması (9 öğe)
      for (let i = 1; i < 9; i++) {
        const v = p[i];
        let j = i - 1;
        while (j >= 0 && p[j] > v) { p[j + 1] = p[j]; j--; }
        p[j + 1] = v;
      }
      c[y * w + x] = p[4];
    }
  }
  return c;
}

/**
 * Ağırlıklı itme-çekme doldurma (Gortler ve ark. 1996, "push-pull"). toplamlar[k] = Σ ağırlık · değer, agirlik = Σ
 * ağırlık (ikisi de aynı süzgeçten geçmiş olabilir). Her düzeyde 2 × 2 ortalamayla kaba piramit kurulur; inerken
 * hücrenin değeri α · (toplam / ağırlık) + (1 − α) · (kaba düzeyin bilineer değeri), α = min(1, ağırlık / tam).
 * Ağırlığı olmayan bölgeler çevredeki değerlerden düzgünce dolar. Hiç ağırlık yoksa 0 döner.
 */
export function itCek(toplamlar: readonly Float32Array[], agirlik: Float32Array, w: number, h: number, tam = 0.3): Float32Array[] {
  const K = toplamlar.length;
  const duzeyler: { w: number; h: number; t: Float32Array[]; a: Float32Array }[] = [{ w, h, t: toplamlar.map((t) => t), a: agirlik }];
  while (duzeyler[duzeyler.length - 1].w > 1 || duzeyler[duzeyler.length - 1].h > 1) {
    const u = duzeyler[duzeyler.length - 1];
    const nw = Math.ceil(u.w / 2), nh = Math.ceil(u.h / 2);
    const t = Array.from({ length: K }, () => new Float32Array(nw * nh));
    const a = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        let say = 0;
        const o = x + y * nw;
        for (let dy = 0; dy < 2; dy++) {
          const yy = 2 * y + dy;
          if (yy >= u.h) continue;
          for (let dx = 0; dx < 2; dx++) {
            const xx = 2 * x + dx;
            if (xx >= u.w) continue;
            const i = xx + yy * u.w;
            a[o] += u.a[i];
            for (let k = 0; k < K; k++) t[k][o] += u.t[k][i];
            say++;
          }
        }
        a[o] /= say;
        for (let k = 0; k < K; k++) t[k][o] /= say;
      }
    }
    duzeyler.push({ w: nw, h: nh, t, a });
  }
  // en üst düzey
  const ust = duzeyler[duzeyler.length - 1];
  let deger = Array.from({ length: K }, (_v, k) => Float32Array.of(ust.a[0] > 0 ? ust.t[k][0] / ust.a[0] : 0));
  for (let l = duzeyler.length - 2; l >= 0; l--) {
    const u = duzeyler[l];
    const kaba = duzeyler[l + 1];
    const yeni = Array.from({ length: K }, () => new Float32Array(u.w * u.h));
    for (let y = 0; y < u.h; y++) {
      let fy = (y + 0.5) / 2 - 0.5;
      if (fy < 0) fy = 0;
      else if (fy > kaba.h - 1) fy = kaba.h - 1;
      const y0 = Math.min(Math.floor(fy), Math.max(0, kaba.h - 2));
      const y1 = Math.min(kaba.h - 1, y0 + 1);
      const v = fy - y0;
      for (let x = 0; x < u.w; x++) {
        let fx = (x + 0.5) / 2 - 0.5;
        if (fx < 0) fx = 0;
        else if (fx > kaba.w - 1) fx = kaba.w - 1;
        const x0 = Math.min(Math.floor(fx), Math.max(0, kaba.w - 2));
        const x1 = Math.min(kaba.w - 1, x0 + 1);
        const s = fx - x0;
        const o = x + y * u.w;
        const al = Math.min(1, u.a[o] / tam);
        for (let k = 0; k < K; k++) {
          const d = deger[k];
          const yukari = (d[x0 + y0 * kaba.w] * (1 - s) + d[x1 + y0 * kaba.w] * s) * (1 - v) + (d[x0 + y1 * kaba.w] * (1 - s) + d[x1 + y1 * kaba.w] * s) * v;
          yeni[k][o] = al > 0 ? al * (u.t[k][o] / u.a[o]) + (1 - al) * yukari : yukari;
        }
      }
    }
    deger = yeni;
  }
  return deger;
}
