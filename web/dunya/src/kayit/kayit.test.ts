// Kayıt servisi testleri (MIMARI.md §6.8, §10.1): sahte localStorage ve sahte zamanlayıcıyla.
//   - bozuk JSON, QuotaExceededError, depolama yok, ?sifirla,
//   - 'agri-kayit-1' hiçbir depolama çağrısında geçmez,
//   - ziyaretin ilk tarihi korunur ve hemen yazılır, konum 2 s geciktirilir ve 10 s'de bir yazılır,
//   - konumun geri yüklenmesi (bölge, oynanabilir alan, ?test kipinde yalnız yenileme).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KAYIT_ANAHTARI, type DunyaKaydi } from '../../../../ortak/sozlesme.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';
import { acilisKaydiOku, baslangiciGeriYukle, geriYuklensinMi } from './acilis.ts';
import { yerelKayitDeposuKur, type DepolamaAlani } from './depo.ts';
import { kayitServisiKur, type Zamanlayici } from './servis.ts';

const DUNYA = KAYIT_ANAHTARI.dunya;
const IKI_B = KAYIT_ANAHTARI.ilerleme;

/** Bütün çağrıları kaydeden sahte localStorage */
class SahteDepolama implements DepolamaAlani {
  veri = new Map<string, string>();
  cagrilar: { islem: string; anahtar: string }[] = [];
  kotaDolu = false;
  okumaHatasi = false;
  getItem(anahtar: string): string | null {
    this.cagrilar.push({ islem: 'getItem', anahtar });
    if (this.okumaHatasi) throw new DOMException('engelli', 'SecurityError');
    return this.veri.get(anahtar) ?? null;
  }
  setItem(anahtar: string, deger: string): void {
    this.cagrilar.push({ islem: 'setItem', anahtar });
    if (this.kotaDolu) throw new DOMException('kota doldu', 'QuotaExceededError');
    this.veri.set(anahtar, deger);
  }
  removeItem(anahtar: string): void {
    this.cagrilar.push({ islem: 'removeItem', anahtar });
    this.veri.delete(anahtar);
  }
}

/** Elle ilerletilen zamanlayıcı */
function sahteZaman(): Zamanlayici & { ilerle(ms: number): void; readonly bekleyen: number } {
  let simdi = 0;
  let sayac = 0;
  const isler = new Map<number, { zaman: number; f: () => void }>();
  return {
    kur(f, ms) {
      const id = ++sayac;
      isler.set(id, { zaman: simdi + ms, f });
      return id;
    },
    iptal(k) {
      isler.delete(k as number);
    },
    simdi: () => simdi,
    ilerle(ms) {
      const hedef = simdi + ms;
      for (;;) {
        let sonraki: [number, { zaman: number; f: () => void }] | null = null;
        for (const g of isler) if (g[1].zaman <= hedef && (!sonraki || g[1].zaman < sonraki[1].zaman)) sonraki = g;
        if (!sonraki) break;
        isler.delete(sonraki[0]);
        simdi = sonraki[1].zaman;
        sonraki[1].f();
      }
      simdi = hedef;
    },
    get bekleyen() {
      return isler.size;
    },
  };
}

const KONUM = (e: number, n = 4_374_878): Omit<DunyaKaydi, 'ziyaretler'> => ({
  surum: 1, bolge: 'ornek', konum: { e, n, h: 1_937 }, yon: 0.5, zaman: '2026-12-11T10:00:00.000Z',
});

function kur(alan: DepolamaAlani | null, ilk: DunyaKaydi | null = null) {
  const zaman = sahteZaman();
  let t = 0;
  const depo = yerelKayitDeposuKur(alan);
  const servis = kayitServisiKur(depo, ilk, { zamanlayici: zaman, tarih: () => `2026-12-11T10:00:0${t++}.000Z` });
  return { zaman, depo, servis };
}

const yazilan = (d: SahteDepolama) => JSON.parse(d.veri.get(DUNYA) ?? 'null') as DunyaKaydi | null;

test("depo yalnız agri-dunya-1'e dokunur: agri-kayit-1 ve başka anahtar depolamaya gitmeden reddedilir", () => {
  const alan = new SahteDepolama();
  alan.veri.set(IKI_B, '{"damgalar":{"x":"t"},"esyalar":{}}');
  const depo = yerelKayitDeposuKur(alan);
  assert.throws(() => depo.okuHemen(IKI_B), /yalnız agri-dunya-1/);
  assert.throws(() => depo.oku(IKI_B), /yalnız agri-dunya-1/);
  assert.throws(() => depo.yaz(IKI_B, '{}'), /yalnız agri-dunya-1/);
  assert.throws(() => depo.sil(IKI_B), /yalnız agri-dunya-1/);
  assert.throws(() => depo.silHemen('agri-ayarlar-1'), /yalnız agri-dunya-1/);
  assert.equal(alan.cagrilar.length, 0, 'reddedilen anahtar depolamaya hiç gitmemeli');
  assert.equal(alan.veri.get(IKI_B), '{"damgalar":{"x":"t"},"esyalar":{}}');
});

