// Dedenin haritasındaki işaretler ve sahneleri.
//
// HİKÂYE TASLAĞI: Bu metinler birlikte yazılacak hikâyenin ilk denemesi.
// Kurgu olan kısımlar (dedenin Doğubayazıt'ta öğretmenlik yapması, bekçi, fotoğraf)
// değiştirilebilir. Tarihî bilgiler şu kaynaklara dayanır:
//  - Yapımın 1685'te Çolak Abdi Paşa döneminde başlayıp 1784'te İshak Paşa zamanında
//    bitmesi, harem kapısındaki H. 1199 (M. 1784) tarihli kitabe:
//    https://www.timeturk.com/kultur/ishak-pasa-nin-yapimi-99-yil-surmus/haber-1678276
//    https://dergipark.org.tr/en/download/article-file/28718
//  - Cami, minare ve türbenin aynı bölümde olması: aynı DergiPark makalesi
//  - Kalenin Yavuz Sultan Selim'in Çaldıran seferinde alınması, Eski Bayezid Camii:
//    https://ktb.gov.tr/EN-36107/where-to-visit.html
//  - Meteor Çukuru (yaklaşık 60 m derinlik, 35 m çap; obruk olduğu görüşü):
//    https://www.hurriyet.com.tr/gundem/meteor-cukuru-degil-obrukmus-12225628
//
// Akış adımları:
//   { tur: 'anlati', metin }                 anlatıcı (oyuncu, birinci tekil)
//   { tur: 'not', metin }                    dedenin el yazısı notu
//   { tur: 'konusma', kim, metin }           bir karakter konuşur
//   { tur: 'secim', secenekler: [{ metin, cevap: [adımlar] }] }
//        oyuncunun söyleyeceği sözü ya da cevabı seçer; seçilenin adımları oynar
//   { tur: 'bul', istem, hedef, ipuclari: { parca: metin }, bulununca: [adımlar] }
//        resimde bir yer bulunur; yanlış parçaya dokununca ipucu çıkar
//   { tur: 'esya', ad, aciklama, arka }      dededen kalan bir eşya (fotoğraf vb.)
//   { tur: 'damga' }                         pasaporta damga basılır
//   { tur: 'son', metin }                    sahne biter

export const ISARETLER = [
  {
    id: 'ishak-pasa-sarayi',
    ilce: 'dogubayazit',
    no: 1,
    ad: 'İshak Paşa Sarayı',
    // haritadaki kırmızı halka (harita koordinatları)
    halka: { x: 1242, y: 436, rx: 26, ry: 24, tohum: 5 },
    sahne: 'ishak-pasa-sarayi',
  },
  {
    id: 'meteor-cukuru',
    ilce: 'dogubayazit',
    no: 2,
    ad: 'Meteor Çukuru',
    halka: { x: 1398, y: 523, rx: 24, ry: 17, tohum: 8 },
    sahne: null, // sıradaki adımda yazılacak
  },
  {
    id: 'agri-dagi',
    ilce: 'dogubayazit',
    no: 3,
    ad: 'Ağrı Dağı',
    halka: { x: 1338, y: 232, rx: 58, ry: 30, tohum: 13 },
    sahne: null,
  },
];

