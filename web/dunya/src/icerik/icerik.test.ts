// İçerik testleri (MIMARI.md §6.8, §10.1):
//   - yer kimliği: örnek bölgenin ve (varsa) üretilmiş bölge dosyalarının her tetiğinin yer'i yerler.json'da,
//   - yerler.json: 2–4 satır, her satırda kaynak ve kaynakAdi dolu, tanıtım dili ve çelişen sayı yok,
//   - modeller.ts'teki her dosya statik/ altında var (olmayan dosya istenmez),
//   - carp_* düğümleri fizik.yapiEkle'ye kutu olarak gider ve sahneden çıkar (casus test).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, Quaternion, Scene, Vector3 } from 'three';
import type { BolgeTanimi, YapiYerlesimi } from '../../../../ortak/sozlesme.ts';
import { ORNEK_BOLGE } from '../../../../ortak/test/ornek-bolge.ts';
import { kayanOrijinKur } from '../cekirdek/kayanOrijin.ts';
import type { CarpismaSekli } from '../cekirdek/arayuzler.ts';
import { CELISKILI_SAYILAR, yerleriDogrula } from './yerDogrula.ts';
import { KUNYE_BILGI_DOSYALARI, YAPI_MODELLERI } from './modeller.ts';
import { carpismaKutulari, telKafesYerlestir, yapiYerlestir } from './yapilar.ts';

const KOK = path.resolve(import.meta.dirname, '../../../..');
const STATIK = path.join(KOK, 'statik');
const ham: unknown = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'yerler.json'), 'utf8'));

/** Örnek bölge ve statik/dunya/<veri>/bolge/*.json (üretilmişse) */
function bolgeler(): { ad: string; bolge: BolgeTanimi }[] {
  const liste = [{ ad: 'ortak/test/ornek-bolge.ts', bolge: ORNEK_BOLGE }];
  for (const veri of ['v1', 'sentetik']) {
    const klasor = path.join(STATIK, 'dunya', veri, 'bolge');
    if (!fs.existsSync(klasor)) continue;
    for (const d of fs.readdirSync(klasor).filter((x) => x.endsWith('.json'))) {
      liste.push({ ad: `statik/dunya/${veri}/bolge/${d}`, bolge: JSON.parse(fs.readFileSync(path.join(klasor, d), 'utf8')) as BolgeTanimi });
    }
  }
  return liste;
}

