# P5 Oyuncu: fizik, karakter, kamera, girdi

Bu README P5 paketinin tamamını anlatır: `web/dunya/src/{fizik,oyuncu,kamera,girdi}/`, `araclar/model/ual-yer-tutucu.ts`, `statik/model/yer-tutucu.*` ve `araclar/dogrula/senaryolar/oyuncu.ts`. Dayanak MIMARI.md §6.7 ve §8.3. Plan: `belgeler/ilk-dilim-plani.json`, `is_paketleri[4]`.

## Ne yapar

| Modül | Dosyalar | İş |
|---|---|---|
| `fizik/` | `index.ts`, `rapierDunya.ts`, `yukseklikAlani.ts`, `yedek.ts` | Rapier 0.21 (ilk görüntüden sonra dinamik import), yükseklik alanları, yapı şekilleri, ışın, KCC, kayan orijin. Rapier gelene dek yedek kip: karakter çarpışma parçalarının üçgenlerine kenetlenir. |
| `oyuncu/` | `index.ts`, `hareket.ts`, `animasyon.ts`, `adim.ts`, `model.ts`, `leke.ts` | `yaya` kontrolcüsü, UAL mankeni, ayak teması ölçümü, temas fazlı animasyon karışımı, ara değerleme, ayak zemine oturtma, eğilme, gölge lekesi, test işlevleri. |
| `kamera/` | `index.ts`, `takip.ts` | Omuz arkası takip kamerası: kritik sönümlü takip, çarpışmada yaklaşma, zemin payı. |
| `girdi/` | `index.ts`, `cubuk.ts`, `girdi.css` | Klavye, fare (sürükleme, imleç kilidi), dokunmatik çubuk ve bakış, etkileşim düğmesi, "yan çevir" uyarısı, betikli girdi. |
| araç | `araclar/model/ual-yer-tutucu.ts` | UAL1 mankeninden `statik/model/yer-tutucu.glb` ve `.bilgi.json`. |

### Fizik

- **Yükleme sırası.** `fizik.hazir` "fizik kullanılabilir" demektir ve hemen çözülür (yedek kip). `ana.ts` (S0'da da P1'de de) `await fizik.hazir`'dan sonra oyuncuyu kurup kare döngüsünü başlatıyor; `hazir` Rapier'i bekleseydi döngü durur ve Rapier ilk `data-durum="hazir"`dan önce yüklenirdi. Rapier'i oyuncu modülü başlatır (`fizikEki(f).rapierBaslat()`). Koşullar: en az 3 kare çizilmiş olmalı, `arazi.bosta()` doğru olmalı, test kipinde ayrıca `<html data-durum="hazir">` atanmış olmalı. Arazi hiç boşa çıkmazsa Rapier en geç 600 karede yüklenir. Rapier'i bekleyen bir tüketici `fizikEki(f).rapierBekle()` kullanır (yüklemeyi başlatmaz). Sözleşmedeki yorum ("dinamik import + init") bununla çelişiyor; düzeltme isteği aşağıda.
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
  - **Temas fazlı oynatma.** Model yüklenince `adim.ts` her yürüyüş klibini ölçüp döngüyü 64 parçaya böler; her parçada dayanak ayağın süpürme hızı bilinir (iki ayak havadaysa salınım parçası). Dayanak ayak, yalnız biri yerdeyse o; çift destekte (yürüyüş) yeni basan öndeki ayaktır (`dayanakAyak`). Temas parçalarında oran = `hız / temas hızı`: dayanak ayak dünyada kımıldamaz. Salınım parçalarında oran, döngünün ortalama oranını (tempo = `hız / adım hızı`, [1, 1,6]) tutacak biçimde seçilir; temas kenarında 3 parça boyunca yumuşak geçer. Böylece koşu ne kayar ne ağır çekime düşer.
  - Ayak kemikleri bulunamayan modelde (UAL ve UE/MPFB adları dışında) eski yol: tek oran `hız / adım hızı`, [0,75, 1,6].
  - MIMARI.md §6.7'deki `crossFadeTo(0,2 s)` ve tek `timeScale = hız / adimHizi` yerine bu yol kullanıldı. Geçiş süresini hızlanma belirler (0,1–0,25 s); faz eşlemesini crossFadeTo sağlayamaz, tek oran da stilize koşu kliplerinde ya kaydırır ya ağır çekim yapar (sayılar aşağıda). MIMARI'nin güncellenmesi istendi.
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

