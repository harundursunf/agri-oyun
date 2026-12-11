// Kayıt şeması: doğrulama, göç ve birleştirme (MIMARI.md §6.8 "Backend için hazırlık"). P6.
//
// İlk dilimde çalışma zamanı yalnız dunyaKaydiCoz'u kullanır (agri-dunya-1'i okurken). gocEt ve birlestir
// backend gelince kullanılacak saf fonksiyonlardır; bugün yalnız testleri var.
//
// Kurallar:
//   - gocEt(v1, dunya): 2B'nin kaydı (OyunKaydiV1, agri-kayit-1) ve 3B'nin dünya kaydı (DunyaKaydi,
//     agri-dunya-1) → KayitV2. Damga ve eşyalar v1'den, ziyaretler dünya kaydından gelir; tarihler korunur.
//   - birlestir(a, b): damga, eşya ve ziyarette birleşim, ortak anahtarda EN ERKEN tarih; bayrakta son yazan
//     kazanır (guncellendi'si yeni olan kaydın bayrağı; eşitse b); dünya kaydında zaman'ı en yeni olan.
//
// Saf kod: three, DOM ve node:* içe aktarmaz.

import type { DunyaKaydi, KayitV2, OyunKaydiV1, UtmNokta } from '../sozlesme.ts';

type TarihHaritasi = Record<string, string>;

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** ISO tarihi milisaniyeye; geçersizse NaN */
function zamanMs(t: string | undefined): number {
  return t === undefined ? Number.NaN : Date.parse(t);
}

/** İki tarihten erken olanı. Geçersiz tarih geçerliye yenilir; ikisi de geçersizse a. */
export function enErkenTarih(a: string | undefined, b: string | undefined): string | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  const ta = zamanMs(a);
  const tb = zamanMs(b);
  if (Number.isNaN(tb)) return a;
  if (Number.isNaN(ta)) return b;
  return tb < ta ? b : a;
}

/** İki tarihten yeni olanı. Geçersiz tarih geçerliye yenilir; eşitse b. */
export function enYeniTarih(a: string, b: string): string {
  const ta = zamanMs(a);
  const tb = zamanMs(b);
  if (Number.isNaN(tb)) return a;
  if (Number.isNaN(ta)) return b;
  return ta > tb ? a : b;
}

/** Yalnız metin değerli anahtarları alır (bozuk kayıttan gelen sayı, nesne vb. atılır) */
export function tarihHaritasi(x: unknown): TarihHaritasi {
  const sonuc: TarihHaritasi = {};
  if (!nesneMi(x)) return sonuc;
  for (const [k, v] of Object.entries(x)) if (typeof v === 'string' && k !== '__proto__') sonuc[k] = v;
  return sonuc;
}

/** İki tarih haritasının birleşimi; ortak anahtarda en erken tarih */
export function tarihBirlesimi(a: Readonly<TarihHaritasi>, b: Readonly<TarihHaritasi>): TarihHaritasi {
  const sonuc: TarihHaritasi = { ...a };
  for (const [k, v] of Object.entries(b)) sonuc[k] = enErkenTarih(sonuc[k], v) ?? v;
  return sonuc;
}

function utmNoktaMi(x: unknown): x is UtmNokta {
  return nesneMi(x) && sayiMi(x.e) && sayiMi(x.n) && sayiMi(x.h);
}

/** Bilinmeyen değer geçerli bir DunyaKaydi mi (sürüm 1, sayı konum, metin bölge ve zaman) */
export function dunyaKaydiMi(x: unknown): x is DunyaKaydi {
  return (
    nesneMi(x) && x.surum === 1 && typeof x.bolge === 'string' && x.bolge.length > 0 && utmNoktaMi(x.konum) &&
    sayiMi(x.yon) && typeof x.zaman === 'string' && (x.ziyaretler === undefined || nesneMi(x.ziyaretler))
  );
}

/**
 * agri-dunya-1 metni → DunyaKaydi; bozuk JSON, yanlış sürüm ya da eksik alanda null (oyun çökmez).
 * Ziyaretlerdeki metin olmayan değerler atılır; konum yalnız e, n, h olarak kopyalanır.
 */
