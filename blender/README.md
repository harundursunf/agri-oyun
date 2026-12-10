# P7 · Bulut modelleri (Blender + MPFB, GitHub Actions)

Oyuncu karakterleri ve İshak Paşa Sarayı v0 kütle modeli bu depoda, GitHub Actions'ta Blender 5.2.5 ile üretilir;
bu bilgisayarda Blender çalışmaz (MIMARI.md §0, §8). Çıktılar sıkıştırılıp bütçeye göre denetlenir ve
`statik/model/` altına konur.

## Dosyalar

| Dosya | Ne yapar |
|---|---|
| `blender/oyun-karakter.py` | MPFB 2.0.18 ile karakter kurar: `game_engine` iskeleti (53 kemik), düşük poligonlu vekil ağ (`female1605`, `male1591`) ya da karşılaştırma için `*_generic`, göz `low-poly`, diş ve dil yok, GAMEENGINE malzemeleri. Vekil ağ oluşmazsa ya da bir giysi giydirilemezse hata verir. Giysi altındaki gövde üçgenleri silinir (`bake_modifiers_remove_helpers`). Saç, kaş, kirpik MASK (`Math ROUND`), diğerleri OPAQUE ve tek yüzlü. UAL1'in 4 klibini yeniden hedefler, Blender 5 channelbag API'siyle anahtarlar, NLA'ya koyar, GLB'ye aktarır, `bilgi.json` yazar. Bir koşuda birden çok karakter. |
| `blender/yeniden-hedef.py` | Yeniden hedefleme, saf Python (bpy yok). UAL1 GLB'sini kendisi okur, dünya uzayında `Qw = Qsrc · Qs_ref⁻¹ · Qt_ref`, hiyerarşi sırasıyla yerel dönüş, kalça yüksekliği oranı k, yatay kök ötelemesi yok, ayak tabanı zemine oturtulur, kuaterniyon işaret sürekliliği. T-pozu MPFB `t-pose.json`; kol ve bacağın uzun kemikleri kaynağın T-pozuna hizalanır. Adım hızı yere basan ayağın kayma hızının ortancası. Öz sınama: `python -I blender/yeniden-hedef.py --sina <AnimationLibrary_Godot_Standard.glb>` |
| `blender/mh.py` | KürtçeReels `mh.py`'deki `hazirla`, `bul`, `parcalar`'ın kopyası; vekil ağlar `.proxy` uzantısıyla listelenir (KürtçeReels `insan.py`'deki `.mhclo` hatası düzeltildi), zip açarken yol denetimi. |
| `blender/saray.py` | Saray v0 kütle modeli. Geometri saf Python: yerelde `python -I blender/saray.py --sina araclar/veri/saray-olculer.json` denetler. Blender'da malzeme, UV ve dışa aktarma. |
| `.github/workflows/karakter.yml`, `saray.yml` | `workflow_dispatch`, tek iş, `timeout-minutes` 30 / 15, `concurrency: blender`. Önbellekler (`blender-5.2.5`, `mpfb-2.0.18-sistem-2`, `anim-ual-oga-2025-04`, `polyhaven-saray-…`) indirmeden hemen sonra kaydedilir. MPFB sha256, UAL sha256, KTX-Software sha1, Poly Haven md5 ile doğrulanır. Artifact yalnız GLB, `bilgi.json`, `inspect.md`; 2 gün. |
| `araclar/bulut.mjs` | Tetikle, bekle, indir, süreyi `ciktilar/bulut/sure.json`'a yaz (KürtçeReels'teki kopyadan; `DEPO = 'harundursunf/agri-oyun'`). |
| `araclar/model/sikistir.ts` | Normal haritaları 512, diğerleri 1024; `gltf-transform optimize --compress meshopt --simplify false` WebP (`<ad>.glb`) ve KTX2 (`<ad>.ktx2.glb`); alfa eşiği, kaş/kirpik doku rengi, renk çarpanı `bilgi.json`'dan; glTF doğrulayıcı; `inspect --format md`. |
| `araclar/model/denetle.ts`, `butce.json` | Bütçe denetimi (MIMARI.md §8.5). |
| `araclar/veri/karakterler.json` | `deneme-kadin`, `deneme-erkek` kayıtları (fenotip, ten, saç, kaş, kirpik, giysi, renkler). |
| `araclar/veri/saray-olculer.json` | Kaynaklı ölçüler (`olculer`) ve kütle modelinin kaynaksız tahminleri (`model_v0`, hepsi `tahmin`). |
| `web/deneme/model.html`, `model.ts` | Model önizleme: `?model=a.glb[,b.glb]&klip=yuru&kare=0,0.25,0.5,0.75&gorunum=on,yan,ucceyrek,yuz,kus&carp=1`. `window.__agriTest.model.sinirKutusu()`, `.paneller()`. |
| `araclar/dogrula/senaryolar/model.ts` | `npm run senaryo -- model`: her karakterin önden, yandan, üç çeyrek, yüz ve yürüme karelerini `ciktilar/model/` altına yazar; boy 1,5–2,0 m ve ayakların zemine bastığını denetler. |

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