- **MIMARI.md'den sapma (onay bekliyor):** §6.7 hızlı koşu için Shift+Ctrl diyor. Ctrl+W sekmeyi, Ctrl+Shift+W pencereyi kapatır ve sayfa bunu engelleyemez. W basılıyken tuş tekrarı da kısayolu tetikleyebilir. Bu yüzden Ctrl kullanılmadı, Shift + Boşluk kullanıldı. MIMARI'yi P1 ya da kullanıcı onayıyla güncellemek için sözleşme isteği yapıldı.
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
| `kamera.ayarla(yon, dikeyDerece, kol?)` | kamera açısını sabitler; `kol` (m, en çok 4) kolu kısaltır (uzaklık testi yakın planı) |
| `fizik.durum()` | fizik durumu |

## Geçici karakter (`ual-yer-tutucu.ts`)

- **Girdi.** `AGRI_ONBELLEK/quaternius-ual/universal_animation_librarystandard.zip`; sha256 doğrulanır (Ek A.1).
  - Önbellekte yoksa araç `KAYNAK.url`'den (OpenGameArt) kendisi indirir. sha256 tutmazsa dosya diske yazılmaz ve araç 1 ile çıkar (uzak sunucunun önbelleği boş başlar; 2026-12-11 koşusunda indirip doğruladı). Önbellekteki dosyanın sha256'sı tutmazsa üzerine yazılmaz, hata verilir.
  - Zip yalnız okunur. `AnimationLibrary_Godot_Standard.glb` merkez dizinden bulunup bellekte açılır, CRC32 denetlenir. Diske hiçbir şey açılmaz, zipten hiçbir şey çalıştırılmaz.
  - Lisans: zip içindeki `License.txt`'e göre CC0 1.0.
- **İşlem.**
  1. Klipler Idle_Loop → bekle, Walk_Loop → yuru, Jog_Fwd_Loop → kos, Sprint_Loop → hizli_kos olur; diğer 42 klip silinir.
  2. UV'ler atılır (doku yok).
  3. İki parça (gövde, eklem) köşe rengiyle tek malzemede birleşir; tek çizim çağrısı kalır. Kaynaktaki turuncu ve mor yerine nötr mat tonlar kullanılır (alçı grisi, grafit).
  4. Dört klipte de dinlenme değerinde sabit kalan 428 kanal atılır.
  5. İskeletli mesh düğümü sahne köküne alınır.
  6. Son olarak `resample` ve `meshopt` uygulanır.
- **Ölçüm** (`web/dunya/src/oyuncu/adim.ts`; oyun yüklemede aynı kodu çalıştırır). three `AnimationMixer`, Node, 240 Hz, kök uzayı, zemin y = 0.
  - **Temas, topuk ve parmakla.** Parmak noktası parmak kökü (DEF-toe); dinlenme yüksekliğinin (0,015 m) 1 cm içindeyse parmak yerde. Topuk noktası, dinlenme pozunda bileğin (DEF-foot) altındaki zemin noktası; ayak kemiğine bağlı taşınır, y < 1 cm ise topuk yerde. Temas noktası, parmak yerdeyse parmak kökü (itişte dönme merkezi), değilse topuktur (topuk yuvarlanmasında dönme merkezi).
  - **Adım hızı:** temas noktasının köke göre geriye hızının ortancası (iki ayak).
  - **Bağımsız doğrulama:** her temas penceresinde (değme → kalkma) yer değiştirme / süre. Araç, her klipte iki ayağın da penceresini ve en az bir pencerenin ortancanın %10'u içinde olmasını, kalçanın yerinde kalmasını (< 0,1 m) denetler.
  - Önceki yöntem (yalnız parmak kökü, en alçak noktanın 2 cm içi) koşularda temasın yalnız bir kısmını yakalıyordu (yere basma oranı kos %13, hizli_kos %5). Yeni tanımla temas oranı kos %28, hizli_kos %36 (iki ayak birlikte); kos hızı aynı çıktı (5,894 → 5,919), hizli_kos 8,989 → 8,761.

