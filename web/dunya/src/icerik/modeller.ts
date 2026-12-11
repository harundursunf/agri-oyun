// statik/ altında BULUNDUĞU bilinen model dosyaları. P6.
//
// Neden liste: olmayan bir dosyayı istemek (GLB ya da .bilgi.json) tarayıcıda 404 konsol hatası üretir;
// doğrulama araçları konsol hatasını başarısızlık sayar (KATKI.md). Liste derlemeye girer, istek yapılmaz.
// Bir model eklendiğinde (P7: model/saray.glb, P5: model/yer-tutucu.glb) yolu buraya yazılır; Node testi
// (icerik.test.ts) listedeki her dosyanın gerçekten var olduğunu denetler.
//
// Bütünleştirmede dolduruldu (P7 sarayı, P7 male_generic oyuncusu). Eski not:
// Bütünleştirmede P7 ve P5 birleşince eklenecekler (sonuç raporunda da yazılı):
//   YAPI_MODELLERI:        'model/saray.glb'
//   KUNYE_BILGI_DOSYALARI: 'model/saray.bilgi.json', 'model/yer-tutucu.bilgi.json'

/** bolge.yapilar[].model değerlerinden yüklenebilecek olanlar (site köküne göre) */
export const YAPI_MODELLERI: readonly string[] = ['model/saray.glb', 'model/saray-kapi.glb', 'model/saray-dogu-cephe.glb', 'model/saray-guney-cephe.glb', 'model/saray-cevre-meydan.glb', 'model/saray-tarama.glb'];

/** Künyeye lisans satırı veren model bilgi dosyaları (site köküne göre) */
export const KUNYE_BILGI_DOSYALARI: readonly string[] = ['model/saray.bilgi.json', 'model/saray-kapi.bilgi.json', 'model/saray-dogu-cephe.bilgi.json', 'model/saray-guney-cephe.bilgi.json', 'model/saray-cevre-meydan.bilgi.json', 'model/saray-tarama.bilgi.json', 'model/oyuncu.bilgi.json'];
