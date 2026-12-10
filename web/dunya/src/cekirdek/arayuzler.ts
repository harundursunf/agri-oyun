// Çalışma zamanı sözleşmesi (MIMARI.md §6.4). Modüller birbirini yalnız bu arayüzlerle tanır.
//
// S0'dan sonra DONAR. Değişiklik yalnız bütünleştirmede, ayrı commit'te ve yalnız ekleme olarak yapılır
// (MIMARI.md §11.4).
//
// Giriş fonksiyonları (her modülün index.ts'i; imzalar sabit, ana.ts bunlarla kurar):
//   arazi/index.ts     araziKur(b): AraziSistemi
//   fizik/index.ts     fizikKur(b): FizikDunyasi
//   oyuncu/index.ts    oyuncuKur(b, fizik, arazi): Promise<OyuncuSistemi>
//   kamera/index.ts    kameraKur(b, fizik, arazi): TakipKamerasi
//   girdi/index.ts     girdiKur(b, tuval): GirdiSistemi
//   etkilesim/index.ts etkilesimKur(b, girdi, kayit): EtkilesimSistemi
//   icerik/index.ts    icerikKur(b, fizik, arazi): Promise<void>
//   kayit/index.ts     kayitKur(): KayitServisi
//   arayuz/index.ts    arayuzKur(b, kok): Arayuz
//   gorsel/index.ts    gorselKur(b): Promise<GorselSistem>
//   varlik/index.ts    varlikKur(renderer): VarlikYukleyici
//   ses/index.ts       sesKur(): SesServisi

import type { Group, Object3D, PerspectiveCamera, Scene, WebGLRenderer, Texture, Vector3,
  AnimationClip, AnimationMixer, DataArrayTexture, CompressedArrayTexture } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type {
  BolgeTanimi, CarpismaParcasi, DunyaKaydi, GirdiDurumu, KaliteKademesi, TetikTanimi, UtmNokta,
} from '../../../../ortak/sozlesme.ts';

export interface KayanOrijin {
  readonly orijin: Readonly<UtmNokta>;
  yerele(p: Readonly<UtmNokta>, hedef: Vector3): Vector3;
  utmye(v: Readonly<Vector3>): UtmNokta;
  gerekirseKaydir(oyuncuYerel: Readonly<Vector3>): boolean;          // eşik 1000 m, yatay ya da düşey
  kaydirmaDinle(f: (fark: Readonly<Vector3>) => void): () => void;
}
export type DuraklamaNedeni = 'gizli' | 'menu';
export interface DonguDenetimi { duraklat(n: DuraklamaNedeni): void; surdur(n: DuraklamaNedeni): void; readonly durakli: boolean }
export interface KareButcesi { ekle(is: () => void, oncelik?: number): void; calistir(butceMs: number): void }

export interface DunyaBaglami {
  renderer: WebGLRenderer; sahne: Scene; orijin: KayanOrijin; kademe: Readonly<KaliteKademesi>;
  bolge: BolgeTanimi; veriKoku: string;                // 'dunya/v1/' | 'dunya/sentetik/'; '?veri=ornek' → analitik saplama
  varlik: VarlikYukleyici; kuyruk: KareButcesi; dongu: DonguDenetimi; ses: SesServisi; test: TestKancasi | null;
}

export interface AraziSistemi {
  readonly grup: Group;
  hazirla(merkez: Readonly<UtmNokta>, yaricap: number, ilerleme?: (oran: number) => void): Promise<void>;
  guncelle(kamera: PerspectiveCamera): void;
  oyuncuKonumu(p: Readonly<UtmNokta>): void;           // çevresindeki 3×3 z=10 düğümü zorunlu ince bölge
  /** Çizilen en ince yüzeyin yüksekliği (aynı üçgenler, aynı köşegen); veri yoksa null. */
  yukseklik(e: number, n: number): number | null;
  carpismaBagla(hedef: { ekle(p: CarpismaParcasi): void; cikar(anahtar: string): void }): void;
  bosta(): boolean;                                    // bekleyen karo ya da düğüm yok
  ozet(): { dugum: number; veriKaro: number; jsBayt: number; gpuBayt: number; bekleyen: number; cagri: number };
  birak(): void;
}

export type CarpismaSekli =
  | { tur: 'kutu'; merkez: [number, number, number]; yarim: [number, number, number]; donus: [number, number, number, number] }
  | { tur: 'ucgenler'; konumlar: Float32Array; indisler: Uint32Array };
export interface KarakterGovdesi {
  readonly konum: Vector3;                             // yerel
  hareketEt(istenen: Readonly<Vector3>, dt: number): { yerde: boolean };   // yerçekimini çağıran uygular
  isinla(yerel: Readonly<Vector3>): void;
}
export interface FizikDunyasi {
  readonly hazir: Promise<void>;                       // dinamik import + init
  adim(dt: number): void;
  araziEkle(p: CarpismaParcasi): void; araziCikar(anahtar: string): void;
  yapiEkle(id: string, sekiller: CarpismaSekli[], konum: Readonly<UtmNokta>, yon: number): void;
  yapiCikar(id: string): void;
  isin(bas: Readonly<Vector3>, yon: Readonly<Vector3>, enCok: number): { mesafe: number; nokta: Vector3; normal: Vector3 } | null;
  karakterKur(yaricap: number, yarimBoy: number): KarakterGovdesi;
}

