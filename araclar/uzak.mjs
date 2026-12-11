// Ağır komutları GitHub sunucusunda çalıştırır (.github/workflows/calistir.yml): başlatır, bekler, çıktıyı indirir.
// Geliştirme bilgisayarı (7,4 GB RAM, ayrı GPU yok) yorulmasın diye kurulum, build, tarayıcı görüntüleri ve veri üretimi buradan yapılır.
//
// Kullanım:
//   node araclar/uzak.mjs "<komut>" [--dal <dal>] [--cikti "<yol> <yol>"] [--bekle-dk 9] [--blender]
//     --blender: sunucuya Blender 5.2.5 kurulur (~/blender/blender; başsız: xvfb-run -a ~/blender/blender -b ...)
//   node araclar/uzak.mjs --izle <calisma_id> [--bekle-dk 9]     → yarıda kalan beklemeyi sürdürür
//
// Notlar:
// - --dal verilmezse komutun çalıştırıldığı klasörün (worktree dahil) geçerli dalı kullanılır. Dal GitHub'a
//   gönderilmiş (push) olmalı; uzakta o daldaki kod çalışır. İş akışı dosyası her zaman main'den gelir, bu yüzden
//   calistir.yml'si olmayan eski dallar da çalıştırılabilir. Başka bir worktree'den çağırırken mutlak yol ver:
//   node c:/agrioyun/araclar/uzak.mjs "<komut>" --dal paket/p1-cekirdek
// - Uzakta önce 'npm ci' yapılır; komut depo kökünde bash ile çalışır. Ham veri önbelleği koşular arasında saklanır.
// - Çıktı ciktilar/uzak/<calisma_id>/ altına açılır (uzaktaki ciktilar/ klasörü + calistir-gunluk.txt).
// - Tek çağrı en çok --bekle-dk dakika bekler (varsayılan 9). Bitmediyse --izle ile sürdürülür. Çıkış kodu:
//   0 başarılı, 1 başarısız, 3 hâlâ sürüyor.
// - Kimlik: bilgisayarda kayıtlı GitHub girişi (git credential); ekrana yazılmaz.
// - Kota: gizli depo, ayda ~2.000 dakika. Gereksiz koşu başlatma; küçük kontrolleri (tsc gibi) yerelde yap.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEPO = 'harundursunf/agri-oyun';
const API = `https://api.github.com/repos/${DEPO}`;
const IS_AKISI = 'calistir.yml';

const argv = process.argv.slice(2);
const secenek = (ad, varsayilan) => {
  const i = argv.indexOf(ad);
  if (i < 0) return varsayilan;
  const d = argv[i + 1];
  argv.splice(i, 2);
  return d;
};

const anahtar = (() => {
  const r = spawnSync('git', ['-c', 'credential.interactive=never', 'credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', env: { ...process.env, GCM_INTERACTIVE: 'never' },
  });
  const m = (r.stdout || '').match(/^password=(.+)$/m);
  if (!m) { console.error('GitHub girişi bulunamadı (git credential)'); process.exit(2); }
  return m[1].trim();
})();

const ist = async (yol, ek = {}) => {
  const r = await fetch(yol.startsWith('http') ? yol : `${API}${yol}`, {
    ...ek, headers: { Authorization: `Bearer ${anahtar}`, Accept: 'application/vnd.github+json', ...(ek.headers || {}) },
  });
  if (!r.ok && r.status !== 204) throw new Error(`${r.status} ${yol}: ${(await r.text()).slice(0, 300)}`);
  return r;
};
const bekle = (ms) => new Promise((c) => setTimeout(c, ms));
const saat = () => new Date().toLocaleTimeString('tr-TR');