test('yerler.json geçerli: 2–4 satır, her satırda metin, kaynak (https) ve kaynakAdi dolu', () => {
  const { yerler, hatalar } = yerleriDogrula(ham);
  assert.deepEqual(hatalar, []);
  assert.ok(Object.keys(yerler).length >= 1);
  for (const y of Object.values(yerler)) {
    assert.ok(y.bilgiler.length >= 2 && y.bilgiler.length <= 4, y.id);
    for (const b of y.bilgiler) {
      assert.ok(b.metin && b.kaynak && b.kaynakAdi, `${y.id}: ${JSON.stringify(b)}`);
      assert.match(b.kaynak, /^https:\/\//);
    }
  }
});

test("yer kimliği: her bölge dosyasındaki her tetiğin yer'i yerler.json'da", () => {
  const { yerler } = yerleriDogrula(ham);
  const listesi = bolgeler();
  for (const { ad, bolge } of listesi) {
    for (const t of bolge.tetikler) {
      assert.equal(t.tur, 'yer', `${ad}: ${t.id}`);
      assert.ok(yerler[t.yer], `${ad}: tetik ${t.id} → yer '${t.yer}' yerler.json'da yok`);
      assert.ok(t.istem.trim().length > 0, `${ad}: ${t.id} istem boş`);
    }
  }
  assert.ok(listesi.some((b) => b.bolge.tetikler.some((t) => t.yer === 'ishak-pasa-sarayi')));
});

test('saray bilgisi: TDV ve Kültür ve Turizm Bakanlığı kaynaklı; çelişen sayı yok', () => {
  const { yerler } = yerleriDogrula(ham);
  const s = yerler['ishak-pasa-sarayi'];
  assert.equal(s.ad, 'İshak Paşa Sarayı');
  const kaynaklar = new Set(s.bilgiler.map((b) => new URL(b.kaynak).hostname));
  for (const k of kaynaklar) assert.ok(/(^|\.)islamansiklopedisi\.org\.tr$|(^|\.)kulturportali\.gov\.tr$|(^|\.)ktb\.gov\.tr$/.test(k), k);
  for (const b of s.bilgiler) for (const n of CELISKILI_SAYILAR) assert.ok(!b.metin.includes(n), `${n}: ${b.metin}`);
});

test('yerDogrula: eksik kaynak, fazla satır, tanıtım dili ve çelişen sayı yakalanır', () => {
  const satir = { metin: 'Düz bir bilgi.', kaynak: 'https://ornek.gov.tr/a', kaynakAdi: 'Örnek' };
  const yer = (bilgiler: unknown[]) => ({ x: { id: 'x', ad: 'X', bilgiler } });
  assert.deepEqual(yerleriDogrula(yer([satir, satir])).hatalar, []);
  assert.match(yerleriDogrula(yer([satir])).hatalar.join(), /2–4 bilgi satırı/);
  assert.match(yerleriDogrula(yer([satir, satir, satir, satir, satir])).hatalar.join(), /2–4 bilgi satırı/);
  assert.match(yerleriDogrula(yer([satir, { ...satir, kaynak: '' }])).hatalar.join(), /kaynak boş/);
  assert.match(yerleriDogrula(yer([satir, { ...satir, kaynakAdi: ' ' }])).hatalar.join(), /kaynakAdi boş/);
  assert.match(yerleriDogrula(yer([satir, { ...satir, kaynak: 'osm:node/1' }])).hatalar.join(), /https/);
  assert.match(yerleriDogrula(yer([satir, { ...satir, metin: 'Eşsiz bir yapı.' }])).hatalar.join(), /tanıtım dili/);
  assert.match(yerleriDogrula(yer([satir, { ...satir, metin: '1784 yılında bitti.' }])).hatalar.join(), /çelişen sayı/);
  assert.match(yerleriDogrula({ x: { id: 'y', ad: 'X', bilgiler: [satir, satir] } }).hatalar.join(), /anahtarla aynı/);
  assert.match(yerleriDogrula([]).hatalar.join(), /kök/);
});

test('modeller.ts: listedeki her dosya statik/ altında var', () => {
  for (const d of [...YAPI_MODELLERI, ...KUNYE_BILGI_DOSYALARI]) {
    assert.ok(fs.existsSync(path.join(STATIK, d)), `statik/${d} yok`);
  }
});

const YAPI: YapiYerlesimi = {
  id: 'deneme-yapi', model: 'model/deneme.glb', konum: { e: 425_142, n: 4_374_918, h: 1_937 }, yon: Math.PI,
  taban: { en: 30, boy: 20 }, olcuKaynagi: 'test', durum: 'taslak',
};

function sahteFizik() {
  const cagrilar: { id: string; sekiller: CarpismaSekli[]; konum: unknown; yon: number }[] = [];
  return { cagrilar, yapiEkle: (id: string, sekiller: CarpismaSekli[], konum: unknown, yon: number) => void cagrilar.push({ id, sekiller, konum, yon }) };
}

const yakin = (a: readonly number[], b: readonly number[], esik = 1e-6) => a.every((x, i) => Math.abs(x - b[i]) < esik);

test('casus: carp_* düğümleri fizik.yapiEkle’ye kutu olarak gider, sahneden çıkar; görünen ağ kalır', () => {
  const kok = new Group();
  const govde = new Mesh(new BoxGeometry(10, 5, 20));
  govde.name = 'govde';
  kok.add(govde);
  const duvar = new Mesh(new BoxGeometry(2, 4, 6));
  duvar.name = 'carp_duvar';
  duvar.position.set(1, 2, 3);
  duvar.rotation.y = Math.PI / 2;
  kok.add(duvar);
  // carp_ grubu: altındaki her ağ ayrı kutu; grubun ötelemesi uygulanır
  const grup = new Group();
  grup.name = 'carp_grup';
  grup.position.set(0, 0, 10);
  const ic = new Mesh(new BoxGeometry(1, 1, 1));
  ic.position.set(0, 0.5, 0);
  ic.scale.set(2, 1, 1);
  grup.add(ic);
  kok.add(grup);

  const sahne = new Scene();
  const orijin = kayanOrijinKur({ e: 425_142, n: 4_374_888, h: 1_937 });
  const fizik = sahteFizik();
  const sekiller = yapiYerlestir({ sahne, orijin }, fizik, YAPI, 1_940, kok);

  assert.equal(fizik.cagrilar.length, 1);
  const c = fizik.cagrilar[0];
  assert.equal(c.id, 'deneme-yapi');
  assert.equal(c.yon, Math.PI);
  assert.deepEqual(c.konum, { e: 425_142, n: 4_374_918, h: 1_940 });
  assert.equal(c.sekiller, sekiller);
  assert.equal(c.sekiller.length, 2);
  const [a, b] = c.sekiller;
  assert.ok(a.tur === 'kutu' && b.tur === 'kutu');
  if (a.tur !== 'kutu' || b.tur !== 'kutu') return;
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  assert.ok(yakin(a.merkez, [1, 2, 3]), `merkez ${a.merkez}`);
  assert.ok(yakin(a.yarim, [1, 2, 3]), `yarim ${a.yarim}`);
  assert.ok(yakin(a.donus, [q.x, q.y, q.z, q.w]), `donus ${a.donus}`);
  assert.ok(yakin(b.merkez, [0, 0.5, 10]), `merkez ${b.merkez}`);
  assert.ok(yakin(b.yarim, [1, 0.5, 0.5]), `yarim ${b.yarim}`);
  assert.ok(yakin(b.donus, [0, 0, 0, 1]));

  // carp_* çizilmez: sahne ağacında yok; görünen gövde yerinde
  assert.equal(kok.getObjectByName('carp_duvar'), undefined);
  assert.equal(kok.getObjectByName('carp_grup'), undefined);
  assert.equal(kok.getObjectByName('govde'), govde);
  assert.equal(govde.castShadow && govde.receiveShadow, true);
  // Yerleşim: sahnenin doğrudan çocuğu, UTM → yerel, yön → rotation.y = π − yon
  assert.equal(kok.parent, sahne);
  assert.equal(kok.name, 'yapi-deneme-yapi');
  assert.ok(yakin(kok.position.toArray(), [0, 3, -30]), `konum ${kok.position.toArray()}`);
  assert.ok(Math.abs(kok.rotation.y) < 1e-12);
  // Orijin kayınca yapı da kayar
  orijin.gerekirseKaydir(new Vector3(1_500, 0, 0));
  assert.ok(yakin(kok.position.toArray(), [-1_500, 3, -30]), `kaymadan sonra ${kok.position.toArray()}`);
});

test('casus: carp_* yoksa modelin sınır kutusu tek kutu olarak gider', () => {
  const kok = new Group();
  const ag = new Mesh(new BoxGeometry(4, 6, 8));
  ag.position.set(0, 3, 0);
  kok.add(ag);
  const fizik = sahteFizik();
  yapiYerlestir({ sahne: new Scene(), orijin: kayanOrijinKur({ e: 425_142, n: 4_374_888, h: 1_937 }) }, fizik, YAPI, 1_937, kok);
  const s = fizik.cagrilar[0].sekiller;
  assert.equal(s.length, 1);
  assert.ok(s[0].tur === 'kutu' && yakin(s[0].merkez, [0, 3, 0]) && yakin(s[0].yarim, [2, 3, 4]));
});

test('carpismaKutulari: kök dönmüş ya da ötelenmiş olsa da kutular kök çerçevesinde', () => {
  const kok = new Group();
  kok.position.set(100, 5, -7);
  kok.rotation.y = 1.1;
  const duvar = new Mesh(new BoxGeometry(2, 2, 2));
  duvar.name = 'carp_x';
  duvar.position.set(3, 0, 0);
  kok.add(duvar);
  const [s] = carpismaKutulari(kok);
  assert.ok(s.tur === 'kutu' && yakin(s.merkez, [3, 0, 0], 1e-9) && yakin(s.donus, [0, 0, 0, 1], 1e-9));
});

test('tel kafes yer tutucu: taban ölçüsünde tek kutu, tabanı zeminde', () => {
  const sahne = new Scene();
  const fizik = sahteFizik();
  telKafesYerlestir({ sahne, orijin: kayanOrijinKur({ e: 425_142, n: 4_374_888, h: 1_937 }) }, fizik, YAPI, 1_937);
  const s = fizik.cagrilar[0].sekiller[0];
  assert.ok(s.tur === 'kutu' && yakin(s.yarim, [15, 6, 10]) && yakin(s.merkez, [0, 6, 0]));
  const kutu = sahne.getObjectByName('yapi-deneme-yapi');
  assert.ok(kutu && Math.abs(kutu.position.y - 6) < 1e-9);
});
