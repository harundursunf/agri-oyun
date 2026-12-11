// Arazi sistemi (MIMARI.md §6.5; arayüz AraziSistemi, §6.4). P4.
//
// Akış:
//   hazirla: liste.json'lar → işçi(ler) → doku havuzları, detay dokuları, malzeme → kökler ve zorunlu ince bölge.
//   guncelle (her kare): kamera → LOD seçimi (lod.ts) → eksik düğümler işçiden istenir → gelen düğüm ve doku
//     katmanları kare bütçesine (b.kuyruk) yayılarak GPU'ya konur → görünürlük ve çizim sırası.
//   oyuncuKonumu: 3×3 z=10 zorunlu ince bölge; hazır olan parçalar fizikte (carpismaBagla).
//   yukseklik: zorunlu bölgede ya da kurulu en ince düğümde aynı üçgenlerle (GB-KD).
//
// Çizim: bütün düğümler TEK BatchedMesh'te ve tek malzemeyle (WEBGL_multi_draw varsa tek çizim çağrısı).
// Düğüm başına renk/örtü katmanı ve UV dönüşümü örnek matrisinin kullanılmayan 3×3 kısmında (malzeme.ts);
// köşe başına yalnız konum (Float32) ve normal (Int8) var. Düğümler sahne kökünün çocuğu olan `grup`
// altındadır; grup kaydırılmaz, kayan orijinde her düğümün ötelemesi güncellenir (MIMARI.md §4.4).
//
// Test kancası (?test): arazi.ozet, arazi.yukseklik, arazi.ufukAcisi, arazi.bakis, arazi.kamera, arazi.anaIs,
// arazi.secim. ?test&catlak: arka plan saf magenta, sis kapalı (P1'in görseli de aynısını yapar).

import {
  BatchedMesh, BufferAttribute, BufferGeometry, Color, Frustum, Group, Matrix4, Sphere, Vector3, Box3,
  type PerspectiveCamera,
} from 'three';
import { IZGARA, type CarpismaParcasi, type KarKurali, type KaroAdresi, type KatmanListesi, type UtmNokta } from '../../../../ortak/sozlesme.ts';
import { karoAnahtari, kenar, parcaYuksekligi } from '../../../../ortak/izgara.ts';
import { siteAdresi } from '../cekirdek/adres.ts';
import type { AraziSistemi, DunyaBaglami } from '../cekirdek/arayuzler.ts';
import { etekDerinligi, izgaraKoseSayisi, koseSayisi, paylasilanIndis } from './agKur.ts';
import { detayYukle, type DetayTakimi } from './detay.ts';
import { dokuHavuzuKur, type DokuHavuzu } from './havuz.ts';
import type { DokuYaniti, DugumYaniti, IsciIstegi, IsciYaniti, KurIletisi, OzetYaniti, VeriKaynagi } from './isciProtokol.ts';
import { VARSAYILAN_KAR, karKuraliOku } from './kar.ts';
import { INCE_Z, ONYUKLEME_CEZASI, bosSecim, lodSec, zorunluBolge, zorunluIcinde, zorunluyuKeser, type LodAyari, type Sinir, type ZorunluBolge } from './lod.ts';
import { araziMalzemesiKur, type AraziMalzemesi } from './malzeme.ts';
import { enDerinKaro, sayiAnahtari } from './ornekle.ts';
import { sentetikKarolar } from './sentetikVeri.ts';
import { ornekMesafeleri, ufukAcisi as ufukHesapla } from './ufuk.ts';

type CarpismaHedefi = Parameters<AraziSistemi['carpismaBagla']>[0];

/**
 * BatchedMesh yuva sayısı (aynı anda kurulu düğüm üst sınırı): çizilen düğümler + ataları (LOD'da ebeveyn
 * yedeği) + zorunlu bölge. Başlangıçta 5 yönde en çok çizilen düğüm (lod.test.ts): düşük 119, orta 165,
 * yüksek 228; atalarla ≈ 4/3 katı ve pay [ölçüm + tahmin].
 */
const YUVA = { dusuk: 224, orta: 288, yuksek: 384 } as const;
/** Görüş konisi dışında da önyüklenen yarıçap (m) [tahmin: zorunlu 3×3 ince alanın ötesinde, kamera dönünce
 *  orta mesafedeki arazinin kaba başlayıp incelmesini önlemek için; yuva bütçesi aşılırsa önce bunlar çıkar] */
const ONYUKLEME_M = 1000;
/** Geomorph başlangıcı, bitiş uzaklığının oranı [oyun ayarı] */
const MORF_BASLANGIC = 0.7;
/** ?morf=0: titreşim tanısı için yumuşak geçiş kapalı */
/** ?onyukle=0: tanı için önyükleme kapalı */
const ONYUKLEME_KAPALI = typeof location !== 'undefined' && new URLSearchParams(location.search).get('onyukle') === '0';
const MORF_KAPALI = typeof location !== 'undefined' && new URLSearchParams(location.search).get('morf') === '0';
/** Yuvaların bu oranı doluysa önyükleme yapılmaz: görünen arazinin yeri hiç daralmasın */
const ONYUKLEME_YUVA_ORANI = 0.7;
/** İşçide aynı anda bekleyen istek üst sınırı (işçi başına) */
const ISCI_KUYRUK = 8;
const RENK_EN_DERIN_Z = 5;

interface Dugum {
  s: number; z: number; x: number; y: number;
  durum: 'bekliyor' | 'hazir' | 'hata';
  yuzey: CarpismaParcasi | null;
  hMin: number; hMax: number;
  merkezE: number; merkezN: number; tabanH: number;
  yuva: number;
  renkKatman: number; renkKaro: KaroAdresi | null;
  ortuKatman: number; ortuKaro: KaroAdresi | null;
  geometriTamam: boolean;
  /** Kısmi çizim maskesi (lod.ts LodSecimi.maske); örnek matrisinde */
  maske: number;
  son: number;
}

interface Yuva { geometri: number; ornek: number; dugum: number }

interface Istek { coz: (y: IsciYaniti) => void; isci: number }

/** Karo kümesi + kaynağı */
interface Katman { kume: Set<number>; liste: KatmanListesi | null }

function kumeKur(karolar: Record<string, [number, number][]>): Set<number> {
  const s = new Set<number>();
  for (const [z, l] of Object.entries(karolar)) for (const [x, y] of l) s.add(sayiAnahtari(Number(z), x, y));
  return s;
}

