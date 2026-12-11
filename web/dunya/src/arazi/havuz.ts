// Doku havuzları (MIMARI.md §6.5): renk havuzu (renkHavuzu × renkBoyu², sRGB, mip'li) ve örtü havuzu
// (ortuHavuzu × 259², doğrusal, mip'siz), her biri bir kez ayrılan tek bir DataArrayTexture.
//
// - Katmanlar karo anahtarıyla eşlenir; kullanılan katman (başvuru > 0) çıkarılmaz, boşalanlar LRU sırasıyla
//   yeniden kullanılır.
// - Ayırma three ile yapılır (initTexture: texStorage3D, bütün mip seviyeleri; yalnız boş katman 0 yüklenir).
//   Sonra her katman KENDİ mip zinciriyle (işçide üretilir, mip.ts) doğrudan texSubImage3D ile yüklenir.
//   three'nin addLayerUpdate yolu her yüklemede dizinin tamamı için generateMipmap çağırıyor (r187): orta
//   kademede 48 × 512² katmanın hepsi her karo için yeniden süzülürdü (yazılım GPU'sunda saniyeler).
// - CPU kopyası yok: image.data, ilk yüklemede boş katmanı veren küçük bir vekildir; dizinin tamamı
//   (orta: 50 MB) JS belleğinde tutulmaz. Bağlam kaybında havuz yeniden kurulmalı; P1 bağlam kaybında sayfayı
//   yeniden yüklüyor (MIMARI.md §6.10).

import {
  ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat,
  SRGBColorSpace, UnsignedByteType, type WebGLRenderer,
} from 'three';

interface Katman { anahtar: number; basvuru: number; son: number; hazir: boolean }

export interface DokuHavuzu {
  readonly doku: DataArrayTexture;
  readonly kapasite: number;
  readonly boy: number;
  /** Mip seviyesi sayısı (renk: log2(boy) + 1, örtü: 1) */
  readonly seviye: number;
  /** Karonun katmanı (hazır olmasa da); yoksa −1 */
  bul(anahtar: number): number;
  hazirMi(katman: number): boolean;
  /** Anahtara katman ayırır (varsa onu döner) ve başvuruyu bir artırır; yer yoksa −1 */
  ayir(anahtar: number, kare: number): number;
  /** Başvuruyu bir azaltır */
  birak(katman: number): void;
  /** Katmanın verisini (seviye 0'dan başlayarak mip zinciri) yazar; yükleme bir sonraki gonder'de */
  yaz(katman: number, seviyeler: readonly Uint8Array[]): void;
  /** Bekleyen katmanları GPU'ya gönderir; gönderilen katman sayısı */
  gonder(renderer: WebGLRenderer): number;
  readonly bekleyen: number;
  readonly dolu: number;
  /** GPU baytı (mip'ler dahil) */
  readonly gpuBayt: number;
  dispose(): void;
}

export function dokuHavuzuKur(kapasite: number, boy: number, renk: boolean): DokuHavuzu {
  const katmanBayt = boy * boy * 4;
  const seviye = renk ? Math.round(Math.log2(boy)) + 1 : 1;
  if (renk && 2 ** (seviye - 1) !== boy) throw new Error(`havuz: renk boyu 2'nin kuvveti olmalı (${boy})`);
  const bos = new Uint8Array(katmanBayt);
  // İlk ayırmada three yalnız image.data.subarray(katman 0) okur (layerUpdates dolu)
  const vekil = {
    BYTES_PER_ELEMENT: 1,
    length: katmanBayt * kapasite,
    byteLength: katmanBayt * kapasite,
    subarray: () => bos,
  };
  const doku = new DataArrayTexture(vekil as unknown as Uint8Array, boy, boy, kapasite);
  doku.format = RGBAFormat;
  doku.type = UnsignedByteType;
  doku.colorSpace = renk ? SRGBColorSpace : NoColorSpace;
  doku.wrapS = doku.wrapT = ClampToEdgeWrapping;
  doku.magFilter = LinearFilter;
  doku.minFilter = renk ? LinearMipmapLinearFilter : LinearFilter;
  doku.generateMipmaps = renk; // yalnız ayırmada (mip seviyeleri için); sonra her katman kendi zinciriyle
  doku.flipY = false;
  doku.unpackAlignment = 4;
  doku.name = renk ? 'arazi-renk-havuzu' : 'arazi-ortu-havuzu';
  doku.addLayerUpdate(0);
  doku.needsUpdate = true;

  const katmanlar: Katman[] = [];
  for (let i = 0; i < kapasite; i++) katmanlar.push({ anahtar: -1, basvuru: 0, son: -1, hazir: false });
  const anahtardan = new Map<number, number>();
  const bekleyenVeri = new Map<number, readonly Uint8Array[]>();
  let ayrildi = false;

  return {
    doku, kapasite, boy, seviye,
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
        bekleyenVeri.delete(en);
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
    yaz(k, seviyeler) {
      if (seviyeler.length !== seviye) throw new Error(`havuz: ${seviyeler.length} seviye, beklenen ${seviye}`);
      for (let s = 0; s < seviye; s++) {
        const b = Math.max(1, boy >> s);
        if (seviyeler[s].byteLength !== b * b * 4) throw new Error(`havuz: seviye ${s} ${seviyeler[s].byteLength} bayt, beklenen ${b * b * 4}`);
      }
      bekleyenVeri.set(k, seviyeler);
    },
    gonder(renderer) {
      if (bekleyenVeri.size === 0) return 0;
      if (!ayrildi) {
        renderer.initTexture(doku);
        ayrildi = true;
      }
      const ozellik = renderer.properties.get(doku) as { __webglTexture?: WebGLTexture };
      const tex = ozellik.__webglTexture;
      if (!tex) throw new Error('havuz: doku GPU\'da ayrılmadı');
      const gl = renderer.getContext() as WebGL2RenderingContext;
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
      const n = bekleyenVeri.size;
      for (const [k, seviyeler] of bekleyenVeri) {
        for (let s = 0; s < seviye; s++) {
          const b = Math.max(1, boy >> s);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, s, 0, 0, k, b, b, 1, gl.RGBA, gl.UNSIGNED_BYTE, seviyeler[s]);
        }
        katmanlar[k].hazir = true;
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
