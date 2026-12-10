# İshak Paşa Sarayı v0: parametrik kütle modeli → GLB ve bilgi.json (MIMARI.md §8.4). Yalnız GitHub Actions'ta
# Blender ile çalışır (.github/workflows/saray.yml):
#   blender -b --factory-startup --python-exit-code 1 -P blender/saray.py -- \
#     --olculer araclar/veri/saray-olculer.json --dokular ~/dokular --cikti out/ham
# Geometri kısmı saf Python'dur; yerelde Blender'sız denetlenir ve önizleme için JSON'a yazılır:
#   python -I blender/saray.py --sina araclar/veri/saray-olculer.json [--json ciktilar/saray-geometri.json]
#
# Kaynak ve tahmin ayrımı (araclar/veri/saray-olculer.json):
#   - Taban 115 × 50 m, uzun kenar doğu–batı, giriş doğu cephesinde, harem +0,8 m, minare kubbenin kuzeybatı
#     köşesinde, kubbe iç çapı > 8 m: 'olculer' (dogrulandi).
#   - Avlu, cami ve mutfak yerleşimi: OSM relation 1382693 iç halkaları ve way 1552243794/1552243795'in en küçük
#     dikdörtgen çerçevesindeki konumlarından 115 × 50'ye oranlandı; durum 'tahmin' ('model_v0').
#   - Bütün yükseklikler, duvar kalınlıkları, kapı ve kubbe ölçüleri: 'model_v0' (tahmin, kaynaksız). Hiçbir oyun
#     metninde gösterilmez.
#
# Yerel eksenler (glTF): +Z giriş cephesi (doğu), +X kuzey yanı (girişe bakınca sol), +Y yukarı. Taban merkezi
# orijinde, avlu döşemesi y = 0. sozlesme.ts YapiYerlesimi: 'boy' (115) yön boyunca (Z), 'en' (50) ona dik (X).
# Düğümler: 'taban' (araziye gömülen kaide, ölçüsü tabanla aynı), 'yapi' (bütün görünen kütleler),
# 'carp_*' (çarpışma kutuları; çizilmez, fizik.yapiEkle'ye kutu olarak verilir).
import json
import math
import os
import sys

# ───────────── geometri (saf Python) ─────────────

