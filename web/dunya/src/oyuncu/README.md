# P5 Oyuncu: fizik, karakter, kamera, girdi

Bu README P5 paketinin tamamını anlatır: `web/dunya/src/{fizik,oyuncu,kamera,girdi}/`, `araclar/model/ual-yer-tutucu.ts`, `statik/model/yer-tutucu.*` ve `araclar/dogrula/senaryolar/oyuncu.ts`. Dayanak MIMARI.md §6.7 ve §8.3. Plan: `belgeler/ilk-dilim-plani.json`, `is_paketleri[4]`.

## Ne yapar

| Modül | Dosyalar | İş |
|---|---|---|
| `fizik/` | `index.ts`, `rapierDunya.ts`, `yukseklikAlani.ts`, `yedek.ts` | Rapier 0.21 (ilk görüntüden sonra dinamik import), yükseklik alanları, yapı şekilleri, ışın, KCC, kayan orijin. Rapier gelene dek yedek kip: karakter çarpışma parçalarının üçgenlerine kenetlenir. |
| `oyuncu/` | `index.ts`, `hareket.ts`, `animasyon.ts`, `model.ts`, `leke.ts` | `yaya` kontrolcüsü, UAL mankeni, animasyon karışımı, ara değerleme, ayak zemine oturtma, eğilme, gölge lekesi, test işlevleri. |
| `kamera/` | `index.ts`, `takip.ts` | Omuz arkası takip kamerası: kritik sönümlü takip, çarpışmada yaklaşma, zemin payı. |
| `girdi/` | `index.ts`, `cubuk.ts`, `girdi.css` | Klavye, fare (sürükleme, imleç kilidi), dokunmatik çubuk ve bakış, etkileşim düğmesi, "yan çevir" uyarısı, betikli girdi. |
| araç | `araclar/model/ual-yer-tutucu.ts` | UAL1 mankeninden `statik/model/yer-tutucu.glb` ve `.bilgi.json`. |

### Fizik

- **Yükleme sırası.** `fizik.hazir` hemen çözülür, çünkü `ana.ts` ilk kareden önce onu bekliyor. Rapier'i oyuncu modülü başlatır (`fizikEki(f).rapierBaslat()`). Koşullar: en az 3 kare çizilmiş olmalı, `arazi.bosta()` doğru olmalı, test kipinde ayrıca `<html data-durum="hazir">` atanmış olmalı. Arazi hiç boşa çıkmazsa Rapier en geç 600 karede yüklenir.
- **Yükseklik alanı eşlemesi** (`yukseklikAlani.ts`). Rapier'de satır +z'ye (güneye), sütun +x'e (doğuya) gider ve dizi sütun önceliklidir. Hücre köşegeni (x0, z1)–(x1, z0), yani GB-KD [ölçüldü]; döndürme gerekmez. Parça dizisi `[i + j·n]` için `satir = n − 1 − j`, `sutun = i` kullanılır. Bu eşlemeyi `fizik.test.ts` sabitler.
- **Nicemleme.** Statik gövde konumları 2⁻¹⁰ m'ye yuvarlanır. Orijin tamsayı metrelerle kaydığından Rapier'deki konumlar kaydırmada hiç yuvarlanmaz. `tabanH`'nin artığı yüksekliklere eklenir.
- **Ekleme.** Yükseklik alanı ekleme kare bütçesine yayılır (`b.kuyruk`, öncelik 1). Karakterin altındaki parça henüz eklenmemişse o adımda hemen eklenir.
- **KCC.** Ofset 0,01 m; tırmanma 45°, kayma 45°; otomatik basamak 0,3 m (üstünde en az 0,2 m genişlik); zemine yapışma 0,5 m. Yerçekimini oyuncu uygular.
- **Çarpışma grupları.** Zemin, karakter ve sorgu ayrı gruplardadır. Işın ve kamera karakterleri görmez; karakterler birbirini itmez.

### Oyuncu

