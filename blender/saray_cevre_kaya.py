"""İshak Paşa Sarayı Çevresi 2b — Kapı Önündeki Kayalık Tepe (Yüksek Detay, ÇEVRE 2b).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_cevre_kaya.py -- \\
    --cikti out/saray-cevre-kaya --gorsel ciktilar/saray-cevre

Ölçü ve kaynaklar:
  - OSM: way 1552243787 (natural=bare_rock), x: 10,35..49,22 m, y: -18,16..+5,72 m
  - Yükseklik haritası: belgeler/saray/cevre-yukseklik.{json,bin}
  - Renk: 027 fotoğrafı kaya bölgesi ortanca RGB (88,79,78 / #584f4e gölge, #7c756c gri-bej ana ton)
  - Fotoğraflar: 027, 079, 016, 017, 037
"""

import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import (
    Orgu, bulutlu_gok_kur, carp_nesne_ekle, cephe_tas_malzeme,
    doku_malzeme, duz_malzeme, glb_disa_aktar, orgu_nesne,
)
from saray_kapi import cumle_kapisi_kur, kapi_malzemeleri_kur
from saray_dogu_cephe import dogu_cephe_kur
from saray_guney_cephe import guney_cephe_kur
from saray_cevre_meydan import YukseklikHaritasi, cevre_meydan_kur


KAYA_POLIGON = [
    (28.73, -18.16), (40.61, -16.86), (49.22, -10.25), (48.55, -3.96),
    (44.78, 2.39), (37.85, 5.72), (25.48, 5.46), (16.87, 3.68),
    (12.80, 1.61), (11.35, -1.95), (11.65, -7.01), (14.20, -10.97),
]


def _hash2(ix, iy):
    n = (ix * 374761393 + iy * 668265263) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0x1000000)


def _gurultu2(x, y):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = _hash2(ix, iy)
    b = _hash2(ix + 1, iy)
    c = _hash2(ix, iy + 1)
    d = _hash2(ix + 1, iy + 1)
    return (a * (1.0 - ux) + b * ux) * (1.0 - uy) + (c * (1.0 - ux) + d * ux) * uy


def _fbm(x, y):
    v = 0.0
    amp = 0.55
    freq = 1.0
    for _ in range(4):
        v += amp * (_gurultu2(x * freq, y * freq) * 2.0 - 1.0)
        freq *= 2.05
        amp *= 0.48
    return v


def poligon_icinde_mi(x, y, poly):
    ic = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1):
            ic = not ic
    return ic


def poligon_mesafe(x, y, poly):
    """İçerideyse +, dışarıdaysa - en yakın kenar mesafesi (m)."""
    min_d2 = 1e18
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / max(L2, 1e-12)))
        px, py = x1 + t * dx, y1 + t * dy
        d2 = (x - px) ** 2 + (y - py) ** 2
        if d2 < min_d2:
            min_d2 = d2
    d = math.sqrt(min_d2)
    return d if poligon_icinde_mi(x, y, poly) else -d


def yarik_alani(x, y):
    """Dikey yarık/çatlak yoğunluğu [0..1]: 1 = derin yarık dibi, 0 = sağlam kaya."""
    # İki kesişen çatlak ağı (yaklaşık K-G ve D-B kırık hatları)
    c1 = abs(_fbm(x * 0.24 + 1.3, y * 0.14 - 2.1))
    c2 = abs(_fbm(x * 0.15 - 4.7, y * 0.27 + 5.2))
    m = min(c1, c2)
    if m >= 0.13:
        return 0.0
    t = 1.0 - (m / 0.13)
    return t * t