class Geometri:
    """Malzemeye göre ayrılmış üçgen ağ (model eksenlerinde, metre)."""

    def __init__(self):
        self.parca = {}   # malzeme → {'k': [(x,y,z)], 'uv': [(u,v)], 'y': [(i,j,k)]}

    def _p(self, m):
        return self.parca.setdefault(m, {'k': [], 'uv': [], 'y': []})

    def dortgen(self, m, a, b, c, d, karo):
        """a-b-c-d saat yönünün tersine (dışarıdan bakınca). UV dünya ölçeğinde, karo metre."""
        p = self._p(m)
        n = _normal(a, b, c)
        i = len(p['k'])
        for q in (a, b, c, d):
            p['k'].append(q)
            p['uv'].append(_kutu_uv(q, n, karo))
        p['y'] += [(i, i + 1, i + 2), (i, i + 2, i + 3)]

    def ucgen(self, m, a, b, c, karo):
        p = self._p(m)
        n = _normal(a, b, c)
        i = len(p['k'])
        for q in (a, b, c):
            p['k'].append(q)
            p['uv'].append(_kutu_uv(q, n, karo))
        p['y'].append((i, i + 1, i + 2))

    def kutu(self, m, mn, mx, karo, ust=None, alt=True):
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        A, B, C, D = (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)   # +Z yüzü
        E, F, G, H = (x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)   # −Z yüzü
        self.dortgen(m, A, B, C, D, karo)
        self.dortgen(m, E, F, G, H, karo)
        self.dortgen(m, B, E, H, C, karo)             # +X
        self.dortgen(m, F, A, D, G, karo)             # −X
        self.dortgen(ust or m, D, C, H, G, karo if ust is None else karo)   # üst
        if alt:
            self.dortgen(m, F, E, B, A, karo)         # alt

    def silindir(self, m, merkez, r, y0, y1, n, karo, kapak=False):
        cx, cz = merkez
        for i in range(n):
            a0 = 2 * math.pi * i / n
            a1 = 2 * math.pi * (i + 1) / n
            p0 = (cx + r * math.sin(a0), cz + r * math.cos(a0))
            p1 = (cx + r * math.sin(a1), cz + r * math.cos(a1))
            self.dortgen(m, (p0[0], y0, p0[1]), (p1[0], y0, p1[1]), (p1[0], y1, p1[1]), (p0[0], y1, p0[1]), karo)
            if kapak:
                self.ucgen(m, (p0[0], y1, p0[1]), (p1[0], y1, p1[1]), (cx, y1, cz), karo)

    def koni(self, m, merkez, r, y0, y1, n, karo):
        cx, cz = merkez
        for i in range(n):
            a0 = 2 * math.pi * i / n
            a1 = 2 * math.pi * (i + 1) / n
            self.ucgen(m, (cx + r * math.sin(a0), y0, cz + r * math.cos(a0)), (cx + r * math.sin(a1), y0, cz + r * math.cos(a1)), (cx, y1, cz), karo)

    def kubbe(self, m, merkez, r, y0, n, halka, karo):
        cx, cz = merkez
        def nokta(i, j):
            t = (math.pi / 2) * j / halka
            a = 2 * math.pi * i / n
            return (cx + r * math.cos(t) * math.sin(a), y0 + r * math.sin(t), cz + r * math.cos(t) * math.cos(a))
        for j in range(halka):
            for i in range(n):
                if j == halka - 1:
                    self.ucgen(m, nokta(i, j), nokta(i + 1, j), (cx, y0 + r, cz), karo)
                else:
                    self.dortgen(m, nokta(i, j), nokta(i + 1, j), nokta(i + 1, j + 1), nokta(i, j + 1), karo)

    def ucgen_sayisi(self):
        return sum(len(p['y']) for p in self.parca.values())


def _normal(a, b, c):
    u = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    v = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    l = math.sqrt(sum(x * x for x in n)) or 1.0
    return (n[0] / l, n[1] / l, n[2] / l)


def _kutu_uv(q, n, karo):
    """Kutu izdüşümü: yüzeyin baskın eksenine dik düzlem; dokunun düşey ekseni dünya yukarısı."""
    ax, ay, az = abs(n[0]), abs(n[1]), abs(n[2])
    if ay >= ax and ay >= az:
        return (q[0] / karo, q[2] / karo)
    if ax >= az:
        return ((-q[2] if n[0] > 0 else q[2]) / karo, q[1] / karo)
    return ((q[0] if n[2] > 0 else -q[0]) / karo, q[1] / karo)


