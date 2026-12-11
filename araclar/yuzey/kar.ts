// Kar kuralı (MIMARI.md §5.5 adım 3): kar bir örtü kanalı değil, yükseklik, bakı ve eğimden hesaplanan bir kuraldır.
// Parametreler (KarKurali) zirvenin 8 × 8 km çevresinde WorldCover 70 (kar ve buz) maskesine en iyi uyacak biçimde
// aranır; uyum kesişim/birleşim oranıyla (IoU) ölçülür.
//
// Kural (gölgelendirici bunu uygular; ortu/liste.json uretim.parametre.karFormulu aynı metni taşır):
//   N        = yüzey normali (doğu, kuzey, yukarı) = normalize(−∂h/∂e, −∂h/∂n, 1)
//   egim     = acos(N.yukari)                                      (derece)
//   kuzeylik = N.kuzey / max(√(N.dogu² + N.kuzey²), sin 5°)         (−1 güneye, +1 kuzeye bakan yamaç; düzlükte → 0)
//   esik     = altSinirM − kuzeyFarkM · kuzeylik
//   ikili:     kar = h ≥ esik  ve  egim ≤ enDikEgimDerece
//   yumuşak:   kar = smoothstep(esik − gecisM/2, esik + gecisM/2, h) · (1 − smoothstep(enDik − 3°, enDik + 3°, egim))
// three.js yerel çerçevesinde (x doğu, y yukarı, z güney): N.kuzey = −n.z, N.yukari = n.y.

import type { KarKurali } from '../../ortak/sozlesme.ts';

export const KUZEYLIK_TABANI = Math.sin((5 * Math.PI) / 180);
export const EGIM_GECISI_DERECE = 3;
/** gecisM seçiminde yumuşak IoU toleransı [seçim]: en iyinin 0,01 içindeki en geniş geçiş */
export const GECIS_TOLERANSI = 0.01;

export const KAR_FORMULU = {
  normal: 'N = normalize(−∂h/∂e, −∂h/∂n, 1) (doğu, kuzey, yukarı)',
  egim: 'egim = acos(N.yukari), derece',
  kuzeylik: 'kuzeylik = N.kuzey / max(√(N.dogu² + N.kuzey²), sin 5°); three.js yerelinde N.kuzey = −n.z',
  esik: 'esik = altSinirM − kuzeyFarkM · kuzeylik',
  ikili: 'kar = h ≥ esik ve egim ≤ enDikEgimDerece',
  yumusak: 'kar = smoothstep(esik − gecisM/2, esik + gecisM/2, h) · (1 − smoothstep(enDikEgimDerece − 3, enDikEgimDerece + 3, egim))',
  not: 'h: UTM yüksekliği (m, DEM); eğim ve bakı 30 m aralıklı z=5 ızgarasında merkezî farkla. altSinirM, kuzeyFarkM ve enDikEgimDerece ikili kuralın IoU\'sunu en büyütecek biçimde; gecisM, yumuşak kuralın WorldCover 70 oranına yumuşak IoU\'sunun en yüksek değerinin 0,01 içinde kalan en geniş geçiş olarak seçildi.',
} as const;

export function smoothstep(a: number, b: number, x: number): number {
  if (b <= a) return x >= a ? 1 : 0;
  let t = (x - a) / (b - a);
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return t * t * (3 - 2 * t);
}

/** Yükseklik türevlerinden eğim (derece) ve kuzeylik */
export function egimVeKuzeylik(dhDe: number, dhDn: number): { egim: number; kuzeylik: number } {
  const nx = -dhDe;
  const ny = -dhDn;
  const uz = Math.hypot(nx, ny, 1);
  const egim = (Math.acos(1 / uz) * 180) / Math.PI;
  const yatay = Math.hypot(nx, ny) / uz;
  const kuzeylik = ny / uz / Math.max(yatay, KUZEYLIK_TABANI) + 0; // + 0: −0 → 0
  return { egim, kuzeylik };
}