export const SAHNELER = {
  'ishak-pasa-sarayi': {
    ad: 'İshak Paşa Sarayı',
    ust: 'Doğubayazıt · dedemin 1. işareti',
    resim: 'saray',
    damga: { ust: 'AĞRI · DOĞUBAYAZIT', alt: 'AĞRI PASAPORTU', orta: ['İSHAK PAŞA', 'SARAYI'] },
    akis: [
      { tur: 'anlati', metin: 'Yol Doğubayazıt\'tan çıkıp yamaca tırmanıyor. Saray, kayalıkların dibindeki bir düzlükte duruyor; arkasındaki sırtta eski bir kalenin duvarları.' },
      { tur: 'anlati', metin: 'Dedemin haritasında burası kırmızı mürekkeple çevrilmiş. Halkanın yanına bir not düşmüş:' },
      { tur: 'not', metin: 'Doksan dokuz yılda bitmiş. Kim başlatmış, kim bitirmiş? Bilmeden içeri girme.' },
      { tur: 'anlati', metin: 'Taçkapının önünde bir bekçi duruyor. Elimdeki haritaya bakıyor, sonra bana.' },
      { tur: 'konusma', kim: 'Bekçi', metin: 'Bu yazıyı tanırım. Öğretmenin yazısı bu.' },
      {
        tur: 'secim',
        secenekler: [
          { metin: 'Dedemi tanıyor muydunuz?', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Dedenmiş demek. Tanımaz olur muyum; ortaokulda bizi buraya o getirirdi.' }] },
          { metin: 'Hangi öğretmen?', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Ortaokulda bizi buraya getiren öğretmen. Bu harita hep onun elinde olurdu.' }] },
        ],
      },
      { tur: 'konusma', kim: 'Bekçi', metin: 'Kapıda durdurur, hep aynı şeyi sorardı. Bilmeyen içeri girmezdi. Sen de bileceksin: bu sarayı kim başlatmış?' },
      {
        tur: 'secim',
        secenekler: [
          { metin: 'Çolak Abdi Paşa', dogru: true, cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Bildin. 1685\'te, Çolak Abdi Paşa zamanında başlamış.' }] },
          { metin: 'İshak Paşa', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Adı onun ama ilk taşı o koymamış. 1685\'te, Çolak Abdi Paşa zamanında başlamış.' }] },
          { metin: 'Yavuz Sultan Selim', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Yavuz, yukarıdaki kaleyi Çaldıran seferinde alan padişah. Sarayın işi ondan çok sonra, 1685\'te, Çolak Abdi Paşa zamanında başlamış.' }] },
        ],
      },
      { tur: 'konusma', kim: 'Bekçi', metin: 'Peki kim bitirmiş?' },
      {
        tur: 'secim',
        secenekler: [
          { metin: 'İshak Paşa', dogru: true, cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'İshak Paşa, 1784\'te. Harem kapısının üstündeki kitabede yazar.' }] },
          { metin: 'Çolak Abdi Paşa\'nın kendisi', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Ömrü yetmemiş. İş ailenin sonraki kuşaklarına kalmış; 1784\'te İshak Paşa bitirmiş. Harem kapısındaki kitabede yazar.' }] },
          { metin: 'Kimse, yarım kaldı', cevap: [{ tur: 'konusma', kim: 'Bekçi', metin: 'Yarım kalsa adı İshak Paşa Sarayı olmazdı. 1784\'te İshak Paşa bitirmiş; harem kapısındaki kitabede yazar.' }] },
        ],
      },
      { tur: 'anlati', metin: '1685\'ten 1784\'e. Bir paşanın ömrüne sığmamış bir bina.' },
      { tur: 'konusma', kim: 'Bekçi', metin: 'Öğretmen bir şey daha sorardı. Bu sarayın içinde bir türbe var. Göster bakalım, nerede?' },
      {
        tur: 'bul',
        istem: 'Resimde türbeye dokun.',
        hedef: 'turbe',
        ipuclari: {
          kubbe: 'Bu caminin kubbesi. Türbe yanında bir yerde.',
          minare: 'Minare bu. Türbe daha alçak, külahlı bir yapı.',
          takkapi: 'Bu taçkapı, sarayın girişi. Türbe içeride, caminin yanında.',
          saray: 'Burası sarayın odaları. Türbe caminin yanında.',
          kale: 'Yukarıdaki kale çok daha eski. Türbe sarayın içinde.',
          burc: 'Burası sarayın duvarı. Türbe öbür uçta, caminin yanında.',
        },
        bulununca: [{ tur: 'konusma', kim: 'Bekçi', metin: 'İşte orası. Cami, minare ve türbe sarayın aynı bölümünde, yan yana.' }],
      },
      { tur: 'konusma', kim: 'Bekçi', metin: 'Öğretmen buradan ayrılırken bana bir şey bırakmıştı. "Bir gün biri bu haritayla gelirse ona ver" dedi. Yıllardır cebimde.' },
      {
        tur: 'esya',
        id: 'fotograf-1976',
        ad: 'Bir fotoğraf',
        aciklama: 'Siyah beyaz, köşesi kırık. Sarayın kapısının önünde bir sınıf; en kenarda dedem.',
        arka: ['Doğubayazıt, Mayıs 1976.', 'Gürbulak yolunda yerin dibine inen kuyu. Gökten mi düştü, yerden mi çöktü? Git, kendin bak.'],
      },
      { tur: 'damga' },
      { tur: 'son', metin: 'Haritada sıradaki işaret: Meteor Çukuru.' },
    ],
  },
};