def tac_kapi(g, tk, gz0, Z1, karo, kutle):
    """Taç kapı: ön yüzde geçidi içine alan derin niş, nişin tepesi iki düz parçalı sivri kemer (v0 yaklaşımı);
    geçit (kapı) nişin arka duvarında. Ölçüler saray-olculer.json model_v0.tac_kapi (tahmin)."""
    H = tk['yukseklik']
    a, b = tk['nis_x0'], tk['nis_x1']
    m = (a + b) / 2
    s, t = tk['nis_omuz'], tk['nis_tepe']
    zb = Z1 - tk['nis_derinlik']
    if not (tk['x0'] < a < tk['gecit_x0'] < tk['gecit_x1'] < b < tk['x1'] and tk['gecit_yukseklik'] < s < t < H and gz0 < zb < Z1):
        raise ValueError(f'taç kapı ölçüleri tutarsız: {tk}')
    # Nişin iki yanındaki ayaklar (tam derinlik)
    kutle('tac_kapi_kuzey', (b, 0, gz0), (tk['x1'], H, Z1))
    kutle('tac_kapi_guney', (tk['x0'], 0, gz0), (a, H, Z1))
    # Nişin arkası: geçidin iki yanı ve lentosu
    kutle('tac_kapi_arka_kuzey', (tk['gecit_x1'], 0, gz0), (b, H, zb))
    kutle('tac_kapi_arka_guney', (a, 0, gz0), (tk['gecit_x0'], H, zb))
    kutle('tac_kapi_lento', (tk['gecit_x0'], tk['gecit_yukseklik'], gz0), (tk['gecit_x1'], H, zb), carp_ad=False)
    # Kemerin üstü (kavsara bloğu)
    kutle('tac_kapi_kavsara', (a, t, zb), (b, H, Z1), carp_ad=False)
    # Kemer köşelikleri: ön yüzde üçgen, altta nişe bakan eğik yüz (arka ve üst yüzler katı kütleye dayanır)
    for x_dis in (a, b):
        A_on, A_ar = (x_dis, s, Z1), (x_dis, s, zb)
        B_on, B_ar = (m, t, Z1), (m, t, zb)
        C_on = (x_dis, t, Z1)
        if x_dis == a:
            g.ucgen('tas', A_on, B_on, C_on, karo)
            g.dortgen('tas', A_on, A_ar, B_ar, B_on, karo)
        else:
            g.ucgen('tas', A_on, C_on, B_on, karo)
            g.dortgen('tas', B_on, B_ar, A_ar, A_on, karo)


