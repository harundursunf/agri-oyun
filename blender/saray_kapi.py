"""İshak Paşa Sarayı — Ana Giriş Kapısı (Cümle Kapısı / Taçkapı) v1 (Görev 1).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_kapi.py -- \\
    --cikti out/saray-kapi --gorsel ciktilar/saray-kapi

Koordinat sistemi (SARAY.md §2.1):
  Blender: +X bina-doğusu (dışarı), +Y bina-kuzeyi (dışarıdan bakınca sağ), +Z yukarı.
  Orijin (0, 0, 0): cümle kapısı dış yüzünün orta noktası, 2. avlu döşemesi kotu (z = 0).
  glTF dışa aktarımı (export_yup=True) bunu otomatik Y-yukarı, +Z güney eksenine çevirir.

Ölçü ve kaynak tablosu (SARAY.md §2.4, §4.2 ve saray-tarif.json):
  - Genişlik: 10,6 m (y: -5,3 .. +5,3)          [dogrulandi: Bingöl 1982:48 / Akok Lev. XLVII]
  - Yükseklik: eşikten üst korniş ≈10,7 m       [celiskili: Akok ≈10,7 + foto 072, z=+0,22..+10,92]
  - Kütle derinliği: 5,2 m (x: 0 .. -5,2)       [celiskili: Akok planı 5,2 / Bingöl 4,8]
  - Cepheden taşma: güney 1,13 m, kuzey 2,58 m  [tahmin: saray-plan.json]
  - Dış sivri kemer: açıklık 6,4 m, tepe 10,0 m [dogrulandi: Lev. XLVII + foto 072]
  - Rumi bordür genişliği: ≈0,55 m              [tahmin: foto 072, 074 oranı]
  - Mukarnaslı kavsara: 6 kademe                [tahmin: foto 074, 050 sayımı]
  - Kapı açıklığı (bugün): 2,45 × 3,40 m        [celiskili: yuvarlak kemer, foto 072]
  - Gömme sütunçeler: 5 kuzey + 5 güney = 10    [dogrulandi: Bulat]
  - Eyvan ağzı / derinliği: 5,7 m / ≈2,8 m      [tahmin: Lev. XLVII planı]
  - Yan doğu cephe duvarı: z ≈ 7,2 m (≈7,0 m)   [tahmin: foto 072 oranı]
  - Üst köşk + saçak: panjurlu kutu + saçak     [tahmin: foto 072, 080; z=10,92..12,6]
  - Malzeme renkleri: SARAY.md §5 (CC0 Poly Haven dokuları + yordamsal bezeme normali)
"""

import json
import math
import os
import struct
import sys
import urllib.request
import zlib

# ───────────── Örgü (Mesh) Yardımcıları (saf Python) ─────────────

class Orgu:
    """Malzemeye göre ayrılmış üçgen/dörtgen örgü toplayıcı."""

    def __init__(self):
        self.parcalar = {}  # mat_adi -> {'v': [], 'uv': [], 'f': []}

    def _p(self, m):
        return self.parcalar.setdefault(m, {'v': [], 'uv': [], 'f': []})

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

    def ucgen(self, m, a, b, c, olcek=2.0, uvs=None):
        p = self._p(m)
        n = self._normal(a, b, c)
        i = len(p['v'])
        for idx, q in enumerate((a, b, c)):
            p['v'].append(q)
            p['uv'].append(uvs[idx] if uvs else self._kutu_uv(q, n, olcek))
        p['f'].append((i, i + 1, i + 2))

    def dortgen(self, m, a, b, c, d, olcek=2.0, uvs=None):
        p = self._p(m)
        n = self._normal(a, b, c)
        i = len(p['v'])
        for idx, q in enumerate((a, b, c, d)):
            p['v'].append(q)
            p['uv'].append(uvs[idx] if uvs else self._kutu_uv(q, n, olcek))
        p['f'].append((i, i + 1, i + 2))
        p['f'].append((i, i + 2, i + 3))

    def kutu(self, m, mn, mx, olcek=2.0, ust=None, alt=True):
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        if x1 <= x0 + 1e-6 or y1 <= y0 + 1e-6 or z1 <= z0 + 1e-6:
            return
        # +X (ön / doğu)
        self.dortgen(m, (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), olcek)
        # -X (arka / batı)
        self.dortgen(m, (x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), olcek)
        # +Y (kuzey)
        self.dortgen(m, (x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1), olcek)
        # -Y (güney)
        self.dortgen(m, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), olcek)
        # +Z (üst)
        self.dortgen(ust or m, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), olcek)
        if alt:
            self.dortgen(m, (x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0), olcek)

    def silindir_z(self, m, cx, cy, r, z0, z1, n=12, olcek=2.0, kapak=True):
        for i in range(n):
            a0 = 2.0 * math.pi * i / n
            a1 = 2.0 * math.pi * (i + 1) / n
            p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0))
            p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1))
            u0, u1 = i / n, (i + 1) / n
            v0, v1 = z0 / olcek, z1 / olcek
            self.dortgen(
                m,
                (p0[0], p0[1], z0), (p1[0], p1[1], z0),
                (p1[0], p1[1], z1), (p0[0], p0[1], z1),
                olcek, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)],
            )
            if kapak:
                self.ucgen(m, (cx, cy, z1), (p0[0], p0[1], z1), (p1[0], p1[1], z1), olcek)
                self.ucgen(m, (cx, cy, z0), (p1[0], p1[1], z0), (p0[0], p0[1], z0), olcek)

    def profil_supur_yz(self, m, x_merkez, yol_yz, kalinlik_x, kalinlik_r, olcek=1.5):
        """YZ düzleminde verilen açık/kapalı yol boyunca dikdörtgen kesitli silme süpürür."""
        n = len(yol_yz)
        if n < 2:
            return
        x0 = x_merkez - kalinlik_x * 0.5
        x1 = x_merkez + kalinlik_x * 0.5
        halkalar = []
        cum_s = 0.0
        s_list = [0.0]
        for i in range(1, n):
            dy = yol_yz[i][0] - yol_yz[i - 1][0]
            dz = yol_yz[i][1] - yol_yz[i - 1][1]
            cum_s += math.hypot(dy, dz)
            s_list.append(cum_s)
        for i, (py, pz) in enumerate(yol_yz):
            if i == 0:
                ty, tz = yol_yz[1][0] - py, yol_yz[1][1] - pz
            elif i == n - 1:
                ty, tz = py - yol_yz[n - 2][0], pz - yol_yz[n - 2][1]
            else:
                ty, tz = yol_yz[i + 1][0] - yol_yz[i - 1][0], yol_yz[i + 1][1] - yol_yz[i - 1][1]
            tl = math.hypot(ty, tz) or 1.0
            # İçeriye bakan normal: (tz, -ty) veya dışa bakan (-tz, ty)
            ny, nz = -tz / tl, ty / tl
            iy, iz = py - ny * kalinlik_r * 0.5, pz - nz * kalinlik_r * 0.5
            oy, oz = py + ny * kalinlik_r * 0.5, pz + nz * kalinlik_r * 0.5
            halkalar.append([
                (x1, iy, iz), (x1, oy, oz), (x0, oy, oz), (x0, iy, iz)
            ])
        for i in range(n - 1):
            a = halkalar[i]
            b = halkalar[i + 1]
            v0, v1 = s_list[i] / olcek, s_list[i + 1] / olcek
            for k in range(4):
                k2 = (k + 1) % 4
                self.dortgen(
                    m, a[k], a[k2], b[k2], b[k], olcek,
                    uvs=[(k * 0.25, v0), ((k + 1) * 0.25, v0), ((k + 1) * 0.25, v1), (k * 0.25, v1)],
                )

    def ucgen_sayisi(self):
        return sum(len(p['f']) for p in self.parcalar.values())


