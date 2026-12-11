# araclar/arazi: yükseklik verisi (P2)

Copernicus GLO-30 DGED 2023_1 yüzey modelinden (DSM) UTM 38N ızgarasında `.karo` yükseklik piramidini ve
`dogubayazit` bölge dosyasını üretir (MIMARI.md §5.1–5.4, §10.3). Çıktılar git dışıdır.

```
statik/dunya/v1/yuks/liste.json          KatmanListesi (karolar + üretim kaydı)
statik/dunya/v1/yuks/{z}/{x}/{y}.karo    z=3 (ufuk), z=4–5 (yakın kutu), z=6–8 (yalnız düzeltilen yerler)
statik/dunya/v1/bolge/dogubayazit.json   BolgeTanimi
ciktilar/arazi/rapor.json                süre, bellek, karo sayıları, düzeltme ve kabarıklık ölçümleri
ciktilar/arazi/denetim.json              denetle:arazi sonucu
ciktilar/arazi/duzeltmeler-uygulanan.geojson   uygulanan platform ve yol geometrisi (WGS84)
ciktilar/arazi/onizleme/*.png            gölgeli kabartma önizlemeleri (onizleme.ts)
```

Git'te duran girdiler ve anlık görüntüler (`araclar/arazi/anlik/`):

```
anlik/osm-dogubayazit.json   üretimin okuduğu OSM alt kümesi (13 nesne, ODbL); kaynaklar.json 'osm', sha256 sabit
anlik/dogubayazit.json       bölge dosyasının anlık görüntüsü; bolge.test.ts üretilen dosya yokken (CI) bunu denetler
```

## Çalıştırma

```
# Git Bash; ham veriler ana klasörün önbelleğinde
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run arazi
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run denetle:arazi                       # bir ölçüt kalırsa 1
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run denetle:arazi -- --belirleyicilik   # iki üretim daha, ≈ 1 dk
node araclar/arazi/onizleme.ts                                                         # ciktilar/arazi/onizleme/
npm run arazi -- --anlik            # bölge dosyasını anlik/ altına da yazar (bölge değişince commit'lenir)
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek node araclar/arazi/osm-alt.ts --denetle    # OSM alt kümesi
```

`uret.ts` seçenekleri: `--cikti <klasör>` (varsayılan `statik/dunya/v1`), `--rapor <dosya>`, `--bolge <id>`,
`--sessiz`, `--anlik`.

**Temiz makinede** (GitHub dahil) ham önbellek gerekmez: altı DEM karosu ve WorldCover karosu `kaynaklar.json`'daki
adreslerden indirilir (ağ hatasında dört deneme; bayt ve sha256 doğrulanır), OSM verisi git'tedir. Önbellek düzeni:
N39E044 S0'dan beri `dem/glo30-opentopo/`, P2'nin indirdiği beş karo `dem/glo30-opentopo-ufuk/`;
`indir.ts`, içinde `kaynaklar.json`'da adı geçmeyen dosya olan bir klasöre indirme yapmaz.

**OSM.** Tam Overpass anlık görüntüsü (`onbellek/osm/dogubayazit-8km.json`, 1,6 MB, sha256 `4a349064…`) yeniden
indirilemez: Overpass her zaman bugünkü veriyi verir. Üretimin okuduğu nesneler (relation 1382693 ve üç üye way'i,
iki `entrance=main` düğümü, "İshak Paşa Sarayı yolu" ref 04-28'in yedi way'i, köprüler dahil) `osm-alt.ts` ile
belirleyici olarak çıkarılıp `anlik/osm-dogubayazit.json` olarak git'e girdi (17.465 bayt). Seçim
`duzeltmeler.geojson`'dan gelir; nesneler hiç değiştirilmeden, anlık görüntüdeki sırasıyla yazılır. Alt kümeyle
ve tam anlık görüntüyle yol parçaları, dış halka, en küçük dikdörtgen ve girişler aynı çıkıyor; bölge dosyası da
(üretim kaydı dışında) aynı. `osm.test.ts` CI'da alt kümenin bayt ve sha256'sını ve `duzeltmeler.geojson`'un
istediği nesnelerin tam olarak kendisi olduğunu denetler. Lisans ODbL 1.0, © OpenStreetMap katkıda bulunanları.

