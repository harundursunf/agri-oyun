# P1: çekirdek, görsel ve doğrulama araçları

3B sayfanın iskeleti (kare döngüsü, duraklatma, kalite kademesi, derinlik kipleri, güç politikası, test kancası),
gerçekçi görünümün temeli (gök, güneş, gölge, atmosfer, ton eşleme), varlık yükleyici ve paketlerin kabulünü
koşturan araçlar (ölçüm, senaryo, boyut, CI). Tek doğru kaynak [MIMARI.md](../../../../MIMARI.md); bu belge
P1'in ne yaptığını ve ölçtüğü değerleri anlatır.

## Dosyalar

| Dosya | Ne yapar |
|---|---|
| `ana.ts` | Modülleri sözleşmedeki imzalarla kurar, kare döngüsü (§6.2). İlk kare Rapier'i beklemez: kamera başlangıç noktasına bakıp bir kare çizilir, sonra `fizik.hazir` beklenir. |
| `cekirdek/dongu.ts` | Sabit adım 1/60 s, karede en çok 5 adım, dt ≤ 0,1 s; kare hızı sınırı (kademe, mobilde 30, 10 s boşta 15 fps); duraklatma (`gizli`, `menu`). |
| `cekirdek/kalite.ts` | Kademe seçimi `?kalite` > `agri-ayarlar-1` > oturum önerisi > sezgi; `kademeKaydet` (menü için); dinamik çözünürlük (GPU süresi ya da gerçek kare aralığına göre; aşağıda). |
| `cekirdek/kareButcesi.ts` | Öncelikli iş kuyruğu: bir sonraki iş tahmini süresiyle bütçeyi aşacaksa başlamaz; her karede en az bir iş; `asim` bütçenin aşıldığı her kareyi sayar. |
| `cekirdek/derinlik.ts` | `ters-f32` / `log` / `standart`; HDR çizim hedefi + çıkış geçişi (ton eşleme, sRGB, titreşim); GPU zaman sorgusu; derinlik testi. |
| `cekirdek/guc.ts` | Sekme gizlenince durdur ve kaydı boşalt; bağlam kaybında kaydet ve yeniden yükle (60 s'de 3'ten fazla kayıpsa yüklemez, hata gösterir). |
| `cekirdek/testKancasi.ts` | `<html data-durum>`, `window.__agriTest`, kare ölçümleri için halka tamponlar (`olcumAl`). |
| `cekirdek/olcumYuruyusu.ts` | `?olcum`: `bolge.olcumYolu` boyunca hızlı koşu (takılırsa sıradaki noktaya ışınlar). |
| `cekirdek/istatistik.ts` | Yüzdelik ve özet (tarayıcı ve Node). |
| `gorsel/` | Gök (HDRI ya da fiziksel), güneş, SunLight gölgesi, atmosfer sisi, pozlama, ton eşleme. |
| `varlik/` | glTF + Meshopt + KTX2, doku, `dokuDizisi` (işçide çözme → `DataArrayTexture`), `.hdr` → PMREM; başvuru sayacı. |
| `ses/` | Sessiz gerçekleme. |
| `web/test/renderer.html` | WebGLRenderer / WebGPURenderer CPU ölçümü (yalnız geliştirme sunucusunda). |
| `web/test/gorsel.html` | Işık ve atmosfer denemesi: analitik yüzeyde saraydan uzak dağa bakış. |
| `araclar/dogrula/olcum.ts`, `boyut.ts`, `butce.json` | Ölçüm ve JS bütçesi (aşağıda). `boyut.ts` ayrıca Rapier ilk yüklemeye girerse ve Rapier dışı bir parça 500 kB'ı aşarsa 1 ile çıkar. |
| `araclar/dogrula/taban.ts`, `taban/linux/*.png` | 2B tabanının platforma göre seçimi: Windows `taban/`, Linux (CI, uzak koşu, SwiftShader) `taban/linux/`. |
| `araclar/dogrula/senaryolar/cekirdek.ts` | P1 kabul senaryosu. |
| `.github/workflows/dogrula.yml` | CI: tip, test, sentetik, derleme, JS bütçesi. Tarayıcı adımları (SwiftShader görüntüsü, `senaryo cekirdek`) yalnız elle: `gh workflow run dogrula.yml -f goruntu=true -f senaryo=true`. |

## Çalıştırma

