// P5. Oyuncu (MIMARI.md §6.7, §8.3).
//
// - Kontrolcü 'yaya' (hareket.ts): ivmeli hız, yumuşak dönüş, elle yerçekimi, KCC.
// - Karakter: statik/model/yer-tutucu.glb (UAL1 mankeni); yüklenemezse kapsül ve konsol uyarısı.
//   Animasyon karışımı animasyon.ts'te (bekle ↔ yuru ↔ kos ↔ hizli_kos, adım hızına göre, ortak fazlı,
//   temas fazında kaymasız; ayak teması yüklemede adim.ts ile ölçülür).
// - Görüntü: sabit adımlar arası ara değerleme; ayak zemine (fizik ışınıyla) oturtulur, KCC'nin otomatik
//   basamak sıçraması kısa sürede yumuşatılır. Gölge haritası yokken (düşük kademe) gölge lekesi.
// - Rapier'i ilk görüntü hazır olduktan sonra bu modül başlatır (fizik/index.ts, fizikEki).
//
// nesne.position oyuncunun AYAK noktasıdır (yerel); kamera hedefi bunun 1,6 m üstü.

import { CapsuleGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Light, type Object3D } from 'three';
import { yonSahneDonusu, yonuIndirge } from '../../../../ortak/izgara.ts';
import type { GirdiDurumu, UtmNokta } from '../../../../ortak/sozlesme.ts';
import type { AraziSistemi, DunyaBaglami, FizikDunyasi, HareketKlibi, OyuncuSistemi } from '../cekirdek/arayuzler.ts';
import { fizikEki } from '../fizik/index.ts';
import { animasyonDenetcisiKur, type AnimasyonDenetcisi } from './animasyon.ts';
import { aciFarki, AYAK_MERKEZ, KAPSUL, yayaKontrolcuKur } from './hareket.ts';
import { golgeLekesiKur } from './leke.ts';
import { karakterYukle, oyuncuModeliSec, type YuklenenKarakter } from './model.ts';

export { HIZ, KAPSUL } from './hareket.ts';

const ADIM = 1 / 60;
const sinirla = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** Ayak zemin düzeltmesi: ışınla bulunan zemin, KCC ayağının bu aralığındaysa ayak oraya oturur (m) */
const ZEMIN_ARALIGI = { asagi: 0.25, yukari: 0.06 } as const;
/** Bundan büyük tek adımlık düşey sıçrama (otomatik basamak) yumuşatılır (m) ve sönüm hızı (1/s) */
const SICRAMA = { esik: 0.1, sonum: 16 } as const;
/** Rapier, ilk görüntüden sonra en geç bu kadar kare beklenir (arazi hiç boşa çıkmasa da) */
const RAPIER_EN_GEC_KARE = 600;
/** Zemin ışını ayağın bu kadar altına da bakar (gölge lekesi havada solar) */
const LEKE_ISIN_EK = 1.5;

function kapsulGorseli(): Object3D {
  const g = new Group();
  const m = new Mesh(
    new CapsuleGeometry(KAPSUL.yaricap, KAPSUL.yarimBoy * 2, 4, 12),
    new MeshStandardMaterial({ color: 0x6b6660, roughness: 0.8 }),
  );
  m.position.y = AYAK_MERKEZ;
  m.castShadow = true;
  g.add(m);
  return g;
}

