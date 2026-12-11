// Ana iş parçacığı ↔ arazi işçisi iletileri. Tamponlar transfer edilir (kopyalanmaz).

import type { CarpismaParcasi, KaroAdresi } from '../../../../ortak/sozlesme.ts';

export type VeriKaynagi =
  /** Ağdan: kok mutlak adres ('…/dunya/v1/'). renk/ortu yoksa (P3 verisi yok) yükseklikten üretilir. */
  | { tur: 'ag'; kok: string; renkVar: boolean; ortuVar: boolean }
  /** ?veri=ornek: analitik yüzey, karolar bellekte üretilir, ağ yok */
  | { tur: 'analitik' };

export interface KurIletisi { tur: 'kur'; kaynak: VeriKaynagi; karoBellekBayt: number }

export type IsciIstegi =
  | { tur: 'dugum'; no: number; adres: KaroAdresi; hucre: number; yuks: KaroAdresi }
  | { tur: 'renk'; no: number; adres: KaroAdresi; boy: number; uret: boolean; yuks: KaroAdresi | null }
  | { tur: 'ortu'; no: number; adres: KaroAdresi; uret: boolean; yuks: KaroAdresi | null }
  | { tur: 'doku'; no: number; url: string | null; uret: { katman: string; harita: 'diff' | 'nor' } | null; boy: number }
  | { tur: 'ozet'; no: number };

export interface DugumYaniti {
  no: number; tur: 'dugum';
  merkezE: number; merkezN: number; tabanH: number; hMin: number; hMax: number;
  konum: Float32Array; normal: Int8Array; ebeveyn: Float32Array;
  yuzey: CarpismaParcasi;
  /** Kullanılan yükseklik karosunun başlığındaki aralık */
  karoSinir: { hMin: number; hMax: number };
  /** İşçideki süre (ms): karo bekleme hariç ağ kurma */
  sureMs: number;
}
/** rgba: seviye 0; renk karolarında seviyeler mip zinciri (seviye 0 dahil), öbürlerinde [rgba] */
export interface DokuYaniti { no: number; tur: 'rgba'; rgba: Uint8Array; seviyeler: Uint8Array[]; boy: number; sureMs: number }
export interface OzetYaniti { no: number; tur: 'ozet'; karo: number; bayt: number; cikarilan: number; indirilen: number; indirilenBayt: number }
export interface HataYaniti { no: number; tur: 'hata'; hata: string }

export type IsciYaniti = DugumYaniti | DokuYaniti | OzetYaniti | HataYaniti;