- **Hızlar** [oyun ayarı, MIMARI.md §6.7]: yürü 1,4, koş 3,5, hızlı koş 6 m/s.
- **Hız değişimi.** Hızlanma 9 m/s², yavaşlama 16 m/s². Yürüyüşe 0,16 s'de, koşuya 0,39 s'de, hızlı koşuya 0,67 s'de çıkılır.
- **Dönüş.** Karakter yüzü dönük olduğu yöne yürür; yan kayma yoktur. Dönüş hızı durağanken 14 rad/s, hızlı koşuda 6,5 rad/s. 34°'den keskin dönüşte hedef hız düşer: 180°'de %15'e iner.
- **Engel.** Önü kapalıysa istenen hız, gerçekleşen hıza iner.
- **Animasyon karışımı** (`animasyon.ts`):
  - Ağırlıklar gerçek yatay hızdan gelir. Geçiş bantları 0,05–0,55 (bekle↔yürü), 1,9–2,9 (yürü↔koş) ve 4,1–5,4 m/s (koş↔hızlı koş).
  - Bütün yürüyüş klipleri ortak bir fazla oynar. Her klibin zamanı `((φ + ayak_fazi) mod 1) · süre`; böylece karışan kliplerde ayaklar aynı anda yere basar.
  - Oynatma oranı `hız / adım hızı`, [0,75, 1,6] aralığında tutulur.
  - MIMARI.md §6.7'deki `crossFadeTo(0,2 s)` yerine sürekli ağırlık kullanıldı. Geçiş süresini hızlanma belirler (0,1–0,25 s); faz eşlemesini crossFadeTo sağlayamaz.
- **Görüntü.**
  - Sabit adımlar arası ara değerleme yapılır.
  - Ayak, kapsülün merkezinin altındaki zemine oturtulur (fizik ışını; yapılar dahil). Böylece eğimde kapsülün yandan değmesinden doğan havada kalma giderilir.
  - Otomatik basamak sıçraması 1/16 s sönümle yumuşatılır.
  - Dönüşte merkezcil yöne en çok 8°, hızlanırken öne en çok 4,5° eğilme.
  - Gölge haritası yokken (düşük kademe ya da `shadowMap` kapalı) zemine yatırılmış bir gölge lekesi çizilir.
- **Model** (`model.ts`):
  - Varsayılan model `model/yer-tutucu.glb`. `?oyuncu=model/<yol>.glb` başka bir karakteri yükler; örnek: P7'nin `model/deneme/oyuncu-female1605.glb`'si. Bilgi dosyası aynı adın `.bilgi.json`'udur.
  - Modelin `adim_hizi_m_sn` (P7 biçimi) ya da `adimHizi` alanı olmalı. `ayak_fazi` yoksa faz 0 alınır.
  - Model yüklenemezse kapsül çizilir ve konsola uyarı yazılır.

### Kamera

- **Ölçüler:** kol 4 m, hedef ayaktan 1,6 m yukarıda, dikey FOV 60°, near 0,2 m, dikey açı −35°…+60°, açılışta 14°.
- **Takip.** Hedef kritik sönümlü yayla izlenir (yatayda ω = 11, düşeyde ω = 6 rad/s). 20 m'den büyük sıçrama ışınlama sayılır ve yumuşatılmaz.
- **Çarpışma.** Hedeften kameraya üç ışın gider (merkez ve ±0,22 m yanlar). Kamera engelin 0,3 m önünde durur; kol en az 0,35 m olur. Engel yaklaşınca kol hemen kısalır, kalkınca 2,5/s ile açılır.
- **Zemin payı.** Kamera `yukseklik() + 0,3 m`'nin altına inmez.
- **Kendiliğinden dönüş.** Oyuncu ileri gidiyorsa ve 1,2 s elle bakılmadıysa kamera hareket yönünün arkasına döner (en çok 0,55 rad/s).
- **`prefers-reduced-motion`.** Yay 4 kat sertleşir, kendiliğinden dönüş kapanır.

### Girdi

| | |
|---|---|
| Klavye | WASD/oklar yürü, Shift koş, **Shift + Boşluk** hızlı koş, E etkileşim, Esc menü |
| Fare | sol tuşla sürükleyerek bakış (0,005 rad/px); sürüklemeden tıklama imleci kilitler (0,0022 rad/px), Esc bırakır |
| Dokunmatik | sol yarıda dinamik çubuk (yarıçap 56 px, ölü bölge %12, %85 ötesi koşu; parmak dışarı çıkınca merkez ardından gelir), sağ yarıda sürükleyerek bakış (0,0065 rad/px), `pointerId` ile çoklu dokunma |

