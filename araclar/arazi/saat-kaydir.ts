// Duvar saatini kaydırır: yalnız belirleyicilik denetimi ve testler için (oyunda ve üretimde kullanılmaz).
// Üretim çıktıları duvar saatine bağlıysa, saati kaydırılmış ikinci bir üretim farklı baytlar verir; denetle.ts
// --belirleyicilik ikinci üretimi böyle çalıştırır:
//   AGRI_SAAT_KAYMA_GUN=400 node --import <bu dosyanın URL'si> araclar/arazi/uret.ts ...
// Date.now() ve argümansız new Date() kayar; açık zaman damgasıyla kurulan tarihler ve performance.now() değişmez.

/** Kaydırılmış saati kurar; geri alma işlevini döndürür. */
export function saatiKaydir(ms: number): () => void {
  const Asil = globalThis.Date;
  const kaymis: DateConstructor = new Proxy(Asil, {
    construct(hedef, argumanlar, yeni) {
      return Reflect.construct(hedef, argumanlar.length === 0 ? [Asil.now() + ms] : argumanlar, yeni === kaymis ? hedef : yeni);
    },
    apply() {
      return new Asil(Asil.now() + ms).toString();
    },
    get(hedef, ad) {
      return ad === 'now' ? () => Asil.now() + ms : Reflect.get(hedef, ad);
    },
  });
  globalThis.Date = kaymis;
  return () => {
    globalThis.Date = Asil;
  };
}

const gun = Number(process.env.AGRI_SAAT_KAYMA_GUN ?? 0);
if (Number.isFinite(gun) && gun !== 0) saatiKaydir(gun * 86_400_000);
