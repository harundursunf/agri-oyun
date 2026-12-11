"""İshak Paşa Sarayı — Ortak Blender örgü, taş blok örgüsü ve CC0 malzeme/doku modülü.

`saray_kapi.py` ve `saray_dogu_cephe.py` tarafından paylaşılır.
"""

import json
import math
import os
import random
import re
import struct
import urllib.request
import zlib


# ───────────── Örgü (Mesh) Yardımcıları ─────────────

class Orgu:
    """Malzemeye göre ayrılmış, köşe rengi (vertex color) destekli örgü toplayıcı."""

    def __init__(self):
        self.parcalar = {}  # mat_adi -> {'v': [], 'uv': [], 'col': [], 'f': []}

    def _p(self, m):
        return self.parcalar.setdefault(m, {'v': [], 'uv': [], 'col': [], 'f': []})

    @staticmethod
    def _normal(a, b, c):
        u = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        v = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        n = (u[1] * v[2] - u[2] * v[1],
             u[2] * v[0] - u[0] * v[2],
             u[0] * v[1] - u[1] * v[0])
        l = math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) or 1.0
        return (n[0] / l, n[1] / l, n[2] / l)

    @staticmethod
    def _kutu_uv(q, n, olcek):
        ax, ay, az = abs(n[0]), abs(n[1]), abs(n[2])
        if az >= ax and az >= ay:
            return (q[0] / olcek, q[1] / olcek)
        if ax >= ay:
            return ((q[1] if n[0] > 0 else -q[1]) / olcek, q[2] / olcek)
        return ((-q[0] if n[1] > 0 else q[0]) / olcek, q[2] / olcek)

    def ucgen(self, m, a, b, c, olcek=2.0, uvs=None, col=(1.0, 1.0, 1.0, 1.0)):
        p = self._p(m)
        n = self._normal(a, b, c)
        i = len(p['v'])
        for idx, q in enumerate((a, b, c)):
            p['v'].append(q)
            p['uv'].append(uvs[idx] if uvs else self._kutu_uv(q, n, olcek))
            p['col'].append(col)
        p['f'].append((i, i + 1, i + 2))

    def dortgen(self, m, a, b, c, d, olcek=2.0, uvs=None, col=(1.0, 1.0, 1.0, 1.0)):
        p = self._p(m)
        n = self._normal(a, b, c)
        i = len(p['v'])
        for idx, q in enumerate((a, b, c, d)):
            p['v'].append(q)
            p['uv'].append(uvs[idx] if uvs else self._kutu_uv(q, n, olcek))
            p['col'].append(col)
        p['f'].append((i, i + 1, i + 2))
        p['f'].append((i, i + 2, i + 3))

    def kutu(self, m, mn, mx, olcek=2.0, ust=None, alt=True, col=(1.0, 1.0, 1.0, 1.0)):
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        if x1 <= x0 + 1e-6 or y1 <= y0 + 1e-6 or z1 <= z0 + 1e-6:
            return
        self.dortgen(m, (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), olcek, col=col)
        self.dortgen(m, (x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), olcek, col=col)
        self.dortgen(m, (x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1), olcek, col=col)
        self.dortgen(m, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), olcek, col=col)
        self.dortgen(ust or m, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), olcek, col=col)
        if alt:
            self.dortgen(m, (x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0), olcek, col=col)

    def silindir_z(self, m, cx, cy, r0, r1, z0, z1, n=12, olcek=2.0, kapak=True, col=(1.0, 1.0, 1.0, 1.0)):
        for i in range(n):
            a0 = 2.0 * math.pi * i / n
            a1 = 2.0 * math.pi * (i + 1) / n
            ca0, sa0 = math.cos(a0), math.sin(a0)
            ca1, sa1 = math.cos(a1), math.sin(a1)
            p00 = (cx + r0 * ca0, cy + r0 * sa0, z0)
            p10 = (cx + r0 * ca1, cy + r0 * sa1, z0)
            p11 = (cx + r1 * ca1, cy + r1 * sa1, z1)
            p01 = (cx + r1 * ca0, cy + r1 * sa0, z1)
            u0, u1 = i / n, (i + 1) / n
            v0, v1 = z0 / olcek, z1 / olcek
            self.dortgen(m, p00, p10, p11, p01, olcek, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], col=col)
            if kapak:
                self.ucgen(m, (cx, cy, z1), p01, p11, olcek, col=col)
                self.ucgen(m, (cx, cy, z0), p10, p00, olcek, col=col)

    def yuvarlak_silme_yz(self, m, x_merkez, yol_yz, r=0.12, n_kesit=8, olcek=1.5):
        n = len(yol_yz)
        if n < 2:
            return
        halkalar = []
        s_list = [0.0]
        cum_s = 0.0
        for i in range(1, n):
            cum_s += math.hypot(yol_yz[i][0] - yol_yz[i - 1][0], yol_yz[i][1] - yol_yz[i - 1][1])
            s_list.append(cum_s)
        for i, (py, pz) in enumerate(yol_yz):
            if i == 0:
                ty, tz = yol_yz[1][0] - py, yol_yz[1][1] - pz
            elif i == n - 1:
                ty, tz = py - yol_yz[n - 2][0], pz - yol_yz[n - 2][1]
            else:
                ty, tz = yol_yz[i + 1][0] - yol_yz[i - 1][0], yol_yz[i + 1][1] - yol_yz[i - 1][1]
            tl = math.hypot(ty, tz) or 1.0
            ny, nz = -tz / tl, ty / tl
            halka = []
            for k in range(n_kesit):
                ang = 2.0 * math.pi * k / n_kesit
                cx = x_merkez + r * math.cos(ang)
                cr = r * math.sin(ang)
                halka.append((cx, py + ny * cr, pz + nz * cr))
            halkalar.append(halka)
        for i in range(n - 1):
            a, b = halkalar[i], halkalar[i + 1]
            v0, v1 = s_list[i] / olcek, s_list[i + 1] / olcek
            for k in range(n_kesit):
                k2 = (k + 1) % n_kesit
                self.dortgen(
                    m, a[k], a[k2], b[k2], b[k], olcek,
                    uvs=[(k / n_kesit, v0), ((k + 1) / n_kesit, v0), ((k + 1) / n_kesit, v1), (k / n_kesit, v1)],
                )

    def birlestir(self, diger):
        for m_ad, p in diger.parcalar.items():
            if not p['f']:
                continue
            hedef = self._p(m_ad)
            b = len(hedef['v'])
            hedef['v'].extend(p['v'])
            hedef['uv'].extend(p['uv'])
            hedef['col'].extend(p['col'])
            hedef['f'].extend([(i + b, j + b, k + b) for i, j, k in p['f']])

    def ucgen_sayisi(self):
        return sum(len(p['f']) for p in self.parcalar.values())


