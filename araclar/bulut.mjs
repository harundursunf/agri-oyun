// GitHub Actions'ta Blender iş akışları (karakter.yml, saray.yml): başlat, bekle, indir (MIMARI.md §8.1).
// Kaynak: KürtçeReels deposundaki araclar/bulut.mjs (yalnız okundu); DEPO bu depo. Kimlik: bilgisayarda kayıtlı
// GitHub girişi (git credential; ekrana yazılmaz).
//
// Kullanım (npm run bulut -- …):
//   karakter [--karakterler deneme-kadin,deneme-erkek] [--proxy male1591] [--karsilastirma evet|hayir]
//            [--ref <dal>] [--kuru] [--bekleme] [--en-cok <dk>] [--yerlestir]
//   saray    [--surum v0] [--ref <dal>] [--kuru] [--bekleme] [--en-cok <dk>] [--yerlestir]
//   durum [<çalıştırma kimliği>]          conclusion, createdAt, updatedAt ve iş süreleri
//   bekle <kimlik> [--en-cok <dk>] [--yerlestir]   bitene kadar 20 sn'de bir yoklar; bitince süreyi yazar ve indirir
//   indir <kimlik> [--yerlestir]          artifact'ları ciktilar/bulut/<iş akışı>-<no>/ altına açar
//   log <kimlik> [satır]                  başarısız işlerin günlüğü (tamamı ciktilar/bulut/log-<kimlik>.txt)
//
// --kuru: ağa çıkmadan dispatch yükünü yazdırır ve 0 ile çıkar.
// --en-cok: bekleme süresi sınırı (dakika, varsayılan 9). Süre dolarsa 3 ile çıkar; `bekle <kimlik>` ile sürdürülür.
// --yerlestir: indirilen GLB ve bilgi.json'lar statik/model/ altına kopyalanır (karakter → deneme/, saray → kök).
// Her biten koşunun süresi ciktilar/bulut/sure.json'a yazılır (kota: ücretsiz planda ≈2.000 dk/ay).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const KOK = path.resolve(import.meta.dirname, '..');
const DEPO = 'harundursunf/agri-oyun';
const API = `https://api.github.com/repos/${DEPO}`;
const IS_AKISLARI = { karakter: 'karakter.yml', saray: 'saray.yml' };
const BULUT = path.join(KOK, 'ciktilar', 'bulut');

// Doğrudan çalıştırılınca argümanlar okunur; testte (bulut.test.ts) içe aktarılınca boş kalır ve ana() çalışmaz.
const DOGRUDAN = !!process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
const { values: s, positionals } = parseArgs({
  args: DOGRUDAN ? process.argv.slice(2) : [],
  options: {
    karakterler: { type: 'string' },
    proxy: { type: 'string' },
    karsilastirma: { type: 'string' },
    surum: { type: 'string', default: 'v0' },
    ref: { type: 'string' },
    kuru: { type: 'boolean', default: false },
    bekleme: { type: 'boolean', default: false },
    'en-cok': { type: 'string', default: '9' },
    yerlestir: { type: 'boolean', default: false },
  },
  allowPositionals: true,
});
const [komut, ...arg] = positionals;

function guncelDal() {
  const r = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: KOK, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : 'main';
}

/**
 * karakter iş akışının girdileri (girdi adları S0 saplamasında sabitlendi: karakterler, proxy_karsilastirma).
 * tanim: karakterler.json; secenek: { karakterler?, proxy?, karsilastirma? } (komut satırındaki gibi).
 * @param {{ karakterler: Record<string, { proxy: string, karsilastirma_proxy?: string }> }} [tanim]
 * @param {{ karakterler?: string, proxy?: string, karsilastirma?: string }} [secenek]
 */
