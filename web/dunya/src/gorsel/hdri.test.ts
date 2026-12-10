// hdriIsle sınaması (gorsel/hdri.ts): sentetik eşdikdörtgen gökte güneşi ayırma, ufuk altını zeminle
// değiştirme, gök aydınlığı ve döndürme işareti. Gerçek HDRI (P3) yerine yapısı bilinen bir gök kurulur:
// 1°/piksel, düzgün gök L0, 3 × 3 piksellik bir güneş. Tarayıcıdaki uçtan uca sınama: senaryo cekirdek'in
// gunesTesti adımı (aynı sentetik gök, gerçek PMREM ve arka plan çizimi).
import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { OGLE_IZGARA_AZIMUTU, parlaklik } from './gunes.ts';
import { hdriIsle } from './hdri.ts';

const DERECE = Math.PI / 180;
const W = 360;
const H = 180;
/** Düzgün gök (doğrusal sRGB) */
const L0 = [0.5, 0.7, 1.0] as const;
/** Ufuk altının başlangıçtaki değeri (pure sky HDRI'de anlamsız; değiştirilmeli) */
const ALT = [0.05, 0.05, 0.05] as const;
const ALBEDO: [number, number, number] = [0.24, 0.2, 0.15];

const yakin = (a: number, b: number, tol: number, ileti = '') => assert.ok(Math.abs(a - b) <= tol, `${ileti} ${a} ≉ ${b} (±${tol})`);

/** Dosya sırasında (satır 0 başucu) pikselin yükseklik açısı ve katı açısı: hdri.ts ile aynı tanım */
const yukseklik = (r: number) => (0.5 - (r + 0.5) / H) * Math.PI;
const katiAci = (r: number) => ((2 * Math.PI) / W) * (Math.PI / H) * Math.cos(yukseklik(r));

/**
 * Güneş merkezi (sutun, satir); 3 × 3 blokta merkez en parlak. Güneşin fazlalık aydınlığı (L − L0)·dΩ
 * toplamı her kanalda E·renk olacak biçimde dağıtılır. Döner: veri ve beklenen güneş RGB aydınlığı.
 */
function sentetikGok(sutun: number, satir: number, E: number, renk: readonly number[]) {
  const veri = new Float32Array(W * H * 4);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const o = (c + r * W) * 4;
      const L = r < H / 2 ? L0 : ALT;
      veri[o] = L[0];
      veri[o + 1] = L[1];
      veri[o + 2] = L[2];
      veri[o + 3] = 1;
    }
  }
  // Ağırlıklar: merkez 0,6, kenar komşular 0,1 × 4 (köşeler boş); toplam 1
  const parcalar: [number, number, number][] = [[0, 0, 0.6], [-1, 0, 0.1], [1, 0, 0.1], [0, -1, 0.1], [0, 1, 0.1]];
  const beklenen = [0, 0, 0];
  for (const [dc, dr, w] of parcalar) {
    const c = sutun + dc;
    const r = satir + dr;
    const o = (c + r * W) * 4;
    for (let k = 0; k < 3; k++) {
      const fazla = (E * renk[k] * w) / katiAci(r);
      veri[o + k] = L0[k] + fazla;
      // Float32'ye yuvarlanmış değerden geri hesap (test kendi yuvarlamasıyla yanılmasın)
      beklenen[k] += (veri[o + k] - L0[k]) * katiAci(r);
    }
  }
  return { veri, beklenen };
}

/** HDRI çerçevesinde (dosya sırası) pikselin yönü: three equirectUv'nin tersi */
function pikselYonu(c: number, r: number): Vector3 {
  const fi = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
  const el = yukseklik(r);
  return new Vector3(Math.cos(el) * Math.cos(fi), Math.sin(el), Math.cos(el) * Math.sin(fi));
}

/**
 * three r187'nin arka plan ve ortam haritası örneklemesi: dünya yönü d için dokuda M·d okunur,
 * M = makeRotationFromEuler(rotation)ᵀ (WebGLBackground.js ve WebGLMaterials.js: "setFromMatrix4(...).transpose()";
 * PMREM bir çizim hedefi dokusu olduğu için −x çevirmesi uygulanmaz). Doku yönü → equirectUv (common.glsl):
 * u = atan(z, x)/2π + 0,5; v = asin(y)/π + 0,5; flipY doğru olduğu için v = 1 dosyanın ilk satırı.
 * Döner: dosya sırasında sütun ve satır (kesirli).
 */
function dunyadanPiksele(d: Vector3, donusY: number): { c: number; r: number } {
  const M = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0, donusY, 0))).transpose();
  const t = d.clone().applyMatrix3(M).normalize();
  const u = Math.atan2(t.z, t.x) / (2 * Math.PI) + 0.5;
  const v = Math.asin(Math.max(-1, Math.min(1, t.y))) / Math.PI + 0.5;
  return { c: u * W - 0.5, r: (1 - v) * H - 0.5 };
}

const RENK = [1.0, 0.95, 0.85];
const E = 40;