export async function oyuncuKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): Promise<OyuncuSistemi> {
  await fizik.hazir;
  const ek = fizikEki(fizik);
  const govde = fizik.karakterKur(KAPSUL.yaricap, KAPSUL.yarimBoy);
  const kontrolcu = yayaKontrolcuKur(govde, b.orijin);

  const nesne = new Group();
  nesne.name = 'oyuncu';
  b.sahne.add(nesne);
  /** Dönüşte yana, hızlanmada öne hafif eğilme; ayak noktası çevresinde */
  const egim = new Group();
  egim.name = 'oyuncu-egim';
  nesne.add(egim);

  // --- Karakter modeli ---
  let yuklenen: YuklenenKarakter | null = null;
  let anim: AnimasyonDenetcisi | null = null;
  let modelHatasi: string | null = null;
  const secilen = oyuncuModeliSec(location.search);
  try {
    yuklenen = await karakterYukle(secilen.glb, secilen.bilgi);
    egim.add(yuklenen.model.kok);
    anim = animasyonDenetcisiKur(yuklenen.model, yuklenen.ayakFazi, yuklenen.adim);
  } catch (h) {
    modelHatasi = h instanceof Error ? h.message : String(h);
    console.warn(`Oyuncu modeli yüklenemedi (${secilen.glb}); kapsül çiziliyor:`, modelHatasi);
    egim.add(kapsulGorseli());
  }

  // --- Gölge lekesi ---
  const leke = golgeLekesiKur();
  b.sahne.add(leke.nesne);

  // --- Görsel durum ---
  const merkez = new Vector3();
  const asagi = new Vector3(0, -1, 0);
  const sonHedef = new Vector3();
  let sonHedefVar = false;
  let ySicrama = 0;
  let zeminDuzeltme = 0;
  let kare = 0;
  let rapierIstendi = false;
  let yanEgim = 0;
  let oneEgim = 0;
  let sonYatayHiz = 0;
  let pozSabit = false;
  let uzaklikKipi = false;
  const gizlenen = new Map<Object3D, boolean>();
  /** Test: kayan orijin olmadan uzakta çizim (yalnız denetim karşılaştırması için) */
  const ofset = new Vector3();
  const uygulananOfset = new Vector3();

  // --- Test ölçümleri ---
  const olcum = { toplamMs: 0, adet: 0, enCokMs: 0 };
  let iz: { utm: UtmNokta[]; kayma: number; acik: boolean } = { utm: [], kayma: 0, acik: false };

  b.orijin.kaydirmaDinle((fark) => {
    nesne.position.add(fark);
    sonHedef.add(fark);
    leke.nesne.position.add(fark);
    if (iz.acik) iz.kayma++;
  });

  function isinla(p: Readonly<UtmNokta>, yon: number): void {
    nesne.position.sub(uygulananOfset);
    uygulananOfset.set(0, 0, 0);
    kontrolcu.isinla(p, yon);
    nesne.position.copy(kontrolcu.ayak);
    nesne.rotation.y = yonSahneDonusu(kontrolcu.yon);
    // Işınlama yeni bir başlangıçtır: görsel yumuşatmaların birikimi sıfırlanır
    sonHedefVar = false;
    ySicrama = 0;
    zeminDuzeltme = 0;
    yanEgim = 0;
    oneEgim = 0;
    sonYatayHiz = 0;
    egim.rotation.set(0, 0, 0);
    if (iz.acik) iz.utm = [];
  }

  function sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number): void {
    if (uygulananOfset.lengthSq() > 0) {
      nesne.position.sub(uygulananOfset);
      uygulananOfset.set(0, 0, 0);
    }
    if (b.test) {
      const t0 = performance.now();
      kontrolcu.sabitAdim(dt, g, kameraYonu);
      const s = performance.now() - t0;
      olcum.toplamMs += s;
      olcum.adet++;
      if (s > olcum.enCokMs) olcum.enCokMs = s;
    } else {
      kontrolcu.sabitAdim(dt, g, kameraYonu);
    }
  }

  function rapierTetigi(): void {
    if (rapierIstendi || !ek) return;
    // ilk görüntü: en az 3 kare çizilmiş (ana.ts'in hazır koşuluyla aynı), arazi boşta; test kipinde data-durum
    const cizilen = kare - 1;
    const hazir = !b.test || document.documentElement.dataset.durum === 'hazir';
    if ((cizilen >= 3 && arazi.bosta() && hazir) || cizilen >= RAPIER_EN_GEC_KARE) {
      rapierIstendi = true;
      ek.rapierBaslat().catch((h: unknown) => {
        console.error('Rapier yüklenemedi; zemine kenetlenerek sürülüyor:', h);
      });
    }
  }

  /**
   * Eğilme [görsel ayar]: dönüşte merkezcil ivmenin yönüne (atan(v·ω/g)'nin %15'i, en çok 8°), hızlanırken
   * öne, yavaşlarken geriye (en çok 4,5°). Kritik olmayan, kısa sönümlü; yerdeyken.
   */
  function egimGuncelle(dt: number): void {
    if (dt <= 0 || pozSabit) {
      if (pozSabit) egim.rotation.set(0, 0, 0);
      return;
    }
    const yerde = kontrolcu.durum !== 'havada';
    const acisal = aciFarki(kontrolcu.yon, kontrolcu.oncekiYon) / ADIM;
    const yanHedef = yerde ? sinirla(Math.atan((kontrolcu.yatayHiz * acisal) / 9.81) * 0.15, -0.14, 0.14) : 0;
    const ivme = (kontrolcu.yatayHiz - sonYatayHiz) / dt;
    sonYatayHiz = kontrolcu.yatayHiz;
    const oneHedef = yerde ? sinirla(ivme * 0.009, -0.08, 0.08) : 0;
    const k = 1 - Math.exp(-8 * dt);
    yanEgim += (yanHedef - yanEgim) * k;
    oneEgim += (oneHedef - oneEgim) * k;
    // Model +z'ye bakar: z çevresinde pozitif dönüş başı sağa (−x) yatırır, x çevresinde öne (+z)
    egim.rotation.set(oneEgim, 0, yanEgim);
  }

  /** ?test&sahne=uzaklik: ilk karede uzaklık kipi (sonradan eklenen yapılar da gizlensin diye kurulumda değil) */
  let uzaklikSahnesi = b.test !== null && new URLSearchParams(location.search).get('sahne') === 'uzaklik';

  function uzaklikKipiAyarla(acik: boolean): void {
    uzaklikKipi = acik;
    if (acik) {
      for (const c of b.sahne.children) {
        if (c === nesne || (c as Light).isLight || gizlenen.has(c)) continue;
        gizlenen.set(c, c.visible);
        c.visible = false;
      }
    } else {
      for (const [c, gorunur] of gizlenen) c.visible = gorunur;
      gizlenen.clear();
    }
  }

  function kareGuncelle(dt: number, alfa: number): void {
    kare++;
    rapierTetigi();
    if (uzaklikSahnesi) {
      uzaklikSahnesi = false;
      uzaklikKipiAyarla(true);
      pozSabit = true;
      anim?.sabitle('yuru', 0.45);
    }
    const a = Math.min(Math.max(alfa, 0), 1);
    nesne.position.lerpVectors(kontrolcu.oncekiAyak, kontrolcu.ayak, a);
    const yon = yonuIndirge(kontrolcu.oncekiYon + aciFarki(kontrolcu.yon, kontrolcu.oncekiYon) * a);
    nesne.rotation.y = yonSahneDonusu(yon);

    // Otomatik basamak sıçramasını yumuşat: hedef tek karede çok değişirse fark sönerek kapanır
    if (sonHedefVar) {
      const dy = nesne.position.y - sonHedef.y;
      if (Math.abs(dy) > SICRAMA.esik && Math.hypot(nesne.position.x - sonHedef.x, nesne.position.z - sonHedef.z) < 1) ySicrama -= dy;
    }
    sonHedef.copy(nesne.position);
    sonHedefVar = true;
    ySicrama *= Math.exp(-SICRAMA.sonum * dt);
    if (Math.abs(ySicrama) < 1e-4) ySicrama = 0;

    // Ayak zemine: kapsül eğimde zemine merkezinin altından değil yandan değer; ayağı merkezin altındaki
    // zemine indir (yapılar dahil, fizik ışını)
    merkez.copy(nesne.position);
    merkez.y += AYAK_MERKEZ;
    const v = fizik.isin(merkez, asagi, AYAK_MERKEZ + LEKE_ISIN_EK);
    let hedefDuzeltme = 0;
    let lekeGoster = false;
    if (v) {
      const zeminY = v.nokta.y;
      const fark = zeminY - nesne.position.y;
      if (kontrolcu.durum !== 'havada' && fark > -ZEMIN_ARALIGI.asagi && fark < ZEMIN_ARALIGI.yukari) hedefDuzeltme = fark;
      lekeGoster = b.kademe.golge === 'leke' || !b.renderer.shadowMap.enabled;
      if (lekeGoster) leke.yerlestir(v.nokta, v.normal, nesne.position.y - zeminY);
    }
    zeminDuzeltme += (hedefDuzeltme - zeminDuzeltme) * (1 - Math.exp(-20 * dt));
    leke.nesne.visible = lekeGoster && !uzaklikKipi;
    nesne.position.y += zeminDuzeltme + ySicrama;

    anim?.guncelle(dt, kontrolcu.yatayHiz, kontrolcu.durum === 'havada');
    egimGuncelle(dt);

    // Uzaklık testi (yalnız ?test): çizilen konum UTM'de 1 cm'ye yuvarlanır. KCC'nin milimetre altı yükseklik
    // farkları karakteri piksel altı kaydırıp karşılaştırmayı kirletmesin; ölçülen yalnız çizim hassasiyeti olsun.
    if (uzaklikKipi) {
      const o = b.orijin.orijin;
      nesne.position.set(
        Math.round((o.e + nesne.position.x) * 100) / 100 - o.e,
        Math.round((o.h + nesne.position.y) * 100) / 100 - o.h,
        o.n - Math.round((o.n - nesne.position.z) * 100) / 100,
      );
    }

    if (iz.acik) iz.utm.push(b.orijin.utmye(nesne.position));
    if (ofset.lengthSq() > 0) {
      nesne.position.add(ofset);
      uygulananOfset.copy(ofset);
    }
  }

  const sistem: OyuncuSistemi = {
    nesne,
    get konum() {
      return kontrolcu.anlik().konum;
    },
    get yon() {
      return kontrolcu.yon;
    },
    kontrolcu,
    isinla,
    sabitAdim,
    kare: kareGuncelle,
    anlik: () => kontrolcu.anlik(),
  };

  // --- Test işlevleri (yalnız ?test) ---
  if (b.test) {
    const t = b.test;
    const utmIsinla = (e: unknown, n: unknown, h: unknown, yon: unknown) => {
      const ee = Number(e);
      const nn = Number(n);
      const hh = h === undefined || h === null ? (arazi.yukseklik(ee, nn) ?? kontrolcu.anlik().konum.h) : Number(h);
      arazi.oyuncuKonumu({ e: ee, n: nn, h: hh });
      isinla({ e: ee, n: nn, h: hh }, yon === undefined || yon === null ? kontrolcu.yon : Number(yon));
      return kontrolcu.anlik().konum;
    };
    t.islevEkle('oyuncu.isinla', utmIsinla);
    t.islevEkle('oyuncu.anlik', () => kontrolcu.anlik());
    t.islevEkle('oyuncu.durum', () => ({
      durum: kontrolcu.durum,
      yerde: kontrolcu.yerde,
      yatayHiz: kontrolcu.yatayHiz,
      istenenHiz: kontrolcu.istenenHiz,
      yon: kontrolcu.yon,
      model: yuklenen
        ? { url: yuklenen.url, ucgen: yuklenen.ucgen, boy: yuklenen.model.boy, adimHizi: yuklenen.model.adimHizi }
        : { hata: modelHatasi },
      animasyon: anim ? { agirlik: { ...anim.agirlik }, faz: anim.faz, hiz: anim.hiz, temasFazli: anim.temasFazli } : null,
      egim: { yan: yanEgim, one: oneEgim },
      rapier: ek?.rapierHazir ?? false,
      rapierIstendi,
      kare,
      leke: leke.nesne.visible,
    }));
    /** sabitAdim ve fizik.adim süreleri (ms); sifirla=true ölçümü baştan başlatır */
    t.islevEkle('oyuncu.olcum', (sifirla) => {
      const f = ek?.adimOlcumu ?? { toplamMs: 0, adet: 0, enCokMs: 0 };
      const sonuc = {
        sabitAdim: { adet: olcum.adet, ortalamaMs: olcum.adet ? olcum.toplamMs / olcum.adet : null, enCokMs: olcum.enCokMs },
        fizikAdim: { adet: f.adet, ortalamaMs: f.adet ? f.toplamMs / f.adet : null, enCokMs: f.enCokMs },
        toplamOrtalamaMs: olcum.adet && f.adet ? olcum.toplamMs / olcum.adet + f.toplamMs / f.adet : null,
      };
      if (sifirla) {
        olcum.toplamMs = 0;
        olcum.adet = 0;
        olcum.enCokMs = 0;
        ek?.olcumuSifirla();
      }
      return sonuc;
    });
    /** Kare izi: her karede çizilen ayak konumu (UTM). 'basla' | 'bitir' | 'oku' */
    t.islevEkle('oyuncu.iz', (komut) => {
      if (komut === 'basla') iz = { utm: [], kayma: 0, acik: true };
      if (komut === 'bitir') iz.acik = false;
      let enBuyuk = 0;
      let yol = 0;
      for (let i = 1; i < iz.utm.length; i++) {
        const p = iz.utm[i - 1];
        const q = iz.utm[i];
        const d = Math.hypot(q.e - p.e, q.n - p.n, q.h - p.h);
        yol += Math.hypot(q.e - p.e, q.n - p.n);
        if (d > enBuyuk) enBuyuk = d;
      }
      return { kare: iz.utm.length, kayma: iz.kayma, enBuyukSicramaM: enBuyuk, yatayYolM: yol, acik: iz.acik };
    });
    /**
     * Kare döngüsünün çizimsiz öykünmesi (ana.ts §6.2 sırası): sabitAdim → fizik.adim → orijin →
     * kare → arazi.oyuncuKonumu → kuyruk. Uzun yürüyüşleri (3 km) gerçek zamanı beklemeden sınar.
     */
    t.islevEkle('oyuncu.yuruyus', (metre, yon, kosu) => {
      const hedef = Number(metre);
      const y = Number(yon ?? kontrolcu.yon);
      const g: GirdiDurumu = {
        ileri: 1, sag: 0, kos: kosu !== 'yuru', hizliKos: kosu === 'hizli_kos', etkilesim: false, menu: false,
        kameraDx: 0, kameraDy: 0, kaynak: 'klavye',
      };
      const bas = kontrolcu.anlik().konum;
      let onceki = b.orijin.utmye(nesne.position);
      let kayma = 0;
      const dinle = b.orijin.kaydirmaDinle(() => kayma++);
      let enBuyuk = 0;
      let adim = 0;
      let yol = 0;
      const t0 = performance.now();
      while (yol < hedef && adim < 200_000) {
        sabitAdim(ADIM, g, y);
        fizik.adim(ADIM);
        b.orijin.gerekirseKaydir(nesne.position);
        kareGuncelle(ADIM, 0);
        arazi.oyuncuKonumu(kontrolcu.anlik().konum);
        b.kuyruk.calistir(b.kademe.yuklemeButcesiMs);
        const simdi = b.orijin.utmye(nesne.position);
        const d = Math.hypot(simdi.e - onceki.e, simdi.n - onceki.n, simdi.h - onceki.h);
        if (d > enBuyuk) enBuyuk = d;
        onceki = simdi;
        const k = kontrolcu.anlik().konum;
        yol = Math.hypot(k.e - bas.e, k.n - bas.n);
        adim++;
      }
      dinle();
      return {
        adim, kayma, enBuyukSicramaM: enBuyuk, yolM: yol, sureMs: performance.now() - t0,
        son: kontrolcu.anlik().konum, orijin: { ...b.orijin.orijin },
      };
    });
    /** Pozu dondurur (görüntü karşılaştırma): klip adı ve zaman (s); null serbest bırakır */
    t.islevEkle('oyuncu.pozSabitle', (klip, saniye) => {
      pozSabit = klip !== null && klip !== undefined;
      anim?.sabitle((klip ?? null) as HareketKlibi | null, Number(saniye ?? 0));
      return anim !== null;
    });
    /** 20 km testi: sahnede yalnız karakter ve ışıklar kalır */
    t.islevEkle('oyuncu.uzaklikKipi', (acik) => {
      uzaklikKipiAyarla(Boolean(acik));
      return uzaklikKipi;
    });
    /** Denetim: karakteri ve kamerayı (kamera hedefi izler) kayan orijin OLMADAN bu kadar uzakta çizer */
    t.islevEkle('oyuncu.ofset', (x, y, z) => {
      ofset.set(Number(x ?? 0), Number(y ?? 0), Number(z ?? 0));
      return ofset.toArray();
    });
  }

  return sistem;
}
