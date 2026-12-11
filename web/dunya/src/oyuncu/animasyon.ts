// Yürüyüş animasyonu karışımı (MIMARI.md §6.7). Adım hızına uyan karışım: bekle ↔ yuru ↔ kos ↔ hizli_kos.
//
// - Ağırlıklar karakterin GERÇEK yatay hızından gelir (duvara koşarken bacaklar boşa dönmez); yürüyüş
//   kliplerinin geçiş bantları oyun hızlarının (1,4 / 3,5 / 6 m/s) arasındadır. Geçişler sürekli ağırlıkla
//   olur (crossFadeTo yerine): geçiş süresini hızlanma belirler, ortak fazı crossFadeTo sağlayamaz.
// - Bütün yürüyüş klipleri ortak bir faz φ ∈ [0, 1) ile oynar; her klibin zamanı
//   ((φ + ayakFazi) mod 1) · süre. ayakFazi sol ayağın yere değdiği andır (adim.ts): karışımda iki klibin
//   ayakları aynı anda yere basar.
// - Temas fazlı oynatma (ayak kaymasın diye): döngü 64 parçaya bölünür (adim.ts tablosu).
//     · Bir ayak yerdeyken (temas parçası) oran = hız / temas hızı: yerdeki ayak dünyada kımıldamaz. Çift
//       destekte (yürüyüş) tablo yeni basan öndeki ayağın (dayanak) hızıdır; itişteki arka parmak bu sırada
//       öne kayar (UAL Walk_Loop'ta iki ayağın süpürme hızı tutarsız; ancak ayak IK'sı giderir).
//     · İki ayak havadayken (salınım) oran, döngünün ortalama oranı (tempo) tutacak biçimde seçilir.
//   UAL koşu klipleri stilizedir: ayak döngünün yalnız ≈ %14'ünde yerde kalır ve bu sürede 5,9 (kos) ve
//   8,7 m/s (hizli_kos) hızla süpürür (yer-tutucu.bilgi.json). Tek bir oranla (eski yol) ya ayak kayar
//   (3,5 m/s'de oran 0,75 → %21) ya da koşu ağır çekime düşer (oran 0,59, döngü 1,6 s). Temas fazlı
//   oynatmada temas kaymasızdır, tempo da kliplerin kendi temposundan yavaş olmaz (tempo ≥ 1).
//   Salınım oranı temas kenarında birden değişmez: komşu 3 parça boyunca yumuşak geçer.
// - Model ayak kemikleri bulunamazsa (tablo yok) eski yol: tek oran = hız / adımHızı, [0,75, 1,6].
// - Faz hızı, ağırlıklı oranların süreye bölümüdür; ağırlıklar değişirken faz kesintisizdir.
//
// Saf hesap (karisim, oynatmaOrani, klipPlaniKur, oranlariHesapla, fazHizi, ayakKaymasi) Node'da test edilir;
// denetçi three AnimationMixer'ı sürer.

import type { AnimationAction } from 'three';
import type { HareketKlibi, KarakterModeli } from '../cekirdek/arayuzler.ts';
import { TEMAS } from './adim.ts';

export const ANIMASYON = {
  /** Tablo yoksa tek oynatma oranının sınırları */
  enAzOran: 0.75,
  enCokOran: 1.6,
  /** Temas fazlı oynatmada döngünün ortalama oranı (tempo) sınırları; tempo = hız / adımHızı, kırpılmış */
  tempo: [1, 1.6] as const,
  /** Temas parçalarında oran sınırları (kaymasız oran = hız / temas hızı) */
  temasOrani: [0.35, 3] as const,
  /** Salınım parçalarında oran sınırları */
  salinimOrani: [0.5, 2.6] as const,
  /** Salınım oranı, temas kenarından bu kadar parça boyunca temas oranından geçer */
  gecisKutu: 3,
  /** Faz tümlemesinde kare başına alt adım (oran parçadan parçaya değişir) */
  altAdim: 4,
  /** Geçiş bantları (m/s, gerçek yatay hız) */
  bekleYuru: [0.05, 0.55] as const,
  yuruKos: [1.9, 2.9] as const,
  kosHizli: [4.1, 5.4] as const,
  /** Hız ölçümünün yumuşatılması (1/s): KCC'nin adım adım dalgalanmasını süzer */
  hizYumusatma: 12,
} as const;

export const YURUYUS_KLIPLERI = ['yuru', 'kos', 'hizli_kos'] as const;
export type YuruyusKlibi = (typeof YURUYUS_KLIPLERI)[number];

const sinirla = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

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

/** Tek oynatma oranı (tablo yokken): hız / adım hızı, sınırlı */
export function oynatmaOrani(hiz: number, adimHizi: number): number {
  return sinirla(Math.max(0, hiz) / adimHizi, ANIMASYON.enAzOran, ANIMASYON.enCokOran);
}

