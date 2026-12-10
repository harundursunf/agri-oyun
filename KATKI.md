# Katkı kuralları

Bu depoda birden çok paket (ve oturum) aynı anda çalışır. Tek doğru kaynak [MIMARI.md](MIMARI.md)'dir; bu belge onun §3, §10 ve §11'inin uygulama özetidir. Çelişki olursa MIMARI.md geçerlidir.

## Kurulum

- Node.js 24 (`engines: >=24`). `.ts` dosyaları Node'da doğrudan çalışır (tip soyma); derleme adımı yok.
- `npm ci`. `postinstall`, three'nin KTX2 dönüştürücüsünü `statik/basis/` altına kopyalar.
- Görüntü ve senaryo araçları kurulu Microsoft Edge'i kullanır (`playwright-core`, `channel: 'msedge'`). Tarayıcı indirilmez.

## Paketler, dallar ve sahiplik

S0 (ortak sözleşme ve yürüyen iskelet) bitti; aşağıdaki paketler birbirini beklemeden çalışır. Her paket **yalnız kendi dosyalarına yazar**; okumak serbest (MIMARI.md §11.3, §11.4).

| Paket | Dal | Sahip olduğu dosyalar | Kabulün özü |
|---|---|---|---|
| **P1** Çekirdek ve doğrulama | `paket/p1-cekirdek` | `web/dunya/{index.html,dunya.css}`, `web/dunya/src/ana.ts`, `web/dunya/src/cekirdek/**` (sözleşme dosyaları hariç), `web/dunya/src/{varlik,gorsel,ses}/**`, `web/test/**`, `araclar/dogrula/*` (senaryolar hariç), `araclar/kopyala-basis.ts`, `.github/workflows/dogrula.yml`; ayrıca `package.json`, `package-lock.json`, tsconfig'ler, `vite.config.ts`, `server.js`, `.gitignore`, `.gitattributes`, `README.md`, `KATKI.md` | derinlik testi; duraklatma; kademe; bağlam kaybı; ölçüm aracı bütçe aşınca 1 ile çıkar; JS ≤ 300 KB gz |
| **P2** Arazi verisi | `paket/p2-arazi-verisi` | `araclar/arazi/**`, `araclar/veri/{bolgeler.json,duzeltmeler.geojson}`, `statik/dunya/v1/{yuks,bolge}/**` | `denetle:arazi` geçer; tepe bellek ≤ 1,5 GB; belirleyici |
| **P3** Yüzey verisi | `paket/p3-yuzey-verisi` | `araclar/yuzey/**`, `araclar/veri/doku-secimi.json`, `statik/dunya/v1/{renk,ortu,doku,gok}/**` | `denetle:yuzey` geçer; 1k doku takımı ≤ 12 MB; `gok.json`'da güneş yönü |
| **P4** Arazi çalışma zamanı | `paket/p4-arazi` | `web/dunya/src/arazi/**`, `araclar/sentetik.ts`, `statik/dunya/sentetik/**`, `araclar/dogrula/senaryolar/arazi.ts` | çatlak 0; görüntü = çarpışma parçası; sızıntı yok; arazi çağrı payı; p95 ≤ 8 ms (orta) |
| **P5** Oyuncu | `paket/p5-oyuncu` | `web/dunya/src/{fizik,oyuncu,kamera,girdi}/**`, `araclar/model/ual-yer-tutucu.ts`, `statik/model/yer-tutucu.*`, `araclar/dogrula/senaryolar/oyuncu.ts` | ışın testi < 1 cm; 30° çıkılır, 50° çıkılamaz; 20 km testi < %0,5; dokunmatik çubuk |
| **P6** Etkileşim, kayıt, yer bilgisi | `paket/p6-etkilesim` | `web/dunya/src/{etkilesim,icerik,kayit,arayuz}/**` (`icerik/yerler.json` dahil), `ortak/kayit/**`, `araclar/dogrula/senaryolar/etkilesim.ts` | tetik → yer bilgisi → ziyaret → yenilemede geri gelir; her bilgi kaynaklı; `agri-kayit-1`'e dokunulmaz; künyede bütün atıflar; 2B farkı 0 |
| **P7** Bulut modelleri | `paket/p7-bulut` | `.github/workflows/{karakter,saray}.yml`, `blender/**`, `araclar/bulut.mjs`, `araclar/model/{sikistir,denetle}.ts`, `araclar/model/butce.json`, `araclar/veri/{saray-olculer,karakterler}.json`, `statik/model/{oyuncu,saray}.*`, `statik/model/deneme/**`, `web/deneme/**` | iş akışı ≤ 30 dk yeşil; `model:denetle` geçer; saray tabanı json'daki ölçüye ± 0,1 m |

