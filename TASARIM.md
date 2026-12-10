# Tasarım notları

Amaç: Oyun "yapay zekâ yapmış" gibi değil, birinin elinden çıkmış gibi görünsün, ve bu his Ağrı'nın kendisinden gelsin.

## Neye bakıldı

- **Pentiment (Obsidian):** Dönemin el yazması kitaplarını ve gravürlerini doğrudan kaynak almışlar. Yazı tiplerini bile bir harf tasarımcısıyla o döneme göre çizdirmişler. Ders: üslup somut bir tarihî kaynaktan gelirse ortalama/jenerik görünmez.
  https://gamedeveloper.com/art/deep-dive-the-art-of-pentiment
- **80 Days (inkle):** Harita odaklı bir oyun. Klişe steampunk yerine dönemin seyahat afişlerinden yola çıkmışlar. Ders: türün herkesin kullandığı görüntüsünden kaçıp belirli bir kaynağa yaslanmak.
  https://gamedeveloper.com/design/road-to-the-igf-inkle-s-i-80-days-i-
- **Matrakçı Nasuh, Beyân-ı Menâzil (1530'lar):** Şehirleri kuş bakışı ile yandan görünüşü karıştırarak, gölgesiz, katmanlı dağlar ve düz renklerle çizen Osmanlı topografik minyatürü. Bu oyunun harita üslubunun ana kaynağı.
  https://islamansiklopedisi.org.tr/beyan-i-menazil-i-sefer-i-irakeyn
- **Ağrı halı yastıkları üzerine akademik çalışma:** Yörede en çok kullanılan renkler kırmızı, kahverengi, devetüyü, krem, pembe, turuncu, sarı, gri ve siyah. Eskiden kök boya ile boyanıyormuş. Renk paleti buradan.
  https://dergipark.org.tr/en/pub/ataunigsfd/article/33533
- **"Yapay zekâ tasarımı neden hep aynı görünür" yazıları:** En sık görülen işaretler mor/mavi geçişler, buzlu cam kartlar, Inter/Roboto gibi varsayılan yazı tipleri ve içi boş, genel geçer metinler.
  https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p

## Verilen kararlar

**Renk:** Sadece kök boya paleti (kırmızı #9b2d20, kahve #4a3424, devetüyü #c9a06e, pembe #c98b7e, sarı #d2a846, zeytin #8e9468, mürekkep #2b211a). Su için minyatürlerdeki yeşilimsi ton (#a7bcae). Mor, mavi-mor geçiş, neon, parıltı yok.

**Yazı:** Alegreya ve Alegreya SC. Kaligrafiden gelen, edebi metinler için çizilmiş bir yazı tipi ve Türkçe harflerin hepsi var. Inter, Roboto, Cormorant, Fraunces gibi her yerde görülen yazı tipleri bilerek kullanılmadı.

**Harita gerçek:** Sınırlar, nehir, göller ve yerler OpenStreetMap'ten geliyor. Ağrı'nın toplam alanı haritada yaklaşık 11.360 km² çıkıyor, resmî rakam 11.376 km².

**El çizimi hissi, numarasız:** Çizgiler sık noktalarla doldurulup konuma bağlı hafif bir titremeyle bozuldu. İki ilçenin ortak sınırı aynı yerden titrer, çift çizgi olmaz. İlçeler eski atlaslardaki gibi yalnızca kenarlarından suluboya ile yıkandı. Van Gölü'nde gravür haritalardaki kıyıya paralel su çizgileri var. Çerçevede 10 dakikalık derece şeridi ve gerçek ölçek çubuğu var.

**Ağrı Dağı:** Minyatür dağı gibi tırtıllı kenar, zirveden inen sırtlar, karlı tepe, yanında Çin bulutu motifi. Büyük ve Küçük Ağrı birlikte.

**Arayüz:** Kart yerine kâğıt parçası: çift çizgili kenar, keskin (bulanık olmayan) gölge, hafif eğik duruş. Düğmeler altı çizili küçük büyük harf. Bilgi kâğıdında sadece veriden gelen bilgiler var (komşu ilçeler, haritadaki yerler), uydurma tanıtım cümlesi yok.

**Kaçınılacaklar (bundan sonrası için de):** mor/mavi geçişler, buzlu cam, yumuşak bulanık gölgeler, emoji ikonlar, hazır ikon setleri, ortalanmış "kahraman" kartlar, "Keşfet! Eşsiz! Büyülü!" türü metinler, gerçek olmayan bilgi.

**Hareket ve akıcılık:** Kamera ilçeye kayarken yazılar kısa bir an solar ve hareket bitince geri gelir. Tarayıcı her ölçek değişiminde SVG yazılarını baştan dizdiği için yazılarla birlikte kaydırmak kareleri çok yavaşlatıyordu; kullanıcı bunu "donma" olarak gördü.

## Sahneler

**Biçim:** Sahne, yazma bir kitabın resimli sayfası gibi: solda çift cetvelli çerçeve içinde minyatür, sağda metin. Görsel roman kalıbı (karakter portresi + konuşma balonu) bilerek kullanılmadı.

**Resim üslubu:** Haritadaki çizimlerle aynı el: Matrakçı'daki gibi gölgesiz, düz renkli, cepheden yapılar; tırtıllı, üst üste binen kaya tepecikleri; servi/kavak gibi ince ağaçlar; küçük düz renkli insanlar. İshak Paşa Sarayı'nda taçkapı, kubbe, minare, külahlı türbe ve arkadaki sırtta kale var.

**Etkileşim:** Her satır bir dokunuşla gelir (daktilo efekti yok). Seçenekler cümle olarak yazılır. Bulma görevinde doğru yer bulununca dedeninki gibi kırmızı bir halka çizilir: oyuncu, dedenin haritaya yaptığını yapar. Yanlış cevap cezalandırılmaz, doğrusu karakterin ağzından öğretilir.

**Damga:** Pasaport damgası mürekkep dokulu (SVG gürültü filtresiyle), çift halkalı, yazısı daire boyunca. Haritada damgalanan işaretin numarası kırmızı dolu mühre döner.

## Hikâye (taslak, birlikte yazılıyor)

Kullanıcıyla verilen kararlar (2026-12-10): İlçeye girince **yerleri gezme** (işaretli yerlere dokunup sahnelerini oynama). Hikâyenin temeli **dedenin haritası**. İlk ilçe **Doğubayazıt**.

Taslakta benim önerdiğim ve değiştirilebilecek kurgu: dede 1970'lerde Doğubayazıt'ta öğretmenlik yapmış, öğrencilerini gezdirdiği yerleri haritasında kırmızıyla işaretlemiş. Saraydaki bekçi onun eski öğrencisi; dedenin bıraktığı fotoğrafın arkasındaki not bir sonraki işarete götürüyor.

Sahnelerdeki tarihî bilgiler kaynaklıdır (kaynaklar `public/js/sahneler.js` başında). İnternette çok dolaşan ama kaynağı bulunamayan bilgiler (ör. sarayın altın kapısının Ermitaj Müzesi'nde olduğu) kullanılmadı. Meteor Çukuru için hem "1892'de düşen göktaşı" anlatısı hem de "obruk" görüşü var; sahnesi bu tartışma üzerine kurulabilir.
