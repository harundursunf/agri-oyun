# Oyun karakteri: MPFB 2 + game_engine iskeleti (53 kemik) + düşük poligonlu vekil ağ + UAL1'den yeniden
# hedeflenmiş 4 klip → GLB ve bilgi.json (MIMARI.md §8.2, Ek A.5). Yalnız GitHub Actions'ta çalışır
# (.github/workflows/karakter.yml); bu bilgisayarda Blender çalışmaz.
#
#   blender -b --python-exit-code 1 -P blender/oyun-karakter.py -- \
#     --veri araclar/veri/karakterler.json --karakterler deneme-kadin,deneme-erkek --karsilastirma evet \
#     --varlik ~/mh/sistem.zip --ual ~/anim/ual1.zip --cikti out/karakter
#
# Bir koşuda birden çok karakter üretilir (Blender ve MPFB kurulumu bir kez). Karakter girdisi
# "deneme-erkek" (kaydın proxy'si) ya da "deneme-erkek@male_generic" (proxy açıkça) biçimindedir.
#
# Adımlar (her karakter için):
#   0. Sahne temizlenir.  1. human_info: rig=game_engine, proxy, göz low-poly, diş ve dil yok, saç, kaş,
#   kirpik, giysiler; ten/göz/giysi malzemesi GAMEENGINE; subdiv 0, material_instances NEVER.
#   2. Vekil ağ gerçekten oluştu mu (yoksa HATA; MPFB yalnız uyarıyor).  3. Giysilerin hepsi giydirildi mi.
#   4. ExportService.bake_modifiers_remove_helpers(also_proxy=True): giysi altındaki gövde üçgenleri silinir.
#   5. Temel ağ silinir, parçalar ve malzemeler Türkçe adlandırılır.  6. Malzemeler: saç/kaş/kirpik MASK
#   (AlphaMapTexture.Alpha → Math ROUND → Alpha, çift yüzlü), diğerleri OPAQUE (Alpha=1, tek yüzlü).
#   6b. Paçanın içinde kalan ayakkabı yüzleri silinir: MakeHuman ayakkabılarındaki çorap parçası baldırın
#       ortasına kadar çıkıyor, dar kotun içinden görünüyordu (MakeHuman yalnız gövdeyi giysi altında siler).
#   6c. Zemin: dinlenme duruşunda bütün parçaların en altı (ayakkabı tabanı) z = 0'a gelir (iskelet nesnesi
#       kaldırılır).
#   7. Yeniden hedefleme (blender/yeniden-hedef.py, saf Python). Her klip önce kemiklerle zemine oturtulur;
#      sonra iskeletli ağ (ayakkabı, gövde, giysi) her karede değerlendirilir ve klibin en alt noktası z = 0
#      olacak biçimde kalça yeniden çözülür (ayakkabı tabanı ayak ucu kemiğinin altında kalıyordu).
#   8. Anahtarlar Blender 5 channelbag API'siyle yazılır; Blender'ın kendi değerlendirmesiyle karşılaştırılır;
#      ağın en alt noktası her klipte 0 ± 5 mm değilse HATA.  9. Eylemler NLA'ya konur.
#   10. GLB dışa aktarılır (ACTIONS, tek iskelet, zorla örnekleme, köşe başına 4 etki).
#   11. GLB geri okunur, bilgi.json yazılır; 53 eklem ve 4 klip yoksa HATA. sikistir.ts için doku düzeltmeleri
#       (doku_temizle, deriye_isle, doku_rengi) karakterler.json'dan bilgi.json'a geçer.
import bpy, bmesh, sys, os, json, time, math, re, importlib, importlib.util, zipfile, copy
from collections import Counter
import numpy as np

BURASI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BURASI)
import mh  # noqa: E402

_spec = importlib.util.spec_from_file_location('yeniden_hedef', os.path.join(BURASI, 'yeniden-hedef.py'))
yh = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(yh)

arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def sec(ad, varsayilan=''):
    return arg[arg.index(f'--{ad}') + 1] if f'--{ad}' in arg else varsayilan

VERI = os.path.abspath(sec('veri', 'araclar/veri/karakterler.json'))
KARAKTERLER = [x.strip() for x in sec('karakterler', 'deneme-kadin,deneme-erkek').split(',') if x.strip()]
KARSILASTIRMA = sec('karsilastirma', 'hayir') == 'evet'
VARLIK = os.path.expanduser(sec('varlik', ''))
UAL = os.path.expanduser(sec('ual', ''))
CIKTI = os.path.abspath(sec('cikti', 'out/karakter'))
os.makedirs(CIKTI, exist_ok=True)
t0 = time.time()
def yaz(*a): print('[karakter]', *a, flush=True)

with open(VERI, encoding='utf-8') as f:
    TANIM = json.load(f)
ORTAK = TANIM['ortak']

