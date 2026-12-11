// Doku havuzları (MIMARI.md §6.5): renk havuzu (renkHavuzu × renkBoyu², sRGB, mip'li) ve örtü havuzu
// (ortuHavuzu × 259², doğrusal, mip'siz), her biri bir kez ayrılan tek bir DataArrayTexture.
//
// - Katmanlar karo anahtarıyla eşlenir; kullanılan katman (başvuru > 0) çıkarılmaz, boşalanlar LRU sırasıyla
//   yeniden kullanılır.
// - Yazma: addLayerUpdate ile yalnız o katman yüklenir. Bir karede yazılan katmanlar tek bir initTexture ile
//   gönderilir (mip'ler dizinin tamamı için bir kez üretilir).
// - CPU kopyası yok: three DataArrayTexture'ı layerUpdates varken yalnız image.data.subarray(katman) ile okur
//   (WebGLTextures, r187). image.data bu yüzden bekleyen katmanları veren küçük bir vekildir; büyük dizi
//   (orta kademede 48 × 512² × 4 = 50 MB) JS belleğinde tutulmaz. Bağlam kaybında tam yükleme gerekirdi;
//   P1 bağlam kaybında sayfayı yeniden yüklüyor (MIMARI.md §6.10).

import {
  ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat,
  SRGBColorSpace, UnsignedByteType, type WebGLRenderer,
} from 'three';

interface Katman { anahtar: number; basvuru: number; son: number; hazir: boolean }

export interface DokuHavuzu {
  readonly doku: DataArrayTexture;
  readonly kapasite: number;
  readonly boy: number;
  /** Karonun katmanı (hazır olmasa da); yoksa −1 */
  bul(anahtar: number): number;
  hazirMi(katman: number): boolean;
  /** Anahtara katman ayırır (varsa onu döner) ve başvuruyu bir artırır; yer yoksa −1 */
  ayir(anahtar: number, kare: number): number;
  /** Başvuruyu bir azaltır */
  birak(katman: number): void;
  /** Katmanın verisini yazar (yükleme bir sonraki gonder'de) */
  yaz(katman: number, rgba: Uint8Array): void;
  /** Bekleyen katmanları GPU'ya gönderir; gönderilen katman sayısı */
  gonder(renderer: WebGLRenderer): number;
  readonly bekleyen: number;
  readonly dolu: number;
  /** GPU baytı (mip'ler dahil, tahmini) */
  readonly gpuBayt: number;
  dispose(): void;
}

export function dokuHavuzuKur(kapasite: number, boy: number, renk: boolean): DokuHavuzu {
  const katmanBayt = boy * boy * 4;
  const bos = new Uint8Array(katmanBayt);
  const bekleyenVeri = new Map<number, Uint8Array>();
  // three yalnız subarray ve BYTES_PER_ELEMENT kullanır (yukarıdaki not)
  const vekil = {
    BYTES_PER_ELEMENT: 1,
    length: katmanBayt * kapasite,
    byteLength: katmanBayt * kapasite,
    subarray(bas: number): Uint8Array {
      const k = Math.floor(bas / katmanBayt);
      return bekleyenVeri.get(k) ?? bos;
    },
  };
  const doku = new DataArrayTexture(vekil as unknown as Uint8Array, boy, boy, kapasite);
  doku.format = RGBAFormat;
  doku.type = UnsignedByteType;
  doku.colorSpace = renk ? SRGBColorSpace : NoColorSpace;
  doku.wrapS = doku.wrapT = ClampToEdgeWrapping;
  doku.magFilter = LinearFilter;
  doku.minFilter = renk ? LinearMipmapLinearFilter : LinearFilter;
  doku.generateMipmaps = renk;
  doku.flipY = false;
  doku.unpackAlignment = 4;
  doku.name = renk ? 'arazi-renk-havuzu' : 'arazi-ortu-havuzu';
  // İlk yükleme yalnız katman 0 (boş) ile: depolama ayrılır, 50 MB'lık tam yükleme yapılmaz
  doku.addLayerUpdate(0);
  doku.needsUpdate = true;

  const katmanlar: Katman[] = [];
  for (let i = 0; i < kapasite; i++) katmanlar.push({ anahtar: -1, basvuru: 0, son: -1, hazir: false });
  const anahtardan = new Map<number, number>();

  return {
    doku, kapasite, boy,
    bul: (anahtar) => anahtardan.get(anahtar) ?? -1,
    hazirMi: (k) => k >= 0 && katmanlar[k].hazir,
    ayir(anahtar, kare) {
      let k = anahtardan.get(anahtar);
      if (k === undefined) {
        // Boş ya da başvurusu olmayan en eski katman
        let en = -1;
        for (let i = 0; i < kapasite; i++) {
          const l = katmanlar[i];
          if (l.basvuru > 0) continue;
          if (l.anahtar === -1) { en = i; break; }
          if (en === -1 || l.son < katmanlar[en].son) en = i;
        }
        if (en === -1) return -1;
        const l = katmanlar[en];
        if (l.anahtar !== -1) anahtardan.delete(l.anahtar);
        l.anahtar = anahtar;
        l.hazir = false;
        anahtardan.set(anahtar, en);
        k = en;
      }
      const l = katmanlar[k];
      l.basvuru++;
      l.son = kare;
      return k;
    },
    birak(k) {
      if (k < 0) return;
      const l = katmanlar[k];
      if (l.basvuru > 0) l.basvuru--;
    },
    yaz(k, rgba) {
      if (rgba.byteLength !== katmanBayt) throw new Error(`havuz: katman ${rgba.byteLength} bayt, beklenen ${katmanBayt}`);
      bekleyenVeri.set(k, rgba);
      doku.addLayerUpdate(k);
    },
    gonder(renderer) {
      // Bekleyen katman yokken yükleme tetiklenmemeli: layerUpdates boşsa three image.data'nın tamamını
      // gönderir, burada ise image.data bir vekil
      if (bekleyenVeri.size === 0) return 0;
      const n = bekleyenVeri.size;
      doku.needsUpdate = true;
      renderer.initTexture(doku);
      for (const k of bekleyenVeri.keys()) {
        const l = katmanlar[k];
        if (l) l.hazir = true;
      }
      bekleyenVeri.clear();
      return n;
    },
    get bekleyen() {
      return bekleyenVeri.size;
    },
    get dolu() {
      let d = 0;
      for (const l of katmanlar) if (l.anahtar !== -1) d++;
      return d;
    },
    get gpuBayt() {
      return Math.round(katmanBayt * kapasite * (renk ? 4 / 3 : 1));
    },
    dispose() {
      bekleyenVeri.clear();
      doku.dispose();
    },
  };
}
