// Görsel sistem (MIMARI.md §6.6). P1.
//
// Gerçekçi görünümün temeli; her sayı ya kaynaklı ya ölçülmüş ya da [tahmin] etiketli:
//   - Gök ve ortam ışığı: HDRI (P3: gok/gok.json + qwantani_noon_puresky) → PMREM. HDRI yoksa (?veri=ornek,
//     sentetik) fiziksel açık gök (gorsel/gok.ts): CIE tip 12 parlaklık dağılımı, IES gün ışığı düzeyleri,
//     sisle aynı sabitli tek saçılım rengi; yaz öğlesi güneşi (gunes.ts). Güneş gökten çıkarılır, SunLight
//     olur; güneş/gök oranı HDRI'den ölçülür (gorsel/hdri.ts) ya da IES modelinden gelir.
//   - SunLight (three/addons/lights/SunLight.js): r187'de 2 kademe sabit. Orta 2 × 1024², yüksek
//     2 × 2048²; düşükte gölge yok (karakter altındaki lekeyi P5 çizer). CSM.js kullanılmaz: onBeforeCompile'ı
//     eziyor (MIMARI.md §2, karar 11).
//   - Atmosfer: yüksekliğe bağlı Rayleigh + aerosol sisi, rengi HDRI ufkundan (gorsel/atmosfer.ts).
//   - Ton eşleme: ACES Filmic (varsayılan; üçü yan yana karşılaştırıldı: AgX bu sahnede soluk ve düşük
//     karşıtlıklı, Neutral zemini koyulaştırıyor) ya da ?ton=agx|notr; doğrusal HDR hedef + çıkış geçişinde
//     sRGB ve titreşim (cekirdek/derinlik.ts).
//   - Pozlama: gelen ışık ölçümü (insident ölçüm) mantığı: güneşteki %18 gri kart orta griye düşer:
//     pozlama = π / E_yatay (ISO 2720'deki gelen ışık ölçerlerin kalibrasyon ilkesi). Telafi 0 EV.
//   - Yok: hazır bloom, lens parlaması, renk boyaması (TASARIM.md, MIMARI.md §6.6).
//
// URL: ?ton=agx|aces|notr (karşılaştırma), ?hdri=<site yolu> (geliştirme: belirli bir .hdr'yi dener),
//      ?test&catlak (arka plan saf magenta, sis kapalı, ton eşleme kapalı; P4'ün çatlak testi).

import {
  ACESFilmicToneMapping, AgXToneMapping, Color, FloatType, NeutralToneMapping, NoToneMapping, PCFShadowMap,
  PerspectiveCamera, PMREMGenerator, SRGBColorSpace, Scene, type Texture, type ToneMapping,
} from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { siteAdresi } from '../cekirdek/adres.ts';
import type { DunyaBaglami, GorselSistem } from '../cekirdek/arayuzler.ts';
import { cizimHattiKur, derinlikTestiYap, type CizimHatti } from '../cekirdek/derinlik.ts';
import type { TestKancasiP1 } from '../cekirdek/testKancasi.ts';
import { AtmosferSisi, aerosolSonumu, sisParcaciklariniKur } from './atmosfer.ts';
import { fizikselGok, type GokOlcumu } from './gok.ts';
import { OGLE_IZGARA_AZIMUTU, SARAY_RAKIM_KM, yazOglesiGunesi } from './gunes.ts';
import { hdriIsle } from './hdri.ts';

export type TonEsleme = 'agx' | 'aces' | 'notr';
const TON_ESLEMELERI: Record<TonEsleme, ToneMapping> = {
  agx: AgXToneMapping,
  aces: ACESFilmicToneMapping,
  notr: NeutralToneMapping,
};
/** Görsel karşılaştırmayla seçildi (web/dunya/src/cekirdek/README.md, "Ton eşleme") */
export const VARSAYILAN_TON: TonEsleme = 'aces';

/** Pozlama telafisi (EV) [görsel ayar; 0 = saf gelen ışık ölçümü] */
export const POZLAMA_TELAFISI_EV = 0;

