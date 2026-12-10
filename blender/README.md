# P7 · Bulut modelleri (Blender + MPFB, GitHub Actions)

Oyuncu karakterleri ve İshak Paşa Sarayı v0 kütle modeli bu depoda, GitHub Actions'ta Blender 5.2.5 ile üretilir;
bu bilgisayarda Blender çalışmaz (MIMARI.md §0, §8). Çıktılar sıkıştırılıp bütçeye göre denetlenir ve
`statik/model/` altına konur.

## Dosyalar

| Dosya | Ne yapar |
|---|---|
| `blender/oyun-karakter.py` | MPFB 2.0.18 ile karakter kurar: `game_engine` iskeleti (53 kemik), düşük poligonlu vekil ağ (`female1605`, `male1591`) ya da karşılaştırma için `*_generic`, göz `low-poly`, diş ve dil yok, GAMEENGINE malzemeleri. Vekil ağ oluşmazsa ya da bir giysi giydirilemezse hata verir. Giysi altındaki gövde üçgenleri silinir (`bake_modifiers_remove_helpers`). Saç, kaş, kirpik MASK (`Math ROUND`), diğerleri OPAQUE ve tek yüzlü. **Paçanın içinde kalan ayakkabı yüzleri silinir** (MakeHuman ayakkabılarındaki çorap parçası ≈21 cm'ye çıkıyor, dar kotun içinden görünüyordu). **Zemin:** dinlenmede ayakkabı tabanı z = 0 (iskelet kaldırılır); her klipte iskeletli ağ her karede değerlendirilir, en alt nokta 0'a gelecek biçimde kalça yeniden çözülür; ±5 mm dışında hata. UAL1'in 4 klibini yeniden hedefler, Blender 5 channelbag API'siyle anahtarlar, NLA'ya koyar, GLB'ye aktarır, `bilgi.json` yazar (doku düzeltmeleri, oyun hızlarında timeScale, paça ve zemin raporu dahil). Bir koşuda birden çok karakter. |
| `blender/yeniden-hedef.py` | Yeniden hedefleme, saf Python (bpy yok). UAL1 GLB'sini kendisi okur, dünya uzayında `Qw = Qsrc · Qs_ref⁻¹ · Qt_ref`, hiyerarşi sırasıyla yerel dönüş, kalça yüksekliği oranı k, yatay kök ötelemesi yok, ayak tabanı zemine oturtulur (`zemin_ek`: Blender'ın ölçtüğü ağ tabanı düzeltmesi), kuaterniyon işaret sürekliliği. T-pozu MPFB `t-pose.json`; kol ve bacağın uzun kemikleri kaynağın T-pozuna hizalanır. Adım hızı yere basan ayağın kayma hızının ortancası. Öz sınama: `python -I blender/yeniden-hedef.py --sina <AnimationLibrary_Godot_Standard.glb ya da UAL1 zip>` |
| `blender/mh.py` | KürtçeReels `mh.py`'deki `hazirla`, `bul`, `parcalar`'ın kopyası; vekil ağlar `.proxy` uzantısıyla listelenir (KürtçeReels `insan.py`'deki `.mhclo` hatası düzeltildi), zip açarken yol denetimi. |
| `blender/saray.py` | Saray v0 kütle modeli. Geometri saf Python: yerelde `python -I blender/saray.py --sina araclar/veri/saray-olculer.json` denetler. Blender'da malzeme, UV ve dışa aktarma. Taç kapıda geçidi içine alan, iki düz parçalı sivri tepeli derin niş. |
| `.github/workflows/karakter.yml`, `saray.yml` | `workflow_dispatch`, tek iş, `timeout-minutes` 30 / 15, `concurrency: blender`. Önbellekler (`blender-5.2.5`, `mpfb-2.0.18-sistem-2`, `anim-ual-oga-2025-04`, `polyhaven-saray-…`) indirmeden hemen sonra kaydedilir. MPFB sha256, **MakeHuman sistem paketi sha256** (ilk indirmeden sabitlendi; önbellekten gelen dosya da her koşuda denetlenir), UAL sha256, KTX-Software sha1, Poly Haven md5 ile doğrulanır. Artifact yalnız GLB, `bilgi.json`, `inspect.md`; 2 gün. |
| `araclar/bulut.mjs` | Tetikle, bekle, indir, süreyi `ciktilar/bulut/sure.json`'a yaz (KürtçeReels'teki kopyadan; `DEPO = 'harundursunf/agri-oyun'`). İçe aktarılınca çalışmaz; `karakterGirdileri`, `sureKaydi`, `sureEkle` dışa açık (`bulut.test.ts`). |
| `araclar/model/sikistir.ts` | Ön işlem (`deri.ts`): logo yaması (`doku_temizle`), kaş ve saç çizgisinin deriye işlenmesi (`deriye_isle`; kaş parçası GLB'den çıkar), kirpiğin tek renge çekilmesi (`doku_rengi`); alfa eşiği, renk çarpanı. Normal haritaları 512, diğerleri 1024; `gltf-transform optimize --compress meshopt --simplify false` WebP (`<ad>.glb`) ve KTX2 (`<ad>.ktx2.glb`); glTF doğrulayıcı; `inspect --format md`. |
| `araclar/model/doku.ts`, `deri.ts` | Doku hesapları (saf; `doku.test.ts`) ve glTF belgesi üzerinde uygulaması: yama, tek renk, en yakın yüzey noktası ızgarası, ince parça (kulak) bulma, gövde UV'sine izdüşüp yumuşak alfa ile boyama. |
| `araclar/model/denetle.ts`, `butce.json` | Bütçe denetimi (MIMARI.md §8.5). Bütçe mantığı dosya okumayan `butceDenetle` işlevinde (`denetle.test.ts`). |
| `araclar/model/blender-oz-sinama.test.ts` | `npm test` içinde `saray.py --sina` ve `yeniden-hedef.py --sina` (Python 3 yoksa atlanır; ikincisi UAL1 zip'i önbellekte yoksa atlanır). |
| `araclar/veri/karakterler.json` | `deneme-kadin`, `deneme-erkek` kayıtları (fenotip, ten, saç, kaş, kirpik, giysi, renkler) ve ortak ayarlar: `logolu_varliklar`, `doku_temizle`, `deriye_isle`, `paca_payi_m`, `oyun_hizlari`. |
| `araclar/veri/saray-olculer.json` | Kaynaklı ölçüler (`olculer`) ve kütle modelinin kaynaksız tahminleri (`model_v0`, hepsi `tahmin`). |
| `web/deneme/model.html`, `model.ts` | Model önizleme: `?model=a.glb[,b.glb]&klip=yuru&kare=0,0.25,0.5,0.75&gorunum=on,yan,arka,ucceyrek,yuz,kus&carp=1`. Çerçeve dinlenme duruşu ile klibin bütün karelerini kapsar; gölge sapması sahne boyuyla ölçeklenir; anizotropik süzme; zemin modelin y = 0 yüzeyinin biraz altında. `window.__agriTest.model.sinirKutusu()`, `.paneller()`, `.klipTabani(i)` (30 fps'lik her karede iskeletli ağın en alt / üst noktası). |
| `araclar/dogrula/senaryolar/model.ts` | `npm run senaryo -- model`: her karakterin önden, yandan, arkadan, üç çeyrek, yüz, yürüme kareleri ve yürüme / koşu / hızlı koşu şeritleri `ciktilar/model/` altına; boy 1,5–2,0 m; dinlenmede ve her klibin her karesinde ayakkabı tabanı 0 ± 1 cm. |

## Çalıştırma

```
# ağa çıkmadan dispatch yükü
node araclar/bulut.mjs --kuru karakter --proxy male1591
node araclar/bulut.mjs --kuru saray

# bulutta üret, bekle (en çok 9 dk; süre dolarsa `npm run bulut -- bekle <kimlik>`), indir ve statik/model'e koy
npm run bulut -- karakter --yerlestir                      # deneme-kadin ve deneme-erkek, generic karşılaştırmayla
npm run bulut -- karakter --proxy male1591 --yerlestir     # tek karakter
npm run bulut -- saray --yerlestir
npm run bulut -- durum <kimlik>                            # conclusion, createdAt, updatedAt
npm run bulut -- log <kimlik>

# denetim ve görüntüler (ağır olanlar uzakta: node c:/agrioyun/araclar/uzak.mjs "<komut>" --dal paket/p7-bulut)
npm run model:denetle -- statik/model/deneme/oyuncu-male1591.glb --butce oyuncu-hafif
npm run model:denetle -- statik/model/deneme/oyuncu-male_generic.glb --butce oyuncu-generic
npm run model:denetle -- statik/model/saray.glb --butce saray
npm run goruntu -- --sayfa "deneme/model.html?model=model/deneme/oyuncu-male1591.glb&klip=yuru&kare=0,0.25,0.5,0.75"
npm run senaryo -- model
```

Yerelde `gh` yok; `bulut.mjs durum` aynı bilgiyi (`conclusion`, `createdAt`, `updatedAt`) REST API'den verir.
Kimlik bilgisayarda kayıtlı GitHub girişinden (`git credential fill`) okunur, ekrana yazılmaz.

## Ölçülen değerler

Karakterler (Actions koşusu karakter #7, 48651774044; `statik/model/deneme/`). MB = 10⁶ bayt.

| Model | Üçgen | Çizim | GLB WebP | GLB KTX2 | GPU doku (KTX2 / WebP) | Boy | Adım hızı yuru / kos / hizli_kos (m/s) |
|---|---|---|---|---|---|---|---|
| oyuncu-female1605 | 15.132 | 6 | 0,864 MB | 1,403 MB | 7,7 / 30,8 MB | 1,62 m | 0,976 / 5,276 / 7,938 |
| oyuncu-male1591 | 13.688 | 6 | 0,745 MB | 1,335 MB | 7,7 / 30,8 MB | 1,76 m | 1,116 / 6,016 / 9,059 |
| oyuncu-female_generic | 30.148 | 6 | 0,967 MB | 1,507 MB | 7,7 / 30,8 MB | 1,62 m | aynı |
| oyuncu-male_generic | 28.976 | 6 | 0,849 MB | 1,439 MB | 7,7 / 30,8 MB | 1,76 m | aynı |

- İskelet 53 eklem; köşe başına en çok 4 etki; malzemeler yalnız OPAQUE (gövde, göz, giysi, ayakkabı) ve MASK (saç, kirpik; çift yüzlü). Kaş gövde dokusuna işlendi, ayrı parça değil. Dört klip: bekle 2,50 s, yuru 1,33 s, kos 0,93 s, hizli_kos 0,67 s (30 fps).
- Zemin: dinlenmede ayakkabı tabanı 0 (iskelet kadında 11,2, erkekte 16,9 mm kaldırıldı). Kemikle oturtulan kliplerde ayakkabı 8,7–14,5 mm gömülüyordu; ağ tabanı düzeltmesinden sonra Blender'da her klibin en alt noktası 0,0 mm, tarayıcıda (senaryo `model`, 30 fps'lik bütün kareler) −0,1 … +0,3 mm.
- Paça: kot paçası kadında 8,1–9,5 cm, erkekte 6,5–8,2 cm yükseklikte; paçanın 1,2 cm üstündeki ayakkabı yüzleri silindi (kadın 142, erkek 181; ayakkabı 1.532 → 1.390 / 1.351 yüz).
- Yeniden hedefleme: Blender'ın kendi değerlendirmesi bizim ileri kinematiğimizle 0,0000° ve 0,00 mm farklı (her klipte 4 karede, 53 kemik). Kalça oranı k (zemin tabana göre): kadın 0,919, erkek 1,037.
- Gövde vekil ağı giysi altı silindikten sonra: female1605 3.168 → 2.224, male1591 3.140 → 2.228, female_generic 27.732 → 17.240, male_generic 27.300 → 17.516 üçgen.

Saray v0 (saray #3, 48647067265; `statik/model/saray.*`): görünen 1.088 üçgen, 4 çizim çağrısı, 19 `carp_*` kutusu;
`taban` 50 × 115 m (± nicemleme); GLB 0,571 MB (doku hariç 0,044 MB), KTX2 1,224 MB, GPU doku KTX2 ile 3,5 MB;
`model:denetle -- --butce saray` geçer. `bilgi.json`: 4 tahmin, 3 çelişkili ölçü, 17 model tahmini (hepsi kaynaksız,
oyun metninde yok).

Actions süreleri (`ciktilar/bulut/sure.json`, faturalı): karakter #1–#4 17 dk, saray #1–#2 4 dk; doğrulamadaki karakter
#5 3 dk; düzeltmelerde karakter #6 5 dk, #7 4 dk, saray #3 3 dk. Uzak doğrulama koşuları (`araclar/uzak.mjs`) ayrıca.

## Görsel kalite: kullanıcı seçerken bilmesi gereken

Bu iki karakter **MakeHuman'ın varsayılan kalitesinde deneme karakterleridir; "GTA gibi pro" görünüm değildir.**
Görüntülere bakıp seçerken şunlar akılda tutulmalı:

- **Yüz düşük poligonlu ve köşeli.** female1605 / male1591 vekil ağında bütün gövde ≈3,1 bin üçgen; generic sürüm (≈27 bin)
  yüzü biraz yumuşatıyor ama belirgin bir fark yok (`karsilastir-*.png`).
- **Ciltte normal ya da pürüzlülük haritası yok.** MakeHuman CC0 tenlerinde yalnız renk dokusu var; cilt düz ve plastik
  duruyor. Gözenek, alt yüzey saçılması gibi ayrıntı bu kaynakta yok; uydurma bir normal haritası eklenmedi.
- **Saç kart tabanlı ve MASK'lı.** Alın çizgisi saç kartının kenarında hâlâ keskin bir kesim; altına saç rengi işlendiği
  için deri parlaklığı görünmüyor, geçiş eskisinden yumuşak. Kısa saçlı erkekte (short04) saç kulağın üstüne
  yaslandığı için kulağın sırtında hafif koyuluk kalıyor.
- **Kaşlar** artık deriye yumuşak alfa ile işlenmiş (yapıştırma çıkartma görünümü gitti), ama doku çözünürlüğü yakın
  çekimde düşük.
- **Giysi** MakeHuman paketinden: logolar silindi (kadında göğüs, erkekte göğüs, sırt ve kol); kadının tişörtünde
  turuncu biyeler duruyor. Ayakkabı ikisinde de sade kahverengi deri (`shoes02`): `shoes05` ve `shoes06` marka deseni
  taşıdığı için kullanılmıyor (`karakterler.json` `logolu_varliklar`).
- Yürürken eller yumruk (kaynak klip öyle).

"Pro" görünüm için kaynak değişmeli: taranmış ya da elle modellenmiş, normal / pürüzlülük haritalı bir karakter (ör.
CC0 ya da açık lisanslı bir oyun karakteri), alfa karışımlı saç kartları + TAA, yüz için daha yoğun ağ. Bu, kullanıcı
kararı ve ayrı bir iş paketi (MIMARI.md §15).

## Klip hızları ile oyun hızları

MIMARI.md §6.7'deki hızlar [oyun ayarı]: yürü 1,4, koş 3,5, hızlı koş 6 m/s. UAL1 kliplerinin kendi (yere basan ayak)
hızları kaynak iskelette ölçüldü (`yeniden-hedef.py --sina`): Walk_Loop 1,05, Jog_Fwd_Loop 5,90, Sprint_Loop 8,90 m/s.
`Jog_Fwd_Loop` adına rağmen arka bacağı neredeyse yatay, uzun adımlı bir koşu; UAL1 ve UAL2'de daha yavaş bir koşu klibi
yok (UAL2'de yalnız Walk_Carry_Loop ve Zombie_Walk_Fwd_Loop). `bilgi.json` `oyun_hizlari`:

| Klip | Oyun hızı | Adım hızı kadın / erkek | timeScale kadın / erkek |
|---|---|---|---|
| yuru | 1,4 | 0,976 / 1,116 | 1,43 / 1,25 |
| kos | 3,5 | 5,276 / 6,016 | 0,66 / 0,58 |
| hizli_kos | 6,0 | 7,938 / 9,059 | 0,76 / 0,66 |

timeScale ≈0,6'da koşu ağır çekim görünür; 1'de tutulursa ayak kayar. P5 / bütünleştirme için seçenekler: (a) hız
tablosu klibe uysun (koş ≈5,3–6,0, hızlı koş ≈8–9 m/s); (b) hızlı koş ← Jog_Fwd_Loop (6 m/s'de timeScale ≈1,0–1,1),
koş için yürüme ile koşu arasında eşzamanlı karışım (AnimationMixer ağırlıkları); (c) başka bir CC0 kaynaktan doğal
hızlı bir koşu klibi. Karar bu paketin değil; P7 yalnız ölçümü ve `bilgi.json` alanlarını verir.

## Bilinen sınırlar

- **Deri sayısı:** meshopt nicemlemesi ters bağ matrislerine her ağın nicemleme dönüşümünü katar; GLB'de 6 deri var,
  hepsi aynı 53 eklemi aynı sırayla kullanır (denetim bunu arar).
- **KTX2 doğrulayıcı uyarısı:** `image/ktx2` için VALUE_NOT_IN_LIST (KHR_texture_basisu); hata değil.
- **MASK kenarları:** önizleme MASK malzemelerde `alphaToCoverage` açar; oyunda da açılmalı (P5/P1'e not).
- **Göz:** paketteki `brown` irisi kırmızıya çalıyordu; `brownlight` (ela) kullanılıyor.
- **oyuncu.glb yok:** adı ve kimliği kullanıcı seçtikten sonra belirlenir; o zamana kadar oyun `yer-tutucu.glb` kullanır.
- **Saray v0 bir kütle modeli:** pencere, kemer ve süsleme yok; taç kapı nişi iki düz parçalı bir sivri kemer
  yaklaşımı; yükseklikler ve niş ölçüleri tahmin; avlu, cami ve mutfak yerleşimi OSM'den oranlandı; çatılar da duvar
  taşı dokusuyla örtülü. Önceki görüntüdeki avlu şeritleri önizleme zemininin avlu döşemesiyle aynı düzlemde
  olmasından (derinlik çakışması) ve gölge sapmasından geliyordu; ikisi de önizlemede düzeltildi.
- **Yön:** OSM dış halkasının en küçük dikdörtgeninde uzun eksen azimutu girişe doğru 115,2° (iki kez bağımsız
  hesaplandı; ana giriş düğümü ağırlık merkezinden 111,8°'de). MIMARI.md §5.3'teki ≈65° bunun doğu–batı aynası
  (işaret hatası); düzeltme P1/bütünleştirmenin, yerleşim P2/P6'nın.
- **Önizleme ışığı** inceleme içindir (güneş 55°); oyunun yaz öğlesi ışığı P1'in.
- **Git geçmişi:** `blender/__pycache__/yeniden-hedef.cpython-312.pyc` 0ced185'te yanlışlıkla eklendi, f9f373e'de
  silindi; geçmişte duruyor (zorla gönderme yok). `.gitignore`'a `__pycache__/` eklenmesi P1'e önerildi.