`araclar/veri/veri.test.ts` bu iki veri dosyasının biçimini denetler; `bolgeler.json` bölümü P2'nin, `saray-olculer.json` bölümü P7'nin. Testler kaynağın yanında `*.test.ts` olarak durur ve kaynağın sahibine aittir. `npm test` `araclar/onbellek/**` ve `araclar/_arastirma/**` altını çalıştırmaz (önbellekteki indirilmiş dosyalar güvenilmez veridir).

**Kimsenin değiştirmediği dosyalar:**
- 2B prototip: `web/index.html`, `web/css/**`, `web/js/**`, `web/fonts/**`, `statik/veri/harita.json` (yalnız `npm run harita` üretir). İçeriği değişmez (MIMARI.md §0, §7).
- `araclar/dogrula/taban/*.png`: taşımadan önceki koddan alınmış 2B görüntüleri (Windows). `taban/linux/*.png` P1'in: Linux/SwiftShader (CI, uzak koşu) için S0 koduyla alındı; ubuntu-latest'in Edge'i ya da yazı tipleri değişirse yine S0 koduyla yeniden alınır (MIMARI.md §10.2).
- `araclar/_arastirma/**`: salt referans.
- `MIMARI.md`, `TASARIM.md`: ortak; değişiklik bütünleştirmede yapılır.

## Sözleşme dosyaları donmuştur

`ortak/sozlesme.ts`, `ortak/izgara.ts`, `ortak/utm.ts`, `ortak/karo-bicimi.ts`, `ortak/atiflar.ts`, `web/dunya/src/cekirdek/arayuzler.ts`, `web/dunya/src/cekirdek/kayanOrijin.ts`.

- Paketler bunları değiştirmez. Giriş fonksiyonlarının imzaları da sabittir (MIMARI.md §6.4 tablosu); `ana.ts` bütünleştirmede değişmesin diye her modül yalnız kendi `index.ts`'inin içini değiştirir.
- Sözleşmede eksik ya da yanlış bir şey bulan paket kendi dalında ona dokunmaz; sonucunda bildirir. Değişiklik **bütünleştirmede, ayrı bir commit'te ve yalnız ekleme** olarak yapılır (yeni alan, yeni tip, yeni fonksiyon). Var olan bir alanın adı, tipi ya da anlamı değişmez.
- Yeni bir bağımlılık gerekiyorsa paket `package.json`'a dokunmaz; sonucunda bildirir, P1 ya da bütünleştirme ekler.

## Dal ve worktree

Her paket kendi dalında, tercihen ayrı bir git worktree'sinde çalışır:

```
git worktree add ../agrioyun-p2 -b paket/p2-arazi-verisi main
cd ../agrioyun-p2
npm ci
```

Ham indirmeler (`araclar/onbellek/`, ≈ 240 MB, git dışı) her worktree'ye kopyalanmaz. Araçlar önbellek kökünü `AGRI_ONBELLEK` ortam değişkeninden okur; yoksa `<worktree>/araclar/onbellek` kullanılır. Yollar tek yerde tanımlı: `araclar/yollar.ts` (`ONBELLEK`, `DEPO_KOKU`, `STATIK`, `DUNYA_V1` …). Hiçbir araç kendi başına yol kurmaz.

