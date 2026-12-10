// Kalite kademesi seçimi ve dinamik çözünürlük (MIMARI.md §6.10, §9). P1.
//
// Seçim sırası: ?kalite= > kayıtlı seçim ('agri-ayarlar-1', menüden) > oturum önerisi > sezgi.
//   Sezgi: pointer: coarse ya da deviceMemory ≤ 4 ise düşük, değilse orta.
//   Oturum önerisi: dinamik çözünürlük en alt piksel oranına inip yine bütçeyi aşarsa, aynı oturumda bir
//   sonraki açılış için bir alt kademe önerilir (sessionStorage). Menüden ya da ?kalite ile seçilen kademe
//   hiçbir zaman kendiliğinden değiştirilmez.
// Kademe değerleri ortak/sozlesme.ts'teki KADEMELER'den okunur.
//
// Dinamik çözünürlük: son 5 s'deki CPU kare süresinin 95. yüzdeliği kademenin bütçesini (cpuP95Ms) aşarsa
// piksel oranı çarpanı 0,1 adımlarla 0,6'ya iner; bütçenin %70'inin altına düşerse yine adım adım 1'e çıkar.
// Yalnız kademede dinamikCozunurluk açıksa ve test kipi değilse çalışır.
//
// Saf parçalar (kademeAdiSec, dinamikCozunurlukKur) Node'da test edilir (kalite.test.ts).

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

export interface DinamikCozunurlukAyari {
  /** Bütçe: CPU kare süresinin p95'i (ms) */
  hedefMs: number;
  /** Değerlendirme penceresi (ms); MIMARI.md §6.10: 5 s */
  pencereMs?: number;
  /** Piksel oranı çarpanının alt sınırı; §6.10: 0,6 */
  enAz?: number;
  /** Adım */
  adim?: number;
  /** p95 < hedef·oran ise bir adım yukarı */
  toparlanmaOrani?: number;
  /** Pencerede en az bu kadar örnek yoksa karar verilmez */
  enAzOrnek?: number;
}

export interface DinamikCozunurluk {
  /** Bir kare süresi ekler; karar değiştiyse true döner (çağıran piksel oranını uygular). */
  ornekle(simdiMs: number, kareMs: number): boolean;
  /** Piksel oranı çarpanı (enAz–1) */
  readonly olcek: number;
  /** En alttayken bütçe yine aşıldı: kademe düşürülmeli */
  readonly kademeDusur: boolean;
  /** Son kararın p95'i (ms) */
  readonly sonP95: number;
}

const HALKA = 2048; // 5 s × 240 Hz'e yeter

export function dinamikCozunurlukKur(a: DinamikCozunurlukAyari): DinamikCozunurluk {
  const pencere = a.pencereMs ?? 5_000;
  const enAz = a.enAz ?? 0.6;
  const adim = a.adim ?? 0.1;
  const toparlanma = a.toparlanmaOrani ?? 0.7;
  const enAzOrnek = a.enAzOrnek ?? 30;
  const sureler = new Float64Array(HALKA);
  const gecici = new Float64Array(HALKA);
  let n = 0;
  let pencereBasi = Number.NaN;
  let olcek = 1;
  let kademeDusur = false;
  let sonP95 = Number.NaN;

  return {
    ornekle(simdi, kareMs) {
      if (Number.isNaN(pencereBasi)) pencereBasi = simdi;
      if (n < HALKA) sureler[n++] = kareMs;
      if (simdi - pencereBasi < pencere) return false;
      // Pencere doldu: karar ver, sonra yeni pencere (her karar en az 5 s'lik yeni ölçüme dayanır)
      const yeterli = n >= enAzOrnek;
      const p95 = yeterli ? yuzdelik(sureler, n, 95, gecici) : Number.NaN;
      n = 0;
      pencereBasi = simdi;
      if (!yeterli) return false;
      sonP95 = p95;
      // Kayan nokta: 0,6 + 0,1 adımları yuvarlanır
      const yuvarla = (x: number) => Math.round(x * 1000) / 1000;
      if (p95 > a.hedefMs) {
        if (olcek <= enAz + 1e-9) {
          kademeDusur = true;
          return false;
        }
        olcek = yuvarla(Math.max(enAz, olcek - adim));
        return true;
      }
      if (p95 < a.hedefMs * toparlanma && olcek < 1) {
        olcek = yuvarla(Math.min(1, olcek + adim));
        kademeDusur = false;
        return true;
      }
      return false;
    },
    get olcek() {
      return olcek;
    },
    get kademeDusur() {
      return kademeDusur;
    },
    get sonP95() {
      return sonP95;
    },
  };
}