**Üretim tarihi** duvar saatinden alınmaz: `SOURCE_DATE_EPOCH` verilmişse o, yoksa HEAD commit'inin tarihi
(`git log -1 --format=%ct`), git yoksa OSM anlık görüntüsünün tarihi. Aynı commit ve aynı girdiler hangi gün
çalışırsa çalışsın aynı baytları verir. `--belirleyicilik` ikinci üretimi duvar saati 400 gün ileride
çalıştırır (`saat-kaydir.ts`); çıktılardan biri saate bağlı olsaydı sha256 listeleri ayrışırdı.

## Boru hattı

| Adım | Dosya | Ne yapar |
|---|---|---|
| indir | `indir.ts`, `kaynaklar.json` | Eksikleri indirir (`.part-<pid>` → yeniden adlandırma; ağ hatasında 4 deneme), bayt ve sha256 doğrular. OSM alt kümesi git'te (`osm-alt.ts`) |
| dem-oku | `dem.ts` | Altı 1° karonun ufuk kutusuna düşen penceresini tek yay saniyesi mozaiğine yerleştirir. PixelIsPoint: köken sol üst pikselin merkezi. Komşu karoların ortak kenar pikselleri karşılaştırılır |
| ana raster | `raster.ts` | Ufuk kutusu + 8 örnek pay, 30 m: 4.113² örnek. Her örnek için `ortak/utm.ts` ters Krüger + Catmull-Rom; doğrudan Uint16 birime (0,1 m) |
| ölç | `olc.ts` | Oynanabilir alanda DSM kabarıklığı (WorldCover 50); yalnız rapor |
| düzelt | `duzeltme.ts`, `osm.ts`, `araclar/veri/duzeltmeler.geojson` | Önce platform kurulur, sonra yollar (giriş bağlantısı platform yüksekliğini ister); uygulama sırası dosyadaki sıra: saray yolu yatağı (girişe rampa dahil), sonra şevli saray platformu |
| piramit | `raster.ts`, `uret.ts` | z=4 = [1 2 1](z=5), z=3 = [1 2 1](z=4), tam sayı birimde. z=6–8 = z=5'in bikübik büyütmesi + düzeltme; yalnız en az bir örneği değişen karolar |
| bölge | `bolge.ts`, `araclar/veri/bolgeler.json` | `BolgeTanimi` |
| denetle | `denetle.ts`, `karolar.ts` | MIMARI.md §10.3 ve plan kabul ölçütleri, saray çevresi şev, giriş yaklaşımı ve tetik zemini; 30 ölçüt (`--belirleyicilik` ile 31). Bir ölçüt bile kalırsa 1 ile çıkar |

Karo başlığı: `hMin`/`hMax` 259² örneğin (önlük dahil) en küçüğü ve büyüğü. `hata`: z≤5'te seviyenin bilineer
yüzeyinin z=5 örneklerinden en büyük sapması; z=6–7'de z=8 aralıklı düzeltilmiş yüzeyden; z=5 ve z=8'de 0.
`bayrak`: bit0 düzeltme içerir, bit1–3 kaynak kodu (1 = GLO-30 2023_1, OpenTopography).

**Saray düzeltmeleri** (`duzeltmeler.geojson`, ikisi de `durum: tahmin`):

- **Platform:** 115 × 50 m taban (`saray-olculer.json`). Merkezi OSM dış halkasının ağırlık merkezi, uzun ekseni
  en küçük dikdörtgeninden (ızgara azimutu 115,71°). Yüksekliği ana girişi çevreleyen dört ham DSM pikselinin
  medyanı. Platformun dışında zemin bir **şev zarfına** yumuşakça kırpılır: zarf kenarda sıfırdır, 15 m'de eğimi
  şev sınırına çıkar (dolgu 43°, yarma 20°), sonra o eğimle büyür; zemin zarfın içindeyse hiç değişmez. Böylece
  düzeltilmiş yüzeyin eğimi max(ham eğim, şev sınırı)'nı aşmaz (`duzeltme.test.ts`). Etki 80 m'de söner; araç,
  sönüm bandında 0,1 m'den büyük etki görürse durur.
