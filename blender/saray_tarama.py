"""İshak Paşa Sarayı — Fotogrametri Taraması (Funes) Hizalama, Kesme ve GLB (FOTOGRAMETRİ 1).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_tarama.py -- \\
    --cikti out/saray-tarama --gorsel ciktilar/saray-tarama

Kaynak: kaynak/funes-ishakpasa/ (CC BY-NC 4.0, Huan Xu & Yixuan Xie, funes.world)
Hedef çerçeve: SARAY.md §2.1 kapı yerel çerçevesi (+X doğu, +Y kuzey, +Z yukarı).
Hizalama: OSM relation 1382693 dış halkası (way 95822585), PCA + 2B ICP (iki 180° yönü sınar).
"""

from collections import deque
import json
import math
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from saray_ortak import bulutlu_gok_kur, carp_nesne_ekle, glb_disa_aktar

LISANS = 'CC BY-NC 4.0, Huan Xu & Yixuan Xie (funes.world)'

# OSM relation 1382693 outer (way 95822585), kapı yerel çerçevesinde (araclar/arazi/anlik/osm-dogubayazit.json)
OSM_OUTER = [
    (-82.08, -18.54), (-84.32, -17.16), (-124.23, -17.02), (-123.30, 21.32),
    (-80.37, 20.96), (-80.49, 28.76), (-72.16, 28.83), (-3.03, 29.00),
    (-0.10, 4.89), (0.00, 0.00), (0.44, -20.80), (-37.92, -23.26),
    (-68.86, -37.84), (-82.60, -37.57),
]


def poligon_icinde_mi(x, y, poly):
    ic = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1):
            ic = not ic
    return ic


def poligon_en_yakin(px, py, poly):
    best_d2 = 1e18
    best_q = (px, py)
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / max(L2, 1e-12)))
        qx, qy = x1 + t * dx, y1 + t * dy
        d2 = (px - qx) ** 2 + (py - qy) ** 2
        if d2 < best_d2:
            best_d2 = d2
            best_q = (qx, qy)
    return best_q[0], best_q[1], math.sqrt(best_d2)


def poligon_mesafe(x, y, poly):
    _, _, d = poligon_en_yakin(x, y, poly)
    return d if poligon_icinde_mi(x, y, poly) else -d


def yukseklik_oku_kapi(kok):
    """belgeler/saray/cevre-yukseklik.bin içinden kapı önü (3,5; 0) kotunu okur."""
    json_yol = os.path.join(kok, 'belgeler', 'saray', 'cevre-yukseklik.json')
    bin_yol = os.path.join(kok, 'belgeler', 'saray', 'cevre-yukseklik.bin')
    if not os.path.exists(json_yol) or not os.path.exists(bin_yol):
        return 0.0
    with open(json_yol, 'r', encoding='utf-8') as f:
        meta = json.load(f)
    iz = meta['izgara']
    nx = int(iz['nx'])
    ix = round((3.5 - float(iz['xMin'])) / float(iz['adim']))
    iy = round((0.0 - float(iz['yMin'])) / float(iz['adim']))
    with open(bin_yol, 'rb') as f:
        f.seek((iy * nx + ix) * 4)
        return struct.unpack('<f', f.read(4))[0]