- **MIMARI.md'den sapma:** §6.7 hızlı koşu için Shift+Ctrl diyor. Ctrl+W sekmeyi, Ctrl+Shift+W pencereyi kapatır ve sayfa bunu engelleyemez. W basılıyken tuş tekrarı da kısayolu tetikleyebilir. Bu yüzden Ctrl kullanılmadı. MIMARI'nin bütünleştirmede güncellenmesi önerilir.
- Telefon dik tutulursa (`pointer: coarse` ve `orientation: portrait`) altta düz bir uyarı satırı çıkar. Yalnız CSS ile yapıldı; TASARIM.md'deki kaçınılacaklara uyar.

## Nasıl çalıştırılır

```
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run model:yer-tutucu   # GLB + bilgi.json (git'te; yalnız yeniden üretmek için)
npx gltf-transform validate statik/model/yer-tutucu.glb
npm test                                   # fizik.test.ts, oyuncu.test.ts, takip.test.ts, cubuk.test.ts
npm run senaryo -- oyuncu --veri ornek     # başsız Edge; görüntüler ciktilar/senaryo/oyuncu/
```

Adresler: `/dunya/?veri=ornek` (oyun), `/dunya/?test&veri=ornek&sahne=uzaklik` (yalnız karakter, sabit poz), `/dunya/?veri=ornek&oyuncu=model/deneme/<ad>.glb`.

**Test işlevleri** (`?test`, `window.__agriTest`):

| İşlev | Ne yapar |
|---|---|
| `oyuncu.isinla(e, n, h?, yon?)` | oyuncuyu ışınlar |
| `oyuncu.anlik()` | `OyuncuAnlik` döner |
| `oyuncu.durum()` | durum, hız, animasyon ağırlıkları, eğilme, model, Rapier |
| `oyuncu.olcum(sifirla?)` | sabitAdim ve fizik.adim süreleri |
| `oyuncu.iz('basla' \| 'bitir')` | her karede çizilen konum, orijin kayması, en büyük sıçrama |
| `oyuncu.yuruyus(metre, yon, 'yuru' \| 'kos' \| 'hizli_kos')` | kare döngüsünün çizimsiz öykünmesi |
| `oyuncu.pozSabitle(klip \| null, s)` | pozu dondurur |
| `oyuncu.uzaklikKipi(acik)` | sahnede yalnız karakter ve ışıklar kalır; çizim konumu UTM'de 1 cm'ye yuvarlanır |
| `oyuncu.ofset(x, y, z)` | denetim: kayan orijinsiz uzak çizim |
| `girdi.benzet(durum, sure)` | betikli girdi; sure·60 kare |
| `girdi.durum()` | girdi durumu |
| `kamera.durum()` | kamera durumu |
| `kamera.ayarla(yon, dikeyDerece)` | kamera açısını sabitler |
| `fizik.durum()` | fizik durumu |

## Geçici karakter (`ual-yer-tutucu.ts`)

- **Girdi.** `AGRI_ONBELLEK/quaternius-ual/universal_animation_librarystandard.zip`; sha256 doğrulanır (Ek A.1).
  - Zip yalnız okunur. `AnimationLibrary_Godot_Standard.glb` merkez dizinden bulunup bellekte açılır, CRC32 denetlenir. Diske hiçbir şey açılmaz, zipten hiçbir şey çalıştırılmaz.
  - Lisans: zip içindeki `License.txt`'e göre CC0 1.0.
- **İşlem.**
  1. Klipler Idle_Loop → bekle, Walk_Loop → yuru, Jog_Fwd_Loop → kos, Sprint_Loop → hizli_kos olur; diğer 42 klip silinir.
  2. UV'ler atılır (doku yok).
  3. İki parça (gövde, eklem) köşe rengiyle tek malzemede birleşir; tek çizim çağrısı kalır. Kaynaktaki turuncu ve mor yerine nötr mat tonlar kullanılır (alçı grisi, grafit).
  4. Dört klipte de dinlenme değerinde sabit kalan 428 kanal atılır.
  5. İskeletli mesh düğümü sahne köküne alınır.
  6. Son olarak `resample` ve `meshopt` uygulanır.
