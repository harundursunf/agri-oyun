"""İshak Paşa Sarayı — Doğu Cephesi (Kapının İki Yanı, İlk ≈8 m Derinlik) (Görev 2).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_dogu_cephe.py -- \\
    --cikti out/saray-dogu-cephe --gorsel ciktilar/saray-dogu-cephe

Koordinat sistemi (SARAY.md §2.1):
  Blender: +X bina-doğusu (dışarı), +Y bina-kuzeyi (dışarıdan bakınca sağ), +Z yukarı.
  Orijin (0, 0, 0): cümle kapısı dış yüzünün orta noktası, 2. avlu döşemesi kotu (z = 0).

Ölçü ve kaynak tablosu (SARAY.md §4.1–4.3, §5–§7 ve saray-tarif.json):
  - Doğu cephe toplam genişliği: 50,93 m (y: -20,86 .. +30,07)  [dogrulandi: plan 50,13 / metin 50 / OSM 49,85]
  - Güney kanat ön yüzü: x = -1,13 m (y: -20,86 .. -5,25)     [celiskili: plan 1,13 m / Lev. XLVII 1,0 m]
  - Kuzey kanat ön yüzü: x = -2,58 m (y: +5,25 .. +30,07)     [celiskili: plan 2,58 m / Lev. XLVII 2,3 m]
  - Kapıda basamak: 1,45 m (kuzey parça daha geride)          [celiskili: plan 1,45 m]
  - Cephe duvarı yüksekliği: eşikten ≈7,0 m → z ≈ +7,22 m     [tahmin: SARAY.md §4.2, foto 072/079]
  - Derinlik kapsamı: ilk ≈8 m (güney x: -9,13, kuzey x: -10,58)
  - Açıklık / pencere: doğu cephede ve ilk 8 m yan yüzlerde YOK [dogrulandi: foto 079, 027, 016]
  - KD köşe alt beden duvarı: koyu kesme taş (tas_koyu_set)    [tahmin: SARAY.md §4.1, foto 016, 079]
  - Koruma çatısı (2009): kuzey sırada beşik alınlıklı cam/çatı, güneyde alçak çatı [tahmin: foto 079, 016]
  - CC0 dokular: saray_ortak.py (Poly Haven red_sandstone_wall, medieval_blocks_03, dark_wood, rock_wall_16)
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import (
    Orgu, POLYHAVEN_DOKULAR, bloklu_duvar_on, bloklu_duvar_yan,
    bulutlu_gok_kur, carp_nesne_ekle, doku_malzeme, duz_malzeme,
    glb_disa_aktar, hex_linear, orgu_nesne, polyhaven_hazirla,
)
from saray_kapi import cumle_kapisi_kur, kapi_malzemeleri_kur


def cephe_tas_malzeme(bpy, doku_kok):
    """079 ve 027'deki doygun toprak-oker/turuncu-kahve ve alt yarı koyu lekeli cephe malzemesi (kapıdan ayrı)."""
    diff_yol, nor_yol = polyhaven_hazirla('red_sandstone_wall', doku_kok)
    m = bpy.data.materials.new('tas_cephe')
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')

    tex_d = nt.nodes.new('ShaderNodeTexImage')
    tex_d.image = bpy.data.images.load(diff_yol)

    bc = nt.nodes.new('ShaderNodeBrightContrast')
    bc.inputs['Bright'].default_value = 0.04
    bc.inputs['Contrast'].default_value = 0.25
    nt.links.new(tex_d.outputs['Color'], bc.inputs['Color'])

    # Sıcak toprak-oker / altın-kumtaşı çarpan (kapıyla uyumlu, pembe değil)
    mix_oker = nt.nodes.new('ShaderNodeMix')
    mix_oker.data_type = 'RGBA'
    mix_oker.blend_type = 'MULTIPLY'
    mix_oker.inputs['Factor'].default_value = 0.72
    mix_oker.inputs[7].default_value = hex_linear('#c99a6c')
    nt.links.new(bc.outputs['Color'], mix_oker.inputs[6])

    # Köşe rengi (bloklar arası doğal ton farkı)
    vcol = nt.nodes.new('ShaderNodeAttribute')
    vcol.attribute_name = 'Col'
    mix_v = nt.nodes.new('ShaderNodeMix')
    mix_v.data_type = 'RGBA'
    mix_v.blend_type = 'MULTIPLY'
    mix_v.inputs['Factor'].default_value = 1.0
    nt.links.new(mix_oker.outputs[2], mix_v.inputs[6])
    nt.links.new(vcol.outputs['Color'], mix_v.inputs[7])

    # Alt yarıda (z < 3,8 m) ve organik gürültüyle koyu kahverengi leke/nem maskesi (079/027)
    tcoord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tcoord.outputs['Object'], sep.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.22
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(tcoord.outputs['Object'], noise.inputs['Vector'])

    # Z/6 + noise -> alt bölge maskesi
    z_div = nt.nodes.new('ShaderNodeMath')
    z_div.operation = 'DIVIDE'
    z_div.inputs[1].default_value = 6.5
    nt.links.new(sep.outputs['Z'], z_div.inputs[0])

    n_mul = nt.nodes.new('ShaderNodeMath')
    n_mul.operation = 'MULTIPLY'
    n_mul.inputs[1].default_value = 0.65
    nt.links.new(noise.outputs['Fac'], n_mul.inputs[0])

    z_add = nt.nodes.new('ShaderNodeMath')
    z_add.operation = 'ADD'
    nt.links.new(z_div.outputs['Value'], z_add.inputs[0])
    nt.links.new(n_mul.outputs['Value'], z_add.inputs[1])

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = hex_linear('#78563c')  # alt / koyu leke kahvesi
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(z_add.outputs['Value'], ramp.inputs['Fac'])

    mix_leke = nt.nodes.new('ShaderNodeMix')
    mix_leke.data_type = 'RGBA'
    mix_leke.blend_type = 'MULTIPLY'
    mix_leke.inputs['Factor'].default_value = 0.50
    nt.links.new(mix_v.outputs[2], mix_leke.inputs[6])
    nt.links.new(ramp.outputs['Color'], mix_leke.inputs[7])

    nt.links.new(mix_leke.outputs[2], p.inputs['Base Color'])

    tex_n = nt.nodes.new('ShaderNodeTexImage')
    tex_n.image = bpy.data.images.load(nor_yol)
    tex_n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = 1.1
    nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

    p.inputs['Roughness'].default_value = 0.94
    p.inputs['Metallic'].default_value = 0.0
    if 'Specular IOR Level' in p.inputs:
        p.inputs['Specular IOR Level'].default_value = 0.12
    m.use_backface_culling = True
    return m