/** Bir yürüyüş klibinin oynatma planı: parça başına oran */
export interface KlipPlani {
  readonly sure: number;
  readonly adimHizi: number;
  /** Parça başına temas hızı (m/s, oran 1); NaN salınım. null: tek oran */
  readonly tablo: Float32Array | null;
  /** Salınım parçasının en yakın temas parçası ve o parçanın oranından geçiş ağırlığı (temas parçasında −1, 0) */
  readonly komsu: Int16Array;
  readonly gecis: Float32Array;
  /** Son hesaplanan parça oranları ve hız */
  readonly oran: Float32Array;
  hiz: number;
}

export function klipPlaniKur(sure: number, adimHizi: number, tablo: Float32Array | null): KlipPlani {
  const K = tablo?.length ?? TEMAS.kutu;
  const komsu = new Int16Array(K).fill(-1);
  const gecis = new Float32Array(K);
  // Temas parçası yoksa tablo işe yaramaz
  const gecerli = tablo && tablo.some((v) => !Number.isNaN(v)) ? tablo : null;
  if (gecerli) {
    for (let k = 0; k < K; k++) {
      if (!Number.isNaN(gecerli[k])) continue;
      for (let d = 1; d <= K / 2; d++) {
        const ileri = (k + d) % K;
        const geri = (k - d + K) % K;
        const bulunan = !Number.isNaN(gecerli[geri]) ? geri : !Number.isNaN(gecerli[ileri]) ? ileri : -1;
        if (bulunan >= 0) {
          komsu[k] = bulunan;
          gecis[k] = Math.max(0, 1 - d / (ANIMASYON.gecisKutu + 1));
          break;
        }
      }
    }
  }
  return { sure, adimHizi, tablo: gecerli, komsu, gecis, oran: new Float32Array(K).fill(1), hiz: Number.NaN };
}

/** Salınım parçalarının toplam süresi (döngü süresi biriminde), salınım oranı rf iken */
function salinimSuresi(p: KlipPlani, rf: number): number {
  const K = p.oran.length;
  let s = 0;
  for (let k = 0; k < K; k++) {
    const e = p.komsu[k];
    if (e < 0) continue;
    s += 1 / (K * (p.gecis[k] * p.oran[e] + (1 - p.gecis[k]) * rf));
  }
  return s;
}

/** Bir hızda parça oranlarını hesaplar (p.oran'a yazar) */
export function oranlariHesapla(p: KlipPlani, hiz: number): Float32Array {
  if (p.hiz === hiz) return p.oran;
  p.hiz = hiz;
  const v = Math.max(0, hiz);
  const t = p.tablo;
  if (!t) {
    p.oran.fill(oynatmaOrani(v, p.adimHizi));
    return p.oran;
  }
  const K = t.length;
  let temasSure = 0;
  let salinimVar = false;
  for (let k = 0; k < K; k++) {
    if (Number.isNaN(t[k])) {
      salinimVar = true;
      continue;
    }
    const r = sinirla(v / Math.max(t[k], 1e-3), ANIMASYON.temasOrani[0], ANIMASYON.temasOrani[1]);
    p.oran[k] = r;
    temasSure += 1 / (K * r);
  }
  if (!salinimVar) return p.oran;
  // Salınım oranı: döngü süresi 1 / tempo olsun (salınım süresi rf'de azalır; ikiye bölme)
  const tempo = sinirla(v / p.adimHizi, ANIMASYON.tempo[0], ANIMASYON.tempo[1]);
  const hedef = 1 / tempo - temasSure;
  let alt: number = ANIMASYON.salinimOrani[0];
  let ust: number = ANIMASYON.salinimOrani[1];
  let rf: number;
  if (hedef <= salinimSuresi(p, ust)) rf = ust;
  else if (hedef >= salinimSuresi(p, alt)) rf = alt;
  else {
    for (let i = 0; i < 30; i++) {
      const orta = (alt + ust) / 2;
      if (salinimSuresi(p, orta) > hedef) alt = orta;
      else ust = orta;
    }
    rf = (alt + ust) / 2;
  }
  for (let k = 0; k < K; k++) {
    const e = p.komsu[k];
    if (e >= 0) p.oran[k] = p.gecis[k] * p.oran[e] + (1 - p.gecis[k]) * rf;
  }
  return p.oran;
}

/** Klibin φ_klip ∈ [0, 1) anındaki oranı */
export function parcaOrani(p: KlipPlani, fazKlip: number): number {
  const K = p.oran.length;
  return p.oran[Math.min(K - 1, Math.floor(fazKlip * K))];
}