/**
 * Ortam haritasının ufuk altı: kuru bozkır zemini albedosu (doğrusal sRGB) [tahmin: kuru ot ve açık renk
 * toprak için tipik 0,15–0,30 aralığında; arazinin gerçek rengi P3'ün uydu karolarından gelir, bu değer
 * yalnız alttan gelen yansıma ışığını belirler].
 */
export const ZEMIN_ALBEDO: [number, number, number] = [0.24, 0.2, 0.15];

/** Gölge kademelerinin kaplayacağı en uzak mesafe (m) [tahmin; karakter ve yakın yapılar için] */
const GOLGE_UZAKLIGI = { dusuk: 0, orta: 150, yuksek: 300 } as const;

export interface GorselBilgisi {
  gok: GokOlcumu['kaynak'];
  hdri: string | null;
  gunes: { azimutDerece: number; yukseklikDerece: number; aydinlik: number; renk: [number, number, number] };
  gokAydinligiYatay: number;
  gunesGokOrani: number;
  pozlama: number;
  ton: TonEsleme | 'yok';
  ufukRengi: [number, number, number];
  sis: { gorusM: number; aerosolSonumu: number } | null;
  golge: { boyut: number; uzaklik: number } | null;
  derinlikKipi: GorselSistem['derinlikKipi'];
  hedefli: boolean;
  ornek: number;
}

/**
 * gok/gok.json (P3) biçimi sözleşmede yok: dosya adı hoşgörülü aranır, yoksa MIMARI.md §5.6'daki ad.
 * gok.json yoksa ya da JSON değilse (Vite geliştirme sunucusu olmayan yola index.html döndürür) HDRI yok sayılır.
 */
async function hdriAdresi(veriKoku: string, boy: '1k' | '2k'): Promise<string | null> {
  const yanit = await fetch(siteAdresi(`${veriKoku}gok/gok.json`)).catch(() => null);
  if (!yanit?.ok || /\btext\/html\b/i.test(yanit.headers.get('content-type') ?? '')) return null;
  const json = (await yanit.json().catch(() => null)) as unknown;
  if (json === null) return null;
  let bulunan: string | null = null;
  const ara = (x: unknown): void => {
    if (bulunan) return;
    if (typeof x === 'string' && x.endsWith(`${boy}.hdr`)) bulunan = x;
    else if (x && typeof x === 'object') for (const v of Object.values(x)) ara(v);
  };
  ara(json);
  const ad = (bulunan as string | null)?.split('/').pop() ?? `qwantani_noon_puresky_${boy}.hdr`;
  return siteAdresi(`${veriKoku}gok/${ad}`);
}

async function hdriOlc(url: string): Promise<GokOlcumu> {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const ham = await new HDRLoader().setDataType(FloatType).loadAsync(url);
  const { data, width, height } = ham.image as { data: Float32Array; width: number; height: number };
  const olcum = hdriIsle(data, width, height, { hedefAzimutDerece: OGLE_IZGARA_AZIMUTU, zeminAlbedo: ZEMIN_ALBEDO });
  ham.dispose();
  return olcum;
}

/**
 * Sözleşmedeki GorselSistem'e P1'in eki (yalnız ana.ts kullanır; arayuzler.ts değişmez).
 */
export interface GorselSistemP1 extends GorselSistem {
  /** GPU zaman sorgusu kurulu ve uzantı var mı (yoksa dinamik çözünürlük kare aralığına dayanır) */
  readonly gpuZamanSorgusu: boolean;
  /** Her çizimin GPU süresi (ms), sorgu sonucu gelince (birkaç kare gecikmeli). Sorgu yoksa hiç çağrılmaz. */
  gpuDinle(f: (ms: number) => void): void;
}