# ───────────── Kesme Taş Örgüsü ─────────────

def bloklu_duvar_on(g, m, x_yuz, y0, y1, z0, z1, sira_h=0.40, cikinti=0.022, seed=42):
    """072/079'daki gibi 0,38-0,44 m sıralı, ton farklı (turuncu-somon / krem / isli) ve koyu derzli ön (+X) taş örgü."""
    rng = random.Random(seed)
    z = z0
    sira = 0
    derz = 0.018
    while z < z1 - 0.05:
        h = min(z1 - z, sira_h + rng.uniform(-0.03, 0.04))
        if z1 - (z + h) < 0.15:
            h = z1 - z
        y = y0
        ilk_ofset = (sira % 2) * 0.38
        ilk = True
        while y < y1 - 0.05:
            w = (0.45 + ilk_ofset if ilk else rng.uniform(0.55, 1.05))
            ilk = False
            if y1 - (y + w) < 0.25:
                w = y1 - y
            yama = rng.random()
            if yama < 0.14:
                col = (rng.uniform(0.72, 0.82), rng.uniform(0.60, 0.70), rng.uniform(0.54, 0.64), 1.0)
            elif yama < 0.42:
                col = (rng.uniform(1.04, 1.14), rng.uniform(0.76, 0.86), rng.uniform(0.60, 0.70), 1.0)
            elif yama > 0.78:
                col = (rng.uniform(1.06, 1.15), rng.uniform(0.98, 1.08), rng.uniform(0.90, 1.00), 1.0)
            else:
                baz = rng.uniform(0.88, 1.02)
                col = (min(1.0, baz * 1.02), min(1.0, baz * 0.90), min(1.0, baz * 0.82), 1.0)
            if z < 2.2:
                f_kaide = 0.82 + 0.18 * max(0.0, (z - 0.8) / 1.4)
                col = (col[0] * f_kaide, col[1] * f_kaide, col[2] * f_kaide, 1.0)
            kenar_mi = (y <= y0 + 0.1 or y + w >= y1 - 0.1)
            dx = rng.uniform(-0.018, 0.002) if (kenar_mi and rng.random() < 0.40) else rng.uniform(-0.006, cikinti)
            g.kutu(m, (x_yuz - 0.035, y + derz, z + derz),
                   (x_yuz + dx, y + w - derz, z + h - derz), olcek=1.4, alt=True, col=col)
            y += w
        z += h
        sira += 1


