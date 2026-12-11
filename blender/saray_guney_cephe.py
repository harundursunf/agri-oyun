"""İshak Paşa Sarayı — Güney Cephesi (GD Köşeden Harem GB Köşesine, İlk ≈8 m Derinlik) (Görev 3).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_guney_cephe.py -- \\
    --cikti out/saray-guney-cephe --gorsel ciktilar/saray-guney-cephe

Ölçü ve kaynak tablosu (SARAY.md §4.1, §4.10, §4.11, saray-tarif.json):
  - Segment 1 (1. avlu güney): x: -9,13 .. -32,05 (22,92 m; doğu cephenin x=-1,13..-9,13 ucuyla birleşir), y=-20,86, z=-1,5..+7,22 m
  - Segment 2 (çapraz duvar): (-32,05, -20,86) → (-67,68, -39,21), uzunluk 40,08 m, açı 27,25° [dogrulandi: plan + SARAY.md §11.5]
    * Alt koyu beden duvarı (tas_koyu_set): doğudan batıya zemin alçalır (-1,5 .. -8,5 m), üstü z≈+2,85 m [tahmin: foto 028/032]
    * Üst duvar (tas_cephe): z=2,85 .. +7,50 m; 8 adet küçük dikdörtgen pencere (0,95×1,25 m) [tahmin: foto 032 sayımı]
  - Segment 3 (GB uç + batı dönüş): (-67,68,-39,21)→(-81,85,-39,21) [14,17 m] → (-81,85,-16,62) [22,59 m], 4+4 pencere [tahmin: foto 030]
  - Segment 4 (Harem güney): x: -81,85 .. -123,25 (41,40 m), y=-16,62, z=-9,5..+11,50 m [celiskili/tahmin: SARAY.md §4.10]
    * 9 üst büyük pencere + 6 alt pencere + beşik cam alınlıklı 2009 koruma çatısı (z=11,5..13,1 m)
  - Malzeme: saray_ortak.cephe_tas_malzeme (tas_cephe), tas_koyu_set, cam_koruma, tas_golge (pencere oyukları)
"""

import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import (
    Orgu, POLYHAVEN_DOKULAR, bloklu_duvar_yan, bulutlu_gok_kur,
    carp_nesne_ekle, cephe_tas_malzeme, doku_malzeme, duz_malzeme,
    glb_disa_aktar, orgu_nesne,
)
from saray_kapi import cumle_kapisi_kur, kapi_malzemeleri_kur
from saray_dogu_cephe import dogu_cephe_kur, koruma_catisi_ekle