/**
 * Ortak fazın ilerleme hızı (döngü/s) φ anında: yürüyüş kliplerinin ağırlıklı oran/süre ortalaması.
 * Planların oranları önceden oranlariHesapla ile bu hıza göre hesaplanmış olmalı.
 */
export function fazHizi(
  faz: number, agirlik: Readonly<Record<HareketKlibi, number>>,
  planlar: Readonly<Record<YuruyusKlibi, KlipPlani>>, ayakFazi: Readonly<Partial<Record<YuruyusKlibi, number>>>,
): number {
  let toplam = 0;
  let w = 0;
  for (const k of YURUYUS_KLIPLERI) {
    if (agirlik[k] <= 0) continue;
    const p = planlar[k];
    toplam += agirlik[k] * (parcaOrani(p, (faz + (ayakFazi[k] ?? 0)) % 1) / p.sure);
    w += agirlik[k];
  }
  return w > 0 ? toplam / w : 0;
}

/**
 * Tek klip, sabit hızda yerdeki ayağın kayma oranı: temas parçalarında süre ağırlıklı |1 − oran·temasHızı / hız|.
 * Tablo yoksa 1 − hız / (oran · adımHızı).
 */
export function ayakKaymasi(p: KlipPlani, hiz: number): number {
  oranlariHesapla(p, hiz);
  if (!p.tablo) return 1 - hiz / (p.oran[0] * p.adimHizi);
  let kayma = 0;
  let sure = 0;
  for (let k = 0; k < p.tablo.length; k++) {
    if (Number.isNaN(p.tablo[k])) continue;
    const dt = 1 / p.oran[k];
    kayma += Math.abs(1 - (p.oran[k] * p.tablo[k]) / hiz) * dt;
    sure += dt;
  }
  return sure > 0 ? kayma / sure : 0;
}

/** Döngü süresi (s): parça oranlarıyla bir döngünün gerçek süresi */
export function donguSuresi(p: KlipPlani, hiz: number): number {
  oranlariHesapla(p, hiz);
  let s = 0;
  for (let k = 0; k < p.oran.length; k++) s += p.sure / (p.oran.length * p.oran[k]);
  return s;
}

export interface AnimasyonDenetcisi {
  /** Her kare: gerçek yatay hız (m/s), havada mı */
  guncelle(dt: number, yatayHiz: number, havada: boolean): void;
  /** Test: tek klibi sabit zamanda dondurur; null serbest bırakır */
  sabitle(klip: HareketKlibi | null, saniye?: number): void;
  readonly agirlik: Readonly<Record<HareketKlibi, number>>;
  readonly faz: number;
  readonly hiz: number;
  /** Temas fazlı mı (ayak tablosu var mı), klip başına */
  readonly temasFazli: Readonly<Record<YuruyusKlibi, boolean>>;
}

export function animasyonDenetcisiKur(
  model: KarakterModeli, ayakFazi: Partial<Record<YuruyusKlibi, number>>,
  tablolar: Partial<Record<YuruyusKlibi, { tablo: Float32Array }>> | null = null,
): AnimasyonDenetcisi {
  const eylem = {} as Record<HareketKlibi, AnimationAction>;
  for (const ad of ['bekle', ...YURUYUS_KLIPLERI] as const) {
    const a = model.mixer.clipAction(model.klipler[ad]);
    a.play();
    a.setEffectiveWeight(ad === 'bekle' ? 1 : 0);
    // Yürüyüş kliplerinin zamanı elle sürülür (ortak faz)
    if (ad !== 'bekle') a.timeScale = 0;
    eylem[ad] = a;
  }
  const planlar = {} as Record<YuruyusKlibi, KlipPlani>;
  for (const k of YURUYUS_KLIPLERI) {
    planlar[k] = klipPlaniKur(model.klipler[k].duration, model.adimHizi[k], tablolar?.[k]?.tablo ?? null);
  }
  const temasFazli = {
    yuru: planlar.yuru.tablo !== null, kos: planlar.kos.tablo !== null, hizli_kos: planlar.hizli_kos.tablo !== null,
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
      for (const k of YURUYUS_KLIPLERI) if (agirlik[k] > 0) oranlariHesapla(planlar[k], hiz);
      // Havadayken bacaklar o anki pozda kalır (faz ilerlemez)
      if (!havada && dt > 0) {
        const h = dt / ANIMASYON.altAdim;
        for (let i = 0; i < ANIMASYON.altAdim; i++) faz = (faz + fazHizi(faz, agirlik, planlar, ayakFazi) * h) % 1;
      }
      for (const ad of YURUYUS_KLIPLERI) {
        const a = eylem[ad];
        a.setEffectiveWeight(agirlik[ad]);
        a.time = ((faz + (ayakFazi[ad] ?? 0)) % 1) * planlar[ad].sure;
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
    temasFazli,
  };
}