# ───────────── işler: (karakter kimliği, proxy) ─────────────
isler = []
for k in KARAKTERLER:
    kid, _, proxy = k.partition('@')
    if kid not in TANIM['karakterler']:
        raise RuntimeError(f'karakterler.json içinde yok: {kid}')
    kayit = TANIM['karakterler'][kid]
    isler.append((kid, proxy or kayit['proxy']))
    if KARSILASTIRMA and not proxy and kayit.get('karsilastirma_proxy'):
        isler.append((kid, kayit['karsilastirma_proxy']))
yaz('işler:', isler)

# ───────────── kaynak animasyon (UAL1, CC0) ─────────────
UAL_ICI = 'Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb'
ual_glb = os.path.join(CIKTI, '_ual1.glb')
with zipfile.ZipFile(UAL) as z:
    with open(ual_glb, 'wb') as f:
        f.write(z.read(UAL_ICI))
KAYNAK = yh.Kaynak(ual_glb)
os.remove(ual_glb)
yaz('UAL1:', len(KAYNAK.animasyonlar), 'klip')

# ───────────── MPFB ─────────────
mh.hazirla(VARLIK)
OS = mh.servis(('objectservice', 'ObjectService'))
ES = mh.servis(('exportservice', 'ExportService'))
AS = mh.servis(('assetservice', 'AssetService'))
GOP = importlib.import_module(mh.PAKET + '.entities.objectproperties').GeneralObjectProperties
MPFB_VERI = os.path.join(os.path.dirname(importlib.import_module(mh.PAKET).__file__), 'data')
with open(os.path.join(MPFB_VERI, 'poses', 'game_engine_fk', 't-pose.json'), encoding='utf-8') as f:
    TPOZ = json.load(f)
for alt in ('proxymeshes', 'hair', 'clothes', 'skins'):
    yaz(f'{alt} ({len(mh.VARLIKLAR[alt])}):', ' '.join(mh.VARLIKLAR[alt]))

sc = bpy.context.scene
sc.render.fps = int(ORTAK.get('fps', 30))
sc.render.fps_base = 1.0


def sahne_temizle():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for koleksiyon in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images, bpy.data.actions):
        for x in list(koleksiyon):
            try:
                koleksiyon.remove(x)
            except Exception as e:  # kullanıcısı kalan veri
                yaz('silinemedi', x.name, e)