test("bir oturum boyunca hiçbir depolama çağrısında 'agri-kayit-1' geçmez", () => {
  const alan = new SahteDepolama();
  alan.veri.set(IKI_B, '{"damgalar":{},"esyalar":{}}');
  const acilis = acilisKaydiOku(yerelKayitDeposuKur(alan), '?test&sifirla');
  const zaman = sahteZaman();
  const s = kayitServisiKur(acilis.depo, acilis.kayit, { zamanlayici: zaman });
  for (let i = 0; i < 100; i++) {
    s.dunyaYaz(KONUM(425_000 + i));
    zaman.ilerle(500);
  }
  s.ziyaretEt('ishak-pasa-sarayi');
  void s.bosalt();
  assert.ok(alan.cagrilar.length > 0);
  for (const c of alan.cagrilar) assert.equal(c.anahtar, DUNYA, `${c.islem}(${c.anahtar})`);
  assert.equal(alan.veri.get(IKI_B), '{"damgalar":{},"esyalar":{}}', '2B kaydı değişmemeli');
});

test('?sifirla açılışta yalnız agri-dunya-1 silinir', () => {
  const alan = new SahteDepolama();
  alan.veri.set(DUNYA, JSON.stringify({ ...KONUM(425_000), ziyaretler: { a: 't' } }));
  alan.veri.set(IKI_B, '{"damgalar":{"x":"t"},"esyalar":{}}');
  alan.veri.set('agri-ayarlar-1', '{"kalite":"yuksek"}');
  const a = acilisKaydiOku(yerelKayitDeposuKur(alan), '?test&veri=ornek&sifirla');
  assert.equal(a.sifirlandi, true);
  assert.equal(a.kayit, null);
  assert.equal(alan.veri.has(DUNYA), false);
  assert.equal(alan.veri.get(IKI_B), '{"damgalar":{"x":"t"},"esyalar":{}}');
  assert.equal(alan.veri.get('agri-ayarlar-1'), '{"kalite":"yuksek"}');
  assert.deepEqual(alan.cagrilar.map((c) => `${c.islem}:${c.anahtar}`), [`removeItem:${DUNYA}`, `getItem:${DUNYA}`]);
});

test('?sifirla yoksa kayıt okunur ve silinmez', () => {
  const alan = new SahteDepolama();
  const k: DunyaKaydi = { ...KONUM(425_000.5), ziyaretler: { 'ishak-pasa-sarayi': '2026-12-01T00:00:00.000Z' } };
  alan.veri.set(DUNYA, JSON.stringify(k));
  const a = acilisKaydiOku(yerelKayitDeposuKur(alan), '?test&veri=ornek');
  assert.equal(a.sifirlandi, false);
  assert.deepEqual(a.kayit, k);
  assert.equal(alan.veri.has(DUNYA), true);
});

test('bozuk JSON: oyun çökmez, kayıt yok sayılır, ilk yazmada düzelir', () => {
  for (const bozuk of ['{bozuk', 'null', '42', '{"surum":1}', JSON.stringify({ ...KONUM(1), surum: 9 })]) {
    const alan = new SahteDepolama();
    alan.veri.set(DUNYA, bozuk);
    const a = acilisKaydiOku(yerelKayitDeposuKur(alan), '');
    assert.equal(a.kayit, null, bozuk);
    const zaman = sahteZaman();
    const s = kayitServisiKur(a.depo, a.kayit, { zamanlayici: zaman });
    assert.equal(s.dunyaOku('ornek'), null);
    assert.deepEqual(s.ziyaretler(), {});
    s.dunyaYaz(KONUM(425_001));
    zaman.ilerle(2_000);
    assert.equal(yazilan(alan)?.konum.e, 425_001, bozuk);
  }
});

