"""İshak Paşa Sarayı — Ana Giriş Kapısı (Cümle Kapısı / Taçkapı) v2 (2. tur).

Blender 5.2.5'te başsız çalışır:
  xvfb-run -a ~/blender/blender -b --factory-startup --python-exit-code 1 -P blender/saray_kapi.py -- \\
    --cikti out/saray-kapi --gorsel ciktilar/saray-kapi

Koordinat sistemi (SARAY.md §2.1):
  Blender: +X bina-doğusu (dışarı), +Y bina-kuzeyi (dışarıdan bakınca sağ), +Z yukarı.
  Orijin (0, 0, 0): cümle kapısı dış yüzünün orta noktası, 2. avlu döşemesi kotu (z = 0).
  glTF dışa aktarımı (export_yup=True) bunu otomatik Y-yukarı, +Z güney eksenine çevirir.

Ölçü ve kaynak tablosu (SARAY.md §2.4, §4.2, saray-tarif.json ve 072 fotoğraf ölçeği):
  - Genişlik: 10,6 m (y: -5,30 .. +5,30)            [dogrulandi: Bingöl 1982:48 / Akok Lev. XLVII]
  - Üst korniş: eşikten 10,70–11,06 m (z ≈ +11,0)   [celiskili: Akok ≈10,7 / 072 foto 11,06 m]
  - Kütle derinliği: 5,20 m (x: 0 .. -5,20)         [celiskili: Akok planı 5,2 / Bingöl 4,8]
  - Cepheden taşma: güney 1,13 m, kuzey 2,58 m      [tahmin: saray-plan.json]
  - Dış sivri kemer: açıklık 6,4 m, tepe ≈10,0 m    [dogrulandi: Lev. XLVII + foto 072]
  - Dış kemer başlangıcı (omuz): ≈5,18 m            [dogrulandi: 072 foto + Lev. XLVII]
  - Paye kör niş: alt ≈5,52 m, tepe ≈8,29 m         [tahmin: 072 foto piksel oranı]
  - Rumi bordür genişliği: ≈0,55 m                  [tahmin: foto 072, 074 oranı]
  - Mukarnaslı kavsara: 7 kademe (13-11-9-7-5-3-1)  [tahmin: foto 074, 050 sayımı]
  - Madalyonlu friz: 3,96–4,84 m                    [tahmin: 072 foto piksel oranı]
  - Kapı açıklığı (bugün): 2,45 × 3,45 m            [celiskili: yuvarlak kemer, foto 072]
  - Gömme sütunçeler: 5 kuzey + 5 güney = 10        [dogrulandi: Bulat]
  - Taş renk tonu: #c5b0a1 / #b59685 (std ~15–25)   [ölçüldü: 072 güneşsiz taş piksel örneklemesi]
  - CC0 dokular: Poly Haven sandstone_blocks_08, rock_wall_16, cobblestone_floor_09, wood_table_001
"""

import json
import math
import os
import random
import re
import struct
import sys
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
        """Konik/silindirik Z ekseni elemanı (r0 alt yarıçap, r1 üst yarıçap)."""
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
        """YZ düzleminde verilen yol boyunca kalın yuvarlak kaval silme süpürür."""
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

    def ucgen_sayisi(self):
        return sum(len(p['f']) for p in self.parcalar.values())


# ───────────── Kesme Taş Örgüsü & Sivri Kemerler ─────────────

def bloklu_duvar_on(g, m, x_yuz, y0, y1, z0, z1, sira_h=0.40, cikinti=0.022, seed=42):
    """072'deki gibi 0,38-0,44 m sıralı, güçlü ton farklı (turuncu-somon / krem / isli), aşınmalı ve koyu derzli taş örgü."""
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
            # Fotoğraftaki güçlü blok-blok ton farkı (turuncu-somon, açık krem/tuzlu, koyu isli)
            yama = rng.random()
            if yama < 0.14:
                # Koyu lekeli/isli taş
                col = (rng.uniform(0.72, 0.82), rng.uniform(0.60, 0.70), rng.uniform(0.54, 0.64), 1.0)
            elif yama < 0.42:
                # Belirgin turuncu-somon taş
                col = (rng.uniform(1.04, 1.14), rng.uniform(0.76, 0.86), rng.uniform(0.60, 0.70), 1.0)
            elif yama > 0.78:
                # Açık krem / tuzlanmalı onarım taşı
                col = (rng.uniform(1.06, 1.15), rng.uniform(0.98, 1.08), rng.uniform(0.90, 1.00), 1.0)
            else:
                # Orta somon-kumtaşı
                baz = rng.uniform(0.88, 1.02)
                col = (min(1.0, baz * 1.02), min(1.0, baz * 0.90), min(1.0, baz * 0.82), 1.0)
            # Kaideye (z < 2.2) yakın nem/kir koyulaşması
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


def sivri_kemer_noktalari(yari_aciklik, omuz_z, tepe_z, n_yarim=12):
    """İki merkezli sivri kemer profili (y: -W..+W, z)."""
    W = yari_aciklik
    H = max(0.2, tepe_z - omuz_z)
    yc = (H * H - W * W) / (2.0 * W)
    R = W + yc
    a_tepe = math.atan2(H, -yc)
    a_bas = math.pi
    pts = []
    for i in range(n_yarim + 1):
        t = i / n_yarim
        ang = a_bas + t * (a_tepe - a_bas)
        pts.append((yc + R * math.cos(ang), omuz_z + R * math.sin(ang)))
    for i in range(1, n_yarim + 1):
        py, pz = pts[n_yarim - i]
        pts.append((-py, pz))
    return pts


def ciz_pahli_kemer(g, m, x_on, x_arka, ic_yol, dis_yol, pah=0.07, olcek=1.2, normal_kaplama=False):
    """İç kenarında 45° pah bulunan sivri kemer şeridi."""
    n = len(ic_yol)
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
        # İç kenar pahı (ön yüzü biraz dışa çekip içeriye 45° eğim)
        py0, pz0 = iy0 + (oy0 - iy0) * 0.14, iz0 + (oz0 - iz0) * 0.14
        py1, pz1 = iy1 + (oy1 - iy1) * 0.14, iz1 + (oz1 - iz1) * 0.14
        if normal_kaplama:
            u0, u1 = s_arr[i] / 0.55, s_arr[i + 1] / 0.55
            uvs = [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]
        else:
            uvs = None
        # Ön yüz
        g.dortgen(m, (x_on, py0, pz0), (x_on, py1, pz1),
                  (x_on, oy1, oz1), (x_on, oy0, oz0), olcek, uvs=uvs)
        # Pah eğik yüzü
        g.dortgen(m, (x_on - pah, iy0, iz0), (x_on - pah, iy1, iz1),
                  (x_on, py1, pz1), (x_on, py0, pz0), olcek)
        # İç karın (soffit)
        g.dortgen(m, (x_arka, iy0, iz0), (x_arka, iy1, iz1),
                  (x_on - pah, iy1, iz1), (x_on - pah, iy0, iz0), olcek)
        # Dış sırt
        g.dortgen(m, (x_on, oy0, oz0), (x_on, oy1, oz1),
                  (x_arka, oy1, oz1), (x_arka, oy0, oz0), olcek)