def bloklu_duvar_yan(g, m, y_yuz, x0, x1, z0, z1, yon_sgn=1.0, sira_h=0.40, cikinti=0.020, seed=505):
    """Kuzey (+Y, yon_sgn=+1) veya güney (-Y, yon_sgn=-1) yan duvar yüzüne bloklu taş örgü."""
    rng = random.Random(seed)
    z = z0
    sira = 0
    derz = 0.018
    while z < z1 - 0.05:
        h = min(z1 - z, sira_h + rng.uniform(-0.03, 0.04))
        if z1 - (z + h) < 0.15:
            h = z1 - z
        x = x0
        ilk = True
        while x < x1 - 0.05:
            w = (0.45 + (sira % 2) * 0.35) if ilk else rng.uniform(0.55, 1.05)
            ilk = False
            if x1 - (x + w) < 0.25:
                w = x1 - x
            yama = rng.random()
            if yama < 0.14:
                col = (rng.uniform(0.72, 0.82), rng.uniform(0.60, 0.70), rng.uniform(0.54, 0.64), 1.0)
            elif yama < 0.42:
                col = (rng.uniform(1.04, 1.14), rng.uniform(0.76, 0.86), rng.uniform(0.60, 0.70), 1.0)
            elif yama > 0.78:
                col = (rng.uniform(1.06, 1.15), rng.uniform(0.98, 1.08), rng.uniform(0.90, 1.00), 1.0)
            else:
                baz = rng.uniform(0.88, 1.02)
                col = (min(1.0, baz * 1.02), min(1.0, baz * 0.90), min(1.0, baz * 0.82), 1.0)
            dy = rng.uniform(-0.005, cikinti)
            if yon_sgn > 0:
                g.kutu(m, (x + derz, y_yuz - 0.035, z + derz),
                       (x + w - derz, y_yuz + dy, z + h - derz), olcek=1.4, alt=True, col=col)
            else:
                g.kutu(m, (x + derz, y_yuz - dy, z + derz),
                       (x + w - derz, y_yuz + 0.035, z + h - derz), olcek=1.4, alt=True, col=col)
            x += w
        z += h
        sira += 1


# ───────────── CC0 Dokular & Malzeme Kurulumu ─────────────

POLYHAVEN_DOKULAR = {
    'tas_krem': ('red_sandstone_wall', '#e5b096', 0.93),
    'tas_koyu_set': ('medieval_blocks_03', '#6e5e56', 0.94),
    'tas_bazalt': ('rock_wall_16', '#5e5f63', 0.90),
    'zemin_dis': ('cobblestone_floor_09', '#8c837a', 0.92),
    'ahsap_lamine': ('dark_wood', '#6e422a', 0.76),
}