| Ölçü | Değer |
|---|---|
| GLB | 227.164 B (≤ 0,6 MB), 1 skin, 53 eklem, 13.744 üçgen, 8.546 köşe, 1 çizim çağrısı |
| `gltf-transform validate` | 0 hata, 0 uyarı (yalnız bilgi: EXT_meshopt_compression doğrulanamıyor; buffers/0 kullanılmıyor olabilir) |
| Boy (bekle, ilk kare) | 1,783 m; ayak y = 0; model +z'ye bakar |
| Adım hızı (ortanca) | yuru 1,127 · kos 5,919 · hizli_kos **8,761** m/s |
| Doğrulama: pencere yer değiştirmesi / süre (sol · sağ) | yuru 1,025 · 1,077 · kos 5,876 · 5,890 · hizli_kos 7,312 · 8,453 m/s |
| Temas oranı (en az bir ayak yerde) | yuru %100 · kos %28 · hizli_kos %36 |
| Adım boyu (oran 1: adım hızı · süre / 2) | yuru 0,75 m · kos 2,76 m · hizli_kos 2,92 m |
| Sol ayak fazı | yuru 0,003 · kos 0,049 · hizli_kos 0,006 |

- **Klipler stilize, ölçüm doğru.** Koşu klibinde ayak her adımda yalnız 0,125–0,133 s yerde kalıyor ve bu sürede 0,71–0,76 m süpürüyor (5,9 m/s); iki ayrı yöntem %1 içinde aynı. Üçüncü denetim, ham yörünge (480 örnek, `temasNoktalari`): koşuda sol parmak kökü döngünün 0,06–0,17'sinde 0,4–1,7 cm yükseklikte (dinlenmede 1,5 cm) kalıyor ve bu bütün aralıkta 5,6–6,0 m/s süpürüyor; ardından topuk 40–54 cm'ye kalkıyor. Hızlı koşuda parmak 0,06–0,19 arasında −0,3…1,1 cm'de, 8,5–9,3 m/s; ondan önceki kısa topuk değmesi (0,02–0,04) 2,3–3,0 m/s ile iniş. Yani temas yalnız itiş anı değil, bütün duruş; klip uzun uçuşlu. Klip oran 1'de oynarsa adım boyu 2,76 m olur; kuşku uyandıran bu değer klibin özelliği: temas kısa, uçuş uzun (gerçek koşuda ayak döngünün ≈ %35–40'ında yerde). P7'nin Blender'daki bağımsız ölçümü (ayrı kod, MPFB iskeletine yeniden hedeflenmiş aynı klipler, `paket/p7-bulut`: `statik/model/deneme/*.bilgi.json`) aynı aralığı buluyor: kos 5,28–6,02, hizli_kos 7,94–9,06 m/s.
- **Plan aralığının dışında kalan değer (onay bekliyor).** `hizli_kos` 8,761 m/s ile planın beklediği 0,5–8 m/s aralığının dışında. Araç bunu UYARI olarak yazar ve `bilgi.json`'a (`olcum.uyarilar`) koyar; değer aralığa sokmak için değiştirilmedi. Sol ayakta kısa bir topuk teması pencere ortalamasını 7,31'e çekiyor, sağ ayak 8,45. Planın aralığının (ör. 0,5–10 m/s) kullanıcı onayıyla güncellenmesi istendi.
- **Ayak kayması** (uçtan uca, `animasyon.test.ts`: gerçek GLB Node'da yüklenir, denetçi sabit hızda sürülür; karakter bu hızla ilerlerken yerdeki ayağın dünyadaki yatay kayması / temas boyunca alınan yol). **Dayanak ayak**: tek destekte yerdeki, çift destekte yeni basan öndeki ayak (yükü alan). **Bütün temaslar**: itişteki arka parmak da sayılır.

| Hız | Klip | Eski tek oran [0,75, 1,6] (bugünkü adım hızlarıyla) | Temas fazlı, çift destekte ortalama (önceki düzeltme) | Temas fazlı, dayanak ayak (şimdi) | Döngü |
|---|---|---|---|---|---|
| 1,4 m/s | yuru | dayanak %7,2 · hepsi %14,9 | dayanak %7,5 · hepsi %13,0 | **dayanak %0,85** · hepsi %11,3 (arka parmak adım başına 9,3 cm) | 0,91 Hz |
| 3,5 m/s | kos | %26,0 | %1,0 | **%1,1** | 1,09 Hz (klibin kendi temposu 1,07) |
| 6 m/s | hizli_kos | %12,1 | %2,3 | **%2,4** | 1,51 Hz (klibin kendi temposu 1,50) |

  - Koşularda çift destek yok, dayanak ve bütün temaslar aynı. Test dayanak ayağın kaymasını her yürüyüşte < %3 ister; çift destekte ortalama tablo (önceki düzeltme) yürüyüşte %7,5 ile bu testte kalır.
  - İlk teslimdeki tablo yürüyüşte `1 − hız / (oran · adım hızı)` ile %0 diyordu (koşuda %21, %11); uçtan uca ölçüm tek oranın yürüyüşte de kaydırdığını gösterdi.
  - **Yürüyüşte kalan: itişteki arka parmak.** Walk_Loop'un çift desteği tutarsız: öne basan topuk 1,2–1,45 m/s, arkadaki parmak 0,15–0,75 m/s süpürüyor (dinlenmede ikisi de vücut hızıyla gitmeli). Hiçbir oran ikisini birden sabitleyemez; iki ayağın kayma toplamı oran seçiminden bağımsız. Ortalama tabloda öndeki topuk geriye kayıyordu (ay yürüyüşü gibi); şimdi yükü alan öndeki ayak yerinde durur, kalkmakta olan arka parmak (topuğu 9 cm yukarıda) adım başına 9,3 cm öne gider. Bu da ancak ayak kilitleyen IK ile gider (MIMARI §6.7: ayak IK'sı sonraki dilimde). P7'nin MPFB karakterleri aynı klipleri kullanır; temas fazlı oynatma onlarda da çalışır (UE/MPFB ayak adları `foot_l`, `ball_l` tanınır).

## Ölçülen değerler

Tarayıcı satırları 2026-12-11'de GitHub sunucusunda (Ubuntu, 2 çekirdek, GPU yok, Edge, `--gpu yazilim` = SwiftShader, ≈ 4 fps) ölçüldü; son koşu 48718594299 (dal `a5208f7`), tek koşuda sırayla: `npm test`, `npm run model:yer-tutucu` (zip önbellekte yoktu, araç indirip sha256 doğruladı; GLB bayt bayt aynı, bilgi.json'da yalnız üretim tarihi ve gitSha değişti), `gltf-transform validate`, geliştirme sunucusunda `npm run senaryo -- oyuncu --veri ornek --gpu yazilim`, `npm run build`, `PORT=3105 node server.js` ve yapıya karşı aynı senaryo (`--kok http://127.0.0.1:3105/`). Hepsi 0 ile çıktı, konsol hatası 0. Senaryo bütün beklemeleri kare sayısıyla yaptığı için yavaş makinede de aynı sonucu verir.

