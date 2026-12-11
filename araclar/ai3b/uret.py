# Resimden 3B: Wikimedia Commons'taki bir fotoğrafı Hugging Face'teki açık kaynak demolara gönderir, dönen
# GLB'leri ciktilar/ai3b/ altına yazar. Fotoğraf depoya girmez; her koşuda Commons'tan indirilir.
# GitHub Actions'ta: python3 araclar/ai3b/uret.py "<Commons dosya adı>" [genişlik]
import json, os, shutil, sys, urllib.parse, urllib.request
from gradio_client import Client, handle_file

ad = sys.argv[1]
gen = sys.argv[2] if len(sys.argv) > 2 else "1600"
os.makedirs("ciktilar/ai3b", exist_ok=True)
url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(ad) + "?width=" + gen
istek = urllib.request.Request(url, headers={"User-Agent": "agri-oyun-ai3b/1.0 (GitHub Actions)"})
girdi = "ciktilar/ai3b/girdi.jpg"
with urllib.request.urlopen(istek, timeout=60) as y, open(girdi, "wb") as f:
    f.write(y.read())
print("girdi:", os.path.getsize(girdi), "bayt", flush=True)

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
            print("  değer:", json.dumps(s, ensure_ascii=False, default=str)[:400], flush=True)

denemeler = [
    ("tencent/Hunyuan3D-2.1", "/generation_all", lambda: dict(image=handle_file(girdi), steps=30, guidance_scale=5.0,
        seed=1234, octree_resolution=256, check_box_rembg=True, num_chunks=8000, randomize_seed=False)),
    ("tencent/Hunyuan3D-2", "/generation_all", lambda: dict(caption=None, image=handle_file(girdi), steps=30,
        guidance_scale=5.0, seed=1234, octree_resolution=256, check_box_rembg=True, num_chunks=8000, randomize_seed=False)),
    ("stabilityai/stable-fast-3d", "/run_button", lambda: dict(input_image=handle_file(girdi), foreground_ratio=0.85,
        remesh_option="None", vertex_count=-1, texture_size=2048)),
]
for alan, api, arg in denemeler:
    print("=" * 10, alan, api, flush=True)
    try:
        c = Client(alan, verbose=False)
        kaydet(alan.split("/")[1], c.predict(**arg(), api_name=api))
    except Exception as h:
        print("HATA:", type(h).__name__, str(h)[:500], flush=True)