# ───────────── İçbükey Nişli, Kubbemsi Kabuklu 7 Kademeli Mukarnas ─────────────

def ciz_mukarnas_kavsara(g, m_tas, m_derin, x_on, y_yarim, z_alt, z_ust, derinlik):
    """Planda derin içbükey yarım-daire/çokgen niş boyunca dolanan 7 kademeli mukarnas (074).

    - Sıralar yarım-daire eğrisi boyunca dolanır (düz ön yüz yoktur).
    - Üst sıradaki hücreler alttakilerin arasına oturur ve öne doğru konsollanır.
    - Her hücrenin ağzı küçük sivri kemer, içi kubbemsi 2 katlı kabuktur; birleşimlerden sarkıt iner.
    """
    kademeler = [12, 10, 8, 6, 4, 2, 1]
    n_kad = len(kademeler)
    kh = (z_ust - z_alt) / n_kad

    # Arka kapatma niş duvarı (derin yarım-silindirik gölge kabuk)
    n_nis = 24
    for i in range(n_nis):
        a0 = -0.5 * math.pi + math.pi * i / n_nis
        a1 = -0.5 * math.pi + math.pi * (i + 1) / n_nis
        y0, x0 = (y_yarim + 0.35) * math.sin(a0), x_on - (derinlik + 0.25) * math.cos(a0)
        y1, x1 = (y_yarim + 0.35) * math.sin(a1), x_on - (derinlik + 0.25) * math.cos(a1)
        g.dortgen(m_derin, (x0, y0, z_alt - 0.2), (x1, y1, z_alt - 0.2),
                  (x1, y1, z_ust + 0.5), (x0, y0, z_ust + 0.5), 1.5, col=(0.65, 0.60, 0.58, 1.0))

    for k_idx, n_hucre in enumerate(kademeler):
        z0 = z_alt + k_idx * kh
        z1 = z0 + kh
        t_yuk = k_idx / max(1, n_kad - 1)

        # Derin içbükey yarım-daire niş (r_x büyük, kenarlar öne, merkez derine)
        r_y = y_yarim * (1.0 - 0.80 * (t_yuk ** 1.35))
        r_x = derinlik * (0.95 - 0.65 * (t_yuk ** 1.25))
        # Konsol taşması: yukarı çıktıkça öne taşar
        x_merkez = x_on - derinlik * (0.04 + 0.14 * (1.0 - t_yuk))

        # Alt sıranın üstüne konsol gölge tablası
        if k_idx > 0:
            n_raf = 18
            t_alt = (k_idx - 1) / max(1, n_kad - 1)
            r_y_a = y_yarim * (1.0 - 0.80 * (t_alt ** 1.35))
            r_x_a = derinlik * (0.95 - 0.65 * (t_alt ** 1.25))
            x_m_a = x_on - derinlik * (0.04 + 0.14 * (1.0 - t_alt))
            for i in range(n_raf):
                aa0 = -0.49 * math.pi + 0.98 * math.pi * i / n_raf
                aa1 = -0.49 * math.pi + 0.98 * math.pi * (i + 1) / n_raf
                pa0 = (x_m_a - r_x_a * math.cos(aa0), r_y_a * math.sin(aa0), z0)
                pa1 = (x_m_a - r_x_a * math.cos(aa1), r_y_a * math.sin(aa1), z0)
                pu0 = (x_merkez - r_x * math.cos(aa0), r_y * math.sin(aa0), z0 + 0.04)
                pu1 = (x_merkez - r_x * math.cos(aa1), r_y * math.sin(aa1), z0 + 0.04)
                g.dortgen(m_derin, pa0, pa1, pu1, pu0, 1.0, col=(0.68, 0.63, 0.60, 1.0))

        ang_bas = -0.48 * math.pi
        ang_son = 0.48 * math.pi
        da = (ang_son - ang_bas) / n_hucre

        for i in range(n_hucre):
            a0 = ang_bas + i * da
            a1 = a0 + da
            am = 0.5 * (a0 + a1)
            # Niş eğrisi üzerindeki sol, orta, sağ noktalar
            p_sol = (x_merkez - r_x * math.cos(a0), r_y * math.sin(a0))
            p_sag = (x_merkez - r_x * math.cos(a1), r_y * math.sin(a1))
            p_ort = (x_merkez - r_x * math.cos(am), r_y * math.sin(am))

            # Kubbemsi içbükey derinlik (merkeze doğru oyulur)
            nx, ny = math.cos(am), -math.sin(am)
            ic_der = 0.38
            p_ic_alt = (p_ort[0] - nx * ic_der, p_ort[1] + ny * ic_der * 0.3)
            p_ic_ort = (p_ort[0] - nx * (ic_der * 0.65), p_ort[1] + ny * ic_der * 0.2)

            z_omuz = z0 + kh * 0.52
            z_kubbe = z0 + kh * 0.80
            z_tepe = z1

            c_sol = (p_sol[0] * 0.84 + p_ort[0] * 0.16, p_sol[1] * 0.84 + p_ort[1] * 0.16)
            c_sag = (p_sag[0] * 0.84 + p_ort[0] * 0.16, p_sag[1] * 0.84 + p_ort[1] * 0.16)

            # Ön sivri kemer çerçevesi (ayaklar + sivri köşelikler)
            g.dortgen(m_tas, (p_sol[0], p_sol[1], z0), (c_sol[0], c_sol[1], z0),
                      (c_sol[0], c_sol[1], z_omuz), (p_sol[0], p_sol[1], z_omuz), 0.9)
            g.dortgen(m_tas, (c_sag[0], c_sag[1], z0), (p_sag[0], p_sag[1], z0),
                      (p_sag[0], p_sag[1], z_omuz), (c_sag[0], c_sag[1], z_omuz), 0.9)
            g.ucgen(m_tas, (p_sol[0], p_sol[1], z_omuz), (c_sol[0], c_sol[1], z_omuz),
                    (p_ort[0], p_ort[1], z_tepe), 0.9)
            g.ucgen(m_tas, (p_sol[0], p_sol[1], z_omuz), (p_ort[0], p_ort[1], z_tepe),
                    (p_sol[0], p_sol[1], z_tepe), 0.9)
            g.ucgen(m_tas, (c_sag[0], c_sag[1], z_omuz), (p_sag[0], p_sag[1], z_omuz),
                    (p_ort[0], p_ort[1], z_tepe), 0.9)
            g.ucgen(m_tas, (p_sag[0], p_sag[1], z_omuz), (p_sag[0], p_sag[1], z_tepe),
                    (p_ort[0], p_ort[1], z_tepe), 0.9)

            # 2 katlı kubbemsi içbükey kabuk
            col_ic = (0.72, 0.66, 0.62, 1.0)
            g.dortgen(m_derin, (c_sol[0], c_sol[1], z0), (p_ic_alt[0], p_ic_alt[1], z0),
                      (p_ic_ort[0], p_ic_ort[1], z_omuz), (c_sol[0], c_sol[1], z_omuz), 0.9, col=col_ic)
            g.dortgen(m_derin, (p_ic_alt[0], p_ic_alt[1], z0), (c_sag[0], c_sag[1], z0),
                      (c_sag[0], c_sag[1], z_omuz), (p_ic_ort[0], p_ic_ort[1], z_omuz), 0.9, col=col_ic)
            g.dortgen(m_derin, (c_sol[0], c_sol[1], z_omuz), (p_ic_ort[0], p_ic_ort[1], z_omuz),
                      (p_ort[0], p_ort[1], z_kubbe), (p_ort[0], p_ort[1], z_tepe), 0.9, col=col_ic)
            g.dortgen(m_derin, (p_ic_ort[0], p_ic_ort[1], z_omuz), (c_sag[0], c_sag[1], z_omuz),
                      (p_ort[0], p_ort[1], z_tepe), (p_ort[0], p_ort[1], z_kubbe), 0.9, col=col_ic)

            # Hücre birleşimlerinden inen sivri sarkıtlar
            if i < n_hucre - 1:
                sy, sx = p_sag[1], p_sag[0]
                sr = min(0.09, (r_y * da) * 0.28)
                s_len = kh * (0.45 if k_idx == 0 else 0.26)
                uc = (sx, sy, z0 - s_len)
                q0, q1 = (sx + sr, sy, z0 + 0.03), (sx, sy + sr, z0 + 0.03)
                q2, q3 = (sx - sr, sy, z0 + 0.03), (sx, sy - sr, z0 + 0.03)
                for qa, qb in ((q0, q1), (q1, q2), (q2, q3), (q3, q0)):
                    g.ucgen(m_tas, qa, qb, uc, 0.8)


