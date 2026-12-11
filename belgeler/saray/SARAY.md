# İshak Paşa Sarayı — modelleme tarifi

Sürüm 1 · 2026-12-11

Bu dosya, `saray-tarif.json` ile birlikte sarayın modellenmesi için **tek doğru kaynaktır**. Görsellerin tam listesi `referanslar.json` dosyasında. Ham araştırma `araclar/onbellek/saray/` altında duruyor (git dışı).

**Okuyucu:** modeli yapacak ajanlar ve geliştiriciler, bir de proje sahibi. Proje sahibi için en önemli bölümler: §0 (kısa özet), §9 (ne kadar birebir) ve §10 (sorular).

**Durum etiketleri** (her ölçünün yanında yazar):

| etiket | anlamı |
|---|---|
| **dogrulandi** | En az iki bağımsız kaynak uyuşuyor, ya da ölçekli 1/25 levha başka bir kaynakla sınanmış; fark %3'ten az. |
| **celiskili** | Kaynaklar uyuşmuyor. Bir çalışma değeri seçildi; çelişki yanında yazılı. Bu sayılar oyun metninde kullanılmaz. |
| **tahmin** | Tek kaynak (çoğunlukla 1/100 levha ya da fotoğraf oranı) ya da çıkarım. Hata payı %5–15. Yerinde ölçüyle düzeltilmeli. |

Bu belgede Ağrı ya da saray hakkında kaynaksız bilgi yoktur. Kaynakların çeliştiği yerde ikisi de yazıldı.

---

## 0. Kısaca

- **Taban planı güvenilir.** Mahmut Akok'un 1957–58 rölövesindeki vaziyet planı sayısallaştırıldı ve 73 bileşen çıkarıldı (`araclar/onbellek/saray/plan/saray-plan.json`). Ölçek, kaynakların uyuştuğu 50 m'lik doğu cephesine bağlandı. Sonuç dört ayrı 1/25 levhayla %2 içinde, OSM ile 1,45 m RMS içinde örtüşüyor.
- **Konum ve yön kesin.** Orijin ana giriş: E 425.196,74 / N 4.374.861,28 (UTM 38N). Uzun eksen gerçek kuzeyden 295,3° ± 1°. Saray tam doğu–batı değil, ≈25° dönük. Projede kullanılan eski orijin (E 425.142 / N 4.374.888) ≈60 m hatalı (§2.6).
- **Yükseklikler daha zayıf.** Minare (külah ucu ≈36,0 m, alem ≈37,6 m), kubbe tepesi (≈23 m) ve kat yükseklikleri hiçbir metinde yok. Bu değerler Akok'un 1/100 cephelerinden ve fotoğraf oranlarından geliyor; hata payı ±%5–10.
- **Açık çelişki: toplam uzunluk.** Metinlerde 115 m, planda 123,25 m, OSM'de 124,6 m. Model plan geometrisini kullanıyor.
- **Bugünkü hâl:** 2009'da kurulan cam ve ahşap koruma çatıları Aralık 2025 ve Ocak 2026 fotoğraflarında hâlâ yerinde. Kubbe 2006–2011 arasında pembe-kırmızı taşla yeniden kaplanmış. Minarenin şerefe üstü (petek ve külah) 1993'ten sonra tamamlanmış.
- **Ne kadar birebir?** Dışarıdan gezen birinin gözüyle (silüet, oran, yerleşim, renk, ana bezeme) birebire çok yakın olabilir. Mimari rölöve düzeyinde birebir olamaz. Ayrıntı §9'da.

| Kısım | Beklenen doğruluk | Dayanak |
|---|---|---|
| Taban, avlular, bölümlerin yeri | ±0,5–1,5 m | plan sayısallaştırması, OSM, 1/25 levhalar |
| Konum ve yön (arazide) | ±1,5 m, ±1° | OSM giriş düğümü, Sentinel-2, plan çakıştırma |
| Cümle kapısı, harem/selamlık/orta taçkapıları, türbe, mutfak, kubbe çapı | ±%2–3 | Akok 1/25 levhalar + fotoğraf |
| Minare ve kubbe yüksekliği, korniş kotları | ±%5–10 | Akok 1/100 levhalar + fotoğraf oranı |
| Koruma çatısı, köşk, harap bölümlerin bugünkü duvar yükseklikleri | ±%15 ve üstü | yalnız fotoğraf |
| Bezeme desenleri (mukarnas, rumi, kabartmalar) | biçim olarak benzer; desen yeniden çizilir | fotoğraf + 1/25 levha; fotoğraf doku olarak kullanılamaz |

---

## 1. Kaynaklar ve güven sırası