export type HareketKlibi = 'bekle' | 'yuru' | 'kos' | 'hizli_kos';
export interface KarakterModeli {
  kok: Object3D; mixer: AnimationMixer; boy: number;
  klipler: Record<HareketKlibi, AnimationClip>;
  adimHizi: Record<Exclude<HareketKlibi, 'bekle'>, number>;   // m/s, <model>.bilgi.json
}
export interface OyuncuAnlik { konum: UtmNokta; hiz: [number, number, number]; yon: number; durum: HareketKlibi | 'havada' }
export interface Kontrolcu {                           // bugün 'yaya'; ileride 'arac'
  readonly tur: 'yaya' | 'arac';
  sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number): void;
  anlik(): OyuncuAnlik; isinla(p: Readonly<UtmNokta>, yon: number): void;
}
export interface OyuncuSistemi {
  readonly nesne: Object3D; readonly konum: Readonly<UtmNokta>; readonly yon: number; readonly kontrolcu: Kontrolcu;
  isinla(p: Readonly<UtmNokta>, yon: number): void;
  sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number): void;
  kare(dt: number, alfa: number): void;
  anlik(): OyuncuAnlik;                                // kayıt ve ileride ağ için serileştirilebilir
}
export interface TakipKamerasi {
  readonly kamera: PerspectiveCamera; readonly yatayYon: number;
  guncelle(hedef: Readonly<Vector3>, g: Readonly<GirdiDurumu>, dt: number): void;
}
export interface GirdiSistemi {
  oku(): Readonly<GirdiDurumu>;
  etkinlik(acik: boolean): void;
  etkilesimDugmesi(gorunur: boolean, etiket?: string): void;
  birak(): void;
}

/** Tetikte açılan kısa yer bilgisi paneli. İleride 3B sahne de aynı tetikten açılabilir. */
export interface YerBilgisiPaneli { goster(yerId: string): Promise<void>; readonly acik: boolean }   // kapanınca çözülür
export interface EtkilesimSistemi { readonly etkin: TetikTanimi | null; guncelle(oyuncu: Readonly<UtmNokta>, g: Readonly<GirdiDurumu>): void }

/** Backend ayrım noktası: yerel öncelikli. Okumalar bellekten ve senkron, yazmalar sıraya alınır. */
export interface KayitDeposu { oku(anahtar: string): Promise<string | null>; yaz(anahtar: string, json: string): Promise<void>; sil(anahtar: string): Promise<void> }
export interface KayitServisi {
  dunyaOku(bolge: string): DunyaKaydi | null;
  dunyaYaz(k: Omit<DunyaKaydi, 'ziyaretler'>): void;   // 2 s geciktirerek
  ziyaretler(): Readonly<Record<string, string>>;
  ziyaretEt(yerId: string): void;                      // ilk tarih korunur, hemen yazılır
  bosalt(): Promise<void>;                             // gizlenince ve sayfa kapanırken
}

export interface VarlikYukleyici {
  gltf(url: string): Promise<GLTF>;
  doku(url: string, renk: boolean): Promise<Texture>;
  dokuDizisi(urller: string[], renk: boolean, boy: number): Promise<DataArrayTexture | CompressedArrayTexture>;
  ortam(url: string): Promise<Texture>;               // .hdr → PMREM
  birak(url: string): void;
}
export interface GorselSistem { guncelle(kamera: PerspectiveCamera): void; ciz(sahne: Scene, kamera: PerspectiveCamera): void; readonly derinlikKipi: 'ters-f32' | 'log' | 'standart' }
export interface SesServisi { ortam(id: string | null): void; cal(id: string, konum?: Readonly<UtmNokta>): void; sessiz(evet: boolean): void }
export interface TestKancasi {
  durum(d: 'yukleniyor' | 'hazir' | 'hata', ayrinti?: string): void;      // <html data-durum="...">
  kaydet(o: { kareMs: number; cagri: number; ucgen: number; doku: number; geometri: number }): void;
  islevEkle(ad: string, f: (...a: unknown[]) => unknown): void;            // window.__agriTest[ad], yalnız ?test
}

/**
 * En az arayüz (MIMARI.md §6.8): yükleme ilerlemesi, menü (kalite, künye), künye.
 * §6.4'te adı geçip tanımı olmayan tip; S0 ekledi. Etkileşim istemi girdi.etkilesimDugmesi ile,
 * yer bilgisi paneli ve sınır yazısı etkileşim modülünce (P6) gösterilir.
 */
export interface Arayuz {
  /** Yalnız gerçek sayılar: ilerleme('Arazi', 12, 30) → "Arazi 12/30". toplam 0 ise o satır gizlenir. */
  ilerleme(adim: string, bitti: number, toplam: number): void;
  /** Yükleme ekranını kapatır. */
  yuklemeBitti(): void;
  /** Yükleme ya da çalışma hatası; kullanıcıya düz metinle gösterilir. */
  hata(ileti: string): void;
  /** Her kare: menü tuşu (g.menu) vb. */
  guncelle(g: Readonly<GirdiDurumu>): void;
  readonly menuAcik: boolean;
  birak(): void;
}
