// Yürüyüş animasyonu karışımı (MIMARI.md §6.7). Adım hızına uyan karışım: bekle ↔ yuru ↔ kos ↔ hizli_kos.
//
// - Ağırlıklar karakterin GERÇEK yatay hızından gelir (duvara koşarken bacaklar boşa dönmez); yürüyüş
//   kliplerinin geçiş bantları oyun hızlarının (1,4 / 3,5 / 6 m/s) arasındadır.
// - Bütün yürüyüş klipleri ortak bir faz φ ∈ [0, 1) ile oynar; her klibin zamanı
//   ((φ + ayakFazi) mod 1) · süre. ayakFazi sol ayağın yere değdiği andır (bilgi.json, araçta ölçüldü):
//   karışımda iki klibin ayakları aynı anda yere basar.
// - Oynatma oranı timeScale = hız / adimHizi (ayak kaymaz); ağır çekim ve koşu bandı görüntüsünü önlemek
//   için [0,75, 1,6] aralığında tutulur. UAL kliplerinin yere basma hızı oyun hızlarından yüksek
//   (kos 5,89, hizli_kos 8,99 m/s; ölçüm yer-tutucu.bilgi.json): 3,5 m/s koşuda oran 0,59 yerine 0,75 olur,
//   yere basma anında ≈ %21 kayma kalır. Ayrıntı ve sayılar: oyuncu/README.md.
// - Faz hızı, ağırlıklı oranların süreye bölümüdür; ağırlıklar değişirken faz kesintisizdir.
//
// Saf hesap (karisim, oynatmaOrani, fazHizi) Node'da test edilir; denetçi three AnimationMixer'ı sürer.

import type { AnimationAction } from 'three';
import type { HareketKlibi, KarakterModeli } from '../cekirdek/arayuzler.ts';

export const ANIMASYON = {
  /** Oynatma oranı sınırları */
  enAzOran: 0.75,
  enCokOran: 1.6,
  /** Geçiş bantları (m/s, gerçek yatay hız) */
  bekleYuru: [0.05, 0.55] as const,
  yuruKos: [1.9, 2.9] as const,
  kosHizli: [4.1, 5.4] as const,
  /** Hız ölçümünün yumuşatılması (1/s): KCC'nin adım adım dalgalanmasını süzer */
  hizYumusatma: 12,
} as const;

export const YURUYUS_KLIPLERI = ['yuru', 'kos', 'hizli_kos'] as const;
export type YuruyusKlibi = (typeof YURUYUS_KLIPLERI)[number];

function yumusakBasamak(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Hıza göre klip ağırlıkları; toplam 1 */
export function karisim(hiz: number): Record<HareketKlibi, number> {
  const w = yumusakBasamak(ANIMASYON.bekleYuru[0], ANIMASYON.bekleYuru[1], hiz);
  const t1 = yumusakBasamak(ANIMASYON.yuruKos[0], ANIMASYON.yuruKos[1], hiz);
  const t2 = yumusakBasamak(ANIMASYON.kosHizli[0], ANIMASYON.kosHizli[1], hiz);
  return { bekle: 1 - w, yuru: w * (1 - t1), kos: w * t1 * (1 - t2), hizli_kos: w * t1 * t2 };
}

/** Oynatma oranı: hız / adım hızı, sınırlı */
export function oynatmaOrani(hiz: number, adimHizi: number): number {
  return Math.min(ANIMASYON.enCokOran, Math.max(ANIMASYON.enAzOran, Math.max(0, hiz) / adimHizi));
}

/** Ortak fazın ilerleme hızı (döngü/s): yürüyüş kliplerinin ağırlıklı oran/süre ortalaması */
export function fazHizi(
  hiz: number, agirlik: Readonly<Record<HareketKlibi, number>>,
  sure: Readonly<Record<YuruyusKlibi, number>>, adimHizi: Readonly<Record<YuruyusKlibi, number>>,
): number {
  let toplam = 0;
  let w = 0;
  for (const k of YURUYUS_KLIPLERI) {
    if (agirlik[k] <= 0) continue;
    toplam += agirlik[k] * (oynatmaOrani(hiz, adimHizi[k]) / sure[k]);
    w += agirlik[k];
  }
  return w > 0 ? toplam / w : 0;
}

/** Bir hızda yere basma anındaki ayak kayması oranı: 1 − hız / (oran · adımHızı) */
export function ayakKaymasi(hiz: number, adimHizi: number): number {
  return 1 - hiz / (oynatmaOrani(hiz, adimHizi) * adimHizi);
}

export interface AnimasyonDenetcisi {
  /** Her kare: gerçek yatay hız (m/s), havada mı */
  guncelle(dt: number, yatayHiz: number, havada: boolean): void;
  /** Test: tek klibi sabit zamanda dondurur; null serbest bırakır */
  sabitle(klip: HareketKlibi | null, saniye?: number): void;
  readonly agirlik: Readonly<Record<HareketKlibi, number>>;
  readonly faz: number;
  readonly hiz: number;
}

export function animasyonDenetcisiKur(model: KarakterModeli, ayakFazi: Partial<Record<YuruyusKlibi, number>>): AnimasyonDenetcisi {
  const eylem = {} as Record<HareketKlibi, AnimationAction>;
  for (const ad of ['bekle', ...YURUYUS_KLIPLERI] as const) {
    const a = model.mixer.clipAction(model.klipler[ad]);
    a.play();
    a.setEffectiveWeight(ad === 'bekle' ? 1 : 0);
    // Yürüyüş kliplerinin zamanı elle sürülür (ortak faz)
    if (ad !== 'bekle') a.timeScale = 0;
    eylem[ad] = a;
  }
  const sure = {
    yuru: model.klipler.yuru.duration, kos: model.klipler.kos.duration, hizli_kos: model.klipler.hizli_kos.duration,
  };
  let faz = 0;
  let hiz = 0;
  let agirlik = karisim(0);
  let sabit: { klip: HareketKlibi; saniye: number } | null = null;

  return {
    guncelle(dt, yatayHiz, havada) {
      if (sabit) {
        for (const ad of ['bekle', ...YURUYUS_KLIPLERI] as const) {
          eylem[ad].setEffectiveWeight(ad === sabit.klip ? 1 : 0);
          eylem[ad].time = ad === sabit.klip ? sabit.saniye % model.klipler[ad].duration : 0;
          eylem[ad].timeScale = 0;
        }
        model.mixer.update(0);
        return;
      }
      hiz += (yatayHiz - hiz) * (1 - Math.exp(-ANIMASYON.hizYumusatma * dt));
      agirlik = karisim(hiz);
      // Havadayken bacaklar o anki pozda kalır (faz ilerlemez)
      if (!havada) faz = (faz + fazHizi(hiz, agirlik, sure, model.adimHizi) * dt) % 1;
      for (const ad of YURUYUS_KLIPLERI) {
        const a = eylem[ad];
        a.setEffectiveWeight(agirlik[ad]);
        a.time = ((faz + (ayakFazi[ad] ?? 0)) % 1) * sure[ad];
      }
      eylem.bekle.setEffectiveWeight(agirlik.bekle);
      model.mixer.update(dt);
    },
    sabitle(klip, saniye = 0) {
      sabit = klip ? { klip, saniye } : null;
      if (!sabit) eylem.bekle.timeScale = 1;
    },
    get agirlik() {
      return agirlik;
    },
    get faz() {
      return faz;
    },
    get hiz() {
      return hiz;
    },
  };
}
