"""İshak Paşa Sarayı Çevresi 2 — Kapı Önündeki Kayalık Tepe (ÇEVRE 2).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_cevre_kaya.py -- \\
    --cikti out/saray-cevre-kaya --gorsel ciktilar/saray-cevre

Ölçü ve kaynaklar:
  - OSM: way 1552243787 (natural=bare_rock), x: 10,35..49,22 m, y: -18,16..+5,72 m
  - Yükseklik haritası: belgeler/saray/cevre-yukseklik.{json,bin}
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


# OSM way 1552243787 (natural=bare_rock) — batı kenarı meydan (x=11) ile çakışmasın diye x >= 11,35 kırpılır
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


def kaya_yuksekligi(yh, x, y, d_ic):
    zb = yh.z(x, y)
    if d_ic <= -0.2:
        return zb - 1.15
    env = min(1.0, max(0.0, (d_ic + 0.2) / 5.5)) ** 0.72
    # Ana sırt (x≈30, y≈-5) + doğu omzu (x≈41, y≈-7), batı ucu (079 önü) daha alçak
    sirt1 = math.exp(-((x - 29.5) ** 2 / 140.0 + (y + 5.0) ** 2 / 65.0))
    sirt2 = math.exp(-((x - 41.0) ** 2 / 80.0 + (y + 7.5) ** 2 / 55.0))
    ham_h = (4.8 * sirt1 + 3.4 * sirt2 + 1.6) * env

    # Katmanlı basamak (sedimanter/volkanik tabaka hissi) + kırık gürültü
    tabaka_in = ham_h + 0.10 * x + 0.05 * y + 0.35 * _fbm(x * 0.16, y * 0.16)
    basamak = 0.78
    katmanli = math.floor(tabaka_in / basamak) * basamak + 0.30 * (tabaka_in % basamak)
    dh = 0.45 * katmanli + 0.55 * ham_h + 0.65 * env * _fbm(x * 0.28 + 3.1, y * 0.28 - 1.7)
    return zb - 0.35 * (1.0 - env) + max(0.0, dh)


def kaya_blok_ekle(g, m, cx, cy, cz, rx, ry, rz, seed):
    """Kırık kaya bloğu (eğimli/konik üstlü, yamaca gömülü doğal kaya çıkıntısı)."""
    rng = random.Random(seed)
    ust, alt = [], []
    for k in range(6):
        ang = k * math.pi / 3.0 + rng.uniform(-0.20, 0.20)
        r1 = rng.uniform(0.75, 1.10)
        r2 = rng.uniform(0.35, 0.72)
        alt.append((cx + math.cos(ang) * rx * r1, cy + math.sin(ang) * ry * r1, cz - 0.65))
        ust.append((cx + math.cos(ang) * rx * r2, cy + math.sin(ang) * ry * r2, cz + rz * rng.uniform(0.35, 0.95)))
    col = (rng.uniform(0.80, 1.02), rng.uniform(0.78, 0.98), rng.uniform(0.74, 0.94), 1.0)
    for k in range(6):
        k2 = (k + 1) % 6
        g.dortgen(m, alt[k], alt[k2], ust[k2], ust[k], 1.5, col=col)
    g.dortgen(m, ust[0], ust[1], ust[2], ust[3], 1.5, col=col)
    g.dortgen(m, ust[0], ust[3], ust[4], ust[5], 1.5, col=col)


def cevre_kaya_kur(kok):
    yh = YukseklikHaritasi(kok)
    g = Orgu()
    baglam = Orgu()

    # ─── 1. Ana Kayalık Tepe Ağı (1,0 m ızgara, katmanlı + kırıklı) ───
    x0, x1, adim = 10.5, 50.5, 1.0
    y0, y1 = -19.0, 6.5
    nx = int(round((x1 - x0) / adim))
    ny = int(round((y1 - y0) / adim))

    nokta = [[None] * (nx + 1) for _ in range(ny + 1)]
    d_grid = [[0.0] * (nx + 1) for _ in range(ny + 1)]
    renk = [[(0.95, 0.92, 0.88, 1.0)] * (nx + 1) for _ in range(ny + 1)]

    for j in range(ny + 1):
        y = y0 + j * adim
        for i in range(nx + 1):
            x = x0 + i * adim
            d_ic = poligon_mesafe(x, y, KAYA_POLIGON)
            d_grid[j][i] = d_ic
            z = kaya_yuksekligi(yh, x, y, d_ic)
            nokta[j][i] = (x, y, z)
            ton = 0.82 + 0.24 * _gurultu2(x * 0.35 + 7.0, y * 0.35)
            if d_ic < 1.2:
                ton *= 0.84
            renk[j][i] = (min(1.0, ton), min(1.0, ton * 0.96), min(1.0, ton * 0.91), 1.0)

    aktif = [[False] * nx for _ in range(ny)]
    for j in range(ny):
        for i in range(nx):
            mx = x0 + (i + 0.5) * adim
            my = y0 + (j + 0.5) * adim
            if poligon_mesafe(mx, my, KAYA_POLIGON) > -0.4:
                aktif[j][i] = True
                p00, p10 = nokta[j][i], nokta[j][i + 1]
                p11, p01 = nokta[j + 1][i + 1], nokta[j + 1][i]
                g.dortgen('kaya_ana', p00, p10, p11, p01, 2.5, col=renk[j][i])

    # Dış sınır etekleri (araziye -1,4 m derinliğe iner)
    etek_der = 1.40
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
                          (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.72, 0.68, 0.64, 1.0))

    # ─── 2. Kırık Kaya Blokları & Kırıntı Taşlar + Zemin Otu ───
    rng = random.Random(702)
    blok_say = 0
    for _ in range(90):
        bx = rng.uniform(12.5, 48.0)
        by = rng.uniform(-17.5, 5.0)
        d_ic = poligon_mesafe(bx, by, KAYA_POLIGON)
        if -0.2 <= d_ic <= 5.5:
            bz = kaya_yuksekligi(yh, bx, by, d_ic)
            sc = rng.uniform(0.55, 1.35)
            kaya_blok_ekle(g, 'kaya_ana', bx, by, bz, sc * 1.1, sc * 0.85, sc * 0.65, 900 + blok_say)
            blok_say += 1
            if blok_say >= 22:
                break

    # Zemin otu yamaları (079 ön yüz ve üst düzlükler)
    ot_konumlar = [
        (16.5, -2.5, 2.4, 1.8), (20.0, 1.2, 2.8, 1.6), (24.5, -1.5, 2.5, 2.0),
        (18.5, -8.5, 2.2, 1.5), (27.5, 2.5, 2.6, 1.8), (34.0, -12.0, 2.4, 1.7),
        (39.0, -2.0, 2.2, 1.6), (43.5, -8.5, 2.0, 1.5),
    ]
    for ox, oy, ow, oh in ot_konumlar:
        c00 = (ox - ow * 0.5, oy - oh * 0.5)
        c10 = (ox + ow * 0.5, oy - oh * 0.5)
        c11 = (ox + ow * 0.5, oy + oh * 0.5)
        c01 = (ox - ow * 0.5, oy + oh * 0.5)
        pts = [(px, py, kaya_yuksekligi(yh, px, py, poligon_mesafe(px, py, KAYA_POLIGON)) + 0.05)
               for px, py in (c00, c10, c11, c01)]
        g.dortgen('zemin_ot', pts[0], pts[1], pts[2], pts[3], 1.8, col=(0.86, 0.88, 0.78, 1.0))

    # ─── 3. Çarpışma Kutuları (carp_*, 6 adet ≤ 8) ───
    carp = [
        ('carp_kaya_bati', (11.35, -10.5, -0.5), (19.5, 3.0, 4.2)),
        ('carp_kaya_orta_g', (19.5, -17.5, -0.5), (32.0, -5.0, 6.2)),
        ('carp_kaya_orta_k', (19.5, -5.0, -2.5), (32.0, 5.2, 5.8)),
        ('carp_kaya_dogu_g', (32.0, -16.8, -0.5), (44.0, -4.0, 5.8)),
        ('carp_kaya_dogu_k', (32.0, -4.0, -2.5), (44.0, 5.5, 4.5)),
        ('carp_kaya_uc', (44.0, -11.0, -1.5), (49.2, 2.5, 4.2)),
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
    malzemeler['kaya_ana'] = doku_malzeme(bpy, 'kaya_ana', 'rock_06', '#9b9389', 0.95, DOKU_KOK)
    malzemeler['zemin_ot'] = duz_malzeme(bpy, 'zemin_ot', '#6f754d', 0.96)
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

    # Render bağlamı: kapı, cepheler ve meydan (GLB'ye GİRMEZ)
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

    # 027: GD tepeden (kayalık tepe sağ önde)
    cek('027_kaya.png', (34.0, -76.0, 22.0), (-10.0, -10.0, 2.5), lens=30.0)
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
