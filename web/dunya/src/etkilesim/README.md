# P6: etkileşim, kayıt, yer bilgisi, arayüz

Paketin bütün README'si burada. Kapsadığı klasörler: `web/dunya/src/{etkilesim,icerik,kayit,arayuz}/`, `ortak/kayit/`, `araclar/dogrula/senaryolar/etkilesim.ts`. Dayanak MIMARI.md §6.8, §6.9, §7. Plandaki iframe sahne köprüsü kullanıcı kararıyla (2026-12-10) **yazılmadı**: `web/sahne.html`, `web/js/sahne-gomulu.js` ve `SahneKoprusu` yok. Yerine `YerBilgisiPaneli` ve `icerik/yerler.json` var.

## Ne yapar

| Parça | Dosya | İş |
|---|---|---|
| Tetik | `etkilesim/tetik.ts` | Daire ve çokgen tetik. Histerezis `TETIK_CIKIS_ORANI` = 1,2: 12 m'de girer, 14,4 m'ye kadar çıkmaz. Çokgende pay, eşdeğer dairenin yarıçapının %20'si. |
| Etkileşim | `etkilesim/index.ts` | Etkin tetikte istem görünür ("İshak Paşa Sarayı · incele [E]", `girdi.etkilesimDugmesi`). E ya da dokunuşla yer bilgisi paneli açılır: girdi kapanır ve ziyaret kaydedilir. E, Esc ya da "Kapat" ile kapanır. Panel kendiliğinden yeniden açılmaz; istem, oyuncu tetikten çıkıp yeniden girene dek görünmez. Oyuncu 0,1 m'den çok yer değiştirince konumu `kayit.dunyaYaz`'a verir. |
| Oynanabilir sınır | `etkilesim/sinir.ts`, `cokgen.ts` | Sınıra 15 m kala yavaşlatır, 3 m'de dışarı hareketi durdurur. 25 m'den itibaren "Oynanabilir alanın sınırı" yazısı çıkar. Görünmez duvar yok; süzgeç girdiyi ölçekler (aşağıda). |
| Yer bilgisi | `icerik/yerler.json`, `yerler.ts`, `yerDogrula.ts` | Yer kimliği → `YerBilgisiTanimi`. JSON metin olarak paketlenir (`?raw`, ağ isteği yok) ve yüklenirken doğrulanır. |
| Yapılar | `icerik/index.ts`, `yapilar.ts`, `modeller.ts` | `bolge.yapilar` okunur. Modeli `statik/` altında varsa GLB yüklenir; `carp_*` düğümleri sahneden çıkarılır ve `fizik.yapiEkle`'ye kutu olarak verilir. Model yoksa yalnız geliştirmede tel kafes kutu çizilir (sürüme girmez). |
| Kayıt | `kayit/depo.ts`, `servis.ts`, `acilis.ts`, `index.ts` | `YerelKayitDeposu` yalnız `agri-dunya-1`'e dokunur; başka anahtar istenirse depolamaya hiç gitmeden hata fırlatır. Konum yazması 2 s gecikir, sürekli yürürken 10 s'de bir olur; sayfa gizlenince ve kapanırken (`visibilitychange`, `pagehide`) bekleyen kayıt hemen yazılır. Ziyaret hemen yazılır, ilk tarih korunur. `?sifirla` açılışta yalnız `agri-dunya-1`'i siler. Bozuk JSON ya da kota hatasında oyun çökmez; kayıt o oturumla sınırlı kalır. |
| Kayıt şeması | `ortak/kayit/kayit.ts` | `dunyaKaydiCoz`, `gocEt(v1, dunya) → KayitV2`, `birlestir(a, b)`. Damga, eşya ve ziyarette birleşim (en erken tarih); bayrakta son yazan; dünya kaydında en yenisi. Çalışma zamanı yalnız `dunyaKaydiCoz`'u kullanır. |
| Arayüz | `arayuz/index.ts`, `yerBilgisiPaneli.ts`, `sinirYazisi.ts`, `arayuz.css` | Yükleme ilerlemesi (yalnız gerçek sayılar), hata. Menü (Esc; döngü durur) şunları içerir: kalite, künye (`ATIFLAR` ve `YASAL_NOTLAR` birebir, varsa modellerin `.bilgi.json` lisans satırları), "2B prototip (geliştirme)" bağlantısı, Devam. |