test('QuotaExceededError: oyun çökmez, kayıt oturumda bellekte kalır, kalici=false', async () => {
  const alan = new SahteDepolama();
  alan.kotaDolu = true;
  const uyarilar: string[] = [];
  const depo = yerelKayitDeposuKur(alan, (i) => uyarilar.push(i));
  const zaman = sahteZaman();
  const s = kayitServisiKur(depo, null, { zamanlayici: zaman });
  s.dunyaYaz(KONUM(425_002));
  assert.doesNotThrow(() => s.ziyaretEt('ishak-pasa-sarayi'));
  await assert.doesNotReject(s.bosalt());
  assert.equal(depo.kalici, false);
  assert.equal(alan.veri.has(DUNYA), false);
  assert.equal(uyarilar.length, 1, 'uyarı bir kez');
  // Oturum içinde okumalar sürer: servis bellekten, depo bellekteki son değerden
  assert.equal(s.dunyaOku('ornek')?.konum.e, 425_002);
  assert.ok(s.ziyaretler()['ishak-pasa-sarayi']);
  assert.equal((JSON.parse(depo.okuHemen(DUNYA) ?? 'null') as DunyaKaydi).konum.e, 425_002);
  // Yer açılınca sonraki yazma diske gider
  alan.kotaDolu = false;
  s.dunyaYaz(KONUM(425_003));
  await s.bosalt();
  assert.equal(depo.kalici, true);
  assert.equal(yazilan(alan)?.konum.e, 425_003);
});

test('depolama hiç yoksa (null) ya da okuma SecurityError verirse oyun çökmez', async () => {
  const yok = kur(null);
  yok.servis.dunyaYaz(KONUM(1));
  yok.servis.ziyaretEt('x');
  await yok.servis.bosalt();
  assert.equal(yok.depo.kalici, false);
  assert.equal(yok.servis.dunyaOku('ornek')?.konum.e, 1);

  const alan = new SahteDepolama();
  alan.okumaHatasi = true;
  const a = acilisKaydiOku(yerelKayitDeposuKur(alan), '');
  assert.equal(a.kayit, null);
  assert.equal(a.depo.kalici, false);
});

test('ziyaretEt: ilk tarih korunur ve hemen yazılır; aynı yerin ikinci ziyareti yazma yapmaz', () => {
  const alan = new SahteDepolama();
  const { servis, zaman } = kur(alan);
  servis.dunyaYaz(KONUM(425_010));
  servis.ziyaretEt('ishak-pasa-sarayi');
  const ilk = servis.ziyaretler()['ishak-pasa-sarayi'];
  assert.equal(ilk, '2026-12-11T10:00:00.000Z');
  assert.equal(yazilan(alan)?.ziyaretler['ishak-pasa-sarayi'], ilk, 'zamanlayıcı beklemeden yazılmalı');
  assert.equal(yazilan(alan)?.konum.e, 425_010, 'ziyaret yazması güncel konumu da taşır');
  const yazma = servis.yazmaSayisi;
  servis.ziyaretEt('ishak-pasa-sarayi');
  assert.equal(servis.yazmaSayisi, yazma);
  assert.equal(servis.ziyaretler()['ishak-pasa-sarayi'], ilk);
  zaman.ilerle(60_000);
  assert.equal(yazilan(alan)?.ziyaretler['ishak-pasa-sarayi'], ilk);
  // Önceden kayıtlı ziyaretin tarihi de korunur
  const k: DunyaKaydi = { ...KONUM(1), ziyaretler: { 'ishak-pasa-sarayi': '2020-01-01T00:00:00.000Z' } };
  const ikinci = kur(new SahteDepolama(), k);
  ikinci.servis.ziyaretEt('ishak-pasa-sarayi');
  assert.equal(ikinci.servis.ziyaretler()['ishak-pasa-sarayi'], '2020-01-01T00:00:00.000Z');
  // Object.prototype adları "zaten ziyaret edilmiş" sayılmaz
  const yazma2 = ikinci.servis.yazmaSayisi;
  ikinci.servis.ziyaretEt('toString');
  assert.ok(Object.hasOwn(ikinci.servis.ziyaretler(), 'toString'));
  assert.equal(ikinci.servis.yazmaSayisi, yazma2 + 1);
});

test('konumdan önce gelen ziyaret, konum gelince hemen yazılır', () => {
  const alan = new SahteDepolama();
  const { servis } = kur(alan);
  servis.ziyaretEt('ishak-pasa-sarayi');
  assert.equal(alan.veri.has(DUNYA), false, 'konumsuz geçerli kayıt yazılamaz');
  servis.dunyaYaz(KONUM(425_020));
  assert.equal(yazilan(alan)?.konum.e, 425_020);
  assert.ok(yazilan(alan)?.ziyaretler['ishak-pasa-sarayi']);
});

