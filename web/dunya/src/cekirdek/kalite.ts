// Kalite kademesi seçimi ve dinamik çözünürlük (MIMARI.md §6.10, §9). P1.
//
// Seçim sırası: ?kalite= > kayıtlı seçim ('agri-ayarlar-1', menüden) > oturum önerisi > sezgi.
//   Sezgi: pointer: coarse ya da deviceMemory ≤ 4 ise düşük, değilse orta.
//   Oturum önerisi: dinamik çözünürlük en alt piksel oranına inip yine bütçeyi aşarsa (ya da darboğaz CPU
//   çıkarsa), aynı oturumda bir sonraki açılış için bir alt kademe önerilir (sessionStorage). Menüden ya da
//   ?kalite ile seçilen kademe hiçbir zaman kendiliğinden değiştirilmez.
// Kademe değerleri ortak/sozlesme.ts'teki KADEMELER'den okunur.
//
// Dinamik çözünürlük (aşağıda ayrıntılı): GPU kare süresi (zaman sorgusu) ya da gerçek kare aralığı (RAF)
// bütçeyi aşarsa piksel oranı çarpanı 0,1 adımlarla 0,6'ya iner; toparlanınca adım adım 1'e çıkar. CPU kare
// süresi karar vermez (çözünürlük CPU yükünü azaltmaz). Yalnız kademede dinamikCozunurluk açıksa ve test kipi
// değilse çalışır.
//
// Saf parçalar (kademeAdiSec, dinamikCozunurlukKur, gpuButcesi) Node'da test edilir (kalite.test.ts).

import { KADEMELER, KAYIT_ANAHTARI, type KademeAdi, type KaliteKademesi } from '../../../../ortak/sozlesme.ts';
import { yuzdelik } from './istatistik.ts';

export function kademeAdiMi(s: unknown): s is KademeAdi {
  return s === 'dusuk' || s === 'orta' || s === 'yuksek';
}

export type KademeKaynagi = 'param' | 'kayit' | 'oneri' | 'sezgi';

export interface KademeGirdisi {
  /** ?kalite= değeri */
  param: string | null;
  /** agri-ayarlar-1 JSON metni (bozuk olabilir) */
  ayarlar: string | null;
  /** Oturum önerisi (sessionStorage) */
  oneri: string | null;
  /** matchMedia('(pointer: coarse)') */
  dokunmatik: boolean;
  /** navigator.deviceMemory (GB); tarayıcı vermezse undefined */
  bellekGB: number | undefined;
}

/** Saf seçim: ?kalite > kayıt > öneri > sezgi */
export function kademeAdiSec(g: KademeGirdisi): { ad: KademeAdi; kaynak: KademeKaynagi } {
  if (kademeAdiMi(g.param)) return { ad: g.param, kaynak: 'param' };
  try {
    const ayar = JSON.parse(g.ayarlar ?? 'null') as { kalite?: unknown } | null;
    if (ayar && typeof ayar === 'object' && kademeAdiMi(ayar.kalite)) return { ad: ayar.kalite, kaynak: 'kayit' };
  } catch {
    // bozuk ayar: sonrakine düş
  }
  if (kademeAdiMi(g.oneri)) return { ad: g.oneri, kaynak: 'oneri' };
  const dusuk = g.dokunmatik || (g.bellekGB !== undefined && g.bellekGB <= 4);
  return { ad: dusuk ? 'dusuk' : 'orta', kaynak: 'sezgi' };
}

/** Oturum önerisinin anahtarı (sessionStorage; kalıcı değil) */
export const OTURUM_ONERISI_ANAHTARI = 'agri-kademe-onerisi';

function guvenliOku(depo: () => Storage, anahtar: string): string | null {
  try {
    return depo().getItem(anahtar);
  } catch {
    return null; // gizli kip, kota ya da erişim hatası: yok say
  }
}

