# araclar/yuzey: yüzey verisi (P3)

Arazinin yüzeyini üretir: uydu renk karoları, WorldCover örtü karoları, kar kuralı, Poly Haven detay dokuları ve
gök (HDRI). Hepsi küresel karo ızgarasında (MIMARI.md §4.2), belirleyici ve kaynaklıdır. Çıktılar git dışıdır.

```
statik/dunya/v1/renk/liste.json             KatmanListesi + ton eşleme, piksel geometrisi, dağ düzeltmesi
statik/dunya/v1/renk/{z}/{x}/{y}.webp       512 × 512 WebP, yalnız RGB, 2 px önlük; z=3 (16), z=4 (30), z=5 (25)
statik/dunya/v1/ortu/liste.json             KatmanListesi + uretim.parametre.kar (KarKurali) ve kalibrasyonu
statik/dunya/v1/ortu/{z}/{x}/{y}.karo       .karo v1, katman 2, u8 × 4, toplam 255; z=5 (120), z=6 (30), z=7 (5), z=8 (11)
statik/dunya/v1/doku/doku.json              6 katman: ölçü (m), kaynak URL, sha256, lisans, doğrusal ortalama renk
statik/dunya/v1/doku/{512,1k,2k}/{katman}_{diff,nor,arm}.jpg
statik/dunya/v1/gok/gok.json                güneşin HDRI içindeki yönü, kaynak piksel, Doğubayazıt yaz öğlesi hedefi
statik/dunya/v1/gok/qwantani_noon_puresky_{1k,2k}.hdr
ciktilar/yuzey/rapor.json                   süreler, tepe bellek, S2 baytları, sayılar
ciktilar/yuzey/denetim.json                 denetle:yuzey sonucu
ciktilar/yuzey/sha256-listesi.json          renk, ortu, doku, gok dosyalarının sha256'sı (belirleyicilik)
ciktilar/yuzey/*.png                        insan kontrolü (aşağıda)
```

## Çalıştırma

Ağır işler GitHub'da (`araclar/uzak.mjs`); yerel makinede yalnız `npm run tip`.

```
# uzakta: testler, iki ardışık üretim, denetim (≈ 4 dk)
node c:/agrioyun/araclar/uzak.mjs 'node --test "araclar/yuzey/*.test.ts" && npm run yuzey && cp ciktilar/yuzey/sha256-listesi.json ciktilar/yuzey/sha256-1.json && npm run yuzey -- --temiz && npm run denetle:yuzey -- --onceki ciktilar/yuzey/sha256-1.json' --dal paket/p3-yuzey-verisi

npm run yuzey                                  # bütün katmanlar
npm run yuzey -- --yalniz renk,doku            # seçilen katmanlar: kar, ortu, renk, doku, gok (ortu kar'ı da yapar)
npm run yuzey -- --temiz                       # seçilen katmanların çıktı klasörlerini önce siler
npm run denetle:yuzey [-- --onceki <sha256-listesi.json>]
node araclar/yuzey/doku-adaylari.ts            # doku adaylarının küçük resim panosu (üretime girmez)
node araclar/yuzey/osm-alt.ts [--denetle]      # OSM alt kümesini tam anlık görüntüden yeniden çıkarır (yerel)
```

Yerelde çalıştırılırsa ham veri kökü `AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek`. Temiz makinede (GitHub dahil)
önbellek gerekmez: WorldCover haritası (74 MB) ve iki DEM karosu `kaynaklar.json`'dan indirilir (bayt ve sha256
doğrulanır), S2 yalnız HTTP aralık istekleriyle okunur, OSM alt kümesi git'tedir (`anlik/osm-saray-yolu.json`),
Poly Haven dosyaları API'den (benzersiz kullanıcı aracı `agri-oyun-yuzey/1.0`, kişisel bilgi yok) indirilir; md5
API'den, sha256 `kaynaklar.json` `polyhaven.sabitler`'den doğrulanır.

