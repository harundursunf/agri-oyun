// Veri sözleşmesi (MIMARI.md §6.3). Tarayıcıda ve Node'da çalışır: three, DOM ve node:* içe aktarmaz.
//
// S0'dan sonra DONAR. Değişiklik yalnız bütünleştirmede, ayrı commit'te ve yalnız ekleme olarak yapılır
// (MIMARI.md §11.4).

/** UTM 38K (EPSG:32638, WGS84), metre, float64. h: DEM yüksekliği (m). */
export interface UtmNokta { e: number; n: number; h: number }

/** Bütün ili ve ufku kapsayan tek dörtlü ağaç (MIMARI.md §4.2). */
export const IZGARA = {
  kokE: 236_000, kokN: 4_250_000, kokBoyut: 245_760,   // kenar(z) = kokBoyut / 2^z
  hucre: 256, onluk: 1,                                // karo: 257 + 2 önlük = 259 örnek
  veriZ: 5, enDerinVeriZ: 8, enDerinCizimZ: 10,
} as const;
export interface KaroAdresi { z: number; x: number; y: number }   // x doğuya, y kuzeye
export type KaroKatmani = 'yuks' | 'ortu' | 'renk';

export interface Karo {                                // çözülmüş .karo
  katman: 'yuks' | 'ortu'; adres: KaroAdresi; n: number; kanal: 1 | 4;
  olcek: number; ofset: number;                        // değer = ofset + ham·olcek
  hMin: number; hMax: number; hata: number; bayrak: number;
  veri: Uint16Array | Uint8Array;                      // [(i + j·n)·kanal + k]
}
export interface Uretim {
  tarih: string; arac: string; gitSha: string;
  girdiler: { url: string; sha256: string; lisans: string }[];
  parametre?: Record<string, unknown>;
}
export interface KatmanListesi { katman: KaroKatmani; surum: 1; karolar: Record<string, [number, number][]>; uretim: Uretim }
export interface KarKurali { altSinirM: number; kuzeyFarkM: number; enDikEgimDerece: number; gecisM: number }

export interface TetikTanimi {
  id: string; tur: 'yer'; yer: string;                 // web/dunya/src/icerik/yerler.json anahtarı
  alan: { tur: 'daire'; e: number; n: number; yaricap: number }
      | { tur: 'poligon'; noktalar: [number, number][] };
  istem: string; kaynak: string;                       // kaynak: 'osm:node/14122206741'
}
/** Kısa yer bilgisi. Her bilgi satırının kaynağı zorunlu; kaynaklar arasında çelişen bilgi yazılmaz. */
export interface YerBilgisiTanimi {
  id: string; ad: string;
  bilgiler: { metin: string; kaynak: string; kaynakAdi: string }[];   // 2–4 satır
}
export const TETIK_CIKIS_ORANI = 1.2;                  // çıkış yarıçapı girişten %20 büyük (titreme önleme)

export interface YapiYerlesimi {
  id: string; model: string; konum: UtmNokta; yon: number;
  taban: { en: number; boy: number };                  // m; en yöne dik (cephe boyunca), boy yön boyunca. GLB yokken geliştirmede tel kafes kutu
  olcuKaynagi: string; durum: 'dogrulandi' | 'tahmin' | 'taslak';
  /** İsteğe bağlı kesmeler: her biri için (e, n) noktasından yon (ızgara azimutu, rad) doğrultusunda ötesi çizilmez. Birebir
   *  parçalar eski kaba modelin üstüne oturunca eskisinin o kısmını gizlemek için. */
  kes?: { e: number; n: number; yon: number }[];
  /** Zemin örtüsü (meydan, yol): görünür ağlar da yürünebilir üçgen çarpıştırıcı olur ve arazinin önünde çizilir
   *  (derinlik kaydırma; araziyle titreşmez). */
  zemin?: boolean;
  /** Çizilmez ve çarpışmaz (yerini başka bir model aldı; kayıt ölçü ve denetimler için durur) */
  gizli?: boolean;
}
export interface Duzeltme { id: string; aciklama: string; kaynak: string; durum: 'dogrulandi' | 'tahmin' }

export interface BolgeTanimi {
  surum: 1; id: string; ad: string; ilce: string;
  kokler: KaroAdresi[];                                // LOD kökleri (dogubayazit: 16 adet z=3)
  oynanabilir: [e: number, n: number][];
  orijin: UtmNokta; baslangic: UtmNokta & { yon: number }; gorusYaricapi: number;
  tetikler: TetikTanimi[]; yapilar: YapiYerlesimi[];
  testKameralari: Record<string, { konum: UtmNokta; hedef: UtmNokta }>;
  olcumYolu: UtmNokta[]; duzeltmeler: Duzeltme[]; uretim: Uretim;
}

/** Arazi → fizik. Köşeleri, aynı z=10 çizim düğümünün köşeleriyle birebir aynıdır. */
export interface CarpismaParcasi {
  anahtar: string;                                     // '10/x/y'
  koseE: number; koseN: number; aralik: number;        // güneybatı köşe (UTM), örnek aralığı
  n: number;                                           // dugumHucre + 1 → 33 ya da 65
  tabanH: number;                                      // float64
  yukseklik: Float32Array;                             // n·n, tabanH'ye göre, [i + j·n]
}
/** Çizim, fizik ve yukseklik(): her hücre güneybatı → kuzeydoğu köşegeniyle iki üçgene bölünür. */
export const HUCRE_KOSEGENI = 'GB-KD' as const;

