"""İshak Paşa Sarayı Çevresi 1 — Kapı Önü Meydan, Otopark, Yollar ve Direkler (ÇEVRE 1).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_cevre_meydan.py -- \\
    --cikti out/saray-cevre-meydan --gorsel ciktilar/saray-cevre

Ölçü ve kaynaklar:
  - Yükseklik haritası: belgeler/saray/cevre-yukseklik.json + cevre-yukseklik.bin (oyun karolarından Catmull-Rom)
  - OSM: node 8331010789 (parking), node 14122206729 (information), way 989711400 (04-28 İshak Paşa Sarayı yolu),
         way 896249771 / 438380268 / 438380266 / 438380274 / 1552243786
  - Fotoğraflar: 027, 037, 079, 073, 016, 072
"""

import json
import math
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import (
    Orgu, bulutlu_gok_kur, carp_nesne_ekle, cephe_tas_malzeme,
    doku_malzeme, duz_malzeme, glb_disa_aktar, orgu_nesne,
)
from saray_kapi import cumle_kapisi_kur, kapi_malzemeleri_kur
from saray_dogu_cephe import dogu_cephe_kur
from saray_guney_cephe import guney_cephe_kur


class YukseklikHaritasi:
    """belgeler/saray/cevre-yukseklik.{json,bin} üzerinden bilineer z(x, y) örnekleyici."""

    def __init__(self, kok):
        json_yol = os.path.join(kok, 'belgeler', 'saray', 'cevre-yukseklik.json')
        bin_yol = os.path.join(kok, 'belgeler', 'saray', 'cevre-yukseklik.bin')
        with open(json_yol, 'r', encoding='utf-8') as f:
            meta = json.load(f)
        iz = meta['izgara']
        self.x_min = float(iz['xMin'])
        self.y_min = float(iz['yMin'])
        self.adim = float(iz['adim'])
        self.nx = int(iz['nx'])
        self.ny = int(iz['ny'])
        with open(bin_yol, 'rb') as f:
            ham = f.read()
        self.veri = struct.unpack(f'<{self.nx * self.ny}f', ham)

    def z(self, x, y):
        fx = max(0.0, min(self.nx - 1.0001, (x - self.x_min) / self.adim))
        fy = max(0.0, min(self.ny - 1.0001, (y - self.y_min) / self.adim))
        ix = int(fx)
        iy = int(fy)
        tx = fx - ix
        ty = fy - iy
        n = self.nx
        v00 = self.veri[iy * n + ix]
        v10 = self.veri[iy * n + ix + 1]
        v01 = self.veri[(iy + 1) * n + ix]
        v11 = self.veri[(iy + 1) * n + ix + 1]
        return (v00 * (1.0 - tx) + v10 * tx) * (1.0 - ty) + (v01 * (1.0 - tx) + v11 * tx) * ty


def meydan_z(yh, x, y):
    """Kapı önü meydan ve otopark kotu: kapı önünde düz (~0,03 m), dışa doğru araziyi izler (+4 cm)."""
    zh = yh.z(x, y) + 0.04
    # Kapı eşiği önünde (x: -4..14, y: -26..+24) düzlük sağla
    if x <= 14.0 and -28.0 <= y <= 26.0:
        return max(0.03, min(zh, 0.25))
    if x <= 26.0 and -45.0 <= y <= 28.0:
        t = max(0.0, min(1.0, (x - 14.0) / 12.0))
        d = max(0.03, min(zh, 0.35))
        return d * (1.0 - t) + zh * t
    return zh