```
npm run goruntu -- --sayfa "dunya/?test&veri=ornek&kamera=ust" --cikti ciktilar/dogrula/p1-ust.png
npm run senaryo -- cekirdek                                      # uzakta/CI'da: --gpu yazilim
npm run olcum -- --veri ornek --kademe orta --sure 30          # ciktilar/olcum/<tarih>.json
npm run olcum -- --veri ornek --kademe dusuk --sure 30 --yavaslat 4
npm run olcum -- --butce-dosyasi <json>                         # bütçe aşılırsa çıkış 1
npm run build && node araclar/dogrula/boyut.ts [--sayfa hepsi] [--json]
npm run goruntu -- --sayfa "test/renderer.html?n=100,500,1000&kip=webgl,webgpu"
npm run goruntu -- --sayfa "test/gorsel.html?test"
```

URL parametreleri (MIMARI.md §6.9'a ek olarak): `?derinlik=ters-f32|log|standart`, `?olcum`,
`?ton=aces|agx|notr` (karşılaştırma), `?hdri=<site yolu>` (geliştirme: belirli bir `.hdr`'yi dener),
`?test&catlak` (arka plan saf magenta, sis ve ton eşleme kapalı).

Test kancasına P1'in eklediği işlevler: `duraklat(neden)`, `surdur(neden)`, `durakli()`, `kademeKaynagi()`,
`kaliteSec(ad|null)`, `baglamKaybet()`, `kareHizi()`, `pikselOrani()`, `kuyruk()`, `olcumYolu()`,
`olcumAl(sifirla?)`, `dokuDizisiDene(boy)`, `gorsel()`, `derinlikKipi()`, `derinlikTesti()`, `gunesTesti()`.
`kaydet`'e verilen `kareMs` karenin CPU süresidir (güncelleme + çizim komutlarının gönderimi), RAF aralığı değil.

## Görünüm: neye dayanıyor

Her sayı ya kaynaklı ya ölçülmüş ya da `[tahmin]` etiketli; ayrıntı kodun yanında.

- **Çizim hattı.** Float renk hedefi varsa üç derinlik kipinde de sahne HalfFloat bir hedefe (orta ve yüksekte
  4 örnek MSAA) çizilir; çıkış geçişi ton eşleme, sRGB ve titreşim uygular. Böylece sis ve ışık her kipte aynı
  doğrusal HDR uzayında karışır (three sisi ton eşlemeden sonra uyguluyor; ekrana doğrudan çizimde sis rengi
  ekran uzayında kalırdı).
- **Gök.** `veri=v1`'de P3'ün HDRI'si (`gok/gok.json`, `qwantani_noon_puresky`). Poly Haven bu HDRI'yi
  "unclipped" yayımlıyor: güneşin enerjisi pikselde duruyor. En parlak pikselden güneş yönü bulunur; 3°'lik
  diskteki fazlalık güneşin aydınlığına aktarılıp piksel çevre halkasının düzeyine indirilir (güneş ortam
  ışığında iki kez sayılmaz, gölgesi olur). Ufkun altı Lambert zeminle değiştirilir. Güneş öğle azimutuna
  (ızgarada 180,55°) döndürülür; yükseklik HDRI'nin kendi değeri (bu HDRI'de 49,7° [ölçüldü, tek seferlik,
  bu makinede]). İşlemenin kendisi (güneşi ayırma, zemin, gök aydınlığı, döndürme işareti) sentetik
  eşdikdörtgen gökle Node'da sınanır (`gorsel/hdri.test.ts`), tarayıcıda da `senaryo cekirdek` aynı sentetik
  gökle `?hdri` yolunu uçtan uca sınar (güneş 72,5°'de, beklenen yükseklik ve azimut, `gunesTesti`).
  `gunesTesti` (gökteki güneş çevresinin SunLight yönünden sapması): fiziksel gökte 0,27°, sentetik HDRI'de
  0,03° [ölçüldü, 2026-12-11, uzak koşu, SwiftShader]; senaryonun sınırı 0,5°. Ters döndürme işareti sentetik
  HDRI'de ≈ 60° sapma verirdi.
  HDRI yoksa (`ornek`, `sentetik`) fiziksel gök: parlaklık dağılımı CIE standart açık gök tip 12
  (CIE S 011/E:2003), düzeyler IES gün ışığı modeli (doğrudan dik ≈ 104 klx, gökten yatay ≈ 16 klx), renk
  sisle aynı sabitli tek saçılımlı atmosfer (Nishita vd. 1993; Bruneton ve Neyret 2008). Güneş 15 Temmuz
  öğlesinde, sarayın enleminde: yükseklik 72,0° (Cooper 1969 eğimi).
- **Güneş ve gölge.** `SunLight`, 2 kademe; orta 2 × 1024², yüksek 2 × 2048², gölge uzaklığı 150/300 m
  `[tahmin]`; düşükte gölge yok.
- **Atmosfer.** Beer–Lambert sönümü; Rayleigh (kanala bağlı, 8 km ölçek yüksekliği) + aerosol (1,2 km);
  aerosol düzeyi kademenin görüşünden Koschmieder bağıntısıyla (ovada yatay görüş = `gorusM`). Yukarı bakan
  ışınlar seyrek havadan geçtiği için yüksek zirve eteğinden açık görünür. Sis rengi ufuk gökyüzü.
  three'nin sis parçacıkları değiştirildi: arazi malzemesi dahil her standart malzeme aynı sisi kullanır.
- **Pozlama.** Gelen ışık ölçümü: güneşteki yatay %18 gri kart orta griye düşer (π / E_yatay).
- **Ton eşleme.** Üçü yan yana karşılaştırıldı (aynı sahne, aynı pozlama): AgX soluk ve düşük karşıtlıklı,
  Khronos PBR Neutral zemini koyulaştırıyor, ACES Filmic gökyüzünü doygun, zemini sıcak ve karşıtlıklı
  veriyor. Varsayılan ACES; `?ton=` ile diğerleri.
- **Yok:** hazır bloom, lens parlaması, renk boyaması (TASARIM.md).

## Dinamik çözünürlük (düşük kademe)

Piksel oranını düşürmek yalnız GPU'nun dolgu yükünü azaltır. Bu yüzden karar CPU kare süresine değil,
GPU'nun kareye yetişip yetişmediğine dayanır (`cekirdek/kalite.ts`, testleri `kalite.test.ts`):

1. **GPU zaman sorgusu varsa** (EXT_disjoint_timer_query_webgl2; Chromium masaüstünde var, Safari ve
   Firefox'ta yok): 5 s'lik pencerede GPU kare süresinin p95'i bütçeyi (etkin kare aralığının %80'i
   [tahmin]; düşükte 30 fps → 26,7 ms) aşarsa çarpan 0,1 iner; bütçenin %70'inin altındaysa 0,1 çıkar.
2. **Yoksa gerçek kare aralığı** (çizilen iki karenin RAF zaman damgası arası / o anki hedef aralık): p95 >
   1,4 ise karelerin %5'inden fazlası kaçmış demektir. CPU süresinin p95'i hedef aralığın yarısından
   küçükse darboğaz GPU'dur, çarpan iner. Değilse darboğaz CPU'dur: çözünürlük işe yaramaz, değişmez,
   kademe düşürme önerilir. Aralıktan GPU'nun boş payı görülmediği için toparlanma denemeyle olur: pencere
   kaçmasız geçerse bir adım çıkılır; deneme kare kaçırtırsa geri inilir, sonraki deneme 2, 4, 8 pencere
   ertelenir.

Çarpan 0,6'dayken bütçe yine aşılırsa ya da darboğaz CPU çıkarsa `kademeDusur`: kademe sezgiyle
seçildiyse aynı oturumda sonraki açılış bir alt kademeyle başlar. Test kipinde kapalı (saat sabit).

## Ölçülen değerler (bu makine, başsız Edge, 1280 × 720, 2026-12-10)

Kare süreleri (CPU/GPU) bu makinede (Ryzen 5 4600H, Vega iGPU) tek seferlik ölçüldü ve bağımsız olarak
doğrulanmadı. GPU'suz uzak sunucuda (SwiftShader) kare süresi anlamsızdır: orada derinlik kiplerinde GPU p50
≈ 1.050 ms, `olcum` 30 s'de 29 kare çizer ve test kipinde saat sabit olduğu için yürüyüş ilerlemez. Gerçek GPU
ölçümü bütünleştirmede yerelde yapılır (`npm run senaryo -- cekirdek`, `npm run olcum -- --veri ornek --kademe orta --sure 30`).

**Derinlik testi** (`npm run senaryo -- cekirdek`; `ciktilar/olcum/derinlik-*.json`). Kameradan 25 km'de, aralarında
20 m olan iki düzlem; öndeki kırmızı. Varsayılan kip bu makinede `ters-f32`.

| Kip | Öndeki düzlemin göründüğü piksel | CPU kare p50 / p95 | GPU kare p50 / p95 |
|---|---|---|---|
| `ters-f32` | %100 (921.600 / 921.600) | 1,3 / 2,2 ms | 3,2 / 4,3 ms |
| `log` | %100 | 1,3 / 2,4 ms | 3,4 / 4,2 ms |
| `standart` (near 0,5 m) | %0 (arkadaki her yerde sızıyor) | 1,0 / 2,0 ms | 3,1 / 3,7 ms |

Float derinlik hedefinin three r187'de ters Z ile çalıştığı böylece doğrulandı (MIMARI.md §4.5 [doğrulanmadı]
idi). Sahne iskeletin analitik yüzeyi; GPU süresi 4 örnekli HDR hedef ve çıkış geçişi dahil.

**Ölçüm aracı** (`npm run olcum -- --veri ornek --kademe orta --sure 30`; iki koşu, makinede başka işler de
çalışırken): 1.807 kare; CPU p50 0,7–1,0 ms, p95 1,3–2,2 ms, en büyük 4,7–6,0 ms; GPU p50 2,2 ms; en çok 8 çizim
çağrısı (gölge geçişleri dahil), 131.793 üçgen; 6 doku, 6 geometri; inen 6,8 MB (Vite geliştirme sunucusu,
paketlenmemiş modüller). Düşük kademe, 4 kat CPU yavaşlatma, 10 s: CPU p95 7,0–7,7 ms (bütçe 20 ms), 30 fps
sınırı (≈ 305 kare). Yapay düşük bütçeyle çıkış 1.

**JS boyutu** (`node araclar/dogrula/boyut.ts`): dunya Rapier hariç 227,3 KB gz (ilk yükleme 165,2 KB:
three 84,3 + three-core 59,6 + oyun kodu 22,7; ertelenen 62,0 KB: KTX2Loader, Basis dönüştürücü JS'i,
GLTFLoader, Meshopt, HDRLoader, doku işçisi); bütçe 300 KB. Rapier deneme amaçlı içe aktarılınca ayrı
`rapier-*.js` parçasına düştü, 1.643 KB gz ölçüldü ve bütçe dışında raporlandı. S0'daki 597 kB'lık tek parça
uyarısı yok. Rapier'in parçası (wasm JS'e gömülü, 4.332 kB) tek modül olduğu için bölünemez; Vite'nin uyarı
sınırı yalnız onun için 4.600 kB'a yükseltildi (`vite.config.ts`). Diğer parçaların 500 kB sınırını ve
Rapier'in yalnız dinamik içe aktarılmasını (MIMARI.md §6.7) `boyut.ts` denetler: Rapier ilk yüklemeye
girerse ya da başka bir parça 500 kB'ı aşarsa 1 ile çıkar (`boyut.test.ts`). Uzakta gerçek derlemeyle denendi
[ölçüldü, 2026-12-11, koşu 48647007480]: `fizik/index.ts`'e geçici olarak dinamik `import('@dimforge/rapier3d-compat')`
eklenince `rapier-*.js` 4.335 kB (1.670 kB gz) ayrı parçaya düştü, Vite uyarı vermedi, `boyut.ts` 0 (dunya Rapier
hariç 228,2 KB gz); durağan `import * as` eklenince `boyut.ts` 'Rapier ilk yüklemeye girmiş' diyerek 1 ile çıktı.

