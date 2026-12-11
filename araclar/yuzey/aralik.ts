// S2 RGBNIR kompozitini (her karo ≈ 600 MB, COG) İNDİRMEDEN okumak için HTTP aralık isteği kaynağı.
//
// geotiff'in kaynak arayüzünü (fetch(slices) → ArrayBuffer[]) gerçekler ve okunan her aralığı diskte saklar
// ("pencere önbelleği", AGRI_ONBELLEK/<s2.onbellek>/<karo>/). Aynı aralık ikinci kez ağa gitmez; iki ardışık üretimden
// ikincisi ağa hiç çıkmaz. geotiff.fromUrl'in kullandığı kaynakla aynı istekleri atar; fark yalnız disk önbelleği ve
// sayaçlardır.
//
// - Küçük istekler (≤ BLOK bayt; IFD alanları, TileOffsets öğeleri) BLOK'a hizalı bloklardan karşılanır: geotiff 3
//   karo ofsetlerini öğe öğe (8 bayt) istiyor; blok olmasa her karo için ayrı bir küçük HTTP isteği giderdi.
// - Büyük istekler (karo verisi) tam aralığıyla istenir ve '<ofset>-<uzunluk>.bin' olarak saklanır.
// - Aynı anda en çok ES_ZAMANLI ağ isteği; ağ hatasında yeniden denenir.
// - Sayaçlar: bu çalıştırmada ağdan inen bayt, önbellekten okunan bayt ve bu çalıştırmanın KULLANDIĞI aralıkların
//   toplamı (soğuk önbellekle inecek olan miktar). Kullanılan aralıkların içerik özeti girdi parmak izidir.
//
// İndirilen baytlar güvenilmez veridir: yalnız geotiff tarafından ayrıştırılır.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DogrulamaHatasi, yenidenDene, KULLANICI_ARACI } from './indir.ts';

export const BLOK = 64 * 1024;
export const ES_ZAMANLI = 6;

export interface Dilim { offset: number; length: number }

/** Bütün aralık kaynaklarının ortak sayaçları */
export interface AralikSayaci {
  agBayt: number;
  agIstek: number;
  onbellekBayt: number;
}
export const SAYAC: AralikSayaci = { agBayt: 0, agIstek: 0, onbellekBayt: 0 };

let etkin = 0;
const kuyruk: (() => void)[] = [];
async function sirayaGir(): Promise<void> {
  if (etkin < ES_ZAMANLI) {
    etkin++;
    return;
  }
  await new Promise<void>((devam) => kuyruk.push(devam));
}
function sirayiBirak(): void {
  const sonraki = kuyruk.shift();
  if (sonraki) sonraki();
  else etkin--;
}

/** Ağdan tek aralık (206 zorunlu). Toplam dosya boyunu Content-Range'den döner. */
async function araligiGetir(url: string, ofset: number, uzunluk: number): Promise<{ veri: Uint8Array; toplam: number | null; etag: string | null }> {
  await sirayaGir();
  try {
    return await yenidenDene(`${path.basename(url)} [${ofset}+${uzunluk}]`, async () => {
      const yanit = await fetch(url, { headers: { Range: `bytes=${ofset}-${ofset + uzunluk - 1}`, 'User-Agent': KULLANICI_ARACI } });
      // 4xx (yok, izin yok, aralık dışı) yeniden denenmez
      if (yanit.status >= 400 && yanit.status < 500) throw new DogrulamaHatasi(`HTTP ${yanit.status}`);
      if (yanit.status !== 206) throw new Error(`HTTP ${yanit.status} (206 bekleniyordu; aralık isteği desteklenmiyor olabilir)`);
      const veri = new Uint8Array(await yanit.arrayBuffer());
      const cr = yanit.headers.get('content-range') ?? '';
      const m = /\/(\d+)\s*$/.exec(cr);
      SAYAC.agBayt += veri.byteLength;
      SAYAC.agIstek++;
      return { veri, toplam: m ? Number(m[1]) : null, etag: yanit.headers.get('etag') };
    });
  } finally {
    sirayiBirak();
  }
}

interface KaynakBilgisi { url: string; toplamBayt: number | null; etag: string | null }

/** geotiff kaynak arayüzü: fetch(slices, signal) → ArrayBuffer[]; fileSize; close() */
export class OnbellekliAralikKaynagi {
  readonly url: string;
  readonly dizin: string;
  /** bu çalıştırmada kullanılan aralıklar: anahtar → bayt */
  readonly kullanilan = new Map<string, number>();
  private bilgi: KaynakBilgisi;
  private readonly ucustakiler = new Map<string, Promise<Uint8Array>>();