export function karakterGirdileri(tanim = JSON.parse(fs.readFileSync(path.join(KOK, 'araclar', 'veri', 'karakterler.json'), 'utf8')), secenek = s) {
  let karakterler = secenek.karakterler ?? Object.keys(tanim.karakterler).join(',');
  let karsilastirma = secenek.karsilastirma ?? 'evet';
  if (secenek.proxy) {
    const bul = Object.entries(tanim.karakterler).find(([, k]) => k.proxy === secenek.proxy || k.karsilastirma_proxy === secenek.proxy);
    if (!bul) throw new Error(`karakterler.json'da ${secenek.proxy} proxy'li kayıt yok`);
    const [kid, k] = bul;
    karakterler = k.proxy === secenek.proxy ? kid : `${kid}@${secenek.proxy}`;
    karsilastirma = secenek.karsilastirma ?? 'hayir';
  }
  for (const k of karakterler.split(',')) {
    const kid = k.split('@')[0].trim();
    if (!(kid in tanim.karakterler)) throw new Error(`karakterler.json'da yok: ${kid}`);
  }
  if (!['evet', 'hayir'].includes(karsilastirma)) throw new Error('--karsilastirma evet|hayir');
  return { karakterler, proxy_karsilastirma: karsilastirma };
}

function yuk(isAkisi) {
  const inputs = isAkisi === 'karakter' ? karakterGirdileri() : { surum: s.surum };
  return { depo: DEPO, is_akisi: IS_AKISLARI[isAkisi], adres: `${API}/actions/workflows/${IS_AKISLARI[isAkisi]}/dispatches`, govde: { ref: s.ref ?? guncelDal(), inputs } };
}

