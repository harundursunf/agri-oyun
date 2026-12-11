// Renk katmanının mip zinciri (işçide): sRGB'ye duyarlı 2 × 2 kutu süzgeci (doğrusal uzayda ortalama).
// Havuz katman katman yüklenir; three dizinin tamamı için generateMipmap çağırsaydı her yüklemede bütün
// katmanların (orta: 48 × 512²) mip'leri yeniden üretilirdi. Saf kod.

const DOGRUSAL = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  DOGRUSAL[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Doğrusal [0, 1] → sRGB bayt (4096 basamaklı çizelge) */
const SRGB = new Uint8Array(4097);
for (let i = 0; i <= 4096; i++) {
  const c = i / 4096;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  SRGB[i] = Math.min(255, Math.max(0, Math.round(s * 255)));
}

/**
 * boy × boy RGBA (boy 2'nin kuvveti) → [seviye 0 (kendisi), 1, …, 1 × 1]. srgb: renk kanalları sRGB
 * (doğrusalda ortalanır); alfa ve srgb=false doğrusal ortalanır.
 */
export function mipZinciri(rgba: Uint8Array, boy: number, srgb = true): Uint8Array[] {
  const seviyeler = [rgba];
  let onceki = rgba;
  let b = boy;
  while (b > 1) {
    const y = b >> 1;
    const s = new Uint8Array(y * y * 4);
    for (let j = 0; j < y; j++) {
      for (let i = 0; i < y; i++) {
        const a = ((2 * j) * b + 2 * i) * 4;
        const c = a + b * 4;
        const o = (j * y + i) * 4;
        for (let k = 0; k < 4; k++) {
          if (srgb && k < 3) {
            const t = (DOGRUSAL[onceki[a + k]] + DOGRUSAL[onceki[a + 4 + k]] + DOGRUSAL[onceki[c + k]] + DOGRUSAL[onceki[c + 4 + k]]) * 0.25;
            s[o + k] = SRGB[Math.round(t * 4096)];
          } else {
            s[o + k] = (onceki[a + k] + onceki[a + 4 + k] + onceki[c + k] + onceki[c + 4 + k] + 2) >> 2;
          }
        }
      }
    }
    seviyeler.push(s);
    onceki = s;
    b = y;
  }
  return seviyeler;
}
