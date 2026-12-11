# araclar/yuzey: yüzey verisi (P3)

Arazinin yüzeyini üretir: uydu renk karoları, WorldCover örtü karoları, kar kuralı, Poly Haven detay dokuları ve
gök (HDRI). Hepsi küresel karo ızgarasında (MIMARI.md §4.2), belirleyici ve kaynaklıdır. Çıktılar git dışıdır.

```
statik/dunya/v1/renk/liste.json             KatmanListesi + ton eşleme, piksel geometrisi, dağ düzeltmesi (eşikler, kar ucu, ayarlar)
statik/dunya/v1/renk/{z}/{x}/{y}.webp       512 × 512 WebP, yalnız RGB, 2 px önlük; z=3 (16), z=4 (30), z=5 (25)
statik/dunya/v1/ortu/liste.json             KatmanListesi + uretim.parametre.kar (KarKurali) ve kalibrasyonu
statik/dunya/v1/ortu/{z}/{x}/{y}.karo       .karo v1, katman 2, u8 × 4, toplam 255; z=5 (120), z=6 (30), z=7 (5), z=8 (11)
statik/dunya/v1/doku/doku.json              6 katman: ölçü (m), kaynak URL, sha256, lisans, doğrusal ortalama renk
statik/dunya/v1/doku/{512,1k,2k}/{katman}_{diff,nor,arm}.jpg
statik/dunya/v1/gok/gok.json                güneşin HDRI içindeki yönü, kaynak piksel, seçim, güneşsiz sürüm, yaz öğlesi hedefi
statik/dunya/v1/gok/kloppenheim_05_puresky_{1k,2k}.hdr            özgün (güneşli) HDRI
statik/dunya/v1/gok/kloppenheim_05_puresky_gunessiz_{1k,2k}.hdr   güneş diski, halesi ve lens ışınları silinmiş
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
node araclar/yuzey/gok-adaylari.ts             # Poly Haven Pure Sky HDRI'lerinde güneş yüksekliği taraması (üretime girmez)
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
| renk | `renk.ts`, `ton.ts`, `dag.ts`, `suzgec.ts` | 3 × 3 alt örnekli bilineer S2, dağ düzeltmesi (mevsimlik kar → temiz renk × yerel ayrıntı), tek küresel ton eşleme, WebP |
| doku | `doku.ts`, `araclar/veri/doku-secimi.json` | Poly Haven 1k/2k asılları → mozjpeg ile yeniden kodlanmış 512/1k/2k; kar dokusunda koyu iz temizleme |
| gök | `gok.ts`, `gok-adaylari.ts` | HDR'ler olduğu gibi + güneşsiz sürüm (RGBE kodlayıcı); en parlak piksel ve disk merkezi |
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
  yamaçları, Küçük Ağrı ve batıdaki dağlar karlı ya da kar karışımlı (beyaz, mavimsi; kompozit bloklarının sınırında
  basamaklı). Yaz albedosunda kar yalnız kar kuralının kar dediği yerde (zirvedeki kalıcı buz) kalır; kuralın dışındaki
  kar (KB yamaçtaki WorldCover 70 lekeleri dahil) mevsimlik sayılır ve düzeltilir. Düzeltme yalnız düşük frekansı
  değiştirir, S2'nin yerel ayrıntısı oran olarak korunur:
  - **Analiz ızgarası** (bir kez, bütün seviyeler için): ufuk kutusunu kaplayan 60 m ızgara (2.049², S2'nin 8 katlı
    overview'undan; z=3 karolarının okuduğu aralıklar, S2 bütçesine ek yok). Üstünde: kar ucu s0 (kuralın ≥ 0,9 ve
    doymuş dediği zirve hücrelerinin medyanı), **temiz renk** c (alçaktaki çıplak zeminden ne daha parlak ne daha mavi
    olan hücrelerin σ = 120 m Gauss ortalaması; aradaki bölgeler itme-çekmeyle çevreden dolar; c'ye göre karlı
    çıkan hücreler iki turda dışarıda bırakılır) ve **izin** (h 2.400–2.600 m arasında 0 → 1, kar kuralının ≥ 0,5
    dediği yerde 1 → 0).
  - **Karo başına:** kar oranı f = min(f∥, f⊥) (c'ye göre parlaklık artışı ve renk kayması; yalnız parlak ya da yalnız
    gri kaya kar sayılmaz), maske smoothstep(0,02; 0,08; f) (ya da min(RGB) doyma eşiğinin üstünde), 2 piksel
    genişletme ve σ = 1 piksel kenar yumuşatma; sonuç `p·(1 − W) + c·d'·W`. d' yerel ayrıntı oranıdır (3 × 3 medyan
    parlaklığın, karlı bölgenin kenardan 2 piksel içerisindeki σ = 150 m ortalamasına oranı, 0,7–1,3; kenardaki karışık
    pikseller ayrıntı vermez). Karo her yanda pay ile (z=5'te 37, z=4'te 22, z=3'te 15 piksel) hesaplanır; komşu
    karoların ortak pikselleri aynı sonucu alır.
  - Önceki sürüm (bağımsız doğrulamada bulunan kusurlar): her piksel rengini DEM'in en dik iniş yolundaki ilk temiz
    piksellerden alıyordu; komşu pikseller aynı yola düştüğü için zirveden ışınsal, düz, dokusuz dilimler ve maske
    kenarında açık renkli basamaklı çizgiler, sınıf dışlamasından beyaz benekler kalıyordu; doyma eşiğinin altındaki
    kar karışımı (KB yamaç, Küçük Ağrı) düzeltilmiyordu.
  - Bu üretimde: doyma 2.648, mavi 2.034, temiz 1.365 (alçaktaki çıplak zeminin min(RGB) 99,9 / 99 / 90. yüzdeliği,
    60 m), B/R üst sınırı 0,796 (99. yüzdelik), kar ucu 8.125 / 8.213 / 8.231; izinli 561.536 hücre (2.022 km²), bunun
    36.465'i karlı; kar kuralına bırakılan 1.090 hücre. Düzeltilen piksel z=3 93.865, z=4 126.863, z=5 128.287.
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

IoU 0,540 (2.884 / 5.337). Bu, dört parametreli kural ailesinin bu veride ulaşabildiği en yüksek değerdir (ızgara
araması bütün aileyi tarar): WorldCover 70 maskesi zirvede parçalı, kural yükseklik, bakı ve eğimden düzgün bir sınır
çizer. Pay dar olduğu için denetim duyarlılığı da ölçer ve hepsinin ≥ 0,5 olmasını ister: 10 m örnekleme 0,531;
altSınır −50 / +50 m 0,534 / 0,526; kuzeyFark ±50 m 0,533; enDikEğim −2,5 / +2,5° 0,537 / 0,530 (en küçük 0,526).
Girdiler sabittir (WorldCover 2021 v200 ve DEM, kaynaklar.json'da sha256 ile; örnekleme kodda).

### Detay dokuları

Seçim ve gerekçe `araclar/veri/doku-secimi.json`'da (pencerede otlak %66,6, çıplak/seyrek %17,8; yaz kurak; sarayın
kayalığı kireçtaşı; volkanik koyu renk makro renkten): otlak `withered_grass`, ciplak `dry_ground_rocks`, tarla
`farm_soil`, yapi `asphalt_02`, kaya `rock_boulder_dry`, kar `snow_02`. Katman adları dosya adlarında Türkçe
(`1k/otlak_diff.jpg`): seçilen varlık değişirse çalışma zamanı kodu değişmez.

**Kar dokusunda koyu iz temizleme** (`doku.ts` KOYU_IZ): snow_02'nin diff ve nor haritasında 2 m'de bir tekrarlanacak
koyu kıvrık izler var. Diff parlaklığı dikişsiz (sarmal) Gauss'la yumuşatılır (σ = 3 px @2k, kar taneleri bastırılır),
dikişsiz kapanışıyla (yarıçap 16 px @2k) farkı 0,05'i aşan pikseller iz sayılır, tek tük pikseller açmayla atılır, maske
22 px @2k genişletilir; diff, nor ve arm'da maskeli pikseller itme-çekmeyle çevreden doldurulur (nor yeniden birim).
İz oranı 1k'de %9,9, 2k'de %10,0. Önce/sonra: `doku-kar-temizleme.png`. Diff'teki izler gider; nor'daki kabartının bir
kısmı (izin çevresindeki geniş oyuk) kalır.

Asıllar yeniden kodlanır (mozjpeg; diff 4:2:0 kalite 80, nor 4:4:4 kalite 85, arm 4:4:4 kalite 80; nor ve arm'da
ICC yok sayılır). 512 sürümü 1k aslından lanczos3 ile. `doku.json` her katmanda `olcuM` (Poly Haven dimensions mm/1000),
`ortalamaDogrusal` (diff'in sRGB çözülmüş ortalaması; `detay × makro / detayOrtalaması` için), asılların URL, bayt,
md5 ve sha256'sı, çıktıların sha256'sı.

### Gök

**Seçim:** plan `qwantani_noon_puresky` diyordu; onun güneşi 49,8°'de, Doğubayazıt yaz öğlesi ise 64,8–73,8°
(`gok.json` `hedef` [hesap, NOAA sapma yaklaşığı]: 15 Haziran 73,8°, 15 Temmuz 72,1°, 15 Ağustos 64,8°; ızgara azimutu
180,554°, γ = −0,554°). `gok-adaylari.ts` Poly Haven'daki 59 Pure Sky HDRI'sini taradı (uzak koşu 48738687571,
`ciktilar/yuzey/gok-adaylari.{json,png}`): güneşi 50°'nin üstünde olanlar qwantani_night 84,2° (gece, ay), kloppenheim_05
74,5°, mud_road 61,7° (kapalı), qwantani_moon_noon 60,6° (bulutsuz), kloppenheim_03 58,6° (bulutlu), pizzo_pernice 53,1°,
farm_field 51,1° (bulutlu), qwantani_noon 49,8°. Seçilen **`kloppenheim_05_puresky`**: güneş 2k'de piksel (1228, 88),
disk merkezi yüksekliği **74,53°** (Haziran öğlesinden 0,8°, Temmuz öğlesinden 2,4° yüksek), HDRI çerçevesinde azimut
125,94°. Gök büyük ölçüde açık; dağınık küçük bulutlar var (Poly Haven kategorisi "partly cloudy"). Poly Haven API'sine
göre çekim yeri −25,654 / 30,162 (Güney Afrika), 3 Kasım 2019 11:22 UTC; HDRI Ağrı'ya ait değil. Bulutsuz seçenek
qwantani_moon_noon (60,6°) `gok.json` `secim.alternatif`'te.

**Güneşsiz sürüm** (`*_gunessiz_{1k,2k}.hdr`): güneş diski, halesi ve lens ışınları silinir. Maske açısı halka
istatistiğiyle: taban = güneşten 15–20° halkasının medyan parlaklığı (0,667); 0,5°'lik halkalarda en büyük parlaklığın
tabanın 2 katını son kez aştığı halka + 1° = **9°**. θ < 12° pikselleri güneş çevresindeki 12–13° halkasından kutupsal
dolguyla değiştirilir (her konum açısında halkanın değeri, merkeze doğru halkanın ortalamasına iner), 9–12° özgünle
yumuşak karışır. Silinen ışık, üst yarıkürenin katı açı ağırlıklı ışığının %73,1'i. RGBE kodlayıcı yeni tür RLE
yazar. Önizleme: `gok-onizleme.png`. İlk deneme itme-çekmeyle dolduruyordu: uzaktaki koyu gökü içeri çektiği için koyu
bir disk ve çevresinde parlak bir halka bırakıyordu.

**Kullanım önerisi** (karar P1'de, `gok.json` `gunessiz.kullanim`): arka plan ve ortam ışığı (PMREM) için güneşsiz
sürüm, doğrudan ışık için SunLight (`hedef` yönünde). Güneş iki kez sayılmaz, HDRI'nin lens ışınları görünmez; gökte güneş
diski isteniyorsa SunLight yönünde ayrıca çizilir. Özgün dosya arka planda kullanılırsa güneşi SunLight'ın Temmuz öğlesi
yönüne 2,4° yakın (azimut backgroundRotation ile 180,55°'ye çevrilir).

Çerçeve: `u = (x + 0,5)/W`, `v = (y + 0,5)/H`, yükseklik = 90° − 180°·v; three.js r187 `equirectUv` ile
`φ = (u − 0,5)·2π`, `d = (cos yük·cos φ, sin yük, cos yük·sin φ)`, azimut yerel çerçevede (−z kuzey).

## Ölçülen değerler

Uzak koşu 48744051238 (GitHub, Ubuntu, 2 çekirdek), commit `a872431` (kod bu commit'le aynı; sonraki commit yalnız README); iki ardışık üretim (ikincisi `--temiz`) ve denetim
aynı işte. S2 önbelleği önceki koşulardan sıcaktı; "kullanılan aralıklar" soğuk önbellekle ağdan inecek miktardır.

| Ne | Değer |
|---|---|
| `npm run yuzey` süresi | 137 s (renk 66 s, doku 35 s, örtü 21 s, kar 13 s, gök 1 s) |
| Tepe bellek (maxRSS) | 876 / 998 MB (iki üretim; `/usr/bin/time` 897 / 1.022 MB); sınır 1.536 MB |
| S2 kullanılan aralıklar | 270,3 MiB (sınır 300 MB); dağ analiz ızgarası z=3'ün aralıklarını okur, ek bütçe yok |
| Renk | 71 karo, 5,12 MB WebP (z=3 1,30, z=4 2,27, z=5 1,56 MB); dağ düzeltmesi z=3 93.865, z=4 126.863, z=5 128.287 piksel (15 / 21 / 15 karo payla) |
| Örtü | 166 karo, 12,5 MB (z=5 9,18, z=6 2,35, z=7 0,43, z=8 0,57 MB); bilinmeyen sınıf ve kapsam dışı alt örnek 0; z=8'de 5.467 yol boyalı örnek |
| Örtü, oynanabilir alan + 8 km | z=5'te 25 karo 2,11 MB; z=6 (30 karo, 2,35 MB) zaten bu kapsamda |
| Dağ düzeltmesi | doyma 2.648, mavi 2.034, temiz 1.365, B/R ≤ 0,796; kar ucu 8.125 / 8.213 / 8.231; izinli 2.022 km² |
| Örtü penceresi (z=5, 6 × 6 km) | R 66,91, G 17,91, B 6,16, A 9,02 (hedef 67,1 / 17,8 / 6,1 / 9,0 ± 1,5) |
| Kar kuralı | altSınır 4.778 m, kuzeyFark 575 m, enDikEğim 40°, geçiş 420 m; IoU 0,540; duyarlılıkta en küçük 0,526 |
| Komşu renk karoları ortak önlük farkı | en büyük 1,44 düzey (z=4; sınır 2) |
| Doku toplamları | 512: 1,44 MB, 1k: 5,81 MB (sınır 12 MB), 2k: 24,9 MB; kar izi oranı %9,9 (1k) |
| Gök | güneş 74,53° (2k); güneşsiz maske 9° (+ 3° geçiş), silinen ışık %73,1; 1k .hdr 1,09 MB |
| Belirleyicilik | iki ardışık üretimde renk, ortu, doku sha256 listeleri aynı (294 dosya, denetim) |

## Kabul ölçütleri (`denetle:yuzey`, 20 ölçüt)

Örtü karoları okunur ve başlıkları doğru; her örnekte toplam 255; komşu karoların ortak örnekleri aynı; z=5
pencere ortalamaları ± 1,5; kar kuralı KarKurali biçiminde ve IoU ≥ 0,5 (WorldCover ve DEM'den yeniden hesapla); kar
kuralı IoU duyarlılığı (10 m örnekleme, altSınır ±50 m, kuzeyFark ±50 m, enDikEğim ±2,5°) hepsi ≥ 0,5; ton
parametreleri tek takım; renk karoları 512² WebP, alfasız; komşu renk karolarının ortak önlük farkı ≤ 2; 6 katman ×
3 harita × 3 çözünürlük, sha256'lar tutar; doku.json alanları; 1k ≤ 12 MB; 1k ve 2k .hdr; gok.json güneş yönü ve
kaynak pikseli; HDRI güneşi yaz öğlesi yüksekliğinde (Haziran–Ağustos öğle yüksekliği ± 1°); güneşsiz sürüm var ve
güneş silinmiş (kalan en parlak < özgün güneşin %1'i); tepe bellek ≤ 1,5 GB; S2 < 300 MB; `--onceki` verilirse sha256
listeleri aynı.

Birim testleri (`node --test "araclar/yuzey/*.test.ts"`, 29 test): ton eşleme karodan ve komşuluktan bağımsız,
örtü ağırlıkları her örnekte 255 (20.000 rastgele + köşe durumları), Gauss toplamı korur, örtü `.karo` gidiş-dönüşü
(node:zlib ve DecompressionStream), komşu karo ortak örnekleri, IoU bilinen maskelerde, kalibrasyon bilinen kuralı
geri bulur, RGBE çözücü ve kodlayıcı gidiş-dönüşü, güneş yönü, güneş silme, coğrafi ızgara sapması, piksel kökeni
kuralı, dağ düzeltmesi (kar oranı; itme-çekme doldurma; bireşimsel karoda kar lekesi çevre rengine iner, ayrıntı
kalır, kenarda basamak yok, dışarısı değişmez).

## İnsan kontrolü (ciktilar/yuzey/)

- `saray-mozaik.png`: referans (`araclar/_arastirma/s2-saray-6km.png`) ile aynı 6 × 6 km pencere (Doğubayazıt–saray
  ortası); bizim z=5 karolar referans germesiyle referansla birebir örtüşüyor (konum ve bant sırası doğrulaması);
  üçüncü pano saklanan albedo. Kırmızı artı saray.
- Dağ düzeltmesi: `renk-dag-z4.png` (zirve ±18 km: önce, sonra, albedo, maske/izin/kar kuralı),
  `renk-dag-z4-zirve-yakin.png`, `renk-dag-z4-iki-zirve.png`, `renk-dag-z5-guney.png` (bağımsız doğrulamanın
  kesitleriyle aynı pencereler, saklanan albedo).
- `saray-yakin.png`, `renk-z3-genel.png`, `renk-z4-genel.png` (dikiş yok), `ortu-onizleme.png`, `ortu-yol-z8.png`,
  `kar-karsilastirma.png`, `doku-takimi.png`, `doku-kar-temizleme.png`, `doku-adaylari.png`, `gok-onizleme.png`,
  `gok-adaylari.png`.

## Çalışma zamanı için notlar (P1, P4)

- Renk albedo'dur (sRGB); sahne pozlaması ve ton eşlemesi parlaklığı verir. Düşük kademede 256² için çalışma
  zamanında küçültülür. Kar yalnız kar kuralının olduğu yerde albedoda kalır; gölgelendirici kuralı uygulayınca
  tutarlıdır.
- Örtü karosu ağırlığı `ham / 255`; kar bir kanal değil, `ortu/liste.json` `uretim.parametre.kar` + `karFormulu`.
- Doku UV'si dünya XZ / `olcuM`; `ortalamaDogrusal` doğrusal renktir.
- Gök dosya adları `gok.json`'dan okunmalı (`dosyalar`, `gunessiz.dosyalar`); HDRI değişti (MIMARI.md §5.6 hâlâ
  qwantani diyor). Güneş yönü, hedef yükseklik ve kullanım önerisi `gok.json`'da; pus ve sis rengi sahnede ayarlanır.

## Bilinen eksikler

- Dağ düzeltmesi DEM'in kapsadığı N39E043/N39E044'te (ufuk kutusunun 39–40° K şeridi). KB yamaçta ve Küçük Ağrı'nın
  tepesinde düzeltilen bölge, çevresinden biraz açık ve daha az ayrıntılı kalır: oradaki S2 ayrıntısı kar beneklerinden
  ayrılamıyor, ayrıntı oranı yalnız saf kar bölgelerinden alınıyor.
- S2 kompozitinde 2.500 m altında da hafif dikdörtgen ton blokları var (kompozitin kendisi; ör. `renk-dag-z5-guney.png`
  orta bölge); düzeltilmedi.
- Kar kuralının IoU'su 0,54: kural ailesinin bu verideki tavanı (yukarıda); duyarlılık denetimde.
- Kar dokusunda nor haritasındaki iz kabartısının bir kısmı kalır (diff'teki koyu izler silindi).
- Güneşsiz gökte dolgunun dış sınırında (güneşten ≈ 12°) hafif bir halka izi seçilebiliyor (dolgu ışınsal yönde düz, dışarıda
  hale azalarak sürüyor); disk, ışınlar ve koyu disk yok.
- Örtü toplamı 12,5 MB (MIMARI.md §5.6 tahmini 2–4 MB). Oynanabilir alan + 8 km'ye değen z=5 karoları 2,11 MB, z=6
  2,35 MB; §9'daki oturum başına ≤ 25 MB hedefiyle bütünleştirmede gözden geçirilmeli (z=5'in yakın kutunun tamamında
  ilk girişte inmemesi yeter).
- `kaya` katmanı açık renkli kireçtaşı dokusu; Ağrı Dağı'nın volkanik yakın plan dokusu (dark_rock) ikinci dilimde.
- KTX2 sürümleri yok (MIMARI.md §9: CI'da üretilecek).
- P3 çizim yapmaz, FPS ölçümü yok. Gerçek GPU'da görünüm (P4 arazi malzemesi, albedo pozlaması, kar kuralının
  gölgelendiricide uygulanması, güneşsiz HDRI ile SunLight) bütünleştirmede denetlenecek.

## Lisans ve atıf

S2 kompoziti ve WorldCover CC BY 4.0 ("© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data
(2021) processed by ESA WorldCover consortium"); Copernicus DEM EULA; OSM alt kümesi ODbL 1.0 ("© OpenStreetMap
katkıda bulunanları"); Poly Haven dokuları ve HDRI CC0. Metinler `ortak/atiflar.ts`'te.