# denetim ve görüntüler
npm run model:denetle -- statik/model/deneme/oyuncu-male1591.glb --butce oyuncu-hafif
npm run model:denetle -- statik/model/deneme/oyuncu-male_generic.glb --butce oyuncu-generic
npm run model:denetle -- statik/model/saray.glb --butce saray
npm run goruntu -- --sayfa "deneme/model.html?model=model/deneme/oyuncu-male1591.glb&klip=yuru&kare=0,0.25,0.5,0.75"
npm run senaryo -- model
```

Yerelde `gh` yok; `bulut.mjs durum` aynı bilgiyi (`conclusion`, `createdAt`, `updatedAt`) REST API'den verir.
Kimlik bilgisayarda kayıtlı GitHub girişinden (`git credential fill`) okunur, ekrana yazılmaz.

## Ölçülen değerler

Karakterler (Actions koşusu karakter #3, 48630961850; `statik/model/deneme/`). MB = 10⁶ bayt.

| Model | Üçgen | Çizim | GLB WebP | GLB KTX2 | GPU doku (KTX2 / WebP) | Boy | Adım hızı yuru / kos / hizli_kos (m/s) |
|---|---|---|---|---|---|---|---|
| oyuncu-female1605 | 15.608 | 7 | 0,931 MB | 1,429 MB | 8,0 / 32,2 MB | 1,62 m | 0,976 / 5,276 / 7,938 |
| oyuncu-male1591 | 14.242 | 7 | 0,782 MB | 1,364 MB | 8,0 / 32,2 MB | 1,76 m | 1,116 / 6,016 / 9,059 |
| oyuncu-female_generic | 30.624 | 7 | 1,033 MB | 1,530 MB | 8,0 / 32,2 MB | 1,62 m | aynı |
| oyuncu-male_generic | 29.530 | 7 | 0,885 MB | 1,467 MB | 8,0 / 32,2 MB | 1,76 m | aynı |

- İskelet 53 eklem; köşe başına en çok 4 etki; malzemeler yalnız OPAQUE (gövde, göz, giysi, ayakkabı) ve MASK (saç, kaş, kirpik; çift yüzlü). Dört klip: bekle 2,50 s, yuru 1,33 s, kos 0,93 s, hizli_kos 0,67 s (30 fps).
- Yeniden hedefleme: Blender'ın kendi değerlendirmesi bizim ileri kinematiğimizle 0,0000° ve 0,00 mm farklı (her klipte 4 karede, 53 kemik). Kalça oranı k: kadın 0,907, erkek 1,019. MPFB T-pozunun kaynağa hizalanma düzeltmesi: kadın üst kol 0,7°, ön kol 3,7°, uyluk 4,8°; erkek üst kol 3,2°, ön kol 10,2°, uyluk 4,9°.
- Görüntüde (senaryo `model`): ayak tabanı her klipte zeminden −3,1 … +4,5 cm; dinlenme boyu (iskeletli ağ) 1,620 / 1,762 m.
- Gövde vekil ağı giysi altı silindikten sonra: female1605 3.168 → 2.224, male1591 3.140 → 2.228, female_generic 27.732 → 17.240, male_generic 27.300 → 17.516 üçgen.
- Blender adımı dört karakter için 23 s; KTX2 sıkıştırma ≈ 2,5 dk.

Saray v0 (saray #2, 48630982473; `statik/model/saray.*`): görünen 1.052 üçgen, 4 çizim çağrısı, 17 `carp_*` kutusu;
`taban` düğümü 49,995 × 115,000 m (meshopt nicemlemesi); GLB 0,570 MB (doku hariç 0,042 MB), KTX2 1,222 MB, GPU doku
KTX2 ile 3,5 MB. `bilgi.json`: 4 tahmin, 3 çelişkili ölçü, 17 model tahmini (hepsi kaynaksız, oyun metninde yok).

Actions süreleri (`ciktilar/bulut/sure.json`): karakter #1 5,9 dk (bütçe denetimi kaldı: tek deri beklentisi, erkekte
16.536 üçgen), #2 4,2 dk, #3 4,0 dk, #4 (`--proxy male1591`) 2,1 dk; saray #1 1,0 dk (seçim döngüsünde boş girdi),
#2 2,6 dk iş süresi (karakterin ardından sıraya girdi). Toplam faturalı ≈ 21 dk. İlk koşu Blender (384 MB),
MakeHuman sistem paketi ve UAL'ı indirip önbelleğe aldı; sonrakiler önbellekten.

## Bilinen sınırlar

- **Saç çizgisi sert.** MakeHuman saçları alfa karışımı için çizilmiş; MASK'ta alın çizgisi keskin kalıyor. Önizleme
  sayfası MASK malzemelerde `alphaToCoverage` açar; oyunda da açılmalı (P5/P1'e not).
- **Kaş ve kirpik:** paketteki siyah çizgi dokuları eşikle kesilince kapkara ve sert, yüksek eşikte görünmez oluyordu.
  `sikistir.ts` bu dokuların RGB'sini karakterin kaş rengine çeker (alfa korunur), eşikler `karakterler.json`'da.
- **Göz:** paketteki `brown` irisi kırmızıya çalıyordu; `brownlight` (ela) kullanılıyor.
- **Klipler stilize:** Quaternius `Jog_Fwd_Loop` ve `Sprint_Loop` ayak hızlarına göre 5–9 m/s; oyunda
  `timeScale = hız / adimHizi` (MIMARI.md §6.7). Yürürken eller yumruk (kaynak klip öyle).
- **Deri sayısı:** meshopt nicemlemesi ters bağ matrislerine her ağın nicemleme dönüşümünü katar; GLB'de 7 deri var,
  hepsi aynı 53 eklemi aynı sırayla kullanır (denetim bunu arar).
- **KTX2 doğrulayıcı uyarısı:** `image/ktx2` için VALUE_NOT_IN_LIST (KHR_texture_basisu); hata değil.
- **Düşük poligonlu yüz** (1605/1591) köşeli; generic daha yumuşak ama üçgeni iki katı. Karşılaştırma görüntüleri
  `ciktilar/model/karsilastir-*.png`.
- **oyuncu.glb yok:** adı ve kimliği kullanıcı seçtikten sonra belirlenir; o zamana kadar oyun `yer-tutucu.glb` kullanır.
- **Saray v0 bir kütle modeli:** pencere, kemer, süsleme yok; taç kapı düz lentolu bir geçit; yükseklikler tahmin;
  avlu, cami ve mutfak yerleşimi OSM'den oranlandı. OSM dış halkasının en küçük dikdörtgeninde uzun eksen azimutu
  girişe doğru 115,0° çıktı (eski notta ≈65° yazıyordu); yerleşim yönü P2/P6'nın.
- **Önizleme ışığı** inceleme içindir (güneş 55°); oyunun yaz öğlesi ışığı P1'in.