1. **Akok 1/25 levhaları** (TAD X/2, Lev. XXXIX–LV). Ölçek çubuğu okunuyor: 300 dpi sayfada 121–123 piksel/m. Ayrıntı ölçüsü gerektiğinde ilk başvurulacak kaynak bunlar.
2. **Akok vaziyet planı** (Lev. XXXIV, TDV baskısı) ve sayısallaştırması (`saray-plan.json`). Taban geometrisi buradan geliyor. Planda okunabilir ölçek çubuğu yok, bu yüzden ölçek 50 m'lik doğu cephesine bağlandı (7,55 piksel/m).
3. **Akok 1/100 cepheleri** (Lev. LVI–LVIII). Yükseklikler buradan alındı. Bu levhalar 1/25 levhalarla %4–10 tutarsız: kubbe 1/100'de %8 büyük çizilmiş. Bu yüzden 1/25 levhası olan öğede her zaman 1/25 değeri kullanıldı.
4. **Metinler:** TDV İA (Eyice), Gündoğdu 1986, Yıldırım 2011 (WIT), Bulat (Bingöl 1982 aktarımı), KVMGM broşürü (kotlu plan), Çetin.
5. **OSM, GLO-30 DSM ve Sentinel-2:** konum, yön ve arazi için.
6. **Fotoğraflar** (Wikimedia Commons, 1986–2026; 174 ayrı kare: fotoğraf ajanından 129, ayrıntı ajanından 92, bunların 47'si ortak). Bugünkü hâl, malzeme, renk ve oranlar için kullanıldı. Restorasyonla değişen öğelerde (kubbe kaplaması, minare tepesi, kapı açıklığı) **bugünkü hâl için fotoğraf, 1957 çizimine göre önceliklidir**.

**Bulunamayanlar:** Akok makalesinin metni (s.30–48) ve Lev. XXXIV–XXXVIII yüksek çözünürlükte bulunamadı. Bingöl 1982 ile 1998/2008 kitapları ve Gündoğdu 1991 de bulunamadı. Lisansı uygun bir 3B model ya da tarama da yok. IJEG 2024 İHA modeli yayımlanmamış; 3D Warehouse'taki iki model kaba ve giriş istiyor.

---

## 2. Konum, yön ve arazi oturumu

### 2.1 Yerel çerçeve (bütün geometri bu çerçevede)

| | Tanım |
|---|---|
| Orijin (0, 0) | Cümle kapısı (doğu ana taçkapı) dış yüzünün orta noktası = OSM node 14122206741 (39,5201409 K / 44,1297376 D). Belirsizlik ±1,5 m. |
| **+x** | "bina-doğusu": haremden girişe doğru. Gerçek azimut 115,3°, ızgara azimutu 115,854°. Harem batı cephesi x ≈ −123,25. |
| **+y** | "bina-kuzeyi": kuzey cephesine doğru. Gerçek azimut 25,3°, ızgara azimutu 25,854°. |
| **+z** | Yukarı. **z = 0, 2. avlu döşemesidir** (KVMGM −3,27/−3,42). |
| Mutlak yükseklik | h = H0 + z. H0 ≈ 1.936,1 m (**tahmin**, ±4 m): GLO-30 DSM'de giriş 1.936,3 m, eksi 0,22 m. Kesin değeri saray platformu düzeltmesi (P2) belirler. |
| El kuralı | Sağ el. Blender'da X = x, Y = y, Z = z (birebir). |

Yön kararı: OSM dış halkası (2026'da HGM ortofotosu ve Bing ile yeniden çizildi), Sentinel-2 şablon sınaması ve fotoğraf üçgenlemesi birbiriyle tutarlı. Akok planındaki kuzey oku 283–284° gösteriyor, yani 11–12° sapık. Bu ok kullanılmadı.

### 2.2 UTM 38N dönüşümü

```
γ = 25,854°   k = 0,99967   E0 = 425196,74   N0 = 4374861,28
E = E0 + k·( x·cos γ + y·sin γ)
N = N0 + k·(−x·sin γ + y·cos γ)
ters:  dE = E−E0, dN = N−N0
x = (dE·cos γ − dN·sin γ)/k
y = (dE·sin γ + dN·cos γ)/k
gerçek doğu/kuzey:  D = 0,90408·x + 0,42736·y ;  K = −0,42736·x + 0,90408·y
```

Örnek noktalar: KD köşe (−2,58; 29,27) → E 425.207,18 / N 4.374.888,74. Harem KB köşe (−123,25; 20,46) → 425.094,78 / 4.374.933,42. Kubbe merkezi (−76,09; 14,24) → 425.134,50 / 4.374.907,26. Minare merkezi (−81,59; 19,21) → 425.131,72 / 4.374.914,13.

Oyun dünyası UTM ızgara metresini metre sayar. Gerçek ölçü ile ızgara arasındaki fark 124 m'de ≈8 cm olduğu için **model gerçek metreyle yapılır ve ölçeklenmez**.

### 2.3 GLB ve oyuna yerleştirme

- Blender kökeni (0, 0, 0), cümle kapısı dış yüz ortasında ve 2. avlu döşemesi kotundadır.
- glTF dışa aktarımında +Y yukarı olur. glTF +Z, Blender −Y'ye, yani bina-güneyine denk gelir.
- `YapiYerlesimi` önerisi (MIMARI §4: `rotation.y = π − yon`):
  - `konum`: { e: 425196,74, n: 4374861,28, h: H0 }
  - `yon`: 3,5928 rad (205,854° ızgara). Bu, glTF +Z'nin baktığı yön; rotation.y = −25,854° çıkar.
  - `taban`: { en: 123,25, boy: 50,13 }. Güney yamukla birlikte boy 69,28 m.

### 2.4 Kotlar (z, 2. avluya göre)

| Yer | z (m) | KVMGM etiketi | Durum | Not |
|---|---|---|---|---|
| 2. avlu döşemesi (**datum**) | 0 | −3,27 / −3,42 / −3,?7 | dogrulandi | KVMGM'nin ±0,00 referansı bilinmiyor; yalnız kot farkları kullanıldı |
| Cümle kapısı dış eşiği | +0,22 | −3,13 | dogrulandi | GLO-30 1.936,3 m; SRTM 1.938,0 m |
| Cümle kapısı iç eşiği | −0,42 | −3,77 | dogrulandi | |
| 1. avlu | −0,65 | −4,06 / −3,95 | dogrulandi | 2. avlu bundan 0,6–0,8 m yüksek |
| Harem zemini | +0,8 | — | dogrulandi | WIT dergi s.77 "0.8 m higher"; Akok Lev. LVII +0,77 |
| Harem taçkapısı eşiği | ≈+1,1 | — | tahmin | Lev. LI: 3 basamak, avludan ≈1,1 m |
| Kuzey set duvarının dibi | −9,4 … −8,0 | −11,3 … −12,7 | dogrulandi | Akok Lev. LVI: set 9,0–12,4 m; Çetin: payanda duvarları 10–15 m |
| Harem bahçesi | −8,4 … −1,7 | −5 … −11,7 | celiskili | batıya ve güneye eğimli; bazı etiketler okunamıyor |
| Bahçe batı duvarının dışı | ≈−14,7 | −18,03 (?) | celiskili | öteki okuma −10,03; istinat olduğu için −18,03 seçildi |
| Güneybatı dış topuk | −20,8 | −24,17 | dogrulandi | Akok Lev. LVII: harem alt yapısı 17,4–18,6 m |
| 2. avlu altındaki tonozlar | ≈−12 | — | dogrulandi | WIT s.82; modellenmez |

### 2.5 Arazi

- **Saray, doğudan batıya alçalan bir burnun sırtında oturuyor.** GLO-30 DSM'de eksen boyunca kot 1.936–1.939 m; avlular neredeyse tek düzlemde.
- **Kuzey:** Yüksek, koyu taştan bir set (beden) duvarı var. Kuzey cephenin 15 m dışında zemin ≈1.921 m. 100–250 m kuzey-kuzeydoğuda, sarayı kale sırtından ayıran 1.894–1.907 m tabanlı bir vadi var.
- **Batı ve güneybatı:** Harem ve bahçe 17–21 m'lik alt yapı ve istinat duvarlarıyla dik yamaca iniyor: 1.932 m (u=120), 1.915 m (u=160), 1.896 m (u=200).
- **Güney (doğu yarısı):** Önü otopark ve meydan; bu taraf yamaç değil. Önceki notlardaki "güney cephe = vadi tarafı" ifadesi yalnız harem ve bahçenin güneyi için doğru.
- **Doğu:** Yaklaşım yolu ve otopark 1.941–1.959 m'de. Cümle kapısının 5–6 m önünde düzeltilmemiş bir kaya tümseği var (Gündoğdu 1991:21; OSM `natural=bare_rock` way 1552243787, yerel x +10…+49). Bu tümseği saray modeli değil, arazi paketi modeller.
- **Uzaklıklar** (OSM ve DSM'den hesaplandı): Eski Bayezid Camii girişten 251 m (gerçek az. 61°). Kale düğümü 298 m (64°); kale kayasının tepesi ≈2.053 m, saraydan ≈117 m yüksek. Ahmed-i Hânî türbesi 427 m (89°). İlçe merkezi 5,34 km (merkez sarayın 306° yönünde; metinlerde 5 ve 7 km de geçiyor, **celiskili**). Büyük Ağrı zirvesi 24,84 km, gerçek az. ≈35,5°.

### 2.6 Proje dosyalarında düzeltilmesi gerekenler (bu belge onlara dokunmadı)

1. `MIMARI.md` §4.3 ve `araclar/veri/bolgeler.json`: saray orijini E 425.142 / N 4.374.888 → **E 425.196,74 / N 4.374.861,28**.
2. `araclar/veri/saray-olculer.json` → `taban` [115, 50] "dogrulandi": genişlik 50 doğrulandı, ama **uzunluk çelişkili** (115 / ≈121 / 123,25 / 124,6).
3. Aynı dosyada `alan` 7.600 m²: çelişki çözüldü. 7.600 m², set ve platform dahil saha alanı (Gündoğdu 1986 s.15: "setle birlikte oturduğu sahayı da katacak olursak 7600 m²"; WIT: "7600 m2 platform"). 115 × 50 ise yapı kütlesi.
4. Aynı dosyada `dogrultu` notundaki "≈65°" değeri yanlış. Doğrusu: uzun eksen gerçek 115,3° / 295,3° (ızgara 115,85° / 295,85°), ±1°.
5. `MIMARI.md` §8.5'teki saray v0 bütçesi (≤20 bin üçgen) bu tarifteki v1 için yetmez (§11.3). Bu bir proje sahibi kararı.

---

## 3. Genel düzen

Ölçeksiz şema. Yerel çerçevede çizildi: sağ taraf bina-doğusu (gerçekte doğu-güneydoğu), üst taraf bina-kuzeyi (gerçekte kuzey-kuzeydoğu). Gerçek plan için `araclar/onbellek/saray/plan/saray-plan-kontrol.png` dosyasına bakın (o görüntüde güney yukarıda).

```
y≈+29 ┌─────── bahçe (kuzey şeridi) ───────┬─cami─┬──── selamlık ────┬── 1. avlu kuzey kanadı ──┐
      │                                    │ ◎M ● │ odalar, hol      │  muhafız, zindan          │▓
y≈+20 │        ┌──────── HAREM ────────────┤      │ selamlık salonu  ├──────────────────────────┤▓
      │ harem  │ 2 katlı; merasim salonu,  ├──────┘ (revak)  ┌─ara──┤                          │▓ cümle
y≈+8  │ bahçesi│ mutfak (F = fener), hamam ◖ harem  T türbe  │ blok │        1. AVLU           │▓ kapısı
y≈0   │        │                           │ kapısı 2. AVLU  │══════│══════════════════════════│▓ (x=0)
y≈−12 │        │                           ├─────────────────┤      ├──────────────────────────┤
y≈−17 │        └───────────────────────────┤ güney depolar   │      │ 1. avlu güney kanadı      │
      │                                    │ (harap; cam     └──────┴──────────────────────────┘
y≈−39 └────────────────────────────────────┴─ örtülü) ╲ çapraz güney duvarı
     x≈−155                              x≈−82   −70    −46    −34                          −6  0
```

Doğudan batıya sıra (KVMGM lejantındaki numaralarla):

1. **Taçkapı (1)**, yanında **çeşme (2)**.
2. **1. avlu (3).** Kuzeyinde muhafız odaları (4) ve altlarında zindanlar (5). Güneyinde araba evi ve ahırlar (6).
3. **Ara blok ve 2. taçkapı.**
4. **2. avlu (7).** Kuzeyinde selamlık tören salonu (8), kütüphane (9) ve cami (10). Cami önünde türbe (11). Güneyinde depolar ya da hizmetli odaları (12; WIT "servants' quarters").
5. **Batıda harem (17).** İçinde ziyafet/merasim salonu (13), hamam (14), kiler (15) ve mutfak (16).
6. **Haremi üç yandan saran bahçe (18).**

Oda sayısı için kaynaklarda 360, 366 ve 116 deniyor. Hiçbiri sayıma dayanmıyor; modelde kullanılmaz.

---

## 4. Bileşenler ve ölçüler

Kimlikler (`id`) `saray-tarif.json` ile aynıdır. Poligonlar o dosyada. Burada model için gereken sayılar ve gerekçeleri var. Fotoğraf satırlarındaki **F###** kimlikleri `referanslar.json`'dadır.

JSON'daki bileşen düzeyindeki `durum`, o bileşenin **en zayıf** ölçüsüne göre verildi. Bu yüzden çoğu bileşen `tahmin` görünür, çünkü yükseklikleri tahmindir. Doğrulanmış alt ölçüler `durum_ayrinti` ve `parametreler` alanlarında ayrıca yazılı.

### 4.1 Dış kütle, set ve istinat duvarları (`dis_kutle`, `kuzey_set_duvari`, `bahce_istinat_duvari`)

| Ölçü | Değer | Durum | Kaynak |
|---|---|---|---|
| Doğu cephe genişliği (K-G) | 50,13 (plan) / 50 (metin) / 49,85 (OSM) | dogrulandi | Gündoğdu s.15, TDV, KVMGM, WIT, OSM |
| Uzunluk: kapı dış yüzü → harem batı cephesi | **123,25 (model)**; metin 115; plan oranı ≈121; OSM 124,3–124,6 | **celiskili** | §0; `saray-plan.json` çelişkiler |
| Güney yamuk dahil K-G | 69,28 | tahmin (harap kenar ±1–2 m) | plan |
| Plan alanı | 6.149 m² (OSM ≈6.200) | dogrulandi | plan, OSM |
| Doğu cephe | Kapıda 1,45 m basamak: güney parça x=−1,13, kuzey parça x=−2,58 | celiskili | Akok Lev. XLVII ≈1,3 m basamak; OSM 3,9° eğik, Bingöl 4,2° eğik çiziyor |
| Kuzey set duvarı | Dıştan 8–12 m; dibi z −8…−9,4; üstü ≈ kat zemini | dogrulandi (aralık) | Lev. LVI, KVMGM, Çetin |
| Harem ve bahçenin güney-batı alt yapısı | 17–21 m | dogrulandi (aralık) | Lev. LVII, KVMGM |

- **Güneydeki çarpık duvar gerçek.** Eksene ≈25° açılı; gerçek bakışı ≈178°, yani tam güney. TDV'ye göre selamlık ek binaları "dıştan araziye uygun düşürebilmek için" çarpık yapılmış.
- **Kuzey cephenin alt kısmı:** küçük, koyu kahve-gri kesme taştan, hafif eğimli yüksek bir beden duvarı. Üstünde açık renkli cephe başlar. Duvar tuzlanma lekeleriyle kaplı (IJEG 2024).
- **KD köşe:** Fotoğraflarda (016, 002) dipte kavisli bir köşe görünüyor, oysa plan köşeyi keskin çiziyor. **Doğrulanmadı.**

- **F063** — 1998, kuzeyden yamaç altından: kuzey cephe tam (yüksek gri beden duvarı, üstte selamlığın kemerli açıklıkları — restorasyon öncesi, cami kuzey bloğu v… (Dosseman, 1998, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/063_kuzey_view-from-north-1998-131.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_north_1998_131.jpg
- **F017** — Doğu-kuzeydoğudan, kale yolundan (kamera 39,5205 K 44,1318 D, 2012): solda saray sırtta, doğu cephe/taçkapı ve kuzey cephenin yüksek beden duvarı, yam… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/017_dogu_view-from-east-in-2012-4963.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4963.jpg
- **F018** — Kale yönünden (kamera 39,5213 K 44,1323 D, 2012) teleobjektifle caminin kuzey bloğu: kırmızı-krem şeritli silindirik minare, mukarnaslı şerefe, petek,… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/018_dogu_view-from-east-in-2012-4977.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4977.jpg
- **F002** — Kuzeydoğudan, kale sırtından yüksek eğik bakış (25 Tem 2011): kuzey cephe tam boy (altta koyu taştan yüksek, eğimli beden duvarı, üstte selamlık pence… (Martin Cígler, 2011-07-25, CC BY-SA 3.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/002_hava_Letecky-pohled-na-Ishak-Pasha-Sarayi-panoramio.jpg`  
  https://commons.wikimedia.org/wiki/File:"Letecký_pohled"_na_Ishak_Pasha_Sarayi_-_panoramio.jpg

- **F027** — Güneydoğu seyir tepesinden kuzeybatıya (24 Eyl 2022): doğu cephe ve ana taçkapı (mukarnaslı niş, demir parmaklıklı kapı, önünde insanlar = ölçek), bir… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/027_genel_veduta-esterna-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_04.jpg
- **F002** — Kuzeydoğudan, kale sırtından yüksek eğik bakış (25 Tem 2011): kuzey cephe tam boy (altta koyu taştan yüksek, eğimli beden duvarı, üstte selamlık pence… (Martin Cígler, 2011-07-25, CC BY-SA 3.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/002_hava_Letecky-pohled-na-Ishak-Pasha-Sarayi-panoramio.jpg`  
  https://commons.wikimedia.org/wiki/File:"Letecký_pohled"_na_Ishak_Pasha_Sarayi_-_panoramio.jpg
- **F060** — Güneydoğu tepesinden yüksekten (28 Haz 2006): tüm saray yukarıdan, koruma çatısı ÖNCESİ (2006) durum; arkada kasaba, ova ve dağlar. (W. Bulach, 2006-06-28, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/060_guney_00-2404-Turkey.jpg`  
  https://commons.wikimedia.org/wiki/File:00_2404_Ishak_Pasha_Palace_-_Turkey.jpg
- **F037** — Güneydoğu seyir tepesinden (3 Ara 2025, hafif kar): tüm saray, camlı koruma çatıları yerinde; arkada kasaba ve Ağrı Dağı. (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/037_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-58-31-1792330414.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.58.31_1792330414.jpg

### 4.2 Doğu cephe ve cümle kapısı (`cumle_kapisi`, `cumle_kapisi_gecidi`, `cumle_kapisi_ic_kosk`, `dogu_kalin_duvar`, `koruma_catisi_tackapi`)

| Ölçü | Değer | Durum | Kaynak |
|---|---|---|---|
| Genişlik | 10,6 | dogrulandi | Bingöl 1982:48 (Bulat aktarımı); Akok Lev. XLVII 10,28–10,5 |
| Yükseklik (eşikten üst korniş) | **≈10,7** (10,4–11,0) → z ≈ +10,9 | celiskili | Akok ≈10,7 ve foto 072 oranı (Y/E 1,04–1,09) ↔ Bingöl 11,80 |
| Kütle derinliği (dış yüz → avlu yüzü) | 5,2 (plan) / 4,8 (Bingöl) | celiskili | "4,8 m çıkıntı" aslında kütlenin tüm derinliği |
| Cepheden taşma | güneyde 1,13, kuzeyde 2,58 (Lev. XLVII: 1,0 / 2,3) | tahmin | plan |
| Dış sivri kemer açıklığı / kemer tepesi | 6,3–6,5 / 9,9–10,1 | dogrulandi | Lev. XLVII + foto 072 |
| Bugünkü kapı açıklığı | ≈2,45 × 3,4, yuvarlak kemerli | celiskili | 1957'de ≈3,2–3,4 genişlikte basık kemer (Akok); bugünkü dar açıklık sonradan içine oturtulmuş (072) |
| Gömme sütunçe | 10 (5 kuzey + 5 güney) | dogrulandi | Bulat (Gündoğdu 2007) |
| Eyvan ağzı | ≈5,7 m (1 m içeride 4,6); kapı düzlemi ≈2,8 m içeride | tahmin | Lev. XLVII planı |
| Yanındaki cephe duvarları | dış zeminden ≈7,0 → z ≈ +7,2 | tahmin | foto 072 oranı |
| Geçit tonozu tepesi | **ölçülmedi** (yer tutucu 5,0) | tahmin | Lev. XLVIII A-A kesitinden ölçülmeli |

**Biçim** (072, 074, 050): Kapı, kalın yuvarlak bir silmeyle cepheden ayrılan dikdörtgen bir çerçeve içinde.

- **İki yan:** Hafif çıkıntılı köşe payeleri. Her payenin üstünde sivri kör bir niş ve bir rozet var.
- **Orta:** Pahlı, iç içe iki sivri kemer. Dıştakinin üzerinde ≈0,55 m genişliğinde rumi kabartmalı bir bordür dolanıyor.
- **Kavsara:** Fazla derin olmayan, mukarnaslı. Kademe sayısını 074 ve 050 fotoğraflarından say; şimdilik ≈6.
- Kavsaranın altında madalyonlu bir friz, onun altında yuvarlak kemerli kapı.
- Kapının iki yanında 5'er sütunçe; aralarında sığ dikdörtgen nişler ve dikey oyma panolar.
- **Alt ve üst:** Altta koyu gri taş kaide; üst kornişte küçük konsollar.

**Bugün kapının üstünde:** Beyaz yatay panjurlu bir kutu ile kahverengi bir saçak var (072). Bunlar, kapının avlu tarafındaki pencereli kare köşk odasının (080) modern örtüsü olmalı (çıkarım). Köşk için Lev. XLVIII ölçülmedi.

**Çeşme:** KVMGM no.2 ve Lev. XLVII çeşmeyi girişin **kuzeyinde** gösteriyor; 080'deki nişli öğe de kuzeyde. WIT ise "girişin solunda" diyor (içeri girerken güney) — **celiskili**.

- **F072** — Ana taçkapı tam cepheden (24 Eyl 2022): dikdörtgen çerçeve, iki yanda nişli ve sütunçeli payeler, rumi/kitabe bordürlü sivri kemer, mukarnaslı kavsara… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/072_tackapi_ingresso-principale-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_ingresso_principale_01.jpg
- **F074** — Ana taçkapı üst kısmı (2012): sivri kemer bordürü (rumi), mukarnas petekleri yakın. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/074_tackapi_Exterior-entrance-gate-top-4907.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Exterior_entrance_gate_top_4907.jpg
- **F050** — 13 Şub 2020: taçkapı nişinin mukarnaslı kavsarası ve altındaki kitabe/kartuş panoları (sülüs yazı), yakın. (Safa.daneshvar, 2020-02-13, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/050_yeni_981124-IshakPasaPalace-IMG-1262-2.jpg`  
  https://commons.wikimedia.org/wiki/File:981124-IshakPasaPalace-IMG_1262-2.jpg
- **F077** — Ana taçkapı ve kapı önünde ziyaretçiler (22 Tem 2021): kapı açıklığı, mukarnas, insanlar ÖLÇEK için. (Leon petrosyan, 2021-07-22, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/077_tackapi_Dogu-Bayazit-Isak-Pasha-Palast-2.jpg`  
  https://commons.wikimedia.org/wiki/File:Dogu-Bayazit,_Isak_Pasha_Palast_2.jpg

- **F080** — Birinci avludan doğuya (24 Eyl 2022): ana taçkapının iç yüzü (üstünde pencereli kare köşk odası, modern başlık), kapı geçişi, doğu kanadın alçak kapıl… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/080_tackapi_primo-cortile-05-ingresso-principale.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile_05_ingresso_principale.jpg
- **F084** — Birinci avlu, 2012 (onarım sırasında işçiler): ana taçkapının avluya bakan iç yüzü ve köşkü, doğu kanat; arkada kale kayalıkları. (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/084_avlu1_First-courtyard-in-2012-5094.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_First_courtyard_in_2012_5094.jpg

- **F016** — Doğu-güneydoğudan (kamera 39,5198 K 44,1312 D, 17 Eyl 2012) batı-kuzeybatıya: doğu cephe ve ana taçkapı (mukarnaslı niş), arkada kubbe ve şeritli mina… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/016_dogu_view-from-east-in-2012-4959.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4959.jpg
- **F073** — Ana taçkapı önden, geniş açı (17 Eyl 2012): taçkapı ve iki yanındaki doğu duvarı; kapıda modern kapı. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/073_tackapi_Exterior-entrance-gate-all-4914.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Exterior_entrance_gate_all_4914.jpg
- **F079** — Doğudan, taçkapı önünden geniş panorama (21 Şub 2018): doğu cephe ve taçkapı ortada, arkada kubbe/minare, solda otobüsler/otopark, sağda vadi. (Herbert Frank from Wien (Vienna), AT, 2018-02-21, CC BY 2.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/079_tackapi_Dogubeyazit-Ishak-Pascha-Palast-17-18-Jhdt-40357663992.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubeyazıt,_Ishak-Pascha-Palast_(17._18._Jhdt.)_(40357663992).jpg
- **F037** — Güneydoğu seyir tepesinden (3 Ara 2025, hafif kar): tüm saray, camlı koruma çatıları yerinde; arkada kasaba ve Ağrı Dağı. (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/037_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-58-31-1792330414.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.58.31_1792330414.jpg

### 4.3 1. avlu ve kanatları (`avlu_1`, `avlu1_*`)

| Ölçü | Değer | Durum | Kaynak |
|---|---|---|---|
| Açık avlu (D-B × K-G) | 28,1 × 26,9 (plan) + güneyde ≈8 m harap şerit | celiskili | TDV "kare"; Bingöl 28,5 × 29; OSM 30,2 × 34,7 (şerit dahil); KVMGM ≈26 × 35 |
| TAN'ın "50 × 30 m"si | avlu değil, kanatlarıyla birinci bölüm | reddedildi | 50 m sarayın tüm genişliği |
| Zemin | z −0,65 | dogrulandi | KVMGM |
| Kuzey kanat korniş | ≈+6,7 | tahmin | Lev. LVI (1/100) |
| Güney kanat dış duvarı | ≈+7; iç bölmeler yıkık, 2–5 m | tahmin | foto 027, 083 |

- **Kuzey kanat:** Avluya bakan alçak oda dizisi; nişli kapılar ve küçük pencereler (081). Altında zindan hücreleri var (WIT: 6 hücre). Gündoğdu s.19: kuzey bölümlerin önünde "bodrumlara inilen merdivensiz kuyu gibi mahzenler" var. Plandaki KD köşedeki iç içe L çizgili yapı bununla ilgili olabilir (**tahmin**).
- **Güney kanat:** Harap. Kemerli pencereler, yarım kubbeli bir niş ve çatısız duvarlar kalmış (083).

- **F081** — Birinci avludan batı-kuzeybatıya (24 Eyl 2022): avlular arası yüksek sivri kemerli taçkapı, arkada cami kubbesi ve minare, sağda koruma çatısı; solda … (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/081_avlu1_primo-cortile-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile_01.jpg
- **F080** — Birinci avludan doğuya (24 Eyl 2022): ana taçkapının iç yüzü (üstünde pencereli kare köşk odası, modern başlık), kapı geçişi, doğu kanadın alçak kapıl… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/080_tackapi_primo-cortile-05-ingresso-principale.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile_05_ingresso_principale.jpg
- **F083** — Birinci avlu yıkık güney kanadı (arabacı odaları/ahırlar) (24 Eyl 2022): kemerli pencereler, yarım kubbeli niş, çatısız duvarlar. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/083_avlu1_primo-cortile-stanze-dei-carrozzieri-e-stalle-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile,_stanze_dei_carrozzieri_e_stalle,_02.jpg
- **F084** — Birinci avlu, 2012 (onarım sırasında işçiler): ana taçkapının avluya bakan iç yüzü ve köşkü, doğu kanat; arkada kale kayalıkları. (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/084_avlu1_First-courtyard-in-2012-5094.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_First_courtyard_in_2012_5094.jpg

### 4.4 Ara blok ve 2. taçkapı (`ara_blok_guney`, `orta_kapi`)

| Ölçü | Değer | Durum | Kaynak |
|---|---|---|---|
| Geçit derinliği | 10 (Gündoğdu) / 11 (Bulat, Başgelen); plan bloğu 12,2 | celiskili | |
| Geçit genişliği | ≈2,4 | tahmin | plan |
| Dış sivri kemer (genişlik / tepe) | 4,66 / 10,6 | tahmin (tek kaynak) | Akok Lev. XLIX |
| Blok üstü | ≈+10,7 | tahmin | Lev. LVII |
| Geçidin yeri | Planda ana eksenin ≈2 m **kuzeyinde**; OSM yaya yolu 0,5 m güneyde | **celiskili** | fotoğrafla kontrol edilecek (085, 089) |

- **Üst kısım:** Göğe açık, yüksek bir sivri kemer. Bu, üst kattaki köşkün balkonuydu; köşkün izi neredeyse kalmamış.
- **Alt kısım:** Yuvarlak kemerli geçit ağzı. İki yan pahta selvi biçimli, iri bitkisel kabartmalar var (Gündoğdu). Kemer bordüründe damla biçimli sarkıt bir taş duruyor (088).
- **Yanı:** Yuvarlak kemerli bir pencere (085).
- **Geçidin içi:** Beşik tonozlu. Tabanı 1. avludan 2. avluya basamaklarla yükseliyor (089).

- **F085** — Birinci avludan avlular arası kapıya cepheden (24 Eyl 2022): üstte göğe açık yüksek sivri kemerli açıklık, altta yuvarlak kemerli geçit, bordürler; sa… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/085_avlu1_primo-cortile-arcone-verso-il-secondo-cortile-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile,_arcone_verso_il_secondo_cortile_01.jpg
- **F086** — Aynı kapı daha yakın (24 Eyl 2022): sivri kemer, geçit, oymalı pano/bordürler. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/086_avlu1_primo-cortile-arcone-verso-il-secondo-cortile-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile,_arcone_verso_il_secondo_cortile_02.jpg
- **F088** — Avlular arası kapı: kemer bordürü ve sarkıt (damla) biçimli taş çıkıntı (2012). (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/088_avlu1_gate-between-courtyards-in-2012-5096.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_gate_between_courtyards_in_2012_5096.jpg
- **F089** — Avlular arası geçidin içinden ikinci avluya (24 Eyl 2022): dipte harem taçkapısı, türbe, cami duvarı; insanlar ölçek; geçit basamakları. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/089_avlu2_secondo-cortile-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_01.jpg

### 4.5 2. avlu (`avlu_2`)

- **Boyut:** Plan 34,3 × 20,4 m; OSM 33,0 × 15,5; Bingöl 31,4 × 19,0 (**celiskili**). Güney kenar harap olduğu için K-G boyu tanıma göre değişiyor.
- **Zemin:** z = 0 (datum). Modern taş plaka döşeme.
- **İçindekiler:** Türbe, iki taş sanduka ve iki havalandırma menfezi.
- **Kenarları:**
  - Batıda harem taçkapısı.
  - Kuzeyde cami ve selamlık.
  - Güneyde yıkık hizmetli odalarının alçak duvarları; üstlerinde modern cam duvarlı ve korkuluklu alçak bir yapı var (093).

- **F090** — İkinci avlu kuzeybatı köşesi (24 Eyl 2022): solda harem taçkapısı, ortada cami (kubbe, kasnak, köşe kubbecikleri, minare) ve önünde türbe, sağda selam… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/090_avlu2_secondo-cortile-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_02.jpg
- **F051** — İkinci avlu, karlı (13 Şub 2020) batıya/kuzeybatıya geniş panorama: solda güney kanattaki modern cam duvarlı yapı, ortada harem taçkapısı ve piramit k… (Safa.daneshvar, 2020-02-13, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/051_yeni_981124-ishakpasapalace-pan1.jpg`  
  https://commons.wikimedia.org/wiki/File:981124-ishakpasapalace-pan1.jpg
- **F091** — İkinci avlunun batı ucundan doğuya (24 Eyl 2022): önde türbe (sekizgen, oymalı panolar, mukarnas saçak, dilimli piramidal/konik külah) ve beşik çatılı… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/091_avlu2_secondo-cortile-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_04.jpg
- **F093** — İkinci avludan doğu ve güneye (24 Eyl 2022): doğuda birinci avluya geçit, güney kenarda yıkık hizmetli odalarının alçak duvarları ve üzerinde modern c… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/093_avlu2_secondo-cortile-06.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_06.jpg

### 4.6 Selamlık (`selamlik_*`)

- **Avlu cephesi:** Üstü ≈+7,4…+7,9 (Lev. LVII; **tahmin**).
  - Alt sırada kaş kemerli panolar içinde pencereler, üst sırada küçük dikdörtgen pencereler (092).
  - Salonun önünde bir paye dizisi (revak) var.
- **Kat sayısı:** Gündoğdu'ya göre selamlık "hem avluya hem dışarıya açılan iki katlı" bir yapı. Kuzeyden bakınca (Lev. LVI) set duvarının üstünde tek sıra pencere görünüyor.
- **Selamlık taçkapısı:** Eyvanın dış kemeri 4,62 × 7,34 m (Akok Lev. L; **tahmin**, tek kaynak).
  - Derin, sivri kemerli bir eyvan; içinde iç içe sivri kemerler ve mukarnaslı kavsara.
  - Sepet örgüsü kuşaklarla başlayan ikiz sütunçeler, oymalı kapı çerçevesi, koyu taş kaide.
  - Kemerin iç yüzünde yıldız çiçekli kıvrık dal bordürü (Bulat).
  - Kapıdan içeri merdivenli bir geçit girer (101, Lev. L A-A).
- **Kuzey balkonu (bugün yok):** Balkonu taşıyan ahşap figürlü konsollar duruyor. Düzen: **4 sıra × 3 konsol** — en altta kısa bir insan, ortada aslan, en üstte en uzun olan kartal (Gündoğdu s.23; WIT s.79; **dogrulandi**).
  - Planda balkon cepheden ≈1 m taşıyor.
  - Konsolların kotu ≈+0,5 (**tahmin**).
- **Odalar:** Planda 9 oda, 2 hol, koridor ve dar geçit var. İç mekân v1'e girmiyor.

- **F100** — Selamlık girişi (ikinci avlu kuzey kenarı) cepheden (24 Eyl 2022): derin sivri kemerli eyvan-niş, iç içe sivri kemer, mukarnaslı kavsara, ikiz sütunçe… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/100_selamlik_secondo-cortile-porta-del-selamlik-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_porta_del_selamlik,_02.jpg
- **F092** — İkinci avlu kuzey kenarı (24 Eyl 2022): selamlık cephesi (alt sırada kaş kemerli pano içinde pencereler, üstte küçük dikdörtgen pencereler), mukarnasl… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/092_avlu2_secondo-cortile-05.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_05.jpg
- **F101** — Selamlık girişi, 2012: aynı niş, kapıdan içeri merdiven görünüyor. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/101_selamlik_Ishak-Pasha-Selamlik-entrance-in-2012-4903.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Selamlık_entrance_in_2012_4903.jpg
- **F102** — Selamlık girişinin solundaki pencerenin üstündeki sivri kemerli alınlıkta geçme (düğüm) motifi ve palmetli friz (18 Eyl 2012). (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/102_selamlik_Exterior-window-left-of-selamlik-entrance-in-20125110.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Exterior_window_left_of_selamlık_entrance_in_20125110.jpg

- **F065** — Selamlıktan kuzeye bakış (18 Eyl 2012): önde kuzey cephedeki kayıp balkonun oymalı taş konsolları, aşağıda yamaç ve vadi, karşıda kale sırtının dik ka… (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/065_kuzey_View-to-outside-5250-18092012.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_View_to_outside_5250_18092012.jpg
- **F066** — Selamlık penceresinden kuzeye (18 Eyl 2012): pencere boşluğu, dört balkon konsolu, karşıda gri-yeşil kil yamaç ve kayalık sırt. (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/066_kuzey_View-to-outside-5241-18092012.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_View_to_outside_5241_18092012.jpg
- **F049** — Karlı (13 Şub 2020): selamlık kuzey cephesindeki kayıp balkonun oyma taş konsolu (kartal/aslan/insan figürlü). Fotoğraf yan çevrilmiş. (Safa.daneshvar, 2020-02-13, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/049_yeni_981124-IshakPasaPalace-IMG-1318-2.jpg`  
  https://commons.wikimedia.org/wiki/File:981124-IshakPasaPalace-IMG_1318-2.jpg

### 4.7 Cami (`cami_blogu`, `cami_kasnak`, `cami_kubbesi`, `cami_kose_kubbecikleri`, `cami_kuzey_kuleleri`, `cami_mihrap_cikintisi`)

**Plan:** Blok 12,19 × 20,79 m, x −81,99…−69,80, y 8,48…29,27 (plan; Lev. XL kesiti ≈20,1 m K-G).

- Kuzey blok harem kuzey cephesinden 8–9 m dışarı taşar. Batı duvarı haremle ortaktır.
- Güneyde kubbeli harim var. Harimin içi D-B 8,77 m, duvarlar 1,86 m (Lev. XXXIX).
- Kuzeyde dört sütuna oturan yüksek tonozlu bir bölüm var. Harimle üç yüksek kemerle bağlanır. Adı tartışmalı: Akok ve Gündoğdu "son cemaat yeri" diyor, WIT "medrese" (**celiskili**).

| Öğe | Değer | Durum | Kaynak |
|---|---|---|---|
| Avlu (güney) cephesi korkuluk üstü | ≈+12,9 | tahmin | Lev. LVII |
| Kuzey blok korniş | ≈+11,1 | tahmin | Lev. LVI (+1,6 m datum farkıyla) |
| Kasnak | taban ≈+13,9, üst ≈+16,3, çap ≈12,0 | tahmin | Lev. LVII; çap 11,7'lik kubbeden biraz geniş varsayıldı |
| Kubbe dış çapı | **11,7** | dogrulandi | Lev. XXXIX (1/25, yeniden ölçüldü 11,67); foto 11,0–11,4 |
| Kubbe iç çapı | 8,2–8,3 | dogrulandi | Lev. XXXIX |
| Yükselim / çap | ≈0,6 (yükselim ≈7 m) | dogrulandi | Lev. XXXIX 0,62; foto 018 0,58–0,62 |
| Kubbe tepesi (alem kaidesi) | ≈+23,0 (21,6–23,4) | tahmin | Lev. LVII 23,4; foto 018 geometrisi ≈23 |
| Alem ucu | ≈+24,4 | tahmin | Lev. LVII |
| Kubbe merkezi | (−76,09; 14,24); güney dış yüzden 5,8 m içeride | dogrulandi (±0,5) | Lev. XL |
| Harim zemini | bilinmiyor; +23 ile Lev. XXXIX'daki 19,7 m birlikte alınırsa ≈+3,3 | **celiskili** | doğrulanmadı |
| Köşe kubbecikleri | 3 adet (GD, GB, KD); çap ≈1,7; gövde ≈2,9 m | celiskili / tahmin | aşağıya bakın |
| Kuzey kuleleri | 2 adet, 2,4 m kare; gövde ≈+13,8, piramit ucu ≈+16,0 | tahmin | TDV, Lev. LVI, foto 018 |
| Mihrap çıkıntısı | ≈2,4 geniş, 2,1–2,5 derin; gövde ≈+5,4, külah ≈+7,0 | celiskili | Lev. LVII ↔ Lev. XXXIX; Gündoğdu |

**Kubbe profili:** Gündoğdu "yüksek ve hafif şişkin" diyor. Kubbe yarım küreden biraz yüksek ve sivrimsi.

- Lev. XXXIX'da iç kubbe yarım küre: r = 4,14 m, merkezi harim zemininden 12,5 m yukarıda.
- Dış profilin merkezi ≈1,2 m daha yukarıda. Bu da dış profile atnalı ya da yükseltilmiş bir biçim veriyor.
- 1/100 cephelerdeki 12,6–12,8 m'lik çap ve 0,70 oranı reddedildi; kubbe orada aşırı büyük çizilmiş.

**Kaplama:** Pembe-kırmızı kesme taş sıraları, yer yer küçük delikli (018). 1998–2006 karelerinde kubbe koyu gri-mor ve likenli; 2011'den beri bugünkü renkte.

**Kasnak:** Gündoğdu'ya göre "yüksek tutulmuş kasnakta çok sık açılmış zarif kemercikler" var; bunların içinde kör nişler ve pencereler sıralanıyor. Kemerlerin arasında oymalı panolar, üstte konsollu bir korniş halkası var (018, 104). Kemer sayısı ≈24 varsayıldı; fotoğraftan sayılmalı.

**Köşe kubbecikleri:** Sekizgen gövdeli, küçük kemerli açıklıklı; başlıkları dilimli (kaburgalı) ve sarı-okr renkte. Sayıları **çelişkili**:

- TDV ve fotoğraflar kuzeyde 2 piramit külahlı kule ile kubbecikleri ayrı ayrı gösteriyor. WIT ise "three towers" diyor.
- 018 (KD'den) GD ve KD kubbeciklerini, Lev. LVII ise GD ve GB'yi gösteriyor. KB köşesini minare dolduruyor.
- Bu yüzden **3 kubbecik** kabul edildi. Bu bir çıkarım ve WIT ile uyumlu.
- Konumların 018'deki görünümle tutarlı olduğu ayrıca izdüşümle sınandı. 018'in kamerası kaleden bakıyor (az. ≈255°). Kubbe, KD kule ve minare arasındaki yatay aralıklar 7,4 / 0 m ölçüldü, hesap 7,6 / 0,2 m veriyor.

**Kuzey blok:** Küçük kare pencerelerin iki sırası kör kaş kemerler içinde duruyor. Üstte koyu bir silme bandı, köşelerde kırmızı taş kare piramit külahlı iki kule, aralarında mazgallı bir korkuluk var (018).

**Avlu cephesi** (105, 106, 111):

- İki sıra kaş kemerli çerçeve; içlerinde parmaklıklı pencereler.
- Bir oküllüs; örgü bordürler ve geçme düğümlü alınlıklar.
- Sivri kemerli bir nişte altıgen geçmeli bir pano.
- Ortada dışarı taşan, sütunlu, yarı piramidal örtülü mihrap çıkıntısı; önünde iki sanduka.
- Üstte koyu gri taştan, "gittikçe kademelenen" bir saçak kornişi (Gündoğdu).

- **F105** — Caminin avluya bakan (güney) duvarı cepheden (24 Eyl 2022): iki kat kaş kemerli çerçeve içinde pencereler, ortada piramit külahlı sütunlu çıkıntı pano… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/105_cami_secondo-cortile-parete-della-moschea-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_parete_della_moschea_01.jpg
- **F106** — Cami duvarında kaş (sivri) kemerli pencere çerçevesi (24 Eyl 2022): örgü bordür, alınlıkta geçme düğüm motifi, demir parmaklıklı dikdörtgen pencere. D… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/106_cami_secondo-cortile-parete-della-moschea-finestra.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_parete_della_moschea,_finestra.jpg
- **F111** — Caminin güney (avlu) cephesinde sivri kemerli nişteki altıgen geçmeli geometrik-rumi kabartma pano (18 Eyl 2012). (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/111_cami_Mosque-south-facade-5147.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Mosque_south_facade_5147.jpg
- **F035** — İkinci avludan caminin avlu cephesi ve türbe (3 Ara 2025): dilimli kemerli pencereler, sivri kemerli büyük niş, türbenin mukarnaslı saçağı ve dilimli … (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/035_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-18-26-1792330431.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.18.26_1792330431.jpg

- **F018** — Kale yönünden (kamera 39,5213 K 44,1323 D, 2012) teleobjektifle caminin kuzey bloğu: kırmızı-krem şeritli silindirik minare, mukarnaslı şerefe, petek,… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/018_dogu_view-from-east-in-2012-4977.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4977.jpg
- **F104** — Avludan cami kubbesi ve minare üst kısmı yakın (24 Eyl 2022): kesme taş kaplı kubbe (yer yer bitki), sekizgen gövdeli dilimli başlıklı köşe kubbeciği,… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/104_cami_secondo-cortile-parete-della-moschea-cupola-e-minareto-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_parete_della_moschea,_cupola_e_minareto_02.jpg
- **F109** — Güneyden tele (17 Eyl 2012): kubbe, iki köşe kubbeciği, oymalı panolu kemerli kasnak, koyu gri taş saçak, caminin güney duvarı üst kısmı (kaş kemerli … (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/109_cami_upper-exterior-of-mosque-in-2012-4947.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_upper_exterior_of_mosque_in_2012_4947.jpg
- **F110** — Güneydoğudan tele (kamera 39,5196 K 44,1302 D, 195 mm, 17 Eyl 2012): kubbe ve minare neredeyse ortografik — şerefenin kemerli delikli korkuluğu, mukar… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/110_cami_upper-exterior-of-mosque-in-2012-4949.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_upper_exterior_of_mosque_in_2012_4949.jpg

- **F018** — Kale yönünden (kamera 39,5213 K 44,1323 D, 2012) teleobjektifle caminin kuzey bloğu: kırmızı-krem şeritli silindirik minare, mukarnaslı şerefe, petek,… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/018_dogu_view-from-east-in-2012-4977.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4977.jpg
- **F107** — Caminin üst kısmı dışarıdan (17 Eyl 2012): kubbe, kasnak, dört köşe kubbeciği, piramit külahlı köşe kulesi, şeritli minare; mavi gökyüzü önünde, silue… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/107_cami_upper-exterior-of-mosque-in-2012-4942.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_upper_exterior_of_mosque_in_2012_4942.jpg
- **F033** — Avlu/çatı seviyesinden (24 Eyl 2022): cami kubbesi (pembe-kırmızı taş), kasnak, köşe kubbecikleri, piramit külahlı köşe kulesi, şeritli minare; ön pla… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/033_genel_veduta-esterna-10.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_10.jpg
- **F104** — Avludan cami kubbesi ve minare üst kısmı yakın (24 Eyl 2022): kesme taş kaplı kubbe (yer yer bitki), sekizgen gövdeli dilimli başlıklı köşe kubbeciği,… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/104_cami_secondo-cortile-parete-della-moschea-cupola-e-minareto-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_parete_della_moschea,_cupola_e_minareto_02.jpg

### 4.8 Minare (`minare`)

- **Konum:** Kubbenin KB köşesinde; merkez (−81,59; 19,21). **dogrulandi:** WIT, KVMGM ve plan uyuşuyor; fotoğraf üçgenlemesi OSM'deki kuzey çıkıntının içine düşüyor.
- **Kaide:** Kare, 3,3 m; içinde dolama merdiven var (Gündoğdu Şekil 10). Kaidenin boyutu **dusuk-orta** güvende.

| Bölüm | z0 → z1 (m) | Çap (m) | Durum |
|---|---|---|---|
| Kare kaide (cami damından çıkar) | … → +17,7 | 3,3 kare | tahmin |
| Pahlı geçiş (kareden silindire, üçgen pahlar) | +17,7 → +19,5 | — | tahmin |
| Alt halka silme | +19,4 → +19,6 | ≈3,4 | tahmin |
| Gövde, şeritli | +19,5 → +28,3 | **3,1** | çap dogrulandi |
| Şerefe altlığı (iri mukarnas) | +28,3 → +29,3 | → 3,85 | tahmin |
| Şerefe korkuluğu (kemerli, delikli taş) | +29,3 → **+30,4** | **3,8–3,9** | çap dogrulandi |
| Petek, şeritli | +30,4 → **+33,0** | **2,3–2,4** | çap dogrulandi |
| Külah (konik, krem taş) | +33,0 → **+36,0** | taban ≈2,5 | tahmin |
| Alem | +36,0 → **+37,6** | — | tahmin |

- **Yükseklikler** (bütün çizelge `tahmin`):
  - Kaynak yalnız Akok Lev. LVII. Levha kendi ölçek çubuğuyla okundu (30,3 piksel/m; çubuk 0-5-10-20-30 m); hata payı ±%5.
  - Hiçbir metinde minare yüksekliği yok.
  - 018 fotoğrafının oranları LVII ile tutarlı: gövde 8,8 m, şerefe 2,1 m, petek 2,5 m, külah 3,1 m. Bunlar toplanınca şerefe üstü 36,0 − 3,1 − 2,5 = 30,4 m çıkıyor; LVII de aynı değeri veriyor.
- **Reddedilen değerler:**
  - Kubbeye göre küçültülmüş 34,7 m. 1/100 sapması tek bir ölçek hatası değil; minare gövdesi 1/100'de de fotoğrafla uyuşuyor.
  - Gündoğdu çiziminden çıkan 39–46 m. Bu çizim Lev. LVII'nin kopyası; sarayın tamamını değil, ≈90 m'lik bir kesimini gösteriyor.
- **Şeritler** (018 kırpımından sayıldı; ±1):
  - Gövdede ≈15 kırmızı-kahve şerit. Adım ≈0,59 m: kırmızı ≈0,27 m + krem ≈0,32 m.
  - Petekte ≈4 şerit.
  - Gündoğdu: "koyu kahve ve sarı renkteki taşlar".
- **Geçmiş:** 1993 öncesi fotoğrafta (IJEG 2024 Şekil 2a) minare şerefe hizasında kesik. Petek ve külah restorasyonla yapılmış; bugünkü petek Akok çiziminden ≈0,3 m kısa. **Model bugünkü fotoğraf oranlarını izler.**

- **F018** — Kale yönünden (kamera 39,5213 K 44,1323 D, 2012) teleobjektifle caminin kuzey bloğu: kırmızı-krem şeritli silindirik minare, mukarnaslı şerefe, petek,… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/018_dogu_view-from-east-in-2012-4977.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_east_in_2012_4977.jpg
- **F110** — Güneydoğudan tele (kamera 39,5196 K 44,1302 D, 195 mm, 17 Eyl 2012): kubbe ve minare neredeyse ortografik — şerefenin kemerli delikli korkuluğu, mukar… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/110_cami_upper-exterior-of-mosque-in-2012-4949.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_upper_exterior_of_mosque_in_2012_4949.jpg
- **F087** — Avlular arası kemerin içinden minare ve kubbe (24 Eyl 2022): minarenin şeritleri, şerefe, kubbe taş kaplaması yakın. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/087_avlu1_primo-cortile-arcone-verso-il-secondo-cortile-03-veduta-sul-.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile,_arcone_verso_il_secondo_cortile_03_veduta_sul_minareto_della_moschea.jpg
- **F112** — Batıdan (2001 slaytı; bugün bu taraf koruma çatısı altında kaldığı için çekilemiyor): minarenin kare kaidesi ve pahlı geçişi, şeritli gövdenin alt kıs… (Dosseman, 2001, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/112_cami_Ishak-Pasha-Mosque-from-west-2001-066.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Mosque_from_west_2001_066.jpg

### 4.9 Türbe ve sandukalar (`turbe`, `sanduka_1`, `sanduka_2`)

- **Konum:** Cami avlu cephesinin önünde, merkez (−71,46; 6,82). Planda 3,1 m'lik bir sekizgen var; Akok Lev. XLII'de gövde yıldız kenarlı bir çokgen. Gövde genişliği ≈3,0 m (**dogrulandi**).
- **Yükseklik:** Toplam **8,0 m** (**dogrulandi**; Lev. XLII yeniden ölçüldü, 8,03 m). Ara kotlar 113'ün oranından (**tahmin**): kaide +0,5, gövde +4,7, alınlık +5,2, külah ucu +8,0.
- **Biçim** (113, 116, 118):
  - Köşelerde ikiz sütunçeler.
  - Vazodan çıkan hayat ağacı kabartmalı panolar, bir oküllüs, parmaklıklı ve sivri kemerli dar bir kapı.
  - Tacı kafes oymalı üçgen alınlıklar ve köşelerdeki kule biçimli küçük çıkıntılar oluşturuyor.
  - Külah dilimli konik/piramidal; gri taş üzerinde turuncu liken var.
  - Altta koyu taş bir kaide.
- **Mezar odası:** Zemin altında (≈2,1 × 5,0 × 2,3 m). Avluda iki havalandırma menfezi var; içinde sanduka yok (TDV). Modellenmez; yalnız menfezler.
- **Sandukalar:** Avluda iki tane. Ev biçimli, beşik çatılı küçük taş yapılar; önlerinde kare bir açıklık var. Planda ≈1,6 m kare, yükseklik ≈1,9 m (**tahmin**, 105).

- **F113** — Türbe cepheden (24 Eyl 2022): çokgen gövde, köşelerde ikiz sütunçeler, vazodan çıkan hayat ağacı kabartmalı panolar, oküllüs, sivri kemerli dar kapı (… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/113_turbe_secondo-cortile-tomba-di-colak-abdi-pasha-ishak-pasha-e-fami.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_tomba_di_çolak_abdi_pasha,_ishak_pasha_e_familiari_01.jpg
- **F091** — İkinci avlunun batı ucundan doğuya (24 Eyl 2022): önde türbe (sekizgen, oymalı panolar, mukarnas saçak, dilimli piramidal/konik külah) ve beşik çatılı… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/091_avlu2_secondo-cortile-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_04.jpg
- **F116** — Türbe tacı yakın (18 Eyl 2012): kafes oymalı üçgen alınlıklar, köşelerde kule biçimli küçük çıkıntılar, sütunçe başlıkları. (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/116_turbe_Tomb-in-2012-5152.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Tomb_in_2012_5152.jpg
- **F118** — Türbe külahı yakın (6 Haz 2011): likenli kesme taş külah dilimleri, zikzak alınlıklı taç ve geçme motifli panolar. (Adam Jones from Kelowna, BC, Canada, 2011-06-06, CC BY-SA 2.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/118_turbe_Lichen-Covered-Dome-of-Tomb-Ishak-Pasa-Palace-Outside-Doguba.jpg`  
  https://commons.wikimedia.org/wiki/File:Lichen-Covered_Dome_of_Tomb_-_Ishak_Pasa_Palace_-_Outside_Dogubayazit_-_Turkey_-_01_(5809371644).jpg

- **F105** — Caminin avluya bakan (güney) duvarı cepheden (24 Eyl 2022): iki kat kaş kemerli çerçeve içinde pencereler, ortada piramit külahlı sütunlu çıkıntı pano… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/105_cami_secondo-cortile-parete-della-moschea-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_parete_della_moschea_01.jpg
- **F094** — İkinci avlu, 2012: türbe ve önündeki beşik çatılı küçük taş yapılar (sandukalar), selamlık cephesi doğuya; koruma çatısı saçağı. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/094_avlu2_second-courtyard-in-2012-4902.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_second_courtyard_in_2012_4902.jpg
- **F091** — İkinci avlunun batı ucundan doğuya (24 Eyl 2022): önde türbe (sekizgen, oymalı panolar, mukarnas saçak, dilimli piramidal/konik külah) ve beşik çatılı… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/091_avlu2_secondo-cortile-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_04.jpg

### 4.10 Harem (`harem_blogu`, `harem_tackapisi`, `harem_kapisi_merdiveni`, `harem_merasim_salonu`, `mutfak`, `mutfak_feneri`, `hamam_*`, `harem_bati_cikmasi`)

| Ölçü | Değer | Durum | Kaynak |
|---|---|---|---|
| Blok (D-B × K-G) | 42,7 × 37,1 (plan); OSM 43,9 × 38,3; Bingöl 44,3 × 37,3 | celiskili (D-B %3) | plan D-B'de ≈1,3 m kısa |
| Zemin | +0,8 | dogrulandi | WIT, Akok |
| Korniş | **≈+11,5** (harem zemininden 10,7); Lev. LVII +12,2; Lev. LVI +11,1 | celiskili | 1/100 levhalar arası ±%10 |
| Kat ayrımı (harem zemininden) | 4,9 (LVIII) / 6,2 (LVII) | celiskili | |
| Kat sayısı | 2 | dogrulandi (Gündoğdu) | WIT: üst katlar günümüze ulaşmamış. Akok'un üst kat çizimi kısmen restitüsyon olabilir |
| Harem taçkapısı | ≈4,6 geniş, ≈11,0 yüksek (kitabe panosuyla ≈11,9), eşikten | tahmin (tek kaynak) | Akok Lev. LI |
| Taçkapı merdiveni | 3 basamak, yarım daire, kesme bazalt; ≈1,1 m yükselti | basamak sayısı ve malzeme dogrulandi, yükselti tahmin | Bulat; Lev. LI |
| Merasim salonu (iç) | 14,1 × 7,2 | dogrulandi | Lev. XLVI; plan 14,3 × 7,3 (ölçeğin bağımsız sınaması) |
| Salondaki taş kaplama | siyah-sarı dama tahtası, 1,28 m yüksekliğe kadar | dogrulandi | WIT s.78 |
| Mutfak (dış / iç) | 10,6 × 11,1 / 7,9 × 8,5; Akok 10,7; OSM 10,2 × 10,4; TDV ≈100 m² | dogrulandi | |
| Mutfak damı | mutfak zemininden 10,4 → z ≈ +11,2 | tahmin (mutfak zemini = harem zemini varsayıldı) | Lev. XLV |
| Mutfak feneri | sekizgen gövde ≈4,2; saçak ≈5,0; dam üstünde gövde ≈2,8; külah ucu mutfak zemininden 17,7–17,9 → z ≈ +18,6 | tahmin | Lev. XLV (bu çalışmada mutfak eni ölçek alınarak okundu) |
| Batı çıkması | ≈4,6 geniş, ≈2,5 derin (varsayım); kapı tabanı ≈−2,2; saçak ≈+2,7; külah ucu ≈+5,1 | tahmin | Lev. LVIII kaba okuma; 068, 069 |

**Cepheler:**

- **Güney ve batı** (Lev. LVII–LVIII; 015, 053): İki sıra pencere var. Altta yıldız motifli pilastrlar arasında dikdörtgen çerçeveli pencereler, üstte kaş kemerlerin altında pencereler. Pencere sayısı ve aralığı levhalardan sayılacak (§11.2, adım 3).
- **Batı cephesinin altı** (069): Pembe-kırmızı iri bloklar, üstünde koyu bir silme, onun da üstünde krem kesme taş.
- **Kuzey:** Cami bloğundan 8–9 m geride. Arada kuzey bahçe şeridi var.

**Harem taçkapısı** (096–099; Bulat):

- Yüksek dikdörtgen bir çerçeve; rumi oymalı geniş bordürler.
- Mukarnaslı kavsaralı dikdörtgen bir kapı. Üstünde sekiz satırlık bir kitabe kuşağı, onun üstünde "Hüvel hallakul-baki" yazılı küçük kare bir kitabe.
- En üstte ikinci katın parmaklıklı balkon penceresi.
- İki yanda dikdörtgen nişler içinde neredeyse heykel gibi duran hayat ağacı kabartmaları; alt köşelerde aslan kabartmaları.
- Taçkapının iki yanındaki duvarın alt yarısı kızıl lekeli eski taş, üst yarısı krem onarım taşı. Bu ayrım dokuda gösterilmeli.

**Mutfak** (darüzziyafe, iki kat yüksekliğinde):

- İçte iki büyük sivri kemer var; payeler isle kararmış (119, 120).
- **Fener:** Her yüzünde sivri kemerli çerçeve içinde parmaklıklı bir pencere var. Külahı sekiz yüzlü bir taş piramit; 2012'de kırmızı-kahve (108), 1998'de koyu ve likenli.
- 2024 ortofotosunda mutfak damı açıkta; koruma çatısı yok.

**Batı çıkması** (068, 069): Koyu gri iri bloklardan yapılmış. Sivri kemerli bir kapısı, kapının üstünde küçük bir penceresi ve kare piramit taş bir külahı var. Önünde bahçeye inen basamaklar bulunuyor.

**Hamam:** Üç göz var; ikisi planda kubbeli işaretli. Gözlerin işlevleri kesinleşmedi. İç mekân v1'e girmiyor.

- **F053** — Batı-güneybatıdan (kamera 39,5188 K 44,1259 D, 17 Eyl 2012) doğu-kuzeydoğuya: harem bloğunun batı/güney yüzleri, büyük teras duvarı, minare, kubbe; ar… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/053_guney_view-from-south-in-2012-5088.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_south_in_2012_5088.jpg
- **F015** — 013-014 dizisinin en yakını: harem bloğunun batı ve güney yüzleri (alt sırada küçük dikdörtgen pencereler, üstte çerçeveli pencereler, koyu taş kaide … (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/015_dogu_veduta-esterna-da-est-03.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_da_est_03.jpg
- **F068** — Batı bahçesinden harem bloğunun batı cephesi (kamera 39,5206 K 44,1283 D, 18 Eyl 2012): üstte krem kesme taş ve çerçeveli dikdörtgen pencereler, altta… (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/068_bati_view-from-west-garden-5166.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_west_garden_5166.jpg
- **F069** — 068'deki çıkmanın önden yakın görünümü (18 Eyl 2012): koyu gri kesme taş, sivri kemerli kapı, üstünde küçük pencere, piramit külah, basamaklar; arkada… (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/069_bati_view-from-west-garden-5168.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_west_garden_5168.jpg

- **F096** — Harem taçkapısı cepheden (24 Eyl 2022): yüksek dikdörtgen çerçeve, rumi oymalı geniş bordürler, kapının üstünde küçük parmaklıklı pencere, mukarnaslı … (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/096_harem_secondo-cortile-porta-dell-haremlik-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_porta_dell'haremlik_01.jpg
- **F097** — Harem taçkapısı yakın (24 Eyl 2022): bordür oymaları, mukarnaslı kavsara, kapı çerçevesi, sol altta aslan kabartması. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/097_harem_secondo-cortile-porta-dell-haremlik-03-0.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_porta_dell'haremlik_03,0.jpg
- **F098** — Harem taçkapısı, 1998 slaytı: oymalı bordürler, mukarnas, kapı, alt köşelerde aslan kabartmaları, yarım daire basamak; restorasyon öncesi. (Dosseman, 1998, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/098_harem_Entrance-to-haremlik-All-in-1998-57b.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_Entrance_to_haremlik_All_in_1998_57b.jpg
- **F099** — Harem taçkapısının yanındaki aslan kabartması (24 Eyl 2022): yeleli aslan, üstünde geçme/kafes oymalı kıvrık dal. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/099_harem_secondo-cortile-porta-dell-haremlik-rilievi-di-leoni-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_porta_dell'haremlik,_rilievi_di_leoni_02.jpg

- **F108** — Güneyden tele (17 Eyl 2012): sekizgen gövdeli, pencereli, kırmızı-kahve taş kaplı piramidal/konik külahlı fener — Dosseman'ın açıklamasına göre harem … (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/108_cami_upper-exterior-of-mosque-in-2012-4944.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_upper_exterior_of_mosque_in_2012_4944.jpg
- **F119** — Harem mutfağı içi (24 Eyl 2022): iki büyük sivri kemer ve kalın, isle kararmış payeler, nişler; üstte modern çelik taşıyıcı ve koruma çatısı. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/119_mutfak_haremlik-abitazione-della-famiglia-antiche-cucine-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_haremlik_(abitazione_della_famiglia),_antiche_cucine_01.jpg
- **F121** — Mutfak tavanındaki fener açıklığı içeriden yukarı (24 Eyl 2022): kare açıklık, üstte sekizgen fenerin tonozu ve penceresi. Mutfak feneri/baca yapısı i… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/121_mutfak_haremlik-abitazione-della-famiglia-antiche-cucine-apertura-n.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_haremlik_(abitazione_della_famiglia),_antiche_cucine,_apertura_nella_volta_01.jpg
- **F008** — 1998, çatıdan ikinci avluya: ortada harem taçkapısı ve basamakları, kümbet biçimli türbe (dilimli konik taş külah), sağda caminin avlu (güney) duvarı,… (Dosseman, 1998, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/008_hava_on-the-roof-in-1998-111b.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_on_the_roof_in_1998_111b.jpg

- **F034** — Harem/selamlık içinde sütunlu-kemerli salon (3 Ara 2025): sütun başlıkları, sivri kemerler, kara-beyaz dama desenli taş lambri; ÜSTTE ÇELİK TAŞIYICILI… (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/034_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-02-50-1792330444.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.02.50_1792330444.jpg
- **F007** — 1990, yukarıdan (büyük olasılıkla minareden) restorasyon öncesi çatısız harem/oda dizisine bakış: kalın moloz çekirdekli duvarlar, oda boşlukları, pir… (Ziegler175, 1990-06, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/007_hava_OTIshakPashaSarayi5.jpg`  
  https://commons.wikimedia.org/wiki/File:OTIshakPashaSarayi5.jpg
- **A_d2012_harem_salon_4896** — Harem merasim salonu — dosya adından ve Commons başlığından; bu kayda tek tek bakılmadı (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/ayrinti/foto/d2012_harem_salon_4896.jpg`  
  https://commons.wikimedia.org/wiki/File:Do%C4%9Fubayaz%C4%B1t_Ishak_Pasha_Palace_Harem_salon_(muayede_salonu)_in_2012_4896.jpg
- **A_d2012_harem_divan_5181** — Harem, merdivenden salona bakış — dosya adından ve Commons başlığından; bu kayda tek tek bakılmadı (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/ayrinti/foto/d2012_harem_divan_5181.jpg`  
  https://commons.wikimedia.org/wiki/File:Do%C4%9Fubayaz%C4%B1t_Ishak_Pasha_Palace_Harem_View_from_staircase_to_Divan_Hall_5181.jpg

### 4.11 Güney depolar ve güney cephe (`guney_depolar`, `guney_egik_yapi`)

- **Alan:** 2. avlunun güneyindeki yamuk alan; ≈47,8 × 27,3 m, harap. Adı tartışmalı: KVMGM "storehouses" (depolar), WIT "servants' quarters" (hizmetli odaları) diyor (**celiskili**).
- **İç düzen:** Kuzey-güney yönlü uzun hücre dizileri. Planda kesikli çizilmiş; duvarlar yıkık, 2–4 m. Gündoğdu'ya göre temel kalıntılarının üstünde eskiden ikinci bir kat sırası vardı.
- **Dış duvar:** Üstü ≈+7,5 (**tahmin**, 027 oranı).
  - Dış yüzünde koyu bir alt bant ve iki sıra küçük pencere var (027).
  - Dış zemin doğuda ≈−1, güneybatıda ≈−8 (**tahmin**). Bu yüzden duvar dışarıdan bakınca 10–14 m görünüyor.
- **Bugün:** Hücrelerin üstü kuzey-güney yönlü 6–7 şerit hâlinde alçak cam örtülü (IJEG 2024 ortofotosu, 027, 093).

- **F030** — Güney-güneybatıdan, yoldan (24 Eyl 2022): güney cephe yakından (iki sıra pencere, koyu kaide), batıdaki alçak teras duvarı, doğuda taçkapı; önde kurşu… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/030_genel_veduta-esterna-07.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_07.jpg
- **F028** — Güneydoğu seyir tepesinden (24 Eyl 2022): güney cephe tam boy, kademeli kütle (batıda öne çıkan iki katlı harem kütlesi), taçkapı, otopark; sol önde k… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/028_genel_veduta-esterna-05.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_05.jpg
- **F032** — Güneydoğudan, yol kenarından (24 Eyl 2022): güney cephe ve doğuda taçkapı, otopark, insanlar (ölçek). (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/032_genel_veduta-esterna-09.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_09.jpg
- **F059** — Güney-güneydoğudan (kamera 39,5189 K 44,1303 D, 16 Eki 2009): ön planda sarayın önündeki mezarlık ve yıkık yapı, arkada güney cephe, taçkapı, otopark,… (Zorka Sojka, 2009-10-16, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/059_guney_Turecko-Ishak-Pasa-Sarayi-02.jpg`  
  https://commons.wikimedia.org/wiki/File:Turecko_İshak_Paşa_Sarayı_(02).jpg

- **F093** — İkinci avludan doğu ve güneye (24 Eyl 2022): doğuda birinci avluya geçit, güney kenarda yıkık hizmetli odalarının alçak duvarları ve üzerinde modern c… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/093_avlu2_secondo-cortile-06.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_secondo_cortile,_06.jpg
- **F051** — İkinci avlu, karlı (13 Şub 2020) batıya/kuzeybatıya geniş panorama: solda güney kanattaki modern cam duvarlı yapı, ortada harem taçkapısı ve piramit k… (Safa.daneshvar, 2020-02-13, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/051_yeni_981124-ishakpasapalace-pan1.jpg`  
  https://commons.wikimedia.org/wiki/File:981124-ishakpasapalace-pan1.jpg
- **F027** — Güneydoğu seyir tepesinden kuzeybatıya (24 Eyl 2022): doğu cephe ve ana taçkapı (mukarnaslı niş, demir parmaklıklı kapı, önünde insanlar = ölçek), bir… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/027_genel_veduta-esterna-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_04.jpg
- **C_ijeg_orto** — IJEG 2024 ortofotosu (özgün: 3b/makaleler/ijeg2024_gorseller/p05_x57.png, sağdaki c paneli, 2× büyütüldü); kuzey yaklaşık yukarıda — koruma çatısı kap… (Özdemir, Çallı, Kartal, 2024, CC BY-SA 4.0 (IJEG 2024))  
  `C:/agrioyun/araclar/onbellek/saray/tarif/ijeg2024_ortofoto_c_paneli_x2.png`  
  https://dergipark.org.tr/en/download/article-file/4373603

### 4.12 Harem bahçesi (`harem_bahcesi`, `bahce_istinat_duvari`)

- **Konum:** Haremi batıdan, güneyden ve kuzeyden saran bir alan. Bahçe sınırı batıda x ≈ −155'e kadar uzanıyor (OSM 155,7).
- **Zemin:** z −1,7 ile −8,4 arasında, batıya ve güneye doğru eğimli toprak.
- **Duvar:** Planda çift çizgi, aralık 0,6–0,9 m. Köşeleri yuvarlak; güney duvarı 1,4° eğik.
  - Batı ve güneyde istinat duvarı; dışı 7–13 m aşağıda.
  - Batıdan çekilen karelerde (013–015, 053) büyük, lekeli bir teras duvarı olarak görünüyor.
- **İçi:** Ortofotoya göre yapı izi yok. Bahçe kapısı Lev. LII'de çizili, ama ölçülmedi.

- **F068** — Batı bahçesinden harem bloğunun batı cephesi (kamera 39,5206 K 44,1283 D, 18 Eyl 2012): üstte krem kesme taş ve çerçeveli dikdörtgen pencereler, altta… (Dosseman, 2012-09-18, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/068_bati_view-from-west-garden-5166.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_west_garden_5166.jpg
- **F013** — Batı-güneybatı yamacın altından kuzeydoğuya, akşam ışığı (24 Eyl 2022): yamaç üstünde sarayın batı ucu, büyük lekeli teras/beden duvarı, harem bloğu, … (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/013_dogu_veduta-esterna-da-est-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_da_est_01.jpg
- **F053** — Batı-güneybatıdan (kamera 39,5188 K 44,1259 D, 17 Eyl 2012) doğu-kuzeydoğuya: harem bloğunun batı/güney yüzleri, büyük teras duvarı, minare, kubbe; ar… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/053_guney_view-from-south-in-2012-5088.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_south_in_2012_5088.jpg
- **F058** — Batıdan (kamera 39,5201 K 44,1253 D, 16 Eki 2009): ön planda eski yerleşim kalıntıları, yamaç üstünde sarayın batı cephesi (iki katlı harem kütlesi, a… (Zorka Sojka, 2009-10-16, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/058_guney_Turecko-Ishak-Pasa-Sarayi-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Turecko_İshak_Paşa_Sarayı_(01).jpg

### 4.13 Odalar (iç mekân)

Planda 34 kapalı oda ayrı poligon olarak var (`saray-tarif.json` içinde `modelde: "yalniz_bilgi (ic mekan)"`). Bu sarayın gerçek oda sayısı değil; okunabilen zemin kattan çıkarılmış bir sayı.

v1'de oyuncu yalnız dışarıda, avlularda ve geçitlerde dolaşacak. Kapı ve pencere açıklıkları koyu iç hacimle kapatılır.

Merasim salonu, ileride gezilebilir yapmak için ilk aday (034'te 2025'teki iç görünüm var).

---

## 5. Malzeme ve renkler

Renkler, Commons fotoğraflarından bölge medyanıyla ölçüldü (`araclar/onbellek/saray/ayrinti/renk-olcumleri.json`). Beyaz dengesi ve ışık bilinmediği için bunlar **ton rehberidir, mutlak değer değildir**. Önerilen albedo, ölçümlerin ortasına yakın ve hafif ışık-nötrleştirilmiş bir değer.

| Malzeme (`id`) | Nerede | Ölçülen renkler | Önerilen albedo | CC0 doku |
|---|---|---|---|---|
| `tas_krem` | cepheler, avlu duvarları, taçkapılar | #d0baae, #c6bbb2, #bba487, #b39b90 | #c6b09f | Poly Haven `sandstone_blocks_08` (yedek `stone_tile_wall`) |
| `tas_lekeli` | harem ve avlu cephelerinin eski, isli kısımları | #9a7059 | #9e7662 | aynı doku + leke maskesi |
| `tas_kirmizi` | kubbe; kule ve fener külahları | #be9281 (bulutlu), #caab9b (güneşli) | #c19a88 | `red_sandstone_wall` |
| `tas_iri_pembe` | harem batı cephesinin altı | #847a7c (gölgede) | #9c7f78 | `rustic_stone_wall` |
| `minare_serit` | minare gövdesi ve peteği | kırmızı #aa8770…#633725, krem #d7c7af | kırmızı #9c6f58, krem #d5c4ab | `sandstone_blocks_08` + yordamsal şerit maskesi |
| `tas_koyu_set` | kuzey set duvarı, güney cephe alt bandı | #484747 (gölgeli), #62504a (akşam) | #5a5049 | `medieval_blocks_03` (yedek `stone_block_wall`) |
| `tas_bazalt` | kaideler, basamaklar, batı çıkması, cami saçak kademeleri | #797c83, #434345, #8d8375 | #6e6f73 | `rock_wall_16` |
| `tas_okr` | köşe kubbeciklerinin başlıkları | #d9be90 | #d2b88d | `sandstone_blocks_08` |
| `tas_turbe_kulah` | türbe külahı (gövdesi somon #b07965) | #b09a90 | #a8968d | `stone_tile_wall` + liken maskesi |
| `zemin_avlu` | avlu döşemesi | #9e9190; harem koridoru #cabcb8 | #a39694 | `large_grey_tiles` |
| `zemin_dis` | kapı önündeki Arnavut kaldırımı | #9e968c | #9a9188 | `cobblestone_floor_09` |
| `cam_koruma` | koruma çatısı camı, beyaz alüminyum çerçeve | #766d69 (yansıma) | gri yarı saydam; çerçeve #e8e8e6 | yordamsal |
| `ahsap_lamine` | çatı kirişleri, saçaklar | #ab7e71 | #9a6a55 | ambientCG `Wood049` |
| `metal_koyu` | kapı parmaklıkları, pencere şebekeleri | — | #2b2f36 | yordamsal |

**Malzeme notları:**

- **Taş türleri:** Yalnız harem kapısı basamakları için "kesme bazalt" yazılı bir kaynak var (Bulat). Öteki koyu öğelerin taş türü doğrulanmadı. Çevre kayalığı WIT'e göre açık renkli kireçtaşı.
- **Kesme taş sıraları:** Sıra yüksekliği ≈0,22–0,28 m; yalnız fotoğraf oranından (**tahmin**). Dokunun UV ölçeği buna göre ayarlanır.
- **Lekeler:** Onarılmış taşlar açık krem, eski taşlar pembe-kahve ve lekeli. Bu karışım ikinci bir UV setiyle ya da köşe rengiyle verilir (096'da sınır açıkça görülüyor). Kuzey set duvarında tuzlanma lekeleri, kubbe ve türbede liken var (IJEG 2024).

---

## 6. Ayrıntılar ve bezeme: nasıl modellenecek

Bulat'a göre sarayda ≈110 farklı taş bezeme motifi var. Hepsini birebir oymak bu oyun için ne mümkün ne de gerekli. Önerilen yol:

- **Taçkapı mukarnasları** (cümle kapısı, harem, selamlık ve minare şerefe altlığı): Mukarnas bir betikle üretilir. Hücre tipi ve kademe sayısı fotoğraftan sayılır (074, 050, 097, 100).
  - LOD0'da geometri olarak modellenir (≈2–6 bin üçgen her biri).
  - Ayrıntı, yüksek çözünürlüklü sürümden normal haritasına pişirilir.
- **Rumi bordürler, geçme düğümler, hayat ağacı ve aslan kabartmaları:** Tekrarlayan desen birimi Blender'da eğri ve yerdeğiştirme (displacement) ile yeniden çizilir, sonra bir "bezeme" atlasına (normal + AO) pişirilir. Geometri yalnız ana çerçeve, silme ve niş derinliği için kullanılır.
- **Kaş kemerli pencere çerçeveleri ve kör kemerler:** Birkaç modüler parça olarak yapılır (sivri kör kemer, dikdörtgen çerçeve, parmaklık). Cepheye örnekleme (instance) ile dizilir. Pencere oyukları gerçek geometridir, derinliği ≈0,4–0,6 m.
- **Minare şeritleri:** Geometri değil, gövdenin v koordinatına bağlı bir şerit maskesi (15 + 4 şerit). Şerefe korkuluğundaki kemerli delikler alfa kesme kartıyla ya da LOD0'da gerçek delikle yapılır.
- **Kademeli saçak kornişleri ve mazgallı korkuluklar:** Profil süpürme (sweep) ile.
- **Konsollar** (selamlık kuzey balkonu): 3 biçim × 4 sıra. Basit, heykelsi alçak çokgen biçimler.
- **Lisans kuralı:** Commons fotoğrafları (CC BY-SA) **doku olarak kullanılmaz ve modele gömülmez**. Bu hem paylaşım koşulundan hem de "fotoğraflar dağıtılmaz" proje kararından kaynaklanıyor. Fotoğraflar yalnız bakılan referanstır. Bütün dokular CC0 dokulardan ve betikle pişirilen haritalardan oluşur.

---

## 7. Bugünkü hâl ve dönem seçimi

**2009 koruma çatısı bugün yerinde.**

- **Kayıtlar:** Toplam ≈3.000 m². Taşıyıcılar *Picea obovata* lamine ahşap kirişler, örtü temperli ve filtreli cam (Yıldırım 2011). IJEG 2024 ayrıca alüminyumdan söz ediyor.
- **Fotoğraf zaman çizelgesi:** 2006'da çatı yok (060). 16 Ekim 2009'da yeni kurulmuş (058, 059). 2011, 2012, 2022 ve 2024 karelerinde var. 3 Aralık 2025'te yerinde (034–038). Ocak 2026'da karlı görüntülerde de yerinde (039, 041).
- **Kaldırma planı:** İTÜ'nün 2023 haberine göre İTÜ ve Ağrı Valiliği "plastik ve cam muhafazaları kaldırma" projesini planlıyordu. Uygulandığına dair bir haber bulunamadı.
- **Fotoğraf ajanının hatası:** Ajan 034'teki taşıyıcıları "çelik" diye yazmıştı. Fotoğrafta görünenler kavisli, turuncu-kahve lamine ahşap kirişler; bu metinlerle uyumlu.

**Görünen biçim** (modellenecek):

| Kısım | Görünüş | Kaynak |
|---|---|---|
| (a) Harem | Neredeyse bütün blok örtülü; mutfak damı ve feneri açıkta. Duvar üstünde beyaz bir bant ve dikey cam şerit, onun üstünde düz ya da hafif eğimli gri cam paneller. Uçlarda beyaz çerçeveli yarım daire (beşik) cam alınlıklar. | 002, 016, 027 |
| (b) Kuzey sıra (1. avlu kuzey kanadı + selamlık) | Tek uzun örtü. Doğu ucunda yarım daire cam alınlık; kuzeyde dışa taşan, kahverengi konsol kirişli saçak. | 002, 015, 051 |
| (c) Güney depolar | Alçak cam şeritler. | IJEG 2024 ortofotosu, 027, 093 |
| (d) Cümle kapısı üstü | Panjurlu beyaz kutu ve kahverengi saçak. | 072 |
| (e) Ara blokun güneyi | Küçük bir cam örtü. | IJEG 2024 ortofotosu |
| — | Cami, kubbe, minare ve avlular açık. | |

Yükseklikleri: harem çatısı ≈+12,5…+13,0, kuzey sıra ≈+8…+9,5, güney depolar ≈+4…+6. Hepsi **tahmin**; ölçülü çizim yok.

- **F034** — Harem/selamlık içinde sütunlu-kemerli salon (3 Ara 2025): sütun başlıkları, sivri kemerler, kara-beyaz dama desenli taş lambri; ÜSTTE ÇELİK TAŞIYICILI… (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/034_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-02-50-1792330444.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.02.50_1792330444.jpg
- **F082** — Birinci avlu çevresindeki uzun depo/muhafız odası içi (24 Eyl 2022): taş duvarlar, ÜSTTE EĞRİ LAMİNE AHŞAP KİRİŞLİ CAM KORUMA ÇATISI; siyah sergi pano… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/082_avlu1_primo-cortile-sala-della-guardia.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_primo_cortile,_sala_della_guardia.jpg
- **F072** — Ana taçkapı tam cepheden (24 Eyl 2022): dikdörtgen çerçeve, iki yanda nişli ve sütunçeli payeler, rumi/kitabe bordürlü sivri kemer, mukarnaslı kavsara… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/072_tackapi_ingresso-principale-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_ingresso_principale_01.jpg
- **F037** — Güneydoğu seyir tepesinden (3 Ara 2025, hafif kar): tüm saray, camlı koruma çatıları yerinde; arkada kasaba ve Ağrı Dağı. (Serdar Eken, 2025-12-03, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/037_yeni_Ishak-Pasa-Sarayi-2025-12-03-13-58-31-1792330414.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2025-12-03_13.58.31_1792330414.jpg

- **F002** — Kuzeydoğudan, kale sırtından yüksek eğik bakış (25 Tem 2011): kuzey cephe tam boy (altta koyu taştan yüksek, eğimli beden duvarı, üstte selamlık pence… (Martin Cígler, 2011-07-25, CC BY-SA 3.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/002_hava_Letecky-pohled-na-Ishak-Pasha-Sarayi-panoramio.jpg`  
  https://commons.wikimedia.org/wiki/File:"Letecký_pohled"_na_Ishak_Pasha_Sarayi_-_panoramio.jpg
- **F027** — Güneydoğu seyir tepesinden kuzeybatıya (24 Eyl 2022): doğu cephe ve ana taçkapı (mukarnaslı niş, demir parmaklıklı kapı, önünde insanlar = ölçek), bir… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/027_genel_veduta-esterna-04.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_palazzo_di_ishak_pasha,_1685-1784,_veduta_esterna_04.jpg
- **F041** — Karlı, güneydoğudan yüksekten (metadata tarihi 5 Haz 2026, ama karlı: tarih şüpheli): taçkapı, avlular, kubbe, minare, çatı kütleleri; arkada Ağrı Dağ… (Mushat29, 2026-06-05, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/041_yeni_Ishak-Pasa-Sarayi-2026-06-05-01-01-03-1793977632.jpg`  
  https://commons.wikimedia.org/wiki/File:İshak_Paşa_Sarayı_2026-06-05_01.01.03_1793977632.jpg
- **C_ijeg_orto** — IJEG 2024 ortofotosu (özgün: 3b/makaleler/ijeg2024_gorseller/p05_x57.png, sağdaki c paneli, 2× büyütüldü); kuzey yaklaşık yukarıda — koruma çatısı kap… (Özdemir, Çallı, Kartal, 2024, CC BY-SA 4.0 (IJEG 2024))  
  `C:/agrioyun/araclar/onbellek/saray/tarif/ijeg2024_ortofoto_c_paneli_x2.png`  
  https://dergipark.org.tr/en/download/article-file/4373603

**Restorasyonla değişen öğeler:**

| Öğe | Değişiklik | Model |
|---|---|---|
| Kubbe kaplaması | 2006–2011 arasında yenilendi | bugünkü pembe-kırmızı |
| Minare petek ve külahı | 1993'ten sonra tamamlandı | bugünkü oranlar |
| Cümle kapısı açıklığı | basık kemerin içine daha dar, yuvarlak kemerli bir açıklık oturtuldu | bugünkü dar açıklık |
| Eski Bayezid Camii | şerefesine dolu korkuluk eklendi, kubbesi kurşunla kaplandı | bugünkü hâl |
| Cepheler | yer yer onarım taşı | açık krem onarım taşı ile eski lekeli taşın karışımı |

**Önerilen dönem:** "Bugünkü restore hâl", koruma çatıları da dahil. Çatılar ayrı bir düğüm grubunda (`koruma_catisi_*`) durur ve bir seçenekle kapatılabilir. Akok 1957 hâli ya da üst katların restitüsyonu bu tariften üretilebilir, ama ayrı bir karardır (§10).

---

## 8. Çevre yapılar (sahnenin parçası; arazi ve çevre paketleri)

| Yapı | Konum | Bilinen | Durum |
|---|---|---|---|
| **Eski Bayezid Camii** | Girişten 251 m, az. 61°; kale sırtının güney eteğinde, terasta; DSM ≈1.942–1.952 m | Çetin: dıştan 15,30 × 15,30 m; sekizgen kasnaklı tek kubbe, 4 tromp, beşgen mihrap; kuzeyde beş gözlü son cemaat yeri izleri; eyvan tipi taçkapı. Minare KB köşede; kare kaidesi 2,5 m dışa taşıyor, gövdesi silindirik, petekli, konik taş külahlı. Taşlar kahverengi, kırmızı, sarı ve beyaz. Bugün kurşun kaplı kaburgalı kubbe ve dolu taş şerefe korkuluğu var (020). | Ölçü **celiskili**: OSM 18,2 × 13,2 (kaba; kuzeydeki kalıntıları içeriyor olabilir). Tarih **celiskili**: Çetin Osmanlı dönemi yapısı diyor; Bini'nin dosya adı "20. yüzyıl camii". |
| **Doğubayazıt Kalesi** (Eski Bayezid) | Girişten 298 m, az. 64° (OSM düğümü 1502162942, yaklaşık); kaya tepesi ≈2.053 m | Dikey sütunlu kayalığın üstünde kırmızımsı taş sur duvarları ve yuvarlak burçlar (123, 126, 129). Kalenin batı yamacında Urartu kaya mezarları var (Texier 1830; WIT). | Surların planı yok; OSM'de yalnız uçurum çizgisi (way 1552243800) var. Urartu kökeni **doğrulanmadı**. |
| **Ahmed-i Hânî türbesi** | Girişten 427 m, az. 89°; vadide kavaklar arasında; DSM ≈1.954–1.958 m | Kubbeli, modern bir yapı topluluğu (125, 128); içte taş kaplı sanduka bölmesi (127). OSM way 361317175 (≈21 × 18 m), çevre duvarı way 1552243799. | Bugünkü yapının 1990'da yapıldığı söyleniyor (**doğrulanmadı**). |
| Eski Doğubeyazıt harabeleri | Sarayın B-GB'si, 30–85 m aşağıda | OSM way 95822701 | tahmin |
| Saray mezarlığı ve kurşun kubbeli küçük yapı | Güney cephesinin önünde; girişin ≈70 m GB'si (Çetin) | 025, 028, 052, 059 | ölçü yok |
| Otopark, büfe, istinat duvarları | Güney-güneydoğu | OSM 1552243786, 1552246176–80 | modern |

Çevre yapıların poligonları yerel çerçevede `saray-tarif.json` → `cevre` içinde.

- **F124** — Kale sırtı daha yakın (24 Eyl 2022): Eski Bayezid Camii (kare gövde, kurşun kubbe, minare), üstte yuvarlak kuleli kale duvarı, kayalık. (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/124_cevre_resti-di-una-fortezza-urartea-e-moschea-del-xx-secolo-02-0.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_resti_di_una_fortezza_urartea_e_moschea_del_xx_secolo_02,0.jpg
- **F020** — Eski Bayezid Camii yanından (kamera 39,5214 K 44,1325 D, 27 Nis 2010): ön planda Eski Bayezid Camii'nin kurşun kaplı kaburgalı kubbesi ve taş minaresi… (Brian Dell, 2010-04-27, Public domain)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/020_dogu_area-3.jpg`  
  https://commons.wikimedia.org/wiki/File:Ishak_Pasha_Palace_area_3.JPG
- **F021** — Eski Bayezid Camii'nin kale duvarı üzerinden batıya (2010): sağda caminin kare gövdesi, sekizgen kasnak, kurşun kubbe, kısa minare; basamaklı taş duva… (Brian Dell Bdell555, 2010-04-27, Public domain)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/021_dogu_area-1.jpg`  
  https://commons.wikimedia.org/wiki/File:Ishak_Pasha_Palace_area_1.JPG
- **A_v2017_eski_bayezid_camii** — Eski Bayezid Camii — dosya adından ve Commons başlığından; bu kayda tek tek bakılmadı (Volcanicaaa, 2017-01-25, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/ayrinti/foto/v2017_eski_bayezid_camii.jpg`  
  https://commons.wikimedia.org/wiki/File:Eski_Bayezid_Camii.jpg

- **F123** — Saray tarafından doğu-kuzeydoğuya, kale sırtı (24 Eyl 2022): kayalık sırtın eteğinde kurşun kubbeli Eski Bayezid Camii ve minaresi, kaya üstünde kırmı… (Francesco Bini, 2022-09-24, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/123_cevre_resti-di-una-fortezza-urartea-e-moschea-del-xx-secolo-01.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt,_resti_di_una_fortezza_urartea_e_moschea_del_xx_secolo_01.jpg
- **F126** — Kale duvarları ve yuvarlak burçlar kayalık üzerinde (17 Eyl 2012), altta basamaklı yol. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/126_cevre_Dogubeyazit-Castle-4951-17092012.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubeyazit_Castle_4951_17092012.jpg
- **F129** — Kale burçları ve kaya yüzeyi aşağıdan (14 Haz 2021). (Eylem ÇEKİM, 2021-06-14, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/129_cevre_Dogubeyazit-kalesi.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubeyazıt_kalesi.jpg
- **F064** — 2001 slaytı, kuzeydoğudaki kale sırtından güneybatıya: sol üstte saray sırtta (kuzey ve doğu cepheler), önde Eski Bayezid Camii'nin taş minaresi (koni… (Dosseman, 2001, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/064_kuzey_view-from-northeast-in-2001-072.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_northeast_in_2001_072.jpg

- **F125** — Doğudaki tepeden (kamera 39,5220 K 44,1333 D, 19 Eyl 2012) güneybatıya: sivri kayalık kale burnu, eteğinde Eski Bayezid Camii, sağ altta kavaklar aras… (Dosseman, 2012-09-19, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/125_cevre_Hill-east-of-View-of-castle-and-mosque-and-turbe-in-2012-532.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Hill_east_of_Ishak_Pasha_Palace_View_of_castle_and_mosque_and_türbe_in_2012_5325.jpg
- **F128** — 2001 slaytı, yukarıdan: vadide Ahmed-i Hânî türbesi (kubbeli), kavaklar, mezarlık, yol; arkada kil tepeler. (Dosseman, 2001, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/128_cevre_Ahmedi-Hani-Turbesi-and-picknick-spot-2001-073.jpg`  
  https://commons.wikimedia.org/wiki/File:DoğubayazıtAhmedi_Hani_Türbesi_and_picknick_spot_2001_073.jpg
- **F127** — Ahmed-i Hânî türbesi içi (17 Eyl 2012): taş kaplı sanduka bölmesi, beton tavan, bilgi levhası. (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/127_cevre_Ahmed-iHani-Turbesi-in-2012-4988.jpg`  
  https://commons.wikimedia.org/wiki/File:DoğubayazıtAhmed-iHani_Türbesi_in_2012_4988.jpg
- **F006** — Doğudaki vadiden yüksekten (kamera 39,5190 K 44,1435 D, 17 Eyl 2012) batıya: saray sırt üstünde, doğu cephe ve kıvrılan yol; sağda kale sırtının sivri… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/006_hava_uphill-in-valley-E-of-Ishak-Pasha-in-2012-5011.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_uphill_in_valley_E_of_Ishak_Pasha_in_2012_5011.jpg

- **F006** — Doğudaki vadiden yüksekten (kamera 39,5190 K 44,1435 D, 17 Eyl 2012) batıya: saray sırt üstünde, doğu cephe ve kıvrılan yol; sağda kale sırtının sivri… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/006_hava_uphill-in-valley-E-of-Ishak-Pasha-in-2012-5011.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_uphill_in_valley_E_of_Ishak_Pasha_in_2012_5011.jpg
- **F052** — Güneybatıdan (kamera 39,5176 K 44,1266 D, 17 Eyl 2012) kuzeydoğuya: uzakta saray, arkada kale sırtının dikey kaya dizisi, ön planda mezarlık taşları v… (Dosseman, 2012-09-17, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/052_guney_view-from-south-in-2012-5086.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_south_in_2012_5086.jpg
- **F070** — 1998 slaytı, batıdaki vadiden yukarı (doğuya): sağ üstte saray sırtın ucunda (batı cephe ve teras duvarı), solda kale sırtının kayalıkları, önde koyu … (Dosseman, 1998, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/070_bati_view-from-west-in-1998-121.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Ishak_Pasha_Palace_view_from_west_in_1998_121.jpg
- **F001** — Doğudaki yüksek tepeden batıya geniş manzara (2001 slaytı): ön planda tepe sırtı, ortada uzakta saray küçük, sağda kale sırtının dik kaya burnu, arkad… (Dosseman, 2001, CC BY-SA 4.0)  
  `C:/agrioyun/araclar/onbellek/saray/foto/ham/001_hava_Hill-east-of-View-of-palace-in-2001-003.jpg`  
  https://commons.wikimedia.org/wiki/File:Doğubayazıt_Hill_east_of_Ishak_Pasha_Palace_View_of_palace_in_2001_003.jpg

---

## 9. Birebirlik: dürüst değerlendirme

**Yüksek doğrulukla yapılabilecekler** (±0,5–1,5 m ya da ±%2–3):

- Sarayın tabanı, bölümlerin yerleşimi ve avluların konumu. Plan, OSM ile 1,45 m RMS içinde; dört ayrı 1/25 levhayla %2 içinde tutarlı.
- Arazideki yeri ve yönü.
- 1/25 levhası olan öğelerin plan ve cephe oranları:
  - cümle kapısı,
  - harem, selamlık ve orta taçkapıları,
  - türbe, mutfak ve fener, merasim salonu,
  - cami kesiti ve kubbe çapı.
- Malzeme dağılımı ve renk tonları. Fotoğraflar 1986'dan 2026'ya kadar uzanıyor.

**Orta doğrulukla yapılabilecekler** (±%5–10):

- Minare yüksekliği, kubbe tepe kotu, korniş ve kat kotları, set duvarı yükseklikleri.
- Hepsi 1/100 levhadan ve fotoğraf oranından geliyor. İki yöntem birbirini tutuyor, ama ikisi de ölçü değil.

**Tahmin kalacaklar:**

- Koruma çatısının ölçüleri.
- Taçkapı üstündeki köşk, batı çıkması ve kasnak ayrıntısı.
- Harap bölümlerin bugünkü duvar yükseklikleri.
- Pencere sayıları ve aralıkları. Levhalardan sayılabilir, ama henüz sayılmadı.
- İç mekânlar.
- Bezeme desenleri: biçim olarak benzeyecek, ama motif motif birebir olmayacak.

**Çözülmemiş çelişkiler:**

| Konu | Değerler | Etkisi |
|---|---|---|
| Toplam uzunluk | 115 / 123,25 / 124,6 m | Fark %7. Model plan geometrisini kullanıyor; metindeki 115 m büyük olasılıkla yuvarlanmış bir değer. |
| Cümle kapısı yüksekliği | 10,7 / 11,8 m | |
| Harim zemininin kotu | bilinmiyor | |
| Harem kornişi | +11,1 … +12,2 | |
| Kubbecik sayısı | 3 kabul edildi | çıkarım |

**Özet:** Saraya dışarıdan bakan bir oyuncu için silüet, oran, yerleşim, renk ve ana bezeme "birebir" denebilecek düzeyde olabilir. Bunun için §11.6'daki fotoğraf karşılaştırması yapılmalı ve sapmalar düzeltilmeli. Mimari rölöve düzeyinde birebir için ölçekli ve modern bir veri gerekiyor (§10, 1. ve 6. sorular).

---

## 10. Kullanıcıya sorular

1. **Akok 1961 rölövesi.** Türk Arkeoloji Dergisi X/2'nin basılı ya da taranmış tam nüshasına (metin s.30–48 ve Lev. XXXIV–XXXVIII: vaziyet planı, kat planları, restitüsyon) bir kütüphane ya da tanıdık aracılığıyla ulaşma imkânın var mı? Aynı soru Bingöl'ün kitabı (1998/2008) ve Gündoğdu 1991 için de geçerli. Bunlar minare yüksekliği ile kat yüksekliklerini kesinleştirebilir.
2. **Kendi fotoğrafların.** Saraydan kendi çektiğin fotoğraflar var mı? Özellikle şunlar işe yarar:
   - güney ve batı cephelerinin tam karşıdan çekimi,
   - taçkapının önünde boyu bilinen biri varken çekilmiş kare,
   - avlu içleri,
   - çatıların yüksekten görünümü.
   Fotoğraflar telefonla çekildiyse konum bilgisi (EXIF) silinmemiş olarak lazım.
3. **Yerinde ölçü.** Saraya gidebilecek biri var mı? Lazer metreyle 5–6 ölçü almak toplam uzunluk ve yükseklik çelişkilerini kapatır: kapı yüzünden harem batı duvarına uzunluk, taçkapı yüksekliği, harem korniş yüksekliği, avlu ölçüleri.
4. **2009 koruma çatısı gösterilsin mi?** Bugünkü hâlde çatılar yerinde. Seçenekler:
   - (a) Bugünkü gibi, çatılı (öneri).
   - (b) Çatısız "özgün" görünüm.
   - (c) İkisi de olsun; oyunda ayar ya da hikâyeye bağlı.
5. **Hangi dönem?** Bugünkü restore hâl mi (öneri)? Yoksa Akok'un 1957 hâli ya da üst katları ve köşkleri tamamlanmış bir restitüsyon mu?
6. **IJEG 2024 yazarları.** Iğdır Üniversitesi'nden Özdemir, Çallı ve Kartal sarayın tamamını İHA ile ölçmüş; 1,94 cm/px ortofoto ve dokulu model üretmişler, ama yayımlamamışlar. Onlara senin adınla yazılsın mı? Bu iletişimi senin yapman gerekir.
7. **İç mekânlar.** İlk sürümde yalnız avlular ve dış mı olsun (öneri)? Yoksa merasim salonu gibi bir iç mekân da gezilebilsin mi?
8. **Üçgen bütçesi.** MIMARI'deki saray v0 bütçesi 20 bin üçgen. Bu tarifteki v1 için LOD0'da ≈100–110 bin (sınır 150 bin), LOD1'de ≤15 bin öneriliyor (§11.3). Onaylıyor musun?
9. **Toplam uzunluk.** Plan geometrisi (123,25 m) mı kullanılsın (öneri)? Yoksa metindeki 115 m'ye küçültülsün mü? Küçültmek 1/25 levhalarla %7 çelişir.

---

## 11. Modelleme planı (Blender betiği, GitHub Actions)

### 11.1 İlkeler

- **Betik:** `blender/saray.py` (P7'nin v0 betiğinin yerine v1). Bütün sayıları `belgeler/saray/saray-tarif.json`'dan okur; koda sayı gömülmez.
- **Çalışma yeri:** GitHub Actions `saray.yml` (`workflow_dispatch`, Blender 5.2.5). Kullanıcının bilgisayarında Blender çalıştırılmaz.
- **Süre:** MIMARI'de saray için 15 dk sınır var. Mukarnas pişirmesi uzun sürerse bezeme atlası ayrı bir işte üretilir ve önbelleğe alınır.
- **Çıktılar:** `saray.glb` (LOD0), `saray-uzak.glb` (LOD1), `saray.bilgi.json` (üçgen ve malzeme sayıları, carp listesi, ölçü denetimi sonucu), `inspect.md`.
- **Sıkıştırma:** `araclar/model/sikistir.ts` (meshopt; KTX2/WebP).
- **Yönetim:** Her bileşen bir Blender koleksiyonu, `id`'si düğüm adı olur. Böylece ölçü denetimi ve doğrulama bileşen bileşen yapılabilir.

### 11.2 Bileşen sırası

1. **Çerçeve:** Birim metre; Z yukarı. Kökende boş bir `saray_koken` nesnesi. `saray-tarif.json` okunur ve şema denetlenir (zorunlu alanlar, poligon yönleri).
2. **Zemin ve kütle tabanı:**
   - avlu zeminleri (`avlu_1` z −0,65, `avlu_2` z 0), geçit tabanları (eğimli), harem bahçesi (eğimli yüzey);
   - kuzey set duvarı ve bahçe istinat duvarları, alt kotlara kadar (§2.4);
   - araziye gömülen bir kaide. DEM'in kaba kısmını örter; dış zeminin ≥2 m altına iner.
3. **Dış duvarlar ve kanat kütleleri:** `dis_kutle` poligonu ve bölüm poligonları, §4'teki korniş kotlarına göre yükseltilir.
   - Pencere ve kapı oyukları, modüler çerçevelerle eklenir. Sayılar Akok Lev. LVI–LVIII'den sayılıp `saray-tarif.json`'a `parametreler.pencereler` olarak yazılır.
   - Bu sayım ilk iş olarak yapılmalı; sonuç PR'da `durum: tahmin` olarak işaretlenir.
4. **Avlu cepheleri:** Kör kemerler, revak, harap bölümlerin kırık üst kenarları (yordamsal kırık profil).
5. **Taçkapılar:** Cümle kapısı (§4.2), orta kapı (§4.4), selamlık (§4.6), harem (§4.10).
   - Önce kütle ve kemerler, sonra mukarnas üretici, sonra sütunçeler ve silmeler.
   - Bezeme atlası ayrı bir yüksek çözünürlüklü sahnede pişirilir.
6. **Cami:** Blok ve avlu cephesi → mihrap çıkıntısı → dam terası → kasnak → kubbe (§4.7 profili) → 3 kubbecik → 2 kuzey kulesi → mazgallı korkuluk → kademeli saçak.
7. **Minare:** §4.8 çizelgesi; gövdede şerit UV'si. Şerefe korkuluğu kemerli delikli, altlık mukarnaslı.
8. **Türbe ve sandukalar:** Ayrıca avlu menfezleri.
9. **Harem öğeleri:** Mutfak damı ve feneri, batı çıkması ve merdiveni, taçkapı merdiveni (3 yarım daire basamak).
10. **Konsollar:** Selamlık kuzeyinde 4 × 3.
11. **Koruma çatıları** (`koruma_catisi_*`): Ayrı koleksiyon; düğüm adı `koruma_catisi`. Oyunda gizlenebilir.
12. **Malzemeler ve UV:** Dünya ölçekli UV (1 m = sabit doku ölçeği). Taş sıraları yatay hizalanır. İkinci UV setinde leke ve liken maskesi.
13. **Çarpışma kutuları:** `carp_*` (§11.5).
14. **LOD1:** Ayrı sahnede, aynı tariften sadeleştirilerek üretilir (aşağıya bakın). Otomatik decimate yalnız son çare.
15. **Denetim ve dışa aktarım:** Ölçü denetimi (§11.6 A) → glTF dışa aktarımı (+Y yukarı) → `bilgi.json`.

### 11.3 Üçgen bütçesi

| Grup | LOD0 | LOD1 |
|---|---|---|
| Dış ve avlu duvarları, set ve istinat, pencere oyukları | 22 bin | 4,0 bin |
| Cümle kapısı (mukarnas, 10 sütunçe, bordür çerçevesi) | 14 bin | 0,6 bin |
| Harem, selamlık ve orta taçkapıları | 12 bin | 0,6 bin |
| Cami: blok, kasnak, kubbe, 3 kubbecik, 2 kule, korkuluk, mihrap | 14 bin | 2,5 bin |
| Minare | 7 bin | 0,8 bin |
| Türbe ve sandukalar | 5 bin | 0,3 bin |
| Fener, batı çıkması, konsollar, menfezler | 3 bin | 0,3 bin |
| Harap duvarlar (güney depolar, 1. avlu güney kanadı) | 8 bin | 1,5 bin |
| Koruma çatıları (çerçeve, cam, kiriş) | 14 bin | 2,0 bin |
| Parmaklıklar (alfa kartlar) | 2 bin | — |
| Zeminler (avlular, geçitler, bahçe) | 2 bin | 0,4 bin |
| **Toplam** | **≈103 bin (sınır 150 bin)** | **≈13 bin (sınır 15 bin)** |

**Gerekçe:**

- **Üçgen tavanları:** MIMARI §9'a göre kare başına düşük kademede ≤300 bin, orta kademede ≤750 bin üçgen.
  - Oyuncu saraydayken görüş alanındaki ana nesne saraydır. LOD0 + oyuncu (≈16 bin) + yakın arazi, düşük kademenin yarısını aşmaz.
  - Gölge geçişi üçgenleri bir kez daha sayar. Bu yüzden LOD0 ≈100 bin'de tutuldu; 150 bin sınırı yalnız orta ve yüksek kademe için.
- **Ayrıntı nereye gider:** Bezemenin büyük kısmı normal haritasında. Geometri yalnız silüeti ve gölgeyi belirleyen derinliklerde (niş, mukarnas, kemer, korniş).
- **Çizim çağrısı:** Her LOD'da ≤8 malzeme, yani ≤8 çizim çağrısı. Gölgelerle ≤16.
- **Doku belleği:** Saray için ≤30 MB GPU (MIMARI §9).
  - 6–7 döşenebilir CC0 set: albedo 1k + normal 512 + ARM 512 (KTX2).
  - Bir 2k bezeme atlası (normal + AO).
  - Toplam ≈25–29 MB.
- **LOD geçişi:** LOD0 < 250 m. LOD1 250 m – sis sınırı. Saray kasabadan (5,3 km) ve Ağrı Dağı eteğinden görünür; uzakta yalnız silüet ve renk önemli olduğu için LOD1 ≤15 bin yeter.
- **İsteğe bağlı LOD2** (>3 km, ≤2 bin üçgen veya impostor): Ölçümde gerek çıkarsa eklenir.
- **LOD1'in içeriği:**
  - Kütleler, taçkapılar düz yüzey + pişirilmiş doku olarak.
  - Kubbe 24 × 8 parça, minare 12 kenarlı (şerefe ve külah dahil).
  - Çatılar tek levha.
  - Pencereler yalnız dokuda.
- **Yükleme sırası:** `saray-uzak.glb` önce iner (küçük). `saray.glb` oyuncu ≈600 m'ye girince yüklenir.

### 11.4 Malzeme ve doku eşlemesi

- **Dokular:** §5'teki tabloda (Poly Haven ve ambientCG, CC0). İndirme betikte yapılır; ham dokular depoya girmez, yalnız sıkıştırılmış GLB girer.
- **Malzeme yuvaları** (LOD0, ≤8):
  1. taş-krem (leke maskesi ikinci UV'de)
  2. taş-kırmızı/okr (kubbe, külahlar, kubbecik)
  3. minare (şerit maskeli)
  4. taş-koyu (set + bazalt)
  5. bezeme atlası (taçkapılar, türbe, pencere çerçeveleri)
  6. zemin
  7. cam
  8. ahşap/metal (çatı kirişleri, parmaklıklar)
- **Renk:** §5'teki önerilen albedo değerleri. Döşenebilir dokular bu tona boyanır (hue/value), böylece kaynak dokunun kendi rengi baskın olmaz.
- **Doku boyutları:** MIMARI §8.1'e göre normal 512, öteki haritalar 1024. Bezeme atlası için 2048 istisnası `butce.json`'a yazılmalı.

### 11.5 Çarpışma kutuları (`carp_*`, toplam ≤50)

Kutular yerel çerçevede tanımlı: merkez (x, y, z), yarım boyut, z ekseni etrafında dönüş (yerel x'ten saat yönü tersine, derece). Blender'da bunlar `carp_` adlı küp nesneler olarak kurulur. GLB'de çizilmez; `fizik.yapiEkle`'ye kutu olarak verilir.

v1'de odalar kapalı. Yürünebilir alanlar: dış meydan (arazi), cümle kapısı geçidi, 1. avlu, orta geçit, 2. avlu. Harem basamakları üç kutuyla basamaklandı. Geçit tabanları gerçekte eğimli: +0,22 → −0,42 ve −0,65 → 0. Kutu yerine üçgen rampa (`ucgenler`) de kullanılabilir.

| id | merkez x, y, z | yarım boyut | dönüş (°) | not |
|---|---|---|---|---|
| `carp_tackapi_kuzey` | -2.98, 3.58, -5.55 | 2.98 × 1.68 × 16.45 | 0.0 |  |
| `carp_tackapi_guney` | -2.98, -3.58, -5.55 | 2.98 × 1.68 × 16.45 | 0.0 |  |
| `carp_dogu_kuzey_duvar` | -4.27, 17.66, -7.4 | 1.69 × 12.41 × 14.6 | 0.0 |  |
| `carp_dogu_guney_kanat` | -3.54, -13.05, -7.5 | 2.42 × 7.8 × 14.5 | 0.0 |  |
| `carp_avlu1_guney` | -20.0, -16.98, -7.5 | 14.04 × 3.88 × 14.5 | 0.0 |  |
| `carp_avlu1_kuzey` | -20.0, 21.52, -7.65 | 14.04 × 7.75 × 14.35 | 0.0 |  |
| `carp_avlu1_kd_yapi` | -11.12, 12.28, -7.65 | 5.16 × 1.49 × 14.35 | 0.0 | kademeli yapı tahmin; gezilebilir yapılırsa kaldır |
| `carp_ara_blok_kuzey` | -40.13, 16.23, -5.65 | 6.09 × 13.04 × 16.35 | 0.0 |  |
| `carp_ara_blok_guney` | -40.13, -10.63, -5.65 | 6.09 × 11.42 × 16.35 | 0.0 |  |
| `carp_selamlik_cami` | -63.38, 18.88, -4.55 | 17.15 × 10.39 × 17.45 | 0.0 |  |
| `carp_cami_kb` | -81.26, 24.87, -4.55 | 0.73 × 4.4 × 17.45 | 0.0 |  |
| `carp_guney_depolar_kuzey` | -64.04, -16.98, -7.25 | 17.81 × 5.07 × 14.75 | 0.0 |  |
| `carp_guney_depolar_bati` | -74.77, -30.63, -7.25 | 7.08 × 8.58 × 14.75 | 0.0 |  |
| `carp_guney_capraz_duvar` | -50.32, -29.15, -7.25 | 20.04 × 1.0 × 14.75 | 27.25 | yerel x ekseninden saat yönü tersine döndürülmüş, kalınlık 2 m, dış yüze yaslı |
| `carp_harem` | -101.89, 1.92, -5.25 | 21.36 × 18.54 × 16.75 | 0.0 | harem kapalı (v1); harem gezilebilir yapılırsa odalara bölünmeli |
| `carp_harem_basamak_1` | -79.73, -3.18, -0.32 | 0.8 × 1.6 × 0.69 | 0.0 |  |
| `carp_harem_basamak_2` | -80.0, -3.18, -0.14 | 0.54 × 1.07 × 0.86 | 0.0 |  |
| `carp_harem_basamak_3` | -80.26, -3.18, 0.05 | 0.27 × 0.53 × 1.05 | 0.0 |  |
| `carp_turbe` | -71.46, 6.82, 3.0 | 1.55 × 1.55 × 5.0 | 0.0 |  |
| `carp_sanduka_1` | -74.44, 3.97, 0.45 | 0.8 × 0.79 × 1.45 | 0.0 |  |
| `carp_sanduka_2` | -77.75, 3.97, 0.45 | 0.8 × 0.79 × 1.45 | 0.0 |  |
| `carp_mihrap` | -76.1, 7.34, 2.5 | 1.2 × 1.14 × 4.5 | 0.0 |  |
| `carp_bahce_duvari_1` | -102.98, -39.2, -11.0 | 21.63 × 0.5 × 11.0 | -179.28 | bahçe istinat duvarı; üst z=0 (tahmin) |
| `carp_bahce_duvari_2` | -139.41, -8.88, -11.0 | 34.71 × 0.5 × 11.0 | 116.56 | bahçe istinat duvarı; üst z=0 (tahmin) |
| `carp_bahce_duvari_3` | -152.78, 25.03, -11.0 | 4.33 × 0.5 × 11.0 | 59.88 | bahçe istinat duvarı; üst z=0 (tahmin) |
| `carp_bahce_duvari_4` | -116.43, 28.48, -11.0 | 34.94 × 0.5 × 11.0 | 0.22 | bahçe istinat duvarı; üst z=0 (tahmin) |
| `carp_zemin_avlu1` | -20.0, 0.33, -1.65 | 14.04 × 13.44 × 1.0 | 0.0 | üst yüz 1. avlu döşemesi |
| `carp_zemin_avlu2` | -63.38, -1.72, -1.0 | 17.15 × 10.2 × 1.0 | 0.0 | üst yüz 2. avlu döşemesi (datum) |
| `carp_zemin_gecit1` | -2.68, 0.0, -1.1 | 3.28 × 1.9 × 1.0 | 0.0 | gerçekte +0,22 → -0,42 eğimli; istenirse üçgen rampa |
| `carp_zemin_gecit2` | -40.13, 1.99, -1.3 | 6.09 × 1.2 × 1.0 | 0.0 | gerçekte -0,65 → 0 basamaklı; istenirse üçgen rampa |

### 11.6 Doğrulama yöntemi

**A. Ölçü denetimi** (betik içinde, otomatik; sonuç `saray.bilgi.json` → `denetim`):

| Denetim | Ölçüt | Hata payı |
|---|---|---|
| Taban | `dis_kutle` sınır kutusu: x −123,25…0, y −39,21…30,07; doğu cephe 50,13 | ±0,10 m |
| Plandan gelen her bileşen | üretilen örgünün izdüşümü, tarifteki poligona Hausdorff uzaklığı olarak | ≤0,15 m |
| Yükseklikler | `yukseklikler` alanındaki her değer | ±0,05 m |
| Anahtar kotlar | minare külah ucu 36,0, alem 37,6, kubbe tepesi 23,0, türbe 8,0, fener 18,6, harem korniş 11,5 | — |
| Yön ve konum | 4 kontrol noktası (KD köşe, harem KB, minare, türbe) dışa aktarılan GLB'den okunur, §2.2 formülüyle UTM'ye çevrilir, aşağıdaki çizelgeyle karşılaştırılır | ±0,10 m |
| Bütçe | üçgen, malzeme ve çizim çağrısı sayısı; `carp_*` ≤50 ve adları; GLB boyutu (MIMARI §8.5) | — |

**B. Fotoğrafla yan yana karşılaştırma** (GitHub Actions; MIMARI'deki "kontrol tarayıcıda yapılır" ilkesine uygun olarak three.js ile başsız Chromium'da render):

1. **Kare seçimi.** Kamera konumu GPS'ten ya da güçlü geometriden kestirilebilen kareler seçilir:
   - EXIF GPS'li: 016 (48 mm), 017 (26 mm), 018 (210 mm), 110 (195 mm), 053, 058, 059.
   - GPS'siz ama güçlü geometrili: 027 (genel), 072 (taçkapı, neredeyse ortografik), 002 (çatı düzeni), 105 (cami avlu cephesi), 113 (türbe).
   - Fotoğraflar depoya girmez. İş akışı gerekli kareleri Commons'tan URL ile indirir; çıktıları yalnız gizli ve kısa ömürlü artifact olarak saklar.
2. **İç parametreler.** EXIF'teki odak uzaklığı ve sensör boyu kullanılır (Dosseman kareleri Nikon D4, tam kare 36 × 23,9 mm): fx = f / sensör_genişliği × görüntü_genişliği. Commons küçük boyutlarında görüntü genişliği 1.920 px'tir. EXIF yoksa fx de çözülür (≥6 nokta gerekir).
3. **Dış parametreler (kamera konumu ve yönü):**
   - **Başlangıç değeri:** GPS'ten yerel (x, y). Yükseklik = GLO-30 DSM + 1,6 m. Çizelge aşağıda; GPS ±5–10 m.
   - **İşaretleme:** Fotoğrafta kontrol noktalarının 2B konumları işaretlenir (çizelge aşağıda; ilk kez elle, `dogrulama/saray/isaretler.json`).
   - **Çözüm:** OpenCV `solvePnP` (ITERATIVE, başlangıç tahminiyle) ve ardından Levenberg-Marquardt inceltmesi.
   - **Döngüsellikten kaçınma:** Poz **yalnız xy'si ve z'si iyi bilinen noktalarla** çözülür: plan köşelerinin zemin hizası, giriş eşiği, türbe tepesi (dogrulandi). Sonra minare, kubbe ve korniş gibi `tahmin` yüksekliklerin yeniden izdüşüm artıkları **ölçülür**. Böylece fotoğraf, tahmin edilen yükseklikleri bağımsız olarak sınamış olur.
   - **GPS'siz karelerde:** Kamera kestirimi yalnız işaretlerden yapılır (≥6–8 nokta). Ufuk çizgisi ve dikey kaçış noktası başlangıç değerini iyileştirir.
4. **Render:** Aynı kamera, aynı çözünürlük. Üç geçiş alınır: (i) düz gölgeli renkli görüntü, (ii) kenar geçişi (yüzey normali süreksizliği), (iii) siluet maskesi (bina = 1, gök = 0).
5. **Karşılaştırma çıktıları** (her kare için bir PNG):
   - yan yana görüntü;
   - %50 bindirme;
   - fotoğrafın Canny kenarları ile render kenarlarının renkli bindirmesi;
   - kontrol noktası artık okları.
6. **Sayısal ölçütler:**
   - Kontrol noktası artığı: px'ten o derinlikteki metreye çevrilir. Kabul: dogrulandi noktalarda ≤0,5 m, tahmin noktalarda ≤1,5 m.
   - Göğe karşı çekilmiş tele karelerde (018, 110, 107, 033) siluet IoU ≥0,92. Gök maskesi renk eşiğiyle çıkarılır.
   - Kenar uyumu: Chamfer uzaklığının ortancası ≤3 px (1.920 px genişlikte).
   - Bu sınırları aşan her sapma için `saray-tarif.json` güncellenir: değer, kaynak ("foto F### PnP") ve durum yazılır. Yeniden üretilir.
7. **Göz kontrolü:** Karşılaştırma sayfaları artifact olarak proje sahibine gösterilir. "Birebir mi?" kararını o verir.

Doğrulama kameraları (GPS'ten; z = DSM + 1,6 m, tahmin):

| foto | GPS (K, D) | yerel x, y | DSM zemini (m) | yaklaşık kamera z |
|---|---|---|---|---|
| F006 | 39.519, 44.1435 | 1124.0, 391.3 | — (DSM kırpımı dışında) | — |
| F016 | 39.5198, 44.1312 | 129.9, 19.5 | 1942.4 | 7.9 |
| F017 | 39.5205, 44.1318 | 143.3, 111.8 | 1923.4 | -11.1 |
| F018 | 39.5213, 44.1323 | 144.2, 210.5 | 1948.6 | 14.1 |
| F020 | 39.5214, 44.1325 | 155.0, 227.9 | 1958.0 | 23.5 |
| F052 | 39.5176, 44.1266 | -123.4, -370.3 | 1912.4 | -22.1 |
| F053 | 39.5188, 44.1259 | -234.7, -275.6 | 1878.6 | -55.9 |
| F054 | 39.5157, 44.1257 | -103.2, -594.1 | 1924.6 | -9.9 |
| F055 | 39.5144, 44.1196 | -515.8, -948.8 | — (DSM kırpımı dışında) | — |
| F058 | 39.5201, 44.1253 | -343.0, -167.2 | 1867.3 | -67.2 |
| F059 | 39.5189, 44.1303 | 102.6, -103.9 | 1967.6 | 33.1 |
| F068 | 39.5206, 44.1283 | -133.5, -6.7 | 1924.4 | -10.1 |
| F110 | 39.5196, 44.1302 | 61.6, -37.3 | 1942.0 | 7.5 |
| F125 | 39.522, 44.1333 | 188.7, 317.5 | 2016.2 | 81.7 |

Kontrol noktaları (yerel ve UTM):

| nokta | yerel x, y, z | UTM 38N E, N | durum |
|---|---|---|---|
| giris_esigi_orta | 0.0, 0.0, 0.22 | 425196.74, 4374861.28 | dogrulandi (OSM node; z KVMGM) |
| tackapi_ust_kuzey | 0.0, 5.25, 10.9 | 425199.03, 4374866.0 | tahmin (z) |
| tackapi_ust_guney | 0.0, -5.25, 10.9 | 425194.45, 4374856.56 | tahmin (z) |
| KD_kose_ust | -2.58, 30.07, 7.2 | 425207.53, 4374889.46 | tahmin (z) |
| GD_kose_ust | -1.13, -20.86, 7.0 | 425186.63, 4374843.01 | tahmin (z) |
| minare_kulah_ucu | -81.59, 19.21, 36.0 | 425131.72, 4374914.13 | tahmin (z) |
| minare_alem_ucu | -81.59, 19.21, 37.6 | 425131.72, 4374914.13 | tahmin (z) |
| minare_serefe_ust | -81.59, 19.21, 30.4 | 425131.72, 4374914.13 | tahmin (z) |
| kubbe_tepe | -76.09, 14.24, 23.0 | 425134.5, 4374907.26 | tahmin (z) |
| turbe_kulah_ucu | -71.46, 6.82, 8.0 | 425135.43, 4374898.57 | dogrulandi (z, 1/25) |
| mutfak_feneri_ucu | -100.53, -10.73, 18.6 | 425101.62, 4374895.45 | tahmin (z) |
| harem_KB_kose_ust | -123.25, 20.46, 11.5 | 425094.78, 4374933.42 | celiskili (z) |
| harem_GB_kose_ust | -123.25, -16.62, 11.5 | 425078.62, 4374900.06 | celiskili (z) |
| cami_KB_kose_ust | -81.99, 29.27, 11.1 | 425135.74, 4374923.35 | tahmin (z) |
| cami_KD_kose_ust | -69.8, 29.27, 11.1 | 425146.71, 4374918.04 | tahmin (z) |
| kuzey_kule_dogu_ucu | -71.0, 28.1, 16.0 | 425145.12, 4374917.51 | tahmin |
| kuzey_kule_bati_ucu | -80.8, 28.1, 16.0 | 425136.3, 4374921.78 | tahmin |
| guney_yamuk_GB_kose | -81.85, -39.21, 7.5 | 425106.01, 4374861.69 | tahmin (z) |

**C. Oyunda denetim:** GLB, `YapiYerlesimi` (§2.3) ile yerleştirilir ve OSM dış halkası tel kafes olarak üstüne çizilir (kabul: kenarlar ≤1,5 m). Saray tetiği (OSM giriş düğümü, 12 m yarıçap) cümle kapısının önüne düşmeli.

### 11.7 MIMARI ile uyum ve açık kararlar

- **Ölçü dosyası:** `araclar/veri/saray-olculer.json` (P7) v1'de bu tarife yönlendirilmeli; düzeltmeler §2.6'da.
- **Bütçe:** `araclar/model/butce.json`'a v1 satırı eklenmeli (LOD0 ≤150 bin, LOD1 ≤15 bin, ≤8 malzeme, ≤30 MB GPU dokusu). Karar proje sahibinin.
- **Platform düzeltmesi (MIMARI §5.3):** Saray platformu (P2) taban olarak bu tarifteki `dis_kutle` ve bahçe poligonlarını, yükseklik olarak H0'ı kullanmalı. Şu an 115 × 50 m'lik bir dikdörtgen ve eski orijin kullanıyor.
- **Arazi paketinin işi** (saray GLB'sine girmez): kapı önündeki kaya tümseği, otopark ve meydan, kale sırtı.

---

## 12. Kaynakça

- **Akok, M.** (rölöve) ve **Kolük, T.** (çizim). İshak Paşa Sarayı rölövesi. *Türk Arkeoloji Dergisi* X/2, s.30–48, Lev. XXXIV–LVIII (kapak 1960; atıflarda 1961). https://dergipark.org.tr/tr/download/article-file/2162394 (PDF yalnız Lev. XXXIX–LVIII).
- **Eyice, S.** "İshak Paşa Sarayı", *TDV İslâm Ansiklopedisi* c.22, s.542–544. https://islamansiklopedisi.org.tr/ishak-pasa-sarayi
- **Gündoğdu, H.** (1986). *Atatürk Üniv. Edebiyat Fakültesi Araştırma Dergisi* 14 (Akok çizimleriyle). https://dergipark.org.tr/en/download/article-file/3762529
- **Bulat, S.** "İshak Paşa Sarayı Taçkapılarının Bezemeleri Açısından Değerlendirilmesi", Atatürk Üniv. GSF *Sanat Dergisi*. Bingöl 1982:48'i aktarır. Yayın yılı 2013 mü 2015 mi, doğrulanmadı. https://dergipark.org.tr/en/download/article-file/28718
- **Yıldırım, B.** (2011). "Transformation of Ishak Pasha Palace", *WIT Transactions on The Built Environment* 118, doi:10.2495/STR110071. https://www.witpress.com/Secure/elibrary/papers/STR11/STR11007FU1.pdf
- **T.C. Kültür ve Turizm Bakanlığı KVMGM.** "Ağrı İshak Pasha Palace" broşürü (≈2020–2022). https://kvmgm.ktb.gov.tr/Eklenti/91267,agri-ishak-pasha-palacepdf.pdf
- **Çetin** (2012). *Sanat Dergisi* 22 (Atatürk Üniv.). https://dergipark.org.tr/en/download/article-file/29065
- **Çetin.** "Ağrı ve Çevresinde Osmanlı Döneminde Mimari Yapılaşma". https://dergipark.org.tr/tr/pub/ataunigsfd/article/33421
- **Özdemir, Çallı, Kartal** (2024). *International Journal of Engineering and Geosciences* 9(3) 377–389, doi:10.26833/ijeg.1464867 (CC BY-SA 4.0). https://dergipark.org.tr/en/download/article-file/4373603
- **OpenStreetMap katkıcıları** (ODbL): relation 1382693, node 14122206741, çevre öğeleri; anlık görüntü 2026-12-10. https://www.openstreetmap.org/relation/1382693
- **Copernicus GLO-30 DSM.** https://registry.opendata.aws/copernicus-dem/ ve **Sentinel-2 L2A** (Earth Search).
- **SALT Araştırma**, Ali Saim Ülgen arşivi, "İshak Paşa Sarayının Restorasyonuna ait belgeler" (CC BY-NC-ND 4.0; ölçü içermiyor). https://archives.saltresearch.org/handle/123456789/75001
- **İTÜ haberi**, 2023-01-13. https://haberler.itu.edu.tr/en/newsdetail/2023/01/13/itu-touches-our-country-s-historical-buildings-with-its-long-established-experience
- **Wikimedia Commons** fotoğrafları: yazar ve lisansları tek tek `referanslar.json` içinde. https://commons.wikimedia.org/wiki/Category:Ishak_Pasha_Palace
- **Dokular:** Poly Haven (CC0) https://polyhaven.com/textures ; ambientCG (CC0) https://ambientcg.com/

**Erişilemeyenler:**

- Bingöl 1982 (doktora tezi), Bingöl 1998/2008 (kitap), Gündoğdu 1991 (monografi).
- UNESCO Geçici Liste sayfası ve Fatma Sedes çalışması (403 hatası).
- CGTrader'daki ücretli model ve 3D Warehouse modelleri (giriş istiyor).

---

## Ek: dosyalar

| Dosya | İçerik |
|---|---|
| `belgeler/saray/SARAY.md` | Bu belge |
| `belgeler/saray/saray-tarif.json` | Bileşenler (poligonlar, yükseklikler, malzeme, durum, kaynak, fotoğraf), koordinat sistemi, kotlar, malzemeler, çarpışma kutuları, kontrol noktaları, doğrulama kameraları, çevre, çelişkiler |
| `belgeler/saray/referanslar.json` | Bütün görseller: F### (fotoğraf ajanı; bakış alanı görüntüye bakılarak yazıldı), A_* (ayrıntı ajanı; aynı dosya olanlar F###'ye bağlı), C_* (çizimler) |
| `araclar/onbellek/saray/plan/saray-plan.json` | Plan sayısallaştırmasının ham çıktısı (yöntem, ölçek sınamaları, OSM karşılaştırması) |
| `araclar/onbellek/saray/plan/saray-plan-kontrol.png` | Sayısallaştırma kontrol görüntüsü |
| `araclar/onbellek/saray/plan/tad/` | Akok levhaları (300 dpi sayfalar ve yüksek çözünürlüklü katmanlar) |
| `araclar/onbellek/saray/foto/ham/`, `…/ayrinti/foto/` | Fotoğraflar (yalnız referans; git dışı) |
| `araclar/onbellek/saray/geometri/` | OSM, DSM kırpımı, georef, yön analizi |
