// Site köküne göre adres. Dünya sayfası /dunya/ altında; statik/ (Vite publicDir) site kökünde sunulur.
// base './' (Capacitor) olduğu için mutlak '/' yolu kullanılmaz.
//   siteAdresi('dunya/v1/bolge/dogubayazit.json') → <kök>/dunya/v1/bolge/dogubayazit.json
//   siteAdresi('model/saray.glb')                 → <kök>/model/saray.glb

/** Dünya sayfası (web/dunya/index.html) site kökünün bir alt klasöründe */
const SITE_KOKU = new URL('../', location.href);

export function siteAdresi(yol: string): string {
  return new URL(yol.replace(/^\/+/, ''), SITE_KOKU).href;
}
