// statik/ altında BULUNDUĞU bilinen model dosyaları. P6.
//
// Neden liste: olmayan bir dosyayı istemek (GLB ya da .bilgi.json) tarayıcıda 404 konsol hatası üretir;
// doğrulama araçları konsol hatasını başarısızlık sayar (KATKI.md). Liste derlemeye girer, istek yapılmaz.
// Bir model eklendiğinde (P7: model/saray.glb, P5: model/yer-tutucu.glb) yolu buraya yazılır; Node testi
// (icerik.test.ts) listedeki her dosyanın gerçekten var olduğunu denetler.
//
// Bu dalda (paket/p6-etkilesim, main'den) statik/model/ boş: liste boş, yapılar tel kafes kutuyla çizilir.
// Bütünleştirmede P7 ve P5 birleşince eklenecekler (sonuç raporunda da yazılı):
//   YAPI_MODELLERI:        'model/saray.glb'
//   KUNYE_BILGI_DOSYALARI: 'model/saray.bilgi.json', 'model/yer-tutucu.bilgi.json'

/** bolge.yapilar[].model değerlerinden yüklenebilecek olanlar (site köküne göre) */
export const YAPI_MODELLERI: readonly string[] = [];

/** Künyeye lisans satırı veren model bilgi dosyaları (site köküne göre) */
export const KUNYE_BILGI_DOSYALARI: readonly string[] = [];
