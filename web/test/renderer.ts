// Çizici ölçümü (MIMARI.md §2 karar 1, Ek A.4). P1. araclar/_arastirma/olcum.html'den uyarlandı.
//
// N kutu (8 malzeme) + 256² köşeli bir düzlem; ısınma (150 kare + 0,5 s) sonrası 120 karenin ortalama CPU
// süresi (render() çağrısı; GPU'yu beklemez). Her kip ve N için ayrı çizici kurulur ve bırakılır.
//   /test/renderer.html?n=100,500,1000&kip=webgl,webgpu
// Kipler: webgl (WebGLRenderer), webgpu (WebGPURenderer; WebGPU yoksa kendi WebGL2 yedeğine düşer ve bu
// rapora yazılır), webgpu-gl (WebGPURenderer, forceWebGL). Sonuç: #sonuc, window.__olcum,
// <html data-durum="hazir|hata">. Başsız Edge'de WebGPU için --enable-unsafe-webgpu gerekir.
//
// Karar ölçütü: WebGPURenderer aynı N'de WebGLRenderer'dan hızlı çıkmadıkça WebGLRenderer kalır.

interface Sonuc { kip: string; arka: string; n: number; cpuMsKare: number; cizim: number }

type ThreeModulu = typeof import('three');

const p = new URLSearchParams(location.search);
const NLER = (p.get('n') ?? '100,500,1000').split(',').map(Number).filter((x) => x > 0);
const KIPLER = (p.get('kip') ?? 'webgl,webgpu').split(',');
const cikti = document.getElementById('sonuc') as HTMLPreElement;

async function olc(kip: string, N: number): Promise<Sonuc> {
  const webgl = kip === 'webgl';
  const T = (webgl ? await import('three') : await import('three/webgpu')) as unknown as ThreeModulu & {
    WebGPURenderer?: new (o: { forceWebGL?: boolean; antialias?: boolean }) => {
      init(): Promise<void>; render(s: unknown, k: unknown): void; setSize(w: number, h: number): void;
      dispose(): void; domElement: HTMLCanvasElement; info: { render: { drawCalls?: number; calls?: number } };
      backend: { isWebGPUBackend?: boolean };
    };
  };
  const r = webgl
    ? new T.WebGLRenderer({ antialias: false })
    : new T.WebGPURenderer!({ forceWebGL: kip === 'webgpu-gl', antialias: false });
  r.setSize(640, 360);
  document.body.append(r.domElement);
  if ('init' in r && typeof r.init === 'function') await r.init();

  const s = new T.Scene();
  const k = new T.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  k.position.set(0, 40, 80);
  k.lookAt(0, 0, 0);
  s.add(new T.HemisphereLight(0xffffff, 0x444444, 1));
  const isik = new T.DirectionalLight(0xffffff, 2);
  isik.position.set(5, 10, 3);
  s.add(isik);
  const geo = new T.BoxGeometry(1, 1, 1);
  const malzemeler = Array.from({ length: 8 }, (_, i) => new T.MeshStandardMaterial({ color: new T.Color().setHSL(i / 8, 0.5, 0.5) }));
  for (let i = 0; i < N; i++) {
    const m = new T.Mesh(geo, malzemeler[i % 8]);
    m.position.set((i % 40) * 2 - 40, 0, Math.floor(i / 40) * 2 - 40);
    s.add(m);
  }
  const duzlemGeo = new T.PlaneGeometry(200, 200, 255, 255).rotateX(-Math.PI / 2);
  const duzlemMalzeme = new T.MeshStandardMaterial({ color: 0x887755 });
  s.add(new T.Mesh(duzlemGeo, duzlemMalzeme));

  for (let i = 0; i < 150; i++) r.render(s, k);
  await new Promise((c) => setTimeout(c, 500));
  const K = 120;
  const t0 = performance.now();
  for (let i = 0; i < K; i++) {
    s.rotation.y += 0.001;
    r.render(s, k);
  }
  const cpu = (performance.now() - t0) / K;
  // WebGPURenderer'ın sayaçları setAnimationLoop dışında sıfırlanmıyor: tek karelik sayı için sıfırla ve çiz
  (r.info as { reset?: () => void }).reset?.();
  r.render(s, k);
  const bilgi = r.info.render as { drawCalls?: number; calls?: number };
  const arka = webgl ? 'WebGL2' : (r as { backend: { isWebGPUBackend?: boolean } }).backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2 (yedek)';
  const sonuc: Sonuc = { kip, arka, n: N, cpuMsKare: Number(cpu.toFixed(3)), cizim: bilgi.drawCalls ?? bilgi.calls ?? 0 };

  geo.dispose();
  duzlemGeo.dispose();
  duzlemMalzeme.dispose();
  for (const m of malzemeler) m.dispose();
  r.dispose();
  r.domElement.remove();
  return sonuc;
}

async function calistir(): Promise<void> {
  const sonuclar: Sonuc[] = [];
  for (const kip of KIPLER) {
    for (const n of NLER) {
      sonuclar.push(await olc(kip, n));
      cikti.textContent = sonuclar.map((x) => `${x.kip.padEnd(9)} ${x.arka.padEnd(15)} N=${String(x.n).padEnd(5)} CPU ${x.cpuMsKare.toFixed(2)} ms/kare  çizim ${x.cizim}`).join('\n');
    }
  }
  (window as unknown as { __olcum: unknown }).__olcum = {
    tarih: new Date().toISOString(), userAgent: navigator.userAgent, webgpu: 'gpu' in navigator, sonuclar,
  };
  document.documentElement.dataset.durum = 'hazir';
}

calistir().catch((h: unknown) => {
  console.error('çizici ölçümü:', h);
  cikti.textContent = `Hata: ${h instanceof Error ? h.message : String(h)}`;
  document.documentElement.dataset.durum = 'hata';
});