# ───────────── Sivri Kemer ve Yordamsal Bezeme Yardımcıları ─────────────

def sivri_kemer_noktalari(yari_aciklik, omuz_z, tepe_z, n_yarim=12):
    """İki merkezli Gotik/Selçuklu sivri kemer profili (y: -W..+W, z)."""
    W = yari_aciklik
    H = max(0.2, tepe_z - omuz_z)
    # Daire yayı: (y - yc)^2 + (z - omuz_z)^2 = R^2, (0, tepe_z) ve (-W, omuz_z)'den geçer
    # (0 - yc)^2 + H^2 = (-W - yc)^2  =>  yc^2 + H^2 = W^2 + 2*W*yc + yc^2
    # => yc = (H^2 - W^2) / (2 * W)
    yc = (H * H - W * W) / (2.0 * W)
    R = W + yc
    a_tepe = math.atan2(H, -yc)
    a_bas = math.pi
    pts = []
    # Sol (güney, -W) omuzdan tepeye
    for i in range(n_yarim + 1):
        t = i / n_yarim
        ang = a_bas + t * (a_tepe - a_bas)
        py = yc + R * math.cos(ang)
        pz = omuz_z + R * math.sin(ang)
        pts.append((py, pz))
    # Tepeden sağ (kuzey, +W) omuza (simetrik)
    for i in range(1, n_yarim + 1):
        py, pz = pts[n_yarim - i]
        pts.append((-py, pz))
    return pts


def ciz_kemer_seridi(g, m, x_on, x_arka, ic_yol, dis_yol, olcek=1.2, normal_kaplama=False):
    """İç ve dış kemer profilleri arasında hem ön yüzü hem kemer karnını (soffit) örer."""
    n = len(ic_yol)
    assert len(dis_yol) == n
    s_cum = 0.0
    s_arr = [0.0]
    for i in range(1, n):
        my = 0.5 * (ic_yol[i][0] + dis_yol[i][0]) - 0.5 * (ic_yol[i - 1][0] + dis_yol[i - 1][0])
        mz = 0.5 * (ic_yol[i][1] + dis_yol[i][1]) - 0.5 * (ic_yol[i - 1][1] + dis_yol[i - 1][1])
        s_cum += math.hypot(my, mz)
        s_arr.append(s_cum)

    for i in range(n - 1):
        iy0, iz0 = ic_yol[i]
        iy1, iz1 = ic_yol[i + 1]
        oy0, oz0 = dis_yol[i]
        oy1, oz1 = dis_yol[i + 1]
        if normal_kaplama:
            u0, u1 = s_arr[i] / 0.55, s_arr[i + 1] / 0.55
            uvs = [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]
        else:
            uvs = None
        # Ön yüz (+X)
        g.dortgen(
            m,
            (x_on, iy0, iz0), (x_on, iy1, iz1),
            (x_on, oy1, oz1), (x_on, oy0, oz0),
            olcek, uvs=uvs,
        )
        # İç karın (soffit)
        g.dortgen(
            m,
            (x_arka, iy0, iz0), (x_arka, iy1, iz1),
            (x_on, iy1, iz1), (x_on, iy0, iz0),
            olcek,
        )
        # Dış sırt
        g.dortgen(
            m,
            (x_on, oy0, oz0), (x_on, oy1, oz1),
            (x_arka, oy1, oz1), (x_arka, oy0, oz0),
            olcek,
        )


