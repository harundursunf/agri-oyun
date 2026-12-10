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
AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run denetle:arazi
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
| düzelt | `duzeltme.ts`, `osm.ts`, `araclar/veri/duzeltmeler.geojson` | Saray yolu yatağı, sonra saray platformu |
| piramit | `raster.ts`, `uret.ts` | z=4 = [1 2 1](z=5), z=3 = [1 2 1](z=4), tam sayı birimde. z=6–8 = z=5'in bikübik büyütmesi + düzeltme; yalnız en az bir örneği değişen karolar |
| bölge | `bolge.ts`, `araclar/veri/bolgeler.json` | `BolgeTanimi` |
| denetle | `denetle.ts`, `karolar.ts` | MIMARI.md §10.3 ve plan kabul ölçütleri; 27 ölçüt (`--belirleyicilik` ile 28). Durumlar: geçti, kaldı, karar bekliyor |

Karo başlığı: `hMin`/`hMax` 259² örneğin (önlük dahil) en küçüğü ve büyüğü. `hata`: z≤5'te seviyenin bilineer
yüzeyinin z=5 örneklerinden en büyük sapması; z=6–7'de z=8 aralıklı düzeltilmiş yüzeyden; z=5 ve z=8'de 0.
`bayrak`: bit0 düzeltme içerir, bit1–3 kaynak kodu (1 = GLO-30 2023_1, OpenTopography).

## Plandan ve MIMARI.md'den sapmalar (gerekçeli)

1, 2 ve 4 kullanıcının ya da bütünleştirmenin onayını bekliyor; 3 karar bekliyor; 5 başka paketlerin
dosyalarında (MIMARI.md §5.3, `saray-olculer.json`) düzeltme istiyor.


1. **Platform yüksekliği.** §5.3'teki "sarayın 40–100 m dışındaki halkanın DSM medyanı" burada 1.905,1 m
   çıktı: saray merkezindeki DSM'nin (1.938,4 m) 33 m altı. Saray bir sırtın ucunda; kuzey ve batı yanları
   dik iniyor (kesitler: uzun eksende batıya 100 m'de 1.912,6 m, kısa eksende kuzeye 100 m'de 1.894 m).
   Bütün halkayla platform tepenin içine 33 m'lik çukur olarak oyuluyordu (önizlemede görüldü). Kapı zemin
   seviyesinde olduğundan halkanın **ana girişe bakan ±45° dilimi** kullanıldı: **1.935,5 m** (18 ham piksel).
   Karşılaştırma için eksen yönlerindeki dört ±45° dilimin medyanları: doğu-güneydoğu (115,7°) 1.938,4 ·
   güney-güneybatı 1.930,6 · batı-kuzeybatı 1.893,0 · kuzey-kuzeydoğu 1.894,1 m. Durum `tahmin`; ayrıntı
   `duzeltmeler.geojson` ve `rapor.json`'da.
2. **Başlangıç noktası** yolun saray ucundan **yol boyunca 600 m** geride (kuş uçuşu 458 m). Kuş uçuşu 600 m
   alınsaydı yol, sarayın güneyindeki kıvrım yüzünden 1,6 km olurdu (yürüyüşle ≈ 19 dk). `bolgeler.json`
   `baslangic.yolBoyuM` ile değiştirilebilir; kullanıcı kararı (§15-7) açık.
