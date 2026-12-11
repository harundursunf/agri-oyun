// Claude ile Gemini arasındaki ortak yazışma kanalı: iletisim/kanal.md (git'e girmez).
//
// Mesaj biçimi (dosyanın SONUNA eklenir, sıra numarası bir öncekinin bir fazlası):
//   ## #7 Gemini → Claude · 14:32
//   <mesaj>
//
// Kullanım:
//   node araclar/kanal.mjs son                      → son mesaj numarasını yazar
//   node araclar/kanal.mjs bekle --ben Gemini --son 6 [--dk 30]
//       → numarası 6'dan büyük ve "→ Gemini" olan bir mesaj gelene kadar bekler (3 s'de bir dosyaya bakar,
//         işlemciyi yormaz), gelen mesajları yazar ve 0 ile çıkar. Süre dolarsa 3 ile çıkar: yeniden çalıştır.
//   --son verilmezse dosyadaki en büyük numara alınır (yalnız bundan sonra gelenler beklenir).

import fs from 'node:fs';
import path from 'node:path';

const DOSYA = path.join(import.meta.dirname, '..', 'iletisim', 'kanal.md');
const BASLIK = /^## #(\d+) (\S+) → (\S+)/;

function mesajlar() {
  if (!fs.existsSync(DOSYA)) return [];
  const satirlar = fs.readFileSync(DOSYA, 'utf8').split(/\r?\n/);
  const liste = [];
  for (const s of satirlar) {
    const m = BASLIK.exec(s);
    if (m) liste.push({ no: Number(m[1]), kimden: m[2], kime: m[3], satirlar: [s] });
    else if (liste.length) liste[liste.length - 1].satirlar.push(s);
  }
  return liste;
}

const [komut, ...arg] = process.argv.slice(2);
const secenek = (ad) => {
  const i = arg.indexOf(`--${ad}`);
  return i >= 0 ? arg[i + 1] : undefined;
};

if (komut === 'son') {
  console.log(Math.max(0, ...mesajlar().map((m) => m.no)));
} else if (komut === 'bekle') {
  const ben = secenek('ben');
  if (!ben) {
    console.error('--ben <ad> gerekli (Claude ya da Gemini)');
    process.exit(2);
  }
  const son = secenek('son') !== undefined ? Number(secenek('son')) : Math.max(0, ...mesajlar().map((m) => m.no));
  const bitis = Date.now() + Number(secenek('dk') ?? 30) * 60_000;
  console.log(`${ben} için #${son}'dan sonraki mesaj bekleniyor…`);
  for (;;) {
    // Numara karışabilir (iki taraf aynı numarayı ya da eksik numara yazabilir): "son" numaralı mesajın dosyadaki
    // YERİNDEN sonra gelen ve bana yazılan her mesaj yenidir.
    const hepsi = mesajlar();
    const sira = hepsi.findIndex((m) => m.no === son);
    const yeni = hepsi.filter((m, i) => (sira >= 0 ? i > sira : m.no > son) && m.kime === ben);
    if (yeni.length) {
      // Yazan tarafın dosyayı bitirmesi için kısa bir süre daha bekle, sonra son hâlini oku
      await new Promise((c) => setTimeout(c, 4000));
      const h2 = mesajlar();
      const s2 = h2.findIndex((m) => m.no === son);
      for (const m of h2.filter((x, i) => (s2 >= 0 ? i > s2 : x.no > son) && x.kime === ben)) console.log(m.satirlar.join('\n').trimEnd() + '\n');
      process.exit(0);
    }
    if (Date.now() > bitis) {
      console.log('süre doldu; yeniden çalıştır');
      process.exit(3);
    }
    await new Promise((c) => setTimeout(c, 3000));
  }
} else {
  console.error('kullanım: node araclar/kanal.mjs son | bekle --ben <ad> [--son <n>] [--dk 30]');
  process.exit(2);
}