test('dunyaYaz: 2 s geciktirir, sürekli çağrıda 10 s’de bir yazar, zamanlayıcı birikmez', () => {
  const alan = new SahteDepolama();
  const { servis, zaman } = kur(alan);
  servis.dunyaYaz(KONUM(425_100));
  zaman.ilerle(1_999);
  assert.equal(alan.veri.has(DUNYA), false, '2 s dolmadan yazılmamalı');
  zaman.ilerle(1);
  assert.equal(yazilan(alan)?.konum.e, 425_100);
  // Her karede (60 Hz) 30 s boyunca çağrı: 10 s'de bir yazma
  const once = servis.yazmaSayisi;
  for (let i = 1; i <= 1_800; i++) {
    servis.dunyaYaz(KONUM(425_100 + i * 0.02));
    assert.ok(zaman.bekleyen <= 1, 'en çok bir zamanlayıcı');
    zaman.ilerle(1_000 / 60);
  }
  const yazma = servis.yazmaSayisi - once;
  assert.ok(yazma >= 2 && yazma <= 3, `30 s'de ${yazma} yazma`);
  // Bellekteki konum her zaman en güncel
  assert.equal(servis.dunyaOku('ornek')?.konum.e, 425_100 + 1_800 * 0.02);
  assert.equal(servis.dunyaOku('baska-bolge'), null);
});

test('bosalt: bekleyen konumu hemen (eşzamanlı) yazar; bekleyen yoksa yazmaz', () => {
  const alan = new SahteDepolama();
  const { servis } = kur(alan);
  void servis.bosalt();
  assert.equal(servis.yazmaSayisi, 0);
  servis.dunyaYaz(KONUM(425_200.125));
  assert.equal(servis.bekleyen, true);
  void servis.bosalt(); // await'siz: pagehide'da olduğu gibi
  assert.equal(yazilan(alan)?.konum.e, 425_200.125);
  assert.equal(servis.bekleyen, false);
  void servis.bosalt();
  assert.equal(servis.yazmaSayisi, 1);
});

test('dunyaYaz sayı olmayan konumu yok sayar', () => {
  const alan = new SahteDepolama();
  const { servis, zaman } = kur(alan);
  servis.dunyaYaz({ ...KONUM(1), konum: { e: Number.NaN, n: 1, h: 1 } });
  servis.dunyaYaz({ ...KONUM(1), yon: Number.POSITIVE_INFINITY });
  zaman.ilerle(20_000);
  assert.equal(alan.veri.has(DUNYA), false);
  assert.equal(servis.dunyaOku('ornek'), null);
});

test('yazılan kayıt ortak çözücüden geri gelir ve dunyaOku ile aynı', () => {
  const alan = new SahteDepolama();
  const { servis } = kur(alan);
  servis.dunyaYaz(KONUM(425_142.123456789, 4_374_878.987654321));
  servis.ziyaretEt('ishak-pasa-sarayi');
  const a = acilisKaydiOku(yerelKayitDeposuKur(alan), '');
  assert.deepEqual(a.kayit, servis.dunyaOku('ornek'));
  assert.equal(a.kayit?.konum.e, 425_142.123456789, 'float64 korunur');
});

test('geriYuklensinMi: oyunda her açılışta, ?test kipinde yalnız yenilemede', () => {
  assert.equal(geriYuklensinMi(false, 'navigate'), true);
  assert.equal(geriYuklensinMi(false, undefined), true);
  assert.equal(geriYuklensinMi(true, 'navigate'), false);
  assert.equal(geriYuklensinMi(true, 'reload'), true);
});

test('baslangiciGeriYukle: bölge ve oynanabilir alan denetlenir, yön de gelir', () => {
  const bolge = () => structuredClone(ORNEK_BOLGE);
  const k: DunyaKaydi = { ...KONUM(425_150, 4_374_900), ziyaretler: {} };
  const b1 = bolge();
  assert.equal(baslangiciGeriYukle(b1, k), true);
  assert.deepEqual(b1.baslangic, { e: 425_150, n: 4_374_900, h: 1_937, yon: 0.5 });
  const b2 = bolge();
  assert.equal(baslangiciGeriYukle(b2, { ...k, bolge: 'dogubayazit' }), false, 'başka bölgenin kaydı');
  assert.deepEqual(b2.baslangic, ORNEK_BOLGE.baslangic);
  assert.equal(baslangiciGeriYukle(bolge(), { ...k, konum: { e: 400_000, n: 4_374_900, h: 0 } }), false, 'oynanabilir alan dışı');
  assert.equal(baslangiciGeriYukle(bolge(), null), false);
});