def kaya_yuksekligi_ve_yarik(yh, x, y, d_ic):
    zb = yh.z(x, y)
    if d_ic <= -0.15:
        return zb - 1.25, 0.0
    env = min(1.0, max(0.0, (d_ic + 0.15) / 5.0)) ** 0.68
    sirt1 = math.exp(-((x - 29.5) ** 2 / 145.0 + (y + 5.0) ** 2 / 68.0))
    sirt2 = math.exp(-((x - 41.0) ** 2 / 85.0 + (y + 7.5) ** 2 / 55.0))
    ham_h = (4.9 * sirt1 + 3.5 * sirt2 + 1.7) * env

    # Belirgin jeolojik katman basamakları (eğimli tabaka + keskin basamak)
    tabaka_in = ham_h + 0.11 * x + 0.05 * y + 0.30 * _fbm(x * 0.18, y * 0.18)
    basamak = 0.72
    faz = (tabaka_in % basamak) / basamak
    keskin_faz = 0.5 + 0.5 * math.tanh((faz - 0.5) * 6.0)
    katmanli = math.floor(tabaka_in / basamak) * basamak + keskin_faz * basamak
    dh = 0.58 * katmanli + 0.42 * ham_h + 0.55 * env * _fbm(x * 0.45 + 3.1, y * 0.45 - 1.7)

    # 0,3–1,0 m derinlikte dikey yarıklar
    yarik = yarik_alani(x, y) * env
    dh -= 0.95 * yarik
    return zb - 0.35 * (1.0 - env) + max(0.0, dh), yarik


def devrilmis_levha_ekle(g, m, cx, cy, cz, rx, ry, kalinlik, egim_rad, yon_rad, seed):
    """Keskin kenarlı kırık/devrilmiş kaya levhası (5 kenarlı eğik plaka)."""
    rng = random.Random(seed)
    c_y, s_y = math.cos(yon_rad), math.sin(yon_rad)
    c_e, s_e = math.cos(egim_rad), math.sin(egim_rad)

    def xform(lx, ly, lz):
        # Önce X ekseninde eğim (devrilme), sonra Z ekseninde yön
        ey = ly * c_e - lz * s_e
        ez = ly * s_e + lz * c_e
        wx = cx + lx * c_y - ey * s_y
        wy = cy + lx * s_y + ey * c_y
        wz = cz + ez
        return (wx, wy, wz)

    alt, ust = [], []
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0) + rng.uniform(-0.22, 0.22)
        rr = rng.uniform(0.65, 1.05)
        lx, ly = math.cos(ang) * rx * rr, math.sin(ang) * ry * rr
        alt.append(xform(lx, ly, -kalinlik * 0.6))
        ust.append(xform(lx * 0.92, ly * 0.92, kalinlik * 0.4))

    ton = rng.uniform(0.72, 0.96)
    col = (ton, ton * 0.97, ton * 0.92, 1.0)
    for k in range(5):
        k2 = (k + 1) % 5
        g.dortgen(m, alt[k], alt[k2], ust[k2], ust[k], 1.5, col=col)
    g.dortgen(m, ust[0], ust[1], ust[2], ust[3], 1.5, col=col)
    g.dortgen(m, ust[0], ust[3], ust[4], ust[4], 1.5, col=col)


def ot_kumesi_ekle(g, cx, cy, cz, yaricap, seed):
    """Kaya dibinde düzensiz yıldız/küme ot öbeği (4-5 çapraz tutam)."""
    rng = random.Random(seed)
    n_tutam = 4
    for k in range(n_tutam):
        ang = k * (math.pi / n_tutam) + rng.uniform(-0.3, 0.3)
        r = yaricap * rng.uniform(0.65, 1.15)
        h = rng.uniform(0.18, 0.34)
        dx, dy = math.cos(ang) * r, math.sin(ang) * r
        col = (rng.uniform(0.78, 0.95), rng.uniform(0.82, 0.96), rng.uniform(0.66, 0.80), 1.0)
        g.dortgen(
            'zemin_ot',
            (cx - dx, cy - dy, cz - 0.04),
            (cx + dx, cy + dy, cz - 0.04),
            (cx + dx * 0.75, cy + dy * 0.75, cz + h),
            (cx - dx * 0.75, cy - dy * 0.75, cz + h),
            1.0, col=col,
        )


