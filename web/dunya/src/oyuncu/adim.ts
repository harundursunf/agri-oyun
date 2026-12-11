// Yürüyüş kliplerinde ayak teması ve adım hızı ölçümü (MIMARI.md §6.7, §8.3).
// Saf three: araç (araclar/model/ual-yer-tutucu.ts, Node), testler ve tarayıcı aynı kodu kullanır.
//
// Klipler yerinde oynar (kök hareketsiz). Yere basan ayak bu yüzden köke göre geriye, karakterin olması
// gereken hızıyla kayar. Bu hız adım hızıdır.
//
// Temas (topuk VE parmak), kök uzayında, zemin y = 0 (model ayakta, tabanı 0'da):
//   - parmak noktası: parmak kökü (UAL: DEF-toe; UE adlandırması: ball). Dinlenme yüksekliğinin en çok
//     TEMAS.pay kadar üstündeyse parmak yerde.
//   - topuk noktası: dinlenme pozunda bileğin (DEF-foot / foot) tam altında zemindeki nokta; ayak kemiğine
//     bağlı taşınır (topuk yuvarlanmasında dönme merkezi). y < TEMAS.pay ise topuk yerde.
//   Temas noktası parmak yerdeyse parmak kökü (itişte dönme merkezi), değilse topuktur.
//
// Çıktılar:
//   - adimHizi: temas noktasının geriye yatay hızının ortancası (iki ayak) → bilgi.json adim_hizi_m_sn;
//   - pencereler: her temas penceresi (değme → kalkma) için süre, yer değiştirme ve ortalama hız
//     (yer değiştirme / süre; bağımsız doğrulama);
//   - tablo: döngü TEMAS.kutu eşit parçaya bölünür; her parçada dayanak ayağın temas noktasının geriye hızı
//     (m/s, oran 1), iki ayak da havadaysa NaN. Dayanak ayak: yalnız biri yerdeyse o, çift destekte yeni basan
//     (öndeki) ayak (dayanakAyak). animasyon.ts temas parçalarını bu hızla kaymasız oynatır.

import { AnimationMixer, Matrix4, Vector3, type AnimationClip, type Object3D } from 'three';

export const TEMAS = {
  /** Temas payı (m): dinlenme yüksekliğinin bu kadar üstüne dek ayak yerde sayılır */
  pay: 0.01,
  /** Döngünün bölündüğü parça sayısı (animasyon tablosu) */
  kutu: 64,
} as const;

/** [sol, sağ] */
export interface AyakKemikleri {
  bilek: [Object3D, Object3D];
  parmak: [Object3D, Object3D];
}

/** Bilinen iskelet adlandırmaları: UAL1 (Quaternius) ve UE/MPFB game_engine */
const AD_TAKIMLARI = [
  { bilek: ['DEF-footL', 'DEF-footR'], parmak: ['DEF-toeL', 'DEF-toeR'] },
  { bilek: ['foot_l', 'foot_r'], parmak: ['ball_l', 'ball_r'] },
] as const;

export function ayakKemikleriBul(kok: Object3D): AyakKemikleri | null {
  for (const t of AD_TAKIMLARI) {
    const b = t.bilek.map((a) => kok.getObjectByName(a));
    const p = t.parmak.map((a) => kok.getObjectByName(a));
    if (b.every(Boolean) && p.every(Boolean)) {
      return { bilek: [b[0]!, b[1]!], parmak: [p[0]!, p[1]!] };
    }
  }
  return null;
}

export interface Dinlenme {
  parmakY: [number, number];
  /** Topuk noktası, ayak (bilek) kemiğinin yerel uzayında */
  topukYerel: [Vector3, Vector3];
}

const tersKok = new Matrix4();

/** Kemiğin kök uzayındaki konumu (kök sahnede bir yerde olsa da) */
function kokUzayinda(kok: Object3D, kemik: Object3D, hedef: Vector3): Vector3 {
  return kemik.getWorldPosition(hedef).applyMatrix4(tersKok);
}

/** Kök DİNLENME pozundayken çağrılmalı (yüklemeden hemen sonra, hiçbir klip oynamadan). */
export function dinlenmeOlc(kok: Object3D, k: AyakKemikleri): Dinlenme {
  kok.updateMatrixWorld(true);
  tersKok.copy(kok.matrixWorld).invert();
  const v = new Vector3();
  const parmakY: [number, number] = [kokUzayinda(kok, k.parmak[0], v).y, kokUzayinda(kok, k.parmak[1], v).y];
  const topuk = (a: number) => {
    const b = kokUzayinda(kok, k.bilek[a], new Vector3());
    // Kök uzayındaki zemin noktası → dünya → bilek kemiğinin yereli
    return k.bilek[a].worldToLocal(new Vector3(b.x, 0, b.z).applyMatrix4(kok.matrixWorld));
  };
  if (!parmakY.every((y) => y > -0.05 && y < 0.12)) throw new Error(`parmak kökü dinlenmede zeminden uzak: ${parmakY}`);
  return { parmakY, topukYerel: [topuk(0), topuk(1)] };
}

