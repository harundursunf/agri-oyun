// Derinlik kipleri ve çizim hattı (MIMARI.md §4.5, §6.6). P1.
//
// Neden: varsayılan derinlik tamponu 24 bit tamsayı. near 0,3 m ile 25 km'de derinlik adımı ≈124 m
// [hesap: d² / (near · 2²⁴)]; uzak sırtlar birbirinin içinden geçer. Tamsayı tamponda ters Z kazanç
// sağlamaz; kazanç yalnız float32 derinlikte olur.
//
// Üç kip:
//   'ters-f32'  WebGLRenderer({ reversedDepthBuffer: true }) + DepthTexture(FloatType) derinlikli hedef.
//               EXT_clip_control ve float renk tamponu gerekir. Varsayılan.
//   'log'       logarithmicDepthBuffer. Fragman derinliği yazar, erken Z testini kapatır. Yedek.
//   'standart'  24 bit, near 0,5 m. Yalnız ölçüm karşılaştırması için.
// ?derinlik=ters-f32|log|standart ile zorlanabilir.
//
// Çizim hattı: float renk tamponu (EXT_color_buffer_float ya da _half_float) varsa ÜÇ KİP DE sahneyi
// HalfFloat renkli bir WebGLRenderTarget'a (orta ve yüksekte 4 örnek MSAA) çizer; çıkış geçişi ton
// eşleme + sRGB + titreşim (dithering) uygulayıp ekrana yazar. Böylece sis ve ışık her kipte aynı doğrusal
// HDR uzayında karışır (three sisi ton eşlemeden SONRA uygular; ekrana doğrudan çizimde sis rengi ekran
// uzayında kalırdı) ve görünüm kipten bağımsız olur. Ekran tuvali bu durumda derinliksiz ve MSAA'sız açılır.
// Float renk tamponu yoksa sahne doğrudan ekrana çizilir (antialias tuvalde), kip 'log' olur.

import {
  BufferAttribute, BufferGeometry, Color, DepthTexture, FloatType, HalfFloatType, Mesh, MeshBasicMaterial,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2,
  WebGLRenderTarget, WebGLRenderer, type Camera,
} from 'three';
import type { KaliteKademesi } from '../../../../ortak/sozlesme.ts';
import type { GorselSistem } from './arayuzler.ts';

export type DerinlikKipi = GorselSistem['derinlikKipi'];
export const DERINLIK_KIPLERI: readonly DerinlikKipi[] = ['ters-f32', 'log', 'standart'];

export function derinlikKipiMi(s: unknown): s is DerinlikKipi {
  return s === 'ters-f32' || s === 'log' || s === 'standart';
}

/** 'standart' kipte near (m) */
export const STANDART_NEAR = 0.5;

export interface GpuYetenekleri {
  /** WebGL2 bağlamı açılabildi */
  webgl2: boolean;
  clipControl: boolean;
  /** HalfFloat renk hedefine çizilebilir */
  renkFloat: boolean;
  zamanSorgusu: boolean;
  /** Bağlam derinlik biti (bilgi için) */
  derinlikBiti: number;
}

/**
 * Atılacak küçük bir tuvalde WebGL2 açıp uzantıları yoklar; sonra bağlamı bırakır. Kip ve tuval
 * öznitelikleri (depth, antialias) asıl bağlam açılmadan seçilmelidir.
 */