def cevre_kaya_kur(kok):
    yh = YukseklikHaritasi(kok)
    g = Orgu()
    baglam = Orgu()

    # ─── 1. Yüksek Çözünürlüklü Kayalık Tepe (0,30 m ızgara ≈ 15–18 bin üçgen) ───
    x0, x1, adim = 10.8, 49.8, 0.30
    y0, y1 = -18.8, 6.2
    nx = int(round((x1 - x0) / adim))
    ny = int(round((y1 - y0) / adim))

    nokta = [[None] * (nx + 1) for _ in range(ny + 1)]
    renk = [[(0.88, 0.86, 0.82, 1.0)] * (nx + 1) for _ in range(ny + 1)]

    for j in range(ny + 1):
        y = y0 + j * adim
        for i in range(nx + 1):
            x = x0 + i * adim
            d_ic = poligon_mesafe(x, y, KAYA_POLIGON)
            z, yarik = kaya_yuksekligi_ve_yarik(yh, x, y, d_ic)
            nokta[j][i] = (x, y, z)
            # 027 renk uyumu: gri-bej + koyu yarıklar + yer yer sarımsı-kahve lekeler
            baz = 0.82 + 0.18 * _gurultu2(x * 0.45 + 7.0, y * 0.45)
            sari = max(0.0, _gurultu2(x * 0.18 - 2.0, y * 0.18 + 4.0) - 0.55) * 1.4
            yarik_koyu = 1.0 - 0.58 * yarik
            if d_ic < 1.0:
                yarik_koyu *= 0.85
            r = min(1.0, baz * (1.0 + 0.14 * sari) * yarik_koyu)
            gr = min(1.0, baz * (0.98 + 0.06 * sari) * yarik_koyu)
            b = min(1.0, baz * (0.94 - 0.10 * sari) * yarik_koyu)
            renk[j][i] = (r, gr, b, 1.0)

    aktif = [[False] * nx for _ in range(ny)]
    for j in range(ny):
        for i in range(nx):
            mx = x0 + (i + 0.5) * adim
            my = y0 + (j + 0.5) * adim
            if poligon_mesafe(mx, my, KAYA_POLIGON) > -0.25:
                aktif[j][i] = True
                p00, p10 = nokta[j][i], nokta[j][i + 1]
                p11, p01 = nokta[j + 1][i + 1], nokta[j + 1][i]
                g.dortgen('kaya_ana', p00, p10, p11, p01, 2.5, col=renk[j][i])

    # Dış sınır etekleri (-1,5 m)
    etek_der = 1.50
    for j in range(ny):
        for i in range(nx):
            if not aktif[j][i]:
                continue
            kenarlar = []
            if j == 0 or not aktif[j - 1][i]:
                kenarlar.append((nokta[j][i], nokta[j][i + 1]))
            if j == ny - 1 or not aktif[j + 1][i]:
                kenarlar.append((nokta[j + 1][i + 1], nokta[j + 1][i]))
            if i == 0 or not aktif[j][i - 1]:
                kenarlar.append((nokta[j + 1][i], nokta[j][i]))
            if i == nx - 1 or not aktif[j][i + 1]:
                kenarlar.append((nokta[j][i + 1], nokta[j + 1][i + 1]))
            for a, b in kenarlar:
                g.dortgen('kaya_ana', (a[0], a[1], a[2] - etek_der),
                          (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.62, 0.60, 0.57, 1.0))

    # ─── 2. Devrilmiş Kaya Levhaları & Düzensiz Ot Kümeleri ───
    rng = random.Random(712)
    levha_say = 0
    for _ in range(140):
        bx = rng.uniform(12.5, 48.0)
        by = rng.uniform(-17.5, 4.8)
        d_ic = poligon_mesafe(bx, by, KAYA_POLIGON)
        if 0.2 <= d_ic <= 5.5:
            bz, _ = kaya_yuksekligi_ve_yarik(yh, bx, by, d_ic)
            sc = rng.uniform(0.75, 1.55)
            devrilmis_levha_ekle(
                g, 'kaya_ana', bx, by, bz + 0.12,
                sc * 1.15, sc * 0.80, rng.uniform(0.32, 0.65),
                rng.uniform(0.25, 0.78), rng.uniform(0.0, 2.0 * math.pi),
                950 + levha_say,
            )
            levha_say += 1
            if levha_say >= 28:
                break

    # Kaya dibinde düzensiz ot kümeleri (dörtgen yamalar yerine)
    ot_say = 0
    for _ in range(160):
        ox = rng.uniform(12.0, 48.0)
        oy = rng.uniform(-17.5, 5.0)
        d_ic = poligon_mesafe(ox, oy, KAYA_POLIGON)
        if 0.15 <= d_ic <= 2.4:
            oz, _ = kaya_yuksekligi_ve_yarik(yh, ox, oy, d_ic)
            ot_kumesi_ekle(g, ox, oy, oz, rng.uniform(0.45, 0.85), 1200 + ot_say)
            ot_say += 1
            if ot_say >= 24:
                break

    # ─── 3. Çarpışma Kutuları (carp_*, 6 adet ≤ 8) ───
    carp = [
        ('carp_kaya_bati', (11.35, -10.5, -0.5), (19.5, 3.0, 4.4)),
        ('carp_kaya_orta_g', (19.5, -17.5, -0.5), (32.0, -5.0, 6.4)),
        ('carp_kaya_orta_k', (19.5, -5.0, -2.5), (32.0, 5.2, 6.0)),
        ('carp_kaya_dogu_g', (32.0, -16.8, -0.5), (44.0, -4.0, 6.0)),
        ('carp_kaya_dogu_k', (32.0, -4.0, -2.5), (44.0, 5.5, 4.7)),
        ('carp_kaya_uc', (44.0, -11.0, -1.5), (49.2, 2.5, 4.4)),
    ]

    # ─── 4. Render Bağlamı: Gerçek Oyun Arazisi (GLB'ye GİRMEZ) ───
    a_adim = 3.0
    ax0, ax1, ay0, ay1 = -165.0, 165.0, -165.0, 120.0
    anx = int((ax1 - ax0) / a_adim)
    any_ = int((ay1 - ay0) / a_adim)
    apts = [[(ax0 + i * a_adim, ay0 + j * a_adim, yh.z(ax0 + i * a_adim, ay0 + j * a_adim))
             for i in range(anx + 1)] for j in range(any_ + 1)]
    for j in range(any_):
        for i in range(anx):
            baglam.dortgen('arazi_toprak', apts[j][i], apts[j][i + 1], apts[j + 1][i + 1], apts[j + 1][i], 8.0)

    return g, baglam, carp