/** a ayağının parmak ve topuk noktaları (kök uzayı); kök ve kemiklerin matrixWorld'ü güncel olmalı */
export function temasNoktalari(
  kok: Object3D, k: AyakKemikleri, d: Dinlenme, a: number, parmak: Vector3, topuk: Vector3,
): { parmakta: boolean; topukta: boolean } {
  tersKok.copy(kok.matrixWorld).invert();
  kokUzayinda(kok, k.parmak[a], parmak);
  topuk.copy(d.topukYerel[a]).applyMatrix4(k.bilek[a].matrixWorld).applyMatrix4(tersKok);
  return { parmakta: parmak.y < d.parmakY[a] + TEMAS.pay, topukta: topuk.y < TEMAS.pay };
}

export interface TemasPenceresi {
  ayak: 'sol' | 'sag';
  /** Döngü oranı [0, 1): değme ve kalkma */
  bas: number;
  son: number;
  /** s (oran 1) */
  sure: number;
  /** Temas noktasının geriye yatay yer değiştirmesi (m) */
  yolM: number;
  /** yolM / sure (m/s) */
  ortalamaHiz: number;
}

export interface AdimOlcumu {
  /** Klip süresi (s) */
  sure: number;
  /** m/s: temas noktasının geriye hızının ortancası */
  adimHizi: number;
  /** Temas hızlarının çeyrekler arası genişliği (m/s) */
  hizYayilimi: number;
  /** Sol ayağın en uzun temas penceresinin başı (döngü oranı) */
  solAyakFazi: number;
  /** En az bir ayağın yerde olduğu döngü oranı */
  temasOrani: number;
  pencereler: TemasPenceresi[];
  /** Temas noktası hızının tersi: modelin ileri yönü (yatay, birim; +z beklenir) */
  ileri: [number, number];
  /** Döngüdeki parça başına temas hızı (m/s); NaN: iki ayak da havada */
  tablo: Float32Array;
}

/**
 * Dayanak ayak (tabloya ve kaymasız oynatmaya giren): yalnız biri yerdeyse o; çift destekte temas yaşı küçük
 * olan, yani yeni basan öndeki ayak; yaşlar eşitse −1 (ikisinin ortalaması). Yerde olmayan ayağın yaşı −1;
 * ikisi de havadaysa sonuç anlamsızdır (çağıran temas denetler).
 */
export function dayanakAyak(yasSol: number, yasSag: number): -1 | 0 | 1 {
  if (yasSol < 0) return 1;
  if (yasSag < 0) return 0;
  return yasSol < yasSag ? 0 : yasSag < yasSol ? 1 : -1;
}

function ortanca(d: number[]): number {
  const s = [...d].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}
function ceyrek(d: number[], q: number): number {
  const s = [...d].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
}

/**
 * Bir yürüyüş klibini `hz` örnekle ölçer. Kendi AnimationMixer'ını kurar ve bitince bırakır (kemikler
 * dinlenme pozuna döner). Model +z'ye bakar (glTF); hız −z yönündeki geriye kaymadır.
 */
