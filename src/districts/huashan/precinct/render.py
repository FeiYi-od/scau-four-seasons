# SPDX-License-Identifier: GPL-3.0-only
import sys
from pathlib import Path

import bpy

s = bpy.context.scene
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out = Path(args[0]) / ("tmp" if "--draft" in args else "views")
out.mkdir(exist_ok=True, parents=True)
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"
    p.refresh_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    if any(d.use for d in p.devices):
        s.cycles.device = "GPU"
except Exception:
    pass
if "--cpu" in args:
    s.cycles.device = "CPU"


def setting(k, v):
    return int(args[args.index(k) + 1]) if k in args else v


cam_list = args[args.index("--render") + 1 :] if "--render" in args else []
s.cycles.samples = setting("--samples", 6 if "--draft" in args else 32)
s.cycles.adaptive_threshold = 0.084 if "--draft" in args else 0.035
s.render.resolution_x = setting("--width", 1230 if "--draft" in args else 2160)
s.render.resolution_percentage = 100

# A building-scale bevel over millions of balcony edges is subpixel in these views.
for ob in bpy.data.collections["华山12-13栋"].all_objects:
    for md in ob.modifiers:
        if md.type == "BEVEL":
            md.show_render = False
            md.show_viewport = False
# Use the palette colour for the dorm kit in district renders. Preserve all
# texture nodes in the saved master file for separate close-up renders.
for material in bpy.data.materials:
    if not material.name.startswith("HS|"):
        continue
    shader = material.node_tree.nodes.get("Principled BSDF")
    for link in list(material.node_tree.links):
        if link.to_node == shader:
            material.node_tree.links.remove(link)
s.render.use_persistent_data = True
for marker in sorted(
    s.timeline_markers,
    key=lambda m: cam_list.index(m.camera["slug"]) if m.camera["slug"] in cam_list else 100,
):
    cam = marker.camera
    key = cam["slug"]
    if cam_list and key not in cam_list:
        continue
    for c in bpy.data.collections:
        k = c.name.split()[0]
        if k == "ALT":
            c.hide_render = key != "proposal"
        if k.startswith(("LY", "C2", "C3", "AC")):
            c.hide_render = k[:2] == key[:2] and k > key
    bpy.data.collections["华山12-13栋"].hide_render = key not in (
        "plaza",
        "court",
        "north",
        "lake",
        "campus",
        "west",
        "track",
    )
    s.frame_set(marker.frame)
    s.camera = cam
    s.view_settings.exposure = (
        0.38
        if key in ("study", "hall", "office", "fair", "talk", "career")
        else -0.36
        if key in ["chem", "agro", "porch", "li", "proposal", "court"]
        else -1.08
    )
    night = key.startswith("night")
    s.world.node_tree.nodes.get("Background").inputs[1].default_value = 0.012 if night else 0.24
    for light in bpy.data.lights:
        if light.type == "SUN":
            light.energy = 0.126 if night else 6
            light.color = (0.45, 0.65, 1) if night else (1, 0.878, 0.716)
        if light.name.startswith(
            ("华山 / 湖畔", "华山 / 宿舍窗", "华山 / 跑道", "华山 / 桥边", "华山 / 看台墙面")
        ):
            light.energy = light.get("power", light.energy)
            light["power"] = light.energy
            if not night:
                light.energy = 0
    bg = s.world.node_tree.nodes.get("Background")
    sky = next(node for node in s.world.node_tree.nodes if node.type == "TEX_SKY")
    if night:
        for link in list(bg.inputs[0].links):
            s.world.node_tree.links.remove(link)
        bg.inputs[0].default_value = (0.07, 0.106, 0.21, 1)
        bg.inputs[1].default_value = 0.82
        s.view_settings.exposure = 0.46
    elif not bg.inputs[0].is_linked:
        s.world.node_tree.links.new(sky.outputs[0], bg.inputs[0])
    if key in ("plaza", "rear"):
        s.view_settings.exposure = -0.19
    if key in ("career", "fair"):
        s.view_settings.exposure = -0.18
    for m in bpy.data.materials:
        if m.name.endswith(("场灯", "暖窗", "冷窗")):
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Emission Strength"].default_value = (
                    (7 if m.name.endswith("场灯") else 1.4) if night else 0.037
                )
    s.render.resolution_y = round(s.render.resolution_x * 0.624)
    s.render.filepath = str(out / (key + ".png"))
    print("RENDER", key, s.render.filepath, flush=True)
    bpy.ops.render.render(write_still=True)
