# Funes fotogrametri modelini (kaynak/funes-ishakpasa) yukarıdan ve dört yandan dokulu çizer; sınır kutusunu yazar.
# xvfb-run -a ~/blender/blender -b --factory-startup -P blender/funes_goster.py
import bpy, glob, math, os
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
obj = glob.glob("kaynak/funes-ishakpasa/*.obj")[0]
bpy.ops.wm.obj_import(filepath=obj)
nes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in nes:
    for k in o.bound_box:
        p = o.matrix_world @ Vector(k)
        mn = Vector(map(min, mn, p)); mx = Vector(map(max, mx, p))
print("SINIR min", tuple(round(v, 2) for v in mn), "max", tuple(round(v, 2) for v in mx), "üçgen", sum(len(o.data.polygons) for o in nes), flush=True)
merkez = (mn + mx) / 2; boy = max(mx - mn)
sah = bpy.context.scene
sah.render.engine = "BLENDER_WORKBENCH"
sah.display.shading.light = "FLAT"
sah.display.shading.color_type = "TEXTURE"
sah.render.resolution_x, sah.render.resolution_y = 1600, 1000
os.makedirs("ciktilar/funes", exist_ok=True)
kam = bpy.data.objects.new("kam", bpy.data.cameras.new("kam")); sah.collection.objects.link(kam); sah.camera = kam
def ciz(ad, konum, orto=None):
    kam.location = konum
    kam.rotation_euler = (merkez - kam.location).to_track_quat("-Z", "Y").to_euler()
    if orto:
        kam.data.type = "ORTHO"; kam.data.ortho_scale = orto
    else:
        kam.data.type = "PERSP"; kam.data.lens = 35
    sah.render.filepath = f"ciktilar/funes/{ad}.png"
    bpy.ops.render.render(write_still=True)
ciz("ust", merkez + Vector((0, 0.001, boy * 2)), orto=boy * 1.1)
for ad, a in (("yan-0", 0), ("yan-90", 90), ("yan-180", 180), ("yan-270", 270)):
    r = math.radians(a)
    ciz(ad, merkez + Vector((math.sin(r) * boy * 1.3, -math.cos(r) * boy * 1.3, boy * 0.55)))
print("bitti", flush=True)
