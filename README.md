# Ağrı — hikâyeli oyun (prototip)

Ağrı ili üzerine bir oyun. Oyun açılınca kısa bir anlatım geliyor, ardından dedenin haritası kâğıda mürekkeple çiziliyormuş gibi beliriyor; en son dedenin kırmızı mürekkeple çizdiği halkalar çıkıyor. İlçeler seçilip içine girilebiliyor. Doğubayazıt'ta dedenin üç işareti var; 1. işaretin (İshak Paşa Sarayı) sahnesi oynanabiliyor: anlatım, konuşma, seçim, resimde bulma, dededen kalan fotoğraf ve pasaport damgası. Diğer işaretlerin sahneleri sıradaki adımlarda.

## Çalıştırma

Gerekli: Node.js 20 veya üstü. Başka paket gerekmiyor.

```
npm start
```

Sonra tarayıcıda: http://localhost:3000

Geliştirirken işe yarayan adresler:

| Adres | Ne yapar |
|---|---|
| `/?atla` | Açılışı atlar, harita hazır gelir |
| `/?atla&ilce=dogubayazit` | Doğrudan bir ilçeye girer (`merkez`, `patnos`, `diyadin`, `eleskirt`, `hamur`, `taslicay`, `tutak`) |
| `/?oto` | Anlatımı beklemeden çizim animasyonunu başlatır |
| `/?atla&ilce=dogubayazit&sahne=ishak-pasa-sarayi` | Doğrudan bir sahneyi açar |
| `/?sifirla` | Kayıtlı ilerlemeyi (damgalar, eşyalar) siler; diğer parametrelerle birlikte de kullanılabilir |

## Klasörler

```
server.js                 basit web sunucusu (ileride hesap/kayıt/puan buraya)
public/
  index.html
  css/oyun.css            renkler, yazı tipleri, kâğıt dokusu
  js/oyun.js              açılış, seçim, ilçeye giriş, kamera
  js/harita.js            haritayı SVG olarak kurar
  js/cizimler.js          Ağrı Dağı, kasabalar, saray, mürekkep halkası vb. el çizimleri
  js/sahneler.js          dedenin işaretleri ve sahne metinleri (HİKÂYE BURADA)
  js/sahne.js             sahneyi oynatır (anlatım, seçim, bulma, eşya, damga)
  js/resimler.js          sahne resimleri (İshak Paşa Sarayı) ve pasaport damgası
  js/isaretler.js         haritadaki kırmızı halkalar
  js/kayit.js             ilerleme kaydı (şimdilik tarayıcıda, localStorage)
  veri/harita.json        üretilmiş harita (elle düzenlenmez)
  fonts/                  Alegreya (SIL Open Font License, OFL.txt)
araclar/
  veri-ayikla.mjs         ham OSM indirmelerinden Ağrı'yı ayıklar
  harita-uret.mjs         veri/agri-ham.json → public/veri/harita.json
  veri/agri-ham.json      ayıklanmış ham veri
```

Haritayı yeniden üretmek için: `npm run harita`

## Veri ve lisanslar

- İlçe sınırları: geoBoundaries (gbOpen, TUR ADM2), kaynağı OpenStreetMap. ODbL 1.0
- Murat Nehri, göller, Van Gölü kıyısı, yerleşimler, İshak Paşa Sarayı, Meteor Çukuru, Diyadin Kaplıcaları: OpenStreetMap (Overpass API). ODbL 1.0
- Haritada "© OpenStreetMap katkıda bulunanları" yazısı bulunmalı (sağ alt köşede var).
- Yazı tipi: Alegreya / Alegreya SC, SIL Open Font License 1.1

Tasarım kararları ve nedenleri için: [TASARIM.md](TASARIM.md)