def koruma_catisi_ekle(g, x0, x1, y0, y1, z_taban, z_tepe, dogu_alnlk=False):
    """Kuzey veya güney kanat üzerindeki 2009 koruma çatısı (ilk 8 m kesiti)."""
    ym = 0.5 * (y0 + y1)
    wy = 0.5 * (y1 - y0)
    # Yan alçak cam/çerçeve duvarı + beyaz bant
    g.kutu('beyaz_panjur', (x0, y0, z_taban), (x1, y1, z_taban + 0.16), 1.5)
    # Kavisli/beşik çatı profili (5 segmentli yay)
    n_seg = 6
    pts = []
    for i in range(n_seg + 1):
        t = -1.0 + 2.0 * i / n_seg
        py = ym + t * wy
        pz = z_taban + 0.16 + (z_tepe - (z_taban + 0.16)) * math.cos(t * math.pi * 0.42)
        pts.append((py, pz))

    for i in range(n_seg):
        py0, pz0 = pts[i]
        py1, pz1 = pts[i + 1]
        # Üst koyu gri/antrasit çatı örtüsü
        g.dortgen('cati_koyu', (x0, py0, pz0 + 0.06), (x0, py1, pz1 + 0.06),
                  (x1, py1, pz1 + 0.06), (x1, py0, pz0 + 0.06), 2.0)
        g.dortgen('cati_koyu', (x1, py0, pz0), (x1, py1, pz1),
                  (x1, py1, pz1 + 0.06), (x1, py0, pz0 + 0.06), 2.0)
        # Doğu ucunda cam/çerçeve alınlık
        if dogu_alnlk:
            g.dortgen('cam_koruma', (x1 - 0.04, py0, z_taban + 0.16), (x1 - 0.04, py1, z_taban + 0.16),
                      (x1 - 0.04, py1, pz1), (x1 - 0.04, py0, pz0), 1.5)
            # Dikey beyaz kayıt
            g.kutu('beyaz_panjur', (x1 - 0.06, py0 - 0.03, z_taban + 0.16),
                   (x1 + 0.02, py0 + 0.03, pz0), 1.0)