def ucgen(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def secili_yap(nesneler, etkin):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in nesneler:
        o.select_set(True)
    bpy.context.view_layer.objects.active = etkin


# ───────────── 1–3: insanı kur ─────────────
def insan_kur(kid, proxy, ad):
    k = TANIM['karakterler'][kid]
    hi = mh.HS._create_default_human_info_dict()
    hi['phenotype'] = copy.deepcopy(k['fenotip'])
    hi['rig'] = ORTAK['iskelet']
    hi['proxy'] = mh.bul_kesin('proxymeshes', proxy)
    hi['eyes'] = mh.bul_kesin('eyes', ORTAK['goz'])
    hi['eyebrows'] = mh.bul_kesin('eyebrows', k['kas'])
    hi['eyelashes'] = mh.bul_kesin('eyelashes', k['kirpik'])
    hi['teeth'] = ''
    hi['tongue'] = ''
    hi['hair'] = mh.bul_kesin('hair', k['sac'])
    hi['clothes'] = [mh.bul_kesin('clothes', g['varlik']) for g in k['giysiler']]
    hi['skin_mhmat'] = mh.bul_kesin('skins', k['ten'])
    hi['skin_material_type'] = ORTAK['malzeme_tipi']
    hi['eyes_material_type'] = ORTAK['malzeme_tipi']
    hi['clothes_material_type'] = ORTAK['malzeme_tipi']
    hi['name'] = ad
    # Göz rengi: low-poly gözün kendi malzemesi yerine paketteki başka bir göz malzemesi (MPFB alternative_materials,
    # anahtar mhclo uuid'si). Bulunamazsa üretim durur.
    if ORTAK.get('goz_malzemesi'):
        goz_yolu = AS.find_asset_absolute_path(hi['eyes'], 'eyes')
        with open(goz_yolu, encoding='utf-8') as f:
            uuid = next((s.split()[1] for s in f if s.startswith('uuid ')), None)
        malzeme = ORTAK['goz_malzemesi'] + '.mhmat'
        if not uuid or not AS.find_asset_absolute_path(malzeme, 'eyes'):
            raise RuntimeError(f'göz malzemesi atanamadı: uuid={uuid}, {malzeme}')
        hi['alternative_materials'] = {uuid: malzeme}
    ayar = mh.HS.get_default_deserialization_settings()
    ayar.update(subdiv_levels=int(ORTAK.get('alt_bolum', 0)), material_instances='NEVER', load_clothes=True)
    yaz('kuruluyor', ad, json.dumps({x: hi[x] for x in ('rig', 'proxy', 'eyes', 'eyebrows', 'eyelashes', 'hair', 'clothes', 'skin_mhmat')}))
    govde = mh.HS.deserialize_from_dict(hi, ayar)
    rig = govde.parent if govde.parent and govde.parent.type == 'ARMATURE' else None
    if rig is None:
        raise RuntimeError(f'{ad}: iskelet oluşmadı')
    vekil = OS.find_object_of_type_amongst_nearest_relatives(govde, 'Proxymeshes')
    if vekil is None:
        raise RuntimeError(f'{ad}: vekil ağ ({proxy}) oluşmadı; MPFB yalnız uyarıp tam gövdeyle devam ediyordu')
    if len(rig.data.bones) != 53:
        raise RuntimeError(f'{ad}: iskelette {len(rig.data.bones)} kemik var, 53 bekleniyordu')
    return govde, rig, vekil, hi


def kaynak_adi(o):
    try:
        return str(GOP.get_value('asset_source', entity_reference=o) or '')
    except Exception:
        return ''


# ───────────── 6: malzeme ─────────────
def bsdf(m):
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None


def soket_ayarla(p, ad, deger):
    if ad in p.inputs:
        try:
            p.inputs[ad].default_value = deger
        except Exception as e:
            yaz('soket ayarlanamadı', ad, e)


def malzeme_duzelt(o, parca, maske):
    for slot in o.material_slots:
        m = slot.material
        p = bsdf(m)
        if p is None:
            raise RuntimeError(f'{o.name}: Principled BSDF yok ({m.name if m else None})')
        nt = m.node_tree
        alfa = p.inputs['Alpha']
        for l in list(alfa.links):
            nt.links.remove(l)
        doku = nt.nodes.get('AlphaMapTexture') or nt.nodes.get('DiffuseTexture')
        if maske:
            if doku is None or doku.image is None:
                raise RuntimeError(f'{o.name}: MASK için alfa dokusu yok')
            yuvarla = nt.nodes.new('ShaderNodeMath')
            yuvarla.operation = 'ROUND'
            nt.links.new(doku.outputs['Alpha'], yuvarla.inputs[0])
            nt.links.new(yuvarla.outputs[0], alfa)
            m.use_backface_culling = False
        else:
            alfa.default_value = 1.0
            ad = nt.nodes.get('AlphaMapTexture')
            if ad is not None:
                nt.nodes.remove(ad)
            m.use_backface_culling = True
        for ozellik, deger in (('surface_render_method', 'DITHERED'), ('blend_method', 'CLIP' if maske else 'OPAQUE')):
            try:
                setattr(m, ozellik, deger)
            except Exception:
                pass
        soket_ayarla(p, 'Metallic', 0.0)
        soket_ayarla(p, 'Roughness', float(ORTAK['puruzluluk'].get(parca, 0.7)))
        soket_ayarla(p, 'IOR', 1.5)
        soket_ayarla(p, 'Specular IOR Level', 0.5)
        soket_ayarla(p, 'Specular Tint', (1.0, 1.0, 1.0, 1.0))
        for s in ('Coat Weight', 'Sheen Weight', 'Subsurface Weight', 'Transmission Weight', 'Emission Strength'):
            soket_ayarla(p, s, 0.0)
        m.name = parca


# ───────────── 6b: paça içindeki ayakkabı ─────────────
def paca_alti_ayakkabi_sil(ayakkabi, giysi, pay):
    """Pantolon paçasının üstünde (içinde) kalan ayakkabı yüzlerini siler; dinlenme duruşunda, dünya uzayında.

    Paça: giysinin sınır kenarlarından (tek yüze ait kenar) ayakkabının üst ucunun en çok 15 cm üstündeki köşeler;
    her bacak (x işareti) ayrı. Bacak ekseni çevresinde 48 açı diliminde paçanın en alçak noktası bulunur; bir
    ayakkabı köşesi kendi açısındaki paça yüksekliğinin `pay` metre üstündeyse örtülüdür. Bütün köşeleri örtülü
    yüzler silinir (paçanın hemen üstündeki dar bant kalır: kot paçası kalkınca boşluk görünmesin)."""
    Mg, Ma = giysi.matrix_world, ayakkabi.matrix_world
    gk = [Mg @ v.co for v in giysi.data.vertices]
    kenar = Counter(k for p in giysi.data.polygons for k in p.edge_keys)
    sinir = {i for k, s in kenar.items() if s == 1 for i in k}
    ak = [Ma @ v.co for v in ayakkabi.data.vertices]
    ortulu = [False] * len(ak)
    N = 48
    rapor = {}
    for taraf, ad in ((1, 'x+'), (-1, 'x-')):
        av = [i for i, p in enumerate(ak) if p.x * taraf > 0]
        if not av:
            continue
        ust = max(ak[i].z for i in av)
        halka = [gk[i] for i in sinir if gk[i].x * taraf > 0 and gk[i].z < ust + 0.15]
        if len(halka) < 8:
            rapor[ad] = {'paca': None}
            continue
        cx = sum(p.x for p in halka) / len(halka)
        cy = sum(p.y for p in halka) / len(halka)
        dilim_no = lambda p: int((math.atan2(p.y - cy, p.x - cx) + math.pi) / (2 * math.pi) * N) % N
        dilim = [None] * N
        for p in halka:
            k = dilim_no(p)
            dilim[k] = p.z if dilim[k] is None else min(dilim[k], p.z)
        dolu = [k for k in range(N) if dilim[k] is not None]
        for k in range(N):
            if dilim[k] is None:
                dilim[k] = dilim[min(dolu, key=lambda j: min(abs(j - k), N - abs(j - k)))]
        say = 0
        for i in av:
            if ak[i].z > dilim[dilim_no(ak[i])] + pay:
                ortulu[i] = True
                say += 1
        rapor[ad] = {'paca_z_m': [round(min(dilim), 4), round(max(dilim), 4)], 'ayakkabi_ust_z_m': round(ust, 4), 'ortulu_kose': say}
    bm = bmesh.new()
    bm.from_mesh(ayakkabi.data)
    bm.verts.ensure_lookup_table()
    once = len(bm.faces)
    sil = [f for f in bm.faces if all(ortulu[v.index] for v in f.verts)]
    if sil:
        bmesh.ops.delete(bm, geom=sil, context='FACES_ONLY')
        bos = [v for v in bm.verts if not v.link_faces]
        if bos:
            bmesh.ops.delete(bm, geom=bos, context='VERTS')
        bm.to_mesh(ayakkabi.data)
        ayakkabi.data.update()
    bm.free()
    rapor['silinen_yuz'] = len(sil)
    rapor['yuz'] = [once, once - len(sil)]
    return rapor


# ───────────── 6c, 7: zemin ─────────────
def z_araligi(nesneler):
    """Değerlendirilmiş (iskeletle deforme) ağların dünya uzayındaki en alt ve en üst z'si."""
    dg = bpy.context.evaluated_depsgraph_get()
    en, ust = float('inf'), float('-inf')
    for o in nesneler:
        oe = o.evaluated_get(dg)
        me = oe.to_mesh()
        n = len(me.vertices)
        if n:
            co = np.empty(n * 3, dtype=np.float64)
            me.vertices.foreach_get('co', co)
            M = np.array(oe.matrix_world)
            z = co.reshape(n, 3) @ M[2, :3] + M[2, 3]
            en, ust = min(en, float(z.min())), max(ust, float(z.max()))
        oe.to_mesh_clear()
    return en, ust


def en_alt_z(nesneler):
    return z_araligi(nesneler)[0]


def klip_tabani(rig, eylem, yuva, n, nesneler):
    """Eylemin bütün karelerinde ağın en alt noktası: (en alt z, kare)."""
    eylem_ata(rig, eylem, yuva)
    en, kare = float('inf'), 0
    for f in range(n):
        sc.frame_set(f)
        z = en_alt_z(nesneler)
        if z < en:
            en, kare = z, f
    rig.animation_data.action = None
    sc.frame_set(0)
    return en, kare


# ───────────── 7–9: animasyon ─────────────
def hedef_iskelet(rig):
    M = rig.matrix_world
    olcek = M.to_scale()
    if max(abs(s - 1.0) for s in olcek) > 1e-4:
        raise RuntimeError(f'iskelet nesnesinin ölçeği 1 değil: {tuple(olcek)}')
    nq = M.to_quaternion()
    nt = M.to_translation()
    sira = []
    def gez(b):
        sira.append(b)
        for c in b.children:
            gez(c)
    for b in rig.data.bones:
        if b.parent is None:
            gez(b)
    tpoz = TPOZ.get('bone_rotations', {})
    kemikler = []
    for b in sira:
        q = b.matrix_local.to_quaternion()
        h = b.matrix_local.to_translation()
        e = tpoz.get(b.name)
        kemikler.append({'ad': b.name, 'ust': b.parent.name if b.parent else None,
                         'din_q': (q.w, q.x, q.y, q.z), 'din_bas': (h.x, h.y, h.z),
                         'tpoz_q': yh.q_euler_xyz(e) if e else yh.BIRIM_Q})
    return {'kemikler': kemikler, 'nesne_q': (nq.w, nq.x, nq.y, nq.z), 'nesne_t': (nt.x, nt.y, nt.z)}


def eylem_yaz(rig, ad, sonuc):
    from bpy_extras import anim_utils
    eylem = bpy.data.actions.new(ad)
    eylem.use_fake_user = True
    try:
        yuva = eylem.slots.new(id_type='OBJECT', name=rig.name)
    except TypeError:
        yuva = eylem.slots.new('OBJECT', rig.name)
    torba = anim_utils.action_ensure_channelbag_for_slot(eylem, yuva)
    n = sonuc['kare']
    kareler = [float(f) for f in range(n)]

    def egri(yol, i, degerler, grup):
        fc = torba.fcurves.new(yol, index=i)
        try:
            fc.group = grup
        except Exception:
            pass
        fc.keyframe_points.add(n)
        co = [0.0] * (2 * n)
        co[0::2] = kareler
        co[1::2] = degerler
        fc.keyframe_points.foreach_set('co', co)
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
        fc.update()

    for kemik, qler in sonuc['temel_q'].items():
        grup = torba.groups.new(kemik)
        yol = f'pose.bones["{kemik}"].rotation_quaternion'
        for i in range(4):
            egri(yol, i, [q[i] for q in qler], grup)
    kk = sonuc['kalca_kemigi']
    grup = next((g for g in torba.groups if g.name == kk), None) or torba.groups.new(kk)
    for i in range(3):
        egri(f'pose.bones["{kk}"].location', i, [t[i] for t in sonuc['kalca_t']], grup)
    return eylem, yuva


def eylem_ata(rig, eylem, yuva):
    ad = rig.animation_data or rig.animation_data_create()
    ad.action = eylem
    try:
        if ad.action_slot is None or ad.action_slot != yuva:
            ad.action_slot = yuva
    except Exception as e:
        yaz('action_slot atanamadı', e)


def blender_ile_karsilastir(rig, hedef, sonuc, eylem, yuva):
    """Yazılan eylemi Blender değerlendirir; sonuç bizim ileri kinematiğimizle karşılaştırılır."""
    eylem_ata(rig, eylem, yuva)
    n = sonuc['kare']
    en_aci, en_konum = 0.0, 0.0
    for f in sorted({0, n // 3, (2 * n) // 3, n - 1}):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        temel = {a: sonuc['temel_q'][a][f] for a in sonuc['temel_q']}
        aq, ap = yh.ileri_kinematik(hedef, temel, {sonuc['kalca_kemigi']: sonuc['kalca_t'][f]})
        for pb in rig.pose.bones:
            q = pb.matrix.to_quaternion()
            en_aci = max(en_aci, math.degrees(yh.q_aci_farki((q.w, q.x, q.y, q.z), aq[pb.name])))
            h = pb.head
            en_konum = max(en_konum, yh.v_uzunluk(yh.v_cikar((h.x, h.y, h.z), ap[pb.name])))
    rig.animation_data.action = None
    sc.frame_set(0)
    return en_aci, en_konum


# ───────────── 10: dışa aktarma ─────────────
def disa_aktar(yol, nesneler, rig):
    secili_yap(nesneler + [rig], rig)
    kw = dict(filepath=yol, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
              export_skins=True, export_influence_nb=4, export_all_influences=False, export_def_bones=False,
              export_animations=True, export_animation_mode='ACTIONS', export_anim_single_armature=True,
              export_force_sampling=True, export_frame_step=1, export_reset_pose_bones=True,
              export_rest_position_armature=True, export_anim_slide_to_zero=False, export_optimize_animation_size=False,
              export_morph=False, export_meshopt_compression_enable=False, export_draco_mesh_compression_enable=False,
              export_image_format='AUTO', export_materials='EXPORT', export_cameras=False, export_lights=False,
              export_extras=False, export_tangents=False)
    for _ in range(len(kw)):
        try:
            bpy.ops.export_scene.gltf(**kw)
            return
        except TypeError as e:
            bilinmeyen = re.findall(r'"(\w+)"', str(e))
            dus = [b for b in bilinmeyen if b in kw and b not in ('filepath', 'export_format')]
            if not dus:
                raise
            yaz('glTF ayarı yok, çıkarıldı:', dus)
            for b in dus:
                kw.pop(b)


def glb_ozet(yol):
    js, _ = yh.glb_oku(yol)
    skins = js.get('skins', [])
    mats = js.get('materials', [])
    parcalar = []
    for d in js.get('nodes', []):
        if 'mesh' not in d:
            continue
        me = js['meshes'][d['mesh']]
        for pr in me['primitives']:
            say = js['accessors'][pr['indices']]['count'] // 3 if 'indices' in pr else js['accessors'][pr['attributes']['POSITION']]['count'] // 3
            m = mats[pr['material']] if 'material' in pr else {}
            parcalar.append({'ad': d.get('name'), 'ucgen': say, 'malzeme': m.get('name'),
                             'alfa': m.get('alphaMode', 'OPAQUE'), 'cift_yuzlu': bool(m.get('doubleSided', False))})
    anims = [{'ad': a.get('name'), 'kanal': len(a.get('channels', []))} for a in js.get('animations', [])]
    return {'eklem': len(skins[0]['joints']) if skins else 0, 'deri': len(skins), 'parcalar': parcalar, 'animasyonlar': anims}


def oyun_hizlari(tani):
    """MIMARI.md §6.7 oyun hızlarında timeScale = hız / adım hızı (ayak kaymasın diye). Bilgi amaçlı."""
    hizlar = ORTAK.get('oyun_hizlari', {})
    o = {'not': hizlar.get('not', '')}
    for klip, v in tani['klipler'].items():
        if klip == 'bekle' or klip not in hizlar:
            continue
        adim = v['adim_hizi_m_sn']
        o[klip] = {'oyun_m_sn': hizlar[klip], 'adim_hizi_m_sn': adim, 'timeScale': round(hizlar[klip] / adim, 3) if adim > 0 else None}
    return o


def doku_duzeltmeleri(kayit):
    """sikistir.ts'in uygulayacağı doku düzeltmeleri (araclar/model/deri.ts): logo yamaları, deriye işleme, tek renk."""
    temizle = ORTAK.get('doku_temizle', {}).get('dokular', {})
    deri = {}
    for parca, ayar in ORTAK.get('deriye_isle', {}).get('parcalar', {}).items():
        a = {k: v for k, v in ayar.items() if k != 'not'}
        if parca == 'kaslar' and kayit.get('kas_rengi'):
            a['renk'] = kayit['kas_rengi']
        deri[parca] = a
    renk = {k: v for k, v in (('kaslar', kayit.get('kas_rengi')), ('kirpikler', ORTAK['alfa'].get('kirpik_rengi')))
            if v and not deri.get(k, {}).get('parcayi_sil')}
    return {'doku_temizle': temizle, 'deriye_isle': deri, 'doku_rengi': renk}


# ───────────── ana döngü ─────────────
URETIM = {'blender': bpy.app.version_string, 'mpfb': '2.0.18',
          'is_akisi': os.environ.get('GITHUB_RUN_ID'), 'commit': os.environ.get('GITHUB_SHA'),
          'tarih': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
ozet = []
for kid, proxy in isler:
    t1 = time.time()
    kayit = TANIM['karakterler'][kid]
    ad = f'oyuncu-{proxy}'
    sahne_temizle()
    govde, rig, vekil, hi = insan_kur(kid, proxy, kid)
    nesneler = mh.parcalar(rig, govde)
    yaz('parçalar:', [(o.name, kaynak_adi(o)) for o in nesneler])
    # 3. giysiler
    adlar = ' '.join(f'{o.name} {kaynak_adi(o)}' for o in nesneler)
    for g in kayit['giysiler']:
        if g['varlik'] not in adlar:
            raise RuntimeError(f'{ad}: {g["varlik"]} giydirilemedi ({adlar})')
    vekil_ucgen_once = ucgen(vekil)
    # 4. pişirme: maskeler uygulanır, yardımcılar silinir
    try:
        ES.bake_modifiers_remove_helpers(govde, bake_masks=True, bake_subdiv=False, remove_helpers=True, also_proxy=True)
    except Exception as e:
        yaz('bake_modifiers_remove_helpers hata verdi, vekil maskeleri elle uygulanıyor:', repr(e))
    kalan = [m for m in vekil.modifiers if m.type == 'MASK']
    for m in kalan:
        secili_yap([vekil], vekil)
        with bpy.context.temp_override(object=vekil, active_object=vekil, selected_objects=[vekil], selected_editable_objects=[vekil]):
            bpy.ops.object.modifier_apply(modifier=m.name)
    if any(m.type == 'MASK' for m in vekil.modifiers):
        raise RuntimeError(f'{ad}: vekil ağda uygulanmamış maske kaldı')
    yaz('vekil üçgen:', vekil_ucgen_once, '→', ucgen(vekil))
    # 5. temel ağ silinir; parçalar adlandırılır
    nesneler = [o for o in mh.parcalar(rig, govde) if o != govde]
    bpy.data.objects.remove(govde, do_unlink=True)
    rig.name = 'iskelet'
    rig.data.name = 'iskelet'
    parca_adi = {}
    for o in nesneler:
        k = kaynak_adi(o).lower() + ' ' + o.name.lower()
        if o == vekil:
            p = 'govde'
        elif kayit['sac'] in k:
            p = 'sac'
        elif kayit['kas'] in k:
            p = 'kaslar'
        elif kayit['kirpik'] in k:
            p = 'kirpikler'
        elif ORTAK['goz'] in k:
            p = 'gozler'
        else:
            p = next((g['parca'] for g in kayit['giysiler'] if g['varlik'] in k), None)
        if p is None:
            raise RuntimeError(f'{ad}: tanınmayan parça {o.name} ({kaynak_adi(o)})')
        if p in parca_adi.values():
            raise RuntimeError(f'{ad}: iki parça aynı adı aldı: {p}')
        parca_adi[o] = p
    for o, p in parca_adi.items():
        o.name = p
        o.data.name = p
        for mod in o.modifiers:
            if mod.type not in ('ARMATURE',):
                yaz('uyarı: beklenmeyen değiştirici', p, mod.type, mod.name)
        malzeme_duzelt(o, p, p in ORTAK['alfa']['maske'])
        yaz(f'{ad} {p} dokuları:', [n.image.name for s_ in o.material_slots if s_.material for n in s_.material.node_tree.nodes
                                    if n.type == 'TEX_IMAGE' and n.image])
    # 6b. paça içindeki ayakkabı
    parca = {p: o for o, p in parca_adi.items()}
    paca = None
    if 'ayakkabi' in parca and 'giysi' in parca:
        paca = paca_alti_ayakkabi_sil(parca['ayakkabi'], parca['giysi'], float(ORTAK.get('paca_payi_m', 0.012)))
        yaz(f'{ad} paça:', json.dumps(paca, ensure_ascii=False))
    # 6c. zemin: dinlenme duruşunda en alt nokta z = 0
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    z0 = en_alt_z(list(parca_adi))
    rig.location.z -= z0
    bpy.context.view_layer.update()
    yaz(f'{ad} dinlenme tabanı {z0 * 1000:.1f} mm → {en_alt_z(list(parca_adi)) * 1000:.1f} mm (iskelet {-z0 * 1000:.1f} mm kaldırıldı)')
    rig.data.pose_position = 'POSE'
    bpy.context.view_layer.update()
    taban_parcalari = [parca[p] for p in ('ayakkabi', 'govde', 'giysi') if p in parca]
    if ORTAK.get('goz_malzemesi'):
        goz = next(o for o, p in parca_adi.items() if p == 'gozler')
        resimler = [n.image.name for s_ in goz.material_slots for n in s_.material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
        yaz('göz dokuları:', resimler)
        if not any(ORTAK['goz_malzemesi'] in r for r in resimler):
            raise RuntimeError(f'{ad}: göz malzemesi {ORTAK["goz_malzemesi"]} uygulanmadı ({resimler})')
    # 7–9. animasyon
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()
    hedef = hedef_iskelet(rig)
    sonuclar, tani = yh.yeniden_hedefle(KAYNAK, hedef, ORTAK['klipler'], fps=float(sc.render.fps), tpoz_klibi=ORTAK['tpoz_klibi'])
    # 7. ağ tabanı: kemikle oturtulan klipte ayakkabının en alt noktası ölçülür, fark kalçaya eklenip yeniden çözülür
    zemin_ek = {}
    for klip, s in sonuclar.items():
        eylem, yuva = eylem_yaz(rig, f'_olcum_{klip}', s)
        alt, kare = klip_tabani(rig, eylem, yuva, s['kare'], taban_parcalari)
        bpy.data.actions.remove(eylem)
        zemin_ek[klip] = -alt
        yaz(f'{ad} {klip}: kemikle oturtulmuş klipte ağın en altı {alt * 1000:.1f} mm (kare {kare})')
    sonuclar, tani = yh.yeniden_hedefle(KAYNAK, hedef, ORTAK['klipler'], fps=float(sc.render.fps), tpoz_klibi=ORTAK['tpoz_klibi'],
                                        zemin_ek=zemin_ek)
    tani['ic_tutarlilik_derece'] = {}
    tani['blender_farki'] = {}
    tani['ag_tabani'] = {}
    for klip, s in sonuclar.items():
        tani['ic_tutarlilik_derece'][klip] = round(yh.dunya_dogrula(KAYNAK, hedef, s, tpoz_klibi=ORTAK['tpoz_klibi']), 4)
        eylem, yuva = eylem_yaz(rig, klip, s)
        aci, konum = blender_ile_karsilastir(rig, hedef, s, eylem, yuva)
        tani['blender_farki'][klip] = {'aci_derece': round(aci, 4), 'konum_m': round(konum, 5)}
        alt, kare = klip_tabani(rig, eylem, yuva, s['kare'], taban_parcalari)
        tani['ag_tabani'][klip] = {'en_alt_m': round(alt, 4), 'kare': kare, 'ek_duzeltme_m': round(zemin_ek[klip], 4)}
        yaz(f'{ad} {klip}: {s["kare"]} kare, iç tutarlılık {tani["ic_tutarlilik_derece"][klip]}°, Blender farkı {aci:.4f}° / {konum * 1000:.2f} mm, '
            f'ağın en altı {alt * 1000:.1f} mm (kare {kare})')
        if aci > 1.0 or konum > 0.01:
            raise RuntimeError(f'{ad} {klip}: Blender değerlendirmesi yeniden hedeflemeyle uyuşmuyor ({aci:.3f}°, {konum:.4f} m)')
        if abs(alt) > 0.005:
            raise RuntimeError(f'{ad} {klip}: ayakkabı tabanı zeminde değil ({alt * 1000:.1f} mm)')
        iz = rig.animation_data.nla_tracks.new()
        iz.name = klip
        serit = iz.strips.new(klip, 0, eylem)
        try:
            serit.action_slot = yuva
        except Exception:
            pass
    rig.animation_data.action = None
    for a in list(bpy.data.actions):
        if a.name not in sonuclar:
            bpy.data.actions.remove(a)
    sc.frame_set(0)
    bpy.context.view_layer.update()
    # boy: dinlenme duruşunda bütün parçaların en altı ve en üstü
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    zmin, zmax = z_araligi(list(parca_adi))
    rig.data.pose_position = 'POSE'
    bpy.context.view_layer.update()
    # 10. dışa aktarma
    glb = os.path.join(CIKTI, f'{ad}.glb')
    disa_aktar(glb, list(parca_adi), rig)
    gz = glb_ozet(glb)
    yaz(ad, 'GLB', f'{os.path.getsize(glb) / 1e6:.1f} MB', json.dumps(gz, ensure_ascii=False))
    anim_adlari = sorted(a['ad'] for a in gz['animasyonlar'])
    if gz['eklem'] != 53:
        raise RuntimeError(f'{ad}: GLB derisinde {gz["eklem"]} eklem var, 53 bekleniyordu')
    if anim_adlari != sorted(ORTAK['klipler']):
        raise RuntimeError(f'{ad}: GLB klipleri {anim_adlari}, beklenen {sorted(ORTAK["klipler"])}')
    # 11. bilgi.json
    bilgi = {
        'ad': ad, 'karakter': kid, 'karakter_adi': kayit['ad'], 'proxy': proxy,
        'uretim': URETIM,
        'boy_m': round(zmax - zmin, 3),
        'taban_z_m': round(zmin, 4),
        'kemikler': [{'ad': k['ad'], 'ust': k['ust']} for k in hedef['kemikler']],
        'parcalar': [{'ad': p, 'ucgen': ucgen(o), 'malzeme': p, 'alfa': 'MASK' if p in ORTAK['alfa']['maske'] else 'OPAQUE'}
                     for o, p in parca_adi.items()],
        'alfa_kipleri': {p['malzeme']: p['alfa'] for p in gz['parcalar']},
        'klipler': [{'ad': k, 'kaynak': s['kaynak'], 'kare': s['kare'], 'fps': s['fps'], 'sure_s': round(s['sure_s'], 4)}
                    for k, s in sonuclar.items()],
        'adim_hizi_m_sn': {k: v['adim_hizi_m_sn'] for k, v in tani['klipler'].items() if k != 'bekle'},
        'yeniden_hedef': tani,
        'glb': gz,
        'varliklar': {'ten': hi['skin_mhmat'], 'sac': hi['hair'], 'kas': hi['eyebrows'], 'kirpik': hi['eyelashes'],
                      'goz': hi['eyes'], 'giysiler': hi['clothes'], 'proxy': hi['proxy'], 'iskelet': hi['rig'],
                      'fenotip': kayit['fenotip']},
        'lisans': [
            {'id': 'makehuman', 'metin': 'MakeHuman sistem varlıkları (CC0)', 'not': 'Ten, saç, kaş, kirpik, göz, giysi ve vekil ağ; MPFB 2.0.18 verisi (temel ağ, iskelet, ağırlıklar) CC0.'},
            {'id': 'quaternius-ual', 'metin': 'Quaternius UAL1 ve UAL2 (CC0)', 'not': 'Klipler: ' + ', '.join(f'{k} ← {v}' for k, v in ORTAK['klipler'].items())},
        ],
        'alfa_esigi': {p: ORTAK['alfa']['esik'].get(p, 0.5) for p in ORTAK['alfa']['maske']},
        'zemin': {'iskelet_kaldirma_m': round(-z0, 4), 'not': 'Dinlenme duruşunda en alt nokta (ayakkabı tabanı) z = 0; her klipte ağın en alt noktası yeniden_hedef.ag_tabani.'},
        'paca': paca,
        'oyun_hizlari': oyun_hizlari(tani),
        **doku_duzeltmeleri(kayit),
    }
    with open(os.path.join(CIKTI, f'{ad}.bilgi.json'), 'w', encoding='utf-8') as f:
        json.dump(bilgi, f, indent=1, ensure_ascii=False)
    ozet.append({'ad': ad, 'sure_s': round(time.time() - t1, 1), 'ucgen': sum(p['ucgen'] for p in gz['parcalar']), 'boy_m': bilgi['boy_m'],
                 'adim_hizi_m_sn': bilgi['adim_hizi_m_sn']})
    yaz(f'{ad} bitti: {time.time() - t1:.0f} sn')

with open(os.path.join(CIKTI, 'ozet.json'), 'w', encoding='utf-8') as f:
    json.dump({'uretim': URETIM, 'karakterler': ozet, 'sure_s': round(time.time() - t0, 1)}, f, indent=1, ensure_ascii=False)
yaz(f'bitti: {time.time() - t0:.0f} sn', json.dumps(ozet, ensure_ascii=False))
