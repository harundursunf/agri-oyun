// Takip kamerasının saf matematiği (MIMARI.md §6.7). DOM ve three'ye bağlı değil; Node'da test edilir.

/** Kamera ayarları [MIMARI.md §6.7; yumuşatma değerleri oyun ayarı] */
export const KAMERA = {
  /** Omuz arkası kol uzunluğu (m) */
  kol: 4,
  /** Hedef (bakılan nokta) ayaktan bu kadar yukarıda (m) */
  hedefYuksekligi: 1.6,
  /** Dikey görüş açısı (derece) */
  fov: 60,
  /** Dikey açı sınırları (derece); pozitif: kamera hedefin üstünde, aşağı bakar */
  enAltDerece: -35,
  enUstDerece: 60,
  /** Açılış dikey açısı (derece) */
  ilkDikeyDerece: 14,
  /** Kamera zeminin bu kadar üstünde kalır: yukseklik() + 0,3 m */
  zeminPayi: 0.3,
  /** Çarpışmada kamera engelden bu kadar önde durur (m) */
  engelPayi: 0.3,
  /** Çarpışmada kolun inebileceği en kısa uzunluk (m) */
  enKisaKol: 0.35,
  /** Engel kalkınca kolun açılma hızı (1/s, üstel) */
  kolAcilma: 2.5,
  /** Hedef takibi: kritik sönümlü yay açısal frekansı (rad/s); yatayda çevik, düşeyde basamakları yutar */
  yatayOmega: 11,
  duseyOmega: 6,
  /** prefers-reduced-motion: yumuşatma azalır (frekans bu katla artar), kendiliğinden dönüş kapanır */
  azaltilmisKat: 4,
  /** Bundan büyük sıçrama ışınlamadır: yumuşatılmaz (m) */
  isinlamaEsigi: 20,
  /** Kendiliğinden arkaya dönüş: elle bakıştan bu kadar sonra (s), en çok bu hızla (rad/s, 6 m/s'de) */
  otoBekleme: 1.2,
  otoHiz: 0.55,
} as const;

/**
 * Kritik sönümlü yay, tam çözüm (kararlı, dt'den bağımsız). x hedefe aşmadan yaklaşır.
 * Dönen: [yeniX, yeniV]
 */
export function kritikSonumlu(x: number, v: number, hedef: number, omega: number, dt: number): [number, number] {
  const ustel = Math.exp(-omega * dt);
  const sapma = x - hedef;
  const t = (v + omega * sapma) * dt;
  return [hedef + (sapma + t) * ustel, (v - omega * t) * ustel];
}

/** Kol uzunluğu: engel yaklaşınca hemen kısalır (kamera duvarın içine girmez), engel kalkınca yavaşça açılır. */
export function kolGuncelle(mevcut: number, hedef: number, dt: number, acilma: number = KAMERA.kolAcilma): number {
  if (hedef <= mevcut) return hedef;
  return mevcut + (hedef - mevcut) * (1 - Math.exp(-acilma * dt));
}

/** Işın sonucundan istenen kol uzunluğu */
export function engelliKol(mesafe: number | null, kol: number = KAMERA.kol): number {
  if (mesafe === null) return kol;
  return Math.max(KAMERA.enKisaKol, Math.min(kol, mesafe - KAMERA.engelPayi));
}

export function sinirla(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}