def blender_calistir():
    import bpy
    import mathutils

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    CIKTI = os.path.abspath(sec('cikti', 'out/saray-cevre-kaya'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-cevre'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-cevre-kaya]', *a, flush=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = cevre_kaya_kur(KOK)
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 25000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 25000')

    malzemeler = kapi_malzemeleri_kur(bpy, DOKU_KOK)
    malzemeler['tas_cephe'] = cephe_tas_malzeme(bpy, DOKU_KOK)
    # 027 gri-bej ton (pembe değil): rock_06 nötr gri-bej
    malzemeler['kaya_ana'] = doku_malzeme(bpy, 'kaya_ana', 'rock_06', '#7c756c', 0.95, DOKU_KOK)
    malzemeler['zemin_ot'] = duz_malzeme(bpy, 'zemin_ot', '#5c6440', 0.96)
    malzemeler['parke_tasi'] = doku_malzeme(bpy, 'parke_tasi', 'cobblestone_floor_09', '#9c9892', 0.90, DOKU_KOK)
    malzemeler['asfalt_yol'] = doku_malzeme(bpy, 'asfalt_yol', 'asphalt_02', '#525458', 0.92, DOKU_KOK)
    malzemeler['beton_bordur'] = duz_malzeme(bpy, 'beton_bordur', '#aba69e', 0.88)
    malzemeler['lamba_cam'] = duz_malzeme(bpy, 'lamba_cam', '#f2ebd9', 0.20)
    malzemeler['tabela_yuz'] = duz_malzeme(bpy, 'tabela_yuz', '#3b5949', 0.55)
    malzemeler['arazi_toprak'] = duz_malzeme(bpy, 'arazi_toprak', '#8c7a64', 0.96)
    malzemeler['cati_koyu'] = duz_malzeme(bpy, 'cati_koyu', '#2f3338', 0.58, metalik=0.35)
    malzemeler['cam_koruma'] = duz_malzeme(bpy, 'cam_koruma', '#5a636d', 0.12, metalik=0.10)

    kaya_obj, _ = orgu_nesne(bpy, 'saray_cevre_kaya', orgu, malzemeler)
    orgu_nesne(bpy, 'arazi_baglam', baglam, malzemeler)

    kapi_orgu, _, _ = cumle_kapisi_kur()
    orgu_nesne(bpy, 'cumle_kapisi_baglam', kapi_orgu, malzemeler)
    dogu_orgu, _, _ = dogu_cephe_kur()
    orgu_nesne(bpy, 'dogu_cephe_baglam', dogu_orgu, malzemeler)
    guney_orgu, _, _ = guney_cephe_kur()
    orgu_nesne(bpy, 'guney_cephe_baglam', guney_orgu, malzemeler)
    meydan_orgu, _, _ = cevre_meydan_kur(KOK)
    orgu_nesne(bpy, 'cevre_meydan_baglam', meydan_orgu, malzemeler)

    export_nesneler = [kaya_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()
    glb_yol = os.path.join(CIKTI, 'saray-cevre-kaya.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, kaya_obj)
    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {n_ucgen} üçgen)')

    for o in export_nesneler:
        if o.name.startswith('carp_'):
            o.hide_render = True

    scene = bulutlu_gok_kur(bpy)
    sun_o = bpy.data.objects.get('Gunes')
    if sun_o and sun_o.data:
        sun_o.data.energy = 2.8
        sun_o.data.angle = math.radians(1.5)
        sun_o.rotation_euler = (math.radians(52.0), math.radians(10.0), math.radians(-50.0))

    cam_d = bpy.data.cameras.new('Kamera')
    cam_o = bpy.data.objects.new('Kamera', cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def cek(ad, pos, hedef, lens=32.0):
        cam_o.location = pos
        yon = mathutils.Vector(hedef) - mathutils.Vector(pos)
        cam_o.rotation_euler = yon.to_track_quat('-Z', 'Y').to_euler()
        cam_d.type = 'PERSP'
        cam_d.lens = lens
        yol = os.path.join(GORSEL, ad)
        scene.render.filepath = yol
        bpy.ops.render.render(write_still=True)
        yaz('Render alındı:', yol)

    # 027: Fotoğrafla eşleşen GD yüksek kadraj (Harem sol, kapı orta-sağ, kayalık sağ ön)
    cek('027_kaya.png', (56.0, -96.0, 26.5), (-38.0, -10.0, 3.5), lens=36.0)
    # 079: Kayalık sırtın doğusundan kapı önü panorama
    cek('079_kaya.png', (42.0, -8.0, 12.5), (-2.0, -6.0, 4.0), lens=24.0)
    # 016: Kuzeydoğudan bakış (doğu cephe + kayalık tepe + trafo direği)
    cek('016_kaya.png', (45.0, 62.0, 10.0), (-5.0, 5.0, 3.0), lens=34.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['027_kaya.png', '079_kaya.png', '016_kaya.png'],
    }
    with open(os.path.join(CIKTI, 'saray-cevre-kaya.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        kok = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        g, baglam, carp = cevre_kaya_kur(kok)
        print('Üçgen (çevre kaya):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(),
              'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