# OSM yolları (kapı yerel çerçevesinde metre)
YOL_04_28 = [
    (24.51, -36.71), (18.46, -42.81), (12.22, -52.14), (5.54, -64.86),
    (-0.34, -80.60), (-2.66, -94.03), (-5.67, -115.19), (-8.51, -139.99),
    (-9.67, -157.19), (-7.65, -183.08), (-4.88, -203.37), (-4.31, -221.61),
    (-6.69, -237.55), (-9.44, -248.11), (-15.99, -265.69), (-23.88, -281.76),
    (-33.72, -300.88), (-46.85, -325.31), (-54.43, -344.01),
]
YOL_MEYDAN_HALKA = [
    (24.51, -36.71), (11.36, -26.01), (4.89, -16.11), (3.10, -0.08),
    (6.52, 8.79), (11.05, 11.07), (39.16, 11.52), (52.63, 10.01), (67.31, 2.39),
]
YOL_KD = [
    (24.51, -36.71), (36.90, -28.67), (46.95, -22.18), (53.06, -16.85),
    (58.75, -9.71), (67.31, 2.39), (78.66, 16.57), (93.50, 33.32),
    (108.25, 49.85), (119.68, 63.86), (129.34, 81.48), (138.54, 120.48),
]
YOL_SERVIS_GUNEY = [
    (24.51, -36.71), (32.92, -43.39), (36.13, -49.37), (39.75, -59.83),
    (41.85, -70.64), (43.51, -80.90), (44.14, -98.95), (47.09, -138.59),
    (51.42, -173.63),
]
YOL_SERVIS_DOGU = [
    (32.92, -43.39), (38.88, -44.89), (46.05, -47.09), (59.26, -42.12),
    (71.91, -34.36), (80.61, -28.48), (88.13, -23.89), (95.11, -21.36),
    (117.17, -25.93), (140.24, -26.71), (165.20, -21.77), (186.53, -17.78),
]


def serit_yol_ekle(g, yh, noktalar, genislik, m_yol, etek_der=0.65, bordur=True, z_fn=None):
    """Poligon çizgisi boyunca yüzey + bordür + kenar eteği üretir."""
    if len(noktalar) < 2:
        return
    hw = genislik * 0.5
    zf = z_fn or (lambda x, y: yh.z(x, y) + 0.04)

    # Uzun segmentleri <= 6 m adımlarla böl (araziye oturma)
    ara = [noktalar[0]]
    for a, b in zip(noktalar, noktalar[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, int(math.ceil(L / 6.0)))
        for i in range(1, n + 1):
            t = i / n
            ara.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))

    sol, sag = [], []
    for i, (x, y) in enumerate(ara):
        if i == 0:
            dx, dy = ara[1][0] - x, ara[1][1] - y
        elif i == len(ara) - 1:
            dx, dy = x - ara[-2][0], y - ara[-2][1]
        else:
            dx, dy = ara[i + 1][0] - ara[i - 1][0], ara[i + 1][1] - ara[i - 1][1]
        L = max(1e-6, math.hypot(dx, dy))
        nx, ny = -dy / L, dx / L
        lx, ly = x + nx * hw, y + ny * hw
        rx, ry = x - nx * hw, y - ny * hw
        sol.append((lx, ly, zf(lx, ly)))
        sag.append((rx, ry, zf(rx, ry)))

    for i in range(len(ara) - 1):
        a0, a1 = sol[i], sol[i + 1]
        b0, b1 = sag[i], sag[i + 1]
        # Yol üst yüzeyi
        g.dortgen(m_yol, b0, b1, a1, a0, 2.5, col=(0.94, 0.94, 0.94, 1.0))
        # Dış kenar eteği (araziyle boşluk kalmasın)
        g.dortgen(m_yol, (a0[0], a0[1], a0[2] - etek_der), (a1[0], a1[1], a1[2] - etek_der),
                  a1, a0, 2.5, col=(0.65, 0.65, 0.65, 1.0))
        g.dortgen(m_yol, b1, b0, (b0[0], b0[1], b0[2] - etek_der), (b1[0], b1[1], b1[2] - etek_der),
                  2.5, col=(0.65, 0.65, 0.65, 1.0))

        if bordur:
            # İnce beton bordür şeridi (+0,14 m)
            bw = 0.18
            bh = 0.14
            dx = ara[i + 1][0] - ara[i][0]
            dy = ara[i + 1][1] - ara[i][1]
            L = max(1e-6, math.hypot(dx, dy))
            nx, ny = -dy / L, dx / L
            for p0, p1, sgn in ((a0, a1, 1.0), (b0, b1, -1.0)):
                q0 = (p0[0] - nx * bw * sgn, p0[1] - ny * bw * sgn, p0[2] + bh)
                q1 = (p1[0] - nx * bw * sgn, p1[1] - ny * bw * sgn, p1[2] + bh)
                p0u = (p0[0], p0[1], p0[2] + bh)
                p1u = (p1[0], p1[1], p1[2] + bh)
                if sgn > 0:
                    g.dortgen('beton_bordur', q0, q1, p1u, p0u, 1.5)
                    g.dortgen('beton_bordur', p0, p1, p1u, p0u, 1.5)
                else:
                    g.dortgen('beton_bordur', p0u, p1u, q1, q0, 1.5)
                    g.dortgen('beton_bordur', p0u, p1u, p1, p0, 1.5)