def model_kur(olculer):
    """saray-olculer.json → (görünen geometri, taban geometrisi, çarpışma kutuları, kullanılan tahminler)."""
    o = olculer['olculer']
    t = {k: v['deger'] for k, v in olculer['model_v0']['tahminler'].items()}
    kullanilan = set()
    def T(ad):
        kullanilan.add(ad)
        return t[ad]
    uzun, kisa = max(o['taban']['deger']), min(o['taban']['deger'])
    Z0, Z1, X0, X1 = -uzun / 2, uzun / 2, -kisa / 2, kisa / 2
    harem_kot = o['harem_kot_farki']['deger']
    karo_tas = olculer['model_v0']['dokular']['tas']['karo_m']
    karo_zemin = olculer['model_v0']['dokular']['zemin']['karo_m']

    g = Geometri()
    taban = Geometri()
    carp = []

    def kutle(ad, mn, mx, carp_ad=None, ust=None):
        if any(mx[i] - mn[i] <= 1e-6 for i in range(3)):
            return   # tahminlerin birleştiği yerde boş kalan kütle
        g.kutu('tas', mn, mx, karo_tas, ust=ust, alt=False)
        if carp_ad is not False:
            carp.append((carp_ad or ad, mn, mx))

    # Kaide: taban ölçüsünde, araziye gömülü; üstü avlu döşemesi
    d = T('kaide_derinligi')
    taban.kutu('tas', (X0, -d, Z0), (X1, 0.0, Z1), karo_tas, ust='zemin')
    taban.parca['zemin']['uv'] = [(q[0] / karo_zemin, q[2] / karo_zemin) for q in taban.parca['zemin']['k']]
    carp.append(('kaide', (X0, -d, Z0), (X1, 0.0, Z1)))

    av1 = T('birinci_avlu')            # [x0, x1, z0, z1]
    av2 = T('ikinci_avlu')
    cami = T('cami')
    mutfak = T('mutfak')
    h_dis = T('dis_duvar_yuksekligi')
    h_kanat = T('kanat_yuksekligi')
    h_harem = T('harem_yuksekligi')
    h_on = T('birinci_avlu_kutle_yuksekligi')

    # Doğu cephesi duvarı ve taç kapı
    tk = T('tac_kapi')                 # {x0, x1, derinlik, yukseklik, gecit_*, nis_*}
    gz0 = Z1 - tk['derinlik']
    kutle('dogu_duvari_kuzey', (tk['x1'], 0, av1[3]), (X1, h_dis, Z1))
    kutle('dogu_duvari_guney', (X0, 0, av1[3]), (tk['x0'], h_dis, Z1))
    tac_kapi(g, tk, gz0, Z1, karo_tas, kutle)
    # Birinci avlu çevresi
    kutle('birinci_avlu_kuzey', (av1[1], 0, av1[2]), (X1, h_on, av1[3]))
    kutle('birinci_avlu_guney', (X0, 0, av1[2]), (av1[0], h_on, av1[3]))
    # İki avlu arası kütle ve ikinci kapı
    ik = T('ikinci_kapi')              # {gecit_x0, gecit_x1, gecit_yukseklik, yukseklik}
    kutle('ara_kutle_kuzey', (ik['gecit_x1'], 0, av2[3]), (X1, ik['yukseklik'], av1[2]))
    kutle('ara_kutle_guney', (X0, 0, av2[3]), (ik['gecit_x0'], ik['yukseklik'], av1[2]))
    kutle('ikinci_kapi_ust', (ik['gecit_x0'], ik['gecit_yukseklik'], av2[3]), (ik['gecit_x1'], ik['yukseklik'], av1[2]), carp_ad=False)
    # İkinci avlunun yanları: güneyde selamlık kanadı, kuzeyde cami ve kanat
    kutle('ikinci_avlu_guney', (X0, 0, av2[2]), (av2[0], h_kanat, av2[3]))
    kutle('ikinci_avlu_kuzey_dogu', (av2[1], 0, cami[3]), (X1, h_kanat, av2[3]))
    kutle('ikinci_avlu_kuzey_bati', (cami[1], 0, cami[2]), (X1, h_kanat, cami[3]))
    kutle('cami_arasi', (av2[1], 0, cami[2]), (cami[0], h_kanat, cami[3]))
    # Cami: kare kütle, kasnak, kubbe; minare kubbenin kuzeybatı köşesinde
    h_cami = T('cami_yuksekligi')
    kutle('cami', (cami[0], 0, cami[2]), (cami[1], h_cami, cami[3]))
    cm = ((cami[0] + cami[1]) / 2, (cami[2] + cami[3]) / 2)
    kb = T('kubbe')                    # {dis_yaricap, kasnak_yukseklik}
    g.silindir('tas', cm, kb['dis_yaricap'] + 0.2, h_cami, h_cami + kb['kasnak_yukseklik'], 24, karo_tas)
    g.kubbe('tas', cm, kb['dis_yaricap'], h_cami + kb['kasnak_yukseklik'], 24, 6, karo_tas)
    mn = T('minare')                   # {x, z, kaide_kenar, yaricap, yukseklik, serefe_yukseklik, bant}
    mk = mn['kaide_kenar'] / 2
    kutle('minare_kaide', (mn['x'] - mk, 0, mn['z'] - mk), (mn['x'] + mk, h_cami + 1.0, mn['z'] + mk))
    govde_bas = h_cami + 1.0
    y = govde_bas
    i = 0
    while y < mn['serefe_yukseklik'] - 1e-6:
        y2 = min(mn['serefe_yukseklik'], y + mn['bant'])
        g.silindir('tas_kirmizi' if i % 2 else 'tas', (mn['x'], mn['z']), mn['yaricap'], y, y2, 16, karo_tas)
        y, i = y2, i + 1
    sf = mn['serefe_yukseklik']
    g.silindir('tas', (mn['x'], mn['z']), mn['yaricap'] + 0.55, sf, sf + 0.35, 16, karo_tas, kapak=True)
    g.silindir('tas', (mn['x'], mn['z']), mn['yaricap'] * 0.85, sf + 0.35, mn['yukseklik'] - 3.0, 16, karo_tas)
    g.koni('tas_kirmizi', (mn['x'], mn['z']), mn['yaricap'] * 0.95, mn['yukseklik'] - 3.0, mn['yukseklik'], 16, karo_tas)
    carp.append(('minare', (mn['x'] - mn['yaricap'], govde_bas, mn['z'] - mn['yaricap']), (mn['x'] + mn['yaricap'], mn['yukseklik'], mn['z'] + mn['yaricap'])))
    # Harem: batı ucu, +0,8 m kaide üstünde; ikinci avluya bakan cephede harem kapısı
    hz1 = av2[2]
    hp = T('harem_kaide_tasmasi')
    g.kutu('tas', (X0, 0, Z0), (X1, harem_kot, hz1 + hp), karo_tas, alt=False)
    carp.append(('harem_kaide', (X0, 0, Z0), (X1, harem_kot, hz1 + hp)))
    kutle('harem', (X0, harem_kot, Z0), (X1, h_harem, hz1), carp_ad='harem')
    # Mutfak (≈100 m², OSM way 1552243795'e göre yerleşim): haremin içinde, çatısı biraz yüksek
    kutle('mutfak', (mutfak[0], h_harem, mutfak[2]), (mutfak[1], h_harem + T('mutfak_cati_farki'), mutfak[3]), carp_ad=False)
    # Saçak: dış kütlelerin üst kenarında ince taş bant
    s = T('sacak')                     # {tasma, kalinlik}
    for ad, x0, x1, z0, z1, h in (('harem', X0, X1, Z0, hz1, h_harem), ('guney', X0, av2[0], av2[2], av2[3], h_kanat),
                                  ('kuzey', av2[1], X1, av2[2], av2[3], h_kanat)):
        g.kutu('tas', (x0 - s['tasma'], h - s['kalinlik'], z0 - s['tasma']), (x1 + s['tasma'], h, z1 + s['tasma']), karo_tas)
    return g, taban, carp, sorted(kullanilan)