## Yer bilgisi ve kaynakları

`yerler.json`'daki `ishak-pasa-sarayi` 4 satırdır. Her satır kaynağı doğrudan açılıp okunarak yazıldı (2026-12-11):

| Satır | Kaynakta okunan |
|---|---|
| Doğubayazıt'ta, şehre hâkim bir tepenin üstünde kurulmuş bir saray külliyesidir. | TDV İA, Semavi Eyice, c. 22 s. 542 (PDF: `cdn2.islamansiklopedisi.org.tr/dosya/22/C22007502.pdf`): "Ağrı ilinin Doğubayazıt ilçesinde şehre hâkim bir tepenin üstünde malikane olarak kurulmuş bir külliye durumundadır." |
| Doğu–batı doğrultusunda yerleşmiştir; içeri doğu cephesindeki ana kapıdan girilir. | TDV İA s. 542: "Doğu-batı doğrultusunda yerleştirilmiş olan saray … Saraya, doğu yönünde bulunan sade cephe üzerindeki çok gösterişli bir cümle kapısından girilmektedir." |
| Kapıdan birinci avluya, oradan ikinci avluya geçilir; harem dairesi ikinci avlunun karşısındadır. | TDV İA s. 542–543: "buradan ön avluya geçiş sağlanmaktadır", "Üzeri tonozlu bir geçit birinci avlu ile ikinci avluyu birbirine bağlamaktadır", "İkinci avlunun karşısında sarayın paşa dairesi denilebilecek harem kısmı bulunur." |
| Tek kubbeli camisinin minaresi iki ayrı renk taşla örülmüştür; caminin kıble duvarının dışında bir türbe vardır. | Kültür Portalı (T.C. Kültür ve Turizm Bakanlığı): "Sarayın tek kubbeli camisi, iki ayrı renk taşla örülmüş minaresiyle … Caminin kıble duvarının dışında yer alan türbe …". TDV İA s. 543 de türbeyi kıble duvarının dışında verir. |

**Yazılmayanlar:**
- Kaynaklar arasında çelişenler yazılmadı:
  - Bitiş yılı: TDV kitabeye göre 1199 (1785), Kültür Portalı 1784 diyor.
  - Başlangıç ve yaptıran: Kültür Portalı yapımın 1685'te Çolak Abdi Paşa ile başladığını söylüyor, TDV bundan söz etmiyor.
  - Oda sayısı ve alan (5.750 / 7.600 m²).
- Tanıtım dili kullanılmadı ("eşsiz" vb.).

`yerDogrula.ts` bunları her yüklemede, `icerik.test.ts` de CI'da denetler. Denetlenenler: 2–4 satır; her satırda metin, https kaynak ve kaynak adı; tanıtım sözcükleri; çelişen sayılar.

Panelde her satırın altında kaynak adı (bağlantı) ve adresi küçük yazıyla görünür. Senaryo bunu ölçer: kaynak 11,5 px, metin 17,5 px.

## Oynanabilir sınır: neden girdi süzgeci

Sözleşmede etkileşim modülü oyuncuya ve kameraya erişmez. Elinde iki şey var: girdi sistemi ve her karenin oyuncu konumu. Bu yüzden `etkilesimKur` `girdi.oku`'yu sarmalar. `ana.ts` aynı nesneyi okuduğu için başka bir değişiklik gerekmez.

