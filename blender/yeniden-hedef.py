# Yeniden hedefleme: Quaternius UAL1 klipleri → MPFB game_engine iskeleti (MIMARI.md §8.2, Ek A.5).
#
# Saf Python: bpy ve mathutils içe aktarmaz. Aynı kod Blender'da (blender/oyun-karakter.py yükler) ve
# yerelde (öz sınama) çalışır:
#   python -I blender/yeniden-hedef.py --sina <AnimationLibrary_Godot_Standard.glb>
#
# Yöntem (kendi matematiğimiz; kısıt, bake ya da MPFB AnimationService yok):
#   - Kaynak GLB doğrudan okunur (Blender'ın glTF içe aktarıcısına bağlı değil). Düğüm ağacı ileri
#     kinematikle dünya uzayına taşınır, glTF (Y yukarı) → Blender (Z yukarı) dönüşümü uygulanır.
#   - Qs_ref: kaynağın T-pozu (UAL'daki A_TPose klibinin ilk karesi). Qt_ref: hedefin T-pozu
#     (MPFB poses/game_engine_fk/t-pose.json, Blender XYZ Euler).
#   - Dünya uzayında: Qw = Qsrc · Qs_ref⁻¹ · Qt_ref. Eşlenmeyen kemik üst kemiğine T-pozdaki
#     ilişkisiyle bağlı kalır.
#   - Hiyerarşi sırasıyla yerel (pose bone) dönüş: Blender'ın kuralı
#       M_poz(k) = M_poz(üst) · B_din(üst)⁻¹ · B_din(k) · M_temel(k)
#     tersinden M_temel çözülür.
#   - Kalça: kaynak kalça ötelemesi k = hedef kalça yüksekliği / kaynak kalça yüksekliği ile ölçeklenir;
#     yatay ortalama sıfırlanır (kök ötelemesi yok). Ayak tabanı zemine oturtulur (klip başına düzeltme).
#   - Kuaterniyon işaret sürekliliği korunur.
#
# Kuaterniyonlar (w, x, y, z) demetidir.

import json
import math
import struct

# ───────────── kuaterniyon ve vektör ─────────────

def q_carp(a, b):
    aw, ax, ay, az = a
    bw, bx, by, bz = b
    return (aw * bw - ax * bx - ay * by - az * bz,
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw)


def q_ters(q):
    w, x, y, z = q
    n = w * w + x * x + y * y + z * z
    return (w / n, -x / n, -y / n, -z / n)


def q_normal(q):
    n = math.sqrt(sum(c * c for c in q)) or 1.0
    return tuple(c / n for c in q)


def q_dondur(q, v):
    """Vektörü kuaterniyonla döndürür."""
    w, x, y, z = q
    vx, vy, vz = v
    # t = 2 * (q.xyz × v)
    tx = 2 * (y * vz - z * vy)
    ty = 2 * (z * vx - x * vz)
    tz = 2 * (x * vy - y * vx)
    return (vx + w * tx + (y * tz - z * ty),
            vy + w * ty + (z * tx - x * tz),
            vz + w * tz + (x * ty - y * tx))


def q_eksen_aci(eksen, aci):
    s = math.sin(aci / 2)
    n = math.sqrt(sum(c * c for c in eksen)) or 1.0
    return (math.cos(aci / 2), eksen[0] / n * s, eksen[1] / n * s, eksen[2] / n * s)