def denetle(g, taban, carp, olculer):
    o = olculer['olculer']
    uzun, kisa = max(o['taban']['deger']), min(o['taban']['deger'])
    k = taban.parca['tas']['k'] + taban.parca['zemin']['k']
    xs = [p[0] for p in k]
    zs = [p[2] for p in k]
    hata = []
    if abs((max(zs) - min(zs)) - uzun) > 1e-6 or abs((max(xs) - min(xs)) - kisa) > 1e-6:
        hata.append(f'taban {max(xs) - min(xs)} × {max(zs) - min(zs)}')
    if not 1 <= len(carp) <= 50:
        hata.append(f'carp sayısı {len(carp)}')
    for ad, mn, mx in carp:
        if any(mx[i] - mn[i] <= 0 for i in range(3)):
            hata.append(f'boş kutu {ad}')
    n = g.ucgen_sayisi() + taban.ucgen_sayisi() + 12 * len(carp)
    if n > 20000:
        hata.append(f'üçgen {n}')
    return hata, n


def bilgi_kur(olculer, carp, ucgen, kullanilan):
    o = olculer['olculer']
    kaynaklar = olculer['kaynaklar']
    sec = lambda durum: [{'ad': k, 'deger': v['deger'], 'birim': v['birim'], 'kaynak': [kaynaklar[x]['ad'] for x in v['kaynak']], 'not': v['not']}
                         for k, v in o.items() if v['durum'] == durum]
    m = olculer['model_v0']
    return {
        'ad': 'saray', 'surum': 'v0', 'durum': 'taslak',
        'aciklama': 'İshak Paşa Sarayı kütle modeli v0 (taslak). Taban, yön, giriş, harem kotu ve minare konumu kaynaklı; avlu düzeni OSM\'den oranlanmış; yükseklikler ve kapı/kubbe ölçüleri kaynaksız görsel tahmin. Bu modeldeki sayılar hiçbir oyun metninde gösterilmez.',
        'eksenler': {'+Z': 'giriş cephesi (doğu)', '+X': 'kuzey yanı (girişe bakınca sol)', '+Y': 'yukarı',
                     'orijin': 'taban merkezi, avlu döşemesi y = 0', 'yerlesim': 'sozlesme.ts YapiYerlesimi: boy (115 m) yön boyunca, en (50 m) ona dik; rotation.y = π − yön'},
        'taban_m': {'boy_z': max(o['taban']['deger']), 'en_x': min(o['taban']['deger'])},
        'dogrulanmis': sec('dogrulandi'),
        'celiskili': sec('celiskili'),
        'tahmin': sec('tahmin'),
        'tahminler': [{'ad': k, **v} for k, v in m['tahminler'].items() if k in kullanilan],
        'model_notu': m['not'],
        'carp': [{'ad': f'carp_{a}', 'min': list(mn), 'max': list(mx)} for a, mn, mx in carp],
        'ucgen_tahmini': ucgen,
        'malzeme_carpani': m.get('malzeme_carpani', {}),
        'lisans': [
            {'id': 'poly-haven', 'metin': 'Poly Haven (CC0)', 'not': 'Dokular: ' + ', '.join(sorted({d['ad'] for d in m['dokular'].values()}))},
            {'id': 'openstreetmap', 'metin': '© OpenStreetMap katkıda bulunanları', 'not': 'Avlu, cami ve mutfak yerleşimi relation 1382693, way 1552243794 ve 1552243795\'ten oranlandı.'},
        ],
        'kaynaklar': kaynaklar,
    }


