# Ağrı — hikâyeli oyun

Ağrı ili üzerine bir oyun. Depoda iki şey var:

- **2B harita prototipi** (`/`): Oyun açılınca kısa bir anlatım geliyor, ardından dedenin haritası kâğıda mürekkeple çiziliyormuş gibi beliriyor; en son dedenin kırmızı mürekkeple çizdiği halkalar çıkıyor. İlçeler seçilip içine girilebiliyor. Doğubayazıt'ta dedenin üç işareti var; 1. işaretin (İshak Paşa Sarayı) sahnesi oynanabiliyor. Prototip şimdilik olduğu gibi kalıyor; içeriği değiştirilmiyor (MIMARI.md §0).
- **3B açık dünya** (`/dunya/`): Gerçek yükselti verisinden gelen arazide, üçüncü şahıs kamerayla yürünen bir dünya. İlk dilim "Doğubayazıt v0": yürüyerek İshak Paşa Sarayı'na çıkmak. Çekirdek, ışık ve atmosfer (P1) yazıldı: [web/dunya/src/cekirdek/README.md](web/dunya/src/cekirdek/README.md). Arazi, oyuncu ve içerik henüz iskelet (analitik test yüzeyi, kapsül oyuncu); paketler sırayla gerçek parçaları yazıyor.

Mimari, kararlar ve nedenleri: [MIMARI.md](MIMARI.md). Nasıl katkı verilir, kim neye dokunur: [KATKI.md](KATKI.md). Görsel kararlar: [TASARIM.md](TASARIM.md).

## Çalıştırma

Gerekli: Node.js 24 veya üstü. Görüntü ve senaryo araçları için kurulu Microsoft Edge (tarayıcı indirilmez).

```
npm ci              # bağımlılıklar (postinstall three'den statik/basis/ kopyalar)
npm run dev         # geliştirme sunucusu (Vite; adresi konsola yazar)
npm run build       # dist/ (üç sayfa: 2B, 3B dünya, model önizleme)
npm start           # dist/'i sunar: http://localhost:3000  (önce npm run build)
```

Geliştirirken işe yarayan adresler:

| Adres | Ne yapar |
|---|---|
| `/?atla` | 2B: açılışı atlar, harita hazır gelir |
| `/?atla&ilce=dogubayazit` | 2B: doğrudan bir ilçeye girer (`merkez`, `patnos`, `diyadin`, `eleskirt`, `hamur`, `taslicay`, `tutak`) |
| `/?oto` | 2B: anlatımı beklemeden çizim animasyonunu başlatır |
| `/?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi` | 2B: doğrudan bir sahneyi açar |
| `/?sifirla` | 2B: kayıtlı ilerlemeyi (damgalar, eşyalar) siler |
| `/dunya/?veri=ornek` | 3B: analitik test yüzeyi, ağ gerekmez. WASD/oklar yürür, Shift koşar, fareyle sürükleyince kamera döner, Esc menü ve künye |
| `/dunya/?test&veri=ornek` | 3B: test kipi; `<html data-durum>` ve `window.__agriTest` açılır |
| `/dunya/?veri=ornek&kalite=dusuk` | 3B: kalite kademesi (`dusuk`, `orta`, `yuksek`) |
| `/dunya/?veri=ornek&kamera=ust` | 3B: bölgenin test kamerasından sabit bakış |
| `/dunya/?veri=ornek&derinlik=log` | 3B: derinlik kipi (`ters-f32` varsayılan, `log`, `standart`) |
| `/dunya/?veri=ornek&ton=agx` | 3B: ton eşleme karşılaştırması (`aces` varsayılan, `agx`, `notr`) |
| `/test/gorsel.html` | Işık ve atmosfer denemesi: analitik yüzeyde saraydan uzak dağa bakış (yalnız `npm run dev`) |
| `/test/renderer.html` | WebGL / WebGPU çizici ölçümü (yalnız `npm run dev`) |
| `/dunya/` | 3B: gerçek veri (`statik/dunya/v1/`); veri üretilmeden açılmaz, hata iletisi `?veri=ornek`'i önerir |

Bütün URL parametreleri: MIMARI.md §6.9.

## Komutlar