/** WebGL çizicisi yazılımla mı çalışıyor (SwiftShader, llvmpipe, Microsoft Basic Render) */
function yazilimCiziciMi(renderer: { getContext(): WebGLRenderingContext | WebGL2RenderingContext }): boolean {
  try {
    const gl = renderer.getContext();
    const uzanti = gl.getExtension('WEBGL_debug_renderer_info');
    const ad = String(gl.getParameter(uzanti ? uzanti.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(ad);
  } catch {
    return false;
  }
}

function anahtardan(s: number): { z: number; x: number; y: number } {
  const y = s % 1024;
  const r = (s - y) / 1024;
  const x = r % 1024;
  return { z: (r - x) / 1024, x, y };
}

export function araziKur(b: DunyaBaglami): AraziSistemi {
  const parametre = new URLSearchParams(location.search);
  const catlak = parametre.has('test') && parametre.has('catlak');
  // Yazılım çizicide (GPU yok ya da kara listede: SwiftShader, llvmpipe) detay dokuları ve anizotropik süzme
  // kapalı; makro renk, örtü, ışık ve sis aynı. ?detay=1 zorla açar, ?detay=0 kapatır.
  const yazilimCizici = yazilimCiziciMi(b.renderer);
  const detayParam = parametre.get('detay');
  const detayAcik = detayParam === '1' ? true : detayParam === '0' ? false : !yazilimCizici;
  const anizotropi = yazilimCizici ? 1 : Math.min(8, b.renderer.capabilities.getMaxAnisotropy());
  const kademe = b.kademe;
  const hucre = kademe.dugumHucre;
  const analitik = b.veriKoku === '';

  const grup = new Group();
  grup.name = 'arazi';
  b.sahne.add(grup);

  // --- Durum -----------------------------------------------------------------------------------------
  const dugumler = new Map<number, Dugum>();
  const karoSinirlari = new Map<number, Sinir>();
  let yuks: Katman = { kume: new Set(), liste: null };
  let renk: Katman & { uret: boolean } = { kume: new Set(), liste: null, uret: true };
  let ortu: Katman & { uret: boolean } = { kume: new Set(), liste: null, uret: true };
  /** Düğüm anahtarı → içindeki en derin yükseklik karosunun z'si */
  const icDerinlik = new Map<number, number>();
  let karKurali: KarKurali = { ...VARSAYILAN_KAR };

  let isciler: Worker[] = [];
  const istekler = new Map<number, Istek>();
  const isciYuku: number[] = [];
  let istekNo = 0;
  let olayBekleyen: (() => void) | null = null;

  let renkHavuzu: DokuHavuzu | null = null;
  let ortuHavuzu: DokuHavuzu | null = null;
  let malzeme: AraziMalzemesi | null = null;
  let detay: DetayTakimi | null = null;
  let orgu: BatchedMesh | null = null;
  const yuvalar: Yuva[] = [];
  const bosYuvalar: number[] = [];
  let yuvaSiniri: number = YUVA[kademe.ad];
  let ornekMesafe = new Float64Array(0);
  const cizilenYuvalar = new Set<number>();

  /** Renk/örtü karosu isteği yolda mı (karo anahtarı) */
  const katmanYolda = new Set<string>();

  let kare = 0;
  let hazirlaniyor = false;
  let kuruldu: Promise<void> | null = null;
  let birakildi = false;
  let zorunlu: ZorunluBolge | null = null;
  let hedef: CarpismaHedefi | null = null;
  const fizikte = new Map<string, CarpismaParcasi>();
  const secim = bosSecim();
  let sonIstekSayisi = 0;
  /** Son seçimde yuva kalmadığı için başlatılamayan düğüm sayısı */
  let yuvaYetmedi = 0;
  let bekleyenIs = 0;
  let katmanGonderimiBekliyor = false;
  const tamamlanacak = new Set<number>();
  const sabitlenen = new Set<number>();
  /** Oyuncunun son konumu (yer açarken uzaklık için) */
  let oyuncuE = 0;
  let oyuncuN = 0;
  let isciOzeti: Omit<OzetYaniti, 'no' | 'tur'> = { karo: 0, bayt: 0, cikarilan: 0, indirilen: 0, indirilenBayt: 0 };
  let sonOzetKare = -1_000;
  let bakis: { konum: UtmNokta; hedef: UtmNokta } | null = null;
  /** Ana iş parçacığında karo başına iş (ms) */
  const anaIs = { dugum: [] as number[], katman: [] as number[], gonderim: [] as number[], isciDugumMs: [] as number[], guncelle: [] as number[] };
  const olcumEkle = (d: number[], x: number) => {
    if (d.length >= 4_000) d.splice(0, 2_000);
    d.push(x);
  };
  const multiDraw = b.renderer.extensions.has('WEBGL_multi_draw');

  const gecici = {
    v: new Vector3(), m: new Matrix4(), kutu: new Box3(), frustum: new Frustum(), pm: new Matrix4(),
    aralik: { vertexStart: 0, vertexCount: 0, reservedVertexCount: 0, indexStart: 0, indexCount: 0, reservedIndexCount: 0, start: 0, count: 0 },
  };
  let sonKamera: PerspectiveCamera | null = null;
  const MAGENTA = new Color(1, 0, 1);

  // --- İşçi -----------------------------------------------------------------------------------------
  function isciIste<T extends IsciYaniti>(i: IsciIstegi): Promise<T> {
    // En az yüklü işçi
    let en = 0;
    for (let k = 1; k < isciler.length; k++) if (isciYuku[k] < isciYuku[en]) en = k;
    isciYuku[en]++;
    return new Promise<T>((coz, reddet) => {
      istekler.set(i.no, {
        isci: en,
        coz: (y) => {
          if (y.tur === 'hata') reddet(new Error(y.hata));
          else coz(y as T);
        },
      });
      isciler[en].postMessage(i);
    });
  }

  function isciYanitla(ev: MessageEvent<IsciYaniti>): void {
    const y = ev.data;
    const ist = istekler.get(y.no);
    if (!ist) return;
    istekler.delete(y.no);
    isciYuku[ist.isci]--;
    ist.coz(y);
    if (!birakildi) pompala();
    olayBekleyen?.();
  }

  const yeniNo = () => ++istekNo;
  const yoldaki = () => istekler.size;

  /** İş: hazırlık sırasında hemen, sonra kare bütçesine */
  function isEkle(f: () => void, oncelik: number): void {
    if (hazirlaniyor) {
      f();
      return;
    }
    bekleyenIs++;
    b.kuyruk.ekle(() => {
      bekleyenIs--;
      if (!birakildi) f();
    }, oncelik);
  }

  // --- Liste ve kurulum -------------------------------------------------------------------------------
  async function listeOku(katman: 'yuks' | 'ortu' | 'renk'): Promise<KatmanListesi | null> {
    const r = await fetch(siteAdresi(`${b.veriKoku}${katman}/liste.json`)).catch(() => null);
    if (!r?.ok || /\btext\/html\b/i.test(r.headers.get('content-type') ?? '')) return null;
    const j = (await r.json().catch(() => null)) as KatmanListesi | null;
    return j && typeof j === 'object' && j.karolar && typeof j.karolar === 'object' ? j : null;
  }

  function icDerinlikKur(): void {
    icDerinlik.clear();
    for (const s of yuks.kume) {
      const a = anahtardan(s);
      for (let z = a.z - 1; z >= 0; z--) {
        const f = a.z - z;
        const k = sayiAnahtari(z, Math.floor(a.x / 2 ** f), Math.floor(a.y / 2 ** f));
        if ((icDerinlik.get(k) ?? -1) < a.z) icDerinlik.set(k, a.z);
      }
    }
  }

  async function kur(): Promise<void> {
    let kaynak: VeriKaynagi;
    if (analitik) {
      yuks = { kume: kumeKur(sentetikKarolar('yuks')), liste: null };
      renk = { kume: kumeKur(sentetikKarolar('renk')), liste: null, uret: true };
      ortu = { kume: kumeKur(sentetikKarolar('ortu')), liste: null, uret: true };
      kaynak = { tur: 'analitik' };
    } else {
      const [ly, lr, lo] = await Promise.all([listeOku('yuks'), listeOku('renk'), listeOku('ortu')]);
      if (!ly) throw new Error(`Arazi verisi yok: ${b.veriKoku}yuks/liste.json okunamadı (npm run arazi ya da npm run sentetik)`);
      yuks = { kume: kumeKur(ly.karolar), liste: ly };
      // P3 verisi yoksa renk ve örtü işçide yükseklikten üretilir
      if (lr) renk = { kume: kumeKur(lr.karolar), liste: lr, uret: false };
      else {
        const k = new Set<number>();
        for (const s of yuks.kume) if (anahtardan(s).z <= RENK_EN_DERIN_Z) k.add(s);
        renk = { kume: k, liste: null, uret: true };
      }
      if (lo) {
        ortu = { kume: kumeKur(lo.karolar), liste: lo, uret: false };
        karKurali = karKuraliOku((lo.uretim?.parametre as Record<string, unknown> | undefined)?.kar) ?? karKurali;
      } else {
        const k = new Set<number>();
        for (const s of yuks.kume) if (anahtardan(s).z === IZGARA.veriZ) k.add(s);
        ortu = { kume: k, liste: null, uret: true };
      }
      kaynak = { tur: 'ag', kok: siteAdresi(b.veriKoku), renkVar: !!lr, ortuVar: !!lo };
    }
    icDerinlikKur();

    const sayi = kademe.ad === 'yuksek' ? 2 : 1;
    const kurIleti: KurIletisi = { tur: 'kur', kaynak, karoBellekBayt: Math.round((kademe.karoBellekMB * 1024 * 1024) / sayi) };
    for (let i = 0; i < sayi; i++) {
      const w = new Worker(new URL('./isci.ts', import.meta.url), { type: 'module', name: `arazi-isci-${i}` });
      w.onmessage = isciYanitla;
      w.onerror = (e) => console.error('arazi işçisi hatası:', e.message);
      w.postMessage(kurIleti);
      isciler.push(w);
      isciYuku.push(0);
    }

    renkHavuzu = dokuHavuzuKur(kademe.renkHavuzu, kademe.renkBoyu, true);
    ortuHavuzu = dokuHavuzuKur(kademe.ortuHavuzu, IZGARA.hucre + 1 + 2 * IZGARA.onluk, false);
    renkHavuzu.doku.anisotropy = anizotropi;
    b.renderer.initTexture(renkHavuzu.doku);
    b.renderer.initTexture(ortuHavuzu.doku);

    const normalli = kademe.detayHaritalar !== 'diff';
    malzeme = araziMalzemesiKur(renkHavuzu.doku, ortuHavuzu.doku, normalli);
    malzeme.karAyarla(karKurali);
    const o = b.orijin.orijin;
    malzeme.orijinAyarla(o.e, o.n, o.h);
    if (detayAcik) try {
      detay = await detayYukle({
        renderer: b.renderer, varlik: b.varlik, veriKoku: b.veriKoku, analitik, istenenBoy: kademe.detayBoyu, normalli, anizotropi,
        isteyici: async (i) => (await isciIste<DokuYaniti>({ tur: 'doku', no: yeniNo(), url: i.url, uret: i.uret, boy: i.boy })).rgba,
      });
      malzeme.detayAyarla(detay.diff, detay.nor, detay.olcekM, detay.ortalama, detay.karRengi);
    } catch (h) {
      console.warn('arazi: detay dokuları yüklenemedi; yalnız makro renk', h);
    }

    // BatchedMesh: yuva başına sabit köşe ve indis
    const kose = koseSayisi(hucre);
    const indis = paylasilanIndis(hucre);
    orgu = new BatchedMesh(yuvaSiniri, yuvaSiniri * kose, yuvaSiniri * indis.length, malzeme.malzeme);
    orgu.name = 'arazi-dugumleri';
    orgu.frustumCulled = false; // görünürlük LOD'da
    orgu.perObjectFrustumCulled = false; // örnek matrisinin 3×3'ü veri taşır; three'nin küre testi kullanılamaz
    orgu.sortObjects = true;
    // Öğelerde örnek kimliği 'index' alanında (three r187; tiplerde yok)
    orgu.customSort = function (liste) {
      (liste as unknown as { index: number }[]).sort((a, c) => ornekMesafe[a.index] - ornekMesafe[c.index]);
    };
    orgu.castShadow = false;
    orgu.receiveShadow = true;
    orgu.matrixAutoUpdate = false;
    orgu.raycast = () => {}; // örnek matrisleri veri taşıdığı için three'nin ışın testi anlamsız; fizik Rapier'de
    grup.add(orgu);
    ornekMesafe = new Float64Array(yuvaSiniri);
    indisOzniteligi = new BufferAttribute(indis, 1);
  }

  let indisOzniteligi: BufferAttribute | null = null;
  const kureSablonu = new Sphere(new Vector3(), 1);

  // --- Düğüm verisi -----------------------------------------------------------------------------------
  /** Örnek matrisi: sütun 0 renk (u0, v0, ölçek, katman), sütun 1 örtü, sütun 3 öteleme */
  function dugumMatrisi(d: Dugum, m: Matrix4): Matrix4 {
    const e = m.elements;
    e.fill(0);
    if (d.renkKaro && d.renkKatman >= 0) {
      const kT = kenar(d.renkKaro.z);
      const e0 = IZGARA.kokE + d.renkKaro.x * kT;
      const n0 = IZGARA.kokN + d.renkKaro.y * kT;
      e[0] = (2 + (508 * (d.merkezE - e0)) / kT) / 512;
      e[1] = (2 + 508 * (1 - (d.merkezN - n0) / kT)) / 512;
      e[2] = 508 / (512 * kT);
      e[3] = d.renkKatman;
    } else {
      e[3] = -1;
    }
    if (d.ortuKaro && d.ortuKatman >= 0) {
      const kT = kenar(d.ortuKaro.z);
      const aralik = kT / IZGARA.hucre;
      const e0 = IZGARA.kokE + d.ortuKaro.x * kT;
      const n0 = IZGARA.kokN + d.ortuKaro.y * kT;
      const n = IZGARA.hucre + 1 + 2 * IZGARA.onluk;
      e[4] = ((d.merkezE - e0) / aralik + IZGARA.onluk + 0.5) / n;
      e[5] = ((d.merkezN - n0) / aralik + IZGARA.onluk + 0.5) / n;
      e[6] = 1 / (n * aralik);
      e[7] = d.ortuKatman;
    } else {
      e[7] = -1;
    }
    // Sütun 2: geomorph aralığı (m, kameradan köşeye). Düğüm, üst düğümün bölünme sınırında (lod.ts: üst düğüm
    // d < K · 2k iken bölünür) üst düğümün şekline varmış olmalı: bitiş K · 2k, başlangıç bunun %70’i.
    const bitis = MORF_KAPALI ? 0 : kademe.lodKatsayisi * 2 * kenar(d.z);
    e[8] = bitis * MORF_BASLANGIC;
    e[9] = bitis;
    e[10] = d.maske; // kısmi çizim: çocukları çizilen çeyrekler (lod.ts maske)
    const o = b.orijin.orijin;
    e[12] = d.merkezE - o.e;
    e[13] = d.tabanH - o.h;
    e[14] = -(d.merkezN - o.n);
    e[15] = 1;
    return m;
  }

  function yuvaAl(): number {
    if (!orgu || !indisOzniteligi || !malzeme) return -1;
    const y = bosYuvalar.pop();
    if (y !== undefined) return y;
    if (yuvalar.length >= yuvaSiniri) return -1;
    // İlk kullanımda yuva ayrılır (şablon geometriyle)
    const kose = koseSayisi(hucre);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(kose * 3), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(kose * 3), 3, true));
    g.setAttribute('agriEbeveyn', new BufferAttribute(new Float32Array(kose), 1));
    g.setIndex(indisOzniteligi);
    g.boundingSphere = kureSablonu;
    const geometri = orgu.addGeometry(g, kose, indisOzniteligi.count);
    const ornek = orgu.addInstance(geometri);
    orgu.setVisibleAt(ornek, false);
    yuvalar.push({ geometri, ornek, dugum: -1 });
    return yuvalar.length - 1;
  }

  function yuvaBirak(d: Dugum): void {
    if (d.yuva < 0) return;
    const y = yuvalar[d.yuva];
    if (orgu && cizilenYuvalar.has(d.yuva)) {
      orgu.setVisibleAt(y.ornek, false);
      cizilenYuvalar.delete(d.yuva);
    }
    y.dugum = -1;
    bosYuvalar.push(d.yuva);
    d.yuva = -1;
  }

  function dugumSil(d: Dugum): void {
    yuvaBirak(d);
    renkHavuzu?.birak(d.renkKatman);
    ortuHavuzu?.birak(d.ortuKatman);
    d.renkKatman = d.ortuKatman = -1;
    tamamlanacak.delete(d.s);
    dugumler.delete(d.s);
    const a = karoAnahtari(d);
    if (fizikte.has(a)) {
      fizikte.delete(a);
      hedef?.cikar(a);
    }
  }

  /** Renk ya da örtü katmanını ayırır ve gerekiyorsa ister. Dönen katman −1 ise yedeğe düşülür. */
  function katmanHazirla(tur: 'renk' | 'ortu', karo: KaroAdresi): number {
    const havuz = tur === 'renk' ? renkHavuzu! : ortuHavuzu!;
    const s = sayiAnahtari(karo.z, karo.x, karo.y);
    const k = havuz.ayir(s, kare);
    if (k < 0) return -1;
    const anahtar = `${tur}:${s}`;
    if (!havuz.hazirMi(k) && !katmanYolda.has(anahtar)) {
      katmanYolda.add(anahtar);
      const kat = tur === 'renk' ? renk : ortu;
      // Üretimde yükseklik karosu: aynı adres ya da onu kapsayan en derin
      const yk = kat.uret ? enDerinKaro(karo, yuks.kume) : null;
      const istek: IsciIstegi = tur === 'renk'
        ? { tur: 'renk', no: yeniNo(), adres: karo, boy: havuz.boy, uret: kat.uret, yuks: yk }
        : { tur: 'ortu', no: yeniNo(), adres: karo, uret: kat.uret, yuks: yk };
      isciIste<DokuYaniti>(istek).then(
        (y) => {
          isEkle(() => {
            const t0 = performance.now();
            // Katman bu arada başka karoya verildiyse yazma
            const yazildi = havuz.bul(s) === k;
            if (yazildi) havuz.yaz(k, y.seviyeler);
            katmanYolda.delete(anahtar);
            olcumEkle(anaIs.katman, performance.now() - t0);
            // Gönderim ayrı iş (bir karede gelen katmanlar birlikte); süresi anaIs.gonderim'de
            if (yazildi) katmanGonderimiPlanla();
          }, 1);
        },
        (h: unknown) => {
          katmanYolda.delete(anahtar);
          console.warn(`arazi: ${tur} ${karoAnahtari(karo)} alınamadı; yedek renk/örtü`, h);
          // Bu katmanı bekleyen düğümler yedeğe düşer (yoksa hazır olmazlar ve arazi hiç boşa çıkmaz)
          for (const d of dugumler.values()) {
            if (d.durum !== 'bekliyor') continue;
            if (tur === 'renk' && d.renkKatman === k) {
              havuz.birak(k);
              d.renkKatman = -1;
              d.renkKaro = null;
            } else if (tur === 'ortu' && d.ortuKatman === k) {
              havuz.birak(k);
              d.ortuKatman = -1;
              d.ortuKaro = null;
            }
          }
          for (const x of [...tamamlanacak]) tamamlaDene(x);
        },
      );
    }
    return k;
  }

  /**
   * Karonun katmanı; havuz doluysa (bütün katmanların başvurusu var) havuzda zaten bulunan kaba atası
   * kullanılır, o da yoksa −1 (yedek renk ya da varsayılan örtü).
   */
  function katmanSec(tur: 'renk' | 'ortu', karo: KaroAdresi): [number, KaroAdresi | null] {
    const k = katmanHazirla(tur, karo);
    if (k >= 0) return [k, karo];
    const havuz = tur === 'renk' ? renkHavuzu! : ortuHavuzu!;
    const kume = tur === 'renk' ? renk.kume : ortu.kume;
    for (let z = karo.z - 1; z >= 0; z--) {
      const f = karo.z - z;
      const a = { z, x: Math.floor(karo.x / 2 ** f), y: Math.floor(karo.y / 2 ** f) };
      const s = sayiAnahtari(a.z, a.x, a.y);
      if (!kume.has(s) || havuz.bul(s) < 0) continue;
      const ka = katmanHazirla(tur, a);
      if (ka >= 0) return [ka, a];
    }
    return [-1, null];
  }

  function katmanGonderimiPlanla(): void {
    if (hazirlaniyor) {
      gonder();
      return;
    }
    if (katmanGonderimiBekliyor) return;
    katmanGonderimiBekliyor = true;
    isEkle(() => {
      katmanGonderimiBekliyor = false;
      gonder();
    }, 0);
  }

  function gonder(): void {
    const t0 = performance.now();
    const n = (renkHavuzu?.gonder(b.renderer) ?? 0) + (ortuHavuzu?.gonder(b.renderer) ?? 0);
    if (n > 0) olcumEkle(anaIs.gonderim, (performance.now() - t0) / n);
    for (const s of tamamlanacak) tamamlaDene(s);
  }

  function tamamlaDene(s: number): void {
    const d = dugumler.get(s);
    if (!d || d.durum !== 'bekliyor' || !d.geometriTamam) return;
    if (d.renkKatman >= 0 && !renkHavuzu!.hazirMi(d.renkKatman)) return;
    if (d.ortuKatman >= 0 && !ortuHavuzu!.hazirMi(d.ortuKatman)) return;
    d.durum = 'hazir';
    tamamlanacak.delete(s);
    // Katmanlar artık hazır: örnek matrisini (katmanlarla) yaz
    if (orgu && d.yuva >= 0) orgu.setMatrixAt(yuvalar[d.yuva].ornek, dugumMatrisi(d, gecici.m));
    parcaEkle(d);
  }

  /** Düğüm isteği başlatır; yuva (ya da veri) yoksa false */
  /**
   * Yuva yoksa yer açar: bu karede çizilmeyen, oyuncunun zorunlu ince bölgesinde olmayan, kök olmayan hazır
   * düğümlerden oyuncuya en uzak olanı çıkarır. Zorunlu istek (oyuncunun altı) her durumda yer bulur; diğer
   * istekler yalnız kendisinden daha uzaktaki bir düğümü çıkarabilir; önyükleme istekleri hiç çıkaramaz.
   * Ölçüm (tani-gomulme): yuvalar ataları ve önyüklemeyle dolunca oyuncunun altına kaba düğüm çiziliyordu
   * (8 m’ye varan yükseklik farkı, "araziye gömülme" ve kamera dönünce "gidip gelme").
   */
  function yerAc(oncelik: number): boolean {
    // Yalnız zorunlu istek (oyuncunun altı) yer açar. Diğerleri açsaydı tutulan önyükleme düğümleri atılıp yeniden
    // istenir, sonsuz döngü olurdu (bosta() hiç gelmez). Önce bu karede hiç kullanılmayanlar, sonra uzaktakiler.
    if (oncelik > -1e8) return false;
    void ONYUKLEME_CEZASI;
    let kurban: Dugum | null = null;
    let enIyi = -Infinity;
    for (const d of dugumler.values()) {
      if (d.durum !== 'hazir' || d.z <= 3 || d.yuva < 0 || sabitlenen.has(d.s)) continue;
      if (cizilenYuvalar.has(d.yuva)) continue;
      if (zorunlu && zorunluyuKeser(zorunlu, d.z, d.x, d.y)) continue;
      const u = Math.hypot(d.merkezE - oyuncuE, d.merkezN - oyuncuN) + (d.son < kare ? 1e9 : 0);
      if (u > enIyi) {
        enIyi = u;
        kurban = d;
      }
    }
    if (!kurban) return false;
    dugumSil(kurban);
    return true;
  }

  function dugumBaslat(z: number, x: number, y: number, oncelik = Infinity): boolean {
    const s = sayiAnahtari(z, x, y);
    if (dugumler.has(s)) return true;
    const adres = { z, x, y };
    const yk = enDerinKaro(adres, yuks.kume);
    if (!yk) return false;
    let yuva = yuvaAl();
    if (yuva < 0 && yerAc(oncelik)) yuva = yuvaAl();
    if (yuva < 0) return false; // yer yok: ebeveyn çizilmeye devam eder
    const d: Dugum = {
      s, z, x, y, durum: 'bekliyor', yuzey: null, hMin: 0, hMax: 0, merkezE: 0, merkezN: 0, tabanH: 0,
      yuva, renkKatman: -1, renkKaro: null, ortuKatman: -1, ortuKaro: null, geometriTamam: false, son: kare, maske: 0,
    };
    yuvalar[yuva].dugum = s;
    dugumler.set(s, d);
    const rk = enDerinKaro(adres, renk.kume, RENK_EN_DERIN_Z);
    if (rk) [d.renkKatman, d.renkKaro] = katmanSec('renk', rk);
    const ok = enDerinKaro(adres, ortu.kume);
    if (ok) [d.ortuKatman, d.ortuKaro] = katmanSec('ortu', ok);
    isciIste<DugumYaniti>({ tur: 'dugum', no: yeniNo(), adres, hucre, yuks: yk }).then(
      (yan) => {
        karoSinirlari.set(sayiAnahtari(yk.z, yk.x, yk.y), yan.karoSinir);
        olcumEkle(anaIs.isciDugumMs, yan.sureMs);
        isEkle(() => dugumKoy(s, yan), 2);
      },
      (h: unknown) => {
        const dd = dugumler.get(s);
        if (dd) dd.durum = 'hata';
        console.warn(`arazi: düğüm ${z}/${x}/${y} kurulamadı`, h);
      },
    );
    return true;
  }

  /** İşçiden gelen ağı yuvaya koyar (ana iş parçacığı; ölçülür) */
  function dugumKoy(s: number, y: DugumYaniti): void {
    const d = dugumler.get(s);
    if (!d || !orgu || d.yuva < 0) return;
    const t0 = performance.now();
    d.merkezE = y.merkezE;
    d.merkezN = y.merkezN;
    d.tabanH = y.tabanH;
    d.hMin = y.hMin;
    d.hMax = y.hMax;
    d.yuzey = y.yuzey;
    // Yuvanın köşe aralığına doğrudan yazılır: indis yuva ayrılırken bir kez kopyalandı (bütün düğümlerde
    // aynı), setGeometryAt'in her seferki 26 bin indis kopyası gereksiz. Küre: three'nin küre testi kapalı,
    // sıralama kendi mesafemizle (customSort).
    const yv = yuvalar[d.yuva];
    const aralik = orgu.getGeometryRangeAt(yv.geometri, gecici.aralik);
    const geo = orgu.geometry;
    for (const [ad, veri, boyut] of [['position', y.konum, 3], ['normal', y.normal, 3], ['agriEbeveyn', y.ebeveyn, 1]] as const) {
      const oz = geo.getAttribute(ad) as BufferAttribute;
      (oz.array as Float32Array | Int8Array).set(veri, aralik.vertexStart * boyut);
      oz.addUpdateRange(aralik.vertexStart * boyut, veri.length);
      oz.needsUpdate = true;
    }
    orgu.setMatrixAt(yv.ornek, dugumMatrisi(d, gecici.m));
    d.geometriTamam = true;
    tamamlanacak.add(s);
    tamamlaDene(s);
    olcumEkle(anaIs.dugum, performance.now() - t0);
  }

  // --- Zorunlu ince bölge ve fizik --------------------------------------------------------------------
  function parcaEkle(d: Dugum): void {
    if (d.z !== INCE_Z || !d.yuzey || d.durum !== 'hazir' || !zorunluIcinde(zorunlu, d.x, d.y)) return;
    const a = d.yuzey.anahtar;
    if (fizikte.has(a)) return;
    fizikte.set(a, d.yuzey);
    hedef?.ekle(d.yuzey);
  }

  function zorunluGuncelle(): void {
    for (const [a, p] of [...fizikte]) {
      const x = Math.round((p.koseE - IZGARA.kokE) / kenar(INCE_Z));
      const y = Math.round((p.koseN - IZGARA.kokN) / kenar(INCE_Z));
      if (!zorunluIcinde(zorunlu, x, y)) {
        fizikte.delete(a);
        hedef?.cikar(a);
      }
    }
    if (!zorunlu) return;
    for (let y = zorunlu.y0; y <= zorunlu.y1; y++) {
      for (let x = zorunlu.x0; x <= zorunlu.x1; x++) {
        const d = dugumler.get(sayiAnahtari(INCE_Z, x, y));
        if (d) parcaEkle(d);
      }
    }
  }

  // --- LOD --------------------------------------------------------------------------------------------
  const lodAyari: LodAyari = {
    kokler: b.bolge.kokler,
    lodKatsayisi: kademe.lodKatsayisi,
    enDerinZ(z, x, y) {
      const ic = icDerinlik.get(sayiAnahtari(z, x, y)) ?? -1;
      const dis = enDerinKaro({ z, x, y }, yuks.kume)?.z ?? -1;
      return Math.min(INCE_Z, Math.max(ic, dis) + 2);
    },
    sinir(z, x, y, ust, c) {
      const d = dugumler.get(sayiAnahtari(z, x, y));
      if (d && d.geometriTamam) {
        c.hMin = d.hMin - etekDerinligi(kenar(z) / hucre);
        c.hMax = d.hMax;
        return;
      }
      const k = enDerinKaro({ z, x, y }, yuks.kume);
      const ks = k ? karoSinirlari.get(sayiAnahtari(k.z, k.x, k.y)) : undefined;
      if (ks) {
        c.hMin = ks.hMin;
        c.hMax = ks.hMax;
      } else {
        c.hMin = ust.hMin;
        c.hMax = ust.hMax;
      }
    },
    hazir(z, x, y) {
      return dugumler.get(sayiAnahtari(z, x, y))?.durum === 'hazir';
    },
    gorunur: null,
    zorunlu: null,
  };

  /** Son seçimin henüz başlatılmamış istekleri (öncelik sırasıyla); işçiden her yanıt gelince sürdürülür */
  let istekKuyrugu: { z: number; x: number; y: number; oncelik: number }[] = [];

  /**
   * İstenen düğümleri öncelik sırasıyla kuyruğa koyar ve işçi kuyruğu elverdiğince başlatır; kalanlar işçiden
   * yanıt geldikçe başlar (kare hızından bağımsız). Dönen sayı hâlâ beklenen düğümlerdir; yuva kalmadığı için
   * başlatılamayanlar sayılmaz (onların yerine ebeveyn çizilir; yuvaYetmedi'de raporlanır), yoksa arazi hiç
   * boşa çıkmazdı.
   */
  function istekleriBaslat(iste: { z: number; x: number; y: number; oncelik: number }[]): number {
    let bekleyen = 0;
    yuvaYetmedi = 0;
    iste.sort((a, c) => a.oncelik - c.oncelik);
    istekKuyrugu = [];
    for (const i of iste) {
      const d = dugumler.get(sayiAnahtari(i.z, i.x, i.y));
      if (d?.durum === 'hata') continue;
      bekleyen++;
      if (!d) istekKuyrugu.push(i);
    }
    pompala();
    return bekleyen - yuvaYetmedi;
  }

  function pompala(): void {
    const kapasite = ISCI_KUYRUK * Math.max(1, isciler.length);
    while (istekKuyrugu.length > 0 && yoldaki() < kapasite) {
      const i = istekKuyrugu.shift()!;
      if (dugumler.has(sayiAnahtari(i.z, i.x, i.y))) continue;
      if (!dugumBaslat(i.z, i.x, i.y, i.oncelik)) yuvaYetmedi++;
    }
  }

  /** Kullanılan düğümleri ve atalarını işaretler */
  function kullanildi(s: number): void {
    let { z, x, y } = anahtardan(s);
    for (;;) {
      const d = dugumler.get(sayiAnahtari(z, x, y));
      if (d) {
        if (d.son === kare) break; // atalar zaten işaretli
        d.son = kare;
      }
      if (z === 0) break;
      z--;
      x = Math.floor(x / 2);
      y = Math.floor(y / 2);
    }
  }

  /** Yuva sıkışınca kullanılmayan en eski düğümler çıkarılır */
  function temizle(): void {
    if (kare % 120 === 0) {
      for (const d of [...dugumler.values()]) if (d.durum === 'hata' && kare - d.son > 600) dugumSil(d);
    }
    const dolu = yuvalar.length - bosYuvalar.length;
    const esik = yuvaSiniri - 12;
    if (dolu < esik) return;
    // Kökler (z=3) hiç çıkarılmaz: her yerde en az bir kaba yüzey kalsın
    const adaylar = [...dugumler.values()].filter((d) => d.son < kare && d.durum === 'hazir' && !sabitlenen.has(d.s) && d.z > 3);
    adaylar.sort((a, c) => a.son - c.son || c.z - a.z);
    let cikar = Math.max(0, dolu - esik + 16);
    for (const d of adaylar) {
      if (cikar <= 0) break;
      dugumSil(d);
      cikar--;
    }
  }

  function gorunurlukKur(kamera: PerspectiveCamera): LodAyari['gorunur'] {
    kamera.updateMatrixWorld();
    gecici.pm.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    gecici.frustum.setFromProjectionMatrix(gecici.pm, kamera.coordinateSystem, kamera.reversedDepth);
    const o = b.orijin.orijin;
    const ke = o.e + kamera.position.x, kn = o.n - kamera.position.z;
    const gorus = kademe.gorusM;
    return (e0, n0, e1, n1, hMin, hMax) => {
      // Kademenin görüş mesafesinin ötesi sisin içinde: çizilmez
      const dx = ke < e0 ? e0 - ke : ke > e1 ? ke - e1 : 0;
      const dy = kn < n0 ? n0 - kn : kn > n1 ? kn - n1 : 0;
      if (dx * dx + dy * dy > gorus * gorus) return false;
      gecici.kutu.min.set(e0 - o.e, hMin - o.h, -(n1 - o.n));
      gecici.kutu.max.set(e1 - o.e, hMax - o.h, -(n0 - o.n));
      return gecici.frustum.intersectsBox(gecici.kutu);
    };
  }

  /** Önyükleme: kameraya yatayda ONYUKLEME_M’den yakın kutular, görüş konisi dışında da yüklenir (lod.ts yakin) */
  function yakinlikKur(kamera: PerspectiveCamera): LodAyari['yakin'] {
    if (ONYUKLEME_KAPALI || yuvalar.length - bosYuvalar.length > yuvaSiniri * ONYUKLEME_YUVA_ORANI) return null;
    const o = b.orijin.orijin;
    const ke = o.e + kamera.position.x, kn = o.n - kamera.position.z;
    const r2 = ONYUKLEME_M * ONYUKLEME_M;
    return (e0, n0, e1, n1) => {
      const dx = ke < e0 ? e0 - ke : ke > e1 ? ke - e1 : 0;
      const dy = kn < n0 ? n0 - kn : kn > n1 ? kn - n1 : 0;
      return dx * dx + dy * dy < r2;
    };
  }

  function cizimiUygula(): void {
    if (!orgu) return;
    const yeni = new Set<number>();
    const o = b.orijin.orijin;
    const kamera = gecici.v;
    for (const s of secim.ciz) {
      const d = dugumler.get(s);
      if (!d || d.yuva < 0) continue;
      yeni.add(d.yuva);
      const maske = secim.maske.get(s) ?? 0;
      if (maske !== d.maske) {
        d.maske = maske;
        if (d.geometriTamam) orgu.setMatrixAt(yuvalar[d.yuva].ornek, dugumMatrisi(d, gecici.m));
      }
      ornekMesafe[yuvalar[d.yuva].ornek] = Math.hypot(d.merkezE - o.e - kamera.x, d.tabanH - o.h - kamera.y, -(d.merkezN - o.n) - kamera.z);
    }
    for (const y of cizilenYuvalar) if (!yeni.has(y)) orgu.setVisibleAt(yuvalar[y].ornek, false);
    for (const y of yeni) if (!cizilenYuvalar.has(y)) orgu.setVisibleAt(yuvalar[y].ornek, true);
    cizilenYuvalar.clear();
    for (const y of yeni) cizilenYuvalar.add(y);
  }

  // --- Kayan orijin -----------------------------------------------------------------------------------
  const cikKaydirma = b.orijin.kaydirmaDinle(() => {
    const o = b.orijin.orijin;
    malzeme?.orijinAyarla(o.e, o.n, o.h);
    if (!orgu) return;
    for (const d of dugumler.values()) {
      if (d.yuva >= 0 && d.geometriTamam) orgu.setMatrixAt(yuvalar[d.yuva].ornek, dugumMatrisi(d, gecici.m));
    }
  });

  // --- Yükseklik --------------------------------------------------------------------------------------
  function yukseklik(e: number, n: number, kume?: Set<number>): number | null {
    for (let z = INCE_Z; z >= 0; z--) {
      const k = kenar(z);
      const s = sayiAnahtari(z, Math.floor((e - IZGARA.kokE) / k), Math.floor((n - IZGARA.kokN) / k));
      if (kume && !kume.has(s)) continue;
      const d = dugumler.get(s);
      if (d && d.durum === 'hazir' && d.yuzey) {
        const h = parcaYuksekligi(d.yuzey, e, n);
        if (h !== null) return h;
      }
    }
    return null;
  }

  // --- Bekleme yardımcıları ----------------------------------------------------------------------------
  function olayBekle(ms: number): Promise<void> {
    return new Promise((coz) => {
      const t = setTimeout(() => {
        olayBekleyen = null;
        coz();
      }, ms);
      olayBekleyen = () => {
        clearTimeout(t);
        olayBekleyen = null;
        coz();
      };
    });
  }

  /** Verilen LOD ayarıyla seçim yapıp bütün düğümler hazır olana dek bekler (hazırlık ve ufuk testi) */
  async function secimiTamamla(ayar: LodAyari, e: number, n: number, h: number, ilerleme?: (oran: number) => void, sinirMs = 120_000): Promise<number[]> {
    const t0 = performance.now();
    const s = bosSecim();
    for (;;) {
      lodSec(ayar, e, n, h, s);
      for (const k of [...s.ciz, ...s.tut]) {
        kullanildi(k);
        sabitlenen.add(k);
      }
      const bekleyen = istekleriBaslat(s.iste);
      const hazir = s.ciz.length + s.tut.length;
      ilerleme?.(hazir / Math.max(1, hazir + bekleyen));
      if (bekleyen === 0 && yoldaki() === 0 && katmanYolda.size === 0 && tamamlanacak.size === 0) return [...s.ciz, ...s.tut];
      if (performance.now() - t0 > sinirMs) throw new Error(`arazi: seçim ${sinirMs} ms'de tamamlanmadı (${bekleyen} bekleyen)`);
      if (!hazirlaniyor) {
        // Kare döngüsü işleri kuyruktan çalıştırır; burada yalnız beklenir
        await olayBekle(50);
      } else {
        await olayBekle(200);
      }
    }
  }

  // --- Sistem -----------------------------------------------------------------------------------------
  const sistem: AraziSistemi = {
    grup,

    async hazirla(merkez, _yaricap, ilerleme) {
      hazirlaniyor = true;
      try {
        kuruldu ??= kur();
        await kuruldu;
        sistem.oyuncuKonumu(merkez);
        // Kökler ve zorunlu bölge zinciri (LOD katsayısı 0: yalnız zorunlu bölünme); görüş konisinin istediği
        // geri kalanı ilk karelerde gelir, hazır olma (bosta) onu da bekler
        const ayar: LodAyari = { ...lodAyari, lodKatsayisi: 0, gorunur: null, yakin: null, zorunlu };
        await secimiTamamla(ayar, merkez.e, merkez.n, merkez.h + 2, ilerleme);
        sabitlenen.clear();
        ilerleme?.(1);
      } finally {
        hazirlaniyor = false;
      }
    },

    guncelle(kamera) {
      if (!orgu || birakildi) return;
      const t0 = performance.now();
      kare++;
      if (catlak) {
        b.sahne.background = MAGENTA;
        b.sahne.fog = null;
      }
      if (bakis) {
        b.orijin.yerele(bakis.konum, kamera.position);
        kamera.lookAt(b.orijin.yerele(bakis.hedef, gecici.v));
      }
      kamera.updateMatrixWorld();
      sonKamera = kamera;
      const o = b.orijin.orijin;
      gecici.v.copy(kamera.position);
      const ke = o.e + kamera.position.x;
      const kn = o.n - kamera.position.z;
      const kh = o.h + kamera.position.y;
      lodAyari.gorunur = gorunurlukKur(kamera);
      lodAyari.yakin = yakinlikKur(kamera);
      lodAyari.zorunlu = zorunlu;
      lodSec(lodAyari, ke, kn, kh, secim);
      for (const s of secim.ciz) kullanildi(s);
      for (const s of secim.tut) kullanildi(s);
      sonIstekSayisi = istekleriBaslat(secim.iste);
      cizimiUygula();
      temizle();
      olcumEkle(anaIs.guncelle, performance.now() - t0);
      if (kare - sonOzetKare > 60 && isciler.length > 0) {
        sonOzetKare = kare;
        void isciIste<OzetYaniti>({ tur: 'ozet', no: yeniNo() }).then((y) => {
          isciOzeti = { karo: y.karo, bayt: y.bayt, cikarilan: y.cikarilan, indirilen: y.indirilen, indirilenBayt: y.indirilenBayt };
        }, () => undefined);
      }
    },

    oyuncuKonumu(p) {
      oyuncuE = p.e;
      oyuncuN = p.n;
      const z = zorunluBolge(p.e, p.n);
      if (zorunlu && z.x0 === zorunlu.x0 && z.y0 === zorunlu.y0) return;
      zorunlu = z;
      zorunluGuncelle();
    },

    yukseklik: (e, n) => yukseklik(e, n),

    carpismaBagla(h) {
      hedef = h;
      for (const p of fizikte.values()) h.ekle(p);
    },

    bosta() {
      return sonIstekSayisi === 0 && yoldaki() === 0 && bekleyenIs === 0 && katmanYolda.size === 0 && tamamlanacak.size === 0;
    },

    ozet() {
      const kose = koseSayisi(hucre);
      const yuvaBayt = yuvaSiniri * (kose * (12 + 3) + paylasilanIndisBoyu() * (yuvaSiniri * kose > 65_535 ? 4 : 2));
      let yuzeyBayt = 0;
      for (const d of dugumler.values()) if (d.yuzey) yuzeyBayt += d.yuzey.yukseklik.byteLength;
      const havuzBayt = (renkHavuzu?.gpuBayt ?? 0) + (ortuHavuzu?.gpuBayt ?? 0);
      const cizilen = cizilenYuvalar.size;
      return {
        dugum: cizilen,
        veriKaro: isciOzeti.karo,
        jsBayt: yuvaBayt + yuzeyBayt + isciOzeti.bayt,
        gpuBayt: yuvaBayt + havuzBayt + (detay?.gpuBayt ?? 0),
        bekleyen: sonIstekSayisi + yoldaki(),
        cagri: cizilen === 0 ? 0 : multiDraw ? 1 : cizilen,
      };
    },

    birak() {
      birakildi = true;
      cikKaydirma();
      for (const w of isciler) w.terminate();
      isciler = [];
      for (const ist of istekler.values()) ist.coz({ no: -1, tur: 'hata', hata: 'arazi bırakıldı' });
      istekler.clear();
      for (const a of fizikte.keys()) hedef?.cikar(a);
      fizikte.clear();
      if (orgu) {
        grup.remove(orgu);
        orgu.dispose();
        orgu = null;
      }
      malzeme?.dispose();
      renkHavuzu?.dispose();
      ortuHavuzu?.dispose();
      detay?.birak();
      dugumler.clear();
      b.sahne.remove(grup);
    },
  };

  let indisBoyu = -1;
  function paylasilanIndisBoyu(): number {
    if (indisBoyu < 0) indisBoyu = paylasilanIndis(hucre).length;
    return indisBoyu;
  }

  // --- Test kancası -----------------------------------------------------------------------------------
  if (b.test) {
    const yuzde = (x: number[], p: number) => {
      if (x.length === 0) return 0;
      const s = [...x].sort((a, c) => a - c);
      return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
    };
    b.test.islevEkle('arazi.ozet', () => {
      const z: Record<number, number> = {};
      for (const s of secim.ciz) {
        const a = anahtardan(s);
        z[a.z] = (z[a.z] ?? 0) + 1;
      }
      return {
        ...sistem.ozet(),
        altCizim: cizilenYuvalar.size, multiDraw, seviyeler: z, kurulu: dugumler.size, yuva: yuvalar.length - bosYuvalar.length,
        yuvaSiniri, renkKatmani: renkHavuzu?.dolu ?? 0, ortuKatmani: ortuHavuzu?.dolu ?? 0,
        detay: detay?.kaynak ?? null, detayAcik, yazilimCizici, renkUretim: renk.uret, ortuUretim: ortu.uret, kar: karKurali,
        zorunlu, fizikteki: [...fizikte.keys()], isci: isciOzeti, bosta: sistem.bosta(), yuvaYetmedi,
      };
    });
    b.test.islevEkle('arazi.yukseklik', (e, n) => sistem.yukseklik(Number(e), Number(n)));
    // Tanı: (e, n) noktasında ÇİZİLEN düğümün düzeyi ve yüksekliği (yumuşak geçişsiz) — fizik/yukseklik() ile farkı
    b.test.islevEkle('arazi.cizilen', (e, n) => {
      const ee = Number(e), nn = Number(n);
      // Maskeli çeyrekler sayılmaz; birden çok aday varsa en ince
      let enIyi: Dugum | null = null;
      for (const d of dugumler.values()) {
        if (d.yuva < 0 || !cizilenYuvalar.has(d.yuva) || !d.yuzey) continue;
        const k = kenar(d.z);
        const dx = ee - d.merkezE, dn = nn - d.merkezN;
        if (Math.abs(dx) > k / 2 || Math.abs(dn) > k / 2) continue;
        const c = (dx >= 0 ? 1 : 0) + (dn >= 0 ? 2 : 0);
        if ((d.maske >> c) & 1) continue;
        if (!enIyi || d.z > enIyi.z) enIyi = d;
      }
      return enIyi && enIyi.yuzey ? { z: enIyi.z, h: parcaYuksekligi(enIyi.yuzey, ee, nn), fizik: sistem.yukseklik(ee, nn) } : null;
    });
    b.test.islevEkle('arazi.anaIs', () => {
      const ozetle = (x: number[]) => ({ sayi: x.length, ort: x.length ? x.reduce((a, c) => a + c, 0) / x.length : 0, p95: yuzde(x, 95), enCok: x.length ? Math.max(...x) : 0 });
      return {
        dugum: ozetle(anaIs.dugum), katman: ozetle(anaIs.katman), gonderim: ozetle(anaIs.gonderim), isciDugumMs: ozetle(anaIs.isciDugumMs),
        guncelle: ozetle(anaIs.guncelle),
      };
    });
    b.test.islevEkle('arazi.bakis', (konum, hedefN) => {
      bakis = konum && hedefN ? { konum: konum as UtmNokta, hedef: hedefN as UtmNokta } : null;
      return bakis !== null;
    });
    b.test.islevEkle('arazi.kamera', () => {
      const k = sonKamera;
      if (!k) return null;
      const o = b.orijin.orijin;
      return {
        fov: k.fov, aspect: k.aspect, near: k.near, far: k.far,
        konum: { e: o.e + k.position.x, n: o.n - k.position.z, h: o.h + k.position.y },
        q: [k.quaternion.x, k.quaternion.y, k.quaternion.z, k.quaternion.w],
      };
    });
    b.test.islevEkle('arazi.secim', () => ({ ciz: secim.ciz.map((s) => karoAnahtari(anahtardan(s))), tut: secim.tut.map((s) => karoAnahtari(anahtardan(s))) }));
    b.test.islevEkle('arazi.ufukAcisi', async (konumH, azimutlarH, enCokH) => {
      const konum = konumH as UtmNokta;
      const azimutlar = (azimutlarH as number[]).map(Number);
      const enCok = enCokH === undefined ? 40_000 : Number(enCokH);
      const amin = Math.min(...azimutlar) - 2;
      const amax = Math.max(...azimutlar) + 2;
      // Görünürlük: azimut dilimini kesen kutular (dilimin dışını kurmaya gerek yok)
      const dilim: LodAyari['gorunur'] = (e0, n0, e1, n1) => {
        if (konum.e >= e0 && konum.e <= e1 && konum.n >= n0 && konum.n <= n1) return true;
        let enAz = Infinity, enCokA = -Infinity, yakin = Infinity;
        for (const [e, n] of [[e0, n0], [e1, n0], [e0, n1], [e1, n1]] as const) {
          let a = (Math.atan2(e - konum.e, n - konum.n) * 180) / Math.PI;
          if (a < amin - 180) a += 360;
          if (a > amin + 180) a -= 360;
          enAz = Math.min(enAz, a);
          enCokA = Math.max(enCokA, a);
          yakin = Math.min(yakin, Math.hypot(e - konum.e, n - konum.n));
        }
        const ex = Math.max(e0 - konum.e, 0, konum.e - e1), nx = Math.max(n0 - konum.n, 0, konum.n - n1);
        if (Math.hypot(ex, nx) > enCok) return false;
        return enCokA >= amin && enAz <= amax;
      };
      const ayar: LodAyari = { ...lodAyari, gorunur: dilim, yakin: null, zorunlu };
      const t0 = performance.now();
      let kullanilan: number[];
      try {
        kullanilan = await secimiTamamla(ayar, konum.e, konum.n, konum.h, undefined, 180_000);
      } finally {
        sabitlenen.clear();
      }
      const kume = new Set(kullanilan);
      const hf = (e: number, n: number) => yukseklik(e, n, kume);
      const mesafeler = ornekMesafeleri(enCok);
      const sonuc = azimutlar.map((a) => ufukHesapla(konum.e, konum.n, konum.h, a, hf, mesafeler));
      return { acilar: sonuc.map((s) => s.aci), ayrinti: sonuc, dugum: kullanilan.length, sureMs: performance.now() - t0 };
    });
  }

  return sistem;
}

/** z=10 düğüm kenarı (m); testler ve senaryolar için */
export const INCE_DUGUM_KENARI = kenar(INCE_Z);
/** Izgara köşe sayısı (test) */
export const DUGUM_IZGARA_KOSESI = izgaraKoseSayisi;