- **Ölçüm.** three `AnimationMixer` ile Node'da, 240 Hz örnekle yapılır.
  - Ayak tabanı olarak DEF-toe kemiğinin kökü kullanılır.
  - Ayak, en alçak noktasının 2 cm içindeyken yere basıyor sayılır.
  - Adım hızı, yere basan ayağın köke göre yatay hızının ortancasıdır.

| Ölçü | Değer |
|---|---|
| GLB | 227.164 B (≤ 0,6 MB), 1 skin, 53 eklem, 13.744 üçgen, 8.546 köşe, 1 çizim çağrısı |
| `gltf-transform validate` | 0 hata, 0 uyarı (yalnız bilgi: EXT_meshopt_compression doğrulanamıyor) |
| Boy (bekle, ilk kare) | 1,783 m; ayak y = 0; model +z'ye bakar |
| Adım hızı | yuru 1,055 · kos 5,894 · hizli_kos **8,989** m/s |
| Sol ayak fazı | yuru 0,084 · kos 0,049 · hizli_kos 0,069 |
| Yere basma oranı (ayak başına) | yuru %50 · kos %13 · hizli_kos %5 |

- **Plan aralığının dışında kalan değer.** `hizli_kos` 8,989 m/s ile planın beklediği 0,5–8 m/s aralığının dışında; araç bunu UYARI olarak yazar ve `bilgi.json`'a (`olcum.uyarilar`) koyar. Ölçüm değiştirilmedi. Sprint klibinde ayak 0,083 s yerde kalıyor ve bu sürede 0,75 m süpürüyor. Jog klibi de 0,1 s'de 0,57 m süpürüyor. Klipler stilize: yere basma hızları oyun hızlarından (3,5 ve 6 m/s) yüksek.
- **Sonuç (bu yüzden oran sınırı var).** `timeScale = hız / adım hızı` sınırsız uygulansaydı koşu 0,59 kat, yani ağır çekim oynardı. Sınırla şu kaymalar kalır:

| Hız | Klip | Oran | Yere basma anında ayak kayması |
|---|---|---|---|
| 1,4 m/s | yuru | 1,33 | 0 |
| 3,5 m/s | kos | 0,75 | ≈ %21 |
| 6 m/s | hizli_kos | 0,75 | ≈ %11 |

  P7'nin MPFB karakterleri aynı UAL kliplerini kullanacağı için bu durum onlarda da sürer. Ayak IK'sı ya da adım boyu bükme (stride warping) sonraki dilimin işi.

## Ölçülen değerler (2026-12-10, bu makine, başsız Edge, `--veri ornek`)