/** Tarayıcıda seçim: DOM'dan girdileri toplar. */
export function kademeSecimi(param: string | null): { kademe: KaliteKademesi; kaynak: KademeKaynagi } {
  const { ad, kaynak } = kademeAdiSec({
    param,
    ayarlar: guvenliOku(() => localStorage, KAYIT_ANAHTARI.ayarlar),
    oneri: guvenliOku(() => sessionStorage, OTURUM_ONERISI_ANAHTARI),
    dokunmatik: matchMedia('(pointer: coarse)').matches,
    bellekGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
  return { kademe: KADEMELER[ad], kaynak };
}

/** S0 imzası: yalnız kademe */
export function kademeSec(param: string | null): KaliteKademesi {
  return kademeSecimi(param).kademe;
}

/**
 * Menüden seçim: 'agri-ayarlar-1'in kalite alanına yazar (diğer alanlar korunur). null: seçimi siler,
 * sezgiye döner. Yeni kademe sayfa yeniden yüklenince geçerli olur (modüller kademeyi açılışta okur).
 * Döner: yazıldıysa true (localStorage erişilemiyorsa false; oyun çökmez).
 */
export function kademeKaydet(ad: KademeAdi | null): boolean {
  try {
    let ayar: Record<string, unknown> = {};
    try {
      const eski = JSON.parse(localStorage.getItem(KAYIT_ANAHTARI.ayarlar) ?? 'null') as unknown;
      if (eski && typeof eski === 'object' && !Array.isArray(eski)) ayar = eski as Record<string, unknown>;
    } catch {
      // bozuk ayar üzerine yazılır
    }
    if (ad === null) delete ayar.kalite;
    else ayar.kalite = ad;
    localStorage.setItem(KAYIT_ANAHTARI.ayarlar, JSON.stringify(ayar));
    return true;
  } catch {
    return false;
  }
}

/** Bir alt kademe; en alttaysa null */
export function altKademe(ad: KademeAdi): KademeAdi | null {
  return ad === 'yuksek' ? 'orta' : ad === 'orta' ? 'dusuk' : null;
}

/** Dinamik çözünürlük bütçeyi tutturamadı: bu oturumda sonraki açılış bir alt kademeyle başlasın. */
export function oturumOnerisiYaz(ad: KademeAdi): void {
  try {
    sessionStorage.setItem(OTURUM_ONERISI_ANAHTARI, ad);
  } catch {
    // önemsiz
  }
}


// ---------------------------------------------------------------------------
// Dinamik çözünürlük
// ---------------------------------------------------------------------------
//
// Piksel oranını düşürmek yalnız GPU'nun dolgu (parça gölgelendirici) yükünü azaltır. Bu yüzden karar CPU
// kare süresine değil, GPU'nun kareye yetişip yetişmediğine dayanır (MIMARI.md §6.10: "kare süresi"):
//   1. GPU zaman sorgusu (EXT_disjoint_timer_query_webgl2; cekirdek/derinlik.ts) sonuç verdiyse: pencerede
//      GPU kare süresinin p95'i gpuButceMs'i aşarsa bir adım aşağı; bütçenin toparlanmaOrani katının altındaysa
//      bir adım yukarı.
//   2. Sorgu yoksa (Safari, Firefox ve çoğu telefon tarayıcısında yok): gerçek kare aralığı (çizilen iki karenin
//      RAF zaman damgaları arası) / o anki hedef aralık. Oranın p95'i kacmaOrani'nı aşıyorsa karelerin %5'inden
//      fazlası kaçmıştır. CPU süresinin p95'i hedef aralığın cpuPayi'ndan küçükse darboğaz GPU'dur → bir adım
//      aşağı. Değilse darboğaz CPU'dur: çözünürlük düşürmek işe yaramaz, piksel oranı değişmez, yalnız kademe
//      düşürme önerilir. Aralıktan GPU'nun boş payı görülmez; bu yüzden toparlanma denemeyle olur: pencere
//      kaçmasız geçerse (p95 ≤ temizOran) bir adım yukarı denenir; deneme hemen ardından kare kaçırtırsa geri
//      inilir ve sonraki deneme 2, 4, 8 pencere ertelenir.
// En alttayken (enAz) bütçe yine aşılırsa kademeDusur doğru olur (ana.ts sezgiyle seçilmiş kademede oturum
// önerisi yazar). Her karar en az bir tam pencerelik (5 s) yeni ölçüme dayanır.
// Eşikler [tahmin]: gpuPayi 0,8 (aynı GPU'yu tarayıcının birleştiricisi de kullanır; payın tamamı oyuna
// verilmez), kacmaOrani 1,4 (60 Hz ekranda 30 fps hedefinde bir kaçan kare oranı 1,5 yapar; 144 Hz ekranda
// 60 fps hedefinin olağan titremesi 1,25'e çıkar), temizOran 1,15, cpuPayi 0,5.

export interface DinamikCozunurlukAyari {
  /** GPU kare süresi bütçesi (ms): etkin hedef kare aralığı × gpuPayi (gpuButcesi()) */
  gpuButceMs: number;
  /** Değerlendirme penceresi (ms); MIMARI.md §6.10: 5 s */
  pencereMs?: number;
  /** Piksel oranı çarpanının alt sınırı; §6.10: 0,6 */
  enAz?: number;
  /** Adım */
  adim?: number;
  /** GPU p95 < bütçe × oran → bir adım yukarı */
  toparlanmaOrani?: number;
  /** Kare aralığı / hedef aralık bunu aşarsa kare kaçmış sayılır */
  kacmaOrani?: number;
  /** Kaçmasız pencere: aralık oranının p95'i ≤ bu */
  temizOran?: number;
  /** CPU kare süresi p95 / hedef aralık bunu aşarsa darboğaz CPU sayılır */
  cpuPayi?: number;
  /** Pencerede en az bu kadar örnek yoksa karar verilmez */
  enAzOrnek?: number;
}

/** Bir pencerenin kararı. cpu: kareler kaçtı ama darboğaz CPU (piksel oranı değişmedi). */
export type DinamikKarar = 'asagi' | 'yukari' | 'ayni' | 'cpu' | 'en-alt';

export interface DinamikCozunurluk {
  /**
   * Çizilen her karede çağrılır. simdiMs: RAF zaman damgası; araMs: önceki çizilen kareden bu yana geçen süre;
   * hedefAraMs: o anki hedef kare aralığı (kare hızı sınırı, mobil, boşta seyreltme dahil); cpuMs: karenin CPU
   * süresi (güncelleme + gönderim). Piksel oranı çarpanı değiştiyse true döner (çağıran uygular).
   */
  kare(simdiMs: number, araMs: number, hedefAraMs: number, cpuMs: number): boolean;
  /** GPU zaman sorgusunun sonucu (ms), geldikçe (birkaç kare gecikmeli) */
  gpu(ms: number): void;
  /** Piksel oranı çarpanı (enAz–1) */
  readonly olcek: number;
  /** En alttayken bütçe yine aşıldı ya da darboğaz CPU: kademe düşürülmeli */
  readonly kademeDusur: boolean;
  /** Son kararın dayanağı ve değerlendirilen pencere sayısı (tanı için) */
  readonly son: { readonly kaynak: 'gpu' | 'aralik' | null; readonly p95: number; readonly karar: DinamikKarar | null; readonly pencere: number };
}

/** Pencerede tutulan en çok örnek: 5 s × 240 Hz'e yeter */
const HALKA = 2048;
/** Toparlanma denemesi başarısız olunca en çok bu kadar pencere beklenir */
const EN_COK_ERTELEME = 8;

/** Etkin kare hızında (boşta seyreltme hariç) GPU bütçesi (ms). fps 0 = sınırsız → 60 Hz varsayılır. */
export function gpuButcesi(etkinFps: number, gpuPayi = 0.8): number {
  return (1000 / (etkinFps > 0 ? etkinFps : 60)) * gpuPayi;
}

export function dinamikCozunurlukKur(a: DinamikCozunurlukAyari): DinamikCozunurluk {
  const pencere = a.pencereMs ?? 5_000;
  const enAz = a.enAz ?? 0.6;
  const adim = a.adim ?? 0.1;
  const toparlanma = a.toparlanmaOrani ?? 0.7;
  const kacma = a.kacmaOrani ?? 1.4;
  const temiz = a.temizOran ?? 1.15;
  const cpuPayi = a.cpuPayi ?? 0.5;
  const enAzOrnek = a.enAzOrnek ?? 30;
  // Bellek döngü dışında ayrılır
  const araOran = new Float64Array(HALKA);
  const cpuOran = new Float64Array(HALKA);
  const gpuMs = new Float64Array(HALKA);
  const gecici = new Float64Array(HALKA);
  let n = 0;
  let gn = 0;
  let pencereBasi = Number.NaN;
  let olcek = 1;
  let kademeDusur = false;
  const son: { kaynak: 'gpu' | 'aralik' | null; p95: number; karar: DinamikKarar | null; pencere: number } = {
    kaynak: null, p95: Number.NaN, karar: null, pencere: 0,
  };
  // Aralık kipinde toparlanma denemesi
  let denemeYapildi = false;
  let erteleme = 0;
  let bekle = 0;

  // Kayan nokta: 0,6 + 0,1 adımları yuvarlanır
  const yuvarla = (x: number) => Math.round(x * 1000) / 1000;
  const enAltta = () => olcek <= enAz + 1e-9;
  function asagi(): DinamikKarar {
    if (enAltta()) {
      kademeDusur = true;
      return 'en-alt';
    }
    olcek = yuvarla(Math.max(enAz, olcek - adim));
    return 'asagi';
  }
  function yukari(): DinamikKarar {
    olcek = yuvarla(Math.min(1, olcek + adim));
    kademeDusur = false;
    return 'yukari';
  }

  function karar(): DinamikKarar | null {
    const araP95 = n >= enAzOrnek ? yuzdelik(araOran, n, 95, gecici) : Number.NaN;
    const kacti = araP95 > kacma;
    const cpuDarbogaz = kacti && yuzdelik(cpuOran, n, 95, gecici) > cpuPayi;
    if (gn >= enAzOrnek) {
      const p95 = yuzdelik(gpuMs, gn, 95, gecici);
      son.kaynak = 'gpu';
      son.p95 = p95;
      if (p95 > a.gpuButceMs) return asagi();
      if (cpuDarbogaz) {
        kademeDusur = true;
        return 'cpu';
      }
      if (p95 < a.gpuButceMs * toparlanma && olcek < 1) return yukari();
      return 'ayni';
    }
    if (n < enAzOrnek) return null;
    son.kaynak = 'aralik';
    son.p95 = araP95;
    const deneme = denemeYapildi;
    denemeYapildi = false;
    if (kacti) {
      if (cpuDarbogaz) {
        kademeDusur = true;
        return 'cpu';
      }
      if (deneme) {
        // Yukarı deneme kare kaçırttı: geri in, sonraki denemeyi ertele
        erteleme = Math.min(EN_COK_ERTELEME, Math.max(2, erteleme * 2));
        bekle = erteleme;
      }
      return asagi();
    }
    // Tutan deneme ertelemeyi sıfırlamaz: sınırda gidip gelen bir yükte denemeler seyrekleşir (en çok 8 pencere)
    if (araP95 <= temiz && olcek < 1) {
      if (bekle > 0) {
        bekle--;
        return 'ayni';
      }
      denemeYapildi = true;
      return yukari();
    }
    return 'ayni';
  }

  return {
    kare(simdi, araMs, hedefAraMs, cpuMs) {
      if (Number.isNaN(pencereBasi)) pencereBasi = simdi;
      if (n < HALKA && hedefAraMs > 0) {
        araOran[n] = araMs / hedefAraMs;
        cpuOran[n] = cpuMs / hedefAraMs;
        n++;
      }
      if (simdi - pencereBasi < pencere) return false;
      // Pencere doldu: karar ver, sonra yeni pencere
      const onceki = olcek;
      const k = karar();
      if (k !== null) son.karar = k;
      son.pencere++;
      n = 0;
      gn = 0;
      pencereBasi = simdi;
      return olcek !== onceki;
    },
    gpu(ms) {
      if (gn < HALKA && Number.isFinite(ms) && ms >= 0) gpuMs[gn++] = ms;
    },
    get olcek() {
      return olcek;
    },
    get kademeDusur() {
      return kademeDusur;
    },
    get son() {
      return son;
    },
  };
}