export function karEsigi(k: Readonly<KarKurali>, kuzeylik: number): number {
  return k.altSinirM - k.kuzeyFarkM * kuzeylik;
}

export function karIkili(k: Readonly<KarKurali>, h: number, egim: number, kuzeylik: number): boolean {
  return h >= karEsigi(k, kuzeylik) && egim <= k.enDikEgimDerece;
}

export function karYumusak(k: Readonly<KarKurali>, h: number, egim: number, kuzeylik: number): number {
  const e = karEsigi(k, kuzeylik);
  return smoothstep(e - k.gecisM / 2, e + k.gecisM / 2, h) * (1 - smoothstep(k.enDikEgimDerece - EGIM_GECISI_DERECE, k.enDikEgimDerece + EGIM_GECISI_DERECE, egim));
}

/** İkili maskelerin kesişim/birleşim oranı. Birleşim boşsa iou = 1 (iki maske de boş). */
export function iou(a: ArrayLike<number | boolean>, b: ArrayLike<number | boolean>): { kesisim: number; birlesim: number; iou: number } {
  if (a.length !== b.length) throw new Error('iou: uzunluklar farklı');
  let kesisim = 0;
  let birlesim = 0;
  for (let i = 0; i < a.length; i++) {
    const x = !!a[i];
    const y = !!b[i];
    if (x && y) kesisim++;
    if (x || y) birlesim++;
  }
  return { kesisim, birlesim, iou: birlesim === 0 ? 1 : kesisim / birlesim };
}

/** Yumuşak (bulanık) IoU: Σ min / Σ max */
export function yumusakIou(p: ArrayLike<number>, o: ArrayLike<number>): number {
  let pay = 0;
  let payda = 0;
  for (let i = 0; i < p.length; i++) {
    pay += Math.min(p[i], o[i]);
    payda += Math.max(p[i], o[i]);
  }
  return payda === 0 ? 1 : pay / payda;
}

export interface KarOrnekleri {
  h: Float64Array;
  egim: Float64Array;
  kuzeylik: Float64Array;
  /** WorldCover 70 oranı (0–1), örnek hücresinde */
  oran: Float64Array;
}

export interface KarArama {
  kuzeyFarkM: number[];
  enDikEgimDerece: number[];
  gecisM: number[];
  /** maske eşiği: oran ≥ bu ise kar */
  maskeEsigi: number;
}

export const VARSAYILAN_ARAMA: KarArama = {
  kuzeyFarkM: Array.from({ length: 41 }, (_, i) => i * 25),          // 0–1000 m
  enDikEgimDerece: [...Array.from({ length: 15 }, (_, i) => 25 + i * 2.5), 90], // 25–60° ve sınırsız
  gecisM: Array.from({ length: 31 }, (_, i) => i * 20),              // 0–600 m
  maskeEsigi: 0.5,
};

export interface KarSonucu {
  kural: KarKurali;
  iou: number;
  kesisim: number;
  birlesim: number;
  yumusakIou: number;
  yumusakIouEnYuksek: number;
  gecisEgrisi: { gecisM: number; yumusakIou: number }[];
  maskeOrnek: number;
  kuralOrnek: number;
  ornek: number;
}

/**
 * Izgara araması. Her (kuzeyFark, enDik) için eğim koşulunu geçen örnekler h' = h + kuzeyFark·kuzeylik'e göre
 * sıralanır; altSinir eşiği sıralı dizide süpürülür (h' ≥ altSinir ⇔ h ≥ esik). En yüksek IoU seçilir; eşitlikte
 * önce gelen (küçük kuzeyFark, küçük enDik) kalır. altSinir, seçilen eşikteki iki komşu h' değerinin ortası, 1 m'ye
 * yuvarlanmış. Ardından gecisM yumuşak IoU'yu en büyütecek biçimde seçilir. Belirleyicidir.
 */
