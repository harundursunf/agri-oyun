// Oyuncunun ilerlemesi: basılan damgalar ve dededen kalan eşyalar.
// Şimdilik tarayıcıda (localStorage) tutulur; hesaplar gelince sunucuya taşınacak.
// Sıfırlamak için: http://localhost:3000/?sifirla

const ANAHTAR = 'agri-kayit-1';

function bos() {
  return { damgalar: {}, esyalar: {} };
}

function yukle() {
  try {
    if (new URLSearchParams(location.search).has('sifirla')) localStorage.removeItem(ANAHTAR);
    const k = JSON.parse(localStorage.getItem(ANAHTAR));
    return k && k.damgalar && k.esyalar ? k : bos();
  } catch {
    return bos();
  }
}

export const kayit = yukle();

function kaydet() {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(kayit));
  } catch {
    // Gizli sekme ya da dolu depolama: ilerleme bu oturumla sınırlı kalır
  }
}

export function damgala(id) {
  if (!kayit.damgalar[id]) kayit.damgalar[id] = new Date().toISOString();
  kaydet();
}

export function esyaAl(id) {
  if (!kayit.esyalar[id]) kayit.esyalar[id] = new Date().toISOString();
  kaydet();
}

export const damgaliMi = (id) => Boolean(kayit.damgalar[id]);