Girdinin dünyadaki yönü kameraya bağlıdır (P5 ve S0'da yön = kamera + atan2(sağ, ileri)). Süzgeç kamera yönünü şöyle tahmin eder:
- Başlangıçta `bolge.baslangic.yon` kullanır; iki kamera da buradan başlar.
- Her karede `g.kameraDx` ekler.
- Oyuncu girdiyle ve dönmeden yürürken tahmini gözlenen hareket yönünden düzeltir.

Bir girdi iki koşuldan biri tutarsa durdurulur:
- tahmini yönü dışarı bakıyorsa,
- ya da son karedeki gerçek hareket dışarı gidiyorsa.

P5 karakteri yüzünü girdiye doğru döndürerek yürür. Sınırda geri dönerken ilk karelerde hâlâ dışarı kayar; bu yüzden dönüş biraz yavaşlar ama kilitlenmez. Node benzetimi (`etkilesim.test.ts`) iki hareket modeliyle (P5 benzeri ivmeli ve S0 gibi anlık) şu durumları dener: yürüyüş, koşu ve hızlı koşuyla 60 s sınıra yürüme; 10°'lik sığ açı; köşe; geri dönme; sınır boyunca yürüme; dışarıdan içeri girme.

## Kayıtlı konumun geri yüklenmesi

`ana.ts` (P1) oyuncuyu `bolge.baslangic`'a ışınlar ve `kayitKur`'u ondan **sonra** çağırır. Sözleşmede kayıtlı konumu oyuncuya veren bir adım yok. P6'nın ışınlamadan önce çalışan tek giriş noktası `arayuzKur` olduğu için oradan `acilisKonumunuUygula` çağrılır. Bu işlev kayıt bu bölgeye aitse ve konum oynanabilir alandaysa `bolge.baslangic`'ı kayıtlı konum ve yönle değiştirir. Böylece arazi de oranın çevresinde hazırlanır ve kamera kayıtlı yöne bakar.

`?test` kipinde kayıtlı konum **yalnız sayfa yenilenince** (gezinti türü `reload`) geri yüklenir. Böylece senaryoların aynı bağlamda yeniden açtığı sayfalar başlangıçtan başlar (P1 `cekirdek`, P5 `oyuncu` senaryoları).

## Çalıştırma

```
npm run tip
npm test                                                  # ortak/kayit, etkilesim, icerik, kayit testleri dahil
npm run senaryo -- etkilesim --veri ornek [--gpu yazilim]
```

Bu makinede ağır komutlar uzakta çalışır (`araclar/uzak.mjs`). 2B karşılaştırması Linux'ta `taban/linux/` ister. Bu klasör P1'in dalında (`paket/p1-cekirdek`); uzak komut onu oradan alır.

## Senaryo (`araclar/dogrula/senaryolar/etkilesim.ts`)

1. Tetiğe ışınlanılır; istem görünür.
2. E'ye basılır. Panelin başlığı ve satırları `yerler.json` ile birebir aynı; kaynaklar görünür; girdi kapalı; ziyaret `agri-dunya-1`'e hemen yazılmış.
3. E ile kapanır; istem tüketilir.
4. Tetikten çıkılıp yeniden girilir; istem düğmesi ve "Kapat" düğmesi tıklanarak açılıp kapanır.
5. Esc paneli kapatır, menüyü açmaz. Ziyaretin ilk tarihi korunur.
6. Oyuncu yürür, sayfa yenilenir: konum ≤ 1 m farkla ve ziyaret geri gelir.
7. Sınıra 6 m'den 60 s (en az 300 kare) koşulur: oyuncu içeride kalır, sınırda durur, yazı görünür.
8. Menü açılır: künyede `ATIFLAR` ve `YASAL_NOTLAR` birebir var; döngü durur.
9. `?sifirla` ile açılır: yalnız `agri-dunya-1` silinir.
10. Bütün 3B yüklemelerinde `agri-kayit-1` hiçbir depolama çağrısında geçmez. Bu, sayfaya eklenen `Storage.prototype` izleyicisiyle denetlenir.
11. 2B: yeni tarayıcıda bu platformun tabanıyla karşılaştırılır.

## Ölçülen değerler (uzak koşular, ubuntu-latest, 2 çekirdek, Edge, `--gpu yazilim`)

| Ölçüt | Değer | Koşu |
|---|---|---|
| `npm run tip` | 0 hata | 48731863030 |
| `npm test` | 91/91 geçti | 48731863030 |
| `npm run build` | geçti. `dunya-*.js` 611.813 B, gzip −9 ile 155.450 B (bütçe ≤ 300 KB gz); CSS 5,98 kB | 48731863030 |
| `senaryo etkilesim --veri ornek` | geçti, konsol hatası 0, 185 s | 48731863030 |
| Yenilemede konum farkı | 0,000 m yatay, 0,000 m düşey (ilk koşuda 0,07 m) | 48731863030, 48730931980 |
| Sınır | 302 kare (5,0 s benzetim) / 67 s; en yakın 2,989 m (durmaM 3 m); dışarı çıkış yok | 48731863030 |
| 2B, `taban/linux` ile | atla 0, ilçe 0, sahne 1.236 piksel ±2 düzey | 48731863030 |
| 2B, aynı makinede `main` ile A/B | üç sayfada da **0 piksel** | 48731863030 |
| 2B dosyaları | `git diff main -- web/index.html web/css web/js web/fonts statik/veri` boş | 48731863030 |
| `goruntu dunya/?test&veri=ornek` | geçti, tek renk değil, hata 0 | 48730931980 |

Notlar:
- Sahnedeki 1.236 piksel, P1'in `araclar/dogrula/taban.ts`'te kayda geçirdiği SwiftShader tarama gürültüsüdür (y = 701 satırı). `main` ile aynı makinede A/B karşılaştırmasında fark 0.
- `senaryo iskelet` GPU'suz sunucuda **main'de de kalıyor**: 2 s'de yalnız 0,19 m (main) ya da 0,21 m (bu dal) yol. Nedeni şu: test kipinde her kare 1/60 s'lik bir adım, SwiftShader'da kare hızı ≈ 4–8. Ölçüt 2 s'de > 1 m istiyor. Bu dalın değişikliği değil (koşu 48731493183).
- Kare hızı ve FPS GPU'suz sunucuda ölçülmedi, anlamsız; gerçek GPU ölçümü bütünleştirmede.

## Bütünleştirmede yapılacaklar

- `icerik/modeller.ts` güncellenmeli:
  - `YAPI_MODELLERI`'ne `model/saray.glb` (P7) eklenir.
  - `KUNYE_BILGI_DOSYALARI`'na `model/saray.bilgi.json` ve `model/yer-tutucu.bilgi.json` eklenir.
  - Olmayan dosya istenmez (404 konsol hatası olur); test listedeki her dosyanın varlığını denetler.
- Örnek bölge ile saray modeli uyuşmuyor:
  - `ortak/test/ornek-bolge.ts`'te yapı `taban: { en: 115, boy: 50 }`.
  - P7'nin `saray.glb`'sinde 115 m yön boyunca (`boy`).
  - Model örnek bölgede yüklenirse tetik (merkezden 40 m önde) modelin taban izinin içine düşer. Ya örnek bölge düzeltilmeli ya da model yalnız v1'de yüklenmeli.
- Menüdeki kalite seçimi bugün sayfayı `?kalite=<ad>` ile yeniden açıyor. P1'in `kademeKaydet` işlevi (agri-ayarlar-1) `main`'e gelince menüdeki düğme ona bağlanmalı.
- P5'in girdisi `girdi.oku`'yu yeniden tanımlanabilir bırakmalı. Düz nesne olduğu sürece bu sağlanır.