Çıkış kodu: `yuzey` tepe bellek > 1,5 GB ya da S2 ≥ 300 MiB ise 1; `denetle:yuzey` bir ölçüt kalırsa 1.

## Boru hattı

| Adım | Dosya | Ne yapar |
|---|---|---|
| kaynaklar | `kaynaklar.json`, `indir.ts`, `veri.ts` | URL'ler yalnız burada; indirme `.part-<pid>` üstünden, bayt + sha256/md5 doğrulamalı, ağ hatasında 4 deneme (4xx'te hemen durur) |
| aralık | `aralik.ts` | S2 COG'ları için geotiff kaynağı: HTTP aralık isteği + disk önbelleği (`<onbellek>/s2-aralik/<karo>/`); küçük istekler 64 KB bloklardan; en çok 6 eşzamanlı istek; kullanılan aralıkların toplamı ve içerik parmak izi |
| raster | `raster.ts`, `donusum.ts` | EPSG:4326 karoları tek küresel piksel ızgarasında; PixelIsArea/PixelIsPoint `GTRasterTypeGeoKey`'den (DEM nokta türü: yarım piksel kayması yok); UTM → coğrafi ızgara ara değeri (16 örnekte bir kesin Krüger, arası bilineer, sapma ≈ 4 mm) |
| kar | `kar.ts`, `kar-ornek.ts` | zirvenin 8 × 8 km çevresinde (30 m, 69.960 iç örnek) WorldCover 70 oranı ve DEM; ızgara araması + eşik süpürmesi |
| örtü | `ortu.ts`, `yol.ts`, `osm-alt.ts` | her seviye için tek küresel ızgarada sınıf oranları (alt örnekli en yakın piksel), σ = 1 Gauss, en büyük kalanla 255'e nicemleme, z=7–8'de yol boyası, karolar ızgaradan kesilir |
| renk | `renk.ts`, `ton.ts`, `dag.ts` | 3 × 3 alt örnekli bilineer S2, dağ düzeltmesi, tek küresel ton eşleme, WebP |
| doku | `doku.ts`, `araclar/veri/doku-secimi.json` | Poly Haven 1k/2k asılları → mozjpeg ile yeniden kodlanmış 512/1k/2k |
| gök | `gok.ts` | HDR'ler olduğu gibi; RGBE çözücüyle en parlak piksel ve disk merkezi |
| önizleme | `onizleme.ts` | ciktilar/yuzey/*.png |
| denetim | `denetle.ts` | kabul ölçütleri (aşağıda) |

### Renk

- **Kaynak:** ESA WorldCover S2 RGBNIR 2021, altı 1° karo (N38–N40 × E043–E044). Dosyalar ≈ 560–606 MB; hiçbiri
  indirilmez. Dosya üst verisi (GDAL_METADATA, bu üretimde okundu) bant sırasını ve ölçeği yazıyor: Band 1 B04 Red,
  Band 2 B03 Green, Band 3 B02 Blue, Band 4 B08 Infrared; SCALE 0,0001; ürün "Sentinel-2 median L2A (RGBNIR)
  composite", 2021. MIMARI.md §5.5 ve risk 7'deki "gözlemden çıkarıldı, doğrulanmadı" notu artık geçersiz.
  COG 1024² iç karo, DEFLATE, piksel sıralı; overview katsayıları 2, 4, 8, 16.
- **Seviyeler ve S2 overview'u:** z=5 (oynanabilir alan + 8 km, 15,1 m/piksel) tam çözünürlükten; z=4 (yakın kutu,
  30,2 m) 2 katlı overview'dan; z=3 (ufuk kutusu, 60,5 m) **8 katlı** overview'dan (74 m kaynak, hafif büyütme).
  4 katlı overview'la z=3 tek başına ≈ 113 MB okuyordu ve toplam 351 MB'a çıkıyordu (sınır 300 MB). z=3 yalnız ufuk
  halkasında (56–66 km, sis altında) ve LOD köklerinde kullanılıyor; Ağrı Dağı 25 km'den z=4 rengiyle görünür.
- **Piksel geometrisi:** z seviyesinde piksel = kenar(z) / 508. p sütunlu, r satırlı (0 = kuzey) pikselin merkezi
  `E = köşeE + (p − 2 + 0,5)·piksel`, `N = köşeN + kenar − (r − 2 + 0,5)·piksel`. UTM noktasının doku koordinatı
  `u = (2 + (E − köşeE)/piksel)/512`, `v = (2 + (köşeN + kenar − N)/piksel)/512` (v aşağı). A'nın 508–511. sütunları
  doğu komşusunun 0–3. sütunlarıyla aynı yerdedir.
- **Ton eşleme (tek, küresel):** `çıktı = round(255 · sRGB_OETF(kenetle((ham − 0)/(10000 − 0), 0, 1)))`, üç kanalda aynı.
  Makro renk arazi malzemesinde albedo olarak kullanıldığı için (MIMARI.md §6.5: sRGB → doğrusal) yüzey yansıması
  doğrudan sRGB albedoya kodlanır; görüntüleme germesi ya da kazanç yok. Bu yüzden karolar referans görüntüden
  koyu görünür (ova medyanı R 1.762 → 116, G 1.434 → 106, B 1.089 → 93); ışık ve sahne ton eşlemesi parlaklığı verir.
  Referansla karşılaştırma için önizlemelerde karolar referansın germesine (`255·(ham/2500)^(1/1,6)`) geri çevrilir.
  Plan "kırpma yüzdelikleri ova penceresinden seçilir" diyordu; yüzdelikler (0,5–99,9) ölçülüp `renk/liste.json`'a
  yazıldı ama parametre olarak kullanılmadı: ürün tanımı (yansıma × 10.000) zaten mutlak ölçek veriyor.
- **Dağ düzeltmesi** (`dag.ts` başındaki yorum birebir tanımdır): yıllık medyan kompozitte Ağrı Dağı'nın üst
  yamaçları bloklu beyaz. Doymuş sayılan: `min(R,G,B) ≥ 2.689` ya da `B ≥ R ve min ≥ 2.127` (eşikler çözümleme
  kutusunda 2.500 m altındaki çıplak zeminin 99,9. ve 99. yüzdeliği). h ≥ 2.500 m [tahmin] ve WorldCover sınıfı 70/80/50
  değilse düzeltilir: pikselden DEM'in en dik iniş çizgisi boyunca aşağı inilir, yolda rastlanan ilk 5 temiz (min <
  90. yüzdelik) çıplak pikselin medyan rengi alınır; yol yoksa 8 bakı dilimli tablo. Plandan farkları: (1) plan
  yalnız 60 sınıfını diyordu, 30 ve 100 sınıflı doymuş pikseller beyaz benek bırakıyordu; (2) tek dilim medyanı
  güney yüzünde 5 km'lik tek renkli bir leke bırakıyordu, iniş yolu rengi dere yataklarını izler. Renk analizi
  zirve ±18 km kutusunda, 30 m ızgarada, 2 katlı overview'dan; bütün seviyeler aynı ızgarayı kullanır.
- **Nodata:** alt örnek nodata'ya (0) değerse atlanır; hiç geçerli alt örneği olmayan piksel en yakın geçerli pikselden.
- **WebP:** kalite 97, efor 6, smartSubsample. Kalite 92'de komşu karoların ortak önlük farkı 1,98 düzeyle sınıra
  dayanıyordu.

### Örtü

- Kanallar MIMARI.md §5.4: R = 30 + 20 + 90 + 10 (+ 95), G = 60 + 100 + 70 + 80, B = 40, A = 50 + yol boyası.
  Bilinmeyen sınıf (0 dahil) G'ye; yakın kutuda hiç yok.
- Hücre başına oran: kenar başına 6 (z=5), 3 (z=6), 2 (z=7–8) alt örnek, her biri en yakın 10 m WorldCover pikseli.
  Sonra σ = 1 örnek Gauss (yarıçap 3). Hesap her seviyede karo kümesini kaplayan TEK ızgarada yapılır, karolar
  ondan kesilir: komşu karoların ortak örnekleri birebir aynı (denetimde 282 komşu çift, fark 0).
- Nicemleme: en büyük kalan yöntemi, eşit kalanda küçük kanal önce; her örnekte toplam tam 255. Ağırlık = ham/255
  (başlıktaki `olcek` 1/255).
- Kapsam: z=5 yakın kutu; z=6 oynanabilir alan + 2 km; z=7–8 yalnız "İshak Paşa Sarayı yolu" boyunca (OSM ref 04-28,
  7 way, köprüler dahil boyanır). Yol genişliği 8 m [tahmin; OSM'de width yok, P2'nin yataklarıyla aynı]. Yolun saray
  ucu ana girişe (node 14122206741) düz parçayla uzatılır (≈ 44 m; P2 de aynısını yapıyor). Boya yumuşatmadan sonra:
  `oranlar · (1 − kaplama) + A · kaplama`, kaplama hücre başına 8 × 8 alt örnekle.
- `.karo` gzip düzey 9 (node:zlib); başlıkta hMin/hMax/hata 0.

### Kar kuralı

Tanım `kar.ts` başında ve `ortu/liste.json` `uretim.parametre.karFormulu`'nda birebir:

```
N = normalize(−∂h/∂e, −∂h/∂n, 1);  egim = acos(N.yukari)
kuzeylik = N.kuzey / max(√(N.dogu² + N.kuzey²), sin 5°)        (three.js yerelinde N.kuzey = −n.z)
esik = altSinirM − kuzeyFarkM · kuzeylik
ikili:    kar = h ≥ esik ve egim ≤ enDikEgimDerece
yumuşak:  kar = smoothstep(esik − gecisM/2, esik + gecisM/2, h) · (1 − smoothstep(enDik − 3°, enDik + 3°, egim))
```

Arama: kuzeyFark 0–1.000 m (25 m adım), enDik 25–60° (2,5°) ve 90°, altSınır sıralı eşik süpürmesiyle; en yüksek
ikili IoU. gecisM: yumuşak IoU eğrisi çok yassı (0 m'de 0,532, 420 m'de 0,522); sert kar sınırı yerine en iyinin
0,01 içindeki en geniş geçiş seçilir [seçim]. Yükseklik doğrudan GLO-30 DEM'den (bilineer, PixelIsPoint): plan "P2
çıktısından, yoksa DEM'den" diyordu; P2'nin z=5 karoları aynı DEM'in aynı ızgaraya örneklenmiş hâli ve zirvede
düzeltme yok, doğrudan okuma paketi P2'den bağımsız ve belirleyici tutar.

### Detay dokuları

Seçim ve gerekçe `araclar/veri/doku-secimi.json`'da (pencerede otlak %66,6, çıplak/seyrek %17,8; yaz kurak; sarayın
kayalığı kireçtaşı; volkanik koyu renk makro renkten): otlak `withered_grass`, ciplak `dry_ground_rocks`, tarla
`farm_soil`, yapi `asphalt_02`, kaya `rock_boulder_dry`, kar `snow_02`. Katman adları dosya adlarında Türkçe
(`1k/otlak_diff.jpg`): seçilen varlık değişirse çalışma zamanı kodu değişmez.

Asıllar yeniden kodlanır (mozjpeg; diff 4:2:0 kalite 80, nor 4:4:4 kalite 85, arm 4:4:4 kalite 80; nor ve arm'da
ICC yok sayılır). 512 sürümü 1k aslından lanczos3 ile. `doku.json` her katmanda `olcuM` (Poly Haven dimensions mm/1000),
`ortalamaDogrusal` (diff'in sRGB çözülmüş ortalaması; `detay × makro / detayOrtalaması` için), asılların URL, bayt,
md5 ve sha256'sı, çıktıların sha256'sı.

### Gök

`qwantani_noon_puresky` 1k ve 2k `.hdr` olduğu gibi. Güneş 2k'de piksel (1229, 228): yükseklik **49,82°**, HDRI
çerçevesinde azimut 126,19°. Çerçeve: `u = (x + 0,5)/W`, `v = (y + 0,5)/H`, yükseklik = 90° − 180°·v; three.js r187
`equirectUv` ile `φ = (u − 0,5)·2π`, `d = (cos yük·cos φ, sin yük, cos yük·sin φ)`, azimut yerel çerçevede (−z kuzey).
`gok.json` `hedef` alanı Doğubayazıt yaz öğlesini verir [hesap, NOAA sapma yaklaşığı]: öğle yüksekliği 15 Haziran
73,8°, 15 Temmuz 72,1°, 15 Ağustos 64,8°; ızgara azimutu 180,554° (γ = −0,554°). **HDRI'deki güneş (49,8°) hedeften
15–24° alçak**; SunLight'ın hedef yükseklikte, HDRI'nin ortam ışığı olarak kullanılması P1'in kararı.

## Ölçülen değerler

Uzak koşu 48733275426 (GitHub, Ubuntu, 2 çekirdek), commit `93c5799`; ilk üretim soğuk S2 önbelleğiyle, ikincisi
`--temiz` ile aynı işte.

| Ne | Değer |
|---|---|
| `npm run yuzey` süresi | 135 s (S2 soğuk: renk 77 s, doku 24 s, örtü 20 s, kar 14 s), 112 s (S2 sıcak) |
| Tepe bellek (maxRSS) | 801 MB soğuk (`/usr/bin/time`: 820 MB), 642 MB sıcak; sınır 1.536 MB |
| S2 okunan aralıklar | 268,4 MiB (281,4 MB), 91 istek (z=3 sonrası 89,5 MB, z=4 sonrası 196,4 MB); ikinci üretim ağa çıkmaz |
| Renk | 71 karo, 5,25 MB WebP (z=3 1,35, z=4 2,32, z=5 1,58 MB); dağ düzeltmesi z=5'te 98.304 piksel (97.286'sı iniş yoluyla) |
| Örtü | 166 karo, 12,5 MB (z=5 9,2 MB); bilinmeyen sınıf ve kapsam dışı alt örnek 0; z=8'de 5.467 yol boyalı örnek |
| Dağ düzeltmesi eşikleri | doyma 2.689, mavi 2.127, temiz 1.415 (çözümleme kutusunda 2.500 m altı çıplak zeminin 99,9 / 99 / 90. yüzdeliği) |
| Örtü penceresi (z=5, 6 × 6 km) | R 66,91, G 17,91, B 6,16, A 9,02 (hedef 67,1 / 17,8 / 6,1 / 9,0 ± 1,5) |
| Kar kuralı | altSınır 4.778 m, kuzeyFark 575 m, enDikEğim 40°, geçiş 420 m; IoU 0,540 (2.884 / 5.337) |
| Komşu renk karoları ortak önlük farkı | en büyük 1,44 düzey (sınır 2) |
| Doku toplamları | 512: 1,45 MB, 1k: 5,87 MB (sınır 12 MB), 2k: 25,1 MB |
| Belirleyicilik | iki ardışık üretimde renk, ortu, doku sha256 listeleri aynı (denetim) |

## Kabul ölçütleri (`denetle:yuzey`)

Örtü karoları okunur ve başlıkları doğru; her örnekte toplam 255; komşu karoların ortak örnekleri aynı; z=5
pencere ortalamaları ± 1,5; kar kuralı KarKurali biçiminde ve IoU ≥ 0,5 (WorldCover ve DEM'den yeniden hesapla); ton
parametreleri tek takım; renk karoları 512² WebP, alfasız; komşu renk karolarının ortak önlük farkı ≤ 2; 6 katman ×
3 harita × 3 çözünürlük, sha256'lar tutar; doku.json alanları; 1k ≤ 12 MB; 1k ve 2k .hdr; gok.json güneş yönü ve
kaynak pikseli; tepe bellek ≤ 1,5 GB; S2 < 300 MB; `--onceki` verilirse sha256 listeleri aynı.

Birim testleri (`node --test "araclar/yuzey/*.test.ts"`, 24 test): ton eşleme karodan ve komşuluktan bağımsız,
örtü ağırlıkları her örnekte 255 (20.000 rastgele + köşe durumları), Gauss toplamı korur, örtü `.karo` gidiş-dönüşü
(node:zlib ve DecompressionStream), komşu karo ortak örnekleri, IoU bilinen maskelerde, kalibrasyon bilinen kuralı
geri bulur, RGBE çözücü ve güneş yönü, coğrafi ızgara sapması, piksel kökeni kuralı.

## İnsan kontrolü (ciktilar/yuzey/)

- `saray-mozaik.png`: referans (`araclar/_arastirma/s2-saray-6km.png`) ile aynı 6 × 6 km pencere (Doğubayazıt–saray
  ortası); bizim z=5 karolar referans germesiyle referansla birebir örtüşüyor (konum ve bant sırası doğrulaması);
  üçüncü pano saklanan albedo. Kırmızı artı saray.
- `saray-yakin.png`, `renk-z3-genel.png`, `renk-z4-genel.png` (dikiş yok), `renk-dag-z4.png` (dağ düzeltmesi önce/sonra),
  `ortu-onizleme.png`, `ortu-yol-z8.png`, `kar-karsilastirma.png`, `doku-takimi.png`, `doku-adaylari.png`.

## Çalışma zamanı için notlar (P1, P4)

- Renk albedo'dur (sRGB); sahne pozlaması ve ton eşlemesi parlaklığı verir. Düşük kademede 256² için çalışma
  zamanında küçültülür.
- Örtü karosu ağırlığı `ham / 255`; kar bir kanal değil, `ortu/liste.json` `uretim.parametre.kar` + `karFormulu`.
- Doku UV'si dünya XZ / `olcuM`; `ortalamaDogrusal` doğrusal renktir.
- Güneş yönü ve hedef yükseklik `gok.json`'da; HDRI Ağrı'ya ait değil, pus ve sis rengi sahnede ayarlanır.

## Bilinen eksikler

- Dağ düzeltmesi yalnız 2.500 m üstünde ve DEM'in kapsadığı N39E043/N39E044'te; iniş yolu yalnız Ağrı Dağı çözümleme
  kutusunda (zirve ±18 km), diğer dağlarda (Tendürek, batıdaki yükseltiler) bakı tablosu kullanılır. Ağrı Dağı
  zirvesinin batısında WorldCover'ın kar/buz dediği mavimsi pikseller olduğu gibi kalır.
- Kar kuralının IoU'su 0,54: WorldCover 70 maskesi zirvede parçalı; dört parametreli kural bu parçalılığı izleyemez.
- `kaya` katmanı açık renkli kireçtaşı dokusu; Ağrı Dağı'nın volkanik yakın plan dokusu (dark_rock) ikinci dilimde.
- KTX2 sürümleri yok (MIMARI.md §9: CI'da üretilecek).
- Gerçek GPU'da görünüm bütünleştirmede (P4 malzemesi) denetlenecek.

## Lisans ve atıf

S2 kompoziti ve WorldCover CC BY 4.0 ("© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data
(2021) processed by ESA WorldCover consortium"); Copernicus DEM EULA; OSM alt kümesi ODbL 1.0 ("© OpenStreetMap
katkıda bulunanları"); Poly Haven dokuları ve HDRI CC0. Metinler `ortak/atiflar.ts`'te.