export function adimOlc(kok: Object3D, klip: AnimationClip, k: AyakKemikleri, dinlenme: Dinlenme, hz = 240): AdimOlcumu {
  const adet = Math.max(64, Math.round(klip.duration * hz));
  const h = adet / klip.duration;
  const mixer = new AnimationMixer(kok);
  mixer.clipAction(klip).play();
  const topuk: Vector3[][] = [[], []];
  const parmak: Vector3[][] = [[], []];
  const parmakDegiyor: boolean[][] = [[], []];
  const topukDegiyor: boolean[][] = [[], []];
  for (let i = 0; i < adet; i++) {
    mixer.setTime((i * klip.duration) / adet);
    kok.updateMatrixWorld(true);
    for (let a = 0; a < 2; a++) {
      const p = new Vector3();
      const t = new Vector3();
      const d = temasNoktalari(kok, k, dinlenme, a, p, t);
      parmak[a].push(p);
      topuk[a].push(t);
      parmakDegiyor[a].push(d.parmakta);
      topukDegiyor[a].push(d.topukta);
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(kok);

  const once = (i: number) => (i - 1 + adet) % adet;
  const sonra = (i: number) => (i + 1) % adet;
  const temas = [0, 1].map((a) => parmakDegiyor[a].map((p, i) => p || topukDegiyor[a][i]));

  /** a ayağının i örneğindeki geriye hızı (m/s) ve yatay hız vektörü; nokta türü i'deki temasa göre */
  const yon = new Vector3();
  function hiz(a: number, i: number): number {
    const yol = parmakDegiyor[a][i] ? parmak[a] : topuk[a];
    yon.subVectors(yol[sonra(i)], yol[once(i)]).multiplyScalar(h / 2);
    yon.y = 0;
    return -yon.z;
  }

  // Temas yaşı (örnek): pencerenin başından beri geçen örnek; yerde değilse −1. Çift destekte tabloya yeni
  // basan (öndeki, yükü alan) ayak girer: arkadaki ayak itişte parmağıyla kalkarken öndekinden yavaş süpürür
  // (UAL Walk_Loop: öndeki topuk 1,2–1,45, arkadaki parmak 0,15–0,75 m/s) ve iki ayak birden sabitlenemez.
  // Öndeki ayağı sabitlemek, ikisinin ortalamasından iyidir: ortalamada öndeki topuk geriye kayar.
  const yas = [0, 1].map((a) => {
    const t = temas[a];
    const y = new Int32Array(adet).fill(-1);
    const bos = t.indexOf(false);
    if (bos < 0) return y.fill(adet); // hep yerde
    for (let s = 1; s <= adet; s++) {
      const i = (bos + s) % adet;
      if (t[i]) y[i] = t[once(i)] ? y[once(i)] + 1 : 0;
    }
    return y;
  });

  const hizlar: number[] = [];
  const toplamYon = new Vector3();
  const kutuToplam = new Float64Array(TEMAS.kutu);
  const kutuTemas = new Float64Array(TEMAS.kutu);
  const kutuOrnek = new Float64Array(TEMAS.kutu);
  let temasliOrnek = 0;
  for (let i = 0; i < adet; i++) {
    const kutu = Math.min(TEMAS.kutu - 1, Math.floor((i * TEMAS.kutu) / adet));
    kutuOrnek[kutu]++;
    // Adım hızı (ortanca) iki ayağın bütün temaslarından; tablo dayanak ayaktan
    for (let a = 0; a < 2; a++) {
      if (!temas[a][i]) continue;
      hizlar.push(hiz(a, i));
      toplamYon.add(yon);
    }
    const dayanak = dayanakAyak(yas[0][i], yas[1][i]);
    let n = 0;
    let t = 0;
    for (let a = 0; a < 2; a++) {
      if (!temas[a][i] || (dayanak >= 0 && a !== dayanak)) continue;
      t += hiz(a, i);
      n++;
    }
    if (n > 0) {
      temasliOrnek++;
      kutuTemas[kutu]++;
      kutuToplam[kutu] += t / n;
    }
  }
  if (hizlar.length < 10) throw new Error(`${klip.name}: ayak teması bulunamadı`);

  const tablo = new Float32Array(TEMAS.kutu);
  for (let k2 = 0; k2 < TEMAS.kutu; k2++) {
    // Parçanın en az yarısında temas varsa temas parçasıdır
    tablo[k2] = kutuTemas[k2] * 2 >= kutuOrnek[k2] ? kutuToplam[k2] / kutuTemas[k2] : Number.NaN;
  }

  // Temas pencereleri (döngüsel): değme → kalkma
  const pencereler: TemasPenceresi[] = [];
  for (let a = 0; a < 2; a++) {
    const t = temas[a];
    const ilk = t.findIndex((x, i) => x && !t[once(i)]);
    if (ilk < 0) continue;
    for (let s = 0; s < adet; s++) {
      const i = (ilk + s) % adet;
      if (!t[i] || t[once(i)]) continue;
      let j = i;
      let yol = 0;
      while (t[sonra(j)] && sonra(j) !== i) {
        const p = parmakDegiyor[a][j] && parmakDegiyor[a][sonra(j)] ? parmak[a] : topuk[a];
        yol += p[j].z - p[sonra(j)].z;
        j = sonra(j);
      }
      const ornek = ((j - i + adet) % adet) + 1;
      const sure = ornek / h;
      pencereler.push({
        ayak: a === 0 ? 'sol' : 'sag', bas: i / adet, son: (j + 1) / adet % 1, sure, yolM: yol,
        ortalamaHiz: ornek > 1 ? yol / ((ornek - 1) / h) : 0,
      });
    }
  }
  const sol = pencereler.filter((p) => p.ayak === 'sol').sort((x, y) => y.sure - x.sure)[0];

  toplamYon.normalize();
  return {
    sure: klip.duration,
    adimHizi: ortanca(hizlar),
    hizYayilimi: ceyrek(hizlar, 0.75) - ceyrek(hizlar, 0.25),
    solAyakFazi: sol ? sol.bas : 0,
    temasOrani: temasliOrnek / adet,
    pencereler,
    ileri: [-toplamYon.x, -toplamYon.z],
    tablo,
  };
}

/** Modelin bütün yürüyüş kliplerini ölçer; ayak kemikleri yoksa null. Kök dinlenme pozunda olmalı. */
export function yuruyusOlc<K extends string>(
  kok: Object3D, klipler: Readonly<Record<K, AnimationClip>>, hz = 240,
): Record<K, AdimOlcumu> | null {
  const k = ayakKemikleriBul(kok);
  if (!k) return null;
  const dinlenme = dinlenmeOlc(kok, k);
  const sonuc = {} as Record<K, AdimOlcumu>;
  for (const ad of Object.keys(klipler) as K[]) sonuc[ad] = adimOlc(kok, klipler[ad], k, dinlenme, hz);
  return sonuc;
}