| Kabul ölçütü | Sonuç |
|---|---|
| `npm test` (uzakta) | 69 test, 69 geçti |
| `model:yer-tutucu` + `validate` | 0 ile çıktı; 0 hata, 0 uyarı; UYARI satırı: hizli_kos 8,761 m/s plan aralığı dışında (aşağıda) |
| Işın testi (Node, 2 × 1.000 dikey ışın, analitik tepe + rastgele yüzey) | en büyük fark n=33: 0,061 mm; n=65: 0,069 mm (< 1 cm) |
| KCC (Node) | 30° rampa çıkıldı (+30 m; eğimde yatay ilerleme ≈ cos²θ, 30°'de %75); 50° yamaçta +2,3 m'de kaldı (ızgaranın ilk kısmi hücresi); 0,3 m kutu aşıldı, 0,5 m aşılamadı |
| 6 m/s, 1.000 adım, tepe üstünden (Node) | ayak hiçbir adımda zeminin 5 cm altına inmedi |
| Kayan orijin (Node) | tamsayı orijinde statik gövde ve karakter UTM farkı < 1e-6 m (birebir); kesirli ilk orijinde ilk kaymada float32 çözünürlüğü (< 1e-4 m) |
| 3 km düz koşu (tarayıcıda çizimsiz öykünme) | 3.050 m, 3 kayma, en büyük adım 0,101 m (≤ 0,2) |
| Gerçek karelerde orijin eşiği | 360 kare, 1 kayma, en büyük karelik sıçrama 0,100 m |
| 10 s klavye ileri (600 kare basılı) | 13,67 m (geliştirme ve yapı) |
| 30° rampa / 50° yamaç (tarayıcı) | dx 177,0, +30,0 m / dn 121,8, +2,3 m |
| Kamera | 3.145 (geliştirme) ve 3.139 (yapı) örnekte zeminden en az 0,300 m. Alttan bakışta (−35°) kol 4 → 2,46 m ve kamera tam 0,30 m'de durur. Yapı duvarında kol 4 → 2,28 m; kamera duvarın 0,29 m önünde. |
| Dokunmatik (hasTouch + CDP, kare tabanlı) | çubukla 8,61 / 8,77 m koşu; aynı anda sağ yarıda 100 px sürükleme 0,650 rad döndürdü; dik ekranda uyarı görünür |
| Rapier ağ sırası | geliştirme: ilk `hazir` 1.694 ms, `@dimforge_rapier3d-compat.js` 1.928 ms'de istendi (10,5 MB sıkıştırmasız). Yapı: ilk `hazir` 1.269 ms, `rapier-BVOi10Q1.js` 1.272 ms'de (4,34 MB; ad eşlemesi `rapierModuluMu` yapı parçasını tutuyor). Yükleme + init + kurulum 264–368 ms. |
| Rapier parçasının boyutu (yapı) | ham 4.335.102 B · gzip -9 1.643.371 B · **brotli 11: 1.195.220 B (≈ 1,2 MB, MIMARI §6.7 ile uyumlu)** |
| sabitAdim + fizik.adim (600 adım; **yazılım çizici, bilgi amaçlı**) | 0,20 ms (geliştirme) · 0,22 ms (yapı); sabitAdim 0,14–0,15, fizik.adim ≈ 0,07 ms. Gerçek GPU'da FPS ve kare süresi bütünleştirmede ölçülecek. |
| Uzaklık testi | aşağıda |

**Uzaklık testi** (yalnız karakter, sabit poz, çizim konumu UTM'de 1 cm'ye yuvarlı; kol 2,4 m, 30°; karakter baştan ayağa kadrajda): karakter karenin %2,46'sını kaplıyor (22.676 piksel; ilk teslimin 4 m kolunda %1,25). Ölçüt iki tane: kare oranı < %0,5 (plan) ve karakter alanına göre < %5.

| 20 km ötede | Farklı piksel | Karenin | Karakter alanının |
|---|---|---|---|
| Kayan orijinle | 182 | %0,020 | **%0,80** |
| Denetim: kayan orijinsiz | 12.443 | %1,35 | **%54,9** |

Geliştirme ve yapıda sayılar aynı. Denetim iki ölçütte de kalıyor (senaryo bunu da şart koşar), yani test titremeyi açıkça ayırt ediyor (kare oranında %0,02'ye karşı %1,35, karakter alanında %0,8'e karşı %55). Görüntüler: `08-uzaklik-orijin.png` ile `08-uzaklik-20km.png` gözle ayırt edilemiyor; `08-uzaklik-fark.png`'de yalnız eklem kenarlarında seyrek kırmızı noktalar, `08-uzaklik-kaymasiz-fark.png`'de bütün gövde kırmızı.

## Bilinen sınırlar ve bütünleştirme notları

- **`fizik.hazir` anlamı (sözleşme isteği).** Sözleşmede yorum "dinamik import + init" diyor. Ama `ana.ts` `await fizik.hazir`'dan sonra oyuncuyu kurup döngüyü başlatıyor (S0: ilk kareden önce; P1 dalı: tek bir ilk kare çizip sonra) ve §6.7 ile P5 kabulü Rapier'in ilk `data-durum="hazir"`dan sonra yüklenmesini istiyor. `hazir` bu yüzden "fizik kullanılabilir (yedek kip)" anlamında hemen çözülür; Rapier için `fizikEki(f).rapierHazir` ve `fizikEki(f).rapierBekle()` var (test: `oyuncu.test.ts`). 2026-12-11'de uzak dallar tarandı (main, paket/p1-cekirdek, p2-arazi-verisi, p7-bulut): `fizik.hazir`'ı yalnız `ana.ts` ve `oyuncu/index.ts` kullanıyor, hiçbiri "Rapier hazır" anlamında değil. P6 dalı henüz yok; bütünleştirmede P6'nın (`icerikKur`, `yapiEkle`) `hazir`'a Rapier anlamı yüklemediği yeniden denetlenmeli (`yapiEkle` Rapier'den önce de çalışır, Rapier gelince kurulur). İstenen: arayuzler.ts satır 66'daki yorumun "fizik kullanılabilir (yedek kip; Rapier ilk görüntüden sonra gelir)" olması; isterse `FizikDunyasi`'na `readonly rapier: Promise<void>`.
- **Meshopt.** `varlik.gltf()` (P1) Meshopt çözücüsü kurmuyor; oyuncu modeli kendi GLTFLoader'ıyla yükleniyor. P1 Meshopt ve KTX2 eklerse `model.ts` `b.varlik.gltf`'e geçebilir. KTX2 dokulu karakter bugün yüklenmez; P7'nin WebP sürümü yüklenir.
- **Arazi saplaması.** S0 arazi saplaması yüzeyi 15 m ızgarayla çiziyor, çarpışma parçaları 3,75 m. Yamaç ve rampa diplerinde çizilen yüzey ile fizik ayrışıyor: 50° yamaç dibinde çizim ayağın ≈ 2 m üstünde kalıyor. P4'te görüntü ve fizik aynı köşeleri kullanır (§6.5); senaryo bu yüzden yamaçta görüntü almıyor.
- **MIMARI.md §6.7'den sapmalar (P1 ya da kullanıcı onayıyla belgeye işlenmeli):**
  - Hızlı koşu Shift+Ctrl yerine Shift + Boşluk (Ctrl+W / Ctrl+Shift+W sekmeyi ve pencereyi kapatır).
  - Animasyon: `crossFadeTo (0,2 s)` ve tek `timeScale = hız / adimHizi` yerine sürekli hız ağırlıkları, ortak faz ve temas fazlı oynatma (yukarıda).
  - `fizik.hazir` anlamı (yukarıda).
- **Performans ölçümü yalnız yazılım çizicide.** `sabitAdim + fizik.adim` uzak sunucuda (GPU yok, SwiftShader) ölçüldü ve bilgi amaçlıdır; gerçek GPU'da FPS ve kare süresi bütünleştirmede ölçülmeli.
- **Eğimde hız.** Rapier KCC eğimde hareketi yüzeye izdüşürür. Yatay ilerleme 30°'de %75, 45°'de %50 olur; "önü kapalı" sezgisinin eşiği bu yüzden %35.
- **Sonraki dilim:** eğimde ayak IK'sı, düşme ve iniş klipleri, kumanda.