async function calismayiBul(etiket, sinir) {
  for (let i = 0; i < 30; i++) {
    const j = await (await ist(`/actions/workflows/${IS_AKISI}/runs?event=workflow_dispatch&per_page=20`)).json();
    const c = j.workflow_runs.find((r) => r.display_title === `calistir ${etiket}`);
    if (c) return c;
    if (Date.now() > sinir) break;
    await bekle(4000);
  }
  throw new Error('başlatılan koşu bulunamadı (etiket ' + etiket + ')');
}

async function indir(c) {
  const hedef = join(KOK, 'ciktilar', 'uzak', String(c.id));
  const ekler = (await (await ist(`/actions/runs/${c.id}/artifacts`)).json()).artifacts;
  const a = ekler.find((x) => x.name === 'cikti');
  if (!a) { console.log('çıktı eki yok'); return null; }
  mkdirSync(hedef, { recursive: true });
  const zip = join(hedef, '_cikti.zip');
  writeFileSync(zip, Buffer.from(await (await ist(a.archive_download_url)).arrayBuffer()));
  // Windows 10+ tar (bsdtar) zip açabilir; olmazsa PowerShell
  let r = spawnSync('tar', ['-xf', zip, '-C', hedef]);
  if (r.status !== 0) r = spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force '${zip}' '${hedef}'`]);
  rmSync(zip, { force: true });
  return hedef;
}

async function izle(id, bekleDk) {
  const sinir = Date.now() + bekleDk * 60000;
  let onceki = '';
  for (;;) {
    const c = await (await ist(`/actions/runs/${id}`)).json();
    const durum = `${c.status}${c.conclusion ? ' / ' + c.conclusion : ''}`;
    if (durum !== onceki) { console.log(`[${saat()}] koşu ${c.id}: ${durum}  ${c.html_url}`); onceki = durum; }
    if (c.status === 'completed') {
      const hedef = await indir(c);
      if (hedef) {
        console.log(`çıktı: ${hedef}`);
        const g = join(hedef, 'calistir-gunluk.txt');
        if (existsSync(g)) {
          const satirlar = readFileSync(g, 'utf8').trimEnd().split('\n');
          console.log(`--- günlüğün son ${Math.min(80, satirlar.length)} satırı (tamamı: ${g}) ---`);
          console.log(satirlar.slice(-80).join('\n'));
        }
      }
      const sure = (Date.parse(c.updated_at) - Date.parse(c.run_started_at || c.created_at)) / 60000;
      console.log(`sonuç: ${c.conclusion} (${sure.toFixed(1)} dk)`);
      process.exit(c.conclusion === 'success' ? 0 : 1);
    }
    if (Date.now() > sinir) {
      console.log(`hâlâ sürüyor. Sürdürmek için: node araclar/uzak.mjs --izle ${c.id}`);
      process.exit(3);
    }
    await bekle(20000);
  }
}

// Bayrak (değersiz): komuta karışmasın diye argv'den çıkarılır
const blenderIste = argv.includes('--blender');
if (blenderIste) argv.splice(argv.indexOf('--blender'), 1);
const bekleDk = Number(secenek('--bekle-dk', '9'));
const izleId = secenek('--izle', null);
if (izleId) {
  await izle(izleId, bekleDk);
} else {
  const dal = secenek('--dal', secenek('--ref', spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8', cwd: process.cwd() }).stdout.trim()));
  const cikti = secenek('--cikti', '');
  const komut = argv.join(' ').trim();
  if (!komut) { console.error('komut verilmedi. Kullanım: node araclar/uzak.mjs "<komut>" [--ref <dal>]'); process.exit(2); }
  const etiket = `${dal.replace(/[^\w.-]+/g, '-')}-${Date.now().toString(36)}`;
  await ist(`/actions/workflows/${IS_AKISI}/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { komut, cikti, etiket, dal, blender: blenderIste } }),
  });
  console.log(`[${saat()}] başlatıldı: dal ${dal} · ${komut}`);
  const c = await calismayiBul(etiket, Date.now() + 120000);
  console.log(`koşu: ${c.id}  ${c.html_url}`);
  await izle(c.id, bekleDk);
}
