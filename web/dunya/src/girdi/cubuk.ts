// Dokunmatik sanal çubuğun matematiği (MIMARI.md §6.7). Saf kod: DOM'a bağlı değil, Node'da test edilir.
//
// Çubuk dinamiktir: parmağın ilk değdiği yer merkez olur. Parmak yarıçapın dışına çıkarsa merkez parmağın
// ardından sürüklenir (topuz kenarda kalır). Ekran ekseni: dx sağa, dy aşağıya (piksel).
//
// Büyüklük b = uzaklık / yarıçap ∈ [0, 1]:
//   b < oluBolge          → hareket yok
//   oluBolge ≤ b < kosEsigi → yürüyüş; hareket büyüklüğü (b − oluBolge) / (kosEsigi − oluBolge), 0..1
//   b ≥ kosEsigi (%85)    → koşu; hareket büyüklüğü 1
// Açı ekranın yukarısından saat yönünde: yukarı = ileri (0), sağ = +π/2.

export interface CubukAyari {
  /** Topuzun gidebildiği en büyük uzaklık (CSS pikseli) */
  yaricap: number;
  /** Ölü bölge (yarıçap oranı) */
  oluBolge: number;
  /** Bu orandan ötesi koşu */
  kosEsigi: number;
}

export const CUBUK: CubukAyari = { yaricap: 56, oluBolge: 0.12, kosEsigi: 0.85 };

export interface CubukDurumu {
  /** −1..1, yukarı ileri */
  ileri: number;
  /** −1..1, sağ */
  sag: number;
  /** Ham büyüklük, 0..1 */
  buyukluk: number;
  /** Ekranın yukarısından saat yönünde (radyan) */
  aci: number;
  kos: boolean;
}

export function cubukDurumu(dx: number, dy: number, ayar: CubukAyari = CUBUK): CubukDurumu {
  const r = Math.hypot(dx, dy);
  const buyukluk = Math.min(1, r / ayar.yaricap);
  const aci = r > 0 ? Math.atan2(dx, -dy) : 0;
  if (buyukluk < ayar.oluBolge) return { ileri: 0, sag: 0, buyukluk, aci, kos: false };
  const kos = buyukluk >= ayar.kosEsigi;
  const hareket = kos ? 1 : (buyukluk - ayar.oluBolge) / (ayar.kosEsigi - ayar.oluBolge);
  return { ileri: Math.cos(aci) * hareket, sag: Math.sin(aci) * hareket, buyukluk, aci, kos };
}

/**
 * Parmak yarıçapın dışındaysa merkezi parmağa doğru sürükler. Yeni merkez döner (girdiyi değiştirmez).
 */
export function merkeziSurukle(
  merkez: { x: number; y: number }, parmak: { x: number; y: number }, yaricap: number,
): { x: number; y: number } {
  const dx = parmak.x - merkez.x;
  const dy = parmak.y - merkez.y;
  const r = Math.hypot(dx, dy);
  if (r <= yaricap) return { x: merkez.x, y: merkez.y };
  const k = (r - yaricap) / r;
  return { x: merkez.x + dx * k, y: merkez.y + dy * k };
}