| Komut | Ne yapar | Durum |
|---|---|---|
| `npm run tip` | TypeScript tip denetimi (iki tsconfig) | çalışıyor |
| `npm test` | birim testleri (`node --test`) | çalışıyor |
| `npm run goruntu -- --sayfa "dunya/?test&veri=ornek"` | başsız Edge ile ekran görüntüsü; konsol hatasında 1 ile çıkar | çalışıyor |
| `npm run senaryo -- iskelet` | 3B iskeleti açar, oyuncuyu yürütür, konumu denetler | çalışıyor |
| `npm run senaryo -- 2b` | 2B'nin üç görüntüsünü taban görüntüleriyle piksel piksel karşılaştırır (fark 0 olmalı) | çalışıyor |
| `npm run harita` | `araclar/veri/agri-ham.json` → `statik/veri/harita.json` (2B) | çalışıyor |
| `npm run sentetik` | analitik yüzeyden sentetik karolar | saplama (P4) |
| `npm run arazi`, `npm run denetle:arazi` | yükseklik verisi | saplama (P2) |
| `npm run yuzey`, `npm run denetle:yuzey` | renk, örtü, doku, gök | saplama (P3) |
| `npm run olcum -- --kademe orta --sure 30` | betikli yürüyüşte CPU/GPU kare süresi, çağrı, üçgen, inen bayt; `araclar/dogrula/butce.json`'ı aşarsa 1 ile çıkar | çalışıyor |
| `npm run boyut` | derlenmiş 3B sayfanın JS'i (gzip), Rapier ayrı; 300 KB'ı aşarsa, Rapier ilk yüklemeye girerse ya da bir parça 500 kB'ı aşarsa 1 | çalışıyor |
| `npm run senaryo -- cekirdek` | derinlik testi, duraklatma, kalite seçimi, bağlam kaybı, veri yok iletisi, güneş yönü (fiziksel gök ve sentetik HDRI), doku dizisi, 2B farkı (platformun tabanıyla; Linux'ta `--gpu yazilim`) | çalışıyor |
| `npm run model:yer-tutucu` | UAL mankeninden geçici oyuncu | saplama (P5) |
| `npm run model:sikistir`, `npm run model:denetle`, `npm run bulut` | bulut modelleri | saplama (P7) |

Saplama betikleri "henüz yazılmadı" der ve 2 ile çıkar (`sentetik` 0 ile çıkar).

## Klasörler

```
web/                      Vite kökü
  index.html, css/, js/, fonts/   2B prototip (değişmez)
  dunya/                  3B dünya: index.html, dunya.css, src/ (modüller, MIMARI.md §6)
  deneme/model.html       model önizleme (P7)
  test/                   çizici ölçümü ve ışık denemesi (P1; yalnız geliştirme sunucusunda)
ortak/                    tarayıcıda ve Node'da çalışan saf TypeScript: veri sözleşmesi, ızgara, UTM, .karo biçimi, atıflar
statik/                   olduğu gibi kopyalanan dosyalar: veri/harita.json, lisanslar/OFL.txt; üretilen dünya verisi (git dışı)
araclar/                  Node araçları: veri boru hatları, doğrulama (dogrula/), 2B harita üretimi
  veri/                   elle yazılan veri: agri-ham.json, bolgeler.json, saray-olculer.json
  _arastirma/             araştırmadan kurtarılan betikler ve görüntüler (salt referans)
.github/workflows/        dogrula.yml (main'e push, PR, elle: tip, test, derleme); karakter, saray (elle)
server.js                 dist/'i sunan statik sunucu; /api bugün 404 (backend sonra)
```

Git'e girmeyenler: `node_modules/`, `dist/`, `ciktilar/` (ölçüm ve görüntü çıktıları), `statik/dunya/` ve `statik/basis/` (üretilir), `araclar/onbellek/` (ham indirmeler).

## Veri ve lisanslar

- İlçe sınırları: geoBoundaries (gbOpen, TUR ADM2), kaynağı OpenStreetMap. ODbL 1.0
- Murat Nehri, göller, Van Gölü kıyısı, yerleşimler, İshak Paşa Sarayı, Meteor Çukuru, Diyadin Kaplıcaları: OpenStreetMap (Overpass API). ODbL 1.0
- 2B haritada "© OpenStreetMap katkıda bulunanları" yazısı bulunmalı (sağ alt köşede var).
- Yazı tipi: Alegreya / Alegreya SC, SIL Open Font License 1.1 (`statik/lisanslar/OFL.txt`)
- 3B dünyanın veri atıfları (Copernicus DEM, ESA WorldCover, OpenStreetMap, OpenTopography, CC0 varlıklar) `ortak/atiflar.ts`'te birebir durur ve 3B menüsündeki künyede gösterilir (MIMARI.md §13).
