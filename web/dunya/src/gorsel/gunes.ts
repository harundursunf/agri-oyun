// Güneşin konumu, doğrudan ışınımı ve rengi: yaz öğlesi, İshak Paşa Sarayı (MIMARI.md §6.6, §11.1). P1.
// Saf fonksiyonlar; Node'da test edilir (gorsel.test.ts). Her sabitin kaynağı ya da etiketi yanında.

/** Saray ana girişi, OSM node 14122206741: 39,5201409 K / 44,1297376 D (MIMARI.md §6.8) */
export const SARAY_ENLEM = 39.5201409;
export const SARAY_BOYLAM = 44.1297376;
/** Rakım (km): İshak Paşa 1.936,7 m, GLO-30 bilineer (MIMARI.md Ek A.2) */
export const SARAY_RAKIM_KM = 1.9367;

/**
 * "Yaz öğlesi" için temsilî gün: 15 Temmuz = yılın 196. günü (artık olmayan yıl) [oyun ayarı; kullanıcı
 * kararı yalnız "yaz öğlesi" diyor, tarih seçilmedi].
 */
export const YAZ_GUNU = 196;

/**
 * Öğle güneşinin ızgara azimutu (derece): gerçek azimut 180°, ızgara yakınsaması ≈ −0,55° olduğu için
 * ızgarada 180,55° [hesap: γ = (λ − 45°)·sin φ, MIMARI.md §4.1, §6.6].
 */
export const OGLE_IZGARA_AZIMUTU = 180 - (SARAY_BOYLAM - 45) * Math.sin((SARAY_ENLEM * Math.PI) / 180);

const DERECE = Math.PI / 180;

/** Güneş eğimi (derece), Cooper (1969): δ = 23,45°·sin(360°·(284 + n)/365) */
export function gunesEgimi(gunNo: number): number {
  return 23.45 * Math.sin((360 * (284 + gunNo)) / 365 * DERECE);
}

/** Gerçek öğlede güneş yüksekliği (derece): α = 90° − |φ − δ| */
export function ogleYuksekligi(enlemDerece: number, gunNo: number): number {
  return 90 - Math.abs(enlemDerece - gunesEgimi(gunNo));
}

/** Hava kütlesi; Kasten ve Young (1989) */
export function havaKutlesi(yukseklikDerece: number): number {
  const z = 90 - yukseklikDerece;
  return 1 / (Math.cos(z * DERECE) + 0.50572 * (96.07995 - z) ** -1.6364);
}

/**
 * Gün ışığı kullanılabilirliği, IES modeli (IES Lighting Handbook; IES RP-21 "Calculation of Daylight
 * Availability"): açık gök için
 *   atmosfer dışı aydınlık  E_xt = 127,5 klx · [1 + 0,034·cos(2π(J − 2)/365)]
 *   doğrudan dik aydınlık   E_dn = E_xt · e^(−c·m), c = 0,21 (açık gök sönüm katsayısı)
 *   gökten yatay aydınlık   E_kh = 0,8 + 15,5·(sin α)^0,5 klx
 * Hava kütlesi m rakım için basınçla düzeltilir (m·p/p₀; Kasten ve Young 1989 tanımı), p/p₀ ISA'dan.
 */
export const IES = { gunesSabiti: 127.5, acikSonum: 0.21, gokA: 0.8, gokB: 15.5, gokC: 0.5 } as const;

/** Atmosfer dışında güneşin dik aydınlığı (klx), J: yılın günü */
export function disAydinlik(gunNo: number): number {
  return IES.gunesSabiti * (1 + 0.034 * Math.cos((2 * Math.PI * (gunNo - 2)) / 365));
}

/** Uluslararası Standart Atmosfer (ICAO): p/p₀ = (1 − 2,25577·10⁻⁵·h)^5,25588 */
export function basincOrani(rakimM: number): number {
  return (1 - 2.25577e-5 * rakimM) ** 5.25588;
}

/** Açık gökte yerdeki doğrudan dik aydınlık (klx) */
export function dogrudanDikAydinlik(yukseklikDerece: number, gunNo: number, rakimM: number): number {
  return disAydinlik(gunNo) * Math.exp(-IES.acikSonum * havaKutlesi(yukseklikDerece) * basincOrani(rakimM));
}

/** Açık gökten yatay düzleme gelen aydınlık (klx), güneş hariç */
export function gokYatayAydinlik(yukseklikDerece: number): number {
  return IES.gokA + IES.gokB * Math.sin(yukseklikDerece * DERECE) ** IES.gokC;
}

/** Güneşin görünür yarıçapı (derece): ≈ 0,267° (açısal çap ≈ 32′) */
export const GUNES_YARICAPI_DERECE = 0.267;

/**
 * CIE gün ışığı eğrisi (CIE 15:2004, 4.000–25.000 K) → doğrusal sRGB (IEC 61966-2-1, D65 beyazı).
 * Parlaklık (Y) 1'e ölçeklenir.
 */
export function gunIsigiRengi(kelvin: number): [number, number, number] {
  const T = kelvin;
  const x = T <= 7_000
    ? -4.607e9 / T ** 3 + 2.9678e6 / T ** 2 + 0.09911e3 / T + 0.244063
    : -2.0064e9 / T ** 3 + 1.9018e6 / T ** 2 + 0.24748e3 / T + 0.23704;
  const y = -3 * x * x + 2.87 * x - 0.275;
  return xyzdenSrgb(x / y, 1, (1 - x - y) / y);
}

/** CIE XYZ → doğrusal sRGB (IEC 61966-2-1); negatifler 0'a kırpılır */
export function xyzdenSrgb(X: number, Y: number, Z: number): [number, number, number] {
  return [
    Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z),
    Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z),
    Math.max(0, 0.0557 * X - 0.204 * Y + 1.057 * Z),
  ];
}

/** Doğrusal sRGB'nin parlaklığı (Rec. 709 / sRGB katsayıları) */
export function parlaklik(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Izgara azimutu (kuzeyden saat yönünde) ve yükseklikten sahne yönü: +x doğu, +y yukarı, +z güney
 * (MIMARI.md §4.1).
 */
export function gokYonu(azimutDerece: number, yukseklikDerece: number): { x: number; y: number; z: number } {
  const a = azimutDerece * DERECE;
  const e = yukseklikDerece * DERECE;
  return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: -Math.cos(a) * Math.cos(e) };
}

/** Sahne yönünden ızgara azimutu ve yükseklik (derece) */
export function yondenGok(d: { x: number; y: number; z: number }): { azimutDerece: number; yukseklikDerece: number } {
  const u = Math.hypot(d.x, d.y, d.z);
  let a = Math.atan2(d.x, -d.z) / DERECE;
  if (a < 0) a += 360;
  return { azimutDerece: a, yukseklikDerece: Math.asin(d.y / u) / DERECE };
}

/** Yaz öğlesi güneşi (saray): yön, yükseklik, doğrudan dik ve gökten yatay aydınlık (klx) */
export function yazOglesiGunesi(): { azimutDerece: number; yukseklikDerece: number; dikAydinlik: number; gokAydinligi: number } {
  const yukseklik = ogleYuksekligi(SARAY_ENLEM, YAZ_GUNU);
  return {
    azimutDerece: OGLE_IZGARA_AZIMUTU,
    yukseklikDerece: yukseklik,
    dikAydinlik: dogrudanDikAydinlik(yukseklik, YAZ_GUNU, SARAY_RAKIM_KM * 1000),
    gokAydinligi: gokYatayAydinlik(yukseklik),
  };
}