for (const [ad, sutun, satir] of [
  ['güneş 50,5° yükseklikte, kuzeyde (azimut ≈ 9,5°; dönüş ≈ −171°)', 99, 39],
  ['güneş 72,5° yükseklikte (yaz öğlesine yakın), güney-güneybatıda (azimut ≈ 210,5°; dönüş ≈ 30°)', 300, 17],
] as const) {
  test(`hdriIsle: ${ad}`, () => {
    const { veri, beklenen } = sentetikGok(sutun, satir, E, RENK);
    const eski = Float32Array.from(veri);
    const o = hdriIsle(veri, W, H, { hedefAzimutDerece: OGLE_IZGARA_AZIMUTU, zeminAlbedo: ALBEDO });

    // 1. Güneş yönü: en parlak piksel; yükseklik HDRI'nin kendi değeri (döndürme yüksekliği değiştirmez)
    yakin(o.gunesYukseklikDerece, yukseklik(satir) / DERECE, 1e-9, 'yükseklik');
    yakin(o.gunesYonu.y, Math.sin(yukseklik(satir)), 1e-9);

    // 2. Güneş ayrıldı: disk fazlalığı SunLight'a, pikseller halka düzeyine (L0)
    const beklenenE = parlaklik(beklenen[0], beklenen[1], beklenen[2]);
    yakin(o.gunesAydinligi, beklenenE, beklenenE * 1e-6, 'güneş aydınlığı');
    yakin(o.gunesAydinligi, E * parlaklik(RENK[0], RENK[1], RENK[2]), 1e-3, 'kurulan E');
    for (let k = 0; k < 3; k++) yakin(o.gunesRengi[k], beklenen[k] / beklenenE, 1e-6, `renk ${k}`);
    yakin(parlaklik(...o.gunesRengi), 1, 1e-9, 'renk parlaklığı 1');
    let enParlak = 0;
    for (let p = 0; p < W * (H / 2); p++) enParlak = Math.max(enParlak, parlaklik(veri[p * 4], veri[p * 4 + 1], veri[p * 4 + 2]));
    yakin(enParlak, parlaklik(L0[0], L0[1], L0[2]), 1e-6, 'gökte güneş kalmadı');
    // Güneşten uzak gök değişmedi
    const uzak = (0 + 80 * W) * 4;
    assert.deepEqual([...veri.subarray(uzak, uzak + 4)], [...eski.subarray(uzak, uzak + 4)]);

    // 3. Gökten yatay aydınlık: düzgün gökte ∫ L0·sin(e) dω = π·L0 (orta nokta kuralı, 1° adım)
    yakin(o.gokAydinligiYatay, Math.PI * parlaklik(L0[0], L0[1], L0[2]), 2e-3, 'gök yatay');
    for (let k = 0; k < 3; k++) yakin(o.ufukRengi[k], L0[k], 1e-6, `ufuk ${k}`);

    // 4. Ufuk altı Lambert zemin: L = albedo · (E_güneş·sin(a)·renk + E_gök) / π
    const sinA = Math.sin(yukseklik(satir));
    for (const r of [H / 2, H / 2 + 30, H - 1]) {
      for (const c of [0, 123, W - 1]) {
        const i = (c + r * W) * 4;
        for (let k = 0; k < 3; k++) {
          const gokK = Math.PI * L0[k]; // düzgün gökten yatay aydınlık (kanal başına)
          const zemin = (ALBEDO[k] * (beklenen[k] * sinA + gokK)) / Math.PI;
          yakin(veri[i + k], zemin, zemin * 3e-3, `zemin r${r} c${c} k${k}`);
        }
        assert.notEqual(veri[i], ALT[0], 'zemin değiştirilmeli');
      }
    }

    // 5. Döndürme: güneş öğle azimutuna (ızgarada 180,55°) gelir
    yakin(o.gunesAzimutDerece, OGLE_IZGARA_AZIMUTU, 1e-9, 'azimut');
    const g = pikselYonu(sutun, satir);
    const yatay = Math.atan2(g.x, -g.z) / DERECE;
    yakin(o.donusY / DERECE, (yatay < 0 ? yatay + 360 : yatay) - OGLE_IZGARA_AZIMUTU, 1e-9, 'dönüş açısı');
    // İşaret: three'nin örnekleme kuralıyla SunLight yönündeki dünya ışını dokuda güneş pikseline düşmeli
    const p = dunyadanPiksele(new Vector3(o.gunesYonu.x, o.gunesYonu.y, o.gunesYonu.z), o.donusY);
    yakin(p.c, sutun, 1e-6, 'sütun');
    yakin(p.r, satir, 1e-6, 'satır');
    // Ters işaret yanlış piksele düşer (sınama gerçekten ayırt ediyor)
    const ters = dunyadanPiksele(new Vector3(o.gunesYonu.x, o.gunesYonu.y, o.gunesYonu.z), -o.donusY);
    assert.ok(Math.abs(ters.c - sutun) > 5, `ters işaret de aynı piksele düştü: ${ters.c}`);

    // Doku: HalfFloat eşdikdörtgen, flipY (dosyanın ilk satırı başucu)
    assert.equal(o.kaynak, 'hdri');
    assert.equal(o.doku.flipY, true);
    assert.equal((o.doku.image as { width: number }).width, W);
    o.doku.dispose();
  });
}
