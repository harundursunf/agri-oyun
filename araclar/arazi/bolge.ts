// Bölge dosyası (MIMARI.md §5.3 adım 7): araclar/veri/bolgeler.json + OSM + düzeltilmiş arazi →
// statik/dunya/v1/bolge/<id>.json (BolgeTanimi, ortak/sozlesme.ts).

import { azimut, yonVektoru } from '../../ortak/izgara.ts';
import type { BolgeTanimi, Duzeltme as DuzeltmeKaydi, KaroAdresi, TetikTanimi, Uretim, UtmNokta, YapiYerlesimi } from '../../ortak/sozlesme.ts';
import { utmye } from '../../ortak/utm.ts';
import { parcaNoktasi, type PlatformDuzeltmesi, type YolParcasi } from './duzeltme.ts';
import { cokgendeMi, type OsmGiris, type UtmXY } from './osm.ts';

/** araclar/veri/bolgeler.json'daki bölge kaydı (yalnız kullanılan alanlar) */
export interface BolgeKaydi {
  id: string;
  ad: string;
  ilce: string;
  oynanabilir: { tur: 'kutu'; eMin: number; eMax: number; nMin: number; nMax: number };
  ufukKutusu: { z: number; xMin: number; xMax: number; yMin: number; yMax: number; utm: { eMin: number; eMax: number; nMin: number; nMax: number } };
  yakinKutu: { z: number; xMin: number; xMax: number; yMin: number; yMax: number; utm: { eMin: number; eMax: number; nMin: number; nMax: number } };
  zirve: { enlem: number; boylam: number; kaynak: string };
  orijin: { e: number; n: number; kaynak: string };
  baslangic: { yolBoyuM: number; yon: 'saraya-dogru'; kaynak: string };
  gorusYaricapi: { deger: number };
  tetikler: { id: string; tur: 'yer'; yer: string; kaynak: string; enlem: number; boylam: number; yaricap: number; istem: string }[];
  yapilar: {
    id: string; osm?: string; model: string; durum: YapiYerlesimi['durum'];
    taban: { kaynak: string; en?: number; boy?: number };
    /** "giris": konum tetiğin OSM giriş düğümü, yön yonDerece (ızgara azimutu, derece). Yoksa saray platformu. */
    yerlesim?: 'giris'; yonDerece?: number; zemin?: boolean; gizli?: boolean;
    /** Ana giriş düğümünden yonDerece (ızgara azimutu) doğrultusunda geriM içeriden ötesi çizilmez (YapiYerlesimi.kes) */
    kes?: { geriM: number; yonDerece: number }[];
  }[];
  testKameralari: Record<string, KameraKaydi>;
  /** yolBoyuM: ölçüm yolunun ana girişten geriye uzunluğu; verilmezse başlangıçtan başlar */
  olcumYolu: { adimM: number; yolBoyuM?: number };
}

export type KameraKaydi =
  | { tur: 'giris-onu'; uzaklikM: number; ustM: number; hedefUstM: number }
  | { tur: 'saray-ustu'; ustM: number; yatayM: number; yon: 'zirvenin-tersi' }
  | { tur: 'nokta'; e: number; n: number; ustM: number; hedef: 'zirve' }
  | { tur: 'baslangic-arkasi'; geriM: number; ustM: number; ileriM: number; hedefUstM: number };

export interface BolgeGirdisi {
  kayit: BolgeKaydi;
  /** ilçe sınırı (UTM) */
  ilce: UtmXY[];
  platform: PlatformDuzeltmesi;
  /** saray tabanı [uzun, kısa] (saray-olculer.json) */
  taban: [number, number];
  /** sarayın ucunda biten yol parçası; noktaları saray ucundan başlayacak biçimde verilir */
  sarayYolu: Omit<YolParcasi, 'profil'>;
  /** OSM ana girişleri */
  girisler: OsmGiris[];
  /** düzeltilmiş zemin yüksekliği (m) */
  zemin: (e: number, n: number) => number;
  /** zirve yüksekliği (z=5 en büyük değeri) */
  zirveH: number;
  duzeltmeler: DuzeltmeKaydi[];
  uretim: Uretim;
}