def _indir(url, hedef):
    os.makedirs(os.path.dirname(hedef), exist_ok=True)
    if os.path.exists(hedef) and os.path.getsize(hedef) > 1024:
        return hedef
    req = urllib.request.Request(url, headers={'User-Agent': 'AgriOyun-Saray/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    with open(hedef, 'wb') as f:
        f.write(data)
    return hedef


def polyhaven_hazirla(asset_id, doku_kok):
    klasor = os.path.join(doku_kok, asset_id)
    diff_yol = os.path.join(klasor, f'{asset_id}_diff_1k.jpg')
    nor_yol = os.path.join(klasor, f'{asset_id}_nor_gl_1k.jpg')
    if os.path.exists(diff_yol) and os.path.exists(nor_yol):
        return diff_yol, nor_yol
    api_url = f'https://api.polyhaven.com/files/{asset_id}'
    req = urllib.request.Request(api_url, headers={'User-Agent': 'AgriOyun-Saray/1.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        veri = json.loads(r.read().decode('utf-8'))
    _indir(veri['Diffuse']['1k']['jpg']['url'], diff_yol)
    _indir(veri['nor_gl']['1k']['jpg']['url'], nor_yol)
    return diff_yol, nor_yol


def png_yaz_rgb(yol, w, h, pikseller):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw.extend(pikseller[y * w * 3:(y + 1) * w * 3])
    idat = zlib.compress(bytes(raw), 6)
    with open(yol, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', idat))
        f.write(chunk(b'IEND', b''))


def _hex_to_rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_linear(h):
    r, g, b = _hex_to_rgb(h)
    return (_srgb_to_linear(r), _srgb_to_linear(g), _srgb_to_linear(b), 1.0)


def doku_malzeme(bpy, ad, asset_id, hex_renk, puruzluluk, doku_kok, ekstra_nor=None, ekstra_ao=None):
    diff_yol, nor_yol = polyhaven_hazirla(asset_id, doku_kok)
    m = bpy.data.materials.new(ad)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')

    tex_d = nt.nodes.new('ShaderNodeTexImage')
    tex_d.image = bpy.data.images.load(diff_yol)

    bc = nt.nodes.new('ShaderNodeBrightContrast')
    bc.inputs['Bright'].default_value = 0.14 if ad == 'tas_krem' else 0.0
    bc.inputs['Contrast'].default_value = 0.22 if ad == 'tas_krem' else 0.12
    nt.links.new(tex_d.outputs['Color'], bc.inputs['Color'])

    mix_det = nt.nodes.new('ShaderNodeMix')
    mix_det.data_type = 'RGBA'
    mix_det.blend_type = 'MULTIPLY'
    mix_det.inputs['Factor'].default_value = 0.65 if ad == 'tas_krem' else (0.85 if ad == 'ahsap_lamine' else 0.60)
    mix_det.inputs[7].default_value = hex_linear(hex_renk)
    nt.links.new(bc.outputs['Color'], mix_det.inputs[6])

    vcol = nt.nodes.new('ShaderNodeAttribute')
    vcol.attribute_name = 'Col'
    mix_v = nt.nodes.new('ShaderNodeMix')
    mix_v.data_type = 'RGBA'
    mix_v.blend_type = 'MULTIPLY'
    mix_v.inputs['Factor'].default_value = 1.0
    nt.links.new(mix_det.outputs[2], mix_v.inputs[6])
    nt.links.new(vcol.outputs['Color'], mix_v.inputs[7])

    son_renk = mix_v.outputs[2]
    if ekstra_ao:
        tex_ao = nt.nodes.new('ShaderNodeTexImage')
        tex_ao.image = bpy.data.images.load(ekstra_ao)
        mix_ao = nt.nodes.new('ShaderNodeMix')
        mix_ao.data_type = 'RGBA'
        mix_ao.blend_type = 'MULTIPLY'
        mix_ao.inputs['Factor'].default_value = 0.90
        nt.links.new(son_renk, mix_ao.inputs[6])
        nt.links.new(tex_ao.outputs['Color'], mix_ao.inputs[7])
        son_renk = mix_ao.outputs[2]

    nt.links.new(son_renk, p.inputs['Base Color'])

    tex_n = nt.nodes.new('ShaderNodeTexImage')
    tex_n.image = bpy.data.images.load(ekstra_nor or nor_yol)
    tex_n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = 2.6 if ekstra_nor else 0.95
    nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

    p.inputs['Roughness'].default_value = puruzluluk
    p.inputs['Metallic'].default_value = 0.0
    if 'Specular IOR Level' in p.inputs:
        p.inputs['Specular IOR Level'].default_value = 0.15 if ad in ('ahsap_lamine', 'tas_krem', 'tas_koyu_set') else 0.35
    m.use_backface_culling = True
    return m


def duz_malzeme(bpy, ad, hex_renk, puruzluluk, metalik=0.0):
    m = bpy.data.materials.new(ad)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = hex_linear(hex_renk)
    p.inputs['Roughness'].default_value = puruzluluk
    p.inputs['Metallic'].default_value = metalik
    m.use_backface_culling = True
    return m


def cephe_tas_malzeme(bpy, doku_kok, ad='tas_cephe', ekstra_nor=None, ekstra_ao=None):
    """079, 027 ve 032'deki doygun toprak-oker ve alt yarı koyu lekeli cephe taşı malzemesi."""
    diff_yol, nor_yol = polyhaven_hazirla('red_sandstone_wall', doku_kok)
    m = bpy.data.materials.new(ad)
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

    mix_oker = nt.nodes.new('ShaderNodeMix')
    mix_oker.data_type = 'RGBA'
    mix_oker.blend_type = 'MULTIPLY'
    mix_oker.inputs['Factor'].default_value = 0.72
    mix_oker.inputs[7].default_value = hex_linear('#c99a6c')
    nt.links.new(bc.outputs['Color'], mix_oker.inputs[6])

    vcol = nt.nodes.new('ShaderNodeAttribute')
    vcol.attribute_name = 'Col'
    mix_v = nt.nodes.new('ShaderNodeMix')
    mix_v.data_type = 'RGBA'
    mix_v.blend_type = 'MULTIPLY'
    mix_v.inputs['Factor'].default_value = 1.0
    nt.links.new(mix_oker.outputs[2], mix_v.inputs[6])
    nt.links.new(vcol.outputs['Color'], mix_v.inputs[7])

    tcoord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tcoord.outputs['Object'], sep.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.22
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(tcoord.outputs['Object'], noise.inputs['Vector'])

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
    ramp.color_ramp.elements[0].color = hex_linear('#78563c')
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(z_add.outputs['Value'], ramp.inputs['Fac'])

    mix_leke = nt.nodes.new('ShaderNodeMix')
    mix_leke.data_type = 'RGBA'
    mix_leke.blend_type = 'MULTIPLY'
    mix_leke.inputs['Factor'].default_value = 0.50
    nt.links.new(mix_v.outputs[2], mix_leke.inputs[6])
    nt.links.new(ramp.outputs['Color'], mix_leke.inputs[7])

    son_renk = mix_leke.outputs[2]
    if ekstra_ao:
        tex_ao = nt.nodes.new('ShaderNodeTexImage')
        tex_ao.image = bpy.data.images.load(ekstra_ao)
        mix_ao = nt.nodes.new('ShaderNodeMix')
        mix_ao.data_type = 'RGBA'
        mix_ao.blend_type = 'MULTIPLY'
        mix_ao.inputs['Factor'].default_value = 0.90
        nt.links.new(son_renk, mix_ao.inputs[6])
        nt.links.new(tex_ao.outputs['Color'], mix_ao.inputs[7])
        son_renk = mix_ao.outputs[2]

    nt.links.new(son_renk, p.inputs['Base Color'])

    tex_n = nt.nodes.new('ShaderNodeTexImage')
    tex_n.image = bpy.data.images.load(ekstra_nor or nor_yol)
    tex_n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = 2.6 if ekstra_nor else 1.1
    nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

    p.inputs['Roughness'].default_value = 0.94
    p.inputs['Metallic'].default_value = 0.0
    if 'Specular IOR Level' in p.inputs:
        p.inputs['Specular IOR Level'].default_value = 0.12
    m.use_backface_culling = True
    return m


def orgu_nesne(bpy, ad, o_kaynak, malzemeler):
    k, uv, col_v, f_list, mi = [], [], [], [], []
    sira = []
    for m_ad, p in o_kaynak.parcalar.items():
        if not p['f']:
            continue
        sira.append(m_ad)
        b = len(k)
        k.extend(p['v'])
        uv.extend(p['uv'])
        col_v.extend(p['col'])
        f_list.extend([(a + b, c + b, d + b) for a, c, d in p['f']])
        mi.extend([len(sira) - 1] * len(p['f']))
    me = bpy.data.meshes.new(ad)
    me.from_pydata(k, [], f_list)
    uv_kat = me.uv_layers.new(name='UVMap')
    col_kat = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='CORNER')
    for poli in me.polygons:
        for li in poli.loop_indices:
            vi = me.loops[li].vertex_index
            uv_kat.data[li].uv = uv[vi]
            col_kat.data[li].color = col_v[vi]
    for m_ad in sira:
        me.materials.append(malzemeler[m_ad])
    me.polygons.foreach_set('material_index', mi)
    me.validate()
    me.update()
    nes = bpy.data.objects.new(ad, me)
    bpy.context.scene.collection.objects.link(nes)
    return nes, sira


def carp_nesne_ekle(bpy, cad, mn, mx):
    x0, y0, z0 = mn
    x1, y1, z1 = mx
    kose = [(x, y_, z_) for x in (x0, x1) for y_ in (y0, y1) for z_ in (z0, z1)]
    cme = bpy.data.meshes.new(cad)
    cme.from_pydata(kose, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    cme.update()
    cobj = bpy.data.objects.new(cad, cme)
    bpy.context.scene.collection.objects.link(cobj)
    return cobj


def glb_disa_aktar(bpy, glb_yol, nesneler, aktif_nesne):
    for o in bpy.data.objects:
        o.select_set(o in nesneler)
    bpy.context.view_layer.objects.active = aktif_nesne
    kw = dict(
        filepath=glb_yol, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=False, export_animations=False, export_skins=False,
        export_morph=False, export_cameras=False, export_lights=False,
        export_extras=False, export_image_format='JPEG', export_materials='EXPORT',
        export_vertex_color='MATERIAL', export_attributes=True,
        export_tangents=False, export_draco_mesh_compression_enable=False,
    )
    for _ in range(len(kw)):
        try:
            bpy.ops.export_scene.gltf(**kw)
            break
        except TypeError as e:
            dus = [b for b in re.findall(r'"(\w+)"', str(e)) if b in kw and b not in ('filepath', 'export_format')]
            if not dus:
                raise
            for b in dus:
                kw.pop(b)


def bulutlu_gok_kur(bpy):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'

    world = bpy.data.worlds.new('Gok')
    scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    wn = world.node_tree.nodes
    wn.clear()
    bg = wn.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = 1.15
    sky = wn.new('ShaderNodeTexSky')
    for st in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'HOSEK_WILKIE', 'PREETHAM'):
        try:
            sky.sky_type = st
            break
        except TypeError:
            continue
    sky.sun_elevation = math.radians(35.0)
    sky.sun_rotation = math.radians(-110.0)
    out = wn.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
    world.node_tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

    sun_d = bpy.data.lights.new('Gunes', type='SUN')
    sun_d.energy = 0.45
    sun_d.angle = math.radians(28.0)
    sun_o = bpy.data.objects.new('Gunes', sun_d)
    scene.collection.objects.link(sun_o)
    sun_o.rotation_euler = (math.radians(50.0), math.radians(10.0), math.radians(-20.0))
    return scene