```
# Git Bash
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run arazi
# PowerShell
$env:AGRI_ONBELLEK = 'c:\agrioyun\araclar\onbellek'; npm run arazi
```

Commit ve push yalnız kullanıcı izniyle yapılır. **Zorla gönderme (force push) ve dal silme yok.** Commit mesajları Türkçe.

## Kabul komutları

Her paket bitirmeden önce bunların hepsini çalıştırır; hepsi 0 ile çıkmalı:

```
npm ci
npm run tip
npm test
npm run build
npm run goruntu -- --sayfa "dunya/?test&veri=ornek"
npm run senaryo -- iskelet
npm run senaryo -- 2b
```

Sonra paketin kendi kabulü (yukarıdaki tablo; ayrıntısı `belgeler/ilk-dilim-plani.json`'daki paket tanımında, çelişkide MIMARI.md geçerli) ve varsa kendi senaryosu: `npm run senaryo -- <paket>`.

## Doğrulama araçları (`araclar/dogrula/`)

- **`goruntu.ts`**: `npm run goruntu -- --sayfa <yol> [--cikti <png>] [--kok <url>] [--gpu yerel|yazilim] [--bekle hazir|yukleme] [--taban <png> --esik 0]`. `--kok` verilmezse rastgele portta kendi Vite sunucusunu açar. 3B sayfalarında `<html data-durum="hazir">` bekler. Konsol hatası, `pageerror`, `data-durum="hata"`, zaman aşımı ya da tek renk görüntü çıkış kodunu 1 yapar. Çıktı: `ciktilar/goruntu/`.
- **`senaryo.ts`**: `npm run senaryo -- <ad> [--veri ornek|sentetik|v1] [--kademe dusuk|orta|yuksek] [--yavaslat 4] [--kok <url>] [--gpu yerel|yazilim]`. `senaryolar/<ad>.ts` dosyasının `export async function calistir(b: SenaryoBaglami)` fonksiyonunu çalıştırır. Bağlam (`tipler.ts`): `sayfa`, `ac(url)`, `dunyaAdresi(ek)`, `goruntu(ad)`, `testIslevi(ad, ...arg)`, `bekle(ms)`, `basKlavye(tus, ms)`, `kanit(kosul, ileti)`, `olc()`, `rapor(ad, deger)`. Örnek: `senaryolar/iskelet.ts`. Çıktı: `ciktilar/senaryo/<ad>/`.
- **`karsilastir.ts`**: iki PNG'nin piksel farkı (sharp). `node araclar/dogrula/karsilastir.ts a.png b.png [--fark fark.png] [--esik 0]`.
- **`taban.ts`**: 2B tabanını platforma göre seçer (Windows `taban/`, Linux `taban/linux/`) ve üç 2B sayfasını tabanın alındığı koşulda (yeni tarayıcı; Windows GPU, Linux SwiftShader) karşılaştırır (`ikiBoyutKarsilastir`). Windows'ta tam 0; Linux'ta 0 ya da yalnız ±2 düzeylik tarama gürültüsü (≤ %0,5 piksel). Geçemeyen sayfa yeni tarayıcıda en çok 3 kez denenir. `senaryo cekirdek` kullanır. `senaryolar/2b.ts` henüz Windows tabanıyla karşılaştırır: Linux'ta (uzak koşu) 2B gerilemesi için `npm run senaryo -- cekirdek --gpu yazilim`'in 2B adımına bakın.
- **`olcum.ts`**: `npm run olcum -- [--veri ornek|sentetik|v1] [--kademe orta] [--sure 120] [--yavaslat 4] [--derinlik …] [--butce-dosyasi <json>] [--kok <url>]`. Sayfayı `?olcum` ile açar (oyuncu `bolge.olcumYolu` boyunca hızlı koşar); CPU kare süresi (p50/p95/en büyük), GPU süresi, `renderer.info` (gölge geçişleri dahil çağrı ve üçgen), doku ve geometri sayısı, inen bayt → `ciktilar/olcum/<tarih>.json`. `butce.json`'daki kademe sınırları aşılırsa 1 ile çıkar. Yayın baytı için `--kok` ile `npm start`'a bağlanın.
- **`boyut.ts`**: `npm run build && npm run boyut [-- --sayfa hepsi]`. Derlenmiş sayfanın JS'i (gzip): ilk yükleme + ertelenen parçalar; `rapier-*.js` ayrı ve bütçe dışı. dunya > 300 KB ise, Rapier ilk yüklemeye girmişse (durağan içe aktarma) ya da Rapier dışı bir parça 500 kB'ı aşarsa 1.
- Görüntüler 1280 × 720, `deviceScaleFactor` 1, `reducedMotion: 'reduce'` ile alınır. Araç sayfaya CSS geçişlerini ve animasyonlarını kapatan bir `<style>` ekler: 2B yazılarının taranması geçişlerle kararsız kalıyordu (ayrıntı `tarayici.ts`'te). Taban görüntüleri de bu kipte, taşımadan önceki kodla alındı.

**Test kancası.** `/dunya/?test` ile `window.__agriTest` açılır. S0 iskeletinin işlevleri: `konum()`, `anlik()`, `isinla(e, n, h?, yon?)`, `kademe()`, `orijin()`, `arazi()`, `yukseklik(e, n)`, `etkin()`, `ziyaretler()`, `kare()`, `cizim()`, `son()`. P1'in ekledikleri: `duraklat(neden)`, `surdur(neden)`, `durakli()`, `kademeKaynagi()`, `kaliteSec(ad|null)`, `baglamKaybet()`, `kareHizi()`, `pikselOrani()`, `kuyruk()`, `olcumYolu()`, `olcumAl(sifirla?)`, `dokuDizisiDene(boy)`, `gorsel()`, `derinlikKipi()`, `derinlikTesti()`, `gunesTesti()` (ayrıntı: `web/dunya/src/cekirdek/README.md`). `son().kareMs` karenin CPU süresidir, RAF aralığı değil. Test kipinde saat sabittir: her karede tam bir sabit adım. Paketler yenilerini `b.test?.islevEkle(ad, f)` ile kendi modüllerinden ekler; var olanların anlamını değiştirmez.

## Kod kuralları

- Tanımlayıcılar ve yorumlar Türkçe; tanımlayıcılarda yalnız ASCII harf (`yukseklik`, `kayanOrijin`).
- İçe aktarmalar `.ts` uzantısıyla yazılır; enum, namespace ve parametre özelliği yasak (`erasableSyntaxOnly`).
- `ortak/` saf kalır: three, DOM ve `node:*` içe aktarmaz (`ortak/saflik.test.ts` denetler).
- `Object3D.position`'a UTM değeri yazılmaz; kalıcı her şey UTM float64'tür (MIMARI.md §4).
- Ağrı hakkında uydurma bilgi yok. Gerçeğe dayanan her sabitin yanında kaynağı ya da `tahmin` etiketi bulunur.
- Arayüzde TASARIM.md'deki kaçınılacaklar listesi geçerli; kâğıt ve minyatür üslubu 3B'de kullanılmaz.
- Her paket kendi klasörüne bir README yazar: ne yapar, nasıl çalıştırılır, ölçülen değerler.

## Yasaklar

- `C:\KürtçeReels`'e yalnız okunur; hiçbir dosyası değiştirilmez, `.gemini-key*` açılmaz.
- Gizli bilgi (anahtar, `.env`) commit edilmez.
- `.github/workflows/dogrula.yml` P1'indir. Yalnız `main`'e push, PR ve elle tetiklenir; yalnız `.md` değişikliğinde çalışmaz (gizli depo, ayda 2.000 dakika). Yeni tetik eklemeyin.