def dogu_cephe_kur():
    g = Orgu()
    baglam = Orgu()

    Z_UST = 7.22
    Z_ESIK = 0.22

    # ─── 1. Güney Doğu Cephe Kanadı (y: -20,86 .. -5,30; kapıya tam sıfır, derinlik ≈ 8 m) ───
    YG0, YG1 = -20.86, -5.30
    XG_ON, XG_ARK = -1.13, -9.13
    g.kutu('tas_cephe', (XG_ARK, YG0, -1.50), (XG_ON - 0.02, YG1, Z_UST), 1.8, col=(0.42, 0.35, 0.30, 1.0))
    bloklu_duvar_on(g, 'tas_cephe', XG_ON, YG0 + 0.04, YG1 - 0.02, -0.40, Z_UST, sira_h=0.41, seed=303)
    bloklu_duvar_yan(g, 'tas_cephe', YG0, XG_ARK + 0.04, XG_ON - 0.04, -1.20, Z_UST, yon_sgn=-1.0, sira_h=0.41, seed=313)
    g.kutu('tas_cephe', (XG_ARK, YG0 - 0.04, Z_UST - 0.22), (XG_ON + 0.06, YG1, Z_UST + 0.04), 1.8)
    koruma_catisi_ekle(g, XG_ARK, XG_ON - 1.25, YG0 + 0.85, YG1 - 2.60, Z_UST, Z_UST + 0.65, dogu_alnlk=False)

    # ─── 2. Kuzey Doğu Cephe Kanadı (y: +5,30 .. +29,27; toplam genişlik tam 50,13 m) ───
    YK0, YK1 = 5.30, 29.27
    XK_ON, XK_ARK = -2.58, -10.58
    g.kutu('tas_cephe', (XK_ARK, YK0, -1.50), (XK_ON - 0.02, YK1, Z_UST), 1.8, col=(0.42, 0.35, 0.30, 1.0))
    bloklu_duvar_on(g, 'tas_cephe', XK_ON, YK0 + 0.02, YK1 - 0.04, -0.40, Z_UST, sira_h=0.41, seed=404)
    bloklu_duvar_yan(g, 'tas_cephe', YK1, XK_ARK + 0.04, XK_ON - 0.04, 0.80, Z_UST, yon_sgn=1.0, sira_h=0.41, seed=414)
    # KD köşesi ve kuzey cephe alt beden/set duvarı (tas_koyu_set: küçük koyu kesme taş)
    g.kutu('tas_koyu_set', (XK_ARK, YK0 + 16.0, -3.50), (XK_ON + 0.05, YK1 + 0.08, 1.05), 1.2, col=(0.78, 0.72, 0.68, 1.0))
    bloklu_duvar_on(g, 'tas_koyu_set', XK_ON + 0.05, YK0 + 17.0, YK1 + 0.04, -3.40, 1.05, sira_h=0.28, cikinti=0.015, seed=424)
    bloklu_duvar_yan(g, 'tas_koyu_set', YK1 + 0.06, XK_ARK + 0.04, XK_ON + 0.02, -3.40, 1.05, yon_sgn=1.0, sira_h=0.28, cikinti=0.015, seed=434)
    g.kutu('tas_cephe', (XK_ARK, YK0, Z_UST - 0.22), (XK_ON + 0.06, YK1 + 0.04, Z_UST + 0.04), 1.8)
    koruma_catisi_ekle(g, XK_ARK, XK_ON - 0.55, YK0 + 8.50, YK1 - 0.80, Z_UST, Z_UST + 1.35, dogu_alnlk=True)

    # ─── 3. Render Bağlamı (GLB'ye GİRMEZ: ön meydan zemini + yamaç + 1,75 m ölçek silindiri) ───
    baglam.dortgen('zemin_dis', (-12.0, -45.0, Z_ESIK), (55.0, -45.0, Z_ESIK),
                   (55.0, 22.0, Z_ESIK), (-12.0, 22.0, Z_ESIK), 3.0)
    # Kuzeye doğru hafif düşen yamaç zemini (KD köşe beden duvarını göstermek için)
    baglam.dortgen('zemin_dis', (-12.0, 22.0, Z_ESIK), (55.0, 22.0, Z_ESIK),
                   (55.0, 55.0, -4.5), (-12.0, 55.0, -4.5), 3.0)
    baglam.silindir_z('olcek_insan', 2.20, -2.35, 0.22, 0.22, Z_ESIK, Z_ESIK + 1.75, n=16, olcek=1.0)

    # ─── 4. Çarpışma Kutuları (carp_*, en çok 8) ───
    carp = [
        ('carp_dogu_guney', (XG_ARK, YG0, -1.50), (XG_ON, YG1, Z_UST)),
        ('carp_dogu_kuzey', (XK_ARK, YK0, -3.50), (XK_ON, YK1, Z_UST)),
    ]

    return g, baglam, carp