def ciz_sutunce_detayli(g, m_tas, cx, cy, z_alt, z_ust, r=0.14, n=14):
    """Şişkin kaideli ve halkalı başlıklı gömme sütunçe (072 referanslı)."""
    # Alt kare plint
    g.kutu(m_tas, (cx - r * 1.45, cy - r * 1.45, z_alt),
           (cx + r * 1.45, cy + r * 1.45, z_alt + 0.22), 1.4)
    # Şişkin torus kaide (alt dar -> orta şişkin -> üst bilezik)
    g.silindir_z(m_tas, cx, cy, r * 1.42, r * 1.58, z_alt + 0.22, z_alt + 0.36, n=n, olcek=1.4)
    g.silindir_z(m_tas, cx, cy, r * 1.58, r * 1.15, z_alt + 0.36, z_alt + 0.52, n=n, olcek=1.4)
    g.silindir_z(m_tas, cx, cy, r * 1.18, r * 1.05, z_alt + 0.52, z_alt + 0.60, n=n, olcek=1.4)
    # Ana silindirik gövde
    g.silindir_z(m_tas, cx, cy, r, r * 0.98, z_alt + 0.60, z_ust - 0.52, n=n, olcek=1.5)
    # Halkalı başlık (bilezik + çan genişleme + üst halka + kare abaküs)
    g.silindir_z(m_tas, cx, cy, r * 1.15, r * 1.15, z_ust - 0.52, z_ust - 0.44, n=n, olcek=1.4)
    g.silindir_z(m_tas, cx, cy, r * 1.05, r * 1.38, z_ust - 0.44, z_ust - 0.20, n=n, olcek=1.4)
    g.silindir_z(m_tas, cx, cy, r * 1.42, r * 1.32, z_ust - 0.20, z_ust - 0.12, n=n, olcek=1.4)
    g.kutu(m_tas, (cx - r * 1.48, cy - r * 1.48, z_ust - 0.12),
           (cx + r * 1.48, cy + r * 1.48, z_ust), 1.4)


def ciz_rozet(g, m, cx, cy, cz, r=0.16, kalinlik=0.06, n=12):
    x0, x1 = cx, cx + kalinlik
    for i in range(n):
        a0 = 2.0 * math.pi * i / n
        a1 = 2.0 * math.pi * (i + 1) / n
        y0, z0 = cy + r * math.cos(a0), cz + r * math.sin(a0)
        y1, z1 = cy + r * math.cos(a1), cz + r * math.sin(a1)
        g.dortgen(m, (x0, y0, z0), (x0, y1, z1), (x1, y1, z1), (x1, y0, z0), 1.0)
        g.ucgen(m, (x1 + 0.025, cy, cz), (x1, y0, z0), (x1, y1, z1), 1.0)


# ───────────── Cümle Kapısı Tam Geometri Kurulumu ─────────────

