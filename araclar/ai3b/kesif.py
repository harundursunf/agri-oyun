# Hugging Face'teki açık kaynak resimden-3B demolarının API'sini keşfeder (yalnız okur, üretmez).
# GitHub Actions'ta çalışır: python3 araclar/ai3b/kesif.py
import sys
from gradio_client import Client

ADAYLAR = sys.argv[1:] or [
    "trellis-community/TRELLIS",
    "microsoft/TRELLIS",
    "tencent/Hunyuan3D-2",
    "tencent/Hunyuan3D-2.1",
    "stabilityai/stable-fast-3d",
    "VAST-AI/TripoSR",
]
for ad in ADAYLAR:
    print("=" * 20, ad, flush=True)
    try:
        c = Client(ad, verbose=False)
        print(c.view_api(return_format="str", print_info=False)[:6000], flush=True)
    except Exception as h:
        print("HATA:", type(h).__name__, str(h)[:300], flush=True)