def ciz_mukarnas_kavsara(g, m_tas, m_golge, x_on, y_yarim, z_alt, z_ust, derinlik):
    """6 kademeli gerçek 3B mukarnaslı kavsara geometrisi (foto 074, 050 referanslı).

    Her kademede derinlik kademeli olarak azalır, hücre sayısı yukarı çıktıkça azalır:
    Kademe 0 (en alt): 7 hücre (z: z_alt .. z_alt + h)
    Kademe 1: 6 hücre
    Kademe 2: 5 hücre
    Kademe 3: 4 hücre
    Kademe 4: 3 hücre
    Kademe 5 (tepe): 1 büyük sekizgen/yıldız hücre
    Her hücrede içbükey yarım-piramidal niş + alt köşelerde sarkan mukarnas bademi/prizması bulunur.
    """
    kademeler = [7, 6, 5, 4, 3, 1]
    n_kad = len(kademeler)
    top_h = z_ust - z_alt
    kh = top_h / n_kad
    x_arka = x_on - derinlik

    # Arka kapatma duvarı (mukarnasların gerisi sızdırmaz olsun)
    g.dortgen(
        m_golge,
        (x_arka - 0.05, -y_yarim - 0.55, z_alt - 0.2), (x_arka - 0.05, y_yarim + 0.55, z_alt - 0.2),
        (x_arka - 0.05, y_yarim + 0.55, z_ust + 1.1), (x_arka - 0.05, -y_yarim - 0.55, z_ust + 1.1),
        2.0,
    )

    for k_idx, n_hucre in enumerate(kademeler):
        z0 = z_alt + k_idx * kh
        z1 = z0 + kh
        t_yuk = k_idx / max(1, n_kad - 1)
        # Yukarı çıktıkça genişlik iç kemer profiline uyar
        w_kad = y_yarim * math.sqrt(max(0.08, 1.0 - (t_yuk ** 1.45) * 0.90))
        # Ön düzlem ve arka oyuk düzlemi
        x_dis_k = x_on - derinlik * (0.05 + 0.58 * t_yuk)
        x_ic_k = x_on - derinlik * (0.34 + 0.58 * t_yuk)
        x_ic_k = max(x_arka, x_ic_k)

        hucre_w = (2.0 * w_kad) / n_hucre
        for i in range(n_hucre):
            hy0 = -w_kad + i * hucre_w
            hy1 = hy0 + hucre_w
            hym = 0.5 * (hy0 + hy1)
            zm = z0 + 0.62 * kh

            # Hücre nişinin 5 yüzlü prizmatik kubbeciği (içbükey hücre)
            A = (x_dis_k, hy0, z0)
            B = (x_dis_k, hy1, z0)
            C = (x_ic_k, hym, z0)
            D = (x_ic_k, hy0, zm)
            E = (x_ic_k, hy1, zm)
            T = (x_dis_k + 0.06, hym, z1)

            # Sol & sağ eğik yanaklar
            g.dortgen(m_tas, A, C, (x_ic_k, hym, zm), D, 1.0)
            g.dortgen(m_tas, C, B, E, (x_ic_k, hym, zm), 1.0)
            # Üst sivri kavsara kanatları
            g.ucgen(m_tas, D, (x_ic_k, hym, zm), T, 1.0)
            g.ucgen(m_tas, (x_ic_k, hym, zm), E, T, 1.0)
            g.ucgen(m_tas, A, D, T, 1.0)
            g.ucgen(m_tas, E, B, T, 1.0)

            # Hücreler arası sarkan mukarnas damlası (prizmatik badem sarkıt)
            if i < n_hucre - 1 and k_idx < n_kad - 1:
                sy = hy1
                sr = min(0.11, hucre_w * 0.19)
                sx = x_dis_k + 0.04
                sz_ust = z0 + 0.25 * kh
                sz_alt = z0 - 0.22 * kh
                # 4 yüzlü sarkıt piramit
                p0 = (sx + sr, sy, sz_ust)
                p1 = (sx, sy + sr, sz_ust)
                p2 = (sx - sr, sy, sz_ust)
                p3 = (sx, sy - sr, sz_ust)
                uc = (sx + 0.02, sy, sz_alt)
                for q1, q2 in ((p0, p1), (p1, p2), (p2, p3), (p3, p0)):
                    g.ucgen(m_tas, q1, q2, uc, 0.8)
                g.dortgen(m_tas, p0, p3, p2, p1, 0.8)


def ciz_sutunce(g, m_tas, cx, cy, z_alt, z_ust, r=0.14, n=12):
    """Kaideli ve başlıklı gömme sütunçe."""
    h = z_ust - z_alt
    h_kaide = min(0.45, h * 0.14)
    h_bas = min(0.42, h * 0.13)
    # Alt kaide (sekizgen/kare prizma + pah)
    g.kutu(m_tas, (cx - r * 1.35, cy - r * 1.35, z_alt),
           (cx + r * 1.35, cy + r * 1.35, z_alt + h_kaide * 0.65), 1.5)
    g.silindir_z(m_tas, cx, cy, r * 1.25, z_alt + h_kaide * 0.65, z_alt + h_kaide, n=n, olcek=1.5)
    # Gövde
    g.silindir_z(m_tas, cx, cy, r, z_alt + h_kaide, z_ust - h_bas, n=n, olcek=1.5)
    # Başlık (genişleyen silindir + kare abaküs)
    g.silindir_z(m_tas, cx, cy, r * 1.32, z_ust - h_bas, z_ust - h_bas * 0.35, n=n, olcek=1.5)
    g.kutu(m_tas, (cx - r * 1.45, cy - r * 1.45, z_ust - h_bas * 0.35),
           (cx + r * 1.45, cy + r * 1.45, z_ust), 1.5)


def ciz_rozet(g, m, cx, cy, cz, r=0.18, kalinlik=0.06, n=10):
    """Kör niş içindeki kabarık taş rozet (X yönüne bakan disk)."""
    x0, x1 = cx, cx + kalinlik
    for i in range(n):
        a0 = 2.0 * math.pi * i / n
        a1 = 2.0 * math.pi * (i + 1) / n
        y0, z0 = cy + r * math.cos(a0), cz + r * math.sin(a0)
        y1, z1 = cy + r * math.cos(a1), cz + r * math.sin(a1)
        g.dortgen(m, (x0, y0, z0), (x0, y1, z1), (x1, y1, z1), (x1, y0, z0), 1.0)
        g.ucgen(m, (x1 + 0.02, cy, cz), (x1, y0, z0), (x1, y1, z1), 1.0)


# ───────────── Cümle Kapısı Tam Geometri Kurulumu ─────────────