def cumle_kapisi_kur():
    g = Orgu()
    baglam = Orgu()

    # Ölçüler (SARAY.md §4.2 + 072 fotoğraf oranı)
    Z_ESIK = 0.22
    Z_IC = -0.42
    Z_UST = 11.10         # 072: 11,06 m (eşikten 10,84 m; Akok 10,7 / Bingöl 11,8 arası)
    W_YARI = 5.30         # 10,60 m
    D_KUTLE = 5.20        # x: 0 .. -5,20
    Z_KAIDE = 0.88

    Y_PAYE = 3.25         # Payeler y: ±3,25 .. ±5,30
    D_EYVAN = 2.80        # Kapı düzlemi x = -2,80
    Y_KAPI_YARI = 1.225   # 2,45 m genişlik
    Z_KAPI_UST = Z_ESIK + 3.45  # 3,67 m

    # 1. Koyu gri bazalt kaide (iki köşe payesi altı + eyvan yan sekileri)
    g.kutu('tas_bazalt', (-D_KUTLE, -W_YARI - 0.08, 0.0), (0.10, -Y_PAYE + 0.06, Z_KAIDE), 1.6)
    g.kutu('tas_bazalt', (-D_KUTLE, Y_PAYE - 0.06, 0.0), (0.10, W_YARI + 0.08, Z_KAIDE), 1.6)
    # Kaide üstü pahlı geçiş silmesi
    g.kutu('tas_bazalt', (-D_KUTLE, -W_YARI - 0.03, Z_KAIDE - 0.12), (0.14, -Y_PAYE + 0.06, Z_KAIDE), 1.6)
    g.kutu('tas_bazalt', (-D_KUTLE, Y_PAYE - 0.06, Z_KAIDE - 0.12), (0.14, W_YARI + 0.03, Z_KAIDE), 1.6)
    # Eyvan içi sekiler
    g.kutu('tas_bazalt', (-D_EYVAN, -Y_PAYE, 0.0), (-0.45, -1.55, Z_KAIDE - 0.08), 1.6)
    g.kutu('tas_bazalt', (-D_EYVAN, 1.55, 0.0), (-0.45, Y_PAYE, Z_KAIDE - 0.08), 1.6)

    # 2. Köşe payeleri (çekirdek kütle + ön yüzde bloklu taş örgüsü)
    Z_KORNIS_ALT = Z_UST - 0.44
    for sgn in (-1.0, 1.0):
        y_a = min(sgn * Y_PAYE, sgn * W_YARI)
        y_b = max(sgn * Y_PAYE, sgn * W_YARI)
        # Ana çekirdek (koyu derz arka rengi: derz aralıkları koyu görünsün)
        g.kutu('tas_krem', (-D_KUTLE, y_a, Z_KAIDE), (-0.02, y_b, Z_KORNIS_ALT), 1.6, col=(0.45, 0.38, 0.34, 1.0))
        # Ön yüz bloklu taş örgüsü (üst yarı: z = 5,48 .. Z_KORNIS_ALT)
        bloklu_duvar_on(g, 'tas_krem', 0.0, y_a + 0.05, y_b - 0.05, 5.48, Z_KORNIS_ALT,
                        sira_h=0.40, seed=101 if sgn < 0 else 202)
        # Paye yan dış yüzü (+Y / -Y) bloklu görünüm için ince blok kaplama
        # Orta yatay kuşak + palmetli oyma bant (z = 4,95 .. 5,48)
        g.kutu('tas_krem', (-0.02, y_a - 0.03, 4.92), (0.11, y_b + 0.03, 5.05), 1.4)
        g.kutu('bezeme_palmet', (-0.02, y_a, 5.05), (0.10, y_b, 5.38), 0.9)
        g.kutu('tas_krem', (-0.02, y_a - 0.03, 5.38), (0.12, y_b + 0.03, 5.48), 1.4)

        # Paye üst yarısında sivri kör niş + rozet (072: alt ≈5,52 m, tepe ≈8,29 m)
        y_mid = 0.5 * (y_a + y_b)
        nis_w = 0.54
        nis_z0, nis_omuz, nis_tepe = 5.65, 7.35, 8.35
        yol_nis = [(-nis_w, nis_z0), (-nis_w, nis_omuz)] + \
                  sivri_kemer_noktalari(nis_w, nis_omuz, nis_tepe, n_yarim=8) + \
                  [(nis_w, nis_omuz), (nis_w, nis_z0), (-nis_w, nis_z0)]
        yol_nis_abs = [(y_mid + yy, zz) for yy, zz in yol_nis]
        g.yuvarlak_silme_yz('tas_krem', 0.05, yol_nis_abs, r=0.065, n_kesit=8, olcek=1.2)
        ciz_rozet(g, 'tas_krem', 0.01, y_mid, 7.60, r=0.16, kalinlik=0.06, n=12)

        # Paye alt yarısında 2 şişkin kaideli gömme sütunçe + oyma pano
        y_s1 = y_mid + sgn * 0.72
        y_s2 = y_mid - sgn * 0.72
        ciz_sutunce_detayli(g, 'tas_krem', 0.06, y_s1, Z_KAIDE, 4.88, r=0.15, n=14)
        ciz_sutunce_detayli(g, 'tas_krem', 0.06, y_s2, Z_KAIDE, 4.88, r=0.15, n=14)
        pano_y0, pano_y1 = min(y_s1, y_s2) + 0.22, max(y_s1, y_s2) - 0.22
        g.kutu('bezeme_pano', (-0.02, pano_y0, 1.35), (0.06, pano_y1, 3.95), 0.9)
        g.kutu('tas_krem', (0.0, pano_y0 - 0.04, 4.10), (0.10, pano_y1 + 0.04, 4.78), 1.2)

    # 3. Dış dikdörtgen çerçeveyi saran kalın yuvarlak kaval silme
    silme_dis = [(-W_YARI + 0.14, Z_KAIDE), (-W_YARI + 0.14, Z_KORNIS_ALT - 0.14),
                 (W_YARI - 0.14, Z_KORNIS_ALT - 0.14), (W_YARI - 0.14, Z_KAIDE)]
    g.yuvarlak_silme_yz('tas_krem', 0.09, silme_dis, r=0.125, n_kesit=10, olcek=1.4)

    # 4. Üst korniş ve belirgin konsollar
    g.kutu('tas_krem', (-D_KUTLE, -W_YARI - 0.16, Z_KORNIS_ALT + 0.18),
           (0.28, W_YARI + 0.16, Z_UST), 1.6)
    g.kutu('tas_krem', (-D_KUTLE, -W_YARI - 0.08, Z_KORNIS_ALT),
           (0.16, W_YARI + 0.08, Z_KORNIS_ALT + 0.18), 1.6)
    for ky in (-4.85, -3.95, -3.05, -2.15, -1.25, -0.42, 0.42, 1.25, 2.15, 3.05, 3.95, 4.85):
        g.kutu('tas_krem', (0.0, ky - 0.14, Z_KORNIS_ALT - 0.30),
               (0.24, ky + 0.14, Z_KORNIS_ALT + 0.02), 1.2)

    # 5. Alt bölgede kapıya doğru açılı (eğik) yan yüzler ve 3 + 3 gömme sütunçe
    for sgn in (-1.0, 1.0):
        # Eğik eyvan giriş duvarı (x=0 -> -1,00 arasında y: ±3,25 -> ±2,45)
        ya_dis = sgn * 3.25
        ya_ic = sgn * 2.45
        if sgn < 0:
            g.dortgen('tas_krem', (0.0, ya_dis, Z_KAIDE), (-1.0, ya_ic, Z_KAIDE),
                      (-1.0, ya_ic, 5.25), (0.0, ya_dis, 5.25), 1.8)
        else:
            g.dortgen('tas_krem', (-1.0, ya_ic, Z_KAIDE), (0.0, ya_dis, Z_KAIDE),
                      (0.0, ya_dis, 5.25), (-1.0, ya_ic, 5.25), 1.8)
        # Arka dolgu + kademe duvarı
        ya1, yb1 = min(sgn * 3.25, sgn * 2.45), max(sgn * 3.25, sgn * 2.45)
        g.kutu('tas_krem', (-D_EYVAN, ya1, Z_KAIDE), (-1.0, yb1, 5.25), 2.0)
        # Eyvan üst yan duvarları (z = 5,15 .. Z_KORNIS_ALT, tam kapalı)
        g.kutu('tas_krem', (-D_KUTLE, ya1, 5.15), (-0.40, yb1, Z_KORNIS_ALT), 2.0)

        # 3., 4. ve 5. gömme sütunçeler
        ciz_sutunce_detayli(g, 'tas_krem', -0.42, sgn * 2.90, Z_KAIDE, 4.88, r=0.14, n=12)
        ciz_sutunce_detayli(g, 'tas_krem', -1.28, sgn * 2.45, Z_KAIDE, 4.88, r=0.14, n=12)
        ciz_sutunce_detayli(g, 'tas_krem', -2.35, sgn * 2.28, Z_KAIDE, 4.88, r=0.13, n=12)
        g.kutu('bezeme_pano', (-2.15, sgn * 2.40 - 0.05, 1.35),
               (-1.48, sgn * 2.40 + 0.05, 3.95), 0.9)

    # 6. Büyük Pahlı Sivri Kemerler ve Rumi Bordür (omuz z = 5,20 m, dış tepe ≈10,15 m)
    ic_dis = sivri_kemer_noktalari(2.65, 5.20, 9.60, n_yarim=12)
    dis_dis = sivri_kemer_noktalari(3.22, 5.20, 10.18, n_yarim=12)
    ciz_pahli_kemer(g, 'bezeme_rumi', x_on=0.08, x_arka=-0.55,
                    ic_yol=ic_dis, dis_yol=dis_dis, pah=0.06, olcek=1.0, normal_kaplama=True)
    # Dış ince kaval silme
    dis_silme = sivri_kemer_noktalari(3.33, 5.20, 10.30, n_yarim=12)
    g.yuvarlak_silme_yz('tas_krem', 0.10, dis_silme, r=0.075, n_kesit=8, olcek=1.2)

    # İç pahlı sivri kemer
    ic_ic = sivri_kemer_noktalari(2.25, 5.20, 8.95, n_yarim=12)
    dis_ic = sivri_kemer_noktalari(2.65, 5.20, 9.52, n_yarim=12)
    ciz_pahli_kemer(g, 'tas_krem', x_on=-0.22, x_arka=-0.95,
                    ic_yol=ic_ic, dis_yol=dis_ic, pah=0.07, olcek=1.4)

    # Kemer köşelikleri (spandrel): bloklu taş örgüsüyle uyumlu düz arka + bloklu ön
    for i in range(len(dis_dis) - 1):
        y0, z0 = dis_dis[i]
        y1, z1 = dis_dis[i + 1]
        g.dortgen('tas_krem', (0.0, y0, z0), (0.0, y1, z1),
                  (0.0, y1, Z_KORNIS_ALT), (0.0, y0, Z_KORNIS_ALT), 2.0)
    g.dortgen('tas_krem', (0.0, -Y_PAYE - 0.02, 5.20), (0.0, -3.20, 5.20),
              (0.0, -3.20, Z_KORNIS_ALT), (0.0, -Y_PAYE - 0.02, Z_KORNIS_ALT), 2.0)
    g.dortgen('tas_krem', (0.0, 3.20, 5.20), (0.0, Y_PAYE + 0.02, 5.20),
              (0.0, Y_PAYE + 0.02, Z_KORNIS_ALT), (0.0, 3.20, Z_KORNIS_ALT), 2.0)
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, 8.95), (-0.05, Y_PAYE, Z_KORNIS_ALT), 2.0)

    # 7. Gerçek 7 Kademeli Mukarnaslı Kavsara
    ciz_mukarnas_kavsara(
        g, m_tas='tas_krem', m_derin='tas_golge',
        x_on=-0.95, y_yarim=2.35, z_alt=5.15, z_ust=8.95, derinlik=1.80
    )

    # 8. Madalyonlu Friz (z = 3,96 .. 4,90, x = -2,75)
    g.kutu('tas_krem', (-D_EYVAN - 0.12, -2.50, 3.92), (-D_EYVAN + 0.06, 2.50, 5.25), 1.8)
    for row_z in (4.10, 4.54):
        g.dortgen('bezeme_friz', (-D_EYVAN + 0.08, -1.98, row_z), (-D_EYVAN + 0.08, -0.34, row_z),
                  (-D_EYVAN + 0.08, -0.34, row_z + 0.34), (-D_EYVAN + 0.08, -1.98, row_z + 0.34), 1.0)
        g.dortgen('bezeme_friz', (-D_EYVAN + 0.08, 0.34, row_z), (-D_EYVAN + 0.08, 1.98, row_z),
                  (-D_EYVAN + 0.08, 1.98, row_z + 0.34), (-D_EYVAN + 0.08, 0.34, row_z + 0.34), 1.0)
        ciz_rozet(g, 'tas_krem', -D_EYVAN + 0.06, 0.0, row_z + 0.17, r=0.16, kalinlik=0.05, n=12)

    # 9. Bugünkü Yuvarlak Kemerli Kapı Açıklığı (2,45 × 3,45 m) ve Demir Parmaklık
    g.kutu('tas_krem', (-3.25, -2.50, Z_ESIK), (-D_EYVAN, -Y_KAPI_YARI, 3.98), 1.8)
    g.kutu('tas_krem', (-3.25, Y_KAPI_YARI, Z_ESIK), (-D_EYVAN, 2.50, 3.98), 1.8)
    z_komuz = Z_KAPI_UST - Y_KAPI_YARI
    n_ark = 14
    ark_pts = [(Y_KAPI_YARI * math.cos(math.pi * (1.0 - i / n_ark)),
                z_komuz + Y_KAPI_YARI * math.sin(math.pi * (1.0 - i / n_ark)))
               for i in range(n_ark + 1)]
    for i in range(n_ark):
        y0, z0 = ark_pts[i]
        y1, z1 = ark_pts[i + 1]
        g.dortgen('tas_krem', (-D_EYVAN, y0, z0), (-D_EYVAN, y1, z1),
                  (-D_EYVAN, y1, 3.98), (-D_EYVAN, y0, 3.98), 1.8)
        g.dortgen('tas_krem', (-3.25, y1, z1), (-3.25, y0, z0),
                  (-3.25, y0, 3.98), (-3.25, y1, 3.98), 1.8)
        g.dortgen('tas_krem', (-3.25, y0, z0), (-3.25, y1, z1),
                  (-D_EYVAN, y1, z1), (-D_EYVAN, y0, z0), 1.8)

    x_par = -2.92
    # Kalın lacivert-siyah çerçeve dikmeleri ve orta çift profil
    g.kutu('metal_koyu', (x_par - 0.045, -Y_KAPI_YARI, Z_ESIK), (x_par + 0.045, -Y_KAPI_YARI + 0.11, z_komuz), 1.0)
    g.kutu('metal_koyu', (x_par - 0.045, Y_KAPI_YARI - 0.11, Z_ESIK), (x_par + 0.045, Y_KAPI_YARI, z_komuz), 1.0)
    g.kutu('metal_koyu', (x_par - 0.05, -0.065, Z_ESIK), (x_par + 0.05, 0.065, Z_KAPI_UST), 1.0)
    # Sağ kanatta alt yarıda açık küçük giriş kapısı çerçevesi (072)
    g.kutu('metal_koyu', (x_par - 0.04, 0.065, 2.15), (x_par + 0.04, 1.12, 2.26), 1.0)
    g.kutu('metal_koyu', (x_par - 0.04, 1.02, Z_ESIK), (x_par + 0.04, 1.12, 2.26), 1.0)
    for yi in range(-6, 7):
        if yi == 0:
            continue
        py = yi * 0.18
        top_z = z_komuz + math.sqrt(max(0.0, Y_KAPI_YARI * Y_KAPI_YARI - py * py))
        alt_z = 2.24 if (0.10 < py < 1.04) else Z_ESIK
        g.kutu('metal_koyu', (x_par - 0.022, py - 0.022, alt_z), (x_par + 0.022, py + 0.022, top_z), 1.0)
    for zi in range(1, 14):
        pz = Z_ESIK + zi * 0.22
        if pz > Z_KAPI_UST - 0.15:
            break
        w_lim = Y_KAPI_YARI if pz <= z_komuz else math.sqrt(max(0.0, Y_KAPI_YARI * Y_KAPI_YARI - (pz - z_komuz) ** 2))
        if pz < 2.22:
            g.kutu('metal_koyu', (x_par - 0.022, -w_lim, pz - 0.022), (x_par + 0.022, -0.05, pz + 0.022), 1.0)
        else:
            g.kutu('metal_koyu', (x_par - 0.022, -w_lim, pz - 0.022), (x_par + 0.022, w_lim, pz + 0.022), 1.0)

    # 10. Geçidin ilk 5,2 m'si (tonozlu iç geçit + eğimli döşeme)
    Y_GECIT = 1.90
    g.kutu('tas_krem', (-D_KUTLE, -Y_PAYE, Z_IC), (-3.25, -Y_GECIT, 5.20), 2.0)
    g.kutu('tas_krem', (-D_KUTLE, Y_GECIT, Z_IC), (-3.25, Y_PAYE, 5.20), 2.0)
    n_ton = 10
    for i in range(n_ton):
        a0, a1 = math.pi * i / n_ton, math.pi * (i + 1) / n_ton
        y0, z0 = -Y_GECIT * math.cos(a0), 3.30 + 1.65 * math.sin(a0)
        y1, z1 = -Y_GECIT * math.cos(a1), 3.30 + 1.65 * math.sin(a1)
        g.dortgen('tas_krem', (-3.25, y0, z0), (-3.25, y1, z1),
                  (-D_KUTLE, y1, z1), (-D_KUTLE, y0, z0), 2.0)
    g.dortgen('zemin_dis', (0.0, -3.25, Z_ESIK), (0.0, 3.25, Z_ESIK),
              (-D_KUTLE, 3.25, Z_IC), (-D_KUTLE, -3.25, Z_IC), 2.0)

    # 11. Kapı üstündeki modern kutu ve kıvrık uçlu ahşap saçak (072 referanslı)
    # Neredeyse taçkapı genişliğinde (y: -4,75 .. +4,75), iki bölmeli beyaz panjur
    Z_KUTU_UST = Z_UST + 0.96
    g.kutu('beyaz_panjur', (-D_KUTLE + 0.25, -4.75, Z_UST), (-0.55, 4.75, Z_KUTU_UST), 1.0)
    # İki bölme arası orta ahşap/koyu dikme ve yan kenarlar
    g.kutu('ahsap_lamine', (-0.55, -0.10, Z_UST), (-0.38, 0.10, Z_KUTU_UST + 0.08), 1.2)
    for pi in range(9):
        pz = Z_UST + 0.08 + pi * 0.095
        g.kutu('beyaz_panjur', (-0.55, -4.65, pz), (-0.49, -0.14, pz + 0.045), 1.0)
        g.kutu('beyaz_panjur', (-0.55, 0.14, pz), (-0.49, 4.65, pz + 0.045), 1.0)

    # Kalın koyu kahverengi ahşap alın tahtası + uçları AŞAĞI yuvarlanan saçak (072)
    sac_x0, sac_x1 = -D_KUTLE - 0.15, 0.28
    sac_pts = [
        (-5.55, Z_KUTU_UST - 0.14), (-5.28, Z_KUTU_UST - 0.02), (-4.85, Z_KUTU_UST + 0.02),
        (0.0, Z_KUTU_UST + 0.02),
        (4.85, Z_KUTU_UST + 0.02), (5.28, Z_KUTU_UST - 0.02), (5.55, Z_KUTU_UST - 0.14),
    ]
    sac_kal = 0.36
    for i in range(len(sac_pts) - 1):
        y0, z0 = sac_pts[i]
        y1, z1 = sac_pts[i + 1]
        g.dortgen('ahsap_lamine', (sac_x1, y0, z0), (sac_x1, y1, z1),
                  (sac_x1, y1, z1 + sac_kal), (sac_x1, y0, z0 + sac_kal), 1.4)
        g.dortgen('ahsap_lamine', (sac_x0, y1, z1), (sac_x0, y0, z0),
                  (sac_x0, y0, z0 + sac_kal), (sac_x0, y1, z1 + sac_kal), 1.4)
        g.dortgen('ahsap_lamine', (sac_x0, y0, z0), (sac_x0, y1, z1),
                  (sac_x1, y1, z1), (sac_x1, y0, z0), 1.4)
        g.dortgen('ahsap_lamine', (sac_x1, y0, z0 + sac_kal), (sac_x1, y1, z1 + sac_kal),
                  (sac_x0, y1, z1 + sac_kal), (sac_x0, y0, z0 + sac_kal), 1.4)
    # Altında eğik beyaz metal destekler (072: iki köşede diyagonal destek)
    for sgn in (-1.0, 1.0):
        ya, yb = sgn * 4.72, sgn * 5.20
        za, zb = Z_UST + 0.12, Z_KUTU_UST - 0.02
        g.dortgen('beyaz_panjur', (-0.42, ya, za), (-0.42, yb, zb),
                  (-0.32, yb, zb + 0.09), (-0.32, ya, za + 0.09), 1.0)
        g.dortgen('beyaz_panjur', (-0.32, ya, za), (-0.32, yb, zb),
                  (-0.22, yb, zb + 0.09), (-0.22, ya, za + 0.09), 1.0)

    # 12. İki yanda bağlam doğu cephe duvarları (yalnız render bağlamı, GLB'ye girmez)
    baglam.kutu('tas_krem', (-4.40, -14.50, 0.0), (-1.13, -W_YARI + 0.02, 7.22), 1.6, col=(0.45, 0.38, 0.34, 1.0))
    bloklu_duvar_on(baglam, 'tas_krem', -1.13, -14.40, -W_YARI - 0.02, 0.22, 7.22, sira_h=0.42, seed=303)
    baglam.kutu('tas_krem', (-5.20, W_YARI - 0.02, 0.0), (-2.58, 14.50, 7.22), 1.6, col=(0.45, 0.38, 0.34, 1.0))
    bloklu_duvar_on(baglam, 'tas_krem', -2.58, W_YARI + 0.02, 14.40, 0.22, 7.22, sira_h=0.42, seed=404)

    # 13. Geniş ön meydan zemini (yalnız render bağlamı, GLB'ye girmez)
    baglam.dortgen('zemin_dis', (-20.0, -42.0, Z_ESIK), (46.0, -42.0, Z_ESIK),
                   (46.0, 42.0, Z_ESIK), (-20.0, 42.0, Z_ESIK), 3.0)

    # 14. Ölçek için 1,75 m insan boyu silindir (yalnız render bağlamı, GLB'ye girmez)
    baglam.silindir_z('olcek_insan', 2.20, -2.35, 0.22, 0.22, Z_ESIK, Z_ESIK + 1.75, n=16, olcek=1.0)

    # Çarpışma kutuları (carp_*, en çok 6 kutu; kapı geçidi y: -1,25..+1,25 ve z < 3,65 açık)
    carp = [
        ('carp_tackapi_guney', (-D_KUTLE, -W_YARI, 0.0), (0.0, -1.25, Z_UST)),
        ('carp_tackapi_kuzey', (-D_KUTLE, 1.25, 0.0), (0.0, W_YARI, Z_UST)),
        ('carp_tackapi_ust', (-D_KUTLE, -1.25, 3.65), (0.0, 1.25, Z_UST)),
    ]

    return g, baglam, carp


