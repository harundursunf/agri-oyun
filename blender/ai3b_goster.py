# ciktilar/ai3b/*.glb modellerini önden ve 3/4'ten çizer (Workbench, hızlı; dokulu ise doku rengiyle).
# xvfb-run -a ~/blender/blender -b --factory-startup -P blender/ai3b_goster.py
import bpy, glob, math, os
from mathutils import Vector

for yol in sorted(glob.glob("ciktilar/ai3b/*.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=yol)
    nes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not nes:
        continue
    mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
    for o in nes:
        for k in o.bound_box:
            p = o.matrix_world @ Vector(k)
            mn = Vector(map(min, mn, p)); mx = Vector(map(max, mx, p))
    merkez = (mn + mx) / 2; boy = max(mx - mn)
    sah = bpy.context.scene
    sah.render.engine = "BLENDER_WORKBENCH"
    sah.display.shading.light = "STUDIO"
    sah.display.shading.color_type = "TEXTURE"
    sah.display.shading.show_cavity = True
    sah.render.resolution_x = sah.render.resolution_y = 800
    kam = bpy.data.objects.new("kam", bpy.data.cameras.new("kam")); sah.collection.objects.link(kam); sah.camera = kam
    kam.data.lens = 50
    for ad, aci in (("on", 0), ("uc-ceyrek", 35), ("yan", 80)):
        a = math.radians(aci); r = boy * 2.2
        kam.location = merkez + Vector((r * math.sin(a), -r * math.cos(a), boy * 0.1))
        kam.rotation_euler = (merkez - kam.location).to_track_quat("-Z", "Y").to_euler()
        sah.render.filepath = yol.replace(".glb", f"-{ad}.png")
        bpy.ops.render.render(write_still=True)
    print("çizildi:", yol, "üçgen:", sum(len(o.data.polygons) for o in nes), flush=True)