3. **İshak Paşa ölçütü TUTMUYOR: karar bekliyor.** Eşik yazıldığı gibi (1.936,7 ± 1 m) duruyor; gevşetilmedi.
   z=5 bikübik 1.938,60 m (+1,90). Neden veri ya da ızgara değil, ara değerleme çekirdeği: MIMARI.md Ek A.2'deki
   başvuru değerleri GLO-30'un **bilineer** değerleri (bu araç da aynısını buluyor: 1.591,36 / 1.443,11 /
   1.936,71 m), §10.3 ise z=5'i **bikübikle** okuyor. Nokta sırt üstünde; aynı DEM'in bilineer ve bikübik
   değerleri burada 1,57 m ayrışıyor (1.936,71 / 1.938,28). Aynı çekirdekle fark (z=5 bikübik − DEM bikübik)
   0,32 m; diğer iki noktada 0,30 / −0,15 m. `denetle:arazi` bu ölçütü "KARAR BEKLİYOR" olarak yazar, iki seçeneği
   ayrıca hesaplar ve 0 ile çıkar (`--kati` ile 1):
   - **B (önerilen): başvuru GLO-30 bikübik 1.938,3 m, eşik ± 1 m** → fark 0,30 m, geçer. Değişecek yer:
     MIMARI.md §10.3 tablosu ve Ek A.2 (İshak Paşa başvuru değeri ve "bikübik").
   - A: eşik ± 2 m → fark 1,90 m, geçer. Değişecek yer: MIMARI.md §10.3 ve plan P2 kabul ölçütü.

   Karar bütünleştirmede (kullanıcı ya da bütünleştirme) verilir; o zaman yalnız `denetle.ts` `BILINEN_NOKTALAR`
   değişir.
4. **Saray yapısının yönü ve tabanı.** `YapiYerlesimi.yon` girişe bakar (uzun eksen, giriş tarafına:
   ızgara azimutu 115,71°). Sözleşmeye göre `en` yöne dik (cephe), `boy` yön boyunca; giriş kısa (doğu)
   cephede olduğundan `taban = { en: 50, boy: 115 }`. P7 modeli bu düzene göre (+z = giriş cephesi) kurmalı.
5. **Uzun eksen açısı.** OSM dış halkasının (way 95822585) en küçük dikdörtgeninde uzun eksen ızgara
   azimutu 115,71°, coğrafi 115,16° (yakınsama −0,554°); kaynaklardaki "doğu–batı" (90°) ile fark 25,2°.
   MIMARI.md §5.3'teki ve `saray-olculer.json`'daki "≈65°" bu açının 180°'ye tümleyeni (180° − 115,7°) gibi
   görünüyor. İkisi de bu paketin dosyası değil; bütünleştirmede düzeltilmeli.
6. **Tetik** bolgeler.json'daki kullanıcı kararıyla (`tur: 'yer'`, `istem: 'İshak Paşa Sarayı · incele [E]'`);
   plandaki `sahne`/`donusYeri` alanları yazılmadı. OSM'deki iki `entrance=main`'den saraya en yakın olan
   (node 14122206741, merkeze 62,1 m) seçildi; diğeri (14122206772) 488,8 m uzakta.
7. **Düzeltmeler yalnız z=6–8'de.** z=3–5 DEM'in kendisidir (denetim ölçütleri ham veriyle karşılaştırır).
   Düzeltme karosu, en az bir örneği 0,1 m'den fazla değişen karodur; böylece komşusuz karo kenarları z=5'in
   bikübik büyütmesiyle aynı kalır (denetlenir) ve P4 bu karoların çevresinde dikiş görmez.

## Ölçülen değerler

İki ortamda: **GitHub** (temiz koşu, Ubuntu, 2 çekirdek, 7,9 GB, Node 24.22.3; koşu 48642597446; DEM ve
WorldCover karoları indirildi, ham OSM önbelleği yok) ve **yerel** (Windows 11, Node 24.13; ba6ec67). İki ortamın
çıktısı aynı: bölge dosyası (üretim kaydı dışında) ve `liste.json` karo listesi farksız.

| Ne | GitHub | Yerel |
|---|---|---|
| `npm run arazi` süresi | 27,9 s (kaynak hazırlama ve indirme 7,8 s, ana raster 13,5 s, DEM okuma 2,0 s, düzeltme karoları 1,7 s); GNU time 28,2 s | 24,1 s (ana raster 15,7 s) |
| Tepe bellek (maxRSS, sınır 1.536 MB) | 328 MB (`process.resourceUsage`); GNU time 335.984 KB | 286 MB |
| `denetle:arazi` | 26 geçti, 1 karar bekliyor (İshak Paşa), 0 kaldı; 4,1 s, 316 MB | — |
| `denetle:arazi -- --belirleyicilik` | 27 geçti, 1 karar bekliyor, 0 kaldı; 43,7 s | — |

Aşağıdaki değerler iki ortamda aynı:

