# Ağrı 3B açık dünya: mimari

Sürüm 1 · 2026-12-10 · ilk dilimden önce yazıldı.

Bu belgeyle kod çelişirse ya kod düzeltilir ya da bu belge aynı commit'te güncellenir. Okuyucu: bu depoda çalışacak geliştiriciler ve oturumlar, proje sahibi.

**Dayanaklar:** README.md, TASARIM.md, `public/js/*.js`, `server.js`; 2026-12-10 tarihli dört araştırma (arazi verisi, OSM ve doku, three.js çalışma zamanı, karakter boru hattı); üç mimari önerisi ve bunların karşılaştırmalı değerlendirmesi. Araştırmaların geçici klasörleri silinebileceği için önemli sayılar ve adresler Ek A'ya kopyalandı. Önerilerden ve değerlendirmeden düzeltilen noktalar Ek B'de.

**İşaretler:**
- **[ölçüldü]**: bu makinede ölçüldü ya da çalıştırıldı.
- **[belge]**: resmî belgeden alındı.
- **[hesap]**: hesapla çıkarıldı.
- **[tahmin]**: mühendislik tahmini; ilk ölçümle düzeltilecek.
- **[doğrulanmadı]**: kaynağı ya da ölçümü yok.

---

## 0. Kısa cevaplar

**Backend bu depoda mı yapılacak?** Evet. Ayrı depo yok, yer `harundursunf/agri-oyun` (gizli, `main`). Backend Node ile yazılacak, ama **ilk dilimde backend kodu yok**. Şimdi yalnız ayrım noktası kuruluyor:
- `KayitServisi` ve `KayitDeposu` arayüzleri. Bugün localStorage ile çalışır, ileride `/api/v1/kayit` ile.
- Sürümlü kayıt şeması (`KayitV2`) ile göç ve birleştirme fonksiyonları, testleriyle (§6.8).
- `server.js` derlenmiş oyunu (`dist/`) sunar. `/api/*` bugün 404 döner. Backend gelince kodu `sunucu/` altına yazılır ve `server.js` onu bağlar.
- Geliştirmede Vite `/api` isteklerini `localhost:3000`'e yönlendirir.

Hesap, bulut kayıt ve puan tablosu gerektiğinde arayüzün sunucu gerçeklemesi yazılır; oyun kodu değişmez. Çok oyunculu oyun çok uzak bir hedef: bugün yalnız ona engel olmayacak kurallar konuyor (§12).

**Model betikleri nerede çalışır?** Bu depoda, GitHub Actions'ta. Blender bu bilgisayarda çalışmaz. KürtçeReels'teki (`C:\KürtçeReels`, herkese açık depo) betik ve iş akışları yalnız **kopyalanır**; oraya hiç dokunulmaz.

**2B prototip ne olacak?** Kullanıcı 2B kâğıt haritayı, minyatür üslubu ve görsel roman tarzı sahneyi beğenmedi. Kararı (2026-12-10): **2B şimdilik kalır.** Silinmez, içeriğine dokunulmaz; yalnız yeni klasör düzenine taşınır (`public/` → `web/`) ve eskisi gibi açılır. Buna göre:
- İlk dilimde 2B dosyalarının (`web/index.html`, `web/css/*`, `web/js/*`) içeriği değişmez.
- "Dedenin haritası" kurgusu 3B'de kullanılmaz.
- 3B, 2B'nin sahnesini ve kaydını (`agri-kayit-1`) kullanmaz. **Saraya varınca 3B'nin içinde kısa, kaynaklı bir yer bilgisi** çıkar ve ziyaret kaydedilir (kullanıcı kararı, 2026-12-10). Asıl hikâye sahnesi sonra, kullanıcıyla birlikte, 3B'nin içinde yazılır.

---

## 1. Amaç ve kapsam

- **Oyun:** GTA benzeri, üçüncü şahıs kameralı, gerçekçi görünümlü bir 3B dünya. Arazi Ağrı'nın gerçek yükselti verisinden gelir.
- **"Küçültülmüş Ağrı":** Ölçek küçültülmez; oynanabilir bölgeler seçilir. Adaylar: Merkez ve Murat Nehri, Doğubayazıt ve İshak Paşa Sarayı, Ağrı Dağı eteği, Meteor Çukuru, Diyadin kaplıcaları. Her bölge 1:1 gerçek ölçüdedir (§4.6).
- **Platform:** Önce web, sonra mobil (Capacitor ile Android/iOS). Dünya parça parça yüklenir; hepsi tarayıcıya inmez.
- **Ölçüt makine:**
  - Windows 11, 7,4 GB RAM.
  - AMD Ryzen 5 4600H ve Radeon Vega tümleşik GPU; ayrı ekran kartı yok.
  - Orta kademe bu makinede akmalı.
  - Telefon için bu makine yalnız 4 kat CPU yavaşlatmalı ölçümle vekil sayılır (§10).
