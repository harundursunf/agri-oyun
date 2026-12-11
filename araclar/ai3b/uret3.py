# Resimden 3B, 3. deneme: arka plan silme KAPALI. Demoların arka plan silicisi taçkapının taşını "arka plan"
# sanıp yalnız kapıyı ve üst kutuyu bırakıyordu. Görüntünün tamamı nesne sayılsın diye RGBA yapılır ve 4 px'lik
# kenarı saydam bırakılır (TRELLIS, saydamlık varsa kendi silicisini çalıştırmaz).
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import uret2  # noqa: E402  (kaydet, cagir, dene; modül yüklenirken eski denemeleri çalıştırmasın diye aşağıda)

kaynak = "ciktilar/ai3b/girdi.jpg"
rgba = "ciktilar/ai3b/girdi-rgba.png"
im = Image.open(kaynak).convert("RGBA")
im.thumbnail((1024, 1024))
w, h = im.size
alfa = Image.new("L", (w, h), 0)
alfa.paste(255, (4, 4, w - 4, h - 4))
im.putalpha(alfa)
im.save(rgba)
uret2.girdi = rgba
print("rgba:", im.size, flush=True)

uret2.dene("tencent/Hunyuan3D-2.1", [("/shape_generation", {"randomize_seed": False, "check_box_rembg": False})])
uret2.dene("trellis-community/TRELLIS", [("/start_session", None), ("/generate_and_extract_glb", None)])
