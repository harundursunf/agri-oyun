// S0 saplaması → P6. İçerik: yapı yerleştirme (MIMARI.md §6.8).
//
// Saplama: bolge.yapilar için GLB yerine taban ölçüsünde tel kafes kutu çizer (yalnız geliştirmede;
// sürüme girmez) ve fizik.yapiEkle'ye tek kutu verir. Kutunun yüksekliği 12 m [tahmin; görsel yer tutucu,
// gerçek ölçü değil]. GLB yükleme, carp_* düğümleri ve yerler.json P6'nın işi.

import { BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments } from 'three';
import { yonSahneDonusu } from '../../../../ortak/izgara.ts';
import type { AraziSistemi, DunyaBaglami, FizikDunyasi } from '../cekirdek/arayuzler.ts';

const YER_TUTUCU_YUKSEKLIK = 12; // tahmin: yalnız tel kafes için

export async function icerikKur(b: DunyaBaglami, fizik: FizikDunyasi, arazi: AraziSistemi): Promise<void> {
  const malzeme = new LineBasicMaterial({ color: 0x3a2f28 });
  for (const y of b.bolge.yapilar) {
    const zemin = arazi.yukseklik(y.konum.e, y.konum.n) ?? y.konum.h;
    const kutu = new LineSegments(
      new EdgesGeometry(new BoxGeometry(y.taban.en, YER_TUTUCU_YUKSEKLIK, y.taban.boy)),
      malzeme,
    );
    kutu.name = `yapi-${y.id}`;
    b.orijin.yerele({ e: y.konum.e, n: y.konum.n, h: zemin + YER_TUTUCU_YUKSEKLIK / 2 }, kutu.position);
    kutu.rotation.y = yonSahneDonusu(y.yon);
    b.sahne.add(kutu);
    b.orijin.kaydirmaDinle((fark) => kutu.position.add(fark));
    fizik.yapiEkle(
      y.id,
      [{ tur: 'kutu', merkez: [0, YER_TUTUCU_YUKSEKLIK / 2, 0], yarim: [y.taban.en / 2, YER_TUTUCU_YUKSEKLIK / 2, y.taban.boy / 2], donus: [0, 0, 0, 1] }],
      { e: y.konum.e, n: y.konum.n, h: zemin },
      y.yon,
    );
  }
}