export type KademeAdi = 'dusuk' | 'orta' | 'yuksek';
export interface KaliteKademesi {
  ad: KademeAdi; pikselOrani: number; dinamikCozunurluk: boolean; kareSiniri: 0 | 30 | 60;
  dugumHucre: 32 | 64; lodKatsayisi: number; gorusM: number;
  golge: 'leke' | 'gunes'; golgeBoyutu: 1024 | 2048;
  detayBoyu: 512 | 1024 | 2048; detayHaritalar: 'diff' | 'diff+nor' | 'diff+nor+arm';
  renkHavuzu: number; renkBoyu: 256 | 512; ortuHavuzu: number;
  karoBellekMB: number; gpuDokuMB: number; yuklemeButcesiMs: number;
  cizimCagrisiTavan: number; araziCagriTavan: number; ucgenTavan: number; cpuP95Ms: number;
}

/**
 * Değerler MIMARI.md §9 tablosundan; ilk ölçümle ayarlanır [tahmin].
 * - pikselOrani: tavan; gerçek oran min(devicePixelRatio, pikselOrani).
 * - kareSiniri: 0 = sınırsız. Orta kademe mobilde (pointer: coarse) 30'a iner (§6.10, P1).
 * - golgeBoyutu: 'leke' gölgede kullanılmaz.
 * - Tavanlar gölge geçişleri dahil toplamdır (renderer.info.render.calls).
 */
export const KADEMELER: Record<KademeAdi, KaliteKademesi> = {
  dusuk: {
    ad: 'dusuk', pikselOrani: 1, dinamikCozunurluk: true, kareSiniri: 30,
    dugumHucre: 32, lodKatsayisi: 2, gorusM: 35_000,
    golge: 'leke', golgeBoyutu: 1024,
    detayBoyu: 512, detayHaritalar: 'diff',
    renkHavuzu: 32, renkBoyu: 256, ortuHavuzu: 32,
    karoBellekMB: 32, gpuDokuMB: 128, yuklemeButcesiMs: 1.5,
    cizimCagrisiTavan: 100, araziCagriTavan: 50, ucgenTavan: 300_000, cpuP95Ms: 20,
  },
  orta: {
    ad: 'orta', pikselOrani: 1.5, dinamikCozunurluk: false, kareSiniri: 60,
    dugumHucre: 64, lodKatsayisi: 3, gorusM: 50_000,
    golge: 'gunes', golgeBoyutu: 1024,
    detayBoyu: 1024, detayHaritalar: 'diff+nor',
    renkHavuzu: 48, renkBoyu: 512, ortuHavuzu: 48,
    karoBellekMB: 64, gpuDokuMB: 256, yuklemeButcesiMs: 2,
    cizimCagrisiTavan: 200, araziCagriTavan: 90, ucgenTavan: 750_000, cpuP95Ms: 8,
  },
  yuksek: {
    ad: 'yuksek', pikselOrani: 2, dinamikCozunurluk: false, kareSiniri: 60,
    dugumHucre: 64, lodKatsayisi: 4, gorusM: 65_000,
    golge: 'gunes', golgeBoyutu: 2048,
    detayBoyu: 2048, detayHaritalar: 'diff+nor+arm',
    renkHavuzu: 64, renkBoyu: 512, ortuHavuzu: 64,
    karoBellekMB: 128, gpuDokuMB: 512, yuklemeButcesiMs: 3,
    cizimCagrisiTavan: 400, araziCagriTavan: 150, ucgenTavan: 1_500_000, cpuP95Ms: 8,
  },
};

export interface GirdiDurumu {
  ileri: number; sag: number;                          // −1..1
  kos: boolean; hizliKos: boolean;
  etkilesim: boolean;                                  // bu adımda yeni basıldı
  menu: boolean;
  kameraDx: number; kameraDy: number;                  // radyan, bu kare
  kaynak: 'klavye' | 'dokunmatik' | 'kumanda';
}

export const KAYIT_ANAHTARI = { ilerleme: 'agri-kayit-1', dunya: 'agri-dunya-1', ayarlar: 'agri-ayarlar-1' } as const;
export interface OyunKaydiV1 { damgalar: Record<string, string>; esyalar: Record<string, string> }    // 2B'nin kaydı; yalnız kayit.js yazar, 3B okumaz
export interface DunyaKaydi {                          // yalnız 3B yazar ('agri-dunya-1')
  surum: 1; bolge: string; konum: UtmNokta; yon: number; zaman: string;
  ziyaretler: Record<string, string>;                  // yer id → ilk ziyaret (ISO tarih)
}
export interface KayitV2 {                             // backend için hazırlık; ilk dilimde yalnız saf fonksiyonlar
  surum: 2; damgalar: Record<string, string>; esyalar: Record<string, string>; ziyaretler: Record<string, string>;
  bayraklar: Record<string, string | number | boolean>; dunya: DunyaKaydi | null; guncellendi: string;
}