export function karKalibreEt(o: Readonly<KarOrnekleri>, arama: Readonly<KarArama> = VARSAYILAN_ARAMA): KarSonucu {
  const n = o.h.length;
  const maske = new Uint8Array(n);
  let maskeSay = 0;
  for (let i = 0; i < n; i++) if (o.oran[i] >= arama.maskeEsigi) { maske[i] = 1; maskeSay++; }
  let eniyi = { iou: -1, kuzeyFarkM: 0, enDikEgimDerece: 90, altSinirM: 0 };
  const hp = new Float64Array(n);
  const sira = new Uint32Array(n);
  for (const kf of arama.kuzeyFarkM) {
    for (const ed of arama.enDikEgimDerece) {
      let m = 0;
      for (let i = 0; i < n; i++) {
        if (o.egim[i] <= ed) {
          hp[m] = o.h[i] + kf * o.kuzeylik[i];
          sira[m] = i;
          m++;
        }
      }
      const idx = Array.from(sira.subarray(0, m).keys());
      idx.sort((a, b) => hp[b] - hp[a] || sira[a] - sira[b]);
      // ilk k örnek kar; TP(k) birikimli
      let tp = 0;
      for (let k = 1; k <= m; k++) {
        const i = sira[idx[k - 1]];
        if (maske[i]) tp++;
        // eşit h' değerleri bölünemez: yalnız bir sonraki farklıysa geçerli kesim
        if (k < m && hp[idx[k]] === hp[idx[k - 1]]) continue;
        const v = tp / (maskeSay + k - tp);
        if (v > eniyi.iou) {
          const alt = k < m ? (hp[idx[k - 1]] + hp[idx[k]]) / 2 : hp[idx[k - 1]] - 0.5;
          eniyi = { iou: v, kuzeyFarkM: kf, enDikEgimDerece: ed, altSinirM: alt };
        }
      }
    }
  }
  const kural: KarKurali = {
    altSinirM: Math.round(eniyi.altSinirM),
    kuzeyFarkM: eniyi.kuzeyFarkM,
    enDikEgimDerece: eniyi.enDikEgimDerece,
    gecisM: 0,
  };
  // gecisM: yumuşak IoU eğrisi; en yüksek değerin GECIS_TOLERANSI içinde kalan EN GENİŞ geçiş seçilir (uyum
  // neredeyse aynıyken sert kar sınırı yerine yumuşak sınır; görüntüde basamak çizgisi olmasın)
  const p = new Float64Array(n);
  const egri: { gecisM: number; yumusakIou: number }[] = [];
  for (const g of arama.gecisM) {
    const k = { ...kural, gecisM: g };
    for (let i = 0; i < n; i++) p[i] = karYumusak(k, o.h[i], o.egim[i], o.kuzeylik[i]);
    egri.push({ gecisM: g, yumusakIou: yumusakIou(p, o.oran) });
  }
  const enYuksek = Math.max(...egri.map((e) => e.yumusakIou));
  let secilen = egri[0];
  for (const e of egri) if (e.yumusakIou >= enYuksek - GECIS_TOLERANSI - 1e-12 && e.gecisM > secilen.gecisM) secilen = e;
  if (secilen.yumusakIou < enYuksek - GECIS_TOLERANSI - 1e-12) secilen = egri.find((e) => e.yumusakIou === enYuksek)!;
  const eniyiYumusak = secilen.yumusakIou;
  kural.gecisM = secilen.gecisM;
  // yuvarlanmış kuralla ikili IoU'yu yeniden hesapla (raporlanan değer kuralın kendisinin)
  const tahmin = new Uint8Array(n);
  let kuralSay = 0;
  for (let i = 0; i < n; i++) if (karIkili(kural, o.h[i], o.egim[i], o.kuzeylik[i])) { tahmin[i] = 1; kuralSay++; }
  const r = iou(tahmin, maske);
  return { kural, iou: r.iou, kesisim: r.kesisim, birlesim: r.birlesim, yumusakIou: eniyiYumusak, yumusakIouEnYuksek: enYuksek, gecisEgrisi: egri, maskeOrnek: maskeSay, kuralOrnek: kuralSay, ornek: n };
}