- **Kesin kurallar:**
  - Ağrı hakkında uydurma bilgi yok. Gerçeğe dayanan her sabitin yanında kaynağı ya da `tahmin` etiketi bulunur.
  - Jenerik, "yapay zekâ yapmış" görünüm yok (TASARIM.md'deki kaçınılacaklar listesi geçerli).
  - Kodda tanımlayıcılar ve yorumlar Türkçe; tanımlayıcılarda ASCII harf kullanılır (mevcut kodla aynı).

İlk dilim "Doğubayazıt v0" olarak adlandırıldı: yürüyerek saraya çıkma (§11).

---

## 2. Kararlar ve nedenleri

| # | Konu | Karar | Neden | Elenen |
|---|---|---|---|---|
| 1 | Çizici | three 0.187.0 **WebGLRenderer** | Bu makinede WebGPURenderer çizim çağrısı başına 2,4–4 kat CPU harcıyor (500 çağrıda 2,2–3,2 ms'ye karşı 5,2–7,4 ms) [ölçüldü]. WebGL2 her yerde var. three kılavuzu da saf WebGL2 için WebGLRenderer'ı öneriyor [belge]. | WebGPURenderer; her three sürümünde `web/test/renderer.html` ile yeniden ölçülür. |
| 2 | Fizik | @dimforge/rapier3d-compat 0.21.0: karakter denetleyicisi (KCC) + yükseklik alanı | KCC kare başına 0,12 ms, yükseklik alanı ekleme 1–3 ms [ölçüldü]. Araç denetleyicisi de var. | jolt-physics (paketi 46,8 MB); yalnız yükseklik örneklemek (duvar ve araç için yetmez) |
| 3 | Yapı aracı | Vite 8.4.2 (çok sayfa), TypeScript 7.0.2 yalnız tip denetimi, Node 24 `.ts` dosyalarını doğrudan çalıştırır | Mevcut 2B kod Vite 8'de değişmeden derlendi. Node 24.13 `.ts`'i bayraksız çalıştırıyor [ölçüldü]. | Vitest (gerek yok: `node --test`), tsx |
| 4 | Koordinat | UTM 38N, float64. Kayan orijin 1 km'de kayar, yükseklik de kayar. | three.js skinning'i dünya uzayında yapıyor: karakterin yüzü 20 km'de çatlıyor, 75 km'de dağılıyor [ölçüldü]. Rapier f32 çalışıyor. | Web Mercator (39,5°'de %30 ölçek bozulması), mutlak UTM |
| 5 | Dünya | Bütün il için tek küresel karo ızgarası; bölge, ızgara üstünde bir tanımdır | Ayrı bölgeler, kesintisiz dünya ve karma model aynı veriyle çalışır | Ölçek küçültme (eğimleri ve Ağrı Dağı siluetini bozar) |
| 6 | Arazi çizimi | Kendi dörtlü ağacımız. Düğüm ağı işçide CPU ile kurulur, kenarlarda etek var. Ölçüm eşiği aşılınca CDLOD'a geçilir. | Görüntü ve fizik aynı köşeleri kullanır. 3d-tiles-renderer bir bakışta 165–177 karo, 12–14 MB ve ~170 çizim çağrısı tuttu [ölçüldü]. | 3d-tiles-renderer, three-tile |
| 7 | Yükseklik verisi | Copernicus GLO-30 DGED 2023_1, OpenTopography'nin hesap istemeyen S3 kovasından | AWS kovasında N39E044 yok (404) [ölçüldü]. Zirve GLO-30'da 5.118,7 m, SRTM tabanlı skadi'de 5.112 m. | AWS, SRTM |
| 8 | Zemin | Renk: ESA WorldCover S2 RGBNIR 2021 (CC BY 4.0). Örtü: WorldCover 2021 v200. Detay: Poly Haven CC0. | Ticari kullanıma açık, gerçek uydu rengi | EOX s2cloudless (2018 ve sonrası NC lisanslı) |
| 9 | Karakter | MPFB `game_engine` iskeleti (53 kemik) + düşük poligonlu proxy. Animasyon: Quaternius UAL (CC0) yeniden hedeflenir. Hepsi Actions'ta. | miro.glb oyun için ağır: 145 bin üçgen, 163 kemik, 0 klip. Mixamo giriş istiyor. | Mixamo, miro.glb |
| 10 | Geçici karakter | UAL1 mankeni: 1 mesh, 13.744 üçgen, 53 eklem, 46 klip [ölçüldü] | Bulut hattı kritik yoldan çıkar | kapsül |
| 11 | Gölge | `SunLight` (`three/addons/lights/SunLight.js`). Çekirdek WebGLLights destekliyor, r187'de **2 kademe sabit** [ölçüldü]. | `addons/csm/CSM.js`, `material.onBeforeCompile`'ı eziyor (CSM.js:443); arazi gölgelendiricisi kaybolurdu. | CSM.js, 3 kademeli CSM |
| 12 | Derinlik | Float32 derinlik hedefi + `reversedDepthBuffer` (EXT_clip_control varsa); yoksa `logarithmicDepthBuffer` | Varsayılan tampon 24 bit tamsayı; near 0,3 m ile 25 km'de derinlik adımı ≈124 m [hesap]. Tamsayı tamponda ters Z kazanç sağlamaz; float hedef gerekir (§4.5). | Yalnız `reversedDepthBuffer` (kazanç yok) |
| 13 | Sıkıştırma | `.karo` dosyası gzip; işçide `DecompressionStream('gzip')` açar. En düşük Safari/iOS sürümü 16.4. | Edge 158'de `DecompressionStream('brotli')` yok [ölçüldü]. gzip'in sihirli baytı çift açmayı önler. | brotli, ayrı JS çözücü |
| 14 | 2B ve saray tetiği | 2B kalır, içeriğine dokunulmaz. Saray tetiği 3B içinde kısa, kaynaklı yer bilgisi gösterir. | Kullanıcı 2B sahneyi beğenmedi ve bu seçeneği seçti (2026-12-10) | iframe ile eski sahneyi açan köprü; 2B'ye düğme eklemek |
| 15 | Kayıt | 3B yalnız `agri-dunya-1`'i okur ve yazar (konum + ziyaretler). `agri-kayit-1`'e (2B) dokunmaz. | `kayit.js` açılışta kaydı belleğe alıp sonra bütün nesneyi yazıyor; iki yazıcı olursa veri silinebilir. İleride `gocEt` ikisini `KayitV2`'de birleştirir. | Ortak anahtara iki yazıcı |
| 16 | Backend | Aynı depo, Node, sonra | Kullanıcı kararı | Ayrı depo |

---

## 3. Klasör yapısı

Köşeli parantezde dosyanın sahibi olan paket var (§11). `S0→P1` şu anlama gelir: dosyayı ortak sözleşme adımı (S0) yazar, sonrasında sahipliği P1'e geçer.

```
c:\agrioyun                          origin: harundursunf/agri-oyun (gizli, main)
├─ package.json, package-lock.json   [S0→P1] bütün bağımlılıklar ve bütün betik adları S0'da sabitlenir
├─ tsconfig.json                     [S0→P1] tarayıcı: web/dunya/src/**, ortak/** (DOM; *.test.ts hariç)
├─ tsconfig.node.json                [S0→P1] Node: araclar/**, ortak/**, bütün *.test.ts (allowJs, checkJs yok)
├─ vite.config.ts                    [S0→P1]
├─ server.js                         [S0→P1] dist/'i sunar; ileride /api → sunucu/
├─ README.md, KATKI.md               [S0→P1]   (MIMARI.md ve TASARIM.md ortaktır; değişiklik bütünleştirmede yapılır)
├─ .gitignore, .gitattributes        [S0→P1]
├─ .github/workflows/
│  ├─ dogrula.yml                    [P1] tip + test + sentetik + build
│  └─ karakter.yml, saray.yml        [S0 saplama→P7] Blender, elle tetiklenir (workflow_dispatch)
├─ ortak/                            tarayıcıda ve Node'da çalışan saf TS: three, DOM ve node:* içe aktarmaz
│  ├─ sozlesme.ts                    [S0] veri sözleşmesi (§6.3)
│  ├─ izgara.ts                      [S0] karo adresi, köşe, yön ↔ three dönüşümü
│  ├─ utm.ts                         [S0] WGS84 ↔ UTM 38N (Krüger serisi)
│  ├─ karo-bicimi.ts                 [S0] .karo kodla/çöz (§5.4)
│  ├─ atiflar.ts                     [S0] lisans ve atıf metinleri, birebir (§13)
│  ├─ test/analitik-arazi.ts         [S0] testler için analitik yüzey (rampa, duvar, basamak, tepe, uzak dağ)
│  ├─ test/ornek-bolge.ts            [S0] analitik yüzeye oturan örnek BolgeTanimi
│  └─ kayit/                         [P6] KayitV2, gocEt, birlestir (+ testler)
├─ web/                              Vite kökü (eski public/, git mv ile; geçmiş korunur)
│  ├─ index.html, css/, js/, fonts/  2B prototip: DEĞİŞMEZ
│  ├─ deneme/model.html (+ model.ts) [S0 saplama→P7] model önizleme
│  ├─ test/renderer.html (+ .ts)     [P1] WebGL/WebGPU karşılaştırma ölçümü (yalnız geliştirme sunucusunda)
│  ├─ test/gorsel.html (+ .ts)       [P1] ışık ve atmosfer denemesi, analitik yüzey (yalnız geliştirme sunucusunda)
│  └─ dunya/
│     ├─ index.html, dunya.css       [S0 saplama→P1]
│     └─ src/
│        ├─ ana.ts                   [S0 saplama→P1] modülleri bağlar, kare döngüsü
│        ├─ cekirdek/arayuzler.ts    [S0] çalışma zamanı sözleşmesi (§6.4)
│        ├─ cekirdek/kayanOrijin.ts  [S0]
│        ├─ cekirdek/*               [S0 saplama→P1] dongu, kalite, kareButcesi, testKancasi, adres; [P1] guc, derinlik, olcumYuruyusu, istatistik, README.md (P1 belgesi)
│        ├─ varlik/  gorsel/  ses/   [S0 saplama→P1]
│        ├─ arazi/                   [S0 saplama→P4]
│        ├─ fizik/ oyuncu/ kamera/ girdi/   [S0 saplama→P5]
│        └─ etkilesim/ icerik/ kayit/ arayuz/   [S0 saplama→P6]  (icerik/yerler.json: kaynaklı yer bilgileri)
├─ statik/                           Vite publicDir; dosya adları hash'lenmez
│  ├─ veri/harita.json               2B (web/veri'den taşınır, git'te)
│  ├─ lisanslar/OFL.txt              (taşınır; Vite referanssız dosyayı dist'e kopyalamaz)
│  ├─ basis/                         git dışı; postinstall three'den kopyalar [P1]. r187'de KTX2Loader dönüştürücüyü kendisi paketletiyor (assets/, hash'li); 3B dünya bunu kullanır, bu kopya yalnız yolu elle veren sayfalar için
│  ├─ model/                         git'te: yer-tutucu.* [P5]; oyuncu.*, saray.*, deneme/* [P7]
│  └─ dunya/                         git dışı, üretilir
│     ├─ sentetik/                   [P4] npm run sentetik (analitik yüzeyden)
│     └─ v1/  bolge/ yuks/ [P2]   ortu/ renk/ doku/ gok/ [P3]
├─ araclar/
│  ├─ harita-uret.mjs, veri-ayikla.mjs   mevcut 2B araçları (S0 yalnız çıktı yolunu statik/veri yapar)
│  ├─ veri/agri-ham.json             mevcut
│  ├─ veri/bolgeler.json             [S0→P2] bölge kutuları (§4.3)
│  ├─ veri/duzeltmeler.geojson       [P2]
│  ├─ veri/doku-secimi.json          [P3]
│  ├─ veri/saray-olculer.json        [S0→P7] her ölçü: deger, birim, kaynak, durum, not
│  ├─ veri/veri.test.ts              [S0→P2, P7] iki json dosyasının biçimi ve ızgarayla tutarlılığı
│  ├─ veri/karakterler.json          [P7]
│  ├─ arazi/  (+ kaynaklar.json)     [P2]
│  ├─ yuzey/  (+ kaynaklar.json)     [P3]
│  ├─ sentetik.ts                    [P4]
│  ├─ model/ual-yer-tutucu.ts        [P5]
│  ├─ model/sikistir.ts, denetle.ts, butce.json   [P7]
│  ├─ bulut.mjs                      [P7] KürtçeReels'teki kopyadan, DEPO='harundursunf/agri-oyun'
│  ├─ kopyala-basis.ts               [S0→P1]
│  ├─ yollar.ts                      [S0→P1] araçların ortak yolları; önbellek kökü AGRI_ONBELLEK ortam değişkeninden
│  ├─ dogrula/goruntu.ts, senaryo.ts, tipler.ts, tarayici.ts   [S0→P1]
│  ├─ dogrula/olcum.ts, karsilastir.ts, boyut.ts, butce.json   [P1]
│  ├─ dogrula/senaryolar/cekirdek.ts [P1]
│  ├─ dogrula/taban/*.png            [S0] taşımadan önce alınmış 2B görüntüleri (git'te; Windows)
│  ├─ dogrula/taban/linux/*.png, taban.ts   [P1] Linux/SwiftShader tabanı (CI, uzak koşu) ve platforma göre seçim
│  ├─ dogrula/senaryolar/<paket>.ts  [ilgili paket]
│  ├─ _arastirma/                    [S0] geçici klasörden kurtarılan araştırma betikleri, salt referans
│  └─ onbellek/                      ham indirmeler (git dışı; zaten var)
├─ blender/                          [P7] yalnız Actions'ta çalışır
└─ ciktilar/                         git dışı: ölçüm, rapor, bulut çıktıları
```

**Git'e giren ve girmeyenler:**

| Ne | Git'te mi? | Neden |
|---|---|---|
| Kaynak kod, elle yazılan veri (`araclar/veri/*`), küçük modeller (`statik/model/*`, her biri ≤ 2 MB), 2B taban görüntüleri | Evet | Modeller yalnız bulutta üretilebiliyor. |
| `statik/dunya/**` (üretilen karolar), `statik/basis/`, `araclar/onbellek/`, `ciktilar/`, `dist/` | Hayır | Sabitlenmiş girdilerden yeniden üretilebilir. Her üretimde ikili dosyalar değişir ve depoyu şişirir. |

Yeni bir makinede `npm run arazi && npm run yuzey` ham verileri indirir ve karoları üretir. Yayın zamanı gelince (web sunucusu ya da mobil paket) `statik/dunya/v1/` arşivlenip depoya GitHub Release eki olarak konur; o arşivin sha256 değeri koda yazılır. CI gerçek veriye ihtiyaç duymaz, sentetik veriyle çalışır.

**Scratch'ten kurtarılacak araştırma betikleri.** S0 bunları `araclar/_arastirma/` altına kopyalar. Salt referanstırlar, çalıştırılmazlar:
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\dem-oku.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\karo-utm.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\worldcover-oku.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\s2-pencere.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\threejs-arastirma\araclar\oyun-karakter.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\threejs-arastirma\deneme\goruntu.mjs`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\threejs-arastirma\deneme\sayfa\olcum.html`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\threejs-arastirma\vite-deneme\vite.config.ts`

Referans görüntüler de aynı klasöre kopyalanır:
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\s2-saray-6km.png`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\arazi\s2-agridagi-8km.png`
- `C:\Users\harun\AppData\Local\Temp\claude\s\494793508379\scratchpad\karakter\proxy_karsilastir.png`

### 3.1 Sürümler

Hepsi `npm view` ile doğrulandı ve tam numarayla sabitlenir (`^` yok).

| Paket | Sürüm | Nerede |
|---|---|---|
| three, @types/three | 0.187.0 | tarayıcı |
| @dimforge/rapier3d-compat | 0.21.0 | tarayıcı; ilk kareden sonra dinamik import (1,2 MB br) |
| vite | 8.4.2 | yapı |
| typescript | 7.0.2 | yalnız `tsc` |
| @types/node | kurulumda en son 24.x, tam sabitlenir [doğrulanmadı] | araçlar, testler |
| geotiff | 3.0.5 | araçlar |
| sharp | 0.35.6 | araçlar (WebP/JPG, görüntü farkı) |
| @gltf-transform/core, functions, extensions, cli | 4.5.1 | araçlar, CI |
| meshoptimizer | 1.3.0 | araçlar |
| playwright-core | 1.65.2 | doğrulama; kurulu Edge ile (`channel: 'msedge'`), tarayıcı indirmez |
| proj4 (dev) | 2.23.0 | yalnız `utm.ts` testinde karşılaştırma için |
| Sonra | vite-plugin-pwa 2.0.0, workbox 7.4.1, @capacitor/* 9.1.x | ilk dilimde yok |

**Bilerek eklenmeyenler:**
- nipplejs: dokunmatik çubuk Pointer Events ile yazılır, ~100 satır.
- Vitest: `node --test` yeterli.
- fflate ya da brotli kütüphanesi.
- 3d-tiles-renderer.
- UI çerçevesi.
- typescript-eslint: TS 7'nin JS API'sine bağlı, çalışmayabilir.

### 3.2 TypeScript, Vite, betikler

**Ortak `compilerOptions`:**
- `target: es2023`, `module: esnext`, `moduleResolution: bundler`
- `allowImportingTsExtensions`, `noEmit`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `strict`, `skipLibCheck`

**Kurallar:**
- İçe aktarmalar `.ts` uzantısıyla yazılır, böylece aynı dosya hem `node x.ts` ile hem Vite ile çalışır.
- Node'un tip soyması yalnız silinebilir sözdizimini kabul eder. Bu yüzden enum, namespace ve parametre özelliği yasak; TS 7.0.2 bunu `erasableSyntaxOnly` ile zorlar [ölçüldü].
- `baseUrl` kullanılmaz: TS 7'de kaldırıldı (TS5102). `paths` çalışıyor ama gerek yok.

**İki tsconfig:**
- **`tsconfig.json`:** `lib: [ES2023, DOM, DOM.Iterable]`, `types: ["vite/client"]`. Kapsam `web/dunya/src/**` ve `ortak/**`, `**/*.test.ts` hariç. İşçi dosyaları DOM kütüphanesiyle derlenir ve `const ic = self as unknown as Worker` kalıbını kullanır; ayrı bir webworker tsconfig'i yok.
- **`tsconfig.node.json`:** `types: ["node"]`, `allowJs: true`, `checkJs: false`. Böylece testler 2B'nin `sahneler.js`'ini içe aktarabilir. Kapsam `araclar/**/*.ts`, `ortak/**` ve bütün `*.test.ts`.

**`vite.config.ts`:**
- `root: 'web'`
- `publicDir`: `resolve(import.meta.dirname, 'statik')`
- `base: './'` (Capacitor için)
- `build.outDir`: `resolve(import.meta.dirname, 'dist')`, `emptyOutDir: true`, `target: 'es2022'`
- `worker.format: 'es'`
- `server.proxy: { '/api': 'http://localhost:3000' }`
- **Çok sayfa:** `input` en üst düzeyde (Vite 8.4.2; araştırmada çalıştı). Derlenen üç sayfa: `harita: web/index.html`, `dunya: web/dunya/index.html`, `model: web/deneme/model.html`. Yollar `resolve(import.meta.dirname, ...)` ile mutlak verilir. `web/test/*.html` yalnız geliştirme sunucusunda açılır: `three/webgpu` aynı derlemeye girince ortak three.core parçası WebGPU'nun kullandıklarıyla şişiyor (dunya'nın ilk yüklemesi 58,8 → 102,6 KB gz [ölçüldü]) (P1).
- **Parçalar** (`build.rolldownOptions.output.codeSplitting.groups`, P1): `rapier` (@dimforge, yalnız dinamik), `three-core`, `three` (three.module); öncelik sırasıyla. Hiçbir oyun parçası 500 kB'ı aşmaz; Rapier'in wasm'ı JS'e gömülü olduğu için onun parçası (4,3 MB) bilinen istisnadır: `build.chunkSizeWarningLimit` yalnız onun için 4.600 kB. Bütçe, Rapier dışı parçaların 500 kB sınırı ve Rapier'in ilk yüklemeye girmemesi `araclar/dogrula/boyut.ts`'te denetlenir (bozulursa çıkış 1).
- **İşçi:** `new Worker(new URL('./isci.ts', import.meta.url), { type: 'module' })`.

**`package.json`:**
- `"type": "module"`, `"engines": { "node": ">=24" }`. Capacitor 9 da Node 24 istiyor; makinede 24.13 var.
- Betik adlarının hepsini S0 tanımlar; paketler `package.json`'a dokunmaz:

| Betik | Komut |
|---|---|
| `dev` | `vite` |
| `dev:ag` | `vite --host` (telefonla aynı ağdan) |
| `build` | `vite build` |
| `start` | `node server.js` |
| `tip` | `tsc -p tsconfig.json && tsc -p tsconfig.node.json` |
| `test` | `node --test "ortak/**/*.test.ts" "araclar/*.test.ts" "araclar/!(onbellek|_arastirma)/**/*.test.ts" "web/dunya/**/*.test.ts"`. `araclar/onbellek/**` (indirilmiş, güvenilmez veri) ve `araclar/_arastirma/**` çalıştırılmaz [P1] |
| `postinstall` | `node araclar/kopyala-basis.ts` |
| `harita` | `node araclar/harita-uret.mjs` |
| `arazi`, `denetle:arazi` | `node araclar/arazi/uret.ts`, `node araclar/arazi/denetle.ts` |
| `yuzey`, `denetle:yuzey` | `node araclar/yuzey/uret.ts`, `node araclar/yuzey/denetle.ts` |
| `sentetik` | `node araclar/sentetik.ts` |
| `goruntu`, `senaryo`, `olcum`, `boyut` | `node araclar/dogrula/{goruntu,senaryo,olcum,boyut}.ts` (`boyut` P1 ekledi) |
| `model:yer-tutucu` | `node araclar/model/ual-yer-tutucu.ts` |
| `model:sikistir`, `model:denetle` | `node araclar/model/{sikistir,denetle}.ts` |
| `bulut` | `node araclar/bulut.mjs` |

**`server.js`:**
- Kök `dist/` olur.
- MIME listesine eklenecekler: `.wasm` (application/wasm), `.glb` (model/gltf-binary), `.ktx2` (image/ktx2), `.hdr` ve `.karo` (application/octet-stream).
- Önbellek: `assets/*` (hash'li) ve `dunya/v*/` için `Cache-Control: public, max-age=31536000, immutable`; HTML için `no-cache`.
- `/api/*` → 404 (backend gelene kadar).

---

## 4. Koordinat ve dünya modeli

### 4.1 Çerçeveler

| Çerçeve | Tanım | Kullanan | Tür |
|---|---|---|---|
| WGS84 | enlem/boylam | OSM, DEM, 2B harita | float64 |
| **UTM 38N** (EPSG:32638) | e, n metre; h DEM yüksekliği (m) | kalıcı her şey: veri dosyaları, kayıt, tetik, ileride ağ | float64 |
| **Yerel (sahne)** | `x = e − E0`, `y = h − H0`, `z = −(n − N0)` | three.js, Rapier | float32, orijinin ±1 km çevresi |

- **Kapsam:** Ağrı'nın tamamı UTM 38N diliminde (42–48 D). Ölçek katsayısı 0,999624–1,000274 arasında, yani oyunda 1 m = 1 m [araştırma].
- **Eksenler:** +x doğu, +y yukarı, +z güney; kuzey −z yönünde.
- **Yön (`yon`):** ızgara kuzeyinden saat yönünde, radyan. glTF modelleri +z'ye baktığı için `rotation.y = π − yon`. Bu dönüşüm yalnız `ortak/izgara.ts`'te durur; paketler formülü kendileri yazmaz.
- **Izgara yakınsaması:** sarayda ızgara kuzeyi ile coğrafi kuzey arasındaki açı ≈ −0,55° [hesap: (λ − 45°)·sin φ]. Güneş azimutu ve pusula bu açıyla düzeltilir.
- **İzdüşüm:** yalnız `ortak/utm.ts` yapar: elle yazılmış Krüger serisi (n⁶'ya kadar). proj4 ile farkı 1,87e-9 m [ölçüldü]. proj4 tarayıcı paketine girmez.
- **Yasak:** `Object3D.position`'a UTM değeri yazmak. Geometri köşeleri her zaman kendi düğüm ya da model kökenine göre küçük sayılardır.

### 4.2 Küresel karo ızgarası

Bütün ili ve ufku tek bir dörtlü ağaç kapsar:
- güneybatı köşe **E 236.000 / N 4.250.000**,
- kök kenarı **245.760 m** (= 256 × 960 m),
- `kenar(z) = 245.760 / 2^z`.

**Veri karosu:** 256 hücre. 257 paylaşılan kenarlı örnek ve her yanda 1 önlük ile toplam 259 × 259 örnek. Veri aralığı `kenar(z) / 256`.

**Çizim düğümü:** z seviyesindeki düğüm aynı karo alanını `dugumHucre` (32 ya da 64) hücreyle çizer.

| z | Karo kenarı | Veri aralığı | Düğüm köşe aralığı (64 hücre) | Kullanım |
|---|---|---|---|---|
| 3 | 30,72 km | 120 m | 480 m | ufuk halkası, LOD kökleri |
| 4 | 15,36 km | 60 m | 240 m | yakın kutu |
| **5** | **7,68 km** | **30 m** | 120 m | **veri z'si** (DEM'in doğal çözünürlüğü) |
| 6–8 | 3,84 km / 1,92 km / 960 m | 15 / 7,5 / 3,75 m | 60 / 30 / 15 m | **yalnız düzeltme olan yerlerde** (saray platformu, saray yolu) |
| 9–10 | 480 / 240 m | — (veri yok) | 7,5 / 3,75 m | oyuncunun çevresi; z=5'ten bikübik büyütme |

- **İlin kapsanması:** İl kutusu (UTM'de E 264.132–456.222, N 4.309.131–4.431.559 [ölçüldü]) ızgaranın içinde kalır. Paylar: batıda 28 km, doğuda 25,5 km, güneyde 59 km, kuzeyde 64 km [hesap].
- **Örnek z=5 karoları:** saray (24,16), Doğubayazıt (24,16), Ağrı Dağı zirvesi (26,18), Küçük Ağrı (27,18), Meteor Çukuru (27,14), Tendürek (21,13) [hesap].

### 4.3 İlk bölge: `dogubayazit`

Değerler `araclar/veri/bolgeler.json`'da; S0 aşağıdaki gibi yazar.

| Ne | Değer | Not |
|---|---|---|
| Oynanabilir alan | E 417.000–429.000, N 4.371.000–4.383.000 (12 × 12 km) | Kasaba merkezi (E 420.898 / N 4.378.034) ve saray (E 425.142 / N 4.374.888) içinde. Kesin çokgen P2'de. |
| Yakın kutu (z=4 ve z=5 verisi) | z=4 karoları x 10–15, y 6–10 → E 389.600–481.760, N 4.342.160–4.418.960 (92,2 × 76,8 km) | Enlem 39,22–39,92, boylam 43,71–44,79; tamamen N39E043 + N39E044 içinde [hesap, proj4] |
| Ufuk kutusu (z=3 verisi, LOD kökleri) | z=3 karoları x 4–7, y 2–5 → E 358.880–481.760, N 4.311.440–4.434.320 (122,9 km kare, 16 kök) | Saraydan kenarlara 56–66 km, sis örter. Ek DEM: N38E043, N38E044, N40E043, N40E044 (OpenTopography'de var, HEAD 200 [ölçüldü]). |
| Orijin | saray: E 425.142, N 4.374.888, H = platform yüksekliği | |
| Başlangıç | saray yolu üzerinde, saraya ≈ 600 m | oyun kararı (§15-7) |
| Gerçek uzaklıklar | saray → Ağrı Dağı zirvesi 24,84 km, ızgara azimutu 36,3°; Doğubayazıt → zirve 25,4 km, azimut 48,3° | [hesap] |

**Ufuk kutusu neden var?** Yakın kutunun güney kenarı saraya yalnız 32,7 km uzakta. Sis bu mesafeyi örtecek kadar yoğun olursa, 25 km'deki Ağrı Dağı da pusun içinde kaybolur (exp² sis için: kenar %90 örtülürse dağ yalnız %27 görünür [hesap]). 120 m'lik ufuk halkası bu sorunu çözer.

**Görünürlük doğrulanmadı.** Ağrı Dağı'nın sarayın önünden ya da başlangıç noktasından görünüp görünmediği **[doğrulanmadı]**; arkadaki sırtlar örtebilir. P4 bunu ufuk açısı hesabıyla raporlar. Görünmüyorsa başlangıç noktası kullanıcıyla yeniden seçilir.

### 4.4 Kayan orijin (`web/dunya/src/cekirdek/kayanOrijin.ts`, S0)

- **Eşik:** Oyuncu orijinden yatayda **1.000 m** ya da düşeyde 1.000 m uzaklaşınca orijin kayar.
  - Ölçülen piksel farkları: 5 km'de %0,37, 20 km'de %1,85 [ölçüldü]. Araştırma 2 km önermişti; 1 km daha temkinli ve maliyeti ihmal edilebilir.
  - Yükseklik de kaydırılır (`H0`): saray 1.937 m'de, zirve 5.118 m'de. Mutlak h kullanılsaydı sahne y'si bu kadar büyük kalırdı.
- **Yeni orijin:** oyuncunun UTM konumunun 1 m'ye yuvarlanmış hâli.
- **Ne zaman:** sabit adımlardan sonra, çizimden önce.
- **Nasıl:** Dinleyiciler fark vektörüyle sırayla kaydırılır: arazi düğümleri, yapılar, oyuncu, kamera, Rapier gövdeleri. Rapier'de toplu kaydırma yok; her gövdeye `setTranslation` uygulanır.
  - Dünya nesneleri sahne kökünün doğrudan çocuklarıdır. Ortak bir üst grup kaydırılmaz, çünkü büyük öteleme yine matrise girer ve sorun geri gelir.
- **Doku kayması:** Detay dokusu UV'si dünya XZ'sinden gelir. Malzemeye her doku ölçeği için `(E0 mod ölçek, N0 mod ölçek)` uniform olarak verilir. Bu değer CPU'da float64 ile hesaplanır; böylece orijin kayınca doku zıplamaz.
- **Kalıcı veri:** Kayıt, tetik ve ağ verisi hep UTM float64'tür. Yerel koordinat hiçbir yere kalıcı yazılmaz.

### 4.5 Derinlik tamponu

near 0,2–0,3 m, far 70 km ise oran 3,5 × 10⁵ olur. Bu makinede varsayılan tampon 24 bit tamsayı (DEPTH_BITS=24 [ölçüldü]). 25 km'de derinlik adımı yaklaşık 124 m, 50 km'de 500 m [hesap: d² / (near · 2²⁴)]. Sonuç: uzak sırtlar birbirinin içinden geçip titreyebilir.

**Ters Z neden tek başına yetmez?** three r187'de `reversedDepthBuffer: true` yalnız `state.buffers.depth.setReversed(true)` yapar; varsayılan 24 bit tampon değişmez. Tamsayı tamponda ters Z'nin adımı da `d² / (near · 2²⁴)` çıkar, yani **kazanç yok**. Kazanç yalnız float32 derinlikte olur.

**`cekirdek/derinlik.ts` (P1) üç kip sunar:**
1. **`ters-f32`:** Sahne, `DepthTexture(FloatType)` derinlikli bir `WebGLRenderTarget`'a ters Z ile çizilir; sonra çıkış geçişi (ton eşleme + sRGB) ekrana yazar. EXT_clip_control gerekir; bu makinede var [ölçüldü].
2. **`log`:** `logarithmicDepthBuffer: true`. Fragman derinliği yazdığı için erken Z testini kapatır; mobilde dolum maliyeti var.
3. **`standart`:** near 0,5 m. Yalnız ölçüm karşılaştırması için.

**Varsayılan:** EXT_clip_control varsa `ters-f32`, yoksa `log`. Seçilen kip ölçüm çıktısına yazılır.

Float derinlik hedefinin three r187'de ters Z ile çalıştığı P1'in derinlik testiyle doğrulandı **[ölçüldü]**: 25 km'de 20 m aralıklı iki düzlemde öndekinin rengi `ters-f32` ve `log`'da piksellerin %100'ünde, `standart`'ta (near 0,5 m) %0'ında görünüyor (`npm run senaryo -- cekirdek`).

**Çizim hattı (P1):** Float renk hedefi varsa üç kip de sahneyi HalfFloat bir hedefe (orta ve yüksekte 4 örnek MSAA) çizer; çıkış geçişi ton eşleme + sRGB + titreşim uygular. three sisi ton eşlemeden sonra uyguladığı için ekrana doğrudan çizimde sis rengi ekran uzayında kalıyordu; hedefe çizimde sis ve ışık aynı doğrusal HDR uzayında karışır, görünüm kipten bağımsızdır. Ekran tuvali bu durumda derinliksiz ve MSAA'sız açılır. Float renk hedefi yoksa sahne ekrana doğrudan çizilir ve kip `log` olur.

### 4.6 "Küçültülmüş Ağrı": üç seçenek

| | (a) Ayrı 1:1 bölgeler | (b) Kesintisiz tek dünya | (c) Karma |
|---|---|---|---|
| Gerçeğe sadakat | tam | 1:1'de tam; küçültülürse eğim, mesafe ve siluet bozulur | tam |
| İçerik ve veri yükü | bölge başına küçük | çok büyük (11.376 km²) | büyüyerek artar |
| Mobil bellek | bölge değişince sayfa yenilenir, bellek sıfırlanır | sürekli akış | bölge içinde akış |
| Geçiş | menü ya da harita | yürüyerek | ikisi birden |

**Mimari karar:** Coğrafya asla ölçeklenmez; parçalar kesilip yan yana da konmaz. Bölge şu dört şeyden oluşur ve hepsi aynı küresel ızgarada tanımlanır:
- oynanabilir çokgen,
- veri kutuları,
- içerik (tetik, yapı),
- başlangıç noktası.

Buna göre:
- (a) = birkaç bölge,
- (b) = tek bölge, çokgeni ilin sınırı,
- (c) = komşu bölgelerin birleşmesi.

Örneğin Doğubayazıt, Ağrı Dağı eteği ve Meteor Çukuru'nun üçü de zaten aynı yakın kutuda. Bir seçenekten diğerine geçmek veri biçimini ve çalışma zamanını değiştirmez; yalnız `bolge/*.json` değişir.

**İlk dilim için (a): tek bölge `dogubayazit`.** Bölgeler arası geçişin nasıl olacağı (2B harita mı, menü mü, yolculuk mu) 2B kararına bağlı (§15-1).

**Sonraki bölge adayları:**

| Bölge | Merkez | Not |
|---|---|---|
| Ağrı Dağı eteği | zirve 39,701944 K / 44,298333 D (Wikidata) | yakın kutuda. Kuzey yamaçlar Iğdır'da olabilir [doğrulanmadı]. |
| Meteor Çukuru | 39,420705 K / 44,402006 D | yakın kutuda; Doğubayazıt'la birleşebilir |
| Diyadin kaplıcaları | 39,493047 K / 43,650085 D | N39E043 |
| Merkez + Murat Nehri | Ağrı merkez, UTM E 332.905 / N 4.398.401 | N39E043; Murat Nehri OSM'de var |

---

## 5. Veri boru hattı ve karo biçimi

### 5.1 İlkeler

- **Kaynak listesi:** Her boru hattının girdileri kendi `kaynaklar.json` dosyasındadır (`araclar/arazi/`, `araclar/yuzey/`): URL, sha256, bayt, lisans. Kodda URL sabit yazılmaz; AWS'nin N39E044 için 404 vermesi bu yüzden önemli.
- **Tekrar üretilebilirlik:** Ham dosyalar `araclar/onbellek/` altına iner. Araçlar idempotenttir; aynı girdiden aynı sha256'lı çıktı üretir (aynı Node/zlib sürümünde).
- **Üretim kaydı:** Her katmanın `liste.json`'una şunlar yazılır: tarih, araç, git sha, girdilerin sha256'sı, parametreler.
- **Bellek:** Tepe bellek ≤ 1,5 GB. GeoTIFF'ler pencereyle okunur. WorldCover karosunun tamamı 1,3 GB tutar; tamamı asla okunmaz.
- **Güvenlik:** İndirilen dosyalar güvenilmez veridir. Yalnız ayrıştırılır; içlerinden hiçbir şey çalıştırılmaz.

### 5.2 Kaynaklar

| Katman | Kaynak | Not |
|---|---|---|
| Yükseklik | OpenTopography COP30 (GLO-30 DGED 2023_1): `https://opentopography.s3.sdsc.edu/raster/COP30/COP30_hh/Copernicus_DSM_10_N{EE}_00_E{BBB}_00_DEM.tif` | İlk bölge için 6 karo: N39E043, N39E044 (yakın kutu) ve N38E043, N38E044, N40E043, N40E044 (ufuk). Bu yol hiçbir belgede yazmıyor; listelenerek bulundu. Türkiye karolarında AWS ile birebir aynı değerler [ölçüldü]. |
| Örtü | ESA WorldCover 2021 v200, N39E042 karosu (yerelde var) | Yalnız yakın kutu |
| Renk | ESA WorldCover S2 RGBNIR 2021 kompoziti, 1° karolar, HTTP aralık isteğiyle pencere pencere okunur | 6 karonun hepsi var (HEAD 200 [ölçüldü]). Uzak seviyeler COG overview'larından okunur. |
| OSM | `araclar/onbellek/osm/dogubayazit-8km.json` (anlık görüntü 2026-12-10T13:46Z) | Saray relation 1382693, giriş node 14122206741, "İshak Paşa Sarayı yolu" |
| Detay ve gök | Poly Haven API (CC0) | Dosyalar kendi sunucumuzda barındırılır, canlı API çağrılmaz. Bu yüzden API'nin atıf şartı devreye girmez. |

EOX s2cloudless kullanılmaz: 2018 ve sonrası NC lisanslı; 2016–2017 katmanları eski ve oran sınırlı bir demo servisten geliyor.

### 5.3 Yükseklik (P2, `npm run arazi`)

1. **indir:** Eksik DEM karolarını indirir ve sha256'yı doğrular.
2. **dem-oku:** geotiff 3.0.5 ile pencereyle okur.
   - **PixelIsPoint:** Köken sol üst pikselin **merkezidir**. geotiff.js bunu düzeltmez; unutulursa her şey 15 m kayar. Bu hata araştırmada yaşandı; birim testi var.
   - Kaynaklar farklı boyutta: OpenTopography karoları 3601², AWS karoları 3600².
   - 0 ve NaN değerleri denetlenir.
3. **ana raster:** Ufuk kutusunu kaplayan 30 m'lik UTM ızgarası kurulur: 4.097² örnek, Float32 ≈ 67 MB. Her örnek için ters Krüger dönüşümü yapılır ve DEM'den bikübik örnek alınır.
4. **ölç (ilk dilimde yalnız rapor):** Copernicus bir yüzey modeli (DSM); binalar ve ağaçlar da yükseklikte görünür. WorldCover 50 (yapılaşmış) piksellerinde DSM çevresiyle karşılaştırılır ve kabarıklık raporlanır. 2 m'yi aşarsa sonraki dilimde morfolojik açma önerilir.
5. **düzelt** (`araclar/veri/duzeltmeler.geojson`; her öğede `kaynak` ve `durum` zorunlu):
   - **Saray platformu:**
     - Taban `saray-olculer.json`'dan gelir: 115,0 × 50,0 m (TDV İA, Eyice; Yıldırım 2011; Kültür Portalı).
     - Merkez ve uzun eksen yönü OSM relation 1382693'ten alınır. Bu yön (en küçük dikdörtgende ≈65°) ile kaynaklardaki "doğu–batı" ifadesi karşılaştırılıp rapora yazılır.
     - Yükseklik: sarayın 40–100 m dışındaki halkanın DSM medyanı. `durum: tahmin`.
     - Kenarlarda 15 m'lik yumuşak geçiş.
   - **Saray yolu:**
     - OSM'deki "İshak Paşa Sarayı yolu" (ref 04-28): yatak 8 m genişliğinde [tahmin; OSM'de width yok].
     - Enine eğim sıfırlanır, boyuna eğim yumuşatılır.
     - `bridge=yes` parçaları atlanır.
     - Yol yatağı P2'nin ikinci kilometre taşıdır.
6. **piramit:**
   - z=5: yakın kutu.
   - z=4: z=5'ten [1 2 1] süzgeç ve yarıya indirme; yakın kutu.
   - z=3: ana rasterden aynı yolla; ufuk kutusu.
   - z=6–8: yalnız düzeltmenin değdiği karolar. z=5'ten bikübik büyütme, ardından düzeltme.
   - Her karonun başlığına `hMin`, `hMax` ve `hata` yazılır. `hata`, o seviyenin bilineer yüzeyinin z=5'ten en büyük sapmasıdır (m).
7. **bölge:** `bolgeler.json` ve OSM'den `statik/dunya/v1/bolge/dogubayazit.json` üretilir (`BolgeTanimi`). İçeriği:
   - oynanabilir çokgen, orijin, başlangıç,
   - tetik: OSM node 14122206741, 12 m yarıçap. 500 m doğuda ikinci bir `entrance=main` daha var; saraya en yakın olan seçilir.
   - saray yerleşimi (`YapiYerlesimi`),
   - test kameraları ve ölçüm yolu,
   - `duzeltmeler`.
8. **denetle** (`npm run denetle:arazi`): §10.3.

### 5.4 `.karo` biçimi (yükseklik ve örtü; v1, little-endian)

Dosyanın tamamı (başlık ve yük birlikte) **gzip** ile sıkıştırılır.

**Okuma kuralı:**
1. İlk iki bayt `1f 8b` ise işçi `DecompressionStream('gzip')` ile açar. Değilse açma adımı atlanır: barındırıcı `Content-Encoding` ile zaten açmış olabilir.
2. Sonra `AGK1` sihirli sözcüğü denetlenir.

**Başlık:**

| Bayt | Tür | Alan |
|---|---|---|
| 0 | 4 bayt | sihir `AGK1` |
| 4 | u8 | sürüm = 1 |
| 5 | u8 | katman: 1 = yuks, 2 = ortu |
| 6 | u8 | z |
| 7 | u8 | bayrak: bit0 düzeltme içerir, bit1–3 kaynak kodu |
| 8 | u32 | x |
| 12 | u32 | y |
| 16 | u16 | n = 259 |
| 18 | u8 | kanal: yuks 1, ortu 4 |
| 19 | u8 | kodlama: 0 ham, 1 satır deltası (yalnız yuks) |
| 20 | f32 | ölçek (yuks 0,1) |
| 24 | f32 | ofset (0) |
| 28 | f32 | hMin |
| 32 | f32 | hMax |
| 36 | f32 | hata |
| 40 | u32 | yük bayt sayısı (çözülmüş) |
| 44 | u32 | CRC32 (yük) |
| 48… | | yük |

**Örnek düzeni:**
- `veri[(i + j·n)·kanal + k]`; i batıdan doğuya, j güneyden kuzeye artar.
- Örnek (i, j) şu noktadadır:
  - `E = kokE + x·kenar + (i − 1)·aralık`
  - `N = kokN + y·kenar + (j − 1)·aralık`
- Komşu karoların ortak örnekleri aynı ana rasterden geldiği için birebir eşittir.

**Yükseklik (`yuks`):**
- u16, `h = ham × 0,1` m. Aralık 0–6.553,5 m; Ağrı'da en düşük ≈780 m, en yüksek 5.118,7 m (GLO-30).
- Kodlama 1: her satırda `v'[0] = v[0]`, `v'[i] = (v[i] − v[i−1]) mod 2¹⁶`.
- Neden uint16: half-float 1.600–2.000 m'de 1 m, 5.137 m'de 4 m'lik basamak yapar; 16 bit PNG de tarayıcı tuvalinde 8 bite iner [araştırma].
- z=5 karosu ham 134 KB; sıkıştırılınca 40–70 KB [tahmin].

**Örtü (`ortu`):**
- u8 × 4, her örnekte kanalların toplamı 255.
  - R = otlak (30) + çalılık (20) + otsu sulak alan (90) + ağaç (10; ≈%0,5)
  - G = çıplak/seyrek (60) + yosun/liken (100) + kar ve buz (70) + su (80; %0,01)
  - B = tarla (40)
  - A = yapılaşmış (50) + yol maskesi
- 10 m'lik sınıflardan hücre başına oran hesaplanır, ardından σ = 1 örnek Gauss yumuşatma uygulanır.
- Seviyeler: z=5 yakın kutu, z=6 oynanabilir alan + 2 km, z=7–8 yalnız saray yolu boyunca (yol boyası).
- **Neden WebP değil:** WebP'nin alfa kanalı veri taşırsa tuvalden okuma ön çarpma (premultiply) yapar ve RGB değerleri bozulur.

**Kar:** Kar kanal değil, bir kuraldır (§5.5).

### 5.5 Yüzey (P3, `npm run yuzey`)

1. **Renk karoları:**
   - Ton eşleme tek ve küreseldir; parametreleri bir kez seçilip `renk/liste.json`'a yazılır. Karo başına ayrı eşleme yapılsaydı karolar arasında dikiş çıkardı.
   - Bant sırası (R, G, B, NIR) ve ×10.000 ölçeği belgeden değil gözlemden çıkarıldı. Ton eşleme, referans görüntü `araclar/_arastirma/s2-saray-6km.png` ile görsel olarak ayarlanır.
   - **Dağ düzeltmesi:** Yıllık medyan dağda mevsimlik karı ve bloklu dikişleri içerir [araştırma]. S2 değeri beyaza doyan ama WorldCover'ın çıplak (60) dediği piksellere, aynı yamacın kardan arınmış alt bandındaki 60 sınıfı piksellerin medyan rengi verilir. Düzeltme `liste.json`'da belgelenir.
   - **Biçim:** 512 × 512 WebP. Yalnız RGB, alfa yok. Her yanda 2 piksel önlük; iç 508 piksel karoyu kaplar.
   - **Seviyeler:**

     | z | Kapsam | Çözünürlük |
     |---|---|---|
     | 3 | ufuk kutusu | ~60 m/px, COG overview'larından |
     | 4 | yakın kutu | 30 m/px |
     | 5 | oynanabilir alan + 8 km | 15 m/px |
2. **Örtü karoları:** §5.4'teki biçimde.
3. **Kar kuralı:**
   - Gölgelendirici şu kuralı uygular: `h > altSinir + bakı düzeltmesi` ve eğim < `enDikEgim`, sınırda `gecis` kadar yumuşak geçiş.
   - Eşikler araçla, zirvenin 8 × 8 km çevresindeki WorldCover 70 maskesine en iyi uyacak biçimde seçilir. `ortu/liste.json` içinde `uretim.parametre.kar` (`KarKurali`) olarak yazılır.
   - Kalibrasyonun kesişim/birleşim oranı (IoU) rapora yazılır.
4. **Detay dokuları** (`araclar/veri/doku-secimi.json`):
   - Poly Haven API'den 1k ve 2k JPG indirilir: `diff`, `nor_gl`, `arm`. 512'lik sürümü sharp üretir.
   - Fiziksel ölçü API'nin `dimensions` alanından (mm) okunur.
   - İlk takım (6 katman):

     | # | Katman | Doku | Dayanak |
     |---|---|---|---|
     | 0 | otlak | `withered_grass` (yaz kuruluğu) | SERKA: "yüksek plato stepleri görünümündeki bozkırlar"; MGM: ağustos yağışı 12,7 mm |
     | 1 | çıplak/seyrek | `dry_ground_rocks` | |
     | 2 | tarla | `farm_soil` | |
     | 3 | yapılaşmış/yol | `asphalt_02` | |
     | 4 | kaya (eğimle) | `rock_boulder_dry` | Sarayın oturduğu kayalık açık renkli kireçtaşı (Yıldırım 2011) |
     | 5 | kar | `snow_02` | |
   - Ağrı Dağı'nın volkanik yamaçları için `dark_rock` ikinci dilimde, bir "kaya bölgesi" çokgeniyle gelir.
5. **Gök:**
   - Poly Haven `qwantani_noon_puresky`, 1k ve 2k `.hdr` (1–5 MB).
   - Güneş yönü (azimut, yükseklik) HDRI'nin en parlak pikselinden çıkarılır ve `gok/gok.json`'a yazılır.
   - HDRI'ler Güney Afrika ve Alpler'de çekildi; Ağrı'ya ait değil. Pus ve sis rengi elle ayarlanır.

**Mevsim:** Varsayılan yaz (§15-6).

### 5.6 Dosya düzeni ve boyutlar

```
statik/dunya/v1/
  bolge/dogubayazit.json
  yuks/liste.json    yuks/{z}/{x}/{y}.karo
  ortu/liste.json    ortu/{z}/{x}/{y}.karo
  renk/liste.json    renk/{z}/{x}/{y}.webp
  doku/doku.json     doku/{512,1k,2k}/{katman}_{diff,nor,arm}.jpg     (sonra .ktx2 dizileri)
  gok/gok.json       gok/qwantani_noon_puresky_{1k,2k}.hdr
statik/dunya/sentetik/   aynı düzen (analitik yüzeyden; testler ve CI için)
```

Tahmini boyutlar [tahmin; P2 ve P3 ölçüp raporlar]:

| Ne | Diskte |
|---|---|
| Yükseklik (z=3: 16 karo, z=4: 30, z=5: 120, z=6–8: birkaç) | 7–10 MB |
| Renk | 6–10 MB |
| Örtü | 2–4 MB |
| Detay takımı (512 + 1k + 2k) | ~60 MB |
| HDRI | ~6 MB |

Bir oturumda inen veri hedefi ≤ 25 MB (§9).

---

## 6. Çalışma zamanı modülleri ve arayüzleri

### 6.1 Modüller

| Modül | Paket | Sorumluluk |
|---|---|---|
| `ana.ts`, `cekirdek/` | P1 (S0: `arayuzler.ts`, `kayanOrijin.ts`) | çizici, derinlik kipi, sabit adımlı döngü, duraklatma, kalite kademesi, kare bütçeli iş kuyruğu, güç politikası, test kancası |
| `varlik/` | P1 | GLTF + Meshopt + KTX2 + HDR yükleyici; her URL bir kez yüklenir |
| `gorsel/` | P1 | HDRI → PMREM, arka plan, SunLight, sis, ton eşleme, çıkış geçişi |
| `ses/` | P1 | yalnız arayüz ve sessiz gerçekleme |
| `arazi/` | P4 | LOD, karo akışı, işçi (çözme + düğüm ağı + çarpışma parçası), doku havuzları, arazi malzemesi, `yukseklik()` |
| `fizik/`, `oyuncu/`, `kamera/`, `girdi/` | P5 | Rapier, yükseklik alanları, KCC, karakter ve animasyon, takip kamerası, klavye/fare/dokunmatik |
| `etkilesim/`, `icerik/`, `kayit/`, `arayuz/` | P6 | tetik, yer bilgisi paneli, oynanabilir sınır, yapı yerleştirme, kayıt servisi, HUD ve künye |

### 6.2 Kare döngüsü (`ana.ts`)

```
her RAF (çizim duraklatılmamışsa):
  dt = min(gerçekDt, 0,1); biriken += dt
  while biriken ≥ 1/60 ve adım < 5:
      g = girdi.oku(); oyuncu.sabitAdim(1/60, g, kamera.yatayYon); fizik.adim(1/60); biriken −= 1/60
  orijin.gerekirseKaydir(oyuncu.nesne.position)
  oyuncu.kare(dt, biriken·60); kamera.guncelle(oyuncu.nesne.position, g, dt)
  etkilesim.guncelle(oyuncu.konum, g)
  arazi.oyuncuKonumu(oyuncu.konum); arazi.guncelle(kamera.kamera)
  gorsel.guncelle(kamera.kamera)
  kuyruk.calistir(kademe.yuklemeButcesiMs)   // geometri kurma, initTexture, yükseklik alanı ekleme
  gorsel.ciz(sahne, kamera.kamera)          // derinlik kipine göre hedef + çıkış geçişi
  test?.kaydet(...)
```

**Duraklama nedenleri** (`dongu.duraklat(neden)`): `gizli` (`visibilitychange`), `menu`. Herhangi biri etkinse çizim tamamen durur; son kare ekranda kalır. Yer bilgisi paneli açıkken çizim sürer, yalnız oyuncu girdisi kapanır.

**Seyreltme:** 10 s girdi ve hareket olmazsa kare hızı 15 fps'e iner.

**Bellek:** Döngü içinde bellek ayrılmaz; vektörler yeniden kullanılır. Çöp toplama takılma yapar.

### 6.3 Veri sözleşmesi: `ortak/sozlesme.ts` (S0)

```ts
/** UTM 38K (EPSG:32638, WGS84), metre, float64. h: DEM yüksekliği (m). */
export interface UtmNokta { e: number; n: number; h: number }

export const IZGARA = {
  kokE: 236_000, kokN: 4_250_000, kokBoyut: 245_760,   // kenar(z) = kokBoyut / 2^z
  hucre: 256, onluk: 1,                                // karo: 257 + 2 önlük = 259 örnek
  veriZ: 5, enDerinVeriZ: 8, enDerinCizimZ: 10,
} as const;
export interface KaroAdresi { z: number; x: number; y: number }   // x doğuya, y kuzeye
export type KaroKatmani = 'yuks' | 'ortu' | 'renk';

export interface Karo {                                // çözülmüş .karo
  katman: 'yuks' | 'ortu'; adres: KaroAdresi; n: number; kanal: 1 | 4;
  olcek: number; ofset: number;                        // değer = ofset + ham·olcek
  hMin: number; hMax: number; hata: number; bayrak: number;
  veri: Uint16Array | Uint8Array;                      // [(i + j·n)·kanal + k]
}
export interface Uretim {
  tarih: string; arac: string; gitSha: string;
  girdiler: { url: string; sha256: string; lisans: string }[];
  parametre?: Record<string, unknown>;
}
export interface KatmanListesi { katman: KaroKatmani; surum: 1; karolar: Record<string, [number, number][]>; uretim: Uretim }
export interface KarKurali { altSinirM: number; kuzeyFarkM: number; enDikEgimDerece: number; gecisM: number }

export interface TetikTanimi {
  id: string; tur: 'yer'; yer: string;                 // web/dunya/src/icerik/yerler.json anahtarı
  alan: { tur: 'daire'; e: number; n: number; yaricap: number }
      | { tur: 'poligon'; noktalar: [number, number][] };
  istem: string; kaynak: string;                       // kaynak: 'osm:node/14122206741'
}
/** Kısa yer bilgisi. Her bilgi satırının kaynağı zorunlu; kaynaklar arasında çelişen bilgi yazılmaz. */
export interface YerBilgisiTanimi {
  id: string; ad: string;
  bilgiler: { metin: string; kaynak: string; kaynakAdi: string }[];   // 2–4 satır
}
export const TETIK_CIKIS_ORANI = 1.2;                  // çıkış yarıçapı girişten %20 büyük (titreme önleme)

export interface YapiYerlesimi {
  id: string; model: string; konum: UtmNokta; yon: number;
  taban: { en: number; boy: number };                  // GLB yokken geliştirmede tel kafes kutu
  olcuKaynagi: string; durum: 'dogrulandi' | 'tahmin' | 'taslak';
}
export interface Duzeltme { id: string; aciklama: string; kaynak: string; durum: 'dogrulandi' | 'tahmin' }

export interface BolgeTanimi {
  surum: 1; id: string; ad: string; ilce: string;
  kokler: KaroAdresi[];                                // LOD kökleri (dogubayazit: 16 adet z=3)
  oynanabilir: [e: number, n: number][];
  orijin: UtmNokta; baslangic: UtmNokta & { yon: number }; gorusYaricapi: number;
  tetikler: TetikTanimi[]; yapilar: YapiYerlesimi[];
  testKameralari: Record<string, { konum: UtmNokta; hedef: UtmNokta }>;
  olcumYolu: UtmNokta[]; duzeltmeler: Duzeltme[]; uretim: Uretim;
}

/** Arazi → fizik. Köşeleri, aynı z=10 çizim düğümünün köşeleriyle birebir aynıdır. */
export interface CarpismaParcasi {
  anahtar: string;                                     // '10/x/y'
  koseE: number; koseN: number; aralik: number;        // güneybatı köşe (UTM), örnek aralığı
  n: number;                                           // dugumHucre + 1 → 33 ya da 65
  tabanH: number;                                      // float64
  yukseklik: Float32Array;                             // n·n, tabanH'ye göre, [i + j·n]
}
/** Çizim, fizik ve yukseklik(): her hücre güneybatı → kuzeydoğu köşegeniyle iki üçgene bölünür. */
export const HUCRE_KOSEGENI = 'GB-KD' as const;

export type KademeAdi = 'dusuk' | 'orta' | 'yuksek';
export interface KaliteKademesi {
  ad: KademeAdi; pikselOrani: number; dinamikCozunurluk: boolean; kareSiniri: 0 | 30 | 60;
  dugumHucre: 32 | 64; lodKatsayisi: number; gorusM: number;
  golge: 'leke' | 'gunes'; golgeBoyutu: 1024 | 2048;
  detayBoyu: 512 | 1024 | 2048; detayHaritalar: 'diff' | 'diff+nor' | 'diff+nor+arm';
  renkHavuzu: number; renkBoyu: 256 | 512; ortuHavuzu: number;
  karoBellekMB: number; gpuDokuMB: number; yuklemeButcesiMs: number;
  cizimCagrisiTavan: number; araziCagriTavan: number; ucgenTavan: number; cpuP95Ms: number;
}
export const KADEMELER: Record<KademeAdi, KaliteKademesi>;   // değerler §9 tablosundan

export interface GirdiDurumu {
  ileri: number; sag: number;                          // −1..1
  kos: boolean; hizliKos: boolean;
  etkilesim: boolean;                                  // bu adımda yeni basıldı
  menu: boolean;
  kameraDx: number; kameraDy: number;                  // radyan, bu kare
  kaynak: 'klavye' | 'dokunmatik' | 'kumanda';
}

export const KAYIT_ANAHTARI = { ilerleme: 'agri-kayit-1', dunya: 'agri-dunya-1', ayarlar: 'agri-ayarlar-1' } as const;
export interface OyunKaydiV1 { damgalar: Record<string, string>; esyalar: Record<string, string> }    // 2B'nin kaydı; yalnız kayit.js yazar, 3B okumaz
export interface DunyaKaydi {                          // yalnız 3B yazar ('agri-dunya-1')
  surum: 1; bolge: string; konum: UtmNokta; yon: number; zaman: string;
  ziyaretler: Record<string, string>;                  // yer id → ilk ziyaret (ISO tarih)
}
export interface KayitV2 {                             // backend için hazırlık; ilk dilimde yalnız saf fonksiyonlar
  surum: 2; damgalar: Record<string, string>; esyalar: Record<string, string>; ziyaretler: Record<string, string>;
  bayraklar: Record<string, string | number | boolean>; dunya: DunyaKaydi | null; guncellendi: string;
}
```

`ortak/atiflar.ts`: `ATIFLAR: readonly AtifSatiri[]` ve `YASAL_NOTLAR`; metinler §13'teki gibi birebir.

### 6.4 Çalışma zamanı sözleşmesi: `web/dunya/src/cekirdek/arayuzler.ts` (S0)

```ts
import type { Group, Object3D, PerspectiveCamera, Scene, WebGLRenderer, Texture, Vector3,
  AnimationClip, AnimationMixer, DataArrayTexture, CompressedArrayTexture } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface KayanOrijin {
  readonly orijin: Readonly<UtmNokta>;
  yerele(p: Readonly<UtmNokta>, hedef: Vector3): Vector3;
  utmye(v: Readonly<Vector3>): UtmNokta;
  gerekirseKaydir(oyuncuYerel: Readonly<Vector3>): boolean;          // eşik 1000 m, yatay ya da düşey
  kaydirmaDinle(f: (fark: Readonly<Vector3>) => void): () => void;
}
export type DuraklamaNedeni = 'gizli' | 'menu';
export interface DonguDenetimi { duraklat(n: DuraklamaNedeni): void; surdur(n: DuraklamaNedeni): void; readonly durakli: boolean }
export interface KareButcesi { ekle(is: () => void, oncelik?: number): void; calistir(butceMs: number): void }

export interface DunyaBaglami {
  renderer: WebGLRenderer; sahne: Scene; orijin: KayanOrijin; kademe: Readonly<KaliteKademesi>;
  bolge: BolgeTanimi; veriKoku: string;                // 'dunya/v1/' | 'dunya/sentetik/'; '?veri=ornek' → analitik saplama
  varlik: VarlikYukleyici; kuyruk: KareButcesi; dongu: DonguDenetimi; ses: SesServisi; test: TestKancasi | null;
}

export interface AraziSistemi {
  readonly grup: Group;
  hazirla(merkez: Readonly<UtmNokta>, yaricap: number, ilerleme?: (oran: number) => void): Promise<void>;
  guncelle(kamera: PerspectiveCamera): void;
  oyuncuKonumu(p: Readonly<UtmNokta>): void;           // çevresindeki 3×3 z=10 düğümü zorunlu ince bölge
  /** Çizilen en ince yüzeyin yüksekliği (aynı üçgenler, aynı köşegen); veri yoksa null. */
  yukseklik(e: number, n: number): number | null;
  carpismaBagla(hedef: { ekle(p: CarpismaParcasi): void; cikar(anahtar: string): void }): void;
  bosta(): boolean;                                    // bekleyen karo ya da düğüm yok
  ozet(): { dugum: number; veriKaro: number; jsBayt: number; gpuBayt: number; bekleyen: number; cagri: number };
  birak(): void;
}

export type CarpismaSekli =
  | { tur: 'kutu'; merkez: [number, number, number]; yarim: [number, number, number]; donus: [number, number, number, number] }
  | { tur: 'ucgenler'; konumlar: Float32Array; indisler: Uint32Array };
export interface KarakterGovdesi {
  readonly konum: Vector3;                             // yerel
  hareketEt(istenen: Readonly<Vector3>, dt: number): { yerde: boolean };   // yerçekimini çağıran uygular
  isinla(yerel: Readonly<Vector3>): void;
}
export interface FizikDunyasi {
  readonly hazir: Promise<void>;                       // dinamik import + init
  adim(dt: number): void;
  araziEkle(p: CarpismaParcasi): void; araziCikar(anahtar: string): void;
  yapiEkle(id: string, sekiller: CarpismaSekli[], konum: Readonly<UtmNokta>, yon: number): void;
  yapiCikar(id: string): void;
  isin(bas: Readonly<Vector3>, yon: Readonly<Vector3>, enCok: number): { mesafe: number; nokta: Vector3; normal: Vector3 } | null;
  karakterKur(yaricap: number, yarimBoy: number): KarakterGovdesi;
}

export type HareketKlibi = 'bekle' | 'yuru' | 'kos' | 'hizli_kos';
export interface KarakterModeli {
  kok: Object3D; mixer: AnimationMixer; boy: number;
  klipler: Record<HareketKlibi, AnimationClip>;
  adimHizi: Record<Exclude<HareketKlibi, 'bekle'>, number>;   // m/s, <model>.bilgi.json
}
export interface OyuncuAnlik { konum: UtmNokta; hiz: [number, number, number]; yon: number; durum: HareketKlibi | 'havada' }
export interface Kontrolcu {                           // bugün 'yaya'; ileride 'arac'
  readonly tur: 'yaya' | 'arac';
  sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number): void;
  anlik(): OyuncuAnlik; isinla(p: Readonly<UtmNokta>, yon: number): void;
}
export interface OyuncuSistemi {
  readonly nesne: Object3D; readonly konum: Readonly<UtmNokta>; readonly yon: number; readonly kontrolcu: Kontrolcu;
  isinla(p: Readonly<UtmNokta>, yon: number): void;
  sabitAdim(dt: number, g: Readonly<GirdiDurumu>, kameraYonu: number): void;
  kare(dt: number, alfa: number): void;
  anlik(): OyuncuAnlik;                                // kayıt ve ileride ağ için serileştirilebilir
}
export interface TakipKamerasi {
  readonly kamera: PerspectiveCamera; readonly yatayYon: number;
  guncelle(hedef: Readonly<Vector3>, g: Readonly<GirdiDurumu>, dt: number): void;
}
export interface GirdiSistemi {
  oku(): Readonly<GirdiDurumu>;
  etkinlik(acik: boolean): void;
  etkilesimDugmesi(gorunur: boolean, etiket?: string): void;
  birak(): void;
}

/** Tetikte açılan kısa yer bilgisi paneli. İleride 3B sahne de aynı tetikten açılabilir. */
export interface YerBilgisiPaneli { goster(yerId: string): Promise<void>; readonly acik: boolean }   // kapanınca çözülür
export interface EtkilesimSistemi { readonly etkin: TetikTanimi | null; guncelle(oyuncu: Readonly<UtmNokta>, g: Readonly<GirdiDurumu>): void }

/** Backend ayrım noktası: yerel öncelikli. Okumalar bellekten ve senkron, yazmalar sıraya alınır. */
export interface KayitDeposu { oku(anahtar: string): Promise<string | null>; yaz(anahtar: string, json: string): Promise<void>; sil(anahtar: string): Promise<void> }
export interface KayitServisi {
  dunyaOku(bolge: string): DunyaKaydi | null;
  dunyaYaz(k: Omit<DunyaKaydi, 'ziyaretler'>): void;   // 2 s geciktirerek
  ziyaretler(): Readonly<Record<string, string>>;
  ziyaretEt(yerId: string): void;                      // ilk tarih korunur, hemen yazılır
  bosalt(): Promise<void>;                             // gizlenince ve sayfa kapanırken
}

export interface VarlikYukleyici {
  gltf(url: string): Promise<GLTF>;
  doku(url: string, renk: boolean): Promise<Texture>;
  dokuDizisi(urller: string[], renk: boolean, boy: number): Promise<DataArrayTexture | CompressedArrayTexture>;
  ortam(url: string): Promise<Texture>;               // .hdr → PMREM
  birak(url: string): void;
}
export interface GorselSistem { guncelle(kamera: PerspectiveCamera): void; ciz(sahne: Scene, kamera: PerspectiveCamera): void; readonly derinlikKipi: 'ters-f32' | 'log' | 'standart' }
export interface SesServisi { ortam(id: string | null): void; cal(id: string, konum?: Readonly<UtmNokta>): void; sessiz(evet: boolean): void }
export interface TestKancasi {
  durum(d: 'yukleniyor' | 'hazir' | 'hata', ayrinti?: string): void;      // <html data-durum="...">
  kaydet(o: { kareMs: number; cagri: number; ucgen: number; doku: number; geometri: number }): void;
  islevEkle(ad: string, f: (...a: unknown[]) => unknown): void;            // window.__agriTest[ad], yalnız ?test
}
```

**Giriş fonksiyonları.** S0 her birini çalışan bir saplamayla yazar; sonra sahiplik ilgili pakete geçer. İmzalar sabittir, bu yüzden bütünleştirmede `ana.ts` değişmez.

`arayuzKur`'un döndürdüğü `Arayuz` tipi yukarıdaki blokta yoktu; S0 `arayuzler.ts`'e ekledi: `ilerleme(adim, bitti, toplam)`, `yuklemeBitti()`, `hata(ileti)`, `guncelle(g)`, `menuAcik`, `birak()`. `YapiYerlesimi.taban`'da `en` yöne dik (cephe boyunca), `boy` yön boyunca ölçülür.

| Dosya | Fonksiyon | S0 saplaması |
|---|---|---|
| `arazi/index.ts` | `araziKur(b): AraziSistemi` | `ortak/test/analitik-arazi.ts`'i oyuncu çevresinde tek ızgara olarak çizer; yükseklik ve çarpışma parçaları analitik |
| `fizik/index.ts` | `fizikKur(b): FizikDunyasi` | yalnız zemine kenetleme |
| `oyuncu/index.ts` | `oyuncuKur(b, fizik, arazi): Promise<OyuncuSistemi>` | kapsül |
| `kamera/index.ts` | `kameraKur(b, fizik, arazi): TakipKamerasi` | |
| `girdi/index.ts` | `girdiKur(b, tuval): GirdiSistemi` | |
| `etkilesim/index.ts` | `etkilesimKur(b, girdi, kayit): EtkilesimSistemi` | |
| `icerik/index.ts` | `icerikKur(b, fizik, arazi): Promise<void>` | |
| `kayit/index.ts` | `kayitKur(): KayitServisi` | |
| `arayuz/index.ts` | `arayuzKur(b, kok): Arayuz` | |
| `gorsel/index.ts` | `gorselKur(b): Promise<GorselSistem>` | |
| `varlik/index.ts` | `varlikKur(renderer): VarlikYukleyici` | |
| `ses/index.ts` | `sesKur(): SesServisi` | |

### 6.5 Arazi (P4)

**LOD seçimi** (ana iş parçacığı, her karede):
- `bolge.kokler`'den (z=3) başlayan dörtlü ağaç kullanılır.
- **Bölünme kuralı:** Kameranın düğüm kutusuna uzaklığı < `lodKatsayisi × kenar` olmalı. Kutu karonun `hMin`/`hMax` değerlerinden kurulur.
- **Bölünme sınırı:** Bir düğüm, en ince veri seviyesi + 2'den derine bölünmez. İstisna: oyuncunun çevresindeki **zorunlu ince bölge**. Burada 3×3 z=10 düğümü, LOD'dan bağımsız olarak her zaman çizilir.
- Görüş konisi dışındaki düğümler çizilmez.
- Çocuklar hazır değilse ebeveyn çizilmeye devam eder; delik oluşmaz.
- **İleride:** başlıktaki `hata` değeriyle ekran uzayı hatası. Böylece ova kaba, dağ ince çizilir.

**İşçi** (1 adet; yüksek kademede 2):
- Karoları indirir, sihirli bayta bakıp gzip'i açar ve LRU önbellekte tutar. Önbellek bayt sınırı kademeden gelir.
- Düğüm isteği gelince en derin mevcut veri karosundan bikübik (Catmull-Rom) örnek alır. Örnekleme kodu ortaktır: `arazi/ornekle.ts`, Node'da test edilir.
- Ürettikleri:
  - düğüm merkezine göre Float32 konumlar,
  - normaller,
  - `renkUvk` ve `ortuUvk` öznitelikleri: u, v ve doku havuzundaki katman indisi,
  - etek halkası (derinliği 2 × aralık).
- İndis tamponu bütün düğümlerde paylaşılır; tamponlar transfer edilerek döner.
- z=10 düğümünün köşe yükseklikleri aynen `CarpismaParcasi` olarak da gönderilir. **Görüntü ile fizik aynı köşeleri kullanır.** Böylece ince bölgede fizik çözünürlüğü kademeye bağlıdır: düşükte 33², ortada 65².
- Renk WebP'leri işçide `createImageBitmap(..., { colorSpaceConversion: 'none' })` ile çözülür. Görüntü opak olduğu için `OffscreenCanvas` ile piksel okumada ön çarpma sorunu yoktur.

**Doku havuzları:**
- Renk havuzu ve örtü havuzu, `DataArrayTexture` olarak sabit katman sayısıyla bir kez ayrılır (§9).
- Katmanlar LRU ile yeniden kullanılır ve `addLayerUpdate` ile tek tek yüklenir (r187'de var [ölçüldü]).
- Bütün düğümler **tek bir malzemeyi** paylaşır; düğüme özgü bilgi köşe özniteliklerindedir. Bu düzen CDLOD'a geçişi kolaylaştırır: öznitelik örnek (instance) özniteliğine dönüşür.

**Ana iş parçacığı:**
- Geometriyi kurar.
- Katman yüklemesini ve yükseklik alanı eklemeyi kare bütçesine yayar (orta kademede ≤ 2 ms/kare).
- Atılan düğümlerde `dispose` çağırır.

**Malzeme:**
- `MeshStandardMaterial` + `onBeforeCompile`. Projedeki tek özel gölgelendirici budur; WebGPU'ya geçilirse TSL'e çevrilecek tek yer de burasıdır.
- **Makro renk:** renk havuzundan (sRGB → doğrusal).
- **Detay:**
  - Örtü ağırlıkları detay katmanlarını karıştırır. Kaya ağırlığı eğimden, kar `KarKurali`'ndan gelir.
  - Detay UV'si dünya XZ'sinden ve fiziksel ölçüden hesaplanır; tekrar izini kırmak için iki ölçekte örneklenir.
  - Son renk = `detay × makro / detayOrtalaması`: renk uydudan, doku kütüphaneden gelir.
  - Detay ≈150 m'den sonra söner [tahmin].
- **Örnekleyici sayısı:** 3 detay dizisi + renk + örtü + ortam + 2 gölge = 8. Mobilin 16 birimlik sınırının altında.
- **Gölge:** Arazi gölge **düşürmez**, yalnız alır. Gölgeyi karakter ve yapılar düşürür. Bu yüzden gölge geçişleri arazi çizim çağrılarını katlamaz.

**CDLOD'a geçiş eşiği** (ölçülebilir):
- Koşul: düşük kademede arazi > 50 çizim çağrısı ya da arazi güncellemesi > 2 ms.
- CDLOD'da paylaşılan tek ızgara ve örnekleme (instancing) kullanılır. Yükseklik R16UI `DataArrayTexture`'dan vertex shader'da `texelFetch` ile okunur ve elle bilineer süzülür; LOD geçişleri morph ile yumuşatılır.
- Arayüz (`AraziSistemi`) değişmez.

### 6.6 Görsel (P1)

Ayrıntı ve ölçümler: `web/dunya/src/cekirdek/README.md`.

- **HDRI (`veri=v1`):** P3'ün `gok/gok.json` + `qwantani_noon_puresky` HDRI'si; arka plan ve PMREM ortam ışığı. HDRI "unclipped" yayımlandığı için güneş/gök oranı fotoğraftan ölçülür: en parlak pikselden güneş yönü; 3°'lik diskteki fazlalık güneşin aydınlığına aktarılır ve piksel çevre halkasının düzeyine indirilir (güneş ortam ışığında iki kez sayılmaz, SunLight olarak gelir). Ufkun altı Lambert zeminle değiştirilir. `scene.backgroundRotation` ve `environmentRotation` HDRI'nin güneşini öğle azimutuna (ızgarada 180,55°) döndürür; yükseklik HDRI'nin kendisi (bu HDRI'de 49,7° [ölçüldü]; Ağrı'da yaz öğlesi 72° [hesap]). `gok.json`'ın biçimi sözleşmede yok; dosya adı hoşgörülü aranır.
- **Fiziksel gök (HDRI yokken: `ornek`, `sentetik`):** parlaklık dağılımı CIE standart açık gök tip 12 (CIE S 011/E:2003), düzeyler IES gün ışığı modeli (açık gök; doğrudan dik ≈ 104 klx, gökten yatay ≈ 16 klx [hesap]), renk sisle aynı sabitli tek saçılımlı atmosfer (Nishita vd. 1993; Bruneton ve Neyret 2008). Güneş 15 Temmuz öğlesinde sarayın enleminde: 72,0° [hesap, Cooper 1969].
- **SunLight:** Yönü gökteki güneşle aynı (`gunesTesti`, `senaryo cekirdek`'te her koşuda: fiziksel gökte 0,27°, güneşi bilinen sentetik HDRI'de 0,03° [ölçüldü, uzak, SwiftShader]; sınır 0,5°. HDRI işlemesi ayrıca `gorsel/hdri.test.ts`'te). Gölge orta kademede 2 × 1024², yüksekte 2 × 2048², 150/300 m'ye kadar [tahmin]; düşükte karakterin altında koyu bir leke (P5).
- **Atmosfer:** `FogExp2` yerine yüksekliğe bağlı Beer–Lambert sönümü: Rayleigh (kanala bağlı, ölçek yüksekliği 8 km) + aerosol (1,2 km), sabitler Bruneton ve Neyret (2008). Aerosol düzeyi kademenin görüşünden Koschmieder bağıntısıyla seçilir (ovada yatay görüş = `gorusM`); görüşün %85'inden sonra çizim sınırı örtülür. Sis rengi ufuk gökyüzünün parlaklığı. three'nin sis parçacıkları (`ShaderChunk.fog_*`) değiştirildiği için arazi malzemesi dahil her standart malzeme aynı sisi kullanır. Neden: `FogExp2` yükseklikten bağımsız; 25 km'deki 5.000 m'lik zirve de eteği kadar puslanırdı.
- **Pozlama:** gelen ışık ölçümü: güneşteki yatay %18 gri kart orta griye düşer (π / E_yatay).
- **Ton eşleme:** ACES Filmic (varsayılan) ya da `?ton=agx|notr`. Üçü aynı sahnede karşılaştırıldı: AgX soluk ve düşük karşıtlıklı, Neutral zemini koyulaştırıyor (kullanıcının "ACES ya da AgX" isteği, 2026-12-10).
- **Kaçınılanlar:** Hazır bloom, lens parlaması, renk boyaması yok. Renk veriden gelir (TASARIM.md).

### 6.7 Fizik, oyuncu, kamera, girdi (P5)

- **Rapier yüklemesi:** İlk kare çizildikten sonra dinamik import ile yüklenir (≈1,2 MB br). O ana kadar oyuncu `arazi.yukseklik()` ile zemine kenetlenir.
- **Yükseklik alanları:**
  - Zorunlu ince bölgenin 3×3 parçası, sabit gövdeye bağlıdır.
  - Rapier sütun öncelikli dizi istiyor. Satır ve köşegen yönü, `HUCRE_KOSEGENI = 'GB-KD'` sağlanacak biçimde eşlenir; gerekirse çarpıştırıcı 90° döndürülür. Bu eşlemeyi bir test sabitler.
  - Ekleme kare bütçesine yayılır.
- **KCC:**
  - kapsül r = 0,3 m, yarım boy 0,6 m; offset 0,01,
  - tırmanma sınırı 45°, otomatik basamak 0,3 m, zemine yapışma 0,5 m,
  - yerçekimi elle uygulanır; KCC uygulamaz [belge].
- **Hızlar** [oyun ayarı]: yürü 1,4 m/s, koş 3,5 m/s, hızlı koş 6 m/s.
- **Animasyon:**
  - `AnimationMixer` + `crossFadeTo` (0,2 s).
  - Ayak kayması için `timeScale = hız / adimHizi`.
  - Kök hareketsizdir; UAL döngüleri yerinde [ölçüldü].
  - Eğimde ayak IK'sı sonraki dilimde.
- **Kamera:**
  - Omuz arkasında: kol 4 m, hedef yüksekliği 1,6 m.
  - Dikey açı −35° ile +60° arasında; dikey FOV 60°.
  - Arazinin ve yapıların içine girmez: `fizik.isin` kullanılır, ayrıca kamera `yukseklik() + 0,3 m`'nin altına inmez.
  - `prefers-reduced-motion` açıksa yumuşatma azalır.
- **Girdi:**
  - Klavye: WASD/oklar, Shift koşu, Shift+Ctrl hızlı koşu, E etkileşim, Esc menü.
  - Fare: sürükleme ya da pointer lock.
  - Dokunmatik: sol yarıda dinamik çubuk, sağ yarıda sürükleyerek bakış, etkileşim düğmesi yalnız bir tetik etkinken görünür. Pointer Events ile yazılır, `pointerId` ile çoklu dokunma, tuvalde `touch-action: none`.
  - Girdi tuş değil eylem üretir; araç, kumanda ve tuş atama bu katmana eklenir.

### 6.8 Etkileşim, yapılar, kayıt, arayüz (P6)

**Tetik:**
- Konum: saray ana girişi, OSM node 14122206741 (39,5201409 K / 44,1297376 D), 12 m yarıçap. Çıkış yarıçapı ×1,2.
- İçine girilince istem çıkar: "İshak Paşa Sarayı · incele [E]".
- E ya da dokunuşla `YerBilgisiPaneli.goster('ishak-pasa-sarayi')` çağrılır: `girdi.etkinlik(false)`, `kayit.ziyaretEt(id)`, panel açılır. Kapanınca (E, Esc, dokunuş) girdi geri gelir.
- Panel kendiliğinden yeniden açılmaz; oyuncu tetikten çıkıp yeniden girmelidir.

**Yer bilgisi (`icerik/yerler.json`, `YerBilgisiTanimi`):**
- İçerik: yerin adı ve 2–4 kısa bilgi satırı. **Her satırın kaynağı zorunludur** (adres ve kaynak adı panelde küçük yazıyla görünür).
- Yalnız güvenilir kaynakta bulunan ve kaynaklar arasında çelişmeyen bilgiler yazılır. Araştırmada çelişkili çıkanlar (bitiş yılı 1784/1785, oda sayısı 366/116, alan 5.750/7.600 m²) yazılmaz.
- Öncelikli kaynak: TDV İslâm Ansiklopedisi (Semavi Eyice, "İshak Paşa Sarayı"), Kültür ve Turizm Bakanlığı. Metin kısa ve düz; tanıtım dili ("eşsiz", "büyülü") yok.
- Bir Node testi her tetiğin `yer` değerinin `yerler.json`'da bulunduğunu ve her bilgi satırında `kaynak` ile `kaynakAdi`'nın dolu olduğunu denetler.
- Panelin görsel dili TASARIM.md'deki kaçınılacaklar listesine uyar; kâğıt ve minyatür üslubu kullanılmaz.

**Yapılar (`icerik/`):**
- `bolge.yapilar` okunur ve GLB yüklenir.
- GLB'deki `carp_*` düğümleri çizilmez; `fizik.yapiEkle`'ye kutu olarak verilir.
- GLB yoksa geliştirmede `taban` ölçüsünde tel kafes kutu çizilir; bu kutu sürüme girmez.

**Oynanabilir sınır:**
- Oyuncu çokgenin kenarına yaklaşınca yavaşlatılır ve "Oynanabilir alanın sınırı" yazısı çıkar.
- Görünmez duvar yok; dışarı adım atılamaz.

**Kayıt:**
- `YerelKayitDeposu` (localStorage) yalnız `agri-dunya-1`'i okur ve yazar. `agri-kayit-1`'e (2B) dokunmaz.
- Konum şu anlarda kaydedilir: 10 s'de bir, `visibilitychange` ve `pagehide` olaylarında. Ziyaret hemen yazılır.
- `/dunya/?sifirla`, sayfa açılışında yalnız `agri-dunya-1`'i siler.
- Bozuk JSON ya da kota hatasında oyun çökmez; kayıt o oturumla sınırlı kalır.
- **Backend için hazırlık:** `ortak/kayit/` içinde `gocEt(v1 | null, dunya | null) → KayitV2` ve `birlestir(a, b)`. Birleştirme kuralı: damga, eşya ve ziyarette birleşim (en erken tarih), bayrakta son yazan kazanır, dünya kaydında en yenisi. İlk dilimde yalnız saf fonksiyonlar ve testleri yazılır.
- **İleride:** 2B kalırsa `kayit.js` de servise bağlanır ve tek yazıcı kalır.

**Arayüz:**
- İlk dilimde en az arayüz: yükleme ilerlemesi (yalnız gerçek sayılar, örneğin "Arazi 12/30"), etkileşim istemi, sınır yazısı, menü (kalite, künye), künye.
- TASARIM.md'deki kaçınılacaklar listesi geçerli: mor/mavi geçiş, buzlu cam, bulanık gölge, emoji, hazır ikon seti, içi boş tanıtım metni yok.
- Kâğıt ve minyatür üslubu kullanılmaz, çünkü onaylı değil. 3B arayüzünün görsel dili kullanıcıyla ayrıca kararlaştırılır.

### 6.9 Test kancası ve URL parametreleri

| Parametre | Etki |
|---|---|
| `?bolge=<id>` | varsayılan `dogubayazit` |
| `?veri=v1\|sentetik\|ornek` | `ornek`: S0'ın analitik saplamaları, ağ yok |
| `?test` | `<html data-durum>` güncellenir; dinamik çözünürlük kapalı, saat sabit, animasyon zamanı sabit; `window.__agriTest` açılır |
| `?kamera=<ad>` | `testKameralari`'ndan sabit bakış |
| `?kalite=dusuk\|orta\|yuksek` | kademe seçimi |
| `?derinlik=ters-f32\|log\|standart` | derinlik kipi |
| `?olcum` | `olcumYolu` boyunca betikli yürüyüş: ilk noktaya ışınlanır, hızlı koşar, takılırsa sıradaki noktaya ışınlanır (P1) |
| `?catlak` | test kipinde arka plan saf magenta, sis ve ton eşleme kapalı |
| `?ton=aces\|agx\|notr` | ton eşleme karşılaştırması (P1) |
| `?hdri=<site yolu>` | geliştirme: belirli bir `.hdr` ile gök (P1) |
| `?sifirla` | `agri-dunya-1`'i siler |

Hazır olma sözleşmesi: `data-durum="hazir"`, ilk görünür halkanın yüklendiği, `arazi.bosta()` sonucunun doğru olduğu ve 3 karenin çizildiği an atanır. Sayfa başlığı kullanılmaz, çünkü kullanıcıya görünür.

### 6.10 Güç ve dayanıklılık (P1)

- **Kare hızı:** Mobilde (`pointer: coarse`) en çok 30 fps. 10 s boşta kalınca 15 fps.
- **Durma:** `document.hidden` iken ve menü açıkken çizim tamamen durur.
- **`powerPreference`:** düşük kademede `'default'`, yüksekte `'high-performance'`.
- **Bağlam kaybı:** `webglcontextlost` olunca konum kaydedilir ve sayfa güvenle yeniden yüklenir. Mobilde jetsam ve bağlam kaybı riski var.
- **Kademe seçimi:** `?kalite=` > kayıtlı seçim (`agri-ayarlar-1`) > sezgi. Sezgi: `pointer: coarse` ya da `deviceMemory ≤ 4` ise düşük, değilse orta. İlk 10 s'deki ölçüme göre düzeltilir.
- **Dinamik çözünürlük:** Son 5 s'de kare süresinin 95. yüzdeliği bütçeyi aşarsa önce piksel oranı adım adım 0,6'ya kadar düşer, sonra kademe düşer. Kare süresi GPU'nunkidir: zaman sorgusu varsa GPU kare süresi (bütçe etkin kare aralığının %80'i [tahmin]), yoksa gerçek kare aralığı (RAF). CPU kare süresi karar vermez; darboğaz CPU ise çözünürlük değişmez, kademe düşürme önerilir (P1, `cekirdek/kalite.ts`).

---

## 7. 2B ↔ 3B geçiş

- **Ayrı sayfalar:** `/` (2B prototip, değişmez) ve `/dunya/?bolge=dogubayazit` (3B). İlk dilimde 2B'den 3B'ye bağlantı yok, çünkü 2B dosyalarına dokunulmuyor. 3B'nin menüsünde "2B prototip" bağlantısı geliştirme amaçlı durur.
- **Tam sayfa geçişi:** Geçiş tam sayfa gezintisiyle olur. Böylece WebGL bağlamı ve GPU belleği bırakılır; telefonda SVG ile WebGL'i aynı anda tutmamak doğru.
- **Ortak kod ve kayıt yok:** 3B, 2B'nin `sahne.js`, `sahneler.js` ve `kayit.js` dosyalarını kullanmaz; 2B'nin kaydına (`agri-kayit-1`) dokunmaz. Saray tetiği 3B içinde kısa yer bilgisi açar (§6.8). Kullanıcı eski sahneyi beğenmediği için iframe köprüsü kurulmadı (karar 2026-12-10).
- **İleride (kullanıcı kararıyla):**
  - Asıl hikâye sahneleri 3B'nin içinde yazılır: karakter, yakın kamera, konuşma. Aynı tetik `YerBilgisiPaneli` yerine sahneyi açar.
  - 2B harita "bölge seçimi" ya da "hızlı yolculuk" olarak kalabilir ya da kaldırılabilir. 3B konumu `utm.ts` ve `harita.json`'daki `izdusum` değerleriyle 2B pikseline çevrilebilir.
  - 2B kalırsa ilerleme `KayitV2`'de birleştirilir (`gocEt`).

---

## 8. Model boru hattı

### 8.1 Ortam (GitHub Actions, gizli depo)

- **Makine:** `ubuntu-latest`; gizli depoda 2 çekirdek, 8 GB RAM, 14 GB SSD [belge].
- **Kota:** Ücretsiz planda ayda 12 USD, yani ≈ 2.000 Linux dakikası [belge + hesap]. Kayıtlı ödeme yöntemi yoksa kota bitince işler durur.
- **Saklama:** Artifact sınırı 500 MB. Önbellek 10 GB; 7 gün kullanılmayan girdi silinir.
- **İş düzeni:**
  - Her iş akışı tek iştir; matris yok, çünkü her iş dakikaya yukarı yuvarlanır.
  - `timeout-minutes`: karakter 30, saray 15. Bir `concurrency` grubu var.
  - Cycles önizlemesi yapılmaz; kontrol tarayıcıda yapılır.
  - Tetikleme yalnız `workflow_dispatch` ile.
- **Önbellek anahtarları:** `blender-5.2.5`, `mpfb-2.0.18-sistem-2`, `anim-ual-oga-2025-04`.
- **Adımlar:**
  1. Blender 5.2.5 Linux tar.xz (384 MB).
  2. KürtçeReels'teki apt kütüphane döngüsünün kopyası.
  3. MPFB 2.0.18 zip ve CC0 sistem varlıkları.
  4. UAL zip'leri, `sha256sum -c` ile doğrulanır (Ek A).
  5. `blender --command extension install-file -r user_default -e ~/mh/mpfb.zip`
  6. `blender -b --python-exit-code 1 -P blender/<betik>.py -- …`
  7. Node 24, `npm ci`; gltf-transform kilit dosyasındaki sürümle gelir.
  8. KTX-Software 4.4.2 .deb indirilir, sha1 ile doğrulanıp kurulur.
  9. `node araclar/model/sikistir.ts`: normal haritası 512, diğer dokular 1024; `--compress meshopt --texture-compress ktx2|webp --simplify false`; sonra `validate` ve `inspect --format md`.
  10. Yalnız GLB, `bilgi.json` ve `inspect.md` yüklenir; 2 gün saklanır.
- **Yerel taraf:**
  - `npm run bulut` (`araclar/bulut.mjs`) iş akışını tetikler, bekler ve çıktıyı `ciktilar/` altına indirir. Kaynağı KürtçeReels'teki `bulut.mjs`'nin kopyası; `DEPO = 'harundursunf/agri-oyun'`.
  - Geçen çıktı `statik/model/` altına konur ve commit edilir.
- **İzin:** İş akışının çalışması için dosyanın `main`'e push edilmesi gerekir. Push yalnız kullanıcı izniyle yapılır.

### 8.2 Oyuncu karakteri (`blender/oyun-karakter.py`, P7)

Betik araştırmanın 0–11. adımlarını izler. KürtçeReels `mh.py`'deki `hazirla`, `bul` ve `parcalar` fonksiyonları kopyalanır.

- **MPFB ayarları:**
  - `rig='game_engine'` (53 kemik).
  - **İki deneme karakteri üretilir: biri kadın (`female1605.proxy`), biri erkek (`male1591.proxy`)**, ~3,1 bin üçgen (kullanıcı kararı 2026-12-10: ikisini görüp seçecek). Karşılaştırma için her biri ayrıca `*_generic.proxy` (~27 bin) ile de çıkar. `araclar/veri/karakterler.json`'da iki kayıt: `deneme-kadin`, `deneme-erkek`.
  - KürtçeReels `insan.py`'de proxy'ler `.mhclo` uzantısıyla aranıyor, oysa dosyalar `.proxy` uzantılı; bu hata kopyada düzeltilir.
  - Proxy gerçekten oluşmazsa betik **hata verir**. MPFB bu durumda yalnız uyarıp tam gövdeyle devam ediyor.
  - `eyes='low-poly.mhclo'`, `subdiv_levels=0`; malzeme tipleri `GAMEENGINE`; diş ve dil yok.
- **Pişirme:** `ExportService.bake_modifiers_remove_helpers(…, also_proxy=True)`. Kıyafet altında kalan gövde üçgenleri silinir.
- **Malzeme:**
  - Saç, kaş ve kirpikte alfa `Math ROUND` düğümünden geçer; glTF'te MASK olur, çift yüzlüdür.
  - Diğerleri OPAQUE ve tek yüzlüdür.
  - Böylece miro.glb'deki "hepsi BLEND ve çift yüzlü" sorunu Blender'da çözülür.
- **Animasyon:**
  - Kaynak UAL1: `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`; adları `bekle`, `yuru`, `kos`, `hizli_kos` olur.
  - Yeniden hedefleme dünya uzayında, T-poz farkıyla, kendi kuaterniyon matematiğimizle yapılır. Anahtarlar Blender 5 channelbag API'si ve NLA ile yazılır.
  - MPFB `AnimationService` kullanılmaz: Blender 5'te kaldırılan `action.fcurves`'e erişiyor.
  - UAL1 ↔ game_engine eşlemesi Ek A'da.
- **`bilgi.json`:** kemikler, parça başına üçgen sayısı, alfa kipleri, klipler, boy, `adim_hizi_m_sn`, lisans satırları.

### 8.3 Geçici oyuncu (P5, Blender gerektirmez)

- `araclar/model/ual-yer-tutucu.ts` yerelde, gltf-transform ile çalışır.
- Girdi: `onbellek/quaternius-ual/…zip` içindeki `AnimationLibrary_Godot_Standard.glb`. Zip yalnız okunur; içinden hiçbir şey çalıştırılmaz.
- İşlem: manken mesh'i alınır, 4 klip seçilip yeniden adlandırılır, meshopt ile sıkıştırılır.
- Çıktı: `statik/model/yer-tutucu.glb` ve `yer-tutucu.bilgi.json`. Adım hızları three.js `AnimationMixer` ile Node'da ayak kemiğinden ölçülür.
- `KarakterModeli` arayüzü kaynağı bilmez; oyuncu.glb gelince yalnız URL değişir.

### 8.4 Saray v0 (`blender/saray.py`, P7)

- **Ölçüler** `araclar/veri/saray-olculer.json`'dan okunur. Her ölçünün `deger`, `kaynak` ve `durum` (`dogrulandi` | `tahmin` | `celiskili`) alanları var.
- **Doğrulanmış sabitler:**
  - Taban 115 × 50 m, doğu–batı doğrultusunda, giriş doğu cephesinde (TDV İA, Eyice; Yıldırım 2011; Kültür Portalı).
  - Harem +0,8 m yüksekte. Minare kubbenin kuzeybatı köşesinde. Kubbe pandantiflerle dört paye üzerinde (Yıldırım 2011).
  - Kubbenin iç çapı 8 m'den büyük.
  - Mutfak ≈100 m².
- **Çelişkiler** (`durum: celiskili`):
  - TDV ≈7.600 m² diyor, ama 115 × 50 = 5.750 m². Fark platformdan ya da teraslardan gelebilir; plana bakılmadan çözülmez.
  - Birinci avlu TDV'de "kare", TAN'da 50 × 30 m.
  - OSM dış çizgisi (66,7 × 124,4 m) kaynaklarla uyuşmuyor; model için kullanılmaz.
- **Bilinmeyenler** (`tahmin`): minare yüksekliği, kubbenin dış ölçüleri, kat ve duvar yükseklikleri. Bu sayılar hiçbir oyun metninde gösterilmez.
- **v0:**
  - Kütle modeli: doğru taban, yön ve avlu düzeni.
  - Malzemeler CC0 tekrarlanan dokular: kesme taş `sandstone_blocks_05` ya da `yellow_stone_wall`; bazalt zemin `volcanic_rock_tiles`; minarede kırmızı ve açık renkli taş sıraları.
  - Çarpışma için ≤ 50 `carp_*` kutusu.
  - Araziye gömülen bir kaide; DEM'in kaba kalan kısmını kapatır.
- Gerçekçi model (v1) için Akok 1961 rölövesi gerekiyor (§15-4).

### 8.5 Model bütçeleri (`araclar/model/butce.json`)

| Varlık | Üçgen | Kemik | Çizim çağrısı | GLB | GPU dokusu |
|---|---|---|---|---|---|
| yer-tutucu (UAL mankeni) | ≈13,7k | 53 | 1 | ≤ 0,6 MB | 0 |
| oyuncu, 1591/1605 proxy | ≤ 16k (hesap ≈14,2k) | 53, köşe başına ≤ 4 etki | ≤ 7 | ≤ 1,0 MB (WebP) | KTX2 ile ≤ 15 MB [tahmin] |
| oyuncu, generic proxy | ≤ 40k | 53 | ≤ 7 | ≤ 2,0 MB | aynı |
| saray v0 | ≤ 20k | — | ≤ 8 | ≤ 1,5 MB (doku hariç) | ≤ 30 MB |
| 4 döngü animasyonu | — | — | — | ≈ 40 KB [ölçüldü] | — |

---

## 9. Performans bütçesi ve kademeler

**Dayanaklar:**
- PlayCanvas: düşük segment mobilde 100–200 çizim çağrısı.
- Meta Quest: kare başına 80–200 çizim çağrısı ve 350k–1M üçgen.
- Bu makinede WebGLRenderer ile 500 çizim çağrısı ≈ 2–3 ms CPU [ölçüldü].

Tavanlar **gölge geçişleri dahil** toplamdır. Ölçü `renderer.info.render.calls`'tur: three bunu her `render()`'da sıfırlar ve gölge geçişlerini de sayar. Değerler ilk ölçümle ayarlanır.

| | Düşük | Orta | Yüksek |
|---|---|---|---|
| Hedef | orta segment Android, eski iPhone | bu dizüstü (Vega iGPU), iyi telefon | ayrı ekran kartı |
| Kare hızı | 30 sınırlı | masaüstünde 60, mobilde 30 | 60 |
| Piksel oranı | min(DPR, 1) × dinamik 0,6–1 | min(DPR, 1,5) | min(DPR, 2) |
| Görüş / sis | 35 km | 50 km | 65 km |
| Düğüm hücresi / LOD katsayısı | 32 / 2 | 64 / 3 | 64 / 4 |
| Fizik parçası | 33² (7,5 m) | 65² (3,75 m) | 65² |
| Gölge | leke | SunLight 2 × 1024² | SunLight 2 × 2048² |
| Detay dokuları | 512, yalnız diff | 1k, diff + nor | 2k, diff + nor + arm |
| Renk havuzu | 32 × 256² | 48 × 512² | 64 × 512² |
| Örtü havuzu | 32 katman | 48 | 64 |
| HDRI | 1k | 1k | 2k |
| **Toplam çizim çağrısı** | **≤ 100** | **≤ 200** | **≤ 400** |
| Bunun araziye düşen payı | ≤ 50 | ≤ 90 | ≤ 150 |
| **Üçgen / kare** | **≤ 300k** | **≤ 750k** | **≤ 1,5M** |
| GPU doku belleği | ≤ 128 MB | ≤ 256 MB | ≤ 512 MB |
| JS karo önbelleği | ≤ 32 MB | ≤ 64 MB | ≤ 128 MB |
| Yükleme bütçesi | 1,5 ms/kare | 2 ms/kare | 3 ms/kare |
| CPU kare p95 (güncelleme + gönderim) | ≤ 20 ms, 4× CPU yavaşlatmalı ölçümde | ≤ 8 ms | ≤ 8 ms |

**Orta kademe GPU doku belleği dökümü** [hesap; KTX2 gelene kadar sıkıştırmasız]:

| Kalem | Boyut |
|---|---|
| Detay dizileri (6 katman × 1k × 2 harita, mip'li) | ≈ 67 MB |
| Renk havuzu | ≈ 67 MB |
| Örtü havuzu | ≈ 17 MB |
| Gölge haritaları | ≈ 8 MB |
| PMREM | ≈ 10 MB |
| Karakter | ≤ 20 MB |
| Saray | ≤ 30 MB |
| **Toplam** | **≈ 220 MB** |

- **KTX2:** Telefonda zorunlu. WebP ve JPG GPU'da tamamen açılır: 1024² bir doku ≈ 5,6 MB tutar [ölçüldü]. KTX2 bunu 4–8 kat azaltır.
- **İlk girişte inecek veri** (hedef ≤ 25 MB):

  | Ne | Boyut |
  |---|---|
  | JS | ≈ 0,2–0,3 MB gz (Vite deneyinde 185 KB gz [ölçüldü]) |
  | Rapier (ertelenmiş) | 1,2 MB br |
  | basis dönüştürücü | 0,5 MB |
  | Karakter | ≤ 1 MB |
  | Detay 1k | ≤ 12 MB |
  | HDRI 1k | 1 MB |
  | Karolar | ≤ 8 MB |

  Mobil uygulamada bunların hepsi pakete gömülür.
- **Telefon sekme belleği:** ≤ 600 MB hedeflenir [tahmin]. iOS'ta belgelenmiş bir sınır yok; aşılınca sayfa yeniden yükleniyor [araştırma].

---

## 10. Doğrulama

### 10.1 Tip ve birim testleri

- **Tip:** `npm run tip` (TS 7.0.2, iki tsconfig).
- **Birim:** `npm test`. Node'un test aracı kullanılır, ek bağımlılık yok. Testler kaynağın yanında `*.test.ts` olarak durur ve kaynağın sahibine aittir.

| Test | Ölçüt |
|---|---|
| `utm` | proj4 2.23.0 ile il kutusundaki 1.000 noktada fark < 1e-6 m; gidiş-dönüş < 1e-6 m. Örnekler: İshak Paşa E 425.142,023 / N 4.374.888,349; Ağrı Dağı E 439.846,040 / N 4.394.912,067. |
| `izgara` | adres ve köşe hesabı; `rotation.y = π − yon` |
| `karo-bicimi` | bayt bayt gidiş-dönüş; CRC; çift gzip ve açılmış yük yolları |
| `kayanOrijin` | kaydırmadan sonra UTM konumları < 1e-6 m korunur |
| `dem` (P2) | Sentetik GeoTIFF'te PixelIsPoint yarım piksel düzeltmesi |
| `ornekle` (P4) | Karo kenarının iki tarafında değer ve türev eşit |
| Görüntü–fizik (P5) | Rapier yükseklik alanına 1.000 rastgele dikey ışın; sonuç, `CarpismaParcasi` üçgen yüksekliğiyle < 1 cm farklı. Köşegen ve satır yönünü sabitler. |
| Kayıt (P6) | bozuk JSON; kota hatası; `?sifirla`; `agri-kayit-1` hiç okunmaz ve yazılmaz; ziyaretin ilk tarihi korunur; `gocEt`, `birlestir` |
| Tetik (P6) | daire, poligon, histerezis |
| Yer kimliği (P6) | her tetiğin `yer`'i `yerler.json`'da var; her bilgi satırında `kaynak` ve `kaynakAdi` dolu |

### 10.2 Başsız tarayıcı

- **Araç:** `araclar/dogrula/goruntu.ts`. playwright-core ile kurulu Edge'i kullanır (`chromium.launch({ channel: 'msedge' })`).
- **Sunucu:** Araç kendi Vite sunucusunu (rastgele port) açar ya da `--kok <url>` ile verilen sunucuya bağlanır.
- **Görüntü:** 1280 × 720, `reducedMotion: 'reduce'`.
- **Bekleme:** `html[data-durum="hazir"]` beklenir. Tek bir konsol hatası ya da `pageerror` çıkış kodunu 1 yapar.
- **GPU:**
  - Yerelde gerçek iGPU.
  - CI'da `--use-angle=swiftshader --enable-unsafe-swiftshader` (`--gpu yazilim`). Ubuntu'da (ubuntu-latest, Edge 158) uzak koşularda çalıştı [ölçüldü, 2026-12-10, `araclar/uzak.mjs`]; yazılımla çizilen 3B görüntü yereldekiyle piksel piksel aynı. GPU'suz sunucuda kare süresi ölçümü anlamsızdır (yalnız bilgi amaçlı).
  - WebGPU denemesi: `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`. `--use-angle=swiftshader` ile birlikte verilmez.
- **Senaryolar:** `npm run senaryo -- <paket> [--veri sentetik|v1] [--kademe …] [--yavaslat 4]`. Paketin kendi `senaryolar/<paket>.ts` dosyası, `window.__agriTest` üzerinden sahneyi sürer.
- **2B gerilemesi:**
  - Taşımadan önce eski `server.js` ile şu adreslerin görüntüsü alınır: `/?atla`, `/?atla&ilce=dogubayazit`, `/?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi` → `araclar/dogrula/taban/`.
  - Sonraki her değişiklikte piksel farkı **0** olmalı (sharp ile karşılaştırılır): `npm run senaryo -- 2b`.
  - Yazı tipi taraması platforma bağlı: aynı kod Linux/SwiftShader'da Windows tabanından ≈ 400 bin piksel farklı. Bu yüzden Linux'un ayrı tabanı var: `araclar/dogrula/taban/linux/` (S0 koduyla, ubuntu-latest + Edge 158 + `--gpu yazilim`, P1). `araclar/dogrula/taban.ts` platforma göre seçer ve 2B'yi tabanın alındığı koşulda (yeni tarayıcı; Windows GPU, Linux SwiftShader) karşılaştırır; `senaryo cekirdek` bunu kullanır. Ölçüt: Windows'ta tam 0 (asıl kabul). Linux'ta 0 ya da yalnız tarama gürültüsü (en büyük kanal farkı ≤ 2 düzey ve ≤ %0,5 piksel): sahne sayfası kimi makine ve oturumlarda tek satırda (y = 701) ±1–2 düzey farklı taranıyor, 1.236 piksel [ölçüldü, uzak koşular; 2B dosyalarına dokunulamaz]. Ölçütü geçemeyen sayfa yeni tarayıcıda en çok 3 kez yeniden alınır (soğuk Vite sunucusunda atla'nın üst döşeme satırı ±14 düzeyle farklı taranabiliyor [ölçüldü]). ubuntu-latest'in Edge'i ya da yazı tipleri değişirse Linux tabanı S0 koduyla yeniden alınır.
  - Araç sayfaya CSS geçişlerini ve animasyonlarını kapatan bir `<style>` ekler. Geçişler açıkken Edge 2B yazılarını kimi çalıştırmada ~0,2 px kaymış tarıyordu; aynı eski sunucuyla taze sayfaların yaklaşık yarısında 715 piksel fark çıktı [ölçüldü]. Taban görüntüleri bu kipte, taşımadan önceki kodla (commit 0950cbc, eski `server.js`) alındı; kipte 3 sayfanın her biri 5/5 çalıştırmada birebir aynı.
- **Mobil vekili:** CDP `Emulation.setCPUThrottlingRate({ rate: 4 })`. Gerçek telefonla ölçüm ayrıca yapılır (`npm run dev:ag` ve Chrome uzaktan hata ayıklama).

### 10.3 Veri sadakati

`npm run denetle:arazi` ve `npm run denetle:yuzey` hata varsa 1 ile çıkar. Eşikler [tahmin], ilk koşuda ayarlanır.

| Ölçüt | Değer |
|---|---|
| Ağrı Dağı zirvesi | z=5'teki en büyük değer ≥ 5.110 m (GLO-30: 5.118,7 m) ve konumu Wikidata koordinatından (E 439.846 / N 4.394.912) ≤ 30 m uzakta |
| Bilinen noktalar (z=5, bikübik, düzeltme dışında) | Doğubayazıt 1.591,4 ± 1,5 m; Meteor Çukuru 1.443,1 ± 2 m; İshak Paşa (düzeltmeden önce) 1.936,7 ± 1 m |
| Ham ile ızgara farkı | 10.000 rastgele noktada medyan < 1 m |
| Karo kenarları | komşu karoların ortak örnekleri eşit |
| Belirleyicilik | iki çalıştırmada çıktıların sha256'sı aynı |
| Örtü yüzdeleri (6 × 6 km Doğubayazıt–saray penceresi, merkez 44,1042 D / 39,5344 K) | R ≈ 67,1, G ≈ 17,8, B ≈ 6,1, A ≈ 9,0; her biri ± 1,5 puan |
| Örtü ağırlıkları | her örnekte toplam = 255 |
| Kar kuralı | zirvenin 8 × 8 km çevresinde WorldCover 70 maskesiyle IoU ≥ 0,5 |

### 10.4 Görsel ve sayısal kabul (P4, P5)

- **Çatlak testi:** `?test&catlak`. Kamera araziye yukarıdan farklı yüksekliklerden bakar; ufkun altında 0 magenta piksel olmalı.
- **Silüet testi:**
  - Test kamerası `dogubayazit-300m` (kasabanın 300 m üstü). 0–90° azimutlarında ufuk yükselti açısı iki yoldan hesaplanır: çizilen LOD'larla ve z=5 karolarında ışın yürüterek. Fark ≤ 0,1°.
  - En yüksek ufuk açısının azimutu 48,3° ± 1° olmalı (Ağrı Dağı zirvesi).
- **Uzaklık testi:** Karakter ve kamera 20 km ötede (kayan orijinle). Görüntü, orijindeki görüntüden piksellerin < %0,5'i kadar farklı olmalı.
- **Sızıntı:** Ölçüm yolu 3 kez dönülür; geometri ve doku sayıları ilk turun ± %5'i içinde kalmalı.
- **Ölçüm:** `npm run olcum`. CPU kare süresi (p50, p95, en büyük), `renderer.info` ve inen baytlar `ciktilar/olcum/<tarih>.json`'a yazılır. Değerler `butce.json` ile karşılaştırılır. Başsız modda RAF 60'a sabitlendiği için FPS değil CPU süresi ölçülür.

### 10.5 CI (`dogrula.yml`)

- **Ne zaman:** `main`'e push, PR ve elle tetikleme. `paths-ignore: ['**.md']`. Aynı dalda yeni koşu eskisini iptal eder.
- **Adımlar:** `npm ci` → `npm run tip` → `npm test` → `npm run sentetik` → `npm run build` → `node araclar/dogrula/boyut.ts`. Tarayıcı adımları push ve PR'da çalışmaz (dakika); yalnız elle tetiklenince girdiyle: `goruntu` (SwiftShader görüntüsü, `continue-on-error`) ve `senaryo` (`senaryo cekirdek --gpu yazilim`, 2B Linux tabanıyla).
- `workflow_dispatch` ancak dosya `main`'deyken görünür; ilk koşu bütünleştirmeden sonra.
- **Süre:** ≈ 3 dk [tahmin].
- Gerçek veri CI'a girmez.

---

## 11. İlk dilim ve iş paketleri

### 11.1 Kapsam: "Doğubayazıt v0"

**Dahil olanlar:**
- `/dunya/` Doğubayazıt bölgesinde açılır: 12 × 12 km oynanabilir alan, 123 km'lik ufuk.
- GLO-30 2023_1 arazisi; saray platformu düzeltilmiş, saray yolu yatağı açılmış.
- S2 makro rengi, WorldCover karışımı, 6 CC0 detay katmanı, kar kuralı.
- **Yaz öğlesi, kuru bozkır** (kullanıcı kararı 2026-12-10): tek saat için HDRI, SunLight ve sis; kar yalnız dağın üst kesiminde (kar kuralı).
- Yürüyen ve koşan karakter: önce UAL mankeni, sonra MPFB (kadın ve erkek deneme karakterleri; kullanıcı seçer). Klavye ve dokunmatik girdi; takip kamerası; Rapier.
- Saray v0 kütle modeli ve çarpışması.
- Ana girişte tetik → kısa, kaynaklı yer bilgisi → ziyaret kaydı.
- Konum kaydı, künye, düşük ve orta kademe, doğrulama betikleri.

**Dahil olmayanlar:** şehir binaları, saray yolu dışındaki yollar, ağaç ve çim, su, NPC, araç, gün döngüsü, ses, WebGPU, PWA ve Capacitor, backend, 2B'de değişiklik.

**Senaryo:**
1. `/dunya/` açılır; yerelde ≤ 15 sn'de yüklenir [tahmin].
2. Oyuncu saray yolunda başlar.
3. Yürüyerek saraya çıkar; "incele" istemi gelir.
4. Yer bilgisi açılır; ziyaret kaydedilir; panel kapanır.
5. Sayfa yenilenince konum ve ziyaret geri gelir.
6. 2B prototip (`/`) eskisi gibi açılır (taban görüntüleriyle fark 0).

### 11.2 Sıra

```
S0 (ortak sözleşme ve iskelet; tek oturum, küçük)
 ├─► P1 çekirdek, görsel, doğrulama, CI
 ├─► P2 arazi verisi ─────────┐
 ├─► P3 yüzey verisi ─────────┼──► P4 gerçek veriyle kabul (bütünleştirmede)
 ├─► P4 arazi çalışma zamanı ─┘
 ├─► P5 oyuncu ◄── P7 oyuncu.glb (bütünleştirmede)
 ├─► P6 etkileşim, kayıt, yer bilgisi ◄── P2 bölge, P7 saray.glb (bütünleştirmede)
 └─► P7 bulut modelleri
 ──► Bütünleştirme
```

Hiçbir paket başka bir paketin bitmesini beklemez; her biri kendi kabulünü sentetik ya da analitik veriyle geçer. Gerçek veriyle kabul bütünleştirmede yapılır.

### 11.3 Sahiplik ve kabul özeti

| Paket | Sahip olduğu dosyalar | Kabulün özü |
|---|---|---|
| **S0** Ortak sözleşme ve iskelet | §3'te `[S0]` ve `[S0→…]` işaretli her şey; `public/ → web/` ve `statik/` taşıması; 2B taban görüntüleri | tip, test ve build geçer; 2B görüntüleri birebir aynı; `/dunya/?test&veri=ornek` hazır |
| **P1** Çekirdek ve doğrulama | `web/dunya/{index.html,dunya.css}`, `src/ana.ts`, `src/cekirdek/**` (sözleşme dosyaları hariç), `src/{varlik,gorsel,ses}/**`, `web/test/**`, `araclar/dogrula/*` (senaryolar hariç), `araclar/kopyala-basis.ts`, `.github/workflows/dogrula.yml`; S0'dan sonra `package.json`, tsconfig'ler, `vite.config.ts`, `server.js`, `.gitignore`, `.gitattributes`, `README.md`, `KATKI.md` | derinlik testi; duraklatma; kademe; bağlam kaybı; ölçüm aracı bütçe aşınca 1 ile çıkar; JS ≤ 300 KB gz |
| **P2** Arazi verisi | `araclar/arazi/**`, `araclar/veri/{bolgeler.json,duzeltmeler.geojson}`, `statik/dunya/v1/{yuks,bolge}/**` | `denetle:arazi` geçer; tepe bellek ≤ 1,5 GB; belirleyici |
| **P3** Yüzey verisi | `araclar/yuzey/**`, `araclar/veri/doku-secimi.json`, `statik/dunya/v1/{renk,ortu,doku,gok}/**` | `denetle:yuzey` geçer; 1k doku takımı ≤ 12 MB; `gok.json`'da güneş yönü |
| **P4** Arazi çalışma zamanı | `web/dunya/src/arazi/**`, `araclar/sentetik.ts`, `statik/dunya/sentetik/**`, `araclar/dogrula/senaryolar/arazi.ts` | çatlak 0; görüntü = çarpışma parçası; sızıntı yok; arazi çağrı payı; p95 ≤ 8 ms (orta) |
| **P5** Oyuncu | `web/dunya/src/{fizik,oyuncu,kamera,girdi}/**`, `araclar/model/ual-yer-tutucu.ts`, `statik/model/yer-tutucu.*`, `araclar/dogrula/senaryolar/oyuncu.ts` | ışın testi < 1 cm; 30° çıkılır, 50° çıkılamaz; 20 km testi < %0,5; dokunmatik çubuk |
| **P6** Etkileşim, kayıt, yer bilgisi | `web/dunya/src/{etkilesim,icerik,kayit,arayuz}/**` (`icerik/yerler.json` dahil), `ortak/kayit/**`, `araclar/dogrula/senaryolar/etkilesim.ts` | uçtan uca tetik → yer bilgisi → ziyaret → yenilemede geri gelir; her bilgi kaynaklı; `agri-kayit-1`'e dokunulmaz; künyede bütün atıflar; 2B farkı 0 |
| **P7** Bulut modelleri | `.github/workflows/{karakter,saray}.yml`, `blender/**`, `araclar/bulut.mjs`, `araclar/model/{sikistir,denetle}.ts`, `araclar/model/butce.json`, `araclar/veri/{saray-olculer,karakterler}.json`, `statik/model/{oyuncu,saray}.*`, `statik/model/deneme/**`, `web/deneme/**` | iş akışı ≤ 30 dk yeşil; `model:denetle` geçer; saray tabanı json'daki ölçüye ± 0,1 m |

Ayrıntılı kabul ölçütleri `belgeler/ilk-dilim-plani.json`'daki paket tanımlarında; özetleri bu tabloda. O dosya kararlardan önce yazıldı: çelişkide bu belge geçerlidir.

### 11.4 Çalışma kuralları

- **Sahiplik:** Her paket yalnız kendi dosyalarına yazar; okumak serbest.
- **Paylaşılan dosyalar:** `package.json`, tsconfig'ler ve `vite.config.ts` S0'dan sonra P1'indir. Yeni bir bağımlılık gerekirse paket bunu sonucunda bildirir, P1 ya da bütünleştirme ekler. Paketler bu dosyaları düzenlemez.
- **Sözleşme dosyaları** (`ortak/sozlesme.ts`, `ortak/izgara.ts`, `ortak/karo-bicimi.ts`, `cekirdek/arayuzler.ts`, `cekirdek/kayanOrijin.ts`) S0'dan sonra donar. Değişiklik gerekirse bütünleştirmede, ayrı commit'te yapılır ve yalnız ekleme olur.
- **Dal:** Her paket kendi dalında ya da git worktree'sinde çalışır: `paket/p1-cekirdek`, `paket/p2-arazi-verisi` …
- **Commit ve push** yalnız kullanıcı izniyle yapılır.
- **Belgeler:** Her paket kendi klasörüne bir README yazar (ne yapar, nasıl çalıştırılır, ölçülen değerler).

---

## 12. Gelecek ayrım noktaları

| Konu | Şimdi kurulan | Şimdi yapılmayan |
|---|---|---|
| **Backend ve hesap** | `KayitServisi` / `KayitDeposu`; sürüm ve zaman alanlı kayıtlar; `KayitV2`, `gocEt`, `birlestir` ve testleri; Vite `/api` vekili; `server.js` `/api` için 404 | `sunucu/` altında `/api/v1/kayit` (GET/PUT, `guncellendi` ile çakışma denetimi); kimlik doğrulama; veritabanı (`node:sqlite` bir aday [doğrulanmadı]); puan tablosu; barındırma kararı (statik oyun her yerde çalışır, API bir Node sunucusu ister) |
| **Çok oyunculu** | 60 Hz sabit adım; girdi her adımda bir komut nesnesi; `OyuncuAnlik` serileştirilebilir; ağda UTM float64 | WebSocket; sunucu yetkisi; ara değerleme tamponu. Rapier'in `deterministic-compat` yapısı bir seçenek. |
| **Araçlar** | `Kontrolcu` arayüzünde `'arac'` türü; eylem düzeyinde girdi; kayan orijin | `DynamicRayCastVehicleController` (API doğrulandı); OSM yol ağı geometrisi; trafik |
| **Tüm il** | Izgara bütün ili kapsıyor; bölge = manifest; kaynaklar tablo hâlinde | Diğer bölgelerin verisi (N39E042, N38E042, isteğe bağlı N40E043 şeridi; WorldCover N36E042). OSM için Overpass değil, Geofabrik .pbf (Overpass araştırma günü 502 verdi). |
| **Binalar** | — | Microsoft bina tabanları (Doğubayazıt'ta 15.357) + OSM etiketleri. Hiçbir kaynakta yükseklik yok; "tahmin" etiketli bir kural kullanıcı kararıyla. ODbL ve CDLA birlikte dağıtılırsa lisans kontrolü gerekir. |
| **Mobil** | `base: './'`, göreli yollar, dokunmatik girdi, kademeler, KTX2 hattı (CI) | Capacitor 9 projesi; varlıklar pakete gömülür (iOS'ta Service Worker yalnız App-Bound Domains ile çalışıyor); iOS için macOS runner maliyeti |
| **Web önbelleği** | sürümlü (`v1`) ve değişmez yollar | vite-plugin-pwa + Workbox CacheFirst + ExpirationPlugin (`purgeOnQuotaError`) |
| **WebGPU** | Özel gölgelendirici tek yerde (arazi malzemesi); her three sürümünde ölçüm | geçiş (ancak ölçüm WebGL'den iyi çıkarsa) |
| **Gün, mevsim, hava** | Güneş HDRI'ye hizalı; kar kuralı parametrik | Gün döngüsü (`qwantani_*` serisinde 13 saat dilimi var); kış karı (Ağrı merkezde ocak ortalaması −10,4 °C, MGM) |
| **3B sahneler** | Tetik + `YerBilgisiPaneli`; tetik ne açacağını bilmez | 3B içinde NPC'li hikâye sahnesi (kullanıcıyla birlikte yazılacak) |
| **NPC** | `SkeletonUtils.clone` ile doku paylaşımı yolu; UAL2 klipleri (Farm_*, Idle_Lantern_Loop …) belirlendi | Yöresel giysi: doğrulanmış kaynak olmadan yapılmaz |

---

## 13. Veri lisansları ve atıflar

Metinler `ortak/atiflar.ts`'te birebir durur. Künye ekranı bunları ve modellerin `bilgi.json` dosyalarındaki lisans satırlarını gösterir. **Web ve mobil her dağıtımda zorunludur.**

- **Copernicus DEM (GLO-30)**
  - EULA Madde 6(b), uyarlanmış veri için: "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved"
  - Madde 6(c), sorumluluk reddi; aslı ve Türkçesi birlikte:
    - "The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30"
    - "Copernicus programından yasa gereği ya da görevlendirme yoluyla sorumlu olan kuruluşlar, Copernicus WorldDEM-30'un herhangi bir kullanımından doğan hiçbir sorumluluk üstlenmez."
  - Madde 6(d): oyun resmî bir onay izlenimi vermez.
  - Lisans metni: `araclar/onbellek/dem/lisans/glo30_eula_F.pdf`.
- **ESA WorldCover 2021 v200 ve S2 RGBNIR kompoziti (CC BY 4.0):** "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium". Kaynak: Zanaga vd. 2022, doi:10.5281/zenodo.7254221.
- **OpenStreetMap (ODbL 1.0):** "© OpenStreetMap katkıda bulunanları"
- **OpenTopography:** Veri kümesi DOI'si 10.5069/G9028PQB. Kullanım şartları ve atıf politikası **okunmadı** (risk).
- **CC0 olanlar** (atıf zorunlu değil, izlenebilirlik için listelenir): Poly Haven dokuları ve HDRI'leri, Quaternius UAL1 ve UAL2, MakeHuman sistem varlıkları.
- **Yazı tipi:** Alegreya, SIL OFL 1.1 (`statik/lisanslar/OFL.txt`).
- **İleride:** Microsoft Global ML Building Footprints (CDLA-Permissive-2.0); CMU mocap, kullanılırsa teşekkür metniyle.

---

## 14. Riskler

| # | Risk | Önlem |
|---|---|---|
| 1 | Saray ölçüleri eksik ve çelişkili: minare, kubbe ve kat yükseklikleri yok; 115 × 50 ≠ 7.600 m²; avlu ölçüsü çelişiyor | v0 açıkça "taslak"; ölçüler `durum` alanlı; Akok 1961'e erişim (§15-4) |
| 2 | Copernicus bir DSM: kasabadaki binalar arazide kabarıklık olarak duruyor; S2 rengiyle birlikte tuhaf görünebilir | Saray platformu düzeltiliyor; kasaba kabarıklığı ölçülüp raporlanıyor; açma işlemi sonraki dilimde |
| 3 | Görüntü ile fizik arasında sapma (köşegen, satır yönü) | `HUCRE_KOSEGENI` sözleşmede; ışın testi < 1 cm |
| 4 | Float derinlik hedefi + ters Z, three r187'de denenmedi; çıkış geçişi her kareye maliyet ekler | Çözüldü: P1'in derinlik testi geçti; GPU kare süresi iskelet sahnesinde `ters-f32` 3,2 ms, `standart` 3,1 ms (p50) [ölçüldü]; yedek kip `log` |
| 5 | Ağrı Dağı'nın saraydan ya da başlangıç noktasından görünüp görünmediği doğrulanmadı | P4 ufuk açısını raporlar; gerekirse başlangıç değişir |
| 6 | KTX2 aracı bu makinede yok; WebP GPU'da 4–8 kat fazla yer tutuyor | KTX2 CI'da üretilir; telefonda düşük kademe 512/256 dokular |
| 7 | S2 bant sırası ve ölçeği gözlemden çıkarıldı; görüntü 2021 tarihli; dağda kar ve dikiş izleri var | Görsel kalibrasyon; dağ rengi düzeltmesi; kar kuralı |
| 8 | OpenTopography COP30 yolu belgelenmemiş, değişebilir; kullanım şartları okunmadı | sha256 sabit; yerel kopya; kaynak listesi tek dosyada |
| 9 | Yeniden hedefleme kalitesi: T-poz farkı, omuz, diz, ayak kayması | UAL mankeni yer tutucu; her çıktıya gözle bakılır; CMU ikinci kaynak |
| 10 | CI kotası: 2.000 dk/ay, 2 çekirdek; 7 gün kullanılmayan önbellek silinir (Blender ve varlıklar ≈ 700 MB yeniden iner) | Tek iş; süre ölçülür; ödeme yöntemi kararı (§15-10) |
| 11 | Yeni araç zinciri: TS 7 (Go), Vite 8 (Rolldown), Node'un tip soyması | Hepsi bu makinede denendi; ESLint yok |
| 12 | SwiftShader bayrakları Chromium'da kullanımdan kalkıyor; Ubuntu'da denenmedi | Görüntü testi CI'da isteğe bağlı; yerelde zorunlu |
| 13 | Mobil bellek: iOS'ta belgelenmiş sınır yok, jetsam yeniden yükleme döngüsü yapabilir | Kademe tavanları; bağlam kaybında güvenli yeniden yükleme; gerçek telefonla ölçüm |
| 14 | Copernicus 6(c) cümlesi unutulursa lisans ihlali olur | Künye kabul ölçütünde |
| 15 | Kapsam kayması ("GTA gibi" çok geniş) | İlk dilim "yürü, bak, saraya gir" ile sınırlı |
| 16 | Hikâye metinlerinde il sınırı (Ağrı Dağı'nın kuzeyi Iğdır'da olabilir) ve sarayın rakımı doğrulanmadı | Metinde iddia yok; önce birincil kaynak |

---

## 15. Kullanıcıya sorulacak kararlar

Her kararın yanında önerilen varsayılan var. Hiçbiri S0'ı bekletmez.

**Cevaplananlar (2026-12-10):**
- Saray tetiği: kısa, kaynaklı yer bilgisi (köprü yok). 2B: şimdilik kalır, içeriğine dokunulmaz.
- Karakter: kadın ve erkek deneme karakteri birlikte üretilir; kullanıcı görüntülere bakıp seçer.
- Mevsim: yaz öğlesi, kuru bozkır.
- Backend: aynı depo, Node, ilk dilimde yalnız ayrım noktası (kullanıcı sordu, plan bu yönde anlatıldı).
- Depo ve push: kullanıcı `harundursunf/agri-oyun`'u Blender iş akışları için açtırdı ve commit + push iznini açıkça verdi (paket dalları ve `main`; zorla gönderme ve dal silme yok).

**Açık olanlar:**
1. **2B'nin uzun vadeli geleceği** ve "dedenin haritası" kurgusu: kalacak mı, bölge seçimi/hızlı yolculuk mu olacak, kaldırılacak mı?
2. (cevaplandı)
3. **Oyuncu karakteri:**
   - Hikâyede kim olduğu, yaşı (deneme görüntülerinden sonra).
   - Proxy: ≈3 bin üçgenli (hafif, yakında köşeli) mi, ≈27 bin üçgenli mi? İlk Actions çıktısında yan yana bakılır.
   - Sistem paketinde yalnız modern Batılı giysiler var; kabul mü?
4. **Saray:**
   - İlk dilimde "taslak" işaretli kütle modeli kabul mü?
   - Akok 1961 (Türk Arkeoloji Dergisi X/2), Bingöl 1982 ya da Gündoğdu 1991'e erişim mümkün mü? Ölçülü fotoğraf olabilir mi?
   - Bugünkü hâl mi (2009 cam çatısı hâlâ yerinde mi, doğrulanmadı), tarihî hâl mi?
5. **Ağrı Dağı'nın yüksekliği:** DEM 5.118,7 m veriyor, bilinen değer 5.137 m. Varsayılan: arazi olduğu gibi kalır, 5.137 m yalnız kaynaklı yazıda geçer.
6. (cevaplandı: yaz öğlesi, kuru bozkır)
7. **Başlangıç noktası:** saray yolunda saraya 600 m mi, kasaba merkezi mi?
8. **KTX-Software 4.4.2** bu bilgisayara kurulsun mu (Windows, ≈7 MB), yoksa KTX2 yalnız Actions'ta mı üretilsin?
9. **Test telefonu:** Hangi Android ya da iPhone var? iOS şimdi gerekli mi (macOS runner maliyeti)?
10. **GitHub:**
    - Paket dallarına commit ve push izni var mı?
    - Actions'ta ödeme yöntemi yoksa kota (2.000 dk/ay) bitince işler durur; kabul mü?
11. **Dağıtım niyeti:** Ticari mi? Lisans seçimlerini etkiler; NC kaynaklar zaten dışlandı.
12. **Doğubayazıt binaları** (ikinci dilim): Microsoft tabanları ve "tahmin" etiketli kat kuralı mı, yoksa yükseklik doğrulanana kadar beklensin mi?

---

## Ek A: Doğrulanmış sabitler

### A.1 Ham veriler (`araclar/onbellek/`, sha256)

| Dosya | sha256 | Not |
|---|---|---|
| `dem/glo30-opentopo/Copernicus_DSM_10_N39_00_E044_00_DEM.tif` | `611e6b7a5238a3cf041aa337a75c5fb706b3ea276280285c9801f5d75dc2ea2c` | 55.822.780 B, 3601², OpenTopography 2023_1 |
| `dem/glo30/Copernicus_DSM_COG_10_N39_00_E043_00_DEM.tif` | `4ee74a763bf34c5df048a8f024e9a2df3317828b2219f99e643ad0229141a475` | AWS, 3600²; yalnız karşılaştırma için; P2 OpenTopography sürümünü (55.757.427 B) indirir |
| `dem/glo90/Copernicus_DSM_COG_30_N39_00_E044_00_DEM.tif` | `b595d44ba6b0ae3f90933037f5fde9c5cc064e582a66bd9afdbc2568c15892ff` | yedek |
| `worldcover/ESA_WorldCover_10m_2021_v200_N39E042_Map.tif` | `ad78c75e48831ab17d28b5ca08f2dc1d1ac747f1f0152cb30e8abaa75cdf18a0` | 36000², uint8, 1/12000° |
| `osm/dogubayazit-8km.json` | `4a349064bc9c9360ec8e72b5972487362485382bc68e2bf76b965cb73b7c4f78` | 2026-12-10T13:46Z |
| `quaternius-ual/universal_animation_librarystandard.zip` | `18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2` | CC0; https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip |
| `quaternius-ual2/universal_animation_library_2standard.zip` | `ec0e40d6d78fe9aaad59e322f40865a8675c22f0745e291622e54520391a9217` | CC0; https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip |
| `dem/lisans/glo30_eula_F.pdf` | `32049914c37f14e7d53b48d13d74a49e77c030236e2acc7a0df426f9344feba2` | Copernicus EULA |

**İndirilecek ek DEM karoları** (OpenTopography, HEAD ile doğrulandı):

| Karo | Bayt |
|---|---|
| N38E043 | 45.766.869 |
| N38E044 | 56.367.874 |
| N40E043 | 55.340.795 |
| N40E044 | 56.310.321 |

**S2 RGBNIR URL kalıbı:** `https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N{EE}/ESA_WorldCover_10m_2021_v200_N{EE}E{BBB}_S2RGBNIR.tif`
- 12000², 4 bant uint16, nodata 0.
- N39E044 595.955.918 B; altı karonun hepsi var.

**WorldCover URL kalıbı:** `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{EE}E{BBB}_Map.tif` (3°'lik karo, sol alt köşeye göre).

### A.2 DEM gerçekleri

- **Izgara:** 1″ × 1″; piksel yerde ≈ 30,8 m (K-G) × 23,9 m (D-B). Kökeni PixelIsPoint. Nodata etiketi yok, NaN yok.
- **Ağrı Dağı:** GLO-30 zirvesi 5.118,70 m. Konumu Wikidata'nın zirve koordinatıyla (39,701944 K / 44,298333 D, Q72303) aynı piksel. Wikidata'daki 5.137 m değeri kaynaksız. OSM zirve noktası 0,43 km doğuda, orada 5.100,4 m.
- **Diğer noktalar (bilineer):** İshak Paşa 1.936,7 m; Doğubayazıt 1.591,4 m; Meteor Çukuru 1.443,1 m; Ağrı merkez 1.633,0 m; Diyadin kaplıcaları 1.943,7 m.

### A.3 OSM kimlikleri

| Nesne | OSM kimliği | Not |
|---|---|---|
| İshak Paşa Sarayı | relation 1382693 | dış halka way 95822585, 6.200 m²; avlu boşlukları way 1552243788 ve 95822728 |
| Saray camisi | way 1552243794 | |
| Mutfak | way 1552243795 | 105 m² |
| Ana giriş | node 14122206741 | `entrance=main` |
| Doğubayazıt Kalesi | node 1502162942 | |
| Eski Bayezıd Camii | way 304043708 | |
| Ehmedê Xani Türbesi | way 361317175 | |
| İshak Paşa Sarayı yolu | ref 04-28, secondary | sarayın önü `surface=sett` |

### A.4 Ölçülen çalışma zamanı değerleri (bu makine, başsız Edge 158)

- **Çizici:**
  - WebGLRenderer: N=500 çizim çağrısında 2,2–3,2 ms; N=1000'de 3,6 ms.
  - WebGPURenderer: N=500'de 5,2–7,4 ms; N=1000'de 13,6 ms.
- **Uzantılar:** EXT_clip_control var; DEPTH_BITS 24; EXT_disjoint_timer_query_webgl2 var.
- **DecompressionStream:** `deflate-raw` ve `gzip` var, `brotli` yok.
- **Rapier:** init 103 ms; 64² yükseklik alanı ekleme 1,16 ms, 256² 2,98 ms; KCC + adım 0,122 ms/kare; wasm 1,18 MB gz / 0,85 MB br; compat paketi 1,64 MB gz / 1,20 MB br.
- **Skinning ve uzaklık** (orijine göre piksel farkı): 5 km %0,37; 20 km %1,85; 75 km %6,96; 150 km %12,56.
- **miro.glb sıkıştırması:** 19,85 MB → 2,18 MB (OPAQUE/MASK + meshopt + WebP 1024); 9 çizim çağrısı.
- **P1 ölçümleri (2026-12-10, başsız Edge 158, 1280 × 720):** kare süreleri bu makinede (Vega iGPU) tek seferlik ölçüldü, bağımsız doğrulanmadı: GPU'suz uzak sunucuda (SwiftShader) kare süresi anlamsız (orada GPU p50 ≈ 1.050 ms). Bütünleştirmede yerelde GPU ile yinelenecek.
  - `test/renderer.html`, render() başına CPU: WebGLRenderer N=100/500/1000 → 0,34/1,65/3,62 ms; WebGPURenderer (WebGPU arka ucu) → 1,55/4,24/7,63 ms.
  - Derinlik kipleri (iskelet sahnesi, orta): CPU p50 1,3/1,3/1,0 ms, GPU p50 3,2/3,4/3,1 ms (`ters-f32`/`log`/`standart`).
  - `npm run olcum -- --veri ornek --kademe orta --sure 30` (iskelet sahnesi): CPU p50 0,7–1,0 ms, p95 1,3–2,2 ms; GPU p50 2,2 ms; 8 çağrı (gölge dahil).
  - JS: dunya 227,3 KB gz Rapier hariç (ilk 165,2 + ertelenen 62,0); Rapier parçası 1.643 KB gz.

### A.5 Karakter boru hattı

- **Sürümler:** Blender 5.2.5; MPFB 2.0.18; sistem varlıkları `https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip`.
- **Proxy topolojileri:**

  | Proxy | Köşe | Üçgen |
  |---|---|---|
  | male1591 | 1.591 | 3.140 |
  | female1605 | 1.605 | 3.168 |
  | male_generic | 13.652 | 27.300 |
  | female_generic | 13.868 | 27.732 |
- **game_engine iskeleti (53 kemik):** Root > pelvis > spine_01–03 > neck_01 > head; clavicle / upperarm / lowerarm / hand ve 15 parmak kemiği; thigh / calf / foot / ball. Çene ve göz kemiği yok.
- **UAL1 eşlemesi:**

  | UAL1 | game_engine |
  |---|---|
  | DEF-hips | pelvis |
  | DEF-spine.001 / .002 / .003 | spine_01 / 02 / 03 |
  | DEF-neck | neck_01 |
  | DEF-head | head |
  | DEF-shoulder.L | clavicle_l |
  | DEF-upper_arm.L | upperarm_l |
  | DEF-forearm.L | lowerarm_l |
  | DEF-hand.L | hand_l |
  | DEF-f_{index,middle,ring,pinky}.0N.L | {…}_0N_l |
  | DEF-thumb.0N.L | thumb_0N_l |
  | DEF-thigh.L | thigh_l |
  | DEF-shin.L | calf_l |
  | DEF-foot.L | foot_l |
  | DEF-toe.L | ball_l |

  Sağ taraf simetrik.
- **UAL1 klipleri:** dinlenme duruşu T-poz, kalça 0,917 m. Walk_Loop 1,33 s (41 kare, 30 fps). Döngülerde kök ötelemesi sıfır.
- **KTX-Software:** 4.4.2, `KTX-Software-4.4.2-Linux-x86_64.deb`. gltf-transform en az 4.4.0 istiyor.
- **GitHub Actions (gizli depo):** 2 CPU, 8 GB RAM; 2.000 dk/ay; artifact 500 MB; önbellek 10 GB / 7 gün.

### A.6 Saray kaynakları

| Kaynak | Ne için |
|---|---|
| TDV İslâm Ansiklopedisi, Semavi Eyice, c.22 s.542–544: https://cdn2.islamansiklopedisi.org.tr/dosya/22/C22007502.pdf | 50 × 115 m, ≈7.600 m², doğu–batı, giriş doğudan, mutfak ≈100 m² |
| Yıldırım 2011, WIT Press, doi:10.2495/STR110071 | harem +0,8 m, minare kubbenin kuzeybatısında, kireçtaşı kayalık |
| Kültür Portalı: https://www.kulturportali.gov.tr/turkiye/agri/gezilecekyer/shak-pasa-sarayi | 115 × 50 m tesviye alanı |
| Turkish Archaeological News: https://turkisharchaeonews.net/site/ishak-pasha-palace | avlu ölçüleri, kubbe iç çapı > 8 m |
| Bulat 2015, Atatürk Üniv. GSED sy.32 | altı taş türü |
| Ölçekli rölöve: Akok 1961, Türk Arkeoloji Dergisi X/2, s.30–48 | **erişilemedi** |

---

## Ek B: Önerilerden ve değerlendirmeden düzeltilenler

1. **Gölge:** CSM.js yerine SunLight. r187'de SunLight'ın kademe sayısı **2'ye sabit** (`SunLightShadow.js`'te `_cascadeCount = 2`). Önerilerdeki "3 kademeli CSM" bu sürümde yapılamaz.
2. **Ters derinlik:** Varsayılan 24 bit tamsayı tamponda kazanç sağlamaz. Float32 derinlik hedefi ve çıkış geçişi gerekir (§4.5). Değerlendirmede "bu makinede kullanılabilir" denmişti; bu doğru ama tek başına yetmez.
3. **Çarpışma parçası:** "n = 65 sabit" yerine `n = dugumHucre + 1`. Zorunlu ince bölge görüntü ile fiziği her kademede birebir aynı tutar.
4. **Gölge geçişleri bütçede:** Tavanlar gölge geçişleri dahil toplamdır. Arazi gölge düşürmez, yalnız alır.
5. **Ufuk halkası:** 92 × 77 km'lik yakın kutunun güney kenarı saraya 32,7 km uzakta; sis bu kenarı Ağrı Dağı'nı da öldürmeden gizleyemez. Bu yüzden 4 ek DEM karosuyla 123 km'lik z=3 ufuk halkası eklendi. Önerilerdeki "4 kök karo bütün ili kaplıyor" iddiası yanlıştı; bu belgedeki ızgara ili paylarıyla kaplıyor (§4.2).
6. **Örtü verisi WebP alfası yerine `.karo` u8 × 4:** Alfa kanalı veri taşırsa tuvalden okuma ön çarpma yapıp RGB'yi bozar. Kar ayrı bir kanal değil, veriyle ayarlanan bir kural.
7. **Doku karoları:** Düğüm başına ayrı doku yerine tek malzeme ve `DataArrayTexture` havuzları. CDLOD'a geçişi kolaylaştırır.
8. **Sıkıştırma:** deflate-raw ve bayt düzlemleri yerine gzip, sihirli bayt kontrolü ve isteğe bağlı satır deltası. En düşük iOS 16.4.
9. **Kayan orijin:** Yükseklik de kayar (1 km eşik).
10. **2B:** İçeriğine dokunulmaz; "dedenin haritası" metinleri ve kâğıt üslubu 3B'de yok. Kullanıcı kararıyla (2026-12-10) iframe köprüsü kaldırıldı; saray tetiği kısa, kaynaklı yer bilgisi açar.
11. **Saray tabanı:** 50 × 115 = 5.750 m², kaynaklarda ≈7.600 m². Çelişki kayda geçti; kabul ölçütü json'daki değere göre.
12. **TypeScript:** `paths` TS 7'de çalışıyor, yalnız `baseUrl` kaldırıldı. İkisi de kullanılmıyor.
13. **UAL mankeni:** "Doğrulanmadı" değil. 1 mesh, 13.744 üçgen, 53 eklem, 46 klip; doğrudan yer tutucu.
14. **Ağrı Dağı görünürlüğü:** Saraydan görüneceği varsayılmaz; silüet ve azimut testi kasabanın 300 m üstünden yapılır.
15. **P0 boyutu:** Çekirdek, görsel, doğrulama araçları, CI ve sentetik veri S0'dan çıkarılıp paketlere verildi. S0 yalnız sözleşme, saf ortak kod, saplamalar ve taşımadan oluşur.
