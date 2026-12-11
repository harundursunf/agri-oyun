"""İshak Paşa Sarayı Çevresi 3 — Müze Cafe (ÇEVRE 3).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_cevre_kafe.py -- \\
    --cikti out/saray-cevre-kafe --gorsel ciktilar/saray-cevre

Ölçü ve kaynaklar:
  - OSM: node 14109780701 (amenity=cafe "Müze Cafe", [138.78, -9.93]),
         way 1376092811 (building=yes, iki kanatlı taban izi),
         way 1552246177 (retaining_wall), way 438380274 (servis yolu)
  - Yükseklik haritası: belgeler/saray/cevre-yukseklik.{json,bin} (z ≈ +12,6..+15,7 m)
  - Fotoğraflar: 037 (sağ alt kırmızı çatılı bina), 038 (güneydoğu yamaç), 025
  - Not: Kapı/pencere, saçak, teras masaları ve şemsiyeler fotoğraf ölçeğinden [tahmin].
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import (
    Orgu, bulutlu_gok_kur, carp_nesne_ekle, cephe_tas_malzeme,
    doku_malzeme, duz_malzeme, glb_disa_aktar, orgu_nesne,
)
from saray_kapi import cumle_kapisi_kur, kapi_malzemeleri_kur
from saray_dogu_cephe import dogu_cephe_kur
from saray_guney_cephe import guney_cephe_kur
from saray_cevre_meydan import YukseklikHaritasi, cevre_meydan_kur, serit_yol_ekle
from saray_cevre_kaya import cevre_kaya_kur


def kanat_bina_ekle(g, cx, cy, z_taban, boy, derinlik, aci_rad, h_kaide=0.55, h_duvar=3.35, h_cati=1.35):
    """Döndürülmüş tek katlı kafe kanadı: kaide + krem duvar + pencereler + kırma kırmızı çatı."""
    ca, sa = math.cos(aci_rad), math.sin(aci_rad)

    def w(lx, ly, lz):
        return (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, z_taban + lz)

    hb, hd = boy * 0.5, derinlik * 0.5

    def prizma(m, za, zb, ex=0.0, col=(0.95, 0.94, 0.92, 1.0)):
        a0, b0 = w(-hb - ex, -hd - ex, za), w(hb + ex, -hd - ex, za)
        b1, a1 = w(hb + ex, hd + ex, za), w(-hb - ex, hd + ex, za)
        A0, B0 = w(-hb - ex, -hd - ex, zb), w(hb + ex, -hd - ex, zb)
        B1, A1 = w(hb + ex, hd + ex, zb), w(-hb - ex, hd + ex, zb)
        g.dortgen(m, a0, b0, B0, A0, 1.8, col=col)
        g.dortgen(m, b0, b1, B1, B0, 1.8, col=col)
        g.dortgen(m, b1, a1, A1, B1, 1.8, col=col)
        g.dortgen(m, a1, a0, A0, A1, 1.8, col=col)
        g.dortgen(m, A0, B0, B1, A1, 1.8, col=col)

    # Bazalt kaide + krem cephe duvarı
    prizma('tas_bazalt', -0.40, h_kaide, ex=0.04)
    prizma('duvar_krem', h_kaide, h_duvar, ex=0.0)

    # Güney (-hd) ön yüzünde panoramik pencereler + kapı
    n_penc = max(2, int(boy / 3.4))
    dx = (boy - 2.4) / max(1, n_penc - 1)
    for k in range(n_penc):
        px = -(boy - 2.4) * 0.5 + k * dx
        is_kapi = (k == n_penc // 2)
        pw = 1.50 if is_kapi else 1.85
        z0 = 0.05 if is_kapi else 0.95
        z1 = 2.25 if is_kapi else 2.45
        y_cam = -hd - 0.03
        y_cer = -hd - 0.05
        # Koyu çerçeve + cam
        g.dortgen('metal_koyu', w(px - pw * 0.5 - 0.07, y_cer, z0 - 0.06),
                  w(px + pw * 0.5 + 0.07, y_cer, z0 - 0.06),
                  w(px + pw * 0.5 + 0.07, y_cer, z1 + 0.06),
                  w(px - pw * 0.5 - 0.07, y_cer, z1 + 0.06), 1.0)
        g.dortgen('cam_kafe', w(px - pw * 0.5, y_cam - 0.03, z0),
                  w(px + pw * 0.5, y_cam - 0.03, z0),
                  w(px + pw * 0.5, y_cam - 0.03, z1),
                  w(px - pw * 0.5, y_cam - 0.03, z1), 1.0)

    # Kırmızı kırma çatı (saçak taşması +0,45 m)
    ox, oy = hb + 0.45, hd + 0.45
    e0, e1, e2, e3 = w(-ox, -oy, h_duvar), w(ox, -oy, h_duvar), w(ox, oy, h_duvar), w(-ox, oy, h_duvar)
    mx = max(1.0, hb - 1.4)
    r0, r1 = w(-mx, 0.0, h_duvar + h_cati), w(mx, 0.0, h_duvar + h_cati)
    g.dortgen('cati_kirmizi', e0, e1, r1, r0, 2.0)
    g.dortgen('cati_kirmizi', e2, e3, r0, r1, 2.0)
    g.dortgen('cati_kirmizi', e1, e2, r1, r1, 2.0)
    g.dortgen('cati_kirmizi', e3, e0, r0, r0, 2.0)
    # Saçak altı
    g.dortgen('duvar_krem', e3, e2, e1, e0, 2.0, col=(0.78, 0.76, 0.72, 1.0))


def masa_semsiye_ekle(g, x, y, z, semsiyeli=True):
    """Kafe terası masa + 2 sandalye + opsiyonel şemsiye."""
    # Masa
    g.kutu('metal_koyu', (x - 0.05, y - 0.05, z), (x + 0.05, y + 0.05, z + 0.74), 0.5)
    g.kutu('ahsap_lamine', (x - 0.45, y - 0.45, z + 0.74), (x + 0.45, y + 0.45, z + 0.79), 0.8)
    # 2 sandalye
    for sx in (-0.68, 0.68):
        g.kutu('ahsap_lamine', (x + sx - 0.20, y - 0.20, z + 0.42), (x + sx + 0.20, y + 0.20, z + 0.46), 0.5)
        g.kutu('metal_koyu', (x + sx - 0.16, y - 0.16, z), (x + sx + 0.16, y + 0.16, z + 0.42), 0.5)
    if semsiyeli:
        g.kutu('metal_koyu', (x - 0.03, y - 0.03, z + 0.79), (x + 0.03, y + 0.03, z + 2.45), 0.5)
        hz, uz = z + 2.15, z + 2.58
        s = 1.35
        c0, c1, c2, c3 = (x - s, y - s, hz), (x + s, y - s, hz), (x + s, y + s, hz), (x - s, y + s, hz)
        t = (x, y, uz)
        for a, b in ((c0, c1), (c1, c2), (c2, c3), (c3, c0)):
            g.dortgen('semsiye_kumas', a, b, t, t, 1.0)


def cevre_kafe_kur(kok):
    yh = YukseklikHaritasi(kok)
    g = Orgu()
    baglam = Orgu()

    Z_TERAS = 15.85  # Müze Cafe teras kotu (cevre-yukseklik: 14,1..16,0 m; arazi üstünde net)

    # ─── 1. Teras Platformu & İstinat Duvarı (way 1552246177) ───
    # Batı-doğu eğimli terasa oturan iki kademeli taş/parke teras + 2,6 m etek
    teras_poly = [
        (127.0, -21.5), (144.5, -17.5), (162.5, -6.0),
        (160.0, 5.5), (143.0, -2.5), (128.0, -6.0),
    ]
    # Basit üçgenleştirme: merkez (144.0, -9.0) üzerinden yelpaze
    mc = (144.0, -9.0, Z_TERAS)
    n_p = len(teras_poly)
    for i in range(n_p):
        p0 = (teras_poly[i][0], teras_poly[i][1], Z_TERAS)
        p1 = (teras_poly[(i + 1) % n_p][0], teras_poly[(i + 1) % n_p][1], Z_TERAS)
        g.dortgen('parke_tasi', p0, p1, mc, mc, 2.5)
        # İstinat eteği (-3,5 m araziye iner)
        g.dortgen('tas_bazalt', (p0[0], p0[1], Z_TERAS - 3.5), (p1[0], p1[1], Z_TERAS - 3.5),
                  p1, p0, 2.0, col=(0.78, 0.76, 0.74, 1.0))

    # ─── 2. Servis Yolundan Terasa İnen Merdiven & Yaya Yolu ───
    # YOL_SERVIS_DOGU (140.2, -26.7, z≈17.55) -> teras kenarı (141.0, -18.0, z=15.85)
    serit_yol_ekle(g, yh, [(140.24, -26.71), (141.0, -21.8)], 2.4, 'parke_tasi', etek_der=1.4, bordur=True)
    n_bas = 8
    z_yol = yh.z(141.0, -21.8) + 0.10
    for k in range(n_bas):
        t0, t1 = k / n_bas, (k + 1) / n_bas
        by0 = -21.8 + t0 * (-18.0 + 21.8)
        by1 = -21.8 + t1 * (-18.0 + 21.8)
        bz = z_yol + t1 * (Z_TERAS - z_yol)
        g.kutu('beton_bordur', (139.8, by0, min(z_yol, Z_TERAS) - 1.2), (142.2, by1, bz), 1.0)

    # ─── 3. Müze Cafe Binası (OSM way 1376092811 iki kanatlı iz) ───
    # Batı kanadı: merkez (137.8, -9.4), boy 14,5 m, derinlik 6,8 m, açı ~19°
    kanat_bina_ekle(g, 137.8, -9.4, Z_TERAS, 14.5, 6.8, math.radians(19.0))
    # Doğu kanadı: merkez (151.9, -2.9), boy 15,8 m, derinlik 6,8 m, açı ~31°
    kanat_bina_ekle(g, 151.9, -2.9, Z_TERAS, 15.8, 6.8, math.radians(31.0))

    # ─── 4. Teras Masaları & Şemsiyeler [tahmin] ───
    for mx, my, sem in ((135.5, -15.5, True), (140.5, -14.2, False), (146.5, -11.5, True), (152.5, -8.0, True)):
        masa_semsiye_ekle(g, mx, my, Z_TERAS, semsiyeli=sem)

    # ─── 5. Çarpışma Kutuları (carp_*, 5 adet ≤ 8) ───
    carp = [
        ('carp_kafe_bati_kanat', (130.0, -14.0, Z_TERAS - 0.5), (145.0, -4.5, Z_TERAS + 4.7)),
        ('carp_kafe_dogu_kanat', (144.0, -8.5, Z_TERAS - 0.5), (160.0, 2.5, Z_TERAS + 4.7)),
        ('carp_kafe_teras', (128.0, -20.5, Z_TERAS - 2.5), (161.5, -10.0, Z_TERAS)),
        ('carp_kafe_merdiven', (139.7, -22.0, z_yol - 0.5), (142.3, -17.8, Z_TERAS + 0.2)),
        ('carp_kafe_semsiye', (134.5, -16.5, Z_TERAS), (153.5, -7.0, Z_TERAS + 2.6)),
    ]

    # ─── 6. Render Bağlamı: Gerçek Oyun Arazisi (GLB'ye GİRMEZ) ───
    a_adim = 3.0
    ax0, ax1, ay0, ay1 = -60.0, 195.0, -110.0, 60.0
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
    CIKTI = os.path.abspath(sec('cikti', 'out/saray-cevre-kafe'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-cevre'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-cevre-kafe]', *a, flush=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = cevre_kafe_kur(KOK)
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 20000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 20000')

    malzemeler = kapi_malzemeleri_kur(bpy, DOKU_KOK)
    malzemeler['tas_cephe'] = cephe_tas_malzeme(bpy, DOKU_KOK)
    malzemeler['duvar_krem'] = duz_malzeme(bpy, 'duvar_krem', '#dfd5c7', 0.88)
    malzemeler['cati_kirmizi'] = duz_malzeme(bpy, 'cati_kirmizi', '#8f3a29', 0.55, metalik=0.15)
    malzemeler['cam_kafe'] = duz_malzeme(bpy, 'cam_kafe', '#26343f', 0.08, metalik=0.25)
    malzemeler['semsiye_kumas'] = duz_malzeme(bpy, 'semsiye_kumas', '#e8dfd1', 0.85)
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

    kafe_obj, _ = orgu_nesne(bpy, 'saray_cevre_kafe', orgu, malzemeler)
    orgu_nesne(bpy, 'arazi_baglam', baglam, malzemeler)

    # Render bağlamı: kapı, cepheler, meydan, kaya (GLB'ye GİRMEZ)
    kapi_orgu, _, _ = cumle_kapisi_kur()
    orgu_nesne(bpy, 'cumle_kapisi_baglam', kapi_orgu, malzemeler)
    dogu_orgu, _, _ = dogu_cephe_kur()
    orgu_nesne(bpy, 'dogu_cephe_baglam', dogu_orgu, malzemeler)
    guney_orgu, _, _ = guney_cephe_kur()
    orgu_nesne(bpy, 'guney_cephe_baglam', guney_orgu, malzemeler)
    meydan_orgu, _, _ = cevre_meydan_kur(KOK)
    orgu_nesne(bpy, 'cevre_meydan_baglam', meydan_orgu, malzemeler)
    kaya_orgu, _, _ = cevre_kaya_kur(KOK)
    orgu_nesne(bpy, 'cevre_kaya_baglam', kaya_orgu, malzemeler)

    export_nesneler = [kafe_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()
    glb_yol = os.path.join(CIKTI, 'saray-cevre-kafe.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, kafe_obj)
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

    # Kafe yakından (arazi üstünden, teras + merdiven + iki kanat)
    cek('kafe_yakin.png', (118.0, -29.0, 23.5), (145.0, -7.0, 17.5), lens=32.0)
    # 037 yönünden saray + kayalık + sağda Müze Cafe
    cek('037_kafe.png', (78.0, -125.0, 36.0), (62.0, -10.0, 8.0), lens=24.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['kafe_yakin.png', '037_kafe.png'],
    }
    with open(os.path.join(CIKTI, 'saray-cevre-kafe.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        kok = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        g, baglam, carp = cevre_kafe_kur(kok)
        print('Üçgen (çevre kafe):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(),
              'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