export interface BolgeRaporu {
  oynanabilir: string;
  tetik: { id: string; osmDugum: number; uzaklikM: number; digerGirisler: { id: number; sarayaM: number }[] };
  baslangic: { yolBoyuM: number; sarayaM: number; yonDerece: number };
  olcumYoluNokta: number;
}

/** Kutu çokgende tamamen mi: dört köşe içeride ve hiçbir çokgen kenarı kutu kenarını kesmiyor */
export function kutuCokgendeMi(k: { eMin: number; eMax: number; nMin: number; nMax: number }, c: readonly UtmXY[]): boolean {
  const koseler: UtmXY[] = [
    { e: k.eMin, n: k.nMin }, { e: k.eMax, n: k.nMin }, { e: k.eMax, n: k.nMax }, { e: k.eMin, n: k.nMax },
  ];
  if (!koseler.every((p) => cokgendeMi(p, c))) return false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const a = c[j];
    const b = c[i];
    // Kenarın bir ucu kutunun içindeyse kesişme var
    const ic = (p: UtmXY) => p.e > k.eMin && p.e < k.eMax && p.n > k.nMin && p.n < k.nMax;
    if (ic(a) || ic(b)) return false;
    for (let m = 0; m < 4; m++) if (kesisirMi(a, b, koseler[m], koseler[(m + 1) % 4])) return false;
  }
  return true;
}