def q_matristen(m):
    """3×3 dönüş matrisi (satır listesi) → kuaterniyon."""
    m00, m01, m02 = m[0][0], m[0][1], m[0][2]
    m10, m11, m12 = m[1][0], m[1][1], m[1][2]
    m20, m21, m22 = m[2][0], m[2][1], m[2][2]
    iz = m00 + m11 + m22
    if iz > 0:
        s = math.sqrt(iz + 1.0) * 2
        q = (0.25 * s, (m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s)
    elif m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2
        q = ((m21 - m12) / s, 0.25 * s, (m01 + m10) / s, (m02 + m20) / s)
    elif m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2
        q = ((m02 - m20) / s, (m01 + m10) / s, 0.25 * s, (m12 + m21) / s)
    else:
        s = math.sqrt(1.0 + m22 - m00 - m11) * 2
        q = ((m10 - m01) / s, (m02 + m20) / s, (m12 + m21) / s, 0.25 * s)
    return q_normal(q)


def q_euler_xyz(e):
    """Blender 'XYZ' Euler (radyan) → kuaterniyon. Blender'da R = Rz · Ry · Rx."""
    qx = q_eksen_aci((1, 0, 0), e[0])
    qy = q_eksen_aci((0, 1, 0), e[1])
    qz = q_eksen_aci((0, 0, 1), e[2])
    return q_carp(qz, q_carp(qy, qx))


def q_slerp(a, b, t):
    d = sum(x * y for x, y in zip(a, b))
    if d < 0:
        b = tuple(-c for c in b)
        d = -d
    if d > 0.9995:
        return q_normal(tuple(x + (y - x) * t for x, y in zip(a, b)))
    th = math.acos(min(1.0, d))
    s = math.sin(th)
    wa, wb = math.sin((1 - t) * th) / s, math.sin(t * th) / s
    return tuple(wa * x + wb * y for x, y in zip(a, b))


def q_aci_farki(a, b):
    """İki dönüş arasındaki açı (radyan)."""
    d = abs(sum(x * y for x, y in zip(q_normal(a), q_normal(b))))
    return 2 * math.acos(min(1.0, d))


def v_topla(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def v_cikar(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def v_olcek(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def v_uzunluk(a): return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


BIRIM_Q = (1.0, 0.0, 0.0, 0.0)
# glTF (Y yukarı, +Z ön) → Blender (Z yukarı, −Y ön): X çevresinde +90°. Blender'ın içe aktarıcısıyla aynı.
GLTF_BLENDER = q_eksen_aci((1, 0, 0), math.pi / 2)

# ───────────── eşleme (MIMARI.md Ek A.5) ─────────────

def _esleme():
    e = {
        'pelvis': 'DEF-hips',
        'spine_01': 'DEF-spine.001', 'spine_02': 'DEF-spine.002', 'spine_03': 'DEF-spine.003',
        'neck_01': 'DEF-neck', 'head': 'DEF-head',
    }
    for yan, Y in (('l', 'L'), ('r', 'R')):
        e[f'clavicle_{yan}'] = f'DEF-shoulder.{Y}'
        e[f'upperarm_{yan}'] = f'DEF-upper_arm.{Y}'
        e[f'lowerarm_{yan}'] = f'DEF-forearm.{Y}'
        e[f'hand_{yan}'] = f'DEF-hand.{Y}'
        for p in ('index', 'middle', 'ring', 'pinky'):
            for n in (1, 2, 3):
                e[f'{p}_0{n}_{yan}'] = f'DEF-f_{p}.0{n}.{Y}'
        for n in (1, 2, 3):
            e[f'thumb_0{n}_{yan}'] = f'DEF-thumb.0{n}.{Y}'
        e[f'thigh_{yan}'] = f'DEF-thigh.{Y}'
        e[f'calf_{yan}'] = f'DEF-shin.{Y}'
        e[f'foot_{yan}'] = f'DEF-foot.{Y}'
        e[f'ball_{yan}'] = f'DEF-toe.{Y}'
    return e


ESLEME = _esleme()                       # game_engine → UAL1
KLIPLER = {'bekle': 'Idle_Loop', 'yuru': 'Walk_Loop', 'kos': 'Jog_Fwd_Loop', 'hizli_kos': 'Sprint_Loop'}
TPOZ_KLIBI = 'A_TPose'
KALCA_HEDEF, KALCA_KAYNAK = 'pelvis', 'DEF-hips'
AYAK_TABANI = ('ball_l', 'ball_r')      # adım hızı ve zemin düzeltmesi bu kemiklerin başından ölçülür

# ───────────── GLB okuma ─────────────

_BILESEN = {5126: ('f', 4), 5123: ('H', 2), 5121: ('B', 1), 5125: ('I', 4), 5122: ('h', 2), 5120: ('b', 1)}
_SAYI = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def glb_oku(yol):
    with open(yol, 'rb') as f:
        veri = f.read()
    sihir, surum, _ = struct.unpack_from('<III', veri, 0)
    if sihir != 0x46546C67 or surum != 2:
        raise ValueError(f'{yol}: GLB 2 değil')
    p = 12
    js, ikili = None, b''
    while p < len(veri):
        uzun, tur = struct.unpack_from('<II', veri, p)
        parca = veri[p + 8:p + 8 + uzun]
        if tur == 0x4E4F534A:
            js = json.loads(parca.decode('utf-8'))
        elif tur == 0x004E4942:
            ikili = parca
        p += 8 + uzun
    return js, ikili


def _erisimci(js, ikili, i):
    a = js['accessors'][i]
    if 'sparse' in a:
        raise ValueError('sparse erişimci desteklenmiyor')
    bv = js['bufferViews'][a['bufferView']]
    bic, boy = _BILESEN[a['componentType']]
    n = _SAYI[a['type']]
    adim = bv.get('byteStride') or boy * n
    bas = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    cikti = []
    for k in range(a['count']):
        d = struct.unpack_from('<' + bic * n, ikili, bas + k * adim)
        if a.get('normalized'):
            olc = {'B': 255.0, 'H': 65535.0, 'b': 127.0, 'h': 32767.0}.get(bic, 1.0)
            d = tuple(max(-1.0, x / olc) for x in d)
        cikti.append(d if n > 1 else d[0])
    return cikti


class Kaynak:
    """UAL GLB'si: düğüm ağacı, dinlenme TRS'leri ve animasyonlar. Dünya uzayı Blender eksenlerinde."""

    def __init__(self, yol):
        js, ikili = glb_oku(yol)
        self.js = js
        dugumler = js['nodes']
        self.adlar = [d.get('name', f'dugum{i}') for i, d in enumerate(dugumler)]
        self.ust = [None] * len(dugumler)
        for i, d in enumerate(dugumler):
            for c in d.get('children', []):
                self.ust[c] = i
        self.trs = []
        for d in dugumler:
            if 'matrix' in d:
                raise ValueError(f"{d.get('name')}: matrix düğümü desteklenmiyor")
            t = tuple(d.get('translation', (0, 0, 0)))
            x, y, z, w = d.get('rotation', (0, 0, 0, 1))
            s = tuple(d.get('scale', (1, 1, 1)))
            self.trs.append((t, (w, x, y, z), s))
        # Hiyerarşi sırası (üst önce)
        self.sira = []
        gorulen = set()
        def gez(i):
            if i in gorulen:
                return
            if self.ust[i] is not None:
                gez(self.ust[i])
            gorulen.add(i)
            self.sira.append(i)
        for i in range(len(dugumler)):
            gez(i)
        self.indis = {a: i for i, a in enumerate(self.adlar)}
        # Animasyonlar: ad → [(düğüm, yol, zamanlar, değerler, ara değerleme)]
        self.animasyonlar = {}
        for a in js.get('animations', []):
            kanallar = []
            for k in a['channels']:
                o = a['samplers'][k['sampler']]
                zaman = _erisimci(js, ikili, o['input'])
                deger = _erisimci(js, ikili, o['output'])
                ara = o.get('interpolation', 'LINEAR')
                if ara == 'CUBICSPLINE':
                    deger = deger[1::3]
                yol_ = k['target']['path']
                if yol_ == 'rotation':
                    deger = [(v[3], v[0], v[1], v[2]) for v in deger]
                if yol_ in ('translation', 'rotation', 'scale') and 'node' in k['target']:
                    kanallar.append((k['target']['node'], yol_, zaman, deger, ara))
            self.animasyonlar[a.get('name', f'anim{len(self.animasyonlar)}')] = kanallar

    def sure(self, klip):
        return max(z[-1] for _, _, z, _, _ in self.animasyonlar[klip])

    def yerel_trs(self, klip, t):
        """Klibin t anındaki yerel TRS'leri (animasyonsuz kanal dinlenmedeki değer)."""
        trs = [list(x) for x in self.trs]
        if klip is None:
            return trs
        for dugum, yol_, zaman, deger, ara in self.animasyonlar[klip]:
            if t <= zaman[0]:
                v = deger[0]
            elif t >= zaman[-1]:
                v = deger[-1]
            else:
                lo, hi = 0, len(zaman) - 1
                while hi - lo > 1:
                    m = (lo + hi) // 2
                    if zaman[m] <= t:
                        lo = m
                    else:
                        hi = m
                if ara == 'STEP':
                    v = deger[lo]
                else:
                    u = (t - zaman[lo]) / (zaman[hi] - zaman[lo])
                    if yol_ == 'rotation':
                        v = q_slerp(deger[lo], deger[hi], u)
                    else:
                        v = tuple(a + (b - a) * u for a, b in zip(deger[lo], deger[hi]))
            trs[dugum][{'translation': 0, 'rotation': 1, 'scale': 2}[yol_]] = tuple(v)
        return trs

    def dunya(self, klip, t):
        """Düğüm adı → (dünya dönüşü, dünya konumu), Blender eksenlerinde."""
        trs = self.yerel_trs(klip, t)
        dq = [None] * len(trs)
        dp = [None] * len(trs)
        ds = [None] * len(trs)
        for i in self.sira:
            t_, r_, s_ = trs[i]
            u = self.ust[i]
            if u is None:
                dq[i], dp[i], ds[i] = r_, t_, s_
            else:
                ust_s = ds[u]
                dp[i] = v_topla(dp[u], q_dondur(dq[u], (t_[0] * ust_s[0], t_[1] * ust_s[1], t_[2] * ust_s[2])))
                dq[i] = q_normal(q_carp(dq[u], r_))
                ds[i] = (ust_s[0] * s_[0], ust_s[1] * s_[1], ust_s[2] * s_[2])
        C = GLTF_BLENDER
        return {self.adlar[i]: (q_normal(q_carp(C, dq[i])), q_dondur(C, dp[i])) for i in range(len(trs))}


# ───────────── hedef iskelet ─────────────
# hedef = {
#   'kemikler': [{'ad', 'ust', 'din_q', 'din_bas', 'tpoz_q'}]   hiyerarşi sırasında (üst önce)
#       din_q / din_bas: Blender bone.matrix_local'ın dönüşü ve konumu (iskelet uzayı)
#       tpoz_q: T-pozu veren pose bone temel dönüşü (yoksa birim)
#   'nesne_q', 'nesne_t': iskelet nesnesinin dünya dönüşü ve konumu (ölçek 1 varsayılır)
# }

def ileri_kinematik(hedef, temel_q, temel_t=None):
    """Pose bone temel dönüşlerinden (ve isteğe bağlı ötelemelerinden) iskelet uzayı dönüş ve baş konumu."""
    temel_t = temel_t or {}
    kq, kp = {}, {}
    din = {k['ad']: k for k in hedef['kemikler']}
    for k in hedef['kemikler']:
        ad, ust = k['ad'], k['ust']
        tq = temel_q.get(ad, BIRIM_Q)
        tt = temel_t.get(ad, (0.0, 0.0, 0.0))
        if ust is None:
            zincir = k['din_q']
            bas = k['din_bas']
        else:
            u = din[ust]
            goreli = q_carp(q_carp(kq[ust], q_ters(u['din_q'])), k['din_q'])
            zincir = goreli
            bas = v_topla(kp[ust], q_dondur(q_carp(kq[ust], q_ters(u['din_q'])), v_cikar(k['din_bas'], u['din_bas'])))
        kq[ad] = q_normal(q_carp(zincir, tq))
        kp[ad] = v_topla(bas, q_dondur(zincir, tt))
    return kq, kp


def _dunyaya(hedef, q, p):
    return q_carp(hedef['nesne_q'], q), v_topla(hedef['nesne_t'], q_dondur(hedef['nesne_q'], p))


def _iskelete(hedef, q, p):
    ters = q_ters(hedef['nesne_q'])
    return q_carp(ters, q), q_dondur(ters, v_cikar(p, hedef['nesne_t']))


def q_arasi(a, b):
    """a yönünü b yönüne çeviren en kısa dönüş (birim olmayan vektörler de olur)."""
    a = v_olcek(a, 1.0 / (v_uzunluk(a) or 1.0))
    b = v_olcek(b, 1.0 / (v_uzunluk(b) or 1.0))
    d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    if d < -0.999999:
        eksen = (0.0, -a[2], a[1]) if abs(a[0]) < 0.9 else (-a[2], 0.0, a[0])
        return q_eksen_aci(eksen, math.pi)
    c = (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
    return q_normal((1.0 + d, c[0], c[1], c[2]))


# T-pozunda yönü kaynağın T-pozuna hizalanan uzun kemikler: game_engine kemiği → (kaynak baş, kaynak uç).
# Blender kemiği yerel +Y boyunca uzanır. Eller, parmaklar ve ayaklar hizalanmaz (kemik tanımları farklı).
HIZALANAN = {}
for _y, _Y in (('l', 'L'), ('r', 'R')):
    HIZALANAN[f'upperarm_{_y}'] = (f'DEF-upper_arm.{_Y}', f'DEF-forearm.{_Y}')
    HIZALANAN[f'lowerarm_{_y}'] = (f'DEF-forearm.{_Y}', f'DEF-hand.{_Y}')
    HIZALANAN[f'thigh_{_y}'] = (f'DEF-thigh.{_Y}', f'DEF-shin.{_Y}')
    HIZALANAN[f'calf_{_y}'] = (f'DEF-shin.{_Y}', f'DEF-foot.{_Y}')


def hedef_tpoz(kaynak, hedef, kref, esleme=None, hizala=True):
    """Hedefin T-pozu (dünya dönüşleri ve baş konumları). Önce tpoz_q (MPFB t-pose.json) uygulanır; sonra
    kollar ve bacakların uzun kemikleri kaynağın T-pozundaki yönlere en kısa dönüşle hizalanır (fenotipe göre
    MPFB T-pozu birkaç derece sapabilir; eksen çevresindeki dönüş MPFB'deki gibi kalır).
    Döner: (Qt_ref, Pt_ref, {kemik: düzeltme açısı (derece)})."""
    kemikler = hedef['kemikler']
    din = {k['ad']: k for k in kemikler}
    temel = {k['ad']: k.get('tpoz_q', BIRIM_Q) for k in kemikler}
    duzeltme = {}
    if hizala:
        for k in kemikler:
            a = k['ad']
            if a not in HIZALANAN:
                continue
            bas, uc = HIZALANAN[a]
            if bas not in kref or uc not in kref:
                continue
            aq, ap = ileri_kinematik(hedef, temel)
            W, _ = _dunyaya(hedef, aq[a], ap[a])
            simdiki = q_dondur(W, (0.0, 1.0, 0.0))
            istenen = v_cikar(kref[uc][1], kref[bas][1])
            don = q_arasi(simdiki, istenen)
            duzeltme[a] = round(math.degrees(q_aci_farki(don, BIRIM_Q)), 3)
            W2 = q_normal(q_carp(don, W))
            qa2, _ = _iskelete(hedef, W2, (0, 0, 0))
            ust = k['ust']
            if ust is None:
                zincir = k['din_q']
            else:
                u = din[ust]
                zincir = q_carp(q_carp(aq[ust], q_ters(u['din_q'])), k['din_q'])
            temel[a] = q_normal(q_carp(q_ters(zincir), qa2))
    aq, ap = ileri_kinematik(hedef, temel)
    Qt, Pt = {}, {}
    for k in kemikler:
        Qt[k['ad']], Pt[k['ad']] = _dunyaya(hedef, aq[k['ad']], ap[k['ad']])
    return Qt, Pt, duzeltme


def yeniden_hedefle(kaynak, hedef, klipler=None, fps=30.0, esleme=None, tpoz_klibi=TPOZ_KLIBI, zemin_ek=None):
    """Klip başına pose bone temel dönüşleri ve kalça ötelemesi. Döner: (sonuçlar, tanı).
    zemin_ek: {klip: metre} kemikle zemine oturtmanın üstüne eklenen düşey düzeltme. Blender tarafı (oyun-karakter.py)
    iskeletli ağın (ayakkabı tabanının) klipteki en alt noktasını ölçüp buraya verir; ayakkabı tabanı ayak ucu
    kemiğinin başının altında kaldığı için kemikle oturtma ayakkabıyı 2–3 cm gömüyordu."""
    klipler = klipler or KLIPLER
    zemin_ek = zemin_ek or {}
    esleme = esleme or ESLEME
    kemikler = hedef['kemikler']
    adlar = [k['ad'] for k in kemikler]
    din = {k['ad']: k for k in kemikler}
    eksik = [a for a in adlar if a in esleme and esleme[a] not in kaynak.indis]
    if eksik:
        raise RuntimeError(f'kaynakta eşlenen kemik yok: {eksik}')

    # T-pozları
    ref_klip = tpoz_klibi if tpoz_klibi in kaynak.animasyonlar else None
    kref = kaynak.dunya(ref_klip, 0.0)
    Qt_ref, Pt_ref, hizalama = hedef_tpoz(kaynak, hedef, kref, esleme)
    Qs_ref = {s: kref[s][0] for s in esleme.values()}
    kalca_ref = kref[KALCA_KAYNAK][1]
    k_oran = Pt_ref[KALCA_HEDEF][2] / kalca_ref[2]
    taban_ref = min(Pt_ref[a][2] for a in AYAK_TABANI)

    sonuclar = {}
    tani = {'k': k_oran, 'kaynak_kalca_m': kalca_ref[2], 'hedef_kalca_m': Pt_ref[KALCA_HEDEF][2],
            'tpoz_klibi': ref_klip or 'dinlenme', 'tpoz_hizalama_derece': hizalama, 'klipler': {}}
    for ad, kaynak_klip in klipler.items():
        if kaynak_klip not in kaynak.animasyonlar:
            raise RuntimeError(f'kaynakta klip yok: {kaynak_klip}')
        sure = kaynak.sure(kaynak_klip)
        n = int(round(sure * fps)) + 1
        kareler_q = {a: [] for a in adlar}
        kalca_w = []
        dunya_q_kare = []
        for f in range(n):
            t = min(sure, f / fps)
            ks = kaynak.dunya(kaynak_klip, t)
            Qw = {}
            for a in adlar:
                s = esleme.get(a)
                ust = din[a]['ust']
                if s is not None:
                    Qw[a] = q_normal(q_carp(q_carp(ks[s][0], q_ters(Qs_ref[s])), Qt_ref[a]))
                elif ust is not None:
                    Qw[a] = q_normal(q_carp(q_carp(Qw[ust], q_ters(Qt_ref[ust])), Qt_ref[a]))
                else:
                    Qw[a] = Qt_ref[a]
            dunya_q_kare.append(Qw)
            kalca_w.append(ks[KALCA_KAYNAK][1])
        # Kalça: ölçekli fark, yatay ortalama sıfır
        farklar = [v_olcek(v_cikar(p, kalca_ref), k_oran) for p in kalca_w]
        ox = sum(d[0] for d in farklar) / n
        oy = sum(d[1] for d in farklar) / n
        kalca_hedef = [v_topla(Pt_ref[KALCA_HEDEF], (d[0] - ox, d[1] - oy, d[2])) for d in farklar]

        def coz(zemin_dz):
            temel_q = {a: [] for a in adlar}
            kalca_t = []
            taban = {a: [] for a in AYAK_TABANI}
            for f in range(n):
                Qw = dunya_q_kare[f]
                pk = v_topla(kalca_hedef[f], (0.0, 0.0, zemin_dz))
                aq, ap = {}, {}
                tq_f = {}
                tt_f = {}
                for k in kemikler:
                    a, ust = k['ad'], k['ust']
                    qa, _ = _iskelete(hedef, Qw[a], (0, 0, 0))
                    if ust is None:
                        zincir = k['din_q']
                        bas = k['din_bas']
                    else:
                        u = din[ust]
                        zincir = q_carp(q_carp(aq[ust], q_ters(u['din_q'])), k['din_q'])
                        bas = v_topla(ap[ust], q_dondur(q_carp(aq[ust], q_ters(u['din_q'])), v_cikar(k['din_bas'], u['din_bas'])))
                    tqv = q_normal(q_carp(q_ters(zincir), qa))
                    if a == KALCA_HEDEF:
                        _, hedef_bas = _iskelete(hedef, (1, 0, 0, 0), pk)
                        ttv = q_dondur(q_ters(zincir), v_cikar(hedef_bas, bas))
                        bas = hedef_bas
                        tt_f[a] = ttv
                    aq[a] = q_normal(q_carp(zincir, tqv))
                    ap[a] = bas
                    tq_f[a] = tqv
                for a in adlar:
                    temel_q[a].append(tq_f[a])
                kalca_t.append(tt_f[KALCA_HEDEF])
                for a in AYAK_TABANI:
                    taban[a].append(_dunyaya(hedef, aq[a], ap[a])[1])
            return temel_q, kalca_t, taban

        temel_q, kalca_t, taban = coz(0.0)
        en_alt = min(p[2] for a in AYAK_TABANI for p in taban[a])
        dz = taban_ref - en_alt + zemin_ek.get(ad, 0.0)
        temel_q, kalca_t, taban = coz(dz)
        # İşaret sürekliliği
        for a in adlar:
            l = temel_q[a]
            for i in range(1, len(l)):
                if sum(x * y for x, y in zip(l[i], l[i - 1])) < 0:
                    l[i] = tuple(-c for c in l[i])
        # Adım hızı: yere basan ayağın (taban yüksekliği en altın 1 cm içinde) geriye kayma hızının
        # ortancası. İleri yön −Y (Blender); klipte kök öteleme yok, karakter yerinde yürür. Basışın başı
        # ve sonundaki yavaş geçiş kareleri ortancayı bozmaz.
        hizlar = []
        for a in AYAK_TABANI:
            z = [p[2] for p in taban[a]]
            zmin = min(z)
            for i in range(n - 1):
                if z[i] < zmin + 0.01 and z[i + 1] < zmin + 0.01:
                    hizlar.append((taban[a][i + 1][1] - taban[a][i][1]) * fps)
        hizlar.sort()
        adim = hizlar[len(hizlar) // 2] if hizlar else 0.0
        if ad == 'bekle':
            adim = 0.0
        sonuclar[ad] = {'kaynak': kaynak_klip, 'kare': n, 'fps': fps, 'sure_s': (n - 1) / fps,
                        'temel_q': temel_q, 'kalca_t': kalca_t, 'kalca_kemigi': KALCA_HEDEF}
        tani['klipler'][ad] = {'zemin_duzeltme_m': round(dz, 4), 'adim_hizi_m_sn': round(max(0.0, adim), 3),
                               'basan_kare': len(hizlar), 'taban_en_alt_m': round(min(p[2] for a in AYAK_TABANI for p in taban[a]), 4)}
    return sonuclar, tani


def dunya_dogrula(kaynak, hedef, sonuc, esleme=None, kare_sayisi=6, tpoz_klibi=TPOZ_KLIBI):
    """Yazılan temel dönüşlerden ileri kinematikle dünya dönüşleri kurulur ve kaynağın dünya farkıyla
    karşılaştırılır. Döner: en büyük açı farkı (derece). Yöntemin kendi içinde tutarlılık denetimi."""
    esleme = esleme or ESLEME
    adlar = [k['ad'] for k in hedef['kemikler']]
    ref_klip = tpoz_klibi if tpoz_klibi in kaynak.animasyonlar else None
    kref = kaynak.dunya(ref_klip, 0.0)
    Qt_ref = hedef_tpoz(kaynak, hedef, kref, esleme)[0]
    en_buyuk = 0.0
    n = sonuc['kare']
    for f in sorted(set(int(round(i * (n - 1) / max(1, kare_sayisi - 1))) for i in range(kare_sayisi))):
        temel = {a: sonuc['temel_q'][a][f] for a in adlar}
        aq, _ = ileri_kinematik(hedef, temel, {sonuc['kalca_kemigi']: sonuc['kalca_t'][f]})
        ks = kaynak.dunya(sonuc['kaynak'], min(kaynak.sure(sonuc['kaynak']), f / sonuc['fps']))
        for a in adlar:
            s = esleme.get(a)
            if s is None:
                continue
            beklenen = q_carp(q_carp(ks[s][0], q_ters(kref[s][0])), Qt_ref[a])
            gercek = _dunyaya(hedef, aq[a], (0, 0, 0))[0]
            en_buyuk = max(en_buyuk, math.degrees(q_aci_farki(beklenen, gercek)))
    return en_buyuk


# ───────────── öz sınama (yerelde) ─────────────

def _kaynaktan_hedef(kaynak, bozma=None):
    """Kaynak iskeleti game_engine adlarıyla hedef gibi kurar. bozma: {ad: kuaterniyon} dinlenme dönüşünü
    bozar (A-pozu benzetimi) ve T-poz temel dönüşü bunu geri alır."""
    bozma = bozma or {}
    ters = {v: k for k, v in ESLEME.items()}
    d = kaynak.dunya(None, 0.0)
    kemikler = []
    # Hiyerarşi sırası kaynaktan
    for i in kaynak.sira:
        s = kaynak.adlar[i]
        if s not in ters:
            continue
        u = kaynak.ust[i]
        ust = ters.get(kaynak.adlar[u]) if u is not None else None
        q, p = d[s]
        b = bozma.get(ters[s])
        kemikler.append({'ad': ters[s], 'ust': ust, 'din_q': q_carp(q, b) if b else q, 'din_bas': p,
                         'tpoz_q': q_ters(b) if b else BIRIM_Q})
    return {'kemikler': kemikler, 'nesne_q': BIRIM_Q, 'nesne_t': (0.0, 0.0, 0.0)}


UAL_ICI = 'Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb'


def _sina(yol):
    if yol.lower().endswith('.zip'):
        # UAL1 zip'i (araclar/onbellek/quaternius-ual): içindeki Godot GLB'si geçici dosyaya açılır
        import os
        import tempfile
        import zipfile
        with zipfile.ZipFile(yol) as z:
            veri = z.read(UAL_ICI)
        fd, gecici = tempfile.mkstemp(suffix='.glb')
        try:
            with os.fdopen(fd, 'wb') as f:
                f.write(veri)
            return _sina(gecici)
        finally:
            os.remove(gecici)
    k = Kaynak(yol)
    print('düğüm', len(k.adlar), 'animasyon', len(k.animasyonlar))
    for a in KLIPLER.values():
        print(f'  {a}: {k.sure(a):.3f} s')
    din = k.dunya(None, 0.0)
    tp = k.dunya(TPOZ_KLIBI, 0.0)
    fark = max(math.degrees(q_aci_farki(din[s][0], tp[s][0])) for s in ESLEME.values())
    print(f'dinlenme ↔ A_TPose en büyük fark: {fark:.3f}°')
    print('kalça (Blender):', [round(x, 3) for x in tp['DEF-hips'][1]])
    print('sol ayak ucu (DEF-toe.L):', [round(x, 3) for x in tp['DEF-toe.L'][1]], ' sol ayak:', [round(x, 3) for x in tp['DEF-foot.L'][1]])
    print('sol el (DEF-hand.L):', [round(x, 3) for x in tp['DEF-hand.L'][1]], ' baş:', [round(x, 3) for x in tp['DEF-head'][1]])
    ok = True
    a_pozu = {'upperarm_l': q_eksen_aci((0, 0, 1), 0.6), 'upperarm_r': q_eksen_aci((0, 0, 1), -0.6),
              'lowerarm_l': q_eksen_aci((1, 0, 0), -0.5), 'thigh_r': q_eksen_aci((0, 1, 0), 0.2)}
    for bozma_adi, bozma, eksik_tpoz in (('kimlik', {}, {}), ('A-pozu', a_pozu, {}),
                                         ('eksik T-poz', a_pozu, {'upperarm_l': q_eksen_aci((0, 0, 1), -0.1),
                                                                  'calf_r': q_eksen_aci((1, 0, 0), 0.15)})):
        h = _kaynaktan_hedef(k, bozma)
        for kk in h['kemikler']:
            if kk['ad'] in eksik_tpoz:   # MPFB T-pozunun fenotipe göre sapmasını benzetir
                kk['tpoz_q'] = q_carp(kk['tpoz_q'], eksik_tpoz[kk['ad']])
        h['nesne_q'] = q_eksen_aci((0, 0, 1), 0.0)
        sonuc, tani = yeniden_hedefle(k, h)
        print(f'[{bozma_adi}] k={tani["k"]:.4f} hizalama {tani["tpoz_hizalama_derece"]}')
        # zemin_ek klibi bütünüyle kaldırır: kalça ötelemesi düşeyde tam bu kadar değişir, dönüşler aynı kalır
        ek = {'yuru': 0.025, 'kos': -0.01}
        sonuc2, tani2 = yeniden_hedefle(k, h, zemin_ek=ek)
        for klip, s in sonuc.items():
            s2 = sonuc2[klip]
            dz = max(abs((ileri_kinematik(h, {}, {'pelvis': s2['kalca_t'][f]})[1]['pelvis'][2]
                          - ileri_kinematik(h, {}, {'pelvis': s['kalca_t'][f]})[1]['pelvis'][2]) - ek.get(klip, 0.0))
                     for f in range(0, s['kare'], 7))
            dq = max(q_aci_farki(s['temel_q'][a][f], s2['temel_q'][a][f]) for a in s['temel_q'] for f in range(0, s['kare'], 7))
            if dz > 1e-6 or dq > 1e-6:
                print(f'  zemin_ek {klip}: kalça farkı {dz:.2e} m, dönüş farkı {dq:.2e} rad')
                ok = False
        print('   zemin_ek: kalça yalnız düşeyde ve tam düzeltme kadar kayar' if ok else '   zemin_ek: KALDI')
        print('   ', json.dumps(tani['klipler'], ensure_ascii=False))
        for ad, s in sonuc.items():
            hata = dunya_dogrula(k, h, s)
            # Uzun kemiklerin yönü her karede kaynakla aynı olmalı
            yon = 0.0
            for f in range(0, s['kare'], 5):
                aq, ap = ileri_kinematik(h, {a: s['temel_q'][a][f] for a in s['temel_q']}, {'pelvis': s['kalca_t'][f]})
                ks = k.dunya(s['kaynak'], min(k.sure(s['kaynak']), f / s['fps']))
                for a, (bas, uc) in HIZALANAN.items():
                    d_h = q_dondur(aq[a], (0, 1, 0))
                    d_k = v_cikar(ks[uc][1], ks[bas][1])
                    yon = max(yon, math.degrees(q_aci_farki(q_arasi(d_h, d_k), BIRIM_Q)))
            print(f'  {ad}: {s["kare"]} kare, dünya farkı en çok {hata:.4f}°, uzun kemik yön farkı en çok {yon:.4f}°')
            ok = ok and hata < 0.01 and yon < 0.01
        # Kimlikte taban (ayak ucu) konumları kaynakla aynı olmalı (k = 1, düzeltme ≈ 0)
        if not bozma:
            s = sonuc['yuru']
            aq, ap = ileri_kinematik(h, {a: s['temel_q'][a][10] for a in s['temel_q']}, {'pelvis': s['kalca_t'][10]})
            ks = k.dunya('Walk_Loop', 10 / 30)
            for a in ('ball_l', 'hand_r', 'head'):
                p = ap[a]
                q = ks[ESLEME[a]][1]
                print(f'  {a} kare 10: hedef {[round(x, 3) for x in p]} kaynak {[round(x, 3) for x in q]}')
    print('SONUÇ:', 'geçti' if ok else 'KALDI')
    return ok


if __name__ == '__main__':
    import sys
    if len(sys.argv) >= 3 and sys.argv[1] == '--sina':
        sys.exit(0 if _sina(sys.argv[2]) else 1)
    print('kullanım: python -I blender/yeniden-hedef.py --sina <AnimationLibrary_Godot_Standard.glb | UAL1 zip>')