def blender_calistir():
    import bpy
    import mathutils

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    CIKTI = os.path.abspath(sec('cikti', 'out/saray-dogu-cephe'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-dogu-cephe'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-dogu-cephe]', *a, flush=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = dogu_cephe_kur()
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 25000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 25000')

    # Malzemeler (kapı malzemesi tas_krem'e dokunulmaz; cephe ayrı tas_cephe kullanır)
    malzemeler = kapi_malzemeleri_kur(bpy, DOKU_KOK)
    malzemeler['tas_cephe'] = cephe_tas_malzeme(bpy, DOKU_KOK)
    asset_set, hex_set, pur_set = POLYHAVEN_DOKULAR['tas_koyu_set']
    malzemeler['tas_koyu_set'] = doku_malzeme(bpy, 'tas_koyu_set', asset_set, hex_set, pur_set, DOKU_KOK)
    malzemeler['cati_koyu'] = duz_malzeme(bpy, 'cati_koyu', '#2f3338', 0.58, metalik=0.35)
    malzemeler['cam_koruma'] = duz_malzeme(bpy, 'cam_koruma', '#5a636d', 0.12, metalik=0.10)

    cephe_obj, _ = orgu_nesne(bpy, 'dogu_cephe', orgu, malzemeler)
    baglam_obj, _ = orgu_nesne(bpy, 'render_baglam', baglam, malzemeler)

    # Render için cümle kapısını da sahneye ekle (GLB'ye GİRMEZ)
    kapi_orgu, _, _ = cumle_kapisi_kur()
    kapi_obj, _ = orgu_nesne(bpy, 'cumle_kapisi_baglam', kapi_orgu, malzemeler)

    export_nesneler = [cephe_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()

    glb_yol = os.path.join(CIKTI, 'saray-dogu-cephe.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, cephe_obj)
    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {n_ucgen} üçgen)')

    # Render öncesi carp_ nesnelerini gizle
    for o in export_nesneler:
        if o.name.startswith('carp_'):
            o.hide_render = True

    scene = bulutlu_gok_kur(bpy)
    cam_d = bpy.data.cameras.new('Kamera')
    cam_o = bpy.data.objects.new('Kamera', cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def cek(ad, pos, hedef, lens=28.0, ortho=None):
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

    # Oran denetimi için ortografik ön görüntü (50,13 m cepheyi tam alır)
    cek('dogu_ortho.png', (45.0, 4.2, 5.5), (-1.5, 4.2, 5.5), ortho=58.0)
    # 073 geniş ön (bulutlu)
    cek('073_genis.png', (16.5, -2.5, 2.0), (-1.0, 0.5, 5.4), lens=21.0)
    # 016 doğu-kuzeydoğu bakış (bulutlu)
    cek('016_kd_bakis.png', (32.0, 34.0, 7.5), (-3.0, 14.0, 3.8), lens=32.0)

    # Güneşli ışık (079 ve 027 gibi güneşli çekimler: güney-batı/güney-doğu yönlü güneş)
    sun_o = bpy.data.objects.get('Gunes')
    if sun_o and sun_o.data:
        sun_o.data.energy = 2.6
        sun_o.data.angle = math.radians(2.0)
        # 079: güneş yüksek güney-batıdan
        sun_o.rotation_euler = (math.radians(48.0), math.radians(-12.0), math.radians(-105.0))
    cek('079_panorama.png', (38.0, -3.5, 6.2), (-2.0, 4.0, 4.5), lens=24.0)
    if sun_o and sun_o.data:
        # 027: akşamüstü doğu-güneydoğu güneşi
        sun_o.rotation_euler = (math.radians(58.0), math.radians(12.0), math.radians(-55.0))
    cek('027_gd_ust.png', (38.0, -40.0, 19.0), (-3.0, 3.0, 4.2), lens=34.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['dogu_ortho.png', '073_genis.png', '079_panorama.png', '027_gd_ust.png', '016_kd_bakis.png'],
    }
    with open(os.path.join(CIKTI, 'saray-dogu-cephe.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        g, baglam, carp = dogu_cephe_kur()
        print('Üçgen (doğu cephe):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(),
              'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