def meydan_izgara_ekle(g, yh, x0, x1, y0, y1, adim=3.0, etek_der=0.75, m_zemin='parke_tasi'):
    """Dikdörtgen meydan/otopark alanı + 4 kenarda araziye inen etek."""
    nx = max(1, int(math.ceil((x1 - x0) / adim)))
    ny = max(1, int(math.ceil((y1 - y0) / adim)))
    dx = (x1 - x0) / nx
    dy = (y1 - y0) / ny
    pts = [[(x0 + i * dx, y0 + j * dy, meydan_z(yh, x0 + i * dx, y0 + j * dy))
            for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            g.dortgen(m_zemin, pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i], 2.5)
    # 4 kenar eteği
    for i in range(nx):
        a, b = pts[0][i], pts[0][i + 1]
        g.dortgen(m_zemin, (a[0], a[1], a[2] - etek_der), (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.65, 0.65, 0.65, 1.0))
        a, b = pts[ny][i + 1], pts[ny][i]
        g.dortgen(m_zemin, (a[0], a[1], a[2] - etek_der), (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.65, 0.65, 0.65, 1.0))
    for j in range(ny):
        a, b = pts[j + 1][0], pts[j][0]
        g.dortgen(m_zemin, (a[0], a[1], a[2] - etek_der), (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.65, 0.65, 0.65, 1.0))
        a, b = pts[j][nx], pts[j + 1][nx]
        g.dortgen(m_zemin, (a[0], a[1], a[2] - etek_der), (b[0], b[1], b[2] - etek_der), b, a, 2.5, col=(0.65, 0.65, 0.65, 1.0))


def aydinlatma_diregi_ekle(g, x, y, z, yon_rad=0.0, h=6.2):
    """Galvanizli tek kollu sokak/meydan aydınlatma direği (düşük üçgenli)."""
    g.kutu('metal_koyu', (x - 0.14, y - 0.14, z), (x + 0.14, y + 0.14, z + 0.45), 0.5)
    g.kutu('metal_koyu', (x - 0.06, y - 0.06, z + 0.45), (x + 0.06, y + 0.06, z + h), 1.0)
    cx, cy = math.cos(yon_rad), math.sin(yon_rad)
    # Üst yatay/eğik kol + lamba başlığı
    kx, ky = x + cx * 1.15, y + cy * 1.15
    mnx, mxx = min(x, kx) - 0.05, max(x, kx) + 0.05
    mny, mxy = min(y, ky) - 0.05, max(y, ky) + 0.05
    g.kutu('metal_koyu', (mnx, mny, z + h - 0.05), (mxx, mxy, z + h + 0.10), 0.5)
    g.kutu('lamba_cam', (kx - 0.18, ky - 0.14, z + h - 0.08), (kx + 0.18, ky + 0.14, z + h + 0.02), 0.3)


def trafo_diregi_ekle(g, x, y, z, h=9.0):
    """016 fotoğrafındaki kafes çelik elektrik/trafo direği."""
    b = 0.42
    t = 0.07
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = x + sx * b, y + sy * b
            g.kutu('metal_koyu', (px - t, py - t, z), (px + t, py + t, z + h), 1.0)
    for k in range(1, 6):
        zk = z + k * (h / 5.5)
        g.kutu('metal_koyu', (x - b, y - b, zk - 0.04), (x + b, y + b, zk + 0.04), 0.5)
    # Üst traversler + trafo kutusu
    for zk in (z + h - 0.8, z + h - 0.15):
        g.kutu('metal_koyu', (x - 1.15, y - 0.08, zk), (x + 1.15, y + 0.08, zk + 0.10), 0.5)
    g.kutu('metal_koyu', (x - 0.42, y - 0.35, z + 3.8), (x + 0.42, y + 0.35, z + 4.9), 0.8)


def bilgi_tabelasi_ekle(g, x, y, z):
    """OSM node 14122206729: iki ayaklı turist bilgi tabelası."""
    g.kutu('metal_koyu', (x - 0.72, y - 0.05, z), (x - 0.62, y + 0.05, z + 2.15), 0.5)
    g.kutu('metal_koyu', (x + 0.62, y - 0.05, z), (x + 0.72, y + 0.05, z + 2.15), 0.5)
    g.kutu('metal_koyu', (x - 0.78, y - 0.06, z + 0.95), (x + 0.78, y + 0.06, z + 2.08), 0.5)
    g.kutu('tabela_yuz', (x - 0.70, y - 0.07, z + 1.02), (x + 0.70, y + 0.07, z + 2.00), 1.0)


def cevre_meydan_kur(kok):
    yh = YukseklikHaritasi(kok)
    g = Orgu()
    baglam = Orgu()

    # ─── 1. Kapı Önü Ana Meydan & Otopark (parke taşı) ───
    # Kapı önü + güney otopark cepleri (x: -4..26, y: -44..-16)
    meydan_izgara_ekle(g, yh, -4.0, 26.0, -44.0, -16.0, adim=3.0, etek_der=0.75, m_zemin='parke_tasi')
    # Kapı önü dar geçit (x: 0..11, y: -16..+14 — kayalık tepeyi sıyırır)
    meydan_izgara_ekle(g, yh, 0.0, 11.0, -16.0, 14.0, adim=2.5, etek_der=0.75, m_zemin='parke_tasi')
    # Kuzeydoğu terası (x: -2..13, y: +14..+29, 079 ve 016'da sağ taraf)
    meydan_izgara_ekle(g, yh, -2.0, 13.0, 14.0, 29.0, adim=2.5, etek_der=0.75, m_zemin='parke_tasi')

    # Güney otopark dış kenar bordürü + beton babalar (027, 079)
    for k in range(12):
        bx = -2.5 + k * 2.25
        by = -43.5
        bz = meydan_z(yh, bx, by)
        g.kutu('beton_bordur', (bx - 0.14, by - 0.14, bz), (bx + 0.14, by + 0.14, bz + 0.48), 0.5)
    # Kapı önü 2 adet alçak beton saksı/bariyer
    for sx, sy in ((2.8, -8.5), (2.8, 8.5)):
        sz = meydan_z(yh, sx, sy)
        g.kutu('beton_bordur', (sx - 0.35, sy - 0.35, sz), (sx + 0.35, sy + 0.35, sz + 0.42), 0.5)

    # 072: Kapı önü ızgaralı su kanalı
    g.kutu('metal_koyu', (0.42, -5.40, 0.01), (0.92, 5.40, 0.06), 0.8)

    # ─── 2. Yol Ağı (OSM) ───
    serit_yol_ekle(g, yh, YOL_04_28, 7.0, 'parke_tasi', etek_der=0.70, bordur=True)
    serit_yol_ekle(g, yh, YOL_MEYDAN_HALKA, 5.6, 'parke_tasi', etek_der=0.70, bordur=True,
                   z_fn=lambda x, y: meydan_z(yh, x, y) + 0.01)
    serit_yol_ekle(g, yh, YOL_KD, 5.8, 'asfalt_yol', etek_der=0.70, bordur=True)
    serit_yol_ekle(g, yh, YOL_SERVIS_GUNEY, 5.0, 'asfalt_yol', etek_der=0.70, bordur=True)
    serit_yol_ekle(g, yh, YOL_SERVIS_DOGU, 5.0, 'asfalt_yol', etek_der=0.70, bordur=True)

    # ─── 3. Aydınlatma Direkleri, Trafo Direği ve Bilgi Tabelası ───
    direk_konumlar = [
        (16.0, -39.0, 2.2),
        (25.0, -34.0, 2.5),
        (8.0, -42.5, 1.5),
        (36.0, -28.0, 2.3),
        (52.0, -17.0, 2.4),
        (67.0, 2.0, 2.8),
        (12.0, -52.0, 0.2),
        (0.0, -80.0, 0.0),
    ]
    carp = []
    for idx, (dx, dy, ang) in enumerate(direk_konumlar, 1):
        dz = meydan_z(yh, dx, dy) if abs(dx) < 28 and abs(dy) < 46 else yh.z(dx, dy)
        aydinlatma_diregi_ekle(g, dx, dy, dz, yon_rad=ang, h=6.2)
        carp.append((f'carp_direk_{idx}', (dx - 0.18, dy - 0.18, dz), (dx + 0.18, dy + 0.18, dz + 6.2)))

    # 016'daki kafes trafo direği (KD teras kenarı)
    tx, ty = 13.5, 24.5
    tz = yh.z(tx, ty)
    trafo_diregi_ekle(g, tx, ty, tz, h=9.0)
    carp.append(('carp_direk_trafo', (tx - 0.50, ty - 0.50, tz), (tx + 0.50, ty + 0.50, tz + 9.0)))

    # OSM node 14122206729 bilgi tabelası
    bx, by = 14.69, -23.02
    bz = meydan_z(yh, bx, by)
    bilgi_tabelasi_ekle(g, bx, by, bz)
    carp.append(('carp_bilgi_tabelasi', (bx - 0.80, by - 0.15, bz), (bx + 0.80, by + 0.15, bz + 2.15)))

    # ─── 4. Render Bağlamı: Gerçek Oyun Arazisi Ağ Örgüsü (GLB'ye GİRMEZ) ───
    adim = 6.0
    x0, x1, y0, y1 = -210.0, 210.0, -210.0, 150.0
    nx = int((x1 - x0) / adim)
    ny = int((y1 - y0) / adim)
    apts = [[(x0 + i * adim, y0 + j * adim, yh.z(x0 + i * adim, y0 + j * adim))
             for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            baglam.dortgen('arazi_toprak', apts[j][i], apts[j][i + 1], apts[j + 1][i + 1], apts[j + 1][i], 8.0)

    return g, baglam, carp


def blender_calistir():
    import bpy
    import mathutils

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    CIKTI = os.path.abspath(sec('cikti', 'out/saray-cevre-meydan'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-cevre'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-cevre-meydan]', *a, flush=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = cevre_meydan_kur(KOK)
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 30000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 30000')

    malzemeler = kapi_malzemeleri_kur(bpy, DOKU_KOK)
    malzemeler['tas_cephe'] = cephe_tas_malzeme(bpy, DOKU_KOK)
    malzemeler['parke_tasi'] = doku_malzeme(bpy, 'parke_tasi', 'cobblestone_floor_09', '#9c9892', 0.90, DOKU_KOK)
    malzemeler['asfalt_yol'] = doku_malzeme(bpy, 'asfalt_yol', 'asphalt_02', '#525458', 0.92, DOKU_KOK)
    malzemeler['beton_bordur'] = duz_malzeme(bpy, 'beton_bordur', '#aba69e', 0.88)
    malzemeler['lamba_cam'] = duz_malzeme(bpy, 'lamba_cam', '#f2ebd9', 0.20)
    malzemeler['tabela_yuz'] = duz_malzeme(bpy, 'tabela_yuz', '#3b5949', 0.55)
    malzemeler['arazi_toprak'] = duz_malzeme(bpy, 'arazi_toprak', '#b8a58e', 0.96)
    malzemeler['cati_koyu'] = duz_malzeme(bpy, 'cati_koyu', '#2f3338', 0.58, metalik=0.35)
    malzemeler['cam_koruma'] = duz_malzeme(bpy, 'cam_koruma', '#5a636d', 0.12, metalik=0.10)

    cevre_obj, _ = orgu_nesne(bpy, 'saray_cevre_meydan', orgu, malzemeler)
    orgu_nesne(bpy, 'arazi_baglam', baglam, malzemeler)

    # Render bağlamı: kapı + doğu cephe + güney cephe (GLB'ye GİRMEZ)
    kapi_orgu, _, _ = cumle_kapisi_kur()
    orgu_nesne(bpy, 'cumle_kapisi_baglam', kapi_orgu, malzemeler)
    dogu_orgu, _, _ = dogu_cephe_kur()
    orgu_nesne(bpy, 'dogu_cephe_baglam', dogu_orgu, malzemeler)
    guney_orgu, _, _ = guney_cephe_kur()
    orgu_nesne(bpy, 'guney_cephe_baglam', guney_orgu, malzemeler)

    export_nesneler = [cevre_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()
    glb_yol = os.path.join(CIKTI, 'saray-cevre-meydan.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, cevre_obj)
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

    # 027: GD tepeden meydan + otopark + güney cephe
    cek('027_cevre.png', (34.0, -76.0, 22.0), (-20.0, -15.0, 2.0), lens=30.0)
    # 037: GD yüksekten meydan + yollar + direkler
    cek('037_cevre.png', (52.0, -86.0, 28.0), (-15.0, -12.0, 2.0), lens=32.0)
    # 079: Kapı önü geniş panorama (kayalık tepeden bakış)
    cek('079_cevre.png', (36.0, -6.0, 12.0), (-2.0, -10.0, 4.0), lens=24.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['027_cevre.png', '037_cevre.png', '079_cevre.png'],
    }
    with open(os.path.join(CIKTI, 'saray-cevre-meydan.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        kok = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        g, baglam, carp = cevre_meydan_kur(kok)
        print('Üçgen (çevre meydan):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(),
              'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