def cumle_kapisi_kur():
    """SARAY.md §4.2 ölçülerine göre cümle kapısı + bağlam duvarları + köşk."""
    g = Orgu()

    # Ana ölçüler (SARAY.md §4.2)
    Z_ESIK = 0.22         # Cümle kapısı dış eşiği (dogrulandi)
    Z_IC = -0.42          # İç eşik (dogrulandi)
    Z_UST = 10.92         # Üst korniş tepesi (eşikten 10,7 m)
    W_YARI = 5.30         # Toplam genişlik 10,6 m -> y: -5,30 .. +5,30
    D_KUTLE = 5.20        # Kütle derinliği x: 0 .. -5,20
    Z_KAIDE = 0.88        # Koyu gri bazalt kaide üstü

    # Eyvan ve kemer ölçüleri
    Y_PAYE = 3.25         # Köşe payesi iç sınırı (her paye 2,05 m geniş, orta açıklık 6,50 m)
    D_EYVAN = 2.80        # Kapı düzlemi x = -2,80
    Y_KAPI_YARI = 1.225   # Bugünkü kapı genişliği 2,45 m
    Z_KAPI_UST = Z_ESIK + 3.40  # 3,62 m

    # 1. Koyu gri bazalt kaide (iki köşe payesi altı + eyvan yan sekileri)
    g.kutu('tas_bazalt', (-D_KUTLE, -W_YARI - 0.08, 0.0), (0.08, -Y_PAYE + 0.06, Z_KAIDE), 1.8)
    g.kutu('tas_bazalt', (-D_KUTLE, Y_PAYE - 0.06, 0.0), (0.08, W_YARI + 0.08, Z_KAIDE), 1.8)
    # Eyvan içi oturma sekileri (kapının iki yanında)
    g.kutu('tas_bazalt', (-D_EYVAN, -Y_PAYE, 0.0), (-0.45, -1.60, Z_KAIDE - 0.08), 1.8)
    g.kutu('tas_bazalt', (-D_EYVAN, 1.60, 0.0), (-0.45, Y_PAYE, Z_KAIDE - 0.08), 1.8)

    # 2. Köşe payeleri (kuzey ve güney ayaklar, tam derinlik 5,2 m, yükseklik Z_UST - 0,35)
    Z_KORNIS_ALT = Z_UST - 0.38
    for sgn in (-1.0, 1.0):
        y_a = min(sgn * Y_PAYE, sgn * W_YARI)
        y_b = max(sgn * Y_PAYE, sgn * W_YARI)
        g.kutu('tas_krem', (-D_KUTLE, y_a, Z_KAIDE), (0.0, y_b, Z_KORNIS_ALT), 2.2)

        # Paye ön yüzünde orta yatay kuşak silmesi (z ≈ 5,2 m)
        g.kutu('tas_krem', (0.0, y_a - 0.03, 5.05), (0.12, y_b + 0.03, 5.45), 1.5)

        # Paye üst yarısında sivri kör niş + rozet (foto 072)
        y_mid = 0.5 * (y_a + y_b)
        nis_w = 0.52
        nis_z0, nis_omuz, nis_tepe = 5.75, 7.65, 8.65
        # Niş arka ve yan çerçeve çıtası
        yol_nis = [(-nis_w, nis_z0), (-nis_w, nis_omuz)] + \
                  sivri_kemer_noktalari(nis_w, nis_omuz, nis_tepe, n_yarim=7) + \
                  [(nis_w, nis_omuz), (nis_w, nis_z0), (-nis_w, nis_z0)]
        yol_nis_abs = [(y_mid + yy, zz) for yy, zz in yol_nis]
        g.profil_supur_yz('tas_krem', 0.04, yol_nis_abs, kalinlik_x=0.10, kalinlik_r=0.11, olcek=1.2)
        ciz_rozet(g, 'tas_krem', 0.0, y_mid, 7.85, r=0.15, kalinlik=0.06, n=10)

        # Paye alt yarısında 2 gömme sütunçe + ortada dikey oyma pano + üstte küçük kemer
        y_s1 = y_mid + sgn * 0.72
        y_s2 = y_mid - sgn * 0.72
        ciz_sutunce(g, 'tas_krem', 0.04, y_s1, Z_KAIDE, 4.75, r=0.15, n=12)
        ciz_sutunce(g, 'tas_krem', 0.04, y_s2, Z_KAIDE, 4.75, r=0.15, n=12)
        # Aradaki dikey oyma pano (bezeme dokulu)
        pano_y0, pano_y1 = min(y_s1, y_s2) + 0.22, max(y_s1, y_s2) - 0.22
        g.kutu('bezeme_pano', (-0.02, pano_y0, 1.35), (0.06, pano_y1, 3.85), 1.0)
        # Pano üstünde küçük kaş kemer başlığı
        g.kutu('tas_krem', (0.0, pano_y0 - 0.04, 4.05), (0.10, pano_y1 + 0.04, 4.65), 1.2)

    # 3. Dış dikdörtgen çerçeve (kalın yuvarlak kaval silme — yanlar + üst)
    silme_sol = [(-W_YARI + 0.14, Z_KAIDE), (-W_YARI + 0.14, Z_KORNIS_ALT - 0.12),
                 (W_YARI - 0.14, Z_KORNIS_ALT - 0.12), (W_YARI - 0.14, Z_KAIDE)]
    g.profil_supur_yz('tas_krem', 0.08, silme_sol, kalinlik_x=0.20, kalinlik_r=0.22, olcek=1.5)
    # Eyvan üst yan duvarları (z = 5,20 .. Z_KORNIS_ALT, ışık sızıntısını önler)
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, 5.15), (-0.45, -2.25, Z_KORNIS_ALT), 2.2)
    g.kutu('tas_krem', (-D_KUTLE, 2.25, 5.15), (-0.45, Y_PAYE, Z_KORNIS_ALT), 2.2)
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, 8.75), (-0.45, Y_PAYE, Z_KORNIS_ALT), 2.2)

    # 4. Üst korniş ve konsollar (Z_KORNIS_ALT .. Z_UST)
    g.kutu('tas_krem', (-D_KUTLE, -W_YARI - 0.12, Z_KORNIS_ALT + 0.14),
           (0.24, W_YARI + 0.12, Z_UST), 1.8)
    g.kutu('tas_krem', (-D_KUTLE, -W_YARI - 0.06, Z_KORNIS_ALT),
           (0.14, W_YARI + 0.06, Z_KORNIS_ALT + 0.14), 1.8)
    # Konsollar (üst korniş altında 10 adet diş)
    for ky in (-4.8, -3.7, -2.5, -1.4, -0.45, 0.45, 1.4, 2.5, 3.7, 4.8):
        g.kutu('tas_krem', (0.0, ky - 0.13, Z_KORNIS_ALT - 0.24),
               (0.20, ky + 0.13, Z_KORNIS_ALT + 0.02), 1.2)

    # 5. Eyvan kademeleri ve kalan 3 + 3 gömme sütunçe (toplam 5 + 5 = 10)
    # Kademe 1 (y: ±3,25 -> ±2,75, x: -0,35 .. -1,05)
    # Kademe 2 (y: ±2,75 -> ±2,15, x: -1,05 .. -2,80)
    for sgn in (-1.0, 1.0):
        # Kademe duvarı
        ya1 = min(sgn * 3.25, sgn * 2.55)
        yb1 = max(sgn * 3.25, sgn * 2.55)
        g.kutu('tas_krem', (-D_EYVAN, ya1, Z_KAIDE), (-0.45, yb1, 5.20), 2.0)
        # 3., 4. ve 5. sütunçeler
        ciz_sutunce(g, 'tas_krem', -0.42, sgn * 2.85, Z_KAIDE, 4.75, r=0.14, n=12)
        ciz_sutunce(g, 'tas_krem', -1.25, sgn * 2.48, Z_KAIDE, 4.75, r=0.14, n=12)
        ciz_sutunce(g, 'tas_krem', -2.35, sgn * 2.28, Z_KAIDE, 4.75, r=0.13, n=12)
        # Sütunçeler arası sığ dikdörtgen niş/pano
        g.kutu('bezeme_pano', (-2.15, sgn * 2.42 - 0.05, 1.35),
               (-1.45, sgn * 2.42 + 0.05, 3.85), 1.0)

    # 6. Büyük Sivri Kemerler ve Rumi Bordür (SARAY.md §4.2: açıklık 6,4 m, tepe 10,0 m)
    # Dış kemer (açıklık 6,4 m -> yarı 3,20 m, omuz 5,20 m, tepe 10,20 m)
    ic_dis = sivri_kemer_noktalari(2.65, 5.20, 9.65, n_yarim=12)
    dis_dis = sivri_kemer_noktalari(3.20, 5.20, 10.22, n_yarim=12)
    ciz_kemer_seridi(g, 'bezeme_rumi', x_on=0.06, x_arka=-0.55,
                     ic_yol=ic_dis, dis_yol=dis_dis, olcek=1.0, normal_kaplama=True)
    # Dış ince kaval silme
    dis_silme = sivri_kemer_noktalari(3.32, 5.20, 10.35, n_yarim=12)
    g.profil_supur_yz('tas_krem', 0.08, dis_silme, kalinlik_x=0.12, kalinlik_r=0.14, olcek=1.2)

    # İç pahlı sivri kemer (açıklık ~5,1 m -> yarı 2,55 m, omuz 5,20 m, tepe 9,15 m)
    ic_ic = sivri_kemer_noktalari(2.25, 5.20, 8.80, n_yarim=12)
    dis_ic = sivri_kemer_noktalari(2.65, 5.20, 9.55, n_yarim=12)
    ciz_kemer_seridi(g, 'tas_krem', x_on=-0.22, x_arka=-0.95,
                     ic_yol=ic_ic, dis_yol=dis_ic, olcek=1.5)

    # Kemer köşelikleri (spandrel): kemer üstünden Z_KORNIS_ALT'a kadar düz taş duvar
    for i in range(len(dis_dis) - 1):
        y0, z0 = dis_dis[i]
        y1, z1 = dis_dis[i + 1]
        g.dortgen('tas_krem', (0.0, y0, z0), (0.0, y1, z1),
                  (0.0, y1, Z_KORNIS_ALT), (0.0, y0, Z_KORNIS_ALT), 2.2)
    # Paye ile kemer arasındaki ince yan şerit (y: ±3,20 .. ±3,26)
    g.dortgen('tas_krem', (0.0, -Y_PAYE - 0.02, 5.20), (0.0, -3.19, 5.20),
              (0.0, -3.19, Z_KORNIS_ALT), (0.0, -Y_PAYE - 0.02, Z_KORNIS_ALT), 2.2)
    g.dortgen('tas_krem', (0.0, 3.19, 5.20), (0.0, Y_PAYE + 0.02, 5.20),
              (0.0, Y_PAYE + 0.02, Z_KORNIS_ALT), (0.0, 3.19, Z_KORNIS_ALT), 2.2)
    # Köşeliklerin üst arka bloğu (eyvanın üstünü kapatır)
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, 9.85), (-0.05, Y_PAYE, Z_KORNIS_ALT), 2.2)

    # 7. Mukarnaslı Kavsara (6 kademe gerçek 3B geometri)
    ciz_mukarnas_kavsara(
        g, m_tas='tas_krem', m_golge='tas_golge',
        x_on=-0.95, y_yarim=2.30, z_alt=5.15, z_ust=8.80, derinlik=1.75
    )

    # 8. Madalyonlu Friz (kavsara ile kapı kemeri arası: z = 4,05 .. 5,15, x = -2,75)
    g.kutu('tas_krem', (-D_EYVAN - 0.10, -2.50, 3.95), (-D_EYVAN + 0.05, 2.50, 5.20), 2.0)
    # 2 sıra kartuş frizi (bezeme_pano dokusu ile)
    for row_z in (4.15, 4.62):
        g.dortgen('bezeme_pano', (-D_EYVAN + 0.07, -1.95, row_z), (-D_EYVAN + 0.07, -0.35, row_z),
                  (-D_EYVAN + 0.07, -0.35, row_z + 0.36), (-D_EYVAN + 0.07, -1.95, row_z + 0.36), 1.0)
        g.dortgen('bezeme_pano', (-D_EYVAN + 0.07, 0.35, row_z), (-D_EYVAN + 0.07, 1.95, row_z),
                  (-D_EYVAN + 0.07, 1.95, row_z + 0.36), (-D_EYVAN + 0.07, 0.35, row_z + 0.36), 1.0)
        ciz_rozet(g, 'tas_krem', -D_EYVAN + 0.05, 0.0, row_z + 0.18, r=0.17, kalinlik=0.05, n=10)

    # 9. Bugünkü Yuvarlak Kemerli Kapı Açıklığı (2,45 × 3,40 m) ve Demir Parmaklıklı Kapı
    # Kapı duvarı (x: -2,80 .. -3,20)
    g.kutu('tas_krem', (-3.25, -2.50, Z_ESIK), (-D_EYVAN, -Y_KAPI_YARI, 4.05), 2.0)
    g.kutu('tas_krem', (-3.25, Y_KAPI_YARI, Z_ESIK), (-D_EYVAN, 2.50, 4.05), 2.0)
    # Yuvarlak kemer yayı (omuz z = Z_KAPI_UST - Y_KAPI_YARI = 2,395 m, yarıçap = 1,225 m)
    z_komuz = Z_KAPI_UST - Y_KAPI_YARI
    n_ark = 14
    ark_pts = []
    for i in range(n_ark + 1):
        ang = math.pi * (1.0 - i / n_ark)
        ark_pts.append((Y_KAPI_YARI * math.cos(ang), z_komuz + Y_KAPI_YARI * math.sin(ang)))
    for i in range(n_ark):
        y0, z0 = ark_pts[i]
        y1, z1 = ark_pts[i + 1]
        # Ön köşelik
        g.dortgen('tas_krem', (-D_EYVAN, y0, z0), (-D_EYVAN, y1, z1),
                  (-D_EYVAN, y1, 4.05), (-D_EYVAN, y0, 4.05), 1.8)
        # Arka köşelik
        g.dortgen('tas_krem', (-3.25, y1, z1), (-3.25, y0, z0),
                  (-3.25, y0, 4.05), (-3.25, y1, 4.05), 1.8)
        # Kemer içi soffit
        g.dortgen('tas_krem', (-3.25, y0, z0), (-3.25, y1, z1),
                  (-D_EYVAN, y1, z1), (-D_EYVAN, y0, z0), 1.8)

    # Siyah demir parmaklıklı kapı (x = -2,92)
    x_par = -2.92
    # Çevre dikmeleri ve orta kayıt
    g.kutu('metal_koyu', (x_par - 0.03, -Y_KAPI_YARI, Z_ESIK),
           (x_par + 0.03, -Y_KAPI_YARI + 0.07, z_komuz), 1.0)
    g.kutu('metal_koyu', (x_par - 0.03, Y_KAPI_YARI - 0.07, Z_ESIK),
           (x_par + 0.03, Y_KAPI_YARI, z_komuz), 1.0)
    g.kutu('metal_koyu', (x_par - 0.035, -0.04, Z_ESIK),
           (x_par + 0.035, 0.04, Z_KAPI_UST), 1.0)
    # Düşey parmaklıklar (her iki kanatta)
    for yi in range(-6, 7):
        if yi == 0:
            continue
        py = yi * 0.18
        top_z = z_komuz + math.sqrt(max(0.0, Y_KAPI_YARI * Y_KAPI_YARI - py * py))
        g.kutu('metal_koyu', (x_par - 0.015, py - 0.015, Z_ESIK),
               (x_par + 0.015, py + 0.015, top_z), 1.0)
    # Yatay kayıtlar (sağ kanatta küçük kapı boşluğu bırakılır - foto 072)
    for zi in range(1, 14):
        pz = Z_ESIK + zi * 0.22
        if pz > Z_KAPI_UST - 0.15:
            break
        w_lim = Y_KAPI_YARI if pz <= z_komuz else math.sqrt(max(0.0, Y_KAPI_YARI * Y_KAPI_YARI - (pz - z_komuz) ** 2))
        if pz < 2.25:
            # Sol kanat tam, sağ kanatta küçük açık geçiş (y: 0.15..0.95)
            g.kutu('metal_koyu', (x_par - 0.015, -w_lim, pz - 0.015),
                   (x_par + 0.015, -0.04, pz + 0.015), 1.0)
        else:
            g.kutu('metal_koyu', (x_par - 0.015, -w_lim, pz - 0.015),
                   (x_par + 0.015, w_lim, pz + 0.015), 1.0)

    # 10. Geçidin ilk birkaç metresi (x: -3,25 .. -5,20, tonozlu iç geçit + iç avlu duvarı)
    Y_GECIT = 1.90
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, Z_IC), (-3.25, -Y_GECIT, 5.20), 2.2)
    g.kutu('tas_krem', (-D_KUTLE, Y_GECIT, Z_IC), (-3.25, Y_PAYE, 5.20), 2.2)
    # Geçit tonozu (x: -3,25 .. -5,20, z = 3,3 .. 5,0)
    n_ton = 10
    for i in range(n_ton):
        a0 = math.pi * i / n_ton
        a1 = math.pi * (i + 1) / n_ton
        y0, z0 = -Y_GECIT * math.cos(a0), 3.30 + 1.65 * math.sin(a0)
        y1, z1 = -Y_GECIT * math.cos(a1), 3.30 + 1.65 * math.sin(a1)
        g.dortgen('tas_krem', (-3.25, y0, z0), (-3.25, y1, z1),
                  (-D_KUTLE, y1, z1), (-D_KUTLE, y0, z0), 2.0)
    # Geçit tabanı (eğimli: +0,22 -> -0,42)
    g.dortgen('zemin_dis', (0.0, -3.25, Z_ESIK), (0.0, 3.25, Z_ESIK),
              (-D_KUTLE, 3.25, Z_IC), (-D_KUTLE, -3.25, Z_IC), 2.0)

    # 11. Kapı üstündeki bugünkü modern beyaz panjurlu kutu ve kahverengi saçak (foto 072)
    Z_KUTU_UST = Z_UST + 1.15   # ≈12,07 m
    g.kutu('beyaz_panjur', (-D_KUTLE + 0.35, -3.55, Z_UST), (-0.45, 3.55, Z_KUTU_UST), 1.0)
    # Ön yüzünde yatay panjur çıtaları (foto 072)
    for pi in range(10):
        pz = Z_UST + 0.10 + pi * 0.10
        g.kutu('beyaz_panjur', (-0.45, -3.45, pz), (-0.39, 3.45, pz + 0.04), 1.0)
    # Kahverengi lamine ahşap saçak (üzeri hafif kavisli/eğimli çatı + kirişler)
    g.kutu('ahsap_lamine', (-D_KUTLE - 0.15, -4.35, Z_KUTU_UST),
           (0.35, 4.35, Z_KUTU_UST + 0.42), 1.5)
    # Ön kiriş uçları (beyaz küçük destekler + orta dikme)
    g.kutu('ahsap_lamine', (-0.45, -0.09, Z_UST), (0.28, 0.09, Z_KUTU_UST + 0.08), 1.5)
    for ky in (-4.15, 4.15):
        g.kutu('beyaz_panjur', (-0.45, ky - 0.06, Z_UST), (0.15, ky + 0.06, Z_KUTU_UST + 0.05), 1.0)

    # 12. İki yanda bağlam doğu cephe duvarları (≈8'er m, dış zeminden ≈7,0 m -> z ≈ 7,22 m)
    # Güney duvarı x = -1,13 .. -3,60 (y: -5,30 .. -13,30)
    g.kutu('tas_krem', (-3.60, -13.30, 0.0), (-1.13, -W_YARI, 7.22), 2.4)
    # Kuzey duvarı x = -2,58 .. -5,05 (y: 5,30 .. 13,30)
    g.kutu('tas_krem', (-5.05, W_YARI, 0.0), (-2.58, 13.30, 7.22), 2.4)

    # 13. Ön meydan zemini (Arnavut kaldırımı, z = Z_ESIK = 0,22)
    g.dortgen('zemin_dis', (-10.0, -26.0, Z_ESIK), (32.0, -26.0, Z_ESIK),
              (32.0, 26.0, Z_ESIK), (-10.0, 26.0, Z_ESIK), 3.0)

    # 14. Ölçek için 1,75 m insan boyu silindir (kapı önünde sağda, y = -2,3 m, x = +1,8 m)
    g.silindir_z('olcek_insan', 1.80, -2.30, 0.22, Z_ESIK, Z_ESIK + 1.75, n=16, olcek=1.0)

    return g


