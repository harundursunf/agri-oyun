// Oyuncu karakter modeli (MIMARI.md §8.3): GLB + <model>.bilgi.json → KarakterModeli.
//
// Oyuncu: MPFB karakteri (statik/model/oyuncu.glb = P7 male_generic). Yedek manken: yer-tutucu.glb. Eski not: MPFB karakteri
// (P7, oyuncu.glb) gelince yalnız OYUNCU_MODELI değişir; KarakterModeli kaynağı bilmez.
//
// GLB meshopt ile sıkıştırılmıştır. Çekirdeğin varlık yükleyicisi (varlik/, P1) bugün Meshopt çözücüsü
// kurmadığı için model burada kendi GLTFLoader'ıyla yüklenir; yükleyici ve çözücü ayrı parçalarda
// (dinamik import) gelir.
//
// Yüklemede, kök henüz dinlenme pozundayken yürüyüş kliplerinin ayak teması ölçülür (adim.ts, 120 Hz):
// temas fazlı oynatmanın parça tablosu ve sol ayak fazı buradan gelir (bilgi.json'da olmasa da: P7 karakterleri).

import { AnimationMixer, type AnimationClip, type Mesh, type Object3D } from 'three';
import { siteAdresi } from '../cekirdek/adres.ts';
import type { HareketKlibi, KarakterModeli } from '../cekirdek/arayuzler.ts';
import { yuruyusOlc, type AdimOlcumu } from './adim.ts';
import type { YuruyusKlibi } from './animasyon.ts';

/** Oyuncu modelinin yeri (site köküne göre) */
export const OYUNCU_MODELI = { glb: 'model/oyuncu.glb', bilgi: 'model/oyuncu.bilgi.json' } as const;

/**
 * ?oyuncu=<yol>: başka bir karakteri denemek için (örn. P7'nin model/deneme/oyuncu-female1605.glb'si).
 * Yalnız site içindeki model/ altındaki .glb kabul edilir; bilgi dosyası aynı adın .bilgi.json'udur.
 */
export function oyuncuModeliSec(arama: string): { glb: string; bilgi: string } {
  const yol = new URLSearchParams(arama).get('oyuncu');
  if (yol && /^model\/[a-z0-9_\-/]+\.glb$/i.test(yol) && !yol.includes('..')) {
    return { glb: yol, bilgi: yol.replace(/\.glb$/i, '.bilgi.json') };
  }
  return { ...OYUNCU_MODELI };
}

/** <model>.bilgi.json'un P5'in okuduğu alanları (P7 biçimiyle ortak: adim_hizi_m_sn) */
export interface KarakterBilgisi {
  adim_hizi_m_sn?: Partial<Record<YuruyusKlibi, number>>;
  /** Eski/elle yazılmış biçim */
  adimHizi?: Partial<Record<YuruyusKlibi, number>>;
  /** Sol ayağın yere değdiği döngü oranı */
  ayak_fazi?: Partial<Record<YuruyusKlibi, number>>;
  boy?: number;
  /** P7 biçimi */
  boy_m?: number;
  ucgen?: number;
  lisans?: string[];
}

export interface YuklenenKarakter {
  model: KarakterModeli;
  bilgi: KarakterBilgisi;
  ucgen: number;
  url: string;
  /** Yüklemede ölçülen ayak teması (adim.ts); ayak kemikleri bilinmiyorsa null (tek oranlı oynatma) */
  adim: Record<YuruyusKlibi, AdimOlcumu> | null;
  /** Sol ayağın değdiği faz: ölçümden, yoksa bilgi.json'dan */
  ayakFazi: Partial<Record<YuruyusKlibi, number>>;
}

const KLIPLER: readonly HareketKlibi[] = ['bekle', 'yuru', 'kos', 'hizli_kos'];

export async function karakterYukle(glb: string = OYUNCU_MODELI.glb, bilgiYolu: string = OYUNCU_MODELI.bilgi): Promise<YuklenenKarakter> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  await MeshoptDecoder.ready;
  const yukleyici = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const url = siteAdresi(glb);
  const [gltf, bilgi] = await Promise.all([
    yukleyici.loadAsync(url),
    fetch(siteAdresi(bilgiYolu)).then((y) => {
      if (!y.ok) throw new Error(`${bilgiYolu}: ${y.status}`);
      return y.json() as Promise<KarakterBilgisi>;
    }),
  ]);

  const kok: Object3D = gltf.scene;
  kok.name = 'oyuncu-modeli';
  let ucgen = 0;
  kok.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    // İskeletli meshin sınır küresi dinlenme duruşundan; kamera hep yakında olduğu için kırpılmaz
    m.frustumCulled = false;
    const g = m.geometry;
    ucgen += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });

  const klipler = {} as Record<HareketKlibi, AnimationClip>;
  for (const ad of KLIPLER) {
    const k = gltf.animations.find((c) => c.name === ad);
    if (!k) throw new Error(`${glb}: '${ad}' klibi yok`);
    klipler[ad] = k;
  }
  const hiz = bilgi.adim_hizi_m_sn ?? bilgi.adimHizi ?? {};
  const adimHizi = { yuru: hiz.yuru ?? NaN, kos: hiz.kos ?? NaN, hizli_kos: hiz.hizli_kos ?? NaN };
  for (const [ad, v] of Object.entries(adimHizi)) {
    if (!(v > 0)) throw new Error(`${bilgiYolu}: adım hızı yok ya da geçersiz (${ad})`);
  }
  // Ayak teması, kök hâlâ dinlenme pozundayken ölçülür (≈ 10–20 ms; ölçüm kendi mixer'ını bırakır)
  let adim: Record<YuruyusKlibi, AdimOlcumu> | null = null;
  try {
    adim = yuruyusOlc(kok, { yuru: klipler.yuru, kos: klipler.kos, hizli_kos: klipler.hizli_kos }, 120);
  } catch (h) {
    console.warn(`${glb}: ayak teması ölçülemedi; tek oranlı oynatma:`, h);
  }
  const ayakFazi = adim
    ? { yuru: adim.yuru.solAyakFazi, kos: adim.kos.solAyakFazi, hizli_kos: adim.hizli_kos.solAyakFazi }
    : { ...bilgi.ayak_fazi };
  return {
    model: { kok, mixer: new AnimationMixer(kok), boy: bilgi.boy ?? bilgi.boy_m ?? 1.8, klipler, adimHizi },
    bilgi,
    ucgen,
    url,
    adim,
    ayakFazi,
  };
}