- **Saray yolu:** OSM "İshak Paşa Sarayı yolu" (ref 04-28), 8 m yatak, 8 m omuz, köprüler atlanır. Saraya en
  yakın ucu ana girişe (node 14122206741) düz bir bağlantıyla uzatılır (44,1 m). Girişten geriye 100 m'lik
  rampada profil, eşikte platform yüksekliğine eğimsiz varan kübik Hermite eğrisiyle değiştirilir; rampanın
  ötesinde değer ve eğim sürekli.

## Plandan ve MIMARI.md'den sapmalar (gerekçeli)

Onay bekleyenler (kullanıcı ya da bütünleştirme): 1, 2, 3, 5 ve 6. 7 başka paketlerin dosyalarında düzeltme istiyor.

1. **İshak Paşa ölçütü TUTMUYOR; `denetle:arazi` 1 ile çıkıyor.** Eşik yazıldığı gibi (1.936,7 ± 1 m) duruyor;
   gevşetilmedi ve geçmiş sayılmıyor (önceki sürümdeki "karar bekliyor" durumu kaldırıldı). z=5 bikübik
   1.938,60 m (+1,90). Neden veri ya da ızgara değil, belgenin kendi içindeki çelişki: MIMARI.md Ek A.2'deki
   başvuru değerleri GLO-30'un **bilineer** değerleri (bu araç da aynısını buluyor: 1.591,36 / 1.443,11 /
   1.936,71 m), §10.3 ise z=5'i **bikübikle** okuyor. Nokta sırt üstünde; aynı DEM'in bilineer ve bikübik
   değerleri burada 1,57 m ayrışıyor (1.936,71 / 1.938,28). Aynı çekirdekle fark (z=5 bikübik − DEM bikübik)
   0,32 m; diğer iki noktada 0,30 / −0,15 m. Satır KALDI'dır; iki seçenek bilgi olarak ayrıca hesaplanır:
   - **B (önerilen): başvuru GLO-30 bikübik 1.938,3 m, eşik ± 1 m** → fark 0,30 m. Değişecek yer: MIMARI.md
     §10.3 tablosu ve Ek A.2 (İshak Paşa başvuru değeri ve "bikübik").
   - A: eşik ± 2 m → fark 1,90 m. Değişecek yer: MIMARI.md §10.3 ve plan P2 kabul ölçütü.

   Karar verilince `denetle.ts` `BILINEN_NOKTALAR`'da İshak Paşa satırı değişir (B: `h: 1938.3`, `karar` silinir).
2. **Platform yüksekliği.** §5.3'teki "sarayın 40–100 m dışındaki halkanın DSM medyanı" burada 1.905,15 m:
   saray merkezindeki DSM'nin (1.938,4 m) 33 m altı. Saray bir sırtın ucunda; kuzey ve batı yanları dik iniyor ve
   bütün halkayla platform tepenin içine çukur olarak oyuluyordu. Önceki sürümdeki "halkanın ana girişe bakan
   ±45° dilimi" de güvenilir değildi: 18 piksellik, iki tepeli (p10 1.905, p90 1.947 m) bir dağılımın medyanı;
   merkez 5,7 m kayınca 1.935,5 m'den 1.938,4 m'ye sıçradı. Yükseklik artık kapı eşiğinden ölçülüyor: **ana
   girişi çevreleyen dört ham pikselin medyanı, 1.936,4 m** (1.930,81 / 1.936,31 / 1.936,55 / 1.938,96 m; biri
   kuzeye inen yamaçta, biri güneydoğudaki yüksek düzlükte, medyan ikisini dışarıda bırakır; girişteki bilineer
   değer 1.936,34 m). Halka içindeki 7 ham pikselin medyanı (çatılar dahil) 1.936,3 m; bina içindeki avlu
   pikselleri 1.935,5–1.936,3 m. Bütün kestirimler `rapor.json` `duzeltmeler.saray-platformu.yukseklik`'te.