def obj_yukle(obj_yol):
    """OBJ'den ham köşeleri (Z-yukarı Blender çerçevesinde: x, -z, y), UV'leri ve yüzleri okur."""
    verts = []
    uvs = []
    faces = []  # [(v_idx_tuple, uv_idx_tuple)]
    with open(obj_yol, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            if line.startswith('v '):
                p = line.split()
                verts.append((float(p[1]), -float(p[3]), float(p[2])))
            elif line.startswith('vt '):
                p = line.split()
                uvs.append((float(p[1]), float(p[2])))
            elif line.startswith('f '):
                p = line.split()[1:]
                vi, ti = [], []
                for tok in p:
                    sp = tok.split('/')
                    vi.append(int(sp[0]) - 1)
                    ti.append(int(sp[1]) - 1 if len(sp) > 1 and sp[1] else 0)
                if len(vi) == 3:
                    faces.append((tuple(vi), tuple(ti)))
                elif len(vi) > 3:
                    for k in range(1, len(vi) - 1):
                        faces.append(((vi[0], vi[k], vi[k + 1]), (ti[0], ti[k], ti[k + 1])))
    return verts, uvs, faces


def hizalama_hesapla(verts, z_kapi_hedef=0.0):
    """Dikey duvar dedektörü + PCA + 2B ICP (iki 180° yönü dener) + düşey hizalama."""
    gs = 0.25
    cells = {}
    for x, y, z in verts:
        k = (round(x / gs), round(y / gs))
        if k not in cells:
            cells[k] = [x, y, z, z, 1]
        else:
            c = cells[k]
            c[0] += x
            c[1] += y
            if z < c[2]:
                c[2] = z
            if z > c[3]:
                c[3] = z
            c[4] += 1

    wall_cells = {k: (c[0] / c[4], c[1] / c[4]) for k, c in cells.items() if c[3] > -0.65 and (c[3] - c[2]) > 0.25}
    vis = set()
    best = []
    for start in wall_cells:
        if start in vis:
            continue
        q = deque([start])
        vis.add(start)
        comp = []
        while q:
            c = q.popleft()
            comp.append(c)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nb = (c[0] + dx, c[1] + dy)
                    if nb in wall_cells and nb not in vis:
                        vis.add(nb)
                        q.append(nb)
        if len(comp) > len(best):
            best = comp
    pts = [wall_cells[c] for c in best]

    mx = sum(p[0] for p in pts) / len(pts)
    my = sum(p[1] for p in pts) / len(pts)
    cxx = sum((p[0] - mx) ** 2 for p in pts)
    cxy = sum((p[0] - mx) * (p[1] - my) for p in pts)
    cyy = sum((p[1] - my) ** 2 for p in pts)
    ang_pca = 0.5 * math.atan2(2 * cxy, cxx - cyy)

    omx = sum(p[0] for p in OSM_OUTER) / len(OSM_OUTER)
    omy = sum(p[1] for p in OSM_OUTER) / len(OSM_OUTER)
    ocxx = sum((p[0] - omx) ** 2 for p in OSM_OUTER)
    ocxy = sum((p[0] - omx) * (p[1] - omy) for p in OSM_OUTER)
    ocyy = sum((p[1] - omy) ** 2 for p in OSM_OUTER)
    o_ang = 0.5 * math.atan2(2 * ocxy, ocxx - ocyy)

    def proj_len(ps, a):
        ca, sa = math.cos(a), math.sin(a)
        v = [p[0] * ca + p[1] * sa for p in ps]
        return max(v) - min(v)

    s0 = proj_len(OSM_OUTER, o_ang) / proj_len(pts, ang_pca)

    def icp_kur(init_th):
        s, th = s0, init_th
        tx = omx - s * (mx * math.cos(th) - my * math.sin(th))
        ty = omy - s * (mx * math.sin(th) + my * math.cos(th))
        # Kaba ICP -> ince dış duvar ICP
        for thresh, n_it in ((6.0, 20), (4.0, 15), (2.5, 15), (1.8, 15)):
            for _ in range(n_it):
                ct, st = math.cos(th), math.sin(th)
                src, dst, dists = [], [], []
                for x, y in pts:
                    wx = s * (x * ct - y * st) + tx
                    wy = s * (x * st + y * ct) + ty
                    qx, qy, d = poligon_en_yakin(wx, wy, OSM_OUTER)
                    if d < thresh:
                        src.append((x, y))
                        dst.append((qx, qy))
                        dists.append(d)
                n = len(src)
                if n < 10:
                    break
                smx = sum(p[0] for p in src) / n
                smy = sum(p[1] for p in src) / n
                dmx = sum(p[0] for p in dst) / n
                dmy = sum(p[1] for p in dst) / n
                a = sum((sx - smx) * (dx - dmx) + (sy - smy) * (dy - dmy) for (sx, sy), (dx, dy) in zip(src, dst))
                b = sum((sx - smx) * (dy - dmy) - (sy - smy) * (dx - dmx) for (sx, sy), (dx, dy) in zip(src, dst))
                den = sum((sx - smx) ** 2 + (sy - smy) ** 2 for sx, sy in src)
                th = math.atan2(b, a)
                s = math.hypot(a, b) / den
                ct, st = math.cos(th), math.sin(th)
                tx = dmx - s * (smx * ct - smy * st)
                ty = dmy - s * (smx * st + smy * ct)
        rms = math.sqrt(sum(d * d for d in dists) / max(1, len(dists)))
        return rms, s, th, tx, ty, len(dists)

    adaylar = [icp_kur(o_ang - ang_pca + k * math.pi) for k in (0, 1)]
    rms, s, th, tx, ty, n_icp = min(adaylar, key=lambda r: r[0])

    ct, st = math.cos(th), math.sin(th)
    wverts = [(s * (x * ct - y * st) + tx, s * (x * st + y * ct) + ty, s * z) for x, y, z in verts]
    kapi_on = sorted(v[2] for v in wverts if 1.5 <= v[0] <= 5.5 and -4.5 <= v[1] <= 4.5)
    z_off = z_kapi_hedef - kapi_on[len(kapi_on) // 2] if kapi_on else 0.0
    wverts = [(x, y, z + z_off) for x, y, z in wverts]

    return wverts, {
        'rms_m': round(rms, 3),
        'icp_nokta': n_icp,
        'olcek': round(s, 4),
        'donus_derece': round(math.degrees(th), 3),
        'oteleme_xy': [round(tx, 3), round(ty, 3)],
        'z_kayma_m': round(z_off, 3),
    }


def tarama_kes_ve_olcmek(wverts, faces, pay_m=1.5):
    """OSM_OUTER + pay_m dışındaki üçgenleri atar, kullanılmayan köşeleri temizler ve ölçüleri çıkarır."""
    icerde_v = [poligon_mesafe(x, y, OSM_OUTER) >= -pay_m for x, y, _ in wverts]
    secili_yuz = [f for f in faces if any(icerde_v[idx] for idx in f[0])]

    v_map = {}
    yeni_v = []
    yeni_f = []
    for vi, ti in secili_yuz:
        nvi = []
        for idx in vi:
            if idx not in v_map:
                v_map[idx] = len(yeni_v)
                yeni_v.append(wverts[idx])
            nvi.append(v_map[idx])
        yeni_f.append((tuple(nvi), ti))

    # Bağlı bileşen süzgeci (konum tabanlı): havada yüzen küçük (<100 üçgen) kırıntıları atar
    pos_to_faces = {}
    for fi, (nvi, _) in enumerate(yeni_f):
        for vi_idx in nvi:
            vx, vy, vz = yeni_v[vi_idx]
            pk = (round(vx * 20), round(vy * 20), round(vz * 20))
            pos_to_faces.setdefault(pk, []).append(fi)
    vis_f = [False] * len(yeni_f)
    tutulan_f = []
    for start_f in range(len(yeni_f)):
        if vis_f[start_f]:
            continue
        q = deque([start_f])
        vis_f[start_f] = True
        comp = []
        while q:
            cf = q.popleft()
            comp.append(cf)
            for vi_idx in yeni_f[cf][0]:
                vx, vy, vz = yeni_v[vi_idx]
                pk = (round(vx * 20), round(vy * 20), round(vz * 20))
                for nf in pos_to_faces.get(pk, ()):
                    if not vis_f[nf]:
                        vis_f[nf] = True
                        q.append(nf)
        if len(comp) >= 100:
            tutulan_f.extend(comp)
    yeni_f = [yeni_f[fi] for fi in tutulan_f]

    # Ölçü denetimi: uzun eksen, kapı genişliği, minare tepesi
    xs = [v[0] for v in yeni_v]
    uzun_eksen = max(xs) - min(xs)
    kapi_y = [v[1] for v in yeni_v if -5.5 <= v[0] <= 1.0 and 0.5 <= v[2] <= 11.5 and abs(v[1]) <= 6.0]
    kapi_genislik = (max(kapi_y) - min(kapi_y)) if kapi_y else 0.0
    minare_tepe = max(yeni_v, key=lambda v: v[2])
    kapi_merkez = (
        sum(v[0] for v in yeni_v if -1.0 <= v[0] <= 1.0 and abs(v[1]) <= 2.0) / max(1, sum(1 for v in yeni_v if -1.0 <= v[0] <= 1.0 and abs(v[1]) <= 2.0)),
        0.0,
    )

    olcu = {
        'kesilen_ucgen': len(yeni_f),
        'ham_ucgen': len(faces),
        'uzun_eksen_m': round(uzun_eksen, 2),
        'kapi_genislik_m': round(kapi_genislik, 2),
        'minare_tepe': [round(c, 2) for c in minare_tepe],
        'kapi_yeri': [round(kapi_merkez[0], 2), 0.0],
    }
    return yeni_v, yeni_f, olcu


def carp_kutulari_uret():
    """Dış duvarlar ve büyük kütleler için çarpışma kutuları (≤ 30; kapı geçidi y:-1,25..1,25, z<3,65 açık)."""
    return [
        # Cümle kapısı (geçit açık)
        ('carp_kapi_guney', (-5.2, -5.3, -0.5), (0.0, -1.25, 11.1)),
        ('carp_kapi_kuzey', (-5.2, 1.25, -0.5), (0.0, 5.3, 11.1)),
        ('carp_kapi_ust', (-5.2, -1.25, 3.65), (0.0, 1.25, 11.1)),
        # Doğu cephe duvarları
        ('carp_dogu_guney', (-9.1, -20.9, -1.5), (-0.5, -5.3, 7.2)),
        ('carp_dogu_kuzey', (-10.6, 5.3, -3.5), (-2.0, 29.5, 7.2)),
        # Güney cephe + eğik duvar + Harem güney
        ('carp_guney_dogu', (-34.0, -21.5, -1.5), (-9.1, -14.0, 7.3)),
        ('carp_guney_capraz_1', (-52.0, -30.0, -5.0), (-34.0, -20.5, 7.5)),
        ('carp_guney_capraz_2', (-69.0, -38.5, -8.5), (-52.0, -29.0, 7.5)),
        ('carp_guney_uc', (-82.6, -38.5, -9.5), (-69.0, -17.0, 7.5)),
        ('carp_harem_guney', (-123.5, -17.5, -9.5), (-82.6, -8.0, 11.5)),
        # Batı ve kuzey çevre duvarları
        ('carp_harem_bati', (-124.2, -17.0, -9.5), (-115.0, 21.3, 11.5)),
        ('carp_kuzey_bati', (-123.3, 14.0, -6.0), (-80.4, 21.3, 9.0)),
        ('carp_kuzey_orta', (-80.5, 22.0, -5.0), (-40.0, 29.0, 8.0)),
        ('carp_kuzey_dogu', (-40.0, 22.0, -4.0), (-3.0, 29.0, 7.5)),
        # İç kütleler: cami/kubbe/minare + selamlık/harem orta blokları
        ('carp_cami_kubbe', (-85.0, 2.0, 0.0), (-67.0, 22.0, 24.0)),
        ('carp_selamlik_orta', (-62.0, -14.0, 0.0), (-38.0, 18.0, 8.5)),
        ('carp_harem_ic', (-115.0, -8.0, 0.0), (-85.0, 14.0, 11.5)),
        ('carp_avlular_bolme', (-38.0, -15.0, 0.0), (-32.0, 16.0, 7.0)),
    ]


def blender_calistir():
    import bpy
    import mathutils

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    CIKTI = os.path.abspath(sec('cikti', 'out/saray-tarama'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-tarama'))
    KAYNAK = os.path.join(KOK, 'kaynak', 'funes-ishakpasa')
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)

    def yaz(*a):
        print('[saray-tarama]', *a, flush=True)

    obj_yol = os.path.join(KAYNAK, 'Ishak_Pasha_Palace_from_vertex_bd4a8fb2cc.obj')
    diff_yol = os.path.join(KAYNAK, 'Ishak_Pasha_Palace_from_vertex_df6ecd880e.jpg')
    nor_yol = os.path.join(KAYNAK, 'Ishak_Pasha_Palace_from_vertex_normal_cfa875dfc7.jpg')
    if not os.path.exists(obj_yol):
        raise FileNotFoundError(f'Tarama OBJ bulunamadı: {obj_yol}')

    verts, uvs, faces = obj_yukle(obj_yol)
    z_kapi = yukseklik_oku_kapi(KOK)
    wverts, hiz_bilgi = hizalama_hesapla(verts, z_kapi_hedef=z_kapi)
    yeni_v, yeni_f, olcu = tarama_kes_ve_olcmek(wverts, faces, pay_m=1.5)
    yaz('Hizalama:', hiz_bilgi, 'Ölçü:', olcu)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    # Kesilmiş ağı oluştur
    me = bpy.data.meshes.new('saray_tarama')
    me.from_pydata(yeni_v, [], [f[0] for f in yeni_f])
    uv_layer = me.uv_layers.new(name='UVMap')
    for poly, (_, ti) in zip(me.polygons, yeni_f):
        for loop_idx, uv_i in zip(poly.loop_indices, ti):
            uv_layer.data[loop_idx].uv = uvs[uv_i]
    for poly in me.polygons:
        poly.use_smooth = True
    me.update()

    # Malzeme (renk + opsiyonel normal; kar temizlenmiş dosya varsa onu kullan)
    m = bpy.data.materials.new('tarama_mat')
    m.use_nodes = True
    nt = m.node_tree
    p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')

    temiz_diff = os.path.join(CIKTI, 'tarama_diff_4k.jpg')
    # Renk dokusunu 4096'ya indir + kar temizleme (inpainting)
    img_d = bpy.data.images.load(diff_yol)
    img_d.scale(4096, 4096)

    import numpy as np
    arr = np.array(img_d.pixels[:], dtype=np.float32).reshape(4096, 4096, 4)
    # 512x512 üzerinde hızlı sRGB kar maskesi ve komşu difüzyonu (inpainting)
    small = arr[::8, ::8, :3].copy()
    srgb_s = np.power(np.clip(small, 0.0, 1.0), 1.0 / 2.2)
    L = 0.2126 * srgb_s[:, :, 0] + 0.7152 * srgb_s[:, :, 1] + 0.0722 * srgb_s[:, :, 2]
    mx = np.maximum(np.maximum(srgb_s[:, :, 0], srgb_s[:, :, 1]), srgb_s[:, :, 2])
    mn = np.minimum(np.minimum(srgb_s[:, :, 0], srgb_s[:, :, 1]), srgb_s[:, :, 2])
    sat = np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0.0)
    kar_mask_s = (L > 0.58) & (sat < 0.22) & (srgb_s[:, :, 2] >= srgb_s[:, :, 0] * 0.94)
    kar_yuzde = float(np.mean(kar_mask_s) * 100.0)
    yaz(f'Kar maskesi (sRGB L>0.58, sat<0.22, B>=0.94R): %{kar_yuzde:.2f}')

    oncesi = bpy.data.images.new('kar_oncesi', 512, 512)
    o_rgba = np.ones((512, 512, 4), dtype=np.float32)
    o_rgba[:, :, :3] = small
    oncesi.pixels.foreach_set(o_rgba.ravel())
    oncesi.filepath_raw = os.path.join(GORSEL, 'kar_doku_oncesi.png')
    oncesi.file_format = 'PNG'
    oncesi.save()

    dolgu = small.copy()
    bilinen = ~kar_mask_s
    for _ in range(160):
        if np.all(bilinen):
            break
        acc = np.zeros_like(dolgu)
        w = np.zeros(kar_mask_s.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sh_d = np.roll(dolgu, shift=(dy, dx), axis=(0, 1))
            sh_b = np.roll(bilinen, shift=(dy, dx), axis=(0, 1))
            acc += sh_d * sh_b[:, :, None]
            w += sh_b.astype(np.float32)
        guncelle = (~bilinen) & (w > 0)
        dolgu[guncelle] = acc[guncelle] / w[guncelle, None]
        bilinen[guncelle] = True
    # Kalan çok geniş kar adaları varsa ortam taş ortalamasıyla doldur
    dolgu[~bilinen] = np.array([0.34, 0.24, 0.16], dtype=np.float32)
    for _ in range(10):
        avg = (np.roll(dolgu, 1, 0) + np.roll(dolgu, -1, 0) + np.roll(dolgu, 1, 1) + np.roll(dolgu, -1, 1)) * 0.25
        dolgu[kar_mask_s] = avg[kar_mask_s]

    sonrasi = bpy.data.images.new('kar_sonrasi', 512, 512)
    s_rgba = np.ones((512, 512, 4), dtype=np.float32)
    s_rgba[:, :, :3] = dolgu
    sonrasi.pixels.foreach_set(s_rgba.ravel())
    sonrasi.filepath_raw = os.path.join(GORSEL, 'kar_doku_sonrasi.png')
    sonrasi.file_format = 'PNG'
    sonrasi.save()

    # 4096x4096 tam dokuya uygula
    srgb4 = np.power(np.clip(arr[:, :, :3], 0.0, 1.0), 1.0 / 2.2)
    L4 = 0.2126 * srgb4[:, :, 0] + 0.7152 * srgb4[:, :, 1] + 0.0722 * srgb4[:, :, 2]
    mx4 = np.maximum(np.maximum(srgb4[:, :, 0], srgb4[:, :, 1]), srgb4[:, :, 2])
    mn4 = np.minimum(np.minimum(srgb4[:, :, 0], srgb4[:, :, 1]), srgb4[:, :, 2])
    sat4 = np.where(mx4 > 1e-4, (mx4 - mn4) / np.maximum(mx4, 1e-4), 0.0)
    mask4 = (L4 > 0.58) & (sat4 < 0.22) & (srgb4[:, :, 2] >= srgb4[:, :, 0] * 0.94)
    dolgu4 = np.repeat(np.repeat(dolgu, 8, axis=0), 8, axis=1)
    arr[mask4, :3] = dolgu4[mask4]
    img_d.pixels.foreach_set(arr.ravel())
    img_d.filepath_raw = temiz_diff
    img_d.file_format = 'JPEG'
    img_d.save()

    tex_d = nt.nodes.new('ShaderNodeTexImage')
    tex_d.image = img_d
    nt.links.new(tex_d.outputs['Color'], p.inputs['Base Color'])

    if os.path.exists(nor_yol):
        img_n = bpy.data.images.load(nor_yol)
        img_n.scale(2048, 2048)
        img_n.colorspace_settings.name = 'Non-Color'
        tex_n = nt.nodes.new('ShaderNodeTexImage')
        tex_n.image = img_n
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.85
        nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

    p.inputs['Roughness'].default_value = 0.88
    p.inputs['Metallic'].default_value = 0.0
    m.use_backface_culling = True
    me.materials.append(m)

    tarama_obj = bpy.data.objects.new('saray_tarama', me)
    bpy.context.scene.collection.objects.link(tarama_obj)

    carp = carp_kutulari_uret()
    export_nesneler = [tarama_obj]
    for cad, mn, mx in carp:
        export_nesneler.append(carp_nesne_ekle(bpy, cad, mn, mx))

    bpy.context.view_layer.update()
    glb_yol = os.path.join(CIKTI, 'saray-tarama.glb')
    glb_disa_aktar(bpy, glb_yol, export_nesneler, tarama_obj)
    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {olcu["kesilen_ucgen"]} üçgen)')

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

    # Üstten ortografik görünüm (OSM dış halka karşılaştırması için)
    cek('ust_osm_ham.png', (-62.0, -4.0, 90.0), (-62.0, -4.0, 0.0), ortho=150.0)
    # 027, 037, 079 bakışları
    cek('027_tarama.png', (56.0, -96.0, 26.5), (-38.0, -10.0, 3.5), lens=36.0)
    cek('037_tarama.png', (82.0, -104.0, 38.0), (-36.0, -4.0, 6.0), lens=32.0)
    cek('079_tarama.png', (38.0, -6.0, 12.0), (-5.0, -2.0, 5.0), lens=26.0)

    bilgi = {
        'lisans': LISANS,
        'hizalama': hiz_bilgi,
        'olcu': olcu,
        'kar_temizleme': {'olcut': 'sRGB L>0.58, sat<0.22, B>=0.94R', 'kar_yuzde': round(kar_yuzde, 2)},
        'ucgen': olcu['kesilen_ucgen'] + 12 * len(carp),
        'glb_bayt': glb_boyut,
        'carp': [c[0] for c in carp],
        'gorseller': ['ust_osm_ham.png', '027_tarama.png', '037_tarama.png', '079_tarama.png'],
    }
    with open(os.path.join(CIKTI, 'saray-tarama.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        kok = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        obj = os.path.join(kok, 'kaynak', 'funes-ishakpasa', 'Ishak_Pasha_Palace_from_vertex_bd4a8fb2cc.obj')
        verts, uvs, faces = obj_yukle(obj)
        z_kapi = yukseklik_oku_kapi(kok)
        wverts, hiz = hizalama_hesapla(verts, z_kapi_hedef=z_kapi)
        yeni_v, yeni_f, olcu = tarama_kes_ve_olcmek(wverts, faces, pay_m=1.5)
        carp = carp_kutulari_uret()
        print('Hizalama:', hiz)
        print('Ölçü:', olcu, 'carp:', len(carp))
    else:
        blender_calistir()
