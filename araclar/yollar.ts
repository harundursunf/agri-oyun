// Araçların ortak yolları. Bütün araçlar yolları buradan alır; kendi başına yol kurmaz.
//
// Paketler ayrı git worktree'lerinde çalışır. Ham indirmeler (239 MB) her worktree'ye
// kopyalanmasın diye önbellek kökü AGRI_ONBELLEK ortam değişkeninden okunur:
//   AGRI_ONBELLEK=c:/agrioyun/araclar/onbellek npm run arazi
// Değişken yoksa <depo>/araclar/onbellek kullanılır.

import path from 'node:path';

/** Bu dosyanın bulunduğu çalışma ağacının kökü (worktree'de o worktree'nin kökü). */
export const DEPO_KOKU = path.resolve(import.meta.dirname, '..');

export const ARACLAR = path.join(DEPO_KOKU, 'araclar');
/** Elle yazılan veri: bolgeler.json, saray-olculer.json … (git'te) */
export const ARAC_VERI = path.join(ARACLAR, 'veri');

/** Ham indirmeler (git dışı). AGRI_ONBELLEK verilmişse o. */
export const ONBELLEK = process.env.AGRI_ONBELLEK
  ? path.resolve(process.env.AGRI_ONBELLEK)
  : path.join(ARACLAR, 'onbellek');

/** Vite publicDir: dosya adları hash'lenmez. */
export const STATIK = path.join(DEPO_KOKU, 'statik');
/** Üretilen dünya verisi kökü (git dışı): statik/dunya/v1, statik/dunya/sentetik */
export const DUNYA_VERI = path.join(STATIK, 'dunya');
export const DUNYA_V1 = path.join(DUNYA_VERI, 'v1');
export const DUNYA_SENTETIK = path.join(DUNYA_VERI, 'sentetik');
export const MODEL = path.join(STATIK, 'model');

/** Vite kökü */
export const WEB = path.join(DEPO_KOKU, 'web');
export const DIST = path.join(DEPO_KOKU, 'dist');

/** Ölçüm, rapor, görüntü ve bulut çıktıları (git dışı) */
export const CIKTILAR = path.join(DEPO_KOKU, 'ciktilar');

export const DOGRULA = path.join(ARACLAR, 'dogrula');
/** Taşımadan önce alınmış 2B görüntüleri (git'te) */
export const TABAN = path.join(DOGRULA, 'taban');
export const SENARYOLAR = path.join(DOGRULA, 'senaryolar');

/** Göreli yolu depo köküne göre mutlak yapar; mutlaksa olduğu gibi döner. */
export function depoYolu(yol: string): string {
  return path.isAbsolute(yol) ? yol : path.join(DEPO_KOKU, yol);
}