3. **Platform merkezi ve kenarı.** (a) Merkez en küçük dikdörtgenin merkezi değil, dış halkanın **ağırlık
   merkezi** (§5.3 "OSM'den alınır" der, hangisi olduğunu söylemez). En küçük dikdörtgenin merkezi 115 × 50 tabanı
   güneybatıya kaydırıyordu: halkanın batı bloğu kuzey-kuzeydoğuya kayık, dikdörtgenin güneybatı köşesi halkanın
   dışında kalıyor ve orada ham DSM platformun ≈ 13 m altındaydı. Ağırlık merkezinde taban halkanın içinde
   %87,1 yerine %91,3; ana giriş platform kenarına 4,4 m yerine 1,5 m; merkez bolgeler.json orijinine ≈ 2 m.
   (b) Kenarda "15 m'lik yumuşak geçiş" (zemini sabit platform yüksekliğine karıştırma) yerine **şev zarfı**
   (yukarıda). Karıştırma yamaç eğimine eklendiği için batı ucunda ve güney-güneybatı yanında 64–67°'lik dik bir
   set oluşturuyordu (eski çıktıda bağımsız doğrulamanın ölçümü 66,6°; bu araçla 64,6°). 15 m artık zarfın
   yuvarlatma genişliği. Şev sınırları tahmin: dolgu 43° (saray çevresindeki doğal yamaçların en dik eğimi,
   44,7°, aşılmasın), yarma 20°.
4. **Saray yolu girişe uzatıldı.** OSM'de yol, girişin 44,1 m güneydoğusunda bitiyor; önceki sürümde bu ara ham
   DSM'ydi ve yolun son ≈ 50 m'si DSM'deki kabarıklığı izliyordu (yolun OSM ucunda ham 1.938,1 m, giriş önünde
   ≈ 1.937,8 m): kapının hemen önünde platformdan ≈ 2,2–2,5 m yüksek bir tümsek. Şimdi yatak girişe kadar
   uzanıyor ve son 100 m eşiğe iner (OSM ucunda yatak 1.936,2 m; rampa içinde hamdan en büyük fark 1,96 m).
5. **Başlangıç noktası** girişten **yol boyunca 600 m** geride (kuş uçuşu saray merkezine 482 m). Yol artık
   girişte bittiği için 600 m girişten ölçülür (önceki sürümde OSM yol ucundan, kuş uçuşu 458 m). Plan
   "saraya ≈ 600 m" diyor; kuş uçuşu 600 m alınsaydı yol, sarayın güneyindeki kıvrım yüzünden 1,6 km olurdu
   (yürüyüşle ≈ 19 dk). `bolgeler.json` `baslangic.yolBoyuM` ile değiştirilebilir; kullanıcı kararı (§15-7) açık.
6. **Saray yapısının yönü ve tabanı.** `YapiYerlesimi.yon` girişe bakar (uzun eksen, giriş tarafına:
   ızgara azimutu 115,71°). Sözleşmeye göre `en` yöne dik (cephe), `boy` yön boyunca; giriş kısa (doğu)
   cephede olduğundan `taban = { en: 50, boy: 115 }`. P7 modeli bu düzene göre (+z = giriş cephesi) kurmalı.
   Yapı konumu platform merkezi (ağırlık merkezi, E 425.143,86 / N 4.374.887,40).
7. **Uzun eksen açısı.** OSM dış halkasının (way 95822585) en küçük dikdörtgeninde uzun eksen ızgara
   azimutu 115,71°, coğrafi 115,16° (yakınsama −0,554°); kaynaklardaki "doğu–batı" (90°) ile fark 25,2°.
   MIMARI.md §5.3'teki ve `saray-olculer.json`'daki "≈65°" bu açıyla uyuşmuyor (180° − 115,7° = 64,3°: büyük
   olasılıkla yön karıştırıldı). İkisi de bu paketin dosyası değil; bütünleştirmede 115,7° (ızgara) olarak
   düzeltilmeli.
8. **Tetik** bolgeler.json'daki kullanıcı kararıyla (`tur: 'yer'`, `istem: 'İshak Paşa Sarayı · incele [E]'`);
   plandaki `sahne`/`donusYeri` alanları yazılmadı. OSM'deki iki `entrance=main`'den saraya en yakın olan
   (node 14122206741, merkeze 59,0 m) seçildi; diğeri (14122206772) 484,2 m uzakta.
9. **Düzeltmeler yalnız z=6–8'de.** z=3–5 DEM'in kendisidir (denetim ölçütleri ham veriyle karşılaştırır).
   Düzeltme karosu, en az bir örneği 0,1 m'den fazla değişen karodur; böylece komşusuz karo kenarları z=5'in
   bikübik büyütmesiyle aynı kalır (denetlenir) ve P4 bu karoların çevresinde dikiş görmez.

## Ölçülen değerler

