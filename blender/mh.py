# MakeHuman (MPFB 2) ortak araçları: sistem varlıklarını aç, eklentiyi etkinleştir, varlık bul, parçaları listele.
#
# Kaynak: KürtçeReels deposundaki blender/mh.py'nin hazirla, bul ve parcalar fonksiyonlarının kopyası
# (MIMARI.md §8.2). KürtçeReels'e dokunulmaz; değişiklikler yalnız bu kopyada yapılır:
#   - Vekil ağlar (proxymeshes) listeye eklendi. KürtçeReels insan.py onları '.mhclo' uzantısıyla arıyordu;
#     dosyalar '.proxy' uzantılı (MPFB 2.0.18, sistem varlıkları), bu yüzden liste boş kalıyordu.
#   - Varlık bulunamazsa sessizce boş dönmek yerine hata verilir (bul_kesin).
#   - Sistem paketi açılırken yol, paket kökünün dışına çıkan üyelere karşı denetlenir.
import bpy, os, zipfile, shutil, importlib

PAKET = 'bl_ext.user_default.mpfb'
HS = None
VARLIKLAR = {}
def yaz(*a): print('[mh]', *a, flush=True)


def _guvenli_ac(zip_yolu, hedef):
    """Zip'i hedefe açar; '..' ya da mutlak yollu üyeleri reddeder (indirilen veri güvenilmez)."""
    kok = os.path.realpath(hedef)
    with zipfile.ZipFile(zip_yolu) as z:
        for ad in z.namelist():
            yol = os.path.realpath(os.path.join(kok, ad))
            if yol != kok and not yol.startswith(kok + os.sep):
                raise RuntimeError(f'zip üyesi kökün dışına çıkıyor: {ad}')
        z.extractall(kok)


def hazirla(varlik_zip=''):
    """CC0 sistem varlıklarını MPFB kullanıcı klasörüne açar, eklentiyi etkinleştirir, varlık listesini çıkarır."""
    global HS
    ev = bpy.utils.extension_path_user(PAKET, create=True)
    veri = os.path.join(ev, 'data')
    if varlik_zip and not os.path.isdir(os.path.join(veri, 'skins')):
        gecici = os.path.join(os.path.dirname(varlik_zip), '_acik')
        if not os.path.isdir(gecici):
            _guvenli_ac(varlik_zip, gecici)
        kok = next((d for d, alt, _ in os.walk(gecici) if 'skins' in alt and 'clothes' in alt), None)
        if not kok:
            raise RuntimeError(f'sistem paketinde skins/clothes bulunamadı: {os.listdir(gecici)}')
        os.makedirs(veri, exist_ok=True)
        for ad in os.listdir(kok):
            k, h = os.path.join(kok, ad), os.path.join(veri, ad)
            if os.path.isdir(k): shutil.copytree(k, h, dirs_exist_ok=True)
            else: shutil.copy2(k, h)
    bpy.ops.preferences.addon_enable(module=PAKET)
    HS = importlib.import_module(PAKET + '.services.humanservice').HumanService
    mpfb_veri = os.path.join(os.path.dirname(importlib.import_module(PAKET).__file__), 'data')
    for alt, uz in [('skins', '.mhmat'), ('eyes', '.mhclo'), ('eyebrows', '.mhclo'), ('eyelashes', '.mhclo'), ('teeth', '.mhclo'),
                    ('tongue', '.mhclo'), ('hair', '.mhclo'), ('clothes', '.mhclo'), ('proxymeshes', '.proxy')]:
        s = set()
        for kok in (veri, mpfb_veri):
            for d, _, fs in os.walk(os.path.join(kok, alt)): s.update(f for f in fs if f.endswith(uz))
        VARLIKLAR[alt] = sorted(s)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    return veri


def servis(ad):
    """MPFB servis sınıfı: servis('objectservice', 'ObjectService')."""
    modul, sinif = ad
    return getattr(importlib.import_module(f'{PAKET}.services.{modul}'), sinif)


def bul(alt, tercih):
    """Önce tam ad, sonra ad başı, en son içerme (male_ ≠ female_)."""
    l = VARLIKLAR[alt]
    for t in tercih:
        for kosul in (lambda f: os.path.splitext(f)[0] == t, lambda f: f.startswith(t), lambda f: t in f):
            for f in l:
                if kosul(f): return f
    return ''


def bul_kesin(alt, ad):
    """Yalnız tam adla bulur (uzantısız ad); yoksa hata. Yanlış varlıkla model üretilmez."""
    f = next((x for x in VARLIKLAR.get(alt, []) if os.path.splitext(x)[0] == ad), None)
    if not f:
        raise RuntimeError(f'{alt} içinde {ad} yok; bulunanlar: {" ".join(VARLIKLAR.get(alt, []))}')
    return f


def parcalar(rig, govde):
    return [o for o in bpy.data.objects if o.type == 'MESH' and (o == govde or o.parent in (rig, govde))]