**Çizici** (`test/renderer.html`, kare başına CPU, render() çağrısı):

| N kutu | WebGLRenderer | WebGPURenderer (WebGPU arka ucu) |
|---|---|---|
| 100 | 0,34 ms | 1,55 ms |
| 500 | 1,65 ms | 4,24 ms |
| 1000 | 3,62 ms | 7,63 ms |

Karar 1 (WebGLRenderer) geçerli.

## Diğer paketler için

- **P4:** Arazi malzemesi `MeshStandardMaterial` + `onBeforeCompile` kalabilir; sis parçacıkları
  (`fog_pars_*`, `fog_vertex`, `fog_fragment`) standart `#include` ile gelirse atmosfer otomatik uygulanır.
  Kendi sis kodunu yazmasın. `?test&catlak`'ta sis ve ton eşleme kapalı, arka plan saf magenta.
- **P5:** Rapier'i `import('@dimforge/rapier3d-compat')` ile dinamik içe aktarın; `vite.config.ts` onu
  `rapier` parçasına koyar, `boyut.ts` ayrı sayar. İlk kare `fizik.hazir`'dan önce çizilir; `kamera.guncelle`
  ve `fizik.isin` Rapier hazır değilken de çalışmalı.
- **P6:** Menüdeki kalite seçimi `cekirdek/kalite.ts`'teki `kademeKaydet(ad)`'ı çağırıp sayfayı yeniden
  yüklemeli (`agri-ayarlar-1`'in yalnız `kalite` alanı yazılır, diğer alanlar korunur).
- **Hepsi:** Test kipinde saat sabit (her karede tam bir adım). 10 s girdi ve hareket yoksa 15 fps'e inilir;
  kuyrukta iş ya da arazide bekleyen varsa inilmez.

## Bilinen sınırlar

- Plandaki `duraklat('sahne')` yok: iframe sahne köprüsü kaldırıldı (kullanıcı kararı); nedenler `gizli` ve
  `menu` (MIMARI.md §6.2). Senaryo ikisini de sınar.
- Görüş mesafeleri (35/50/65 km) hem çizim sınırı hem atmosfer düzeyi. Yaz öğlesinde gerçek görüş
  bunlardan uzun olabilir [doğrulanmadı]; o zaman 25 km'deki Ağrı Dağı'nın eteği oyunda gerçekte olduğundan
  puslu görünür. Kaynaklı bir görüş değeri bulunursa aerosol düzeyi çizim sınırından ayrılabilir.
- HDRI'nin güneşi 49,7°'de; Ağrı'da yaz öğlesi 72°. HDRI kullanılınca gölgeler öğleden sonraki kadar uzun.
  Daha yüksek güneşli bir HDRI seçimi P3'ün ve kullanıcının kararı.
- Fiziksel gökte çoklu saçılım yok: ufuk rengi biraz fazla doygun olabilir.
- `dokuDizisi` yalnız sıkıştırmasız (`DataArrayTexture`); KTX2 dizileri sonra.
- Kare bütçesi kuyruğu işin süresini önceden bilmez (sözleşmedeki `ekle(f, oncelik)` tahmin almaz); kısa
  işlerin ardından gelen uzun bir iş de başlatılır ve kareyi aşar (0,5 + 3 ms, bütçe 2 ms → 3,5 ms). `asim` her
  aşımı sayar (`kareButcesi.test.ts`).
- 2B tabanı platforma bağlı: Windows `taban/` (ölçüt tam 0), Linux `taban/linux/` (`araclar/dogrula/taban.ts`; ölçüt
  0 ya da en çok ±2 düzeylik, ≤ %0,5 piksellik tarama gürültüsü: sahne sayfası kimi makinelerde y = 701 satırında
  1.236 piksel ±1–2 düzey farklı taranıyor, yeni tarayıcı düzeltmiyor [ölçüldü]). Linux tabanı
  ubuntu-latest'teki Edge 158 ve DejaVu yazı tipleriyle alındı; görüntü değişirse S0 koduyla yeniden alınır:
  `node araclar/uzak.mjs "npm run senaryo -- 2b --gpu yazilim; true" --dal main` → `ciktilar/uzak/<id>/senaryo/2b/2b-*.png`.
  `senaryolar/2b.ts` (P1'in değil) Windows tabanıyla karşılaştırır; Linux'ta 2B gerilemesine `senaryo cekirdek`
  bakar. Bütünleştirmede 2b.ts de `ikiBoyutKarsilastir`'ı kullanabilir.
- `p1-ust.png` ölçütü (piksel std > 5) P4 gelene kadar sınırda: üst görünümde yalnız saplama arazi var, mavi
  kanalın std'si 5,15 (uzak, SwiftShader). Eşik ölçüt gereği değiştirilmedi.
- Kare süresi ölçümleri (derinlik kipleri, `olcum`) GPU'suz sunucuda anlamsız; gerçek GPU ölçümü
  bütünleştirmede yerelde.
- Kalite düşürme önerisi yalnız sezgiyle seçilmiş kademede ve yalnız oturum için (sessionStorage).
