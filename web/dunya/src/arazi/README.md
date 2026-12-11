# web/dunya/src/arazi: arazi çalışma zamanı (P4)

3B dünyanın zeminini çizer: `.karo` yükseklik karolarından dörtlü ağaç LOD'u, işçide düğüm ağı, renk ve örtü
doku havuzları, tek arazi malzemesi, `yukseklik()` ve fiziğe çarpışma parçaları (MIMARI.md §6.5; arayüz
`AraziSistemi`, §6.4). Ayrıca `araclar/sentetik.ts` ile testlerin ve CI'ın kullandığı sentetik veriyi üretir.

## Dosyalar

| Dosya | Ne yapar |
|---|---|
| `index.ts` | `araziKur(b): AraziSistemi`. Liste okuma, işçiler, LOD her kare, istek kuyruğu, kare bütçeli yerleştirme, yuva (düğüm) önbelleği, zorunlu ince bölge ve çarpışma parçaları, kayan orijin, `yukseklik()`, test kancası |
| `lod.ts` | Dörtlü ağaç seçimi (saf). Bölünme: kamera–kutu uzaklığı < `lodKatsayisi × kenar`; derinlik ≤ veri z + 2 (≤ 10); 3×3 z=10 zorunlu ince bölge; görüş konisi; çocuklar hazır değilse ebeveyn |
| `ornekle.ts` | Catmull-Rom bikübik örnekleme (değer + türev) ve en derin mevcut karonun seçimi (saf) |
| `agKur.ts` | Düğüm ağı (saf): (h+1)² köşe, düğüm merkezine göre Float32 konum, bikübik türevden normal, 2 × aralık derinliğinde etek, paylaşılan indis, köşegen GB-KD; köşe yükseklikleri = `CarpismaParcasi` |
| `isci.ts`, `isciProtokol.ts` | Modül işçi: indirme, gzip (`1f 8b` ise `DecompressionStream`), bayt sınırlı LRU, düğüm ağı, WebP → RGBA (`createImageBitmap`, `colorSpaceConversion: 'none'`, düşükte 256'ya küçültme), mip zinciri, sentetik üretim; tamponlar transfer edilir |
| `onbellek.ts` | Bayt sınırlı LRU (saf) |
| `havuz.ts` | Renk ve örtü havuzu: birer `DataArrayTexture`, katman LRU'su (başvurusu olan çıkmaz), katman katman yükleme |
| `mip.ts` | Renk katmanının sRGB'ye duyarlı mip zinciri (işçide) |
| `malzeme.ts` | Tek `MeshStandardMaterial` + `onBeforeCompile` |
| `detay.ts` | 6 katmanlı detay dokuları (`doku/doku.json` ya da üretim) |
| `kar.ts` | Kar kuralı (JS; aynısı gölgelendiricide) ve varsayılan `KarKurali` [tahmin] |
| `ufuk.ts` | Ufuk açısı ve görünürlük (saf) |
| `sentetikVeri.ts` | Sentetik dünya üreticileri (analitik yüzey; GERÇEK VERİ DEĞİL) |
| `*.test.ts` | `npm test` |
| `araclar/sentetik.ts` | `npm run sentetik` → `statik/dunya/sentetik/**` |
| `araclar/dogrula/senaryolar/arazi.ts` | `npm run senaryo -- arazi --veri sentetik` (kabul senaryosu) ve `node araclar/dogrula/senaryolar/arazi.ts --ufuk v1` (yalnız görünürlük raporu) |

## Çalıştırma

```
npm run sentetik                                   # statik/dunya/sentetik/** (≈ 16 s, 316 dosya, 7,7 MB)
npm test                                           # web/dunya/src/arazi/*.test.ts dahil
npm run senaryo -- arazi --veri sentetik --kademe orta [--gpu yazilim]
npm run senaryo -- arazi --veri v1                 # gerçek veri (P2 [+ P3]) üretildiyse
node araclar/dogrula/senaryolar/arazi.ts --ufuk v1 # Ağrı Dağı görünürlüğü → ciktilar/dogrula/arazi-ufuk.json
```

Sayfa: `/dunya/?veri=sentetik` (ya da `v1`; `ornek`: karolar işçide bellekte üretilir, ağ yok).

URL ekleri (bu paketin):
- `?test&catlak`: arka plan saf magenta, sis kapalı (P1'in görseli de yapar; burada her karede zorlanır, P1'siz de çalışsın diye).
- `?detay=1|0`: detay dokularını zorla aç/kapat. Varsayılan: açık; yalnız yazılım çizicide (SwiftShader,
  llvmpipe) kapalı.

Test kancası (`?test`, `window.__agriTest`): `arazi.ozet`, `arazi.yukseklik(e, n)`,
`arazi.ufukAcisi(konum, azimutlar, enCokM)` (çizilen LOD'da ışın yürütür; dilimdeki düğümleri kurup bekler),
`arazi.bakis(konum, hedef)` (kamerayı test için sabitler; `null, null` bırakır), `arazi.kamera`,
`arazi.anaIs` (ana iş parçacığı süreleri), `arazi.secim`.

## Veri

`b.veriKoku` altında (`dunya/v1/`, `dunya/sentetik/`) MIMARI.md §5.6 düzeni okunur:
- `yuks/liste.json` + `.karo` (zorunlu).
- `renk/liste.json` + 512² WebP (2 piksel önlük, iç 508 piksel karoyu kaplar). **Yoksa** (P3 verisi henüz yok)
  renk işçide yükseklik karosundan üretilir: eğim ve yükseklikten doğal toprak/kaya/kar renkleri; tarla ve
  yerleşim UYDURULMAZ.
- `ortu/liste.json` + `.karo` (R otlak, G çıplak, B tarla, A yapılaşmış/yol). Yoksa yükseklikten üretilir.
  Kar kuralı `ortu/liste.json` → `uretim.parametre.kar` (`KarKurali`); yoksa `kar.ts`'teki varsayılan [tahmin].
- `doku/doku.json`: biçimi sözleşmede yok; hoşgörülü okunur (`detay.ts`, `dokuJsonOku`): `katmanlar` dizisi
  (ya da ad → katman nesnesi) `otlak, ciplak, tarla, yol, kaya, kar` sırasıyla; her katmanda `olcuM` (ya da Poly
  Haven `dimensions`, mm), isteğe bağlı `ortalamaDogrusal` [r, g, b] ve `dosyalar: { "512" | "1k" | "2k":
  { diff, nor (ya da nor_gl) } }` (doku/'ya göre yol). İstenen boy yoksa en yakın küçük boy. Yoksa döşenebilir
  sentetik dokular işçide üretilir.

Diziler önce P1'in `varlik.dokuDizisi`'yle istenir; o yoksa (S0 saplaması) arazi işçisiyle çözülür.

## Nasıl çalışır

- **LOD.** Kökler `bolge.kokler` (16 × z=3). Zorunlu ince bölge (oyuncunun çevresindeki 3×3 z=10) onu kesen her
  düğümü böldürür; böylece çevresi de z=10 → 9 → 8 … adım adım kabalaşır (komşular arasında en çok bir seviye).
  Görüş konisi ve kademenin görüş mesafesi (`gorusM`) dışı çizilmez; zorunlu bölge görünmese de kurulur.
  Kutu yüksekliği kurulu düğümün köşelerinden, yoksa yükseklik karosu başlığının `hMin/hMax`'ından.
- **Hazır olma.** `hazirla` yalnız kökleri ve zorunlu bölge zincirini bekler (sentetikte ≈ 60 düğüm); görüş
  konisinin istediği gerisi ilk karelerde gelir ve `bosta()` onu da bekler. İstekler işçi kuyruğu (işçi başına 8)
  elverdiğince başlar; her yanıt geldiğinde sıradaki başlar (kare hızından bağımsız).
- **Çizim.** Bütün düğümler tek `BatchedMesh` ve tek malzemeyle çizilir: `WEBGL_multi_draw` varsa arazi tek
  çizim çağrısıdır (`renderer.info.render.calls`), yoksa düğüm başına bir. Yuva sayısı (aynı anda kurulu düğüm)
  düşük 224, orta 288, yüksek 384. Çizim sırası kameraya yakından uzağa (`customSort`).
- **Düğüm verisi.** Köşe başına yalnız konum (Float32) ve normal (Int8). Renk ve örtü katmanı ile UV dönüşümü
  örnek matrisinin kullanılmayan 3×3 kısmında (sütun 0 renk, sütun 1 örtü; sütun 3 öteleme).
- **Görüntü = fizik.** z=10 düğümünün köşe yükseklikleri (Float32, `tabanH`'ye göre) konumdaki y ile aynı
  değerlerdir ve aynen `CarpismaParcasi` olur. `yukseklik()` zorunlu bölgede ya da kurulu en ince düğümde aynı
  üçgenlerle (GB-KD) hesaplanır.
- **Normaller** bikübik yüzeyin türevinden: aynı noktada her LOD'da ve karo kenarının iki yanında aynı normal
  (ışıkta LOD dikişi yok).
- **Malzeme.** Renk = makro × (Σ wᵢ·detayᵢ / Σ wᵢ·ortalamaᵢ). Örtü ağırlıkları 4 katmanı karıştırır; kaya eğimden
  (33°–47° [tahmin]) ve dik yamaçta üç düzlemli; kar kuralı karın kendi rengini verir (makrodaki mevsimlik kar
  P3'te temizleniyor). Detay iki ölçekte (uzak ölçek × 5,37), detay normali 50–120 m, detay rengi 95–150 m
  arasında söner [tahmin]; uzakta pahalı dal hiç çalışmaz. Detay UV'si dünya XZ'sinden; orijin kayınca doku
  zıplamasın diye `(E0 mod ölçek)` kaymaları CPU'da float64. Sis ve ışık three'nin parçalarından (P1'in atmosferi
  dahil). Arazi gölge düşürmez, alır. Parça gölgelendiricisinde arazinin örnekleyicileri 4 (+ ortam + 2 gölge = 7).
- **Havuzlar.** Katmanlar kendi mip zincirleriyle (işçide, sRGB'ye duyarlı) doğrudan `texSubImage3D` ile yüklenir.
  three'nin `addLayerUpdate` yolu her yüklemede dizinin tamamı için `generateMipmap` çağırıyor; orta kademede
  48 × 512² katmanın hepsi her karo için yeniden süzülürdü (yazılım GPU'sunda bir karede saniyeler). JS'te havuz
  kopyası tutulmaz.

## Plandan sapmalar (gerekçeli)

1. **`renkUvk`/`ortuUvk` köşe öznitelikleri yerine örnek matrisi.** Plan düğüme özgü bilgiyi köşe özniteliğine
   koyuyor. BatchedMesh'te köşe başına 24 bayt (192 yuvada ≈ 26 MB) yerine düğüm başına 8 sayı; matrisin 3×3'ü
   kullanılmıyordu. CDLOD'a geçişte de aynı veri örnek özniteliği olur.
2. **Düğüm başına Mesh yerine BatchedMesh.** Başlangıçtan 5 yönde en çok çizilen düğüm (`lod.test.ts`):
   düşük 119, orta 165, yüksek 228; ayrı Mesh'le bu kadar çizim çağrısı bütçeyi (50/90/150) aşardı.
3. **Yazılım çizicide detay kapalı.** SwiftShader'da kare süresi detayla saniyeleri buluyor; GPU'su kara listede
   olan kullanıcı da yazılım çiziciye düşer. `?detay=1` ile açılır.
4. **Sentetik detay dokuları düz renk değil**, döşenebilir gürültü (görünüm denetlenebilsin diye); sentetik bölgenin
   ölçüm yolu ≈ 7 km'lik tur (akış ve sızıntı gerçek bir mesafede ölçülsün diye); bölge kimliği `dogubayazit`.
5. **Görünürlük tanımı.** Geniş bir dağda zirveyi kendi yakın eteği örtebilir; bu "görünmez" sayılmaz. Yol ikiye
   bölünür: ilk yarıdaki en yüksek açı engel, ikinci yarı (ve zirvenin 3 km ötesi) dağın silüeti.

## Ölçülen değerler

Kullanıcının isteğiyle ağır komutlar GitHub'da (Ubuntu, 2 çekirdek, GPU yok, Edge + SwiftShader) çalıştı.
**Süre ve kare ölçümleri yazılım GPU'sunda bilgi amaçlıdır**; gerçek GPU ölçümü bütünleştirmede yerelde yapılır.

ÖLÇÜM_TABLOSU

## Ağrı Dağı görünürlüğü (gerçek veri, GLO-30)

GORUNURLUK_TABLOSU

## Bütünleştirmeye kalanlar ve bilinen sınırlamalar

- **Gerçek GPU ölçümleri:** `npm run olcum -- --veri sentetik --kademe orta` (CPU p95 ≤ 8 ms, 33 ms'yi aşan
  kare yok), hazır olma ≤ 5 s, karo başına ana iş < 1 ms (katman gönderimi dahil). Yazılım GPU'sunda bu
  ölçütler anlamsız; uzak koşuda yalnız bilgi olarak raporlandı.
- **`npm run senaryo -- iskelet` yazılım GPU'sunda kalıyor:** test kipinde her kare tek sabit adım; SwiftShader'da
  kare ≈ 1 s olunca 2 s'lik tuş basışında oyuncu 1 m yürüyemiyor. main'deki S0 iskeleti de aynı koşuda
  kaldı (0,14 m; koşu 48741416789). Gerçek GPU'da denetlenecek.
- **Gerçek veriyle senaryo** (`--veri v1`: silüet farkı ≤ 0,1°, en yüksek ufuk azimutu 48,3° ± 1°, çatlak 0):
  P2'nin verisi bu worktree'de yok; bütünleştirmede.
- **Bellek:** orta kademede BatchedMesh'in CPU kopyası ≈ 49 MB (yuva × (4.485 köşe × 15 B + 26.112 indis × 4 B);
  indisler toplam köşe 65.535'i aştığı için Uint32). CDLOD'a geçişte (tek ızgara, örnekleme) kalkar.
- **P3 ile uyum:** `doku.json` biçimi ve `KarKurali` alanlarının anlamı (aşağıda) sözleşmeye yazılmalı.
- Kar kuralı yorumu (`kar.ts`): eşik = `altSinirM − kuzeyFarkM × kuzeyBakış` (kuzeyBakış: normalin yatay
  bileşeninin kuzey payı, −1…1, düzde 0); `gecisM` eşiğin iki yanına yarı yarıya yayılan geçiş; eğim
  `enDikEgimDerece ± 5°`'de söner.