// ───────────── ağ ─────────────
let _anahtar;
function anahtar() {
  if (_anahtar) return _anahtar;
  const r = spawnSync('git', ['-c', 'credential.interactive=never', 'credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', env: { ...process.env, GCM_INTERACTIVE: 'never' },
  });
  const m = (r.stdout || '').match(/^password=(.+)$/m);
  if (!m) throw new Error('GitHub girişi bulunamadı (git credential)');
  _anahtar = m[1].trim();
  return _anahtar;
}
async function ist(yol, ek = {}) {
  for (let deneme = 1; ; deneme++) {
    const r = await fetch(yol.startsWith('http') ? yol : `${API}${yol}`, {
      ...ek, headers: { Authorization: `Bearer ${anahtar()}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(ek.headers || {}) },
    });
    if (r.ok || r.status === 204) return r;
    if (deneme < 4 && r.status >= 500) { await bekle(3000 * deneme); continue; }
    throw new Error(`${r.status} ${await r.text()}`);
  }
}
const bekle = (ms) => new Promise((c) => setTimeout(c, ms));
const dk = (a, b) => (new Date(b) - new Date(a)) / 60000;

async function calistirma(id) { return (await ist(`/actions/runs/${id}`)).json(); }
async function isler(id) { return (await (await ist(`/actions/runs/${id}/jobs?per_page=50`)).json()).jobs; }

function ozetYaz(c, j) {
  console.log(`çalıştırma ${c.id} (#${c.run_number}, ${c.name}, ${c.head_branch}): ${c.status}${c.conclusion ? ' / ' + c.conclusion : ''}`);
  console.log(`  createdAt ${c.created_at}  updatedAt ${c.updated_at}  (${dk(c.created_at, c.updated_at).toFixed(1)} dk)  ${c.html_url}`);
  for (const x of j) {
    console.log(`  iş ${x.name}: ${x.status}${x.conclusion ? ' / ' + x.conclusion : ''}${x.started_at && x.completed_at ? `  ${dk(x.started_at, x.completed_at).toFixed(1)} dk` : ''}`);
    for (const a of x.steps ?? []) if (a.conclusion === 'failure') console.log(`    ✗ adım ${a.number} ${a.name}`);
  }
}

/** Biten bir koşunun süre kaydı (GitHub API'nin run ve jobs nesnelerinden). Her iş dakikaya yukarı yuvarlanır, en az 1. */
export function sureKaydi(c, j) {
  return {
    id: c.id, no: c.run_number, is_akisi: c.path?.split('/').pop() ?? c.name, ref: c.head_branch, sonuc: c.conclusion,
    olusturma: c.created_at, baslama: c.run_started_at, bitis: c.updated_at,
    sure_dk: Number(dk(c.created_at, c.updated_at).toFixed(2)),
    isler: j.map((x) => ({ ad: x.name, sonuc: x.conclusion, sure_dk: x.started_at && x.completed_at ? Number(dk(x.started_at, x.completed_at).toFixed(2)) : null })),
    faturali_dk: j.reduce((t, x) => t + (x.started_at && x.completed_at ? Math.max(1, Math.ceil(dk(x.started_at, x.completed_at))) : 0), 0),
  };
}

/** sure.json'a kaydı ekler (aynı kimlik varsa yerine koyar) ve toplam faturalı dakikayı günceller. */
export function sureEkle(v, kayit) {
  const o = v ?? { aciklama: 'Actions koşularının süreleri (MIMARI.md §8.1 kota).', kosular: [] };
  o.kosular = o.kosular.filter((k) => k.id !== kayit.id).concat(kayit);
  o.toplam_faturali_dk = o.kosular.reduce((t, k) => t + (k.faturali_dk || 0), 0);
  return o;
}

function sureYaz(c, j) {
  fs.mkdirSync(BULUT, { recursive: true });
  const dosya = path.join(BULUT, 'sure.json');
  const kayit = sureKaydi(c, j);
  const v = sureEkle(fs.existsSync(dosya) ? JSON.parse(fs.readFileSync(dosya, 'utf8')) : null, kayit);
  fs.writeFileSync(dosya, JSON.stringify(v, null, 1) + '\n');
  console.log(`süre: ${kayit.sure_dk} dk (faturalı ${kayit.faturali_dk} dk; toplam ${v.toplam_faturali_dk} dk) → ${path.relative(KOK, dosya)}`);
}

function zipAc(zip, hedef) {
  fs.mkdirSync(hedef, { recursive: true });
  const r = process.platform === 'win32'
    ? spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -LiteralPath '${zip}' -DestinationPath '${hedef}'`], { encoding: 'utf8' })
    : spawnSync('unzip', ['-o', zip, '-d', hedef], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`zip açılamadı: ${r.stderr}`);
}

async function indir(id, yerlestir) {
  const c = await calistirma(id);
  const ad = (c.path?.split('/').pop() ?? c.name).replace(/\.yml$/, '');
  const hedef = path.join(BULUT, `${ad}-${c.run_number}`);
  const ekler = (await (await ist(`/actions/runs/${id}/artifacts?per_page=100`)).json()).artifacts.filter((a) => !a.expired);
  if (!ekler.length) { console.log('artifact yok'); return null; }
  fs.rmSync(hedef, { recursive: true, force: true });
  fs.mkdirSync(hedef, { recursive: true });
  for (const a of ekler) {
    const zip = path.join(BULUT, `_${a.name}-${id}.zip`);
    fs.writeFileSync(zip, Buffer.from(await (await ist(a.archive_download_url)).arrayBuffer()));
    zipAc(zip, path.join(hedef, a.name));
    fs.rmSync(zip);
    console.log(`indirildi: ${a.name} (${(a.size_in_bytes / 1e6).toFixed(2)} MB) → ${path.relative(KOK, path.join(hedef, a.name))}`);
  }
  if (yerlestir) yerlestirDosyalar(ad, hedef);
  return hedef;
}

function yerlestirDosyalar(ad, kaynak) {
  const dosyalar = [];
  const gez = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? gez(path.join(d, f.name)) : dosyalar.push(path.join(d, f.name)); };
  gez(kaynak);
  const hedef = path.join(KOK, 'statik', 'model', ad === 'karakter' ? 'deneme' : '');
  fs.mkdirSync(hedef, { recursive: true });
  // ham/ altındaki Blender çıktıları (sıkıştırılmamış bilgi.json) yerleştirilmez
  for (const f of dosyalar.filter((x) => /\.(glb|bilgi\.json)$/.test(x) && !x.split(path.sep).includes('ham'))) {
    fs.copyFileSync(f, path.join(hedef, path.basename(f)));
    console.log(`yerleştirildi: ${path.relative(KOK, path.join(hedef, path.basename(f)))}`);
  }
}

async function bekleBitis(id, enCokDk, yerlestir) {
  const son = Date.now() + enCokDk * 60000;
  let onceki = '';
  for (;;) {
    const c = await calistirma(id);
    const j = await isler(id);
    const metin = `${c.status}/${c.conclusion} ` + j.map((x) => `${x.name}:${x.status}/${x.conclusion}:${(x.steps ?? []).filter((a) => a.status === 'completed').length}`).join(' ');
    if (metin !== onceki) {
      console.log(`[${new Date().toLocaleTimeString('tr-TR')}] ${c.status}${c.conclusion ? ' / ' + c.conclusion : ''}`
        + j.map((x) => { const a = (x.steps ?? []).find((y) => y.status === 'in_progress'); return `  ${x.name}${a ? ` → ${a.name}` : ''}`; }).join(''));
      onceki = metin;
    }
    if (c.status === 'completed') {
      ozetYaz(c, j);
      sureYaz(c, j);
      await indir(id, yerlestir && c.conclusion === 'success');
      return c.conclusion === 'success' ? 0 : 1;
    }
    if (Date.now() > son) {
      console.log(`bekleme sınırı (${enCokDk} dk) doldu; sürdürmek için: npm run bulut -- bekle ${id}`);
      return 3;
    }
    await bekle(20000);
  }
}

async function baslat(isAkisi) {
  const y = yuk(isAkisi);
  if (s.kuru) {
    console.log(JSON.stringify({ kuru: true, ...y }, null, 1));
    return 0;
  }
  const once = new Date(Date.now() - 5000).toISOString();
  await ist(`/actions/workflows/${y.is_akisi}/dispatches`, { method: 'POST', body: JSON.stringify(y.govde) });
  console.log(`başlatıldı: ${y.is_akisi} @ ${y.govde.ref} ${JSON.stringify(y.govde.inputs)}`);
  let c = null;
  for (let i = 0; i < 30 && !c; i++) {
    await bekle(3000);
    const l = (await (await ist(`/actions/workflows/${y.is_akisi}/runs?event=workflow_dispatch&branch=${encodeURIComponent(y.govde.ref)}&per_page=5`)).json()).workflow_runs;
    c = l.find((x) => x.created_at >= once) ?? null;
  }
  if (!c) throw new Error('yeni çalıştırma listede görünmedi');
  console.log(`çalıştırma ${c.id} (#${c.run_number}) ${c.html_url}`);
  fs.mkdirSync(BULUT, { recursive: true });
  fs.writeFileSync(path.join(BULUT, `son-${isAkisi}.txt`), `${c.id}\n`);
  if (s.bekleme) return 0;
  return bekleBitis(c.id, Number(s['en-cok']), s.yerlestir);
}

async function ana() {
  if (komut === 'karakter' || komut === 'saray') return baslat(komut);
  if (komut === 'durum') {
    const id = arg[0] ?? (await (await ist('/actions/runs?per_page=1')).json()).workflow_runs[0]?.id;
    if (!id) { console.log('çalıştırma yok'); return 0; }
    const c = await calistirma(id);
    ozetYaz(c, await isler(id));
    console.log(JSON.stringify({ conclusion: c.conclusion, createdAt: c.created_at, updatedAt: c.updated_at }));
    return 0;
  }
  if (komut === 'bekle') return bekleBitis(arg[0], Number(s['en-cok']), s.yerlestir);
  if (komut === 'indir') return (await indir(arg[0], s.yerlestir)) ? 0 : 1;
  if (komut === 'log') {
    const id = arg[0];
    fs.mkdirSync(BULUT, { recursive: true });
    const tum = [];
    for (const j of await isler(id)) {
      const metin = await (await ist(`/actions/jobs/${j.id}/logs`)).text();
      tum.push(`===== ${j.name} (${j.conclusion})\n${metin}`);
      if (j.conclusion !== 'success') console.log(`===== ${j.name}\n${metin.split(/\r?\n/).slice(-Number(arg[1] || 60)).join('\n')}`);
    }
    const dosya = path.join(BULUT, `log-${id}.txt`);
    fs.writeFileSync(dosya, tum.join('\n'));
    console.log(`günlük: ${path.relative(KOK, dosya)}`);
    return 0;
  }
  console.log('komut: karakter | saray | durum | bekle | indir | log   (ayrıntı: araclar/bulut.mjs başı)');
  return 2;
}

// --kuru bayrağı komuttan önce de verilebilir: node araclar/bulut.mjs --kuru karakter --proxy male1591
if (DOGRUDAN) {
  try {
    process.exitCode = await ana();
  } catch (h) {
    console.error(h.message ?? h);
    process.exitCode = 1;
  }
}