def egik_duvar_ekle(g, p0, p1, derinlik, z0, z1, m_ust='tas_cephe', m_alt='tas_koyu_set',
                    z_koyu_ust=2.85, pencereler=None, seed=606):
    """p0=(x0,y0) -> p1=(x1,y1) doğrultusunda derinlik m kalınlıklı eğik duvar + pencereler kurar."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L          # duvar boyunca birim vektör (doğudan batıya)
    nx, ny = uy, -ux                 # içeriye (kuzey-batıya / avluya) bakan birim normal

    # Çekirdek duvar prizması (alt koyu beden + üst krem/oker duvar)
    def prizma(m, za, zb, col=(0.45, 0.38, 0.34, 1.0)):
        a0 = (p0[0], p0[1], za)
        b0 = (p1[0], p1[1], za)
        b1 = (p1[0] + nx * derinlik, p1[1] + ny * derinlik, za)
        a1 = (p0[0] + nx * derinlik, p0[1] + ny * derinlik, za)
        A0 = (p0[0], p0[1], zb)
        B0 = (p1[0], p1[1], zb)
        B1 = (p1[0] + nx * derinlik, p1[1] + ny * derinlik, zb)
        A1 = (p0[0] + nx * derinlik, p0[1] + ny * derinlik, zb)
        g.dortgen(m, b0, a0, A0, B0, 1.6, col=col)   # dış yüz (-nx, -ny yönüne bakar)
        g.dortgen(m, a1, b1, B1, A1, 1.6, col=col)   # iç yüz (+nx, +ny yönüne bakar)
        g.dortgen(m, A0, B0, B1, A1, 1.6, col=col)   # üst yüz
        g.dortgen(m, a0, a1, A1, A0, 1.6, col=col)   # baş kapak
        g.dortgen(m, b1, b0, B0, B1, 1.6, col=col)   # son kapak

    prizma(m_alt, z0, z_koyu_ust, col=(0.75, 0.70, 0.65, 1.0))
    prizma(m_ust, z_koyu_ust, z1, col=(0.95, 0.90, 0.85, 1.0))

    # Dış yüzeye taş sırası blokları (bloklu_duvar_yan ile aynı dil)
    rng = random.Random(seed)
    sira_h = 0.42
    n_sira = max(1, int((z1 - z_koyu_ust) / sira_h))
    dz = (z1 - z_koyu_ust) / n_sira
    for r in range(n_sira):
        za = z_koyu_ust + r * dz + 0.008
        zb = z_koyu_ust + (r + 1) * dz - 0.008
        s = 0.0
        if r % 2 == 1:
            s_ilk = min(L, 0.55)
            q0x, q0y = p0[0] - nx * 0.02, p0[1] - ny * 0.02
            q1x, q1y = p0[0] + ux * s_ilk - nx * 0.02, p0[1] + uy * s_ilk - ny * 0.02
            baz = rng.uniform(0.84, 1.08)
            col = (min(1.0, baz * 1.03), min(1.0, baz * 0.92), min(1.0, baz * 0.84), 1.0)
            g.dortgen(m_ust, (q1x, q1y, za), (q0x, q0y, za), (q0x, q0y, zb), (q1x, q1y, zb), 1.5, col=col)
            s = s_ilk + 0.015
        while s < L - 0.15:
            bw = min(rng.uniform(0.95, 1.65), L - s)
            q0x, q0y = p0[0] + ux * s - nx * 0.02, p0[1] + uy * s - ny * 0.02
            q1x, q1y = p0[0] + ux * (s + bw) - nx * 0.02, p0[1] + uy * (s + bw) - ny * 0.02
            baz = rng.uniform(0.82, 1.10)
            col = (min(1.0, baz * 1.03), min(1.0, baz * 0.92), min(1.0, baz * 0.84), 1.0)
            g.dortgen(m_ust, (q1x, q1y, za), (q0x, q0y, za), (q0x, q0y, zb), (q1x, q1y, zb), 1.5, col=col)
            s += bw + 0.015

    # Pencereler: (s_merkez, w, z_alt, h) -> dış yüzde (-nx, -ny)
    if pencereler:
        for s_m, pw, pz0, ph in pencereler:
            sa, sb = s_m - pw * 0.5, s_m + pw * 0.5
            ax, ay = p0[0] + ux * sa - nx * 0.045, p0[1] + uy * sa - ny * 0.045
            bx, by = p0[0] + ux * sb - nx * 0.045, p0[1] + uy * sb - ny * 0.045
            g.dortgen('tas_golge', (bx, by, pz0), (ax, ay, pz0), (ax, ay, pz0 + ph), (bx, by, pz0 + ph),
                      1.0, col=(0.14, 0.12, 0.11, 1.0))


def pencere_dizi_y(g, y_yuz, x0, x1, z_alt, h, w, merkezler, yon_sgn=-1.0):
    """Eksene paralel (güney -Y veya batı -X) duvarlara koyu pencere açıklıkları ekler."""
    dy = -0.045 if yon_sgn < 0 else 0.045
    for xm in merkezler:
        xa, xb = xm - w * 0.5, xm + w * 0.5
        if yon_sgn < 0:
            g.dortgen('tas_golge', (xb, y_yuz + dy, z_alt), (xa, y_yuz + dy, z_alt),
                      (xa, y_yuz + dy, z_alt + h), (xb, y_yuz + dy, z_alt + h), 1.0, col=(0.18, 0.16, 0.15, 1.0))
        else:
            g.dortgen('tas_golge', (xa, y_yuz + dy, z_alt), (xb, y_yuz + dy, z_alt),
                      (xb, y_yuz + dy, z_alt + h), (xa, y_yuz + dy, z_alt + h), 1.0, col=(0.18, 0.16, 0.15, 1.0))


def guney_cephe_kur():
    g = Orgu()
    baglam = Orgu()

    Z_DOGU_UST = 7.22
    Z_DEPOLAR_UST = 7.50
    Z_HAREM_UST = 11.50

    # ─── 1. Segment 1: 1. avlu güney duvarı (doğu cephenin x=-9,13 bitişine sıfır bağlanır) ───
    # x: -9,13 .. -32,05, y = -20,86, derinlik 8 m (y: -20,86 .. -12,86)
    g.kutu('tas_cephe', (-32.05, -20.86, -1.50), (-9.13, -12.86, Z_DOGU_UST), 1.8, col=(0.45, 0.38, 0.34, 1.0))
    bloklu_duvar_yan(g, 'tas_cephe', -20.86, -32.01, -9.17, -1.20, Z_DOGU_UST, yon_sgn=-1.0, sira_h=0.41, seed=511)
    g.kutu('tas_cephe', (-32.05, -20.90, Z_DOGU_UST - 0.22), (-9.13, -12.86, Z_DOGU_UST + 0.04), 1.8)
    # 1. avlu güney koruma çatısı devamı (027)
    koruma_catisi_ekle(g, -32.05, -9.13, -19.80, -13.00, Z_DOGU_UST, Z_DOGU_UST + 0.65, dogu_alnlk=False)

    # ─── 2. Segment 2: Çapraz / Eğik duvar ((-32,05, -20,86) → (-67,68, -39,21), 27,25°, 40,08 m) ───
    pencereler_capraz = [
        (14.0, 0.90, 3.25, 1.25), (17.0, 0.90, 3.25, 1.25),
        (21.5, 0.90, 3.25, 1.25), (24.5, 0.90, 3.25, 1.25),
        (27.5, 0.90, 3.25, 1.25), (30.5, 0.90, 3.25, 1.25),
        (33.5, 0.90, 3.25, 1.25), (36.5, 0.90, 3.25, 1.25),
    ]
    egik_duvar_ekle(
        g, (-32.05, -20.86), (-67.68, -39.21), derinlik=8.0,
        z0=-8.50, z1=Z_DEPOLAR_UST - 0.01, m_ust='tas_cephe', m_alt='tas_koyu_set',
        z_koyu_ust=2.85, pencereler=pencereler_capraz, seed=612,
    )
    # Güney depolar alçak cam şerit koruma çatısı (içeride, eğik duvarın arkasında kalır)
    koruma_catisi_ekle(g, -65.0, -40.0, -21.0, -14.0, 5.20, 6.00, dogu_alnlk=False)

    # ─── 3. Segment 3: GB uç duvarı ((-67,68, -39,21) → (-81,85, -39,21)) ve batı dönüşü (→ -16,62) ───
    # Güney uç (14,17 m)
    g.kutu('tas_koyu_set', (-81.85, -39.21, -9.50), (-67.68, -31.21, 3.20), 1.3, col=(0.75, 0.70, 0.65, 1.0))
    g.kutu('tas_cephe', (-81.85, -39.21, 3.20), (-67.68, -31.21, Z_DEPOLAR_UST), 1.8, col=(0.45, 0.38, 0.34, 1.0))
    bloklu_duvar_yan(g, 'tas_cephe', -39.21, -81.81, -67.72, 3.20, Z_DEPOLAR_UST, yon_sgn=-1.0, sira_h=0.41, seed=623)
    pencere_dizi_y(g, -39.21, -81.85, -67.68, 5.15, 1.15, 0.85, [-79.2, -76.2, -73.2, -70.2], yon_sgn=-1.0)

    # Batı dönüşü (x = -81,85, y: -31,21 .. -16,62, ilk ~8 m derinlik; GB uçla Z-fighting önlenir)
    g.kutu('tas_koyu_set', (-81.85, -31.21, -9.50), (-73.85, -16.62, 3.20), 1.3, col=(0.75, 0.70, 0.65, 1.0))
    g.kutu('tas_cephe', (-81.85, -31.21, 3.20), (-73.85, -16.62, Z_DEPOLAR_UST), 1.8, col=(0.45, 0.38, 0.34, 1.0))
    for ym in (-35.5, -31.5, -27.5, -23.5):
        g.dortgen('tas_golge', (-81.89, ym - 0.42, 5.15), (-81.89, ym + 0.42, 5.15),
                  (-81.89, ym + 0.42, 6.30), (-81.89, ym - 0.42, 6.30), 1.0, col=(0.18, 0.16, 0.15, 1.0))

    # ─── 4. Segment 4: Harem güney cephesi (x: -81,85 .. -123,25, y = -16,62, z = -9,5 .. +11,50 m) ───
    g.kutu('tas_koyu_set', (-123.25, -16.62, -9.50), (-81.85, -8.62, 2.20), 1.4, col=(0.78, 0.72, 0.68, 1.0))
    g.kutu('tas_cephe', (-123.25, -16.62, 2.20), (-81.85, -8.62, Z_HAREM_UST), 1.8, col=(0.45, 0.38, 0.34, 1.0))
    bloklu_duvar_yan(g, 'tas_cephe', -16.62, -123.20, -81.90, 2.20, Z_HAREM_UST, yon_sgn=-1.0, sira_h=0.42, seed=644)
    # Üst sıra pencereler (9 adet) + alt sıra pencereler (6 adet)
    pencere_dizi_y(g, -16.62, -123.25, -81.85, 7.60, 1.65, 1.05,
                   [-119.5, -115.2, -110.9, -106.6, -102.3, -98.0, -93.7, -89.4, -85.1], yon_sgn=-1.0)
    pencere_dizi_y(g, -16.62, -123.25, -81.85, 4.10, 1.15, 0.85,
                   [-117.0, -111.0, -105.0, -99.0, -93.0, -87.0], yon_sgn=-1.0)
    # Harem üst korniş + 2009 beşik cam koruma çatısı
    g.kutu('tas_cephe', (-123.30, -16.68, Z_HAREM_UST - 0.25), (-81.80, -8.60, Z_HAREM_UST + 0.05), 1.8)
    koruma_catisi_ekle(g, -122.5, -82.5, -16.20, -8.80, Z_HAREM_UST, Z_HAREM_UST + 1.55, dogu_alnlk=True)

    # ─── 5. Render Bağlamı (GLB'ye GİRMEZ: doğu meydan + güney yamaç zemini) ───
    baglam.dortgen('zemin_dis', (-36.0, -110.0, 0.22), (65.0, -110.0, 0.22),
                   (65.0, 35.0, 0.22), (-36.0, 35.0, 0.22), 3.0)
    baglam.dortgen('zemin_dis', (-145.0, -110.0, -9.50), (-36.0, -110.0, -1.50),
                   (-36.0, -15.0, -0.50), (-145.0, -15.0, -8.50), 3.0)

    # ─── 6. Çarpışma Kutuları (carp_*, 8 adet ≤ 10) ───
    carp = [
        ('carp_guney_dogu', (-32.05, -20.86, -1.50), (-9.13, -12.86, Z_DOGU_UST)),
        ('carp_guney_capraz_1', (-41.0, -26.0, -3.50), (-32.05, -19.5, Z_DEPOLAR_UST)),
        ('carp_guney_capraz_2', (-50.0, -30.5, -5.00), (-41.0, -24.0, Z_DEPOLAR_UST)),
        ('carp_guney_capraz_3', (-59.0, -35.0, -6.50), (-50.0, -28.5, Z_DEPOLAR_UST)),
        ('carp_guney_capraz_4', (-67.68, -39.21, -8.50), (-59.0, -33.0, Z_DEPOLAR_UST)),
        ('carp_guney_uc', (-81.85, -39.21, -9.50), (-67.68, -31.21, Z_DEPOLAR_UST)),
        ('carp_guney_bati', (-81.85, -39.21, -9.50), (-73.85, -16.62, Z_DEPOLAR_UST)),
        ('carp_harem_guney', (-123.25, -16.62, -9.50), (-81.85, -8.62, Z_HAREM_UST)),
    ]

    return g, baglam, carp


def blender_calistir():
    import bpy
    import mathutils

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    CIKTI = os.path.abspath(sec('cikti', 'out/saray-guney-cephe'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-guney-cephe'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-guney-cephe]', *a, flush=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = guney_cephe_kur()
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 30000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 30000')

    malzemeler = kapi_malzemeleri_kur(bpy, DOKU_KOK)
    malzemeler['tas_cephe'] = cephe_tas_malzeme(bpy, DOKU_KOK)
    asset_set, hex_set, pur_set = POLYHAVEN_DOKULAR['tas_koyu_set']
    malzemeler['tas_koyu_set'] = doku_malzeme(bpy, 'tas_koyu_set', asset_set, hex_set, pur_set, DOKU_KOK)
    malzemeler['cati_koyu'] = duz_malzeme(bpy, 'cati_koyu', '#2f3338', 0.58, metalik=0.35)
    malzemeler['cam_koruma'] = duz_malzeme(bpy, 'cam_koruma', '#5a636d', 0.12, metalik=0.10)

    guney_obj, _ = orgu_nesne(bpy, 'guney_cephe', orgu, malzemeler)
    baglam_obj, _ = orgu_nesne(bpy, 'render_baglam', baglam, malzemeler)

    # Render için kapı + doğu cepheyi de sahneye ekle (GLB'ye GİRMEZ)
    kapi_orgu, _, _ = cumle_kapisi_kur()
    orgu_nesne(bpy, 'cumle_kapisi_baglam', kapi_orgu, malzemeler)
    dogu_orgu, _, _ = dogu_cephe_kur()
    orgu_nesne(bpy, 'dogu_cephe_baglam', dogu_orgu, malzemeler)

    export_nesneler = [guney_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()

    glb_yol = os.path.join(CIKTI, 'saray-guney-cephe.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, guney_obj)
    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {n_ucgen} üçgen)')

    for o in export_nesneler:
        if o.name.startswith('carp_'):
            o.hide_render = True

    scene = bulutlu_gok_kur(bpy)
    # Güneşli ışık (027, 037, 060 bakışları güneşli!)
    sun_o = bpy.data.objects.get('Gunes')
    if sun_o and sun_o.data:
        sun_o.data.energy = 2.8
        sun_o.data.angle = math.radians(1.5)
        sun_o.rotation_euler = (math.radians(52.0), math.radians(10.0), math.radians(-50.0))

    cam_d = bpy.data.cameras.new('Kamera')
    cam_o = bpy.data.objects.new('Kamera', cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def cek(ad, pos, hedef, lens=32.0, ortho=None):
        cam_o.location = pos
        yon = mathutils.Vector(hedef) - mathutils.Vector(pos)
        cam_o.rotation_euler = yon.to_track_quat('-Z', 'Y').to_euler()
        if ortho:
            cam_d.type = 'ORTHO'
            cam_d.ortho_scale = ortho
        else:
            cam_d.type = 'PERSP'
            cam_d.lens = lens
        yol = os.path.join(GORSEL, ad)
        scene.render.filepath = yol
        bpy.ops.render.render(write_still=True)
        yaz('Render alındı:', yol)

    # Ortografik güney görünüm (oran denetimi)
    cek('guney_ortho.png', (-62.0, -95.0, 2.5), (-62.0, -25.0, 2.5), ortho=132.0)
    # 027: GD tepeden (güneşli)
    cek('027_gd_tepe.png', (32.0, -72.0, 22.0), (-45.0, -18.0, 3.0), lens=32.0)
    # 037: GD biraz daha yüksek ve doğudan
    cek('037_gd_yuksek.png', (48.0, -82.0, 28.0), (-45.0, -15.0, 3.0), lens=34.0)
    # 060: Güneydoğu-güneyden yüksek panorama
    cek('060_guney_pan.png', (-15.0, -110.0, 26.0), (-60.0, -20.0, 3.0), lens=32.0)
    # 032: Güney cephe yakından (eğik duvar ve pencereler)
    cek('032_guney_yakin.png', (-35.0, -95.0, 6.0), (-60.0, -28.0, 3.5), lens=35.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['guney_ortho.png', '027_gd_tepe.png', '037_gd_yuksek.png', '060_guney_pan.png', '032_guney_yakin.png'],
    }
    with open(os.path.join(CIKTI, 'saray-guney-cephe.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        g, baglam, carp = guney_cephe_kur()
        print('Üçgen (güney cephe):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(),
              'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