function kesisirMi(p1: UtmXY, p2: UtmXY, p3: UtmXY, p4: UtmXY): boolean {
  const d = (a: UtmXY, b: UtmXY, c: UtmXY) => (b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

const yuvarla3 = (x: number) => Math.round(x * 1000) / 1000;
const nokta = (e: number, n: number, h: number): UtmNokta => ({ e: yuvarla3(e), n: yuvarla3(n), h: yuvarla3(h) });

export function bolgeKur(g: BolgeGirdisi): { bolge: BolgeTanimi; rapor: BolgeRaporu } {
  const k = g.kayit;
  const o = k.oynanabilir;

  // Oynanabilir çokgen: kutu ∩ ilçe. Kutu ilçenin tamamen içindeyse kesişim kutunun kendisidir.
  if (!kutuCokgendeMi(o, g.ilce)) {
    throw new Error(`${k.id}: oynanabilir kutu ilçe sınırını kesiyor; kesişim çokgeni henüz yazılmadı`);
  }
  const oynanabilir: [number, number][] = [[o.eMin, o.nMin], [o.eMax, o.nMin], [o.eMax, o.nMax], [o.eMin, o.nMax]];

  // Kökler: ufuk kutusunun z=3 karoları
  const u = k.ufukKutusu;
  const kokler: KaroAdresi[] = [];
  for (let y = u.yMin; y <= u.yMax; y++) for (let x = u.xMin; x <= u.xMax; x++) kokler.push({ z: u.z, x, y });

  const orijin = nokta(k.orijin.e, k.orijin.n, g.platform.h);

  // Tetik: bolgeler.json'daki OSM düğümü; OSM'de entrance=main olarak var ve saraya en yakın giriş olmalı
  const t0 = k.tetikler[0];
  const dugumId = Number(/node\/(\d+)/.exec(t0.kaynak)?.[1]);
  const giris = g.girisler.find((x) => x.id === dugumId);
  if (!giris) throw new Error(`tetik düğümü ${t0.kaynak} OSM'de entrance=main olarak yok`);
  const merkez = g.platform.merkez;
  const sirali = g.girisler
    .map((x) => ({ id: x.id, sarayaM: Math.hypot(x.konum.e - merkez.e, x.konum.n - merkez.n) }))
    .sort((a, b) => a.sarayaM - b.sarayaM);
  if (sirali[0].id !== dugumId) throw new Error(`saraya en yakın giriş ${sirali[0].id}, tetik ${dugumId}`);
  const tp = utmye(t0.enlem, t0.boylam);
  const tetikler: TetikTanimi[] = k.tetikler.map((t) => {
    const p = utmye(t.enlem, t.boylam);
    return { id: t.id, tur: t.tur, yer: t.yer, alan: { tur: 'daire', e: yuvarla3(p.e), n: yuvarla3(p.n), yaricap: t.yaricap }, istem: t.istem, kaynak: t.kaynak };
  });

  // Yapı: saray. Yön girişe bakar (uzun eksen, giriş tarafına doğru); en = kısa kenar (cephe), boy = uzun.
  const eksen = g.platform.eksen;
  const ev = yonVektoru(eksen); // { x: doğu, z: −kuzey }
  const girisYonu = (giris.konum.e - merkez.e) * ev.x + (giris.konum.n - merkez.n) * -ev.z;
  const yapiYonu = girisYonu >= 0 ? eksen : (eksen + Math.PI) % (2 * Math.PI);
  const y0 = k.yapilar[0];
  const yapilar: YapiYerlesimi[] = [
    {
      id: y0.id,
      model: y0.model,
      konum: nokta(merkez.e, merkez.n, g.platform.h),
      yon: Math.round(yapiYonu * 1e6) / 1e6,
      taban: { en: g.taban[1], boy: g.taban[0] },
      olcuKaynagi: y0.taban.kaynak,
      durum: y0.durum,
      ...(y0.gizli ? { gizli: true } : {}),
    },
  ];
  // Kesme: eski kaba modelin birebir parçaların altında kalan ucu çizilmez
  if (y0.kes?.length) {
    yapilar[0].kes = y0.kes.map((k) => {
      const a = (k.yonDerece * Math.PI) / 180;
      const v = yonVektoru(a);
      return {
        e: yuvarla3(giris.konum.e - v.x * k.geriM),
        n: yuvarla3(giris.konum.n + v.z * k.geriM),
        yon: Math.round(a * 1e6) / 1e6,
      };
    });
  }
  // Ek yapılar (örn. birebir saray modelinin parçaları): "giris" yerleşimi ana giriş düğümüne oturur
  for (const ek of k.yapilar.slice(1)) {
    if (ek.yerlesim !== 'giris' || ek.yonDerece === undefined || ek.taban.en === undefined || ek.taban.boy === undefined) {
      throw new Error(`${ek.id}: ek yapı için yerlesim "giris", yonDerece ve taban.en/boy gerekli`);
    }
    yapilar.push({
      id: ek.id,
      model: ek.model,
      konum: nokta(giris.konum.e, giris.konum.n, g.zemin(giris.konum.e, giris.konum.n)),
      yon: Math.round(((ek.yonDerece * Math.PI) / 180) * 1e6) / 1e6,
      taban: { en: ek.taban.en, boy: ek.taban.boy },
      olcuKaynagi: ek.taban.kaynak,
      durum: ek.durum,
      ...(ek.zemin ? { zemin: true } : {}),
    });
  }

  // Başlangıç: saray yolu üzerinde, yolun saray ucundan (giriş bağlantısı varsa ana girişten) geriye `yolBoyuM` yürünen nokta
  const yol = g.sarayYolu;
  const L = yol.birikimli[yol.birikimli.length - 1];
  const sBas = k.baslangic.yolBoyuM;
  if (!(sBas > 0 && sBas < L)) throw new Error(`saray yolu ${L.toFixed(0)} m; başlangıç ${sBas} m geride olamaz`);
  const bq = parcaNoktasi(yol, sBas);
  const basYon = azimut(bq, orijin);
  const baslangic = { ...nokta(bq.e, bq.n, g.zemin(bq.e, bq.n)), yon: Math.round(basYon * 1e6) / 1e6 };

  // Ölçüm yolu: yol boyunca (olcumYolu.yolBoyuM geriden; verilmezse başlangıçtan) saray ucuna (giriş bağlantısıyla
  // ana girişe), sonra gerekirse tetik merkezine. Başlangıç sarayın önündeyken de ölçüm yürüyüşü uzun kalır.
  const adim = k.olcumYolu.adimM;
  const sOlcum = k.olcumYolu.yolBoyuM ?? sBas;
  if (!(sOlcum > 0 && sOlcum < L)) throw new Error(`saray yolu ${L.toFixed(0)} m; ölçüm yolu ${sOlcum} m geriden başlayamaz`);
  const olcumYolu: UtmNokta[] = [];
  for (let s = sOlcum; s > 0; s -= adim) {
    const q = parcaNoktasi(yol, s);
    olcumYolu.push(nokta(q.e, q.n, g.zemin(q.e, q.n)));
  }
  const yolSonu = parcaNoktasi(yol, 0);
  olcumYolu.push(nokta(yolSonu.e, yolSonu.n, g.zemin(yolSonu.e, yolSonu.n)));
  // Yol tetikte bitmiyorsa (giriş bağlantısı yoksa) tetik merkezine düz devam
  const sonaUzaklik = Math.hypot(tp.e - yolSonu.e, tp.n - yolSonu.n);
  const araAdim = sonaUzaklik < 0.01 ? 0 : Math.max(1, Math.ceil(sonaUzaklik / adim));
  for (let m = 1; m <= araAdim; m++) {
    const t = m / araAdim;
    const e = yolSonu.e + t * (tp.e - yolSonu.e);
    const n = yolSonu.n + t * (tp.n - yolSonu.n);
    olcumYolu.push(nokta(e, n, g.zemin(e, n)));
  }

  // Test kameraları
  const zirve = utmye(k.zirve.enlem, k.zirve.boylam);
  const zirveNokta = nokta(zirve.e, zirve.n, g.zirveH);
  const testKameralari: BolgeTanimi['testKameralari'] = {};
  for (const [ad, kk] of Object.entries(k.testKameralari)) {
    if (kk.tur === 'giris-onu') {
      const dx = tp.e - merkez.e;
      const dy = tp.n - merkez.n;
      const L2 = Math.hypot(dx, dy);
      const e = tp.e + (dx / L2) * kk.uzaklikM;
      const n = tp.n + (dy / L2) * kk.uzaklikM;
      testKameralari[ad] = { konum: nokta(e, n, g.zemin(e, n) + kk.ustM), hedef: nokta(merkez.e, merkez.n, g.platform.h + kk.hedefUstM) };
    } else if (kk.tur === 'saray-ustu') {
      const az = azimut(orijin, zirve) + Math.PI;
      const v = yonVektoru(az);
      const e = orijin.e + v.x * kk.yatayM;
      const n = orijin.n - v.z * kk.yatayM;
      testKameralari[ad] = { konum: nokta(e, n, g.platform.h + kk.ustM), hedef: nokta(orijin.e, orijin.n, g.platform.h) };
    } else if (kk.tur === 'nokta') {
      testKameralari[ad] = { konum: nokta(kk.e, kk.n, g.zemin(kk.e, kk.n) + kk.ustM), hedef: zirveNokta };
    } else {
      const v = yonVektoru(baslangic.yon);
      const geriE = baslangic.e - v.x * kk.geriM;
      const geriN = baslangic.n + v.z * kk.geriM;
      const ileriE = baslangic.e + v.x * kk.ileriM;
      const ileriN = baslangic.n - v.z * kk.ileriM;
      testKameralari[ad] = {
        konum: nokta(geriE, geriN, baslangic.h + kk.ustM),
        hedef: nokta(ileriE, ileriN, g.zemin(ileriE, ileriN) + kk.hedefUstM),
      };
    }
  }

  const bolge: BolgeTanimi = {
    surum: 1,
    id: k.id,
    ad: k.ad,
    ilce: k.ilce,
    kokler,
    oynanabilir,
    orijin,
    baslangic,
    gorusYaricapi: k.gorusYaricapi.deger,
    tetikler,
    yapilar,
    testKameralari,
    olcumYolu,
    duzeltmeler: g.duzeltmeler,
    uretim: g.uretim,
  };
  const rapor: BolgeRaporu = {
    oynanabilir: 'kutu ilçe sınırının tamamen içinde; çokgen = kutu',
    tetik: {
      id: t0.id,
      osmDugum: dugumId,
      uzaklikM: Math.round(sirali[0].sarayaM * 10) / 10,
      digerGirisler: sirali.slice(1).map((x) => ({ id: x.id, sarayaM: Math.round(x.sarayaM * 10) / 10 })),
    },
    baslangic: {
      yolBoyuM: Math.round(sBas * 10) / 10,
      sarayaM: Math.round(Math.hypot(bq.e - orijin.e, bq.n - orijin.n) * 10) / 10,
      yonDerece: Math.round((basYon * 180) / Math.PI * 100) / 100,
    },
    olcumYoluNokta: olcumYolu.length,
  };
  return { bolge, rapor };
}