export function yetenekleriYokla(): GpuYetenekleri {
  const tuval = document.createElement('canvas');
  tuval.width = tuval.height = 1;
  const gl = tuval.getContext('webgl2');
  if (!gl) return { webgl2: false, clipControl: false, renkFloat: false, zamanSorgusu: false, derinlikBiti: 0 };
  const y: GpuYetenekleri = {
    webgl2: true,
    clipControl: gl.getExtension('EXT_clip_control') !== null,
    renkFloat: gl.getExtension('EXT_color_buffer_float') !== null || gl.getExtension('EXT_color_buffer_half_float') !== null,
    zamanSorgusu: gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null,
    derinlikBiti: gl.getParameter(gl.DEPTH_BITS) as number,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return y;
}

/** Varsayılan: clip control ve float renk hedefi varsa 'ters-f32', yoksa 'log'. param geçerliyse o. */
export function derinlikKipiSec(param: string | null, y: Pick<GpuYetenekleri, 'clipControl' | 'renkFloat'>): DerinlikKipi {
  const tersOlur = y.clipControl && y.renkFloat;
  if (derinlikKipiMi(param)) return param === 'ters-f32' && !tersOlur ? 'log' : param;
  return tersOlur ? 'ters-f32' : 'log';
}

/** Kademe ve kipe göre çizici. info.autoReset kapalı: ana döngü kare başında sıfırlar (gölge + sahne + çıkış). */
export function rendererKur(
  tuval: HTMLCanvasElement, kip: DerinlikKipi, kademe: Readonly<KaliteKademesi>, y: Pick<GpuYetenekleri, 'renkFloat'>,
): WebGLRenderer {
  const hedefli = y.renkFloat;
  const renderer = new WebGLRenderer({
    canvas: tuval,
    antialias: !hedefli,
    depth: !hedefli,
    stencil: false,
    alpha: false,
    powerPreference: kademe.ad === 'dusuk' ? 'default' : 'high-performance',
    reversedDepthBuffer: kip === 'ters-f32',
    logarithmicDepthBuffer: kip === 'log',
  });
  renderer.info.autoReset = false;
  return renderer;
}

/** Kurulmuş çizicinin kipi */
export function kipiOku(renderer: WebGLRenderer): DerinlikKipi {
  if (renderer.capabilities.reversedDepthBuffer) return 'ters-f32';
  if (renderer.capabilities.logarithmicDepthBuffer) return 'log';
  return 'standart';
}

export interface CizimHatti {
  readonly kip: DerinlikKipi;
  /** Sahne HDR hedefe çiziliyor mu (çıkış geçişi var mı) */
  readonly hedefli: boolean;
  /** MSAA örnek sayısı (hedefli değilse tuvalin antialias'ı) */
  readonly ornek: number;
  /** GPU zaman sorgusu istendi ve EXT_disjoint_timer_query_webgl2 var */
  readonly zamanSorgusu: boolean;
  ciz(sahne: Scene, kamera: Camera): void;
  birak(): void;
}

const CIKIS_KOSE = `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

const CIKIS_PARCA = `
#include <common>
#include <dithering_pars_fragment>
uniform sampler2D tKaynak;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4( texture2D( tKaynak, vUv ).rgb, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`;

/**
 * gpuOlc verilirse (test kipi ya da dinamik çözünürlük) her çizimin GPU süresi EXT_disjoint_timer_query_webgl2 ile ölçülür ve
 * sonuç birkaç kare sonra bildirilir.
 */
export function cizimHattiKur(
  renderer: WebGLRenderer, kademe: Readonly<KaliteKademesi>, s: { gpuOlc?: (ms: number) => void } = {},
): CizimHatti {
  const kip = kipiOku(renderer);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const hedefli = gl.getContextAttributes()?.depth === false;
  const ornek = hedefli ? (kademe.ad === 'dusuk' ? 0 : 4) : gl.getContextAttributes()?.antialias ? 4 : 0;
  const boyut = new Vector2();

  let hedef: WebGLRenderTarget | null = null;
  let cikis: { sahne: Scene; kamera: OrthographicCamera; malzeme: ShaderMaterial; geo: BufferGeometry } | null = null;

  if (hedefli) {
    renderer.getDrawingBufferSize(boyut);
    hedef = new WebGLRenderTarget(boyut.x, boyut.y, {
      type: HalfFloatType,
      format: RGBAFormat,
      samples: ornek,
      depthBuffer: true,
      stencilBuffer: false,
      resolveDepthBuffer: false,
      // Yalnız float derinlik biçimini seçmek için; okunmaz (resolveDepthBuffer kapalı). Anahtar hiç verilmemeli:
      // three r187 'depthTexture: undefined'ı da kurucu içinde atamaya çalışıp düşüyor.
      ...(kip === 'ters-f32' ? { depthTexture: new DepthTexture(boyut.x, boyut.y, FloatType) } : {}),
    });
    hedef.texture.name = 'hdr-sahne';
    const geo = new BufferGeometry();
    // Tek üçgen ekranı kaplar
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const malzeme = new ShaderMaterial({
      name: 'cikis-gecisi',
      uniforms: { tKaynak: { value: hedef.texture } },
      vertexShader: CIKIS_KOSE,
      fragmentShader: CIKIS_PARCA,
      depthTest: false,
      depthWrite: false,
      dithering: true,
    });
    const ucgen = new Mesh(geo, malzeme);
    ucgen.frustumCulled = false;
    const sahne = new Scene();
    sahne.add(ucgen);
    cikis = { sahne, kamera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), malzeme, geo };
  }

  // GPU zamanlayıcı (yalnız istenirse)
  const zaman = s.gpuOlc ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const bosSorgular: WebGLQuery[] = [];
  const bekleyen: WebGLQuery[] = [];
  function sorguBaslat(): WebGLQuery | null {
    if (!zaman) return null;
    const q = bosSorgular.pop() ?? gl.createQuery();
    if (!q) return null;
    gl.beginQuery(zaman.TIME_ELAPSED_EXT, q);
    return q;
  }
  function sorguBitir(q: WebGLQuery | null): void {
    if (!zaman || !q) return;
    gl.endQuery(zaman.TIME_ELAPSED_EXT);
    bekleyen.push(q);
    // Sonuçlar sırayla gelir; hazır olanları topla
    while (bekleyen.length > 0) {
      const ilk = bekleyen[0];
      if (!gl.getQueryParameter(ilk, gl.QUERY_RESULT_AVAILABLE)) break;
      const kopuk = gl.getParameter(zaman.GPU_DISJOINT_EXT) as boolean;
      const ns = gl.getQueryParameter(ilk, gl.QUERY_RESULT) as number;
      bekleyen.shift();
      bosSorgular.push(ilk);
      if (!kopuk) s.gpuOlc!(ns / 1e6);
    }
  }

  return {
    kip,
    hedefli,
    ornek,
    zamanSorgusu: zaman !== null,
    ciz(sahne, kamera) {
      if (kip === 'standart' && (kamera as PerspectiveCamera).isPerspectiveCamera) {
        const p = kamera as PerspectiveCamera;
        if (p.near !== STANDART_NEAR) {
          p.near = STANDART_NEAR;
          p.updateProjectionMatrix();
        }
      }
      const q = bekleyen.length < 8 ? sorguBaslat() : null;
      if (!hedef || !cikis) {
        renderer.render(sahne, kamera);
        sorguBitir(q);
        return;
      }
      renderer.getDrawingBufferSize(boyut);
      if (hedef.width !== boyut.x || hedef.height !== boyut.y) hedef.setSize(boyut.x, boyut.y);
      renderer.setRenderTarget(hedef);
      renderer.render(sahne, kamera);
      renderer.setRenderTarget(null);
      renderer.render(cikis.sahne, cikis.kamera);
      sorguBitir(q);
    },
    birak() {
      hedef?.depthTexture?.dispose();
      hedef?.dispose();
      cikis?.malzeme.dispose();
      cikis?.geo.dispose();
      for (const q of [...bosSorgular, ...bekleyen]) gl.deleteQuery(q);
    },
  };
}

export interface DerinlikTestiSonucu {
  kip: DerinlikKipi;
  near: number;
  genislik: number;
  yukseklik: number;
  /** Öndeki (kırmızı) düzlemin göründüğü piksel */
  onde: number;
  /** Arkadaki (mavi) düzlemin sızdığı piksel */
  arkada: number;
  diger: number;
  /** onde / (onde + arkada) */
  onOrani: number;
}

/**
 * Derinlik testi (MIMARI.md §4.5, §11): kameradan 25 km uzakta, aralarında 20 m olan iki büyük düzlem
 * aynı çizim hattıyla çizilir; öndeki kırmızı, arkadaki mavi. Önce öndeki çizilir (three opakları önden
 * arkaya sıralar), eşit derinlikte LEQUAL/GEQUAL arkadakini kazandırır: en kötü durum. Ekran okunur.
 */
export function derinlikTestiYap(renderer: WebGLRenderer, hatti: CizimHatti, kamera0: PerspectiveCamera): DerinlikTestiSonucu {
  const sahne = new Scene();
  sahne.background = new Color(0, 0, 0);
  const kamera = new PerspectiveCamera(kamera0.fov, kamera0.aspect, kamera0.near, kamera0.far);
  kamera.position.set(0, 0, 0);
  kamera.lookAt(0, 0, -1);
  kamera.updateMatrixWorld();
  const geo = new PlaneGeometry(80_000, 80_000);
  const kirmizi = new MeshBasicMaterial({ color: new Color(1, 0, 0), fog: false });
  const mavi = new MeshBasicMaterial({ color: new Color(0, 0, 1), fog: false });
  const on = new Mesh(geo, kirmizi);
  on.position.z = -25_000;
  const arka = new Mesh(geo, mavi);
  arka.position.z = -25_020;
  sahne.add(on, arka);

  // Pozlama ve ton eşleme renkleri ayırt etmeyi bozmasın
  const pozlama = renderer.toneMappingExposure;
  renderer.toneMappingExposure = 1;
  try {
    hatti.ciz(sahne, kamera);
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const piksel = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, piksel);
    let onde = 0;
    let arkada = 0;
    let diger = 0;
    for (let i = 0; i < piksel.length; i += 4) {
      const r = piksel[i];
      const b = piksel[i + 2];
      if (r > b + 20) onde++;
      else if (b > r + 20) arkada++;
      else diger++;
    }
    return {
      kip: hatti.kip, near: kamera.near, genislik: w, yukseklik: h, onde, arkada, diger,
      onOrani: onde / Math.max(1, onde + arkada),
    };
  } finally {
    renderer.toneMappingExposure = pozlama;
    geo.dispose();
    kirmizi.dispose();
    mavi.dispose();
  }
}