| Kabul ölçütü | Sonuç |
|---|---|
| Işın testi (Node, 2 × 1.000 dikey ışın, analitik tepe + rastgele yüzey) | en büyük fark n=33: 0,061 mm; n=65: 0,069 mm (< 1 cm) |
| KCC (Node) | 30° rampa çıkıldı (+30 m; eğimde yatay ilerleme ≈ cos²θ, 30°'de %75); 50° yamaçta +2,3 m'de kaldı (ızgaranın ilk kısmi hücresi); 0,3 m kutu aşıldı, 0,5 m aşılamadı |
| 6 m/s, 1.000 adım, tepe üstünden (Node) | ayak hiçbir adımda zeminin 5 cm altına inmedi |
| Kayan orijin (Node) | tamsayı orijinde statik gövde ve karakter UTM farkı < 1e-6 m (birebir); kesirli ilk orijinde ilk kaymada float32 çözünürlüğü (< 1e-4 m) |
| 3 km düz koşu (Node ve tarayıcıda çizimsiz öykünme) | 3 kayma, en büyük adım 0,101 m (≤ 0,2) |
| Gerçek karelerde orijin eşiği | 360 kare, 1 kayma, en büyük karelik sıçrama 0,100 m |
| 10 s klavye ileri | 13,55 m (601 kare = 10,02 s) |
| 30° rampa / 50° yamaç (tarayıcı) | dx 176,8, +30,0 m / dn 121,8, +2,3 m |
| Kamera | 307–308 örnekte zeminden en az 0,300 m. Alttan bakışta (−35°) kol 4 → 2,47 m ve kamera tam 0,30 m'de durur. Yapı duvarında kol 4 → 2,28 m; kamera duvarın 0,29 m önünde. |
| Dokunmatik (hasTouch + CDP) | çubukla 9,2–9,7 m koşu; aynı anda sağ yarıda 100 px sürükleme 0,650 rad döndürdü; dik ekranda uyarı görünür |
| sabitAdim + fizik.adim (tarayıcı, ≈ 605 adım) | **0,28–0,34 ms** (sabitAdim ≈ 0,19–0,24, fizik.adim ≈ 0,09–0,10; Node'da 0,05 ms) |
| Rapier ağ sırası | son koşu: ilk `hazir` 1.746 ms, Rapier isteği 1.757,5 ms'de başladı (her koşuda `hazir`dan 11–16 ms sonra). Yükleme + init + kurulum 325–515 ms (geliştirme sunucusu, 10,5 MB sıkıştırmasız). |
| Uzaklık testi (yalnız karakter, sabit poz, çizim konumu 1 cm'ye yuvarlı) | kayan orijinle 20 km: piksellerin %0,012'si (109 piksel; karakter alanının %0,9'u). Denetim, kayan orijinsiz 20 km: %0,46 (4.284 piksel; karakter alanının %37'si). Yuvarlama olmadan KCC'nin milimetre altı yükseklik farkı karakteri piksel altı kaydırıyor; o zaman kayan orijinli fark %0,03–0,14 arasında oynuyor. |
| Yapı (`npm run build`) | Rapier ayrı parça (1,67 MB gz); GLTFLoader 13,6 KB gz ve meshopt çözücü 7,3 KB gz ayrı parçalar; ana `dunya` parçası 164,5 KB gz |

## Bilinen sınırlar ve bütünleştirme notları

- **`fizik.hazir` anlamı.** Sözleşmede yorum "dinamik import + init" diyor. Ama `ana.ts` ilk kareden önce `await fizik.hazir` yapıyor ve §6.7 Rapier'in ilk kareden sonra yüklenmesini istiyor. Bu yüzden `hazir` yedek kip kullanılabilir olunca hemen çözülür; Rapier'in durumu `fizikEki(f).rapierHazir` ile okunur. Sözleşmeye ek önerisi: `FizikDunyasi.rapierHazir: Promise<void>` ya da yorumun düzeltilmesi.
- **Meshopt.** `varlik.gltf()` (P1) Meshopt çözücüsü kurmuyor; oyuncu modeli kendi GLTFLoader'ıyla yükleniyor. P1 Meshopt ve KTX2 eklerse `model.ts` `b.varlik.gltf`'e geçebilir. KTX2 dokulu karakter bugün yüklenmez; P7'nin WebP sürümü yüklenir.
- **Arazi saplaması.** S0 arazi saplaması yüzeyi 15 m ızgarayla çiziyor, çarpışma parçaları 3,75 m. Yamaç ve rampa diplerinde çizilen yüzey ile fizik ayrışıyor: 50° yamaç dibinde çizim ayağın ≈ 2 m üstünde kalıyor. P4'te görüntü ve fizik aynı köşeleri kullanır (§6.5); senaryo bu yüzden yamaçta görüntü almıyor.
- **Hızlı koşu tuşu.** MIMARI.md §6.7'deki Shift+Ctrl yerine Shift + Boşluk kullanıldı (gerekçe yukarıda).
- **Eğimde hız.** Rapier KCC eğimde hareketi yüzeye izdüşürür. Yatay ilerleme 30°'de %75, 45°'de %50 olur; "önü kapalı" sezgisinin eşiği bu yüzden %35.
- **Sonraki dilim:** eğimde ayak IK'sı, düşme ve iniş klipleri, kumanda.