def _sina(yol, json_yolu=None):
    with open(yol, encoding='utf-8') as f:
        olculer = json.load(f)
    g, taban, carp, kullanilan = model_kur(olculer)
    hata, n = denetle(g, taban, carp, olculer)
    print('malzemeler:', {m: len(p['y']) for m, p in g.parca.items()}, 'taban:', {m: len(p['y']) for m, p in taban.parca.items()})
    print('üçgen (çarpışma dahil):', n, ' carp:', len(carp))
    for a, mn, mx in carp:
        print(f'  carp_{a}: {[round(x, 2) for x in mn]} → {[round(x, 2) for x in mx]}')
    if json_yolu:
        with open(json_yolu, 'w', encoding='utf-8') as f:
            json.dump({'yapi': g.parca, 'taban': taban.parca, 'carp': carp}, f)
        print('geometri:', json_yolu)
    print('hata:', hata or 'yok')
    return not hata


# ───────────── Blender ─────────────

def blender_ana():
    import bpy
    import re
    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def sec(ad, v=''):
        return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else v
    OLCULER = os.path.abspath(sec('olculer', 'araclar/veri/saray-olculer.json'))
    DOKULAR = os.path.expanduser(sec('dokular', '~/dokular'))
    CIKTI = os.path.abspath(sec('cikti', 'out/ham'))
    os.makedirs(CIKTI, exist_ok=True)
    def yaz(*a): print('[saray]', *a, flush=True)
    with open(OLCULER, encoding='utf-8') as f:
        olculer = json.load(f)
    g, taban, carp, kullanilan = model_kur(olculer)
    hata, n = denetle(g, taban, carp, olculer)
    if hata:
        raise RuntimeError('model denetimi: ' + '; '.join(hata))
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    # Malzemeler: Principled BSDF + doku (renk sRGB, normal Non-Color); pürüzlülük sabit
    dokular = olculer['model_v0']['dokular']
    def malzeme(ad):
        d = dokular[ad]
        m = bpy.data.materials.new(ad)
        try:
            m.use_nodes = True
        except Exception:
            pass
        nt = m.node_tree
        p = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
        renk = nt.nodes.new('ShaderNodeTexImage')
        renk.image = bpy.data.images.load(os.path.join(DOKULAR, d['renk']))
        nt.links.new(renk.outputs['Color'], p.inputs['Base Color'])
        nor = nt.nodes.new('ShaderNodeTexImage')
        nor.image = bpy.data.images.load(os.path.join(DOKULAR, d['normal']))
        nor.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(nor.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
        p.inputs['Roughness'].default_value = d.get('puruzluluk', 0.85)
        p.inputs['Metallic'].default_value = 0.0
        m.use_backface_culling = True
        return m
    MALZEME = {ad: malzeme(ad) for ad in dokular}

    def nesne(ad, parcalar):
        # Model eksenleri → Blender: (X, Y, Z) → (X, −Z, Y); glTF dışa aktarımı geri çevirir (+Y yukarı).
        k, uv, y, mi = [], [], [], []
        sira = []
        for m, p in parcalar.items():
            if not p['y']:
                continue
            sira.append(m)
            b = len(k)
            k += [(q[0], -q[2], q[1]) for q in p['k']]
            uv += p['uv']
            y += [(a + b, c + b, e + b) for a, c, e in p['y']]
            mi += [len(sira) - 1] * len(p['y'])
        me = bpy.data.meshes.new(ad)
        me.from_pydata(k, [], y)
        katman = me.uv_layers.new(name='UVMap')
        for poli in me.polygons:
            for li in poli.loop_indices:
                katman.data[li].uv = uv[me.loops[li].vertex_index]
        for m in sira:
            me.materials.append(MALZEME[m])
        me.polygons.foreach_set('material_index', mi)
        me.validate()
        me.update()
        o = bpy.data.objects.new(ad, me)
        bpy.context.scene.collection.objects.link(o)
        return o

    nesneler = [nesne('taban', taban.parca), nesne('yapi', g.parca)]
    for ad, mn, mx in carp:
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        kose = [(x, y_, z) for x in (x0, x1) for y_ in (y0, y1) for z in (z0, z1)]
        me = bpy.data.meshes.new(f'carp_{ad}')
        me.from_pydata([(q[0], -q[2], q[1]) for q in kose], [],
                       [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        me.update()
        o = bpy.data.objects.new(f'carp_{ad}', me)
        bpy.context.scene.collection.objects.link(o)
        nesneler.append(o)
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o is not None and o.name in bpy.context.view_layer.objects:
            o.select_set(o in nesneler)
    bpy.context.view_layer.objects.active = nesneler[0]
    glb = os.path.join(CIKTI, 'saray.glb')
    kw = dict(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
              export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False,
              export_extras=False, export_image_format='AUTO', export_materials='EXPORT', export_tangents=False,
              export_draco_mesh_compression_enable=False)
    for _ in range(len(kw)):
        try:
            bpy.ops.export_scene.gltf(**kw)
            break
        except TypeError as e:
            dus = [b for b in re.findall(r'"(\w+)"', str(e)) if b in kw and b not in ('filepath', 'export_format')]
            if not dus:
                raise
            yaz('glTF ayarı yok, çıkarıldı:', dus)
            for b in dus:
                kw.pop(b)
    yaz('GLB:', glb, f'{os.path.getsize(glb) / 1e6:.2f} MB', 'üçgen', n, 'carp', len(carp))
    bilgi = bilgi_kur(olculer, carp, n, kullanilan)
    bilgi['uretim'] = {'blender': bpy.app.version_string, 'is_akisi': os.environ.get('GITHUB_RUN_ID'), 'commit': os.environ.get('GITHUB_SHA')}
    with open(os.path.join(CIKTI, 'saray.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=1, ensure_ascii=False)


def indir_listesi(yol):
    """İş akışı için: 'url md5 dosya' satırları (Poly Haven, CC0; md5 Poly Haven API'sinden)."""
    with open(yol, encoding='utf-8') as f:
        olculer = json.load(f)
    gorulen = set()
    for d in olculer['model_v0']['dokular'].values():
        for i in d['indir']:
            ad = i['url'].rsplit('/', 1)[-1]
            if ad not in gorulen:
                gorulen.add(ad)
                print(i['url'], i['md5'], ad)


if __name__ == '__main__':
    if '--indir-listesi' in sys.argv:
        indir_listesi(sys.argv[sys.argv.index('--indir-listesi') + 1])
        sys.exit(0)
    if '--sina' in sys.argv:
        i = sys.argv.index('--sina')
        j = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None
        sys.exit(0 if _sina(sys.argv[i + 1], j) else 1)
    blender_ana()
