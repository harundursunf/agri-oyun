# Resimden 3B, 2. deneme: dokusuz şekil uçları (daha kısa GPU süresi) ve TRELLIS demoları.
# Parametreler demonun kendi varsayılanlarıyla doldurulur; yalnız görüntü alanları verilir.
# GitHub Actions'ta: python3 araclar/ai3b/uret2.py  (girdi: ciktilar/ai3b/girdi.jpg, uret.py indirir)
import json, os, shutil, sys
from gradio_client import Client, handle_file

girdi = "ciktilar/ai3b/girdi.jpg"

def kaydet(onek, sonuc):
    if not isinstance(sonuc, (list, tuple)):
        sonuc = [sonuc]
    for i, s in enumerate(sonuc):
        if isinstance(s, dict) and "value" in s:
            s = s["value"]
        if isinstance(s, str) and os.path.isfile(s):
            hedef = f"ciktilar/ai3b/{onek}-{i}{os.path.splitext(s)[1]}"
            shutil.copy(s, hedef)
            print("  dosya:", hedef, os.path.getsize(hedef), "bayt", flush=True)
        else:
            print("  değer:", json.dumps(s, ensure_ascii=False, default=str)[:300], flush=True)

def cagir(c, api, ozel=None):
    bilgi = c.view_api(return_format="dict", print_info=False)["named_endpoints"][api]
    arg = {}
    for p in bilgi["parameters"]:
        ad = p["parameter_name"]
        if ozel and ad in ozel:
            arg[ad] = ozel[ad]
        elif "image" in ad and "mv_" not in ad and "multi" not in ad:
            arg[ad] = handle_file(girdi)
        elif p.get("parameter_has_default"):
            arg[ad] = p.get("parameter_default")
    print(" ", api, {k: (v if not isinstance(v, dict) else "<dosya>") for k, v in arg.items()}, flush=True)
    return c.predict(**arg, api_name=api)

def dene(alan, adimlar):
    print("=" * 10, alan, flush=True)
    try:
        c = Client(alan, verbose=False)
        adlar = list(c.view_api(return_format="dict", print_info=False)["named_endpoints"].keys())
        print("  uçlar:", adlar, flush=True)
        for api, ozel in adimlar:
            if api not in adlar:
                print("  yok:", api, flush=True)
                continue
            kaydet(alan.split("/")[1] + api.replace("/", "-"), cagir(c, api, ozel))
    except Exception as h:
        print("HATA:", type(h).__name__, str(h)[:400], flush=True)

dene("tencent/Hunyuan3D-2.1", [("/shape_generation", {"randomize_seed": False})])
dene("tencent/Hunyuan3D-2", [("/shape_generation", {"randomize_seed": False, "caption": None})])
for alan in ["trellis-community/TRELLIS", "microsoft/TRELLIS", "JeffreyXiang/TRELLIS"]:
    dene(alan, [("/start_session", None), ("/preprocess_image", None), ("/image_to_3d", None), ("/extract_glb", None)])
