# SPDX-License-Identifier: GPL-3.0-only
import sys
from pathlib import Path

import bpy

s = bpy.context.scene
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out = Path(__file__).parent / ("tmp" if "--draft" in args else "views")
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
inside = {"lobby", "reading", "gallery", "kapok", "family", "lecture", "prelude"}
s.render.use_persistent_data = True
for marker in sorted(
    s.timeline_markers,
    key=lambda m: 0 if m.camera["slug"] in {"gallery"} else 1 if m.camera["slug"] in inside else 2,
):
    cam = marker.camera
    key = cam["slug"]
    if cam_list and key not in cam_list:
        continue
    for c in bpy.data.collections:
        if c.name.startswith("EX"):
            c.hide_render = not c.name.startswith(
                "EX26" if key == "kapok" else "EXF" if key == "family" else "EX25"
            )
    s.frame_set(marker.frame)
    s.camera = cam
    s.view_settings.exposure = -0.48 if key in ["reading", "lobby"] else -0.21 if key in inside else -1.15
    s.render.resolution_y = round(
        s.render.resolution_x
        * (
            0.67
            if key == "roads"
            else 0.715
            if key == "detail"
            else 0.625
            if key in ("front", "prelude", "gallery")
            else 0.59
        )
    )
    s.render.filepath = str(out / (key + ".png"))
    print("RENDER", key, s.render.filepath, flush=True)
    bpy.ops.render.render(write_still=True)