Kullanıcının isteğiyle ağır komutlar GitHub'da çalışır (`araclar/uzak.mjs`; Ubuntu, 2 çekirdek, 7,9 GB,
Node 24.22.3, zlib 1.3.2.1-motley). Son ölçüm: koşu 48651485017 (commit 7046022; DEM ve WorldCover
karoları uzak önbellekten). Ortamlar arası karşılaştırma (yerel Windows 11, Node 24.13, zlib 1.3.1-470d3a2,
ba6ec67) tablonun altında.

| Ne | Değer |
|---|---|
| `npm run arazi` süresi | 20,7 s (ana raster 13,6 s, DEM okuma 2,0 s, düzeltme karoları 1,7 s); GNU time 21,0 s |
| Tepe bellek (maxRSS, sınır 1.536 MB) | 320 MB (`process.resourceUsage`); GNU time 327.420 KB |
| `denetle:arazi` | 29 geçti, **1 kaldı (İshak Paşa, sapma 1)** → çıkış 1; 4,2 s, 335 MB |
| `denetle:arazi -- --belirleyicilik` | 30 geçti, 1 kaldı (aynı satır) → çıkış 1; belirleyicilik satırı geçti; 44,4 s |
| `npm test` | 79 test geçti |
| DEM mozaiği | 5.228 × 4.051 px, 6 karo; 0 NaN, 0 sıfır, ortak kenar pikselleri farksız |
| OpenTopography ile AWS kopyası (N39E043 penceresi; yalnız yerel, AWS kopyası indirilmez) | 109.592 piksel, 0 fark |
| Karo sayısı | z=3: 16, z=4: 30, z=5: 120, z=6: 3, z=7: 5, z=8: 11 (toplam 185) |
| `yuks/` toplamı | 12,71 MB (sınır 15 MB); ortalama karo z=3 86,7 · z=4 79,4 · **z=5 71,4** · z=6 59,2 · z=7 40,5 · z=8 26,1 KB |
| En büyük `hata` | z=3 92,9 m · z=4 54,2 m · z=6 3,2 m · z=7 1,8 m (dağlık karolar) |
| Zirve | z=5 en büyük 5.118,5 m; Wikidata Q72303 noktasına 12,7 m |
| Bilinen noktalar (z=5 bikübik) | Doğubayazıt 1.591,75 (+0,35) · Meteor Çukuru 1.442,52 (−0,58) · İshak Paşa 1.938,60 (+1,90: **kaldı**, sapma 1) m |
| Ham DEM pikseli – z=5, 10.000 nokta | medyan 0,098 m, p95 0,76 m, en büyük 4,11 m |
| Karo kenarları | 239.316 karşılaştırmada 0 fark; düzeltme karolarının komşusuz kenarlarında 10.771 örnekte 0 taşma |
| Piramit | z=4 ve z=3 [1 2 1] süzgecinden 0 birim fark (2.001.050 ve 500.004 örnek) |
| Belirleyicilik | iki üretimde 187 dosyanın sha256'sı aynı; ikinci üretimin duvar saati 400 gün ileride (2028-01-14), üretim tarihi ikisinde de HEAD commit tarihi. Ana çıktıdan 2 dosya (`liste.json`, bölge) yalnız `gitSha`'da farklı: ana üretim `--anlik` ile anlık görüntüyü yazınca ağaç "kirli" sayıldı |
| DSM kabarıklığı (oynanabilir alan, 6.710 yapılaşmış örnek) | medyan 0,23 m, p90 1,94 m, p99 6,43 m, en büyük 36,1 m → medyan 2 m eşiğinin altında; açma önerilmiyor |
| Saray platformu | 115 × 50 m, **1.936,4 m**, merkez E 425.143,86 / N 4.374.887,40 (ağırlık merkezi; en küçük dikdörtgenin merkezine 5,73 m); OSM en küçük dikdörtgeni 124,6 × 66,7 m; ana giriş platform kenarına 1,48 m |
| Platform şevi | en büyük dolgu 14,9 m (güneybatı köşesi), en büyük yarma 0,4 m, etki 63,3 m'ye kadar, sönüm bandında 0 m |
| Saray çevresi en dik eğim (400 × 400 m, 3,75 m ızgara, merkezi fark) | ham 44,7°, düzeltilmiş 44,6° (z=8 karolarından; önceki sürüm 64,6°). En dik nokta sarayın 115 m doğu, 168 m kuzeyinde, doğal yamaçta |
| Giriş yaklaşımı (ölçüm yolunun son 150 m'si) | tümsek 0,01 m; girişte 1.936,39 m, 50 m geride 1.936,07, 100 m geride 1.934,61, 150 m geride 1.933,17 m; tetikte zemin − platform −0,01 m |
| Saray yolu | 4 parça (1.585 + 1.046 + 3.203 + 226 m; saray parçası girişe bağlantıyla); 2 köprü atlandı; rampa dışında profilin hamdan en büyük farkı 1,72 m; en dik boyuna eğim %17,4 |
| Açık içerik özeti (gzip'siz karolar, makineler arası karşılaştırma için) | `rapor.json` `karolar.acikIcerikOzetiSha256` |

**gzip baytları ortama bağlı.** Karolar `zlib.gzipSync(düzey 9)` ile sıkıştırılır; Node'un zlib'i sürüme ve
işlemciye göre farklı (ama geçerli) gzip akışı üretebilir. Yerel (zlib 1.3.1-470d3a2) ve GitHub (zlib
1.3.2.1-motley) çıktılarında 185 karonun 185'inde gzip baytı farklı, **açılmış içerik birebir aynı** (bağımsız
doğrulama, koşu 48644898520). Bu yüzden `--belirleyicilik`in sha256 listeleri ve `rapor.json`'daki
`bolge.sha256` yalnız **aynı makinede ve aynı Node/zlib** ile karşılaştırılabilir; makineler arasında taşınmaz.
Makineler arası karşılaştırmada aynı çıkanlar: bölge dosyası (`uretim` alanı dışında), `liste.json`'un karo
listesi ve `karolar.acikIcerikOzetiSha256` (gzip'siz karo baytlarının özeti).

Akıcılık ölçümü bu paketin konusu değil (veri aracı); GPU'lu ölçüm bütünleştirmeye kalır.

## Bilinen sınırlamalar

- **Yalnız 2B'de bakıldı.** Şevli platform ve girişe rampa gölgeli kabartma önizlemesinde (`onizleme.ts`) ve
  sayısal ölçütlerle denetlendi; 3B'de (P4 araziyle) bakılmadı. Güneybatı köşesindeki ≈ 15 m'lik dolgu şevi
  ve girişe inen yatağın yol ucundaki ≈ 2 m'lik yarması 3B'de değerlendirilmeli; gerçek sarayda bu köşede istinat
  duvarı olabilir (P7 "araziye gömülen kaide").
- **DSM:** Copernicus bir yüzey modeli. Kasabada kabarıklık küçük çıktı (medyan 0,23 m) ama tek tek
  bina kümelerinde 6 m'yi aşan yerler var (p99 6,4 m, en büyük 36 m). Sarayın kendisi de DSM'de duruyor;
  platform bunu siler. Platform yüksekliği (kapı eşiği) DSM'den kestirim; ± 1–2 m belirsiz.
- **Saray yolu genişliği (8 m), omuz (8 m), profil yumuşatması (σ = 30 m), rampa (100 m)** tahmin; OSM'de
  `width` yok. Köprüler (way 438377105, 438380261) atlandı: köprünün altındaki vadi olduğu gibi kalır, köprü
  modeli yok. Kasaba içindeki yaya parçası (way 1552243784, `ref` yok) seçime girmedi.
- Oynanabilir çokgen kutunun kendisi: kutu Doğubayazıt ilçe sınırının (geoBoundaries ADM2) tamamen içinde.
  Kutu ilçe sınırını keserse araç durur; kesişim çokgeni henüz yazılmadı.
- OpenTopography'nin kullanım şartları ve atıf politikası okunmadı (MIMARI.md §13, risk).
- GitHub koşucusunda `opentopography.s3.sdsc.edu` adı zaman zaman çözülemiyor (koşu 48642257615'te
  `fetch failed`; 48642597446'da tanı adımındaki curl "Could not resolve host" dedi, indirme sonra geçti).
  İndirme dört kez dener; yine de kalırsa koşu yinelenir.
- Uzak önbellekte eski düzenle indirilmiş altı karo `dem/glo30-opentopo/` altında da duruyor (yeni düzenden
  önceki koşular); zararsız, yalnız yer kaplıyor.
