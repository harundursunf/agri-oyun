// Veri lisansları ve atıflar (MIMARI.md §13). Metinler birebir; değiştirmeden önce lisans belgesine bakılır.
// Künye ekranı bunları ve modellerin bilgi.json dosyalarındaki lisans satırlarını gösterir.
// Web ve mobil her dağıtımda zorunludur.
//
// Saf kod: three, DOM ve node:* içe aktarmaz. S0'dan sonra DONAR (MIMARI.md §11.4).

export interface AtifSatiri {
  id: string;
  /** Kaynağın adı */
  ad: string;
  lisans: string;
  /** Künyede gösterilecek metin, birebir */
  metin: string;
  /** Lisans belgesi, DOI ya da adres */
  kaynak?: string;
  /** false: atıf zorunlu değil, izlenebilirlik için listelenir (CC0) */
  zorunlu: boolean;
  not?: string;
}

export const ATIFLAR: readonly AtifSatiri[] = [
  {
    id: 'copernicus-dem',
    ad: 'Copernicus DEM (GLO-30)',
    lisans: 'Copernicus DEM EULA, Madde 6(b)',
    metin:
      'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
    kaynak: 'araclar/onbellek/dem/lisans/glo30_eula_F.pdf',
    zorunlu: true,
    not: 'Madde 6(d): oyun resmî bir onay izlenimi vermez.',
  },
  {
    id: 'esa-worldcover',
    ad: 'ESA WorldCover 2021 v200 ve S2 RGBNIR kompoziti',
    lisans: 'CC BY 4.0',
    metin: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
    kaynak: 'Zanaga vd. 2022, doi:10.5281/zenodo.7254221',
    zorunlu: true,
  },
  {
    id: 'openstreetmap',
    ad: 'OpenStreetMap',
    lisans: 'ODbL 1.0',
    metin: '© OpenStreetMap katkıda bulunanları',
    zorunlu: true,
  },
  {
    id: 'opentopography',
    ad: 'OpenTopography',
    lisans: 'kullanım şartları okunmadı',
    metin: 'OpenTopography, veri kümesi DOI 10.5069/G9028PQB',
    kaynak: 'doi:10.5069/G9028PQB',
    zorunlu: true,
    not: 'Kullanım şartları ve atıf politikası okunmadı (MIMARI.md §13, risk).',
  },
  {
    id: 'alegreya',
    ad: 'Alegreya yazı tipi',
    lisans: 'SIL OFL 1.1',
    metin: 'Alegreya, SIL Open Font License 1.1',
    kaynak: 'statik/lisanslar/OFL.txt',
    zorunlu: true,
  },
  {
    id: 'poly-haven',
    ad: 'Poly Haven dokuları ve HDRI\'leri',
    lisans: 'CC0',
    metin: 'Poly Haven (CC0)',
    zorunlu: false,
  },
  {
    id: 'quaternius-ual',
    ad: 'Quaternius Universal Animation Library 1 ve 2',
    lisans: 'CC0',
    metin: 'Quaternius UAL1 ve UAL2 (CC0)',
    zorunlu: false,
  },
  {
    id: 'makehuman',
    ad: 'MakeHuman sistem varlıkları',
    lisans: 'CC0',
    metin: 'MakeHuman sistem varlıkları (CC0)',
    zorunlu: false,
  },
];

export interface YasalNot {
  id: string;
  dil: 'en' | 'tr';
  metin: string;
  kaynak: string;
}

/** Copernicus DEM EULA Madde 6(c) sorumluluk reddi: aslı ve Türkçesi birlikte gösterilir. */
export const YASAL_NOTLAR: readonly YasalNot[] = [
  {
    id: 'copernicus-6c-en',
    dil: 'en',
    metin:
      'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30',
    kaynak: 'Copernicus DEM EULA, Madde 6(c)',
  },
  {
    id: 'copernicus-6c-tr',
    dil: 'tr',
    metin:
      "Copernicus programından yasa gereği ya da görevlendirme yoluyla sorumlu olan kuruluşlar, Copernicus WorldDEM-30'un herhangi bir kullanımından doğan hiçbir sorumluluk üstlenmez.",
    kaynak: 'Copernicus DEM EULA, Madde 6(c), Türkçesi',
  },
];