export async function gorselKur(b: DunyaBaglami): Promise<GorselSistemP1> {
  const p = new URLSearchParams(location.search);
  const test = p.has('test');
  const catlak = test && p.has('catlak');
  const tonParam = p.get('ton');
  const ton: TonEsleme = tonParam === 'aces' || tonParam === 'notr' || tonParam === 'agx' ? tonParam : VARSAYILAN_TON;
  const { renderer, sahne, kademe } = b;

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = catlak ? NoToneMapping : TON_ESLEMELERI[ton];
  renderer.shadowMap.enabled = kademe.golge === 'gunes';
  renderer.shadowMap.type = PCFShadowMap;
  if (!catlak) sisParcaciklariniKur(kademe.gorusM);

  // Gök: ?hdri > v1'de gok.json > fiziksel atmosfer
  const boy = kademe.ad === 'yuksek' ? '2k' : '1k';
  const hdriParam = p.get('hdri');
  let hdri: string | null = hdriParam ? siteAdresi(hdriParam) : null;
  if (!hdri && b.veriKoku === 'dunya/v1/') hdri = await hdriAdresi(b.veriKoku, boy);
  let olcum: GokOlcumu | null = null;
  if (hdri) {
    try {
      olcum = await hdriOlc(hdri);
    } catch (h) {
      console.warn(`HDRI yüklenemedi (${hdri}); fiziksel gök kullanılıyor:`, h);
      hdri = null;
    }
  }
  if (!olcum) {
    const g = yazOglesiGunesi();
    olcum = fizikselGok({
      gunesAzimutDerece: g.azimutDerece,
      gunesYukseklikDerece: g.yukseklikDerece,
      dikAydinlik: g.dikAydinlik,
      gokAydinligi: g.gokAydinligi,
      gozlemciM: SARAY_RAKIM_KM * 1000,
      gorusM: kademe.gorusM,
      zeminAlbedo: ZEMIN_ALBEDO,
    });
  }

  // PMREM: arka plan ve ortam ışığı aynı haritadan
  const pmrem = new PMREMGenerator(renderer);
  const ortamHedefi = pmrem.fromEquirectangular(olcum.doku);
  pmrem.dispose();
  olcum.doku.dispose();
  const ortam: Texture = ortamHedefi.texture;
  sahne.environment = ortam;
  sahne.environmentRotation.set(0, olcum.donusY, 0);
  sahne.background = catlak ? new Color(1, 0, 1) : ortam;
  sahne.backgroundRotation.set(0, olcum.donusY, 0);

  // Güneş
  const gunes = new SunLight(new Color(...olcum.gunesRengi), olcum.gunesAydinligi);
  gunes.name = 'gunes';
  gunes.position.set(olcum.gunesYonu.x, olcum.gunesYonu.y, olcum.gunesYonu.z);
  // ?golge=0: titreşim tanısı için gölgesiz
  const golgeli = kademe.golge === 'gunes' && new URLSearchParams(location.search).get('golge') !== '0';
  gunes.castShadow = golgeli;
  if (golgeli) {
    gunes.shadow.mapSize.set(kademe.golgeBoyutu, kademe.golgeBoyutu);
    gunes.shadow.camera.far = GOLGE_UZAKLIGI[kademe.ad];
    gunes.shadow.bias = -0.0002;
    gunes.shadow.normalBias = 0.03;
  }
  sahne.add(gunes);

  // Pozlama: güneşteki yatay %18 gri kart orta gri (0,18) olsun
  const sinA = Math.max(0.05, olcum.gunesYonu.y);
  const yatayAydinlik = olcum.gunesAydinligi * sinA + olcum.gokAydinligiYatay;
  const pozlama = (Math.PI / yatayAydinlik) * 2 ** POZLAMA_TELAFISI_EV;
  renderer.toneMappingExposure = catlak ? 1 : pozlama;

  // Atmosfer
  const sis = catlak ? null : new AtmosferSisi(new Color(...olcum.ufukRengi), b.orijin.orijin.h);
  sahne.fog = sis;

  // GPU zaman sorgusu: test kipinde ölçüm için, dinamik çözünürlüklü kademede karar için (cekirdek/kalite.ts)
  const gpuDinleyiciler: ((ms: number) => void)[] = [];
  const gpuEkle = (b.test as Partial<TestKancasiP1> | null)?.gpuEkle;
  if (gpuEkle) gpuDinleyiciler.push((ms) => gpuEkle(ms));
  const gpuOlc = gpuEkle || kademe.dinamikCozunurluk
    ? (ms: number) => {
      for (const f of gpuDinleyiciler) f(ms);
    }
    : undefined;
  const hatti: CizimHatti = cizimHattiKur(renderer, kademe, { gpuOlc });

  let sonKamera: PerspectiveCamera | null = null;
  const bilgi: GorselBilgisi = {
    gok: olcum.kaynak,
    hdri,
    gunes: {
      azimutDerece: olcum.gunesAzimutDerece, yukseklikDerece: olcum.gunesYukseklikDerece,
      aydinlik: olcum.gunesAydinligi, renk: olcum.gunesRengi,
    },
    gokAydinligiYatay: olcum.gokAydinligiYatay,
    gunesGokOrani: (olcum.gunesAydinligi * sinA) / olcum.gokAydinligiYatay,
    pozlama: renderer.toneMappingExposure,
    ton: catlak ? 'yok' : ton,
    ufukRengi: olcum.ufukRengi,
    sis: sis ? { gorusM: kademe.gorusM, aerosolSonumu: aerosolSonumu(kademe.gorusM) } : null,
    golge: golgeli ? { boyut: kademe.golgeBoyutu, uzaklik: GOLGE_UZAKLIGI[kademe.ad] } : null,
    derinlikKipi: hatti.kip,
    hedefli: hatti.hedefli,
    ornek: hatti.ornek,
  };

  b.test?.islevEkle('gorsel', () => structuredClone(bilgi));
  b.test?.islevEkle('derinlikKipi', () => hatti.kip);
  b.test?.islevEkle('derinlikTesti', () => {
    if (!sonKamera) throw new Error('derinlikTesti: henüz kamera yok');
    return derinlikTestiYap(renderer, hatti, sonKamera);
  });
  // Gökteki güneş çevresi (HDRI'de kırpılan diskin halkası, fiziksel gökte CIE parlaması) SunLight'ın yönünde mi?
  // Güneşe bakan dar açılı kamerayla yalnız arka plan çizilir; en parlak %0,5 pikselin ağırlık merkezinin
  // görüntü merkezinden açısal uzaklığı döner (derece). HDRI döndürme işaretinin sınaması.
  b.test?.islevEkle('gunesTesti', () => {
    const gokSahnesi = new Scene();
    gokSahnesi.background = sahne.background;
    gokSahnesi.backgroundRotation.copy(sahne.backgroundRotation);
    const fov = 40;
    const k = new PerspectiveCamera(fov, 1, 0.5, 100);
    k.lookAt(gunes.position);
    k.updateMatrixWorld();
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    k.aspect = w / h;
    k.updateProjectionMatrix();
    hatti.ciz(gokSahnesi, k);
    const p = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * p[i * 4] + 0.7152 * p[i * 4 + 1] + 0.0722 * p[i * 4 + 2];
    const esik = Float32Array.from(L).sort()[Math.floor(w * h * 0.995)];
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (L[x + y * w] >= esik) { sx += x; sy += y; n++; }
    const dereceBasinaPiksel = h / fov;
    const dx = (sx / n - w / 2) / dereceBasinaPiksel;
    const dy = (sy / n - h / 2) / dereceBasinaPiksel;
    return { sapmaDerece: Math.hypot(dx, dy), dx, dy, esik, piksel: n };
  });

  return {
    derinlikKipi: hatti.kip,
    gpuZamanSorgusu: hatti.zamanSorgusu,
    gpuDinle(f) {
      gpuDinleyiciler.push(f);
    },
    guncelle(kamera) {
      sonKamera = kamera;
      if (sis) sis.orijinYuksekligi = b.orijin.orijin.h;
    },
    ciz(s, kamera) {
      hatti.ciz(s, kamera);
    },
  };
}