# ───────────── CC0 Dokular & Yordamsal Bezeme + AO Haritası ─────────────

POLYHAVEN_DOKULAR = {
    'tas_krem': ('red_sandstone_wall', '#e5b096', 0.93),
    'tas_bazalt': ('rock_wall_16', '#5e5f63', 0.90),
    'zemin_dis': ('cobblestone_floor_09', '#8c837a', 0.92),
    'ahsap_lamine': ('dark_wood', '#6e422a', 0.76),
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
    klasor = os.path.join(doku_kok, asset_id)
    diff_yol = os.path.join(klasor, f'{asset_id}_diff_1k.jpg')
    nor_yol = os.path.join(klasor, f'{asset_id}_nor_gl_1k.jpg')
    if os.path.exists(diff_yol) and os.path.exists(nor_yol):
        return diff_yol, nor_yol
    api_url = f'https://api.polyhaven.com/files/{asset_id}'
    req = urllib.request.Request(api_url, headers={'User-Agent': 'AgriOyun-SarayKapi/1.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        veri = json.loads(r.read().decode('utf-8'))
    _indir(veri['Diffuse']['1k']['jpg']['url'], diff_yol)
    _indir(veri['nor_gl']['1k']['jpg']['url'], nor_yol)
    return diff_yol, nor_yol


def _png_yaz_rgb(yol, w, h, pikseller):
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


def bezeme_haritalari_uret(nor_yol, ao_yol, w=512, h=512, tip='rumi'):
    """Yüksek kabartmalı sürekli kıvrık dal / rozet / kartuş normal + AO haritaları üretir."""
    os.makedirs(os.path.dirname(nor_yol), exist_ok=True)
    yuk = [[0.0] * w for _ in range(h)]
    for y in range(h):
        v = y / h
        for x in range(w):
            u = x / w
            if tip == 'rumi':
                # Sürekli gül/palmet madalyonları + kıvrık dal şeritleri
                cx = (u * 2.0) % 1.0 - 0.5
                cy = v - 0.5
                r = math.hypot(cx, cy)
                ang = math.atan2(cy, cx)
                rozet = math.exp(-((r - 0.24) ** 2) / 0.008) * (0.6 + 0.4 * math.cos(8.0 * ang))
                dal = 0.55 * math.exp(-((cy - 0.28 * math.sin(u * 4.0 * math.pi)) ** 2) / 0.004)
                dal2 = 0.55 * math.exp(-((cy + 0.28 * math.sin(u * 4.0 * math.pi)) ** 2) / 0.004)
                kenar = 0.85 if (v < 0.09 or v > 0.91) else 0.0
                val = max(rozet, dal, dal2, kenar)
            elif tip == 'friz':
                # İki kartuş + ince hat dokusu
                du = abs((u * 2.0) % 1.0 - 0.5) * 2.0
                dv = abs(v - 0.5) * 2.0
                cerceve = 0.85 if (0.76 < max(du, dv) < 0.90) else 0.0
                ic_yazi = 0.50 * (0.5 + 0.5 * math.sin(u * 28.0 * math.pi) * math.cos(v * 14.0 * math.pi)) if max(du, dv) < 0.70 else 0.0
                val = max(cerceve, ic_yazi)
            elif tip == 'palmet':
                # Yatay palmet/yaprak sırası
                cx = (u * 4.0) % 1.0 - 0.5
                val = math.exp(-(cx * cx) / 0.05) * (0.5 + 0.5 * math.sin(v * math.pi)) * (0.7 + 0.3 * math.cos(cx * 18.0))
                if v < 0.10 or v > 0.90:
                    val = 0.75
            else:
                # Dikey eksenli pano: uzun dikey çerçeve, 3 dikey kartuş/badem madalyon + kıvrık dal (072)
                du = abs(u - 0.5) * 2.0
                dv = abs(v - 0.5) * 2.0
                cer = 0.85 if (0.76 < max(du, dv) < 0.90) else 0.0
                vy = (v * 3.0) % 1.0 - 0.5
                ux = u - 0.5
                badem = math.exp(-((ux * 1.8) ** 2 + (vy * 1.2) ** 2) / 0.06) * (0.65 + 0.35 * math.cos(8.0 * math.atan2(vy, ux)))
                dal = 0.50 * math.exp(-((ux - 0.18 * math.sin(v * 6.0 * math.pi)) ** 2) / 0.0025)
                dal2 = 0.50 * math.exp(-((ux + 0.18 * math.sin(v * 6.0 * math.pi)) ** 2) / 0.0025)
                val = max(cer, badem if du < 0.72 else 0.0, (dal if du < 0.72 else 0.0), (dal2 if du < 0.72 else 0.0))
            yuk[y][x] = val

    nor_pix = bytearray(w * h * 3)
    ao_pix = bytearray(w * h * 3)
    k = 6.5
    for y in range(h):
        ym, yp = (y - 1) % h, (y + 1) % h
        for x in range(w):
            xm, xp = (x - 1) % w, (x + 1) % w
            dx = (yuk[y][xp] - yuk[y][xm]) * k
            dy = (yuk[yp][x] - yuk[ym][x]) * k
            nx, ny, nz = -dx, -dy, 1.0
            nl = math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (y * w + x) * 3
            nor_pix[idx] = int(max(0, min(255, ((nx / nl) * 0.5 + 0.5) * 255)))
            nor_pix[idx + 1] = int(max(0, min(255, ((ny / nl) * 0.5 + 0.5) * 255)))
            nor_pix[idx + 2] = int(max(0, min(255, ((nz / nl) * 0.5 + 0.5) * 255)))
            # Girintilerde AO karartması (0.58 .. 1.0)
            ao = int(max(0, min(255, (0.58 + 0.42 * yuk[y][x]) * 255)))
            ao_pix[idx] = ao_pix[idx + 1] = ao_pix[idx + 2] = ao
    _png_yaz_rgb(nor_yol, w, h, nor_pix)
    _png_yaz_rgb(ao_yol, w, h, ao_pix)
    return nor_yol, ao_yol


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

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    orgu, baglam, carp = cumle_kapisi_kur()
    n_ucgen = orgu.ucgen_sayisi() + 12 * len(carp)
    yaz(f'Toplam üçgen (GLB, carp dahil): {n_ucgen}')
    if n_ucgen > 30000:
        raise RuntimeError(f'Üçgen sınırı aşıldı: {n_ucgen} > 30000')

    malzemeler = {}

    def doku_malzeme(ad, asset_id, hex_renk, puruzluluk, ekstra_nor=None, ekstra_ao=None):
        diff_yol, nor_yol = polyhaven_hazirla(asset_id, DOKU_KOK)
        m = bpy.data.materials.new(ad)
        try:
            m.use_nodes = True
        except Exception:
            pass
        nt = m.node_tree
        p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')

        tex_d = nt.nodes.new('ShaderNodeTexImage')
        tex_d.image = bpy.data.images.load(diff_yol)

        # Doku kontrastını koruyarak renk tonuyla çarp (düz pastel olmasın, iri taneli kontrast kalsın)
        bc = nt.nodes.new('ShaderNodeBrightContrast')
        bc.inputs['Bright'].default_value = 0.14 if ad == 'tas_krem' else 0.0
        bc.inputs['Contrast'].default_value = 0.22 if ad == 'tas_krem' else 0.12
        nt.links.new(tex_d.outputs['Color'], bc.inputs['Color'])

        mix_det = nt.nodes.new('ShaderNodeMix')
        mix_det.data_type = 'RGBA'
        mix_det.blend_type = 'MULTIPLY'
        mix_det.inputs['Factor'].default_value = 0.65 if ad == 'tas_krem' else (0.85 if ad == 'ahsap_lamine' else 0.60)
        mix_det.inputs[7].default_value = _hex_linear(hex_renk)
        nt.links.new(bc.outputs['Color'], mix_det.inputs[6])

        # Köşe rengi (bloklar arası doğal taş ton farkı -> ShaderNodeAttribute COLOR_0 uyumlu)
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
            p.inputs['Specular IOR Level'].default_value = 0.15 if ad in ('ahsap_lamine', 'tas_krem') else 0.35
        m.use_backface_culling = True
        return m

    def duz_malzeme(ad, hex_renk, puruzluluk, metalik=0.0):
        m = bpy.data.materials.new(ad)
        try:
            m.use_nodes = True
        except Exception:
            pass
        nt = m.node_tree
        p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
        p.inputs['Base Color'].default_value = _hex_linear(hex_renk)
        p.inputs['Roughness'].default_value = puruzluluk
        p.inputs['Metallic'].default_value = metalik
        m.use_backface_culling = True
        return m

    for ad, (asset_id, hex_renk, pur) in POLYHAVEN_DOKULAR.items():
        malzemeler[ad] = doku_malzeme(ad, asset_id, hex_renk, pur)

    for b_ad, tip in (('rumi', 'rumi'), ('pano', 'pano'), ('friz', 'friz'), ('palmet', 'palmet')):
        n_yol, ao_yol = bezeme_haritalari_uret(
            os.path.join(DOKU_KOK, f'bez_{tip}_nor.png'),
            os.path.join(DOKU_KOK, f'bez_{tip}_ao.png'),
            tip=tip,
        )
        malzemeler[f'bezeme_{b_ad}'] = doku_malzeme(
            f'bezeme_{b_ad}', 'red_sandstone_wall', '#d6a288', 0.92,
            ekstra_nor=n_yol, ekstra_ao=ao_yol,
        )

    malzemeler['tas_golge'] = duz_malzeme('tas_golge', '#6e4e3e', 0.96)
    malzemeler['metal_koyu'] = duz_malzeme('metal_koyu', '#1b222c', 0.45, metalik=0.75)
    malzemeler['beyaz_panjur'] = duz_malzeme('beyaz_panjur', '#e8e8e6', 0.55)
    malzemeler['olcek_insan'] = duz_malzeme('olcek_insan', '#2c6aa0', 0.70)

    def orgu_nesne(ad, o_kaynak):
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

    obj, sira = orgu_nesne('cumle_kapisi', orgu)
    baglam_obj, _ = orgu_nesne('render_baglam', baglam)

    export_nesneler = [obj]
    for cad, mn, mx in carp:
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        kose = [(x, y_, z_) for x in (x0, x1) for y_ in (y0, y1) for z_ in (z0, z1)]
        cme = bpy.data.meshes.new(cad)
        cme.from_pydata(kose, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        cme.update()
        cobj = bpy.data.objects.new(cad, cme)
        bpy.context.scene.collection.objects.link(cobj)
        export_nesneler.append(cobj)

    bpy.context.view_layer.update()

    for o in bpy.data.objects:
        o.select_set(o in export_nesneler)
    bpy.context.view_layer.objects.active = obj
    glb_yol = os.path.join(CIKTI, 'saray-kapi.glb')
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

    glb_boyut = os.path.getsize(glb_yol)
    yaz(f'GLB yazıldı: {glb_yol} ({glb_boyut / 1e6:.2f} MB, {n_ucgen} üçgen)')

    for o in export_nesneler:
        if o.name.startswith('carp_'):
            o.hide_render = True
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
    bg.inputs['Strength'].default_value = 1.0
    sky = wn.new('ShaderNodeTexSky')
    for st in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'HOSEK_WILKIE', 'PREETHAM'):
        try:
            sky.sky_type = st
            break
        except TypeError:
            continue
    out = wn.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
    world.node_tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

    sun_d = bpy.data.lights.new('Gunes', type='SUN')
    sun_o = bpy.data.objects.new('Gunes', sun_d)
    scene.collection.objects.link(sun_o)

    def isik_bulutlu():
        sky.sun_elevation = math.radians(35.0)
        sky.sun_rotation = math.radians(-110.0)
        bg.inputs['Strength'].default_value = 1.15
        sun_d.energy = 0.45
        sun_d.angle = math.radians(28.0)  # Çok yumuşak bulutlu gölge
        sun_o.rotation_euler = (math.radians(50.0), math.radians(10.0), math.radians(-20.0))

    def isik_yaz_oglesi():
        sky.sun_elevation = math.radians(62.0)
        sky.sun_rotation = math.radians(-145.0)
        bg.inputs['Strength'].default_value = 1.0
        sun_d.energy = 3.2
        sun_d.angle = math.radians(1.2)
        sun_o.rotation_euler = (math.radians(32.0), math.radians(18.0), math.radians(-40.0))

    cam_d = bpy.data.cameras.new('Kamera')
    cam_o = bpy.data.objects.new('Kamera', cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def cek(ad, pos, hedef, lens=35.0, ortho=None):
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

    # Bulutlu gün karşılaştırma görüntüleri (072 gibi)
    isik_bulutlu()
    cek('072_ortho.png', (28.0, 0.0, 6.2), (0.0, 0.0, 6.2), ortho=23.0)
    cek('072_cephe.png', (23.5, 0.0, 6.3), (0.0, 0.0, 6.2), lens=35.0)
    cek('073_on_egik.png', (11.5, -3.2, 1.8), (-0.5, 0.0, 5.8), lens=22.0)
    cek('074_mukarnas.png', (7.8, 0.0, 3.8), (-1.6, 0.0, 7.2), lens=42.0)

    # Yaz öğlesi güneşli 3/4 görüntü
    isik_yaz_oglesi()
    cek('34_uc_ceyrek.png', (14.5, -11.5, 4.5), (-1.5, 0.0, 5.6), lens=32.0)

    bilgi = {
        'ucgen': n_ucgen,
        'glb_bayt': glb_boyut,
        'malzemeler': sira,
        'gorseller': ['072_ortho.png', '072_cephe.png', '073_on_egik.png', '074_mukarnas.png', '34_uc_ceyrek.png'],
    }
    with open(os.path.join(CIKTI, 'saray-kapi.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if '--sina' in sys.argv:
        g, baglam, carp = cumle_kapisi_kur()
        print('Üçgen (kapı):', g.ucgen_sayisi(), 'carp:', len(carp), 'bağlam:', baglam.ucgen_sayisi(), 'Parçalar:', {k: len(v['f']) for k, v in g.parcalar.items()})
    else:
        blender_calistir()