| Ne | Değer |
|---|---|
| DEM mozaiği | 5.228 × 4.051 px, 6 karo; 0 NaN, 0 sıfır, ortak kenar pikselleri farksız |
| OpenTopography ile AWS kopyası (N39E043 penceresi; yalnız yerel, AWS kopyası indirilmez) | 109.592 piksel, 0 fark |
| Karo sayısı | z=3: 16, z=4: 30, z=5: 120, z=6: 3, z=7: 5, z=8: 11 (toplam 185) |
| `yuks/` toplamı | 12,71 MB (sınır 15 MB); ortalama karo z=3 86,7 · z=4 79,4 · **z=5 71,4** · z=6 59,2 · z=7 40,5 · z=8 26,1 KB |
| En büyük `hata` | z=3 92,9 m · z=4 54,2 m · z=6 5,3 m · z=7 3,5 m (dağlık karolar) |
| Zirve | z=5 en büyük 5.118,5 m; Wikidata Q72303 noktasına 12,7 m |
| Bilinen noktalar (z=5 bikübik) | Doğubayazıt 1.591,75 (+0,35) · Meteor Çukuru 1.442,52 (−0,58) · İshak Paşa 1.938,60 (+1,90: **karar bekliyor**, sapma 3) m |
| Ham DEM pikseli – z=5, 10.000 nokta | medyan 0,098 m, p95 0,76 m, en büyük 4,11 m |
| Piramit | z=4 ve z=3 [1 2 1] süzgecinden 0 birim fark (2.001.050 ve 500.004 örnek) |
| Belirleyicilik | iki üretimde 187 dosyanın sha256'sı aynı; ikinci üretimin duvar saati 400 gün ileride (2028-01-14), üretim tarihi ikisinde de HEAD commit tarihi |
| DSM kabarıklığı (oynanabilir alan, 6.710 yapılaşmış örnek) | medyan 0,23 m, p90 1,94 m, p99 6,43 m → 2 m eşiğinin altında; açma önerilmiyor |
| Saray platformu | 115 × 50 m, 1.935,5 m, merkez E 425.139,08 / N 4.374.884,24; OSM en küçük dikdörtgeni 124,6 × 66,7 m |
| Saray yolu | 4 parça (1.585 + 1.046 + 3.158 + 226 m); 2 köprü atlandı; profilin hamdan en büyük farkı 1,72 m; en dik boyuna eğim %17,4 |

Akıcılık ölçümü bu paketin konusu değil (veri aracı); GPU'lu ölçüm bütünleştirmeye kalır.

## Bilinen sınırlamalar

- **DSM:** Copernicus bir yüzey modeli. Kasabada kabarıklık küçük çıktı (medyan 0,23 m) ama tek tek
  bina kümelerinde 6 m'yi aşan yerler var (p99). Sarayın kendisi de DSM'de duruyor; platform bunu siler.
- **Saray yolu genişliği (8 m), omuz (8 m), profil yumuşatması (σ = 30 m)** tahmin; OSM'de `width` yok.
  Köprüler (way 438377105, 438380261) atlandı: köprünün altındaki vadi olduğu gibi kalır, köprü modeli yok.
  Kasaba içindeki yaya parçası (way 1552243784, `ref` yok) seçime girmedi.
- Yol ucu ile saray girişi arasındaki ≈ 30 m düzeltilmedi (ham DSM).
- Oynanabilir çokgen kutunun kendisi: kutu Doğubayazıt ilçe sınırının (geoBoundaries ADM2) tamamen içinde.
  Kutu ilçe sınırını keserse araç durur; kesişim çokgeni henüz yazılmadı.
- OpenTopography'nin kullanım şartları ve atıf politikası okunmadı (MIMARI.md §13, risk).
- GitHub koşucusunda `opentopography.s3.sdsc.edu` adı zaman zaman çözülemiyor (koşu 48642257615'te
  `fetch failed`; 48642597446'da tanı adımındaki curl "Could not resolve host" dedi, indirme sonra geçti).
  İndirme dört kez dener; yine de kalırsa koşu yinelenir.
- Uzak önbellekte eski düzenle indirilmiş altı karo `dem/glo30-opentopo/` altında da duruyor (yeni düzenden
  önceki koşular); zararsız, yalnız yer kaplıyor.
