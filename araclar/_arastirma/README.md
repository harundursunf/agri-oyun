# Araştırmadan kurtarılan dosyalar (salt referans)

2026-12-10 araştırmalarının geçici klasöründen (scratchpad) kopyalandı; MIMARI.md §3'teki listenin
tamamı. Geçici klasör silinebileceği için burada duruyorlar.

- **Çalıştırılmazlar.** Hiçbir `npm` betiği, test ya da tsconfig bunlara bakmaz (`tsconfig.node.json`
  bu klasörü dışlar). İçlerindeki yollar ve URL'ler araştırma anına aittir.
- **Bakımı yapılmaz.** Gerçek araçlar `araclar/arazi/`, `araclar/yuzey/`, `araclar/model/` ve
  `araclar/dogrula/` altında yazılır; bunlar yalnız nasıl yapıldığını göstermek için.

| Dosya | Kaynak (scratchpad altında) | Ne işe yaradı | Kullanacak paket |
|---|---|---|---|
| `dem-oku.mjs` | `arazi/dem-oku.mjs` | DEM karosunun ızgarası, nodata, PixelIsPoint ve bilinen noktaların yüksekliği (MIMARI.md Ek A.2) | P2 |
| `karo-utm.mjs` | `arazi/karo-utm.mjs` | İl poligonuyla 1° DEM ve 3° WorldCover karolarının kesişimi; UTM dilimi doğrulaması | P2 |
| `worldcover-oku.mjs` | `arazi/worldcover-oku.mjs` | WorldCover karosundan pencere okuma ve sınıf yüzdeleri (§10.3 örtü yüzdeleri) | P3 |
| `s2-pencere.mjs` | `arazi/s2-pencere.mjs` | S2 RGBNIR kompozitinden HTTP aralık isteğiyle pencere okuyup PNG yazma | P3 |
| `s2-saray-6km.png` | `arazi/s2-saray-6km.png` | Ton eşleme için referans görüntü: saray çevresi, 6 km (§5.5) | P3 |
| `s2-agridagi-8km.png` | `arazi/s2-agridagi-8km.png` | Referans görüntü: Ağrı Dağı, 8 km; dağdaki kar ve dikiş izleri | P3 |
| `oyun-karakter.mjs` | `threejs-arastirma/araclar/oyun-karakter.mjs` | MakeHuman GLB → oyun GLB: malzeme düzeltme, WebP, meshopt (miro.glb ölçümü, Ek A.4) | P7 |
| `proxy_karsilastir.png` | `karakter/proxy_karsilastir.png` | MPFB proxy karşılaştırması (1591/1605 ile generic) | P7 |
| `goruntu.mjs` | `threejs-arastirma/deneme/goruntu.mjs` | Başsız Edge ile görüntü alma denemesi (SwiftShader bayrakları) | P1 |
| `olcum.html` | `threejs-arastirma/deneme/sayfa/olcum.html` | WebGLRenderer / WebGPURenderer çizim çağrısı ölçümü (§2 karar 1) | P1 (`web/test/renderer.html`) |
| `vite.config.ts` | `threejs-arastirma/vite-deneme/vite.config.ts` | Vite 8 çok sayfa denemesi (üst düzey `input`) | P1 |

Bulunamayan dosya yok: on bir dosyanın hepsi geçici klasörde vardı ve
`araclar/onbellek/_arastirma-yedek/` altındaki yedekle bayt bayt aynıydı.