  constructor(url: string, dizin: string) {
    this.url = url;
    this.dizin = dizin;
    fs.mkdirSync(dizin, { recursive: true });
    const by = path.join(dizin, 'kaynak.json');
    this.bilgi = fs.existsSync(by) ? (JSON.parse(fs.readFileSync(by, 'utf8')) as KaynakBilgisi) : { url, toplamBayt: null, etag: null };
  }

  get fileSize(): number | null {
    return this.bilgi.toplamBayt;
  }
  get etag(): string | null {
    return this.bilgi.etag;
  }

  async close(): Promise<void> {}

  async fetch(dilimler: Dilim[], _sinyal?: AbortSignal): Promise<ArrayBuffer[]> {
    return Promise.all(dilimler.map(async (d) => {
      const b = await this.dilim(d.offset, d.length);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    }));
  }

  private async dilim(ofset: number, uzunluk: number): Promise<Uint8Array> {
    if (uzunluk > BLOK) return this.parca(`r${ofset}-${uzunluk}`, ofset, uzunluk);
    // küçük istek: hizalı bloklardan
    const ilk = Math.floor(ofset / BLOK);
    const son = Math.floor((ofset + uzunluk - 1) / BLOK);
    const sonuc = new Uint8Array(uzunluk);
    let yazilan = 0;
    for (let b = ilk; b <= son; b++) {
      let blokBoyu = BLOK;
      const toplam = this.bilgi.toplamBayt;
      if (toplam !== null) blokBoyu = Math.max(0, Math.min(BLOK, toplam - b * BLOK));
      if (blokBoyu === 0) break;
      const blok = await this.parca(`b${b}`, b * BLOK, blokBoyu);
      const bas = Math.max(ofset, b * BLOK) - b * BLOK;
      const bit = Math.min(ofset + uzunluk, b * BLOK + blok.byteLength) - b * BLOK;
      if (bit > bas) {
        sonuc.set(blok.subarray(bas, bit), yazilan);
        yazilan += bit - bas;
      }
    }
    return yazilan === uzunluk ? sonuc : sonuc.subarray(0, yazilan);
  }

  /** Önbellekten ya da ağdan; aynı anahtar için uçuştaki istek paylaşılır. */
  private parca(anahtar: string, ofset: number, uzunluk: number): Promise<Uint8Array> {
    const ucusta = this.ucustakiler.get(anahtar);
    if (ucusta) return ucusta;
    const s = (async () => {
      const yol = path.join(this.dizin, `${anahtar}.bin`);
      let veri: Uint8Array;
      if (fs.existsSync(yol)) {
        veri = new Uint8Array(await fs.promises.readFile(yol));
        SAYAC.onbellekBayt += veri.byteLength;
      } else {
        const g = await araligiGetir(this.url, ofset, uzunluk);
        veri = g.veri;
        if (g.toplam !== null && (this.bilgi.toplamBayt !== g.toplam || this.bilgi.etag !== g.etag)) {
          if (this.bilgi.toplamBayt !== null && this.bilgi.toplamBayt !== g.toplam) {
            throw new Error(`${this.url}: dosya boyu değişmiş (${this.bilgi.toplamBayt} → ${g.toplam}); önbellek ${this.dizin} silinmeli`);
          }
          this.bilgi = { url: this.url, toplamBayt: g.toplam, etag: g.etag };
          fs.writeFileSync(path.join(this.dizin, 'kaynak.json'), JSON.stringify(this.bilgi, null, 2) + '\n');
        }
        const gecici = `${yol}.part-${process.pid}`;
        await fs.promises.writeFile(gecici, veri);
        await fs.promises.rename(gecici, yol);
      }
      this.kullanilan.set(anahtar, veri.byteLength);
      return veri;
    })();
    this.ucustakiler.set(anahtar, s);
    s.finally(() => this.ucustakiler.delete(anahtar)).catch(() => {});
    return s;
  }

  /** Bu çalıştırmada kullanılan aralıkların toplam baytı (soğuk önbellekle ağdan inecek miktar) */
  kullanilanBayt(): number {
    let t = 0;
    for (const b of this.kullanilan.values()) t += b;
    return t;
  }

  /**
   * Kullanılan aralıkların parmak izi: anahtarlar sıralanır, her birinin içeriğinin sha256'sı ile birlikte
   * tek bir sha256'ya katılır. Aynı girdi baytları → aynı iz.
   */
  parmakIzi(): string {
    const h = crypto.createHash('sha256');
    for (const anahtar of [...this.kullanilan.keys()].sort()) {
      const icerik = fs.readFileSync(path.join(this.dizin, `${anahtar}.bin`));
      h.update(`${anahtar}:${crypto.createHash('sha256').update(icerik).digest('hex')}\n`);
    }
    return h.digest('hex');
  }
}