# ───────────── CC0 Doku İndirme & Yordamsal Bezeme Haritası ─────────────

POLYHAVEN_DOKULAR = {
    'tas_krem': ('sandstone_blocks_08', '#d2a582', 0.88),
    'tas_bazalt': ('rock_wall_16', '#6e6f73', 0.85),
    'zemin_dis': ('cobblestone_floor_09', '#9a9188', 0.90),
    'ahsap_lamine': ('wood_table_001', '#9a6a55', 0.65),
}

def _indir(url, hedef):
    os.makedirs(os.path.dirname(hedef), exist_ok=True)
    if os.path.exists(hedef) and os.path.getsize(hedef) > 1024:
        return hedef
    req = urllib.request.Request(url, headers={'User-Agent': 'AgriOyun-SarayKapi/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    with open(hedef, 'wb') as f:
        f.write(data)
    return hedef


def polyhaven_hazirla(asset_id, doku_kok):
    """Poly Haven API'den 1k diff + nor_gl JPG URL'lerini alıp önbelleğe indirir."""
    klasor = os.path.join(doku_kok, asset_id)
    diff_yol = os.path.join(klasor, f'{asset_id}_diff_1k.jpg')
    nor_yol = os.path.join(klasor, f'{asset_id}_nor_gl_1k.jpg')
    if os.path.exists(diff_yol) and os.path.exists(nor_yol):
        return diff_yol, nor_yol
    api_url = f'https://api.polyhaven.com/files/{asset_id}'
    req = urllib.request.Request(api_url, headers={'User-Agent': 'AgriOyun-SarayKapi/1.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        veri = json.loads(r.read().decode('utf-8'))
    diff_url = veri['Diffuse']['1k']['jpg']['url']
    nor_url = veri['nor_gl']['1k']['jpg']['url']
    _indir(diff_url, diff_yol)
    _indir(nor_url, nor_yol)
    return diff_yol, nor_yol


def _png_yaz_rgb(yol, w, h, pikseller):
    """Saf Python ile sıkıştırılmış 8-bit RGB PNG yazar (harici bağımlılık yok)."""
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


def bezeme_normal_png(yol, w=256, h=256, tip='rumi'):
    """Yordamsal rumi/kartuş kabartma normal haritası (saf matematik, CC0)."""
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    yuk = [[0.0] * w for _ in range(h)]
    for y in range(h):
        v = y / h
        for x in range(w):
            u = x / w
            if tip == 'rumi':
                # Birbirine dolanan kıvrık dal + badem motifleri
                val = (
                    0.45 * math.sin(u * 4.0 * math.pi) * math.sin(v * 2.0 * math.pi)
                    + 0.35 * math.cos((u * 2.0 + v) * 2.0 * math.pi)
                    + 0.25 * math.sin((u * 2.0 - v) * 2.0 * math.pi)
                )
                # Kenar şeridi kabartması
                if v < 0.12 or v > 0.88:
                    val = 0.7
            else:
                # Dikdörtgen pano + iç kartuş motifi
                du = abs(u - 0.5) * 2.0
                dv = abs(v - 0.5) * 2.0
                val = 0.0
                if 0.78 < max(du, dv) < 0.92:
                    val = 0.75
                elif max(du, dv) < 0.72:
                    val = 0.35 * math.sin(u * 6.0 * math.pi) * math.sin(v * 10.0 * math.pi)
            yuk[y][x] = val
    pix = bytearray(w * h * 3)
    k = 4.5
    for y in range(h):
        ym = (y - 1) % h
        yp = (y + 1) % h
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            dx = (yuk[y][xp] - yuk[y][xm]) * k
            dy = (yuk[yp][x] - yuk[ym][x]) * k
            nx, ny, nz = -dx, -dy, 1.0
            nl = math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (y * w + x) * 3
            pix[idx] = int(max(0, min(255, ((nx / nl) * 0.5 + 0.5) * 255)))
            pix[idx + 1] = int(max(0, min(255, ((ny / nl) * 0.5 + 0.5) * 255)))
            pix[idx + 2] = int(max(0, min(255, ((nz / nl) * 0.5 + 0.5) * 255)))
    _png_yaz_rgb(yol, w, h, pix)
    return yol


def _hex_to_rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _hex_linear(h):
    r, g, b = _hex_to_rgb(h)
    return (_srgb_to_linear(r), _srgb_to_linear(g), _srgb_to_linear(b), 1.0)


# ───────────── Blender Çalıştırma ─────────────

def blender_calistir():
    import bpy
    import mathutils
    import re

    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v

    CIKTI = os.path.abspath(sec('cikti', 'out/saray-kapi'))
    GORSEL = os.path.abspath(sec('gorsel', 'ciktilar/saray-kapi'))
    DOKU_KOK = os.path.abspath(sec('dokular', 'araclar/onbellek/dokular'))
    os.makedirs(CIKTI, exist_ok=True)
    os.makedirs(GORSEL, exist_ok=True)
    os.makedirs(DOKU_KOK, exist_ok=True)

    def yaz(*a):
        print('[saray-kapi]', *a, flush=True)

    # Sahneyi temizle
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu = cumle_kapisi_kur()
    n_ucgen = orgu.ucgen_sayisi()
    yaz(f'Toplam üçgen: {n_ucgen}')
    if n_ucgen > 30000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 30000')

    # Malzemeler
    malzemeler = {}

    def doku_malzeme(ad, asset_id, hex_renk, puruzluluk, ekstra_nor=None):
        diff_yol, nor_yol = polyhaven_hazirla(asset_id, DOKU_KOK)
        m = bpy.data.materials.new(ad)
        m.use_nodes = True
        nt = m.node_tree
        p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')

        tex_d = nt.nodes.new('ShaderNodeTexImage')
        tex_d.image = bpy.data.images.load(diff_yol)
        # Tonu SARAY.md §5 önerilen albedo rengine çarp (Lighten/Mix)
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 0.78
        mix.inputs[7].default_value = _hex_linear(hex_renk)
        nt.links.new(tex_d.outputs['Color'], mix.inputs[6])
        nt.links.new(mix.outputs[2], p.inputs['Base Color'])

        tex_n = nt.nodes.new('ShaderNodeTexImage')
        tex_n.image = bpy.data.images.load(ekstra_nor or nor_yol)
        tex_n.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 2.8 if ekstra_nor else 0.85
        nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

        p.inputs['Roughness'].default_value = puruzluluk
        p.inputs['Metallic'].default_value = 0.0
        m.use_backface_culling = True
        return m

    def duz_malzeme(ad, hex_renk, puruzluluk, metalik=0.0):
        m = bpy.data.materials.new(ad)
        m.use_nodes = True
        nt = m.node_tree
        p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
        p.inputs['Base Color'].default_value = _hex_linear(hex_renk)
        p.inputs['Roughness'].default_value = puruzluluk
        p.inputs['Metallic'].default_value = metalik
        m.use_backface_culling = True
        return m

    for ad, (asset_id, hex_renk, pur) in POLYHAVEN_DOKULAR.items():
        malzemeler[ad] = doku_malzeme(ad, asset_id, hex_renk, pur)

    rumi_nor = bezeme_normal_png(os.path.join(DOKU_KOK, 'bezeme_rumi_nor.png'), tip='rumi')
    pano_nor = bezeme_normal_png(os.path.join(DOKU_KOK, 'bezeme_pano_nor.png'), tip='pano')
    malzemeler['bezeme_rumi'] = doku_malzeme('bezeme_rumi', 'sandstone_blocks_08', '#c69876', 0.88, ekstra_nor=rumi_nor)
    malzemeler['bezeme_pano'] = doku_malzeme('bezeme_pano', 'sandstone_blocks_08', '#c69876', 0.88, ekstra_nor=pano_nor)
    malzemeler['tas_golge'] = duz_malzeme('tas_golge', '#8a6852', 0.95)
    malzemeler['metal_koyu'] = duz_malzeme('metal_koyu', '#2b2f36', 0.45, metalik=0.7)
    malzemeler['beyaz_panjur'] = duz_malzeme('beyaz_panjur', '#e8e8e6', 0.55)
    malzemeler['olcek_insan'] = duz_malzeme('olcek_insan', '#2c6aa0', 0.70)

    # Tek ana mesh (GLB için temiz ve tek çağrıya yakın)
    k, uv, f_list, mi = [], [], [], []
    sira = []
    for m_ad, p in orgu.parcalar.items():
        if not p['f']:
            continue
        sira.append(m_ad)
        b = len(k)
        k.extend(p['v'])
        uv.extend(p['uv'])
        f_list.extend([(a + b, c + b, d + b) for a, c, d in p['f']])
        mi.extend([len(sira) - 1] * len(p['f']))

    me = bpy.data.meshes.new('cumle_kapisi')
    me.from_pydata(k, [], f_list)
    uv_kat = me.uv_layers.new(name='UVMap')
    for poli in me.polygons:
        for li in poli.loop_indices:
            uv_kat.data[li].uv = uv[me.loops[li].vertex_index]
    for m_ad in sira:
        me.materials.append(malzemeler[m_ad])
    me.polygons.foreach_set('material_index', mi)
    me.validate()
    me.update()

    obj = bpy.data.objects.new('cumle_kapisi', me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()

    # GLB Dışa Aktarımı (saray-kapi.glb, Y yukarı, metre)
    for o in bpy.data.objects:
        o.select_set(o == obj)
    bpy.context.view_layer.objects.active = obj
    glb_yol = os.path.join(CIKTI, 'saray-kapi.glb')
    kw = dict(
        filepath=glb_yol, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=False, export_animations=False, export_skins=False,
        export_morph=False, export_cameras=False, export_lights=False,
        export_extras=False, export_image_format='JPEG', export_materials='EXPORT',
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

    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {n_ucgen} üçgen)')

    # ───────────── Cycles CPU Render (1280×720, 64 örnek) ─────────────
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'

    # Doğal gün ışığı (güneydoğu öğle güneşi, gökyüzü Nishita)
    world = bpy.data.worlds.new('Gok')
    scene.world = world
    world.use_nodes = True
    wn = world.node_tree.nodes
    wn.clear()
    bg = wn.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = 1.0
    sky = wn.new('ShaderNodeTexSky')
    for st in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'HOSEK_WILKIE', 'PREETHAM'):
        try:
            sky.sky_type = st
            break
        except TypeError:
            continue
    sky.sun_elevation = math.radians(48.0)
    sky.sun_rotation = math.radians(-125.0)
    out = wn.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
    world.node_tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

    # Ek hafif güneş lambası (net gölge ve mukarnas derinliği için)
    sun_d = bpy.data.lights.new('Gunes', type='SUN')
    sun_d.energy = 2.5
    sun_d.angle = math.radians(1.5)
    sun_o = bpy.data.objects.new('Gunes', sun_d)
    scene.collection.objects.link(sun_o)
    sun_o.rotation_euler = (math.radians(42.0), math.radians(15.0), math.radians(-35.0))

    cam_d = bpy.data.cameras.new('Kamera')
    cam_o = bpy.data.objects.new('Kamera', cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def cek(ad, pos, hedef, lens):
        cam_o.location = pos
        yon = mathutils.Vector(hedef) - mathutils.Vector(pos)
        cam_o.rotation_euler = yon.to_track_quat('-Z', 'Y').to_euler()
        cam_d.lens = lens
        yol = os.path.join(GORSEL, ad)
        scene.render.filepath = yol
        bpy.ops.render.render(write_still=True)
        yaz('Render alındı:', yol)

    # 072: Tam cepheden
    cek('072_cephe.png', (23.5, 0.0, 6.3), (0.0, 0.0, 6.2), 35.0)
    # 073: Geniş açı, hafif aşağıdan ve güneyden
    cek('073_on_egik.png', (11.2, -3.2, 1.8), (-0.5, 0.0, 5.6), 22.0)
    # 3/4 bakış: cepheden taşma, yan duvar ve derinlik
    cek('34_uc_ceyrek.png', (14.5, -11.5, 4.4), (-1.5, 0.0, 5.5), 32.0)
    # 074: Mukarnas ve kemer yakın kontrol
    cek('074_mukarnas.png', (9.5, 0.0, 4.5), (-1.2, 0.0, 7.6), 45.0)

    # Özet bilgi
    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'malzemeler': sira,
        'gorseller': ['072_cephe.png', '073_on_egik.png', '34_uc_ceyrek.png', '074_mukarnas.png'],
    }
    with open(os.path.join(CIKTI, 'saray-kapi.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        g = cumle_kapisi_kur()
        print('Üçgen sayısı:', g.ucgen_sayisi(), 'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