export function dunyaKaydiCoz(json: string | null | undefined): DunyaKaydi | null {
  if (!json) return null;
  let x: unknown;
  try {
    x = JSON.parse(json);
  } catch {
    return null;
  }
  if (!dunyaKaydiMi(x)) return null;
  return {
    surum: 1,
    bolge: x.bolge,
    konum: { e: x.konum.e, n: x.konum.n, h: x.konum.h },
    yon: x.yon,
    zaman: x.zaman,
    ziyaretler: tarihHaritasi(x.ziyaretler),
  };
}

/** 2B kaydı (agri-kayit-1 biçimi) → OyunKaydiV1; bozuksa boş. 3B bunu ÇAĞIRMAZ; backend göçü içindir. */
export function oyunKaydiV1Coz(json: string | null | undefined): OyunKaydiV1 {
  if (!json) return { damgalar: {}, esyalar: {} };
  try {
    const x: unknown = JSON.parse(json);
    if (!nesneMi(x)) return { damgalar: {}, esyalar: {} };
    return { damgalar: tarihHaritasi(x.damgalar), esyalar: tarihHaritasi(x.esyalar) };
  } catch {
    return { damgalar: {}, esyalar: {} };
  }
}

function dunyaKopyasi(d: DunyaKaydi, ziyaretler: Readonly<TarihHaritasi>): DunyaKaydi {
  return { surum: 1, bolge: d.bolge, konum: { e: d.konum.e, n: d.konum.n, h: d.konum.h }, yon: d.yon, zaman: d.zaman, ziyaretler: { ...ziyaretler } };
}

/**
 * v1 (2B) ve dünya kaydından KayitV2. İkisi de null olabilir. guncellendi: simdi (göç anı).
 * Damga, eşya ve ziyaret tarihleri olduğu gibi korunur.
 */
export function gocEt(v1: OyunKaydiV1 | null, dunya: DunyaKaydi | null, simdi: string = new Date().toISOString()): KayitV2 {
  const ziyaretler = dunya ? tarihHaritasi(dunya.ziyaretler) : {};
  return {
    surum: 2,
    damgalar: v1 ? tarihHaritasi(v1.damgalar) : {},
    esyalar: v1 ? tarihHaritasi(v1.esyalar) : {},
    ziyaretler,
    bayraklar: {},
    dunya: dunya ? dunyaKopyasi(dunya, ziyaretler) : null,
    guncellendi: simdi,
  };
}

/**
 * İki KayitV2'nin birleşimi (örneğin yerel kayıt ile sunucudaki kayıt):
 *   - damgalar, esyalar, ziyaretler: birleşim; ortak anahtarda en erken tarih (ilk kazanılan an korunur),
 *   - bayraklar: guncellendi'si yeni olan kaydın değeri kazanır (eşitse b); yalnız birinde olan korunur,
 *   - dunya: zaman'ı en yeni olan (eşitse b); ziyaretleri birleşmiş ziyaretlerle eşitlenir,
 *   - guncellendi: ikisinin yenisi.
 */
export function birlestir(a: KayitV2, b: KayitV2): KayitV2 {
  const ziyaretler = tarihBirlesimi(a.ziyaretler, b.ziyaretler);
  const bYeni = enYeniTarih(a.guncellendi, b.guncellendi) === b.guncellendi;
  const bayraklar = bYeni ? { ...a.bayraklar, ...b.bayraklar } : { ...b.bayraklar, ...a.bayraklar };
  let dunya: DunyaKaydi | null;
  if (!a.dunya) dunya = b.dunya;
  else if (!b.dunya) dunya = a.dunya;
  else dunya = enYeniTarih(a.dunya.zaman, b.dunya.zaman) === b.dunya.zaman ? b.dunya : a.dunya;
  return {
    surum: 2,
    damgalar: tarihBirlesimi(a.damgalar, b.damgalar),
    esyalar: tarihBirlesimi(a.esyalar, b.esyalar),
    ziyaretler,
    bayraklar,
    dunya: dunya ? dunyaKopyasi(dunya, ziyaretler) : null,
    guncellendi: enYeniTarih(a.guncellendi, b.guncellendi),
  };
}
