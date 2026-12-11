// Doku katmanı çözücü işçi (MIMARI.md §6.1, varlik.dokuDizisi). P1.
//
// İstek: { kimlik, url, boy }. JPG/WebP/PNG'yi indirir, createImageBitmap ile çözer (renk uzayı dönüşümü ve
// ön çarpma yok; boy × boy'a ölçekler; dikeyde çevirir: three'nin flipY'li doku UV düzeniyle aynı olsun
// diye, çünkü DataArrayTexture yüklenirken WebGL flipY uygulayamaz), OffscreenCanvas'tan RGBA okur ve
// tamponu aktararak (kopyasız) geri yollar.

interface Istek { kimlik: number; url: string; boy: number }
type Yanit = { kimlik: number; veri: Uint8ClampedArray } | { kimlik: number; hata: string };

const ic = self as unknown as Worker;
let tuval: OffscreenCanvas | null = null;
let baglam: OffscreenCanvasRenderingContext2D | null = null;

async function coz(i: Istek): Promise<Uint8ClampedArray> {
  const yanit = await fetch(i.url);
  if (!yanit.ok) throw new Error(`${i.url}: HTTP ${yanit.status}`);
  const resim = await createImageBitmap(await yanit.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    imageOrientation: 'flipY',
    resizeWidth: i.boy,
    resizeHeight: i.boy,
    resizeQuality: 'high',
  });
  try {
    if (!tuval || tuval.width !== i.boy || tuval.height !== i.boy) {
      tuval = new OffscreenCanvas(i.boy, i.boy);
      baglam = tuval.getContext('2d', { willReadFrequently: true, alpha: true });
    }
    if (!baglam) throw new Error('OffscreenCanvas 2B bağlamı açılamadı');
    baglam.clearRect(0, 0, i.boy, i.boy);
    baglam.drawImage(resim, 0, 0);
    return baglam.getImageData(0, 0, i.boy, i.boy).data;
  } finally {
    resim.close();
  }
}

ic.onmessage = (e: MessageEvent<Istek>) => {
  const i = e.data;
  coz(i).then(
    (veri) => ic.postMessage({ kimlik: i.kimlik, veri } satisfies Yanit, [veri.buffer]),
    (h: unknown) => ic.postMessage({ kimlik: i.kimlik, hata: h instanceof Error ? h.message : String(h) } satisfies Yanit),
  );
};
