# SPDX-License-Identifier: GPL-3.0-only
import sys
from pathlib import Path

import bpy

s = bpy.context.scene
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out = Path(__file__).resolve().parent / "out" / ("tmp" if "--draft" in args else "renders")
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
import json

inside = set(json.loads((Path(__file__).resolve().parent / "out" / "interior.json").read_text("utf8")))
s.render.use_persistent_data = True
for marker in sorted(
    s.timeline_markers,
    key=lambda m: (
        0
        if m.camera["slug"] in {"gallery", "hall", "dentist", "fifth", "radiology", "therapy_close"}
        else 1
        if m.camera["slug"] in inside
        else 2
    ),
):
    cam = marker.camera
    key = cam["slug"]
    if cam_list and key not in cam_list:
        continue
    s.frame_set(marker.frame)
    s.camera = cam
    s.view_settings.exposure = -0.19 if key in inside else 0.18
    s.render.resolution_y = round(
        s.render.resolution_x
        * (0.67 if key == "roads" else 2 / 3 if key in ("sign", "nurse", "detail") else 0.59)
    )
    if "--jpeg" in args:
        s.render.image_settings.file_format = "JPEG"
        s.render.image_settings.quality = 91
    s.render.filepath = str(out / (key + (".jpg" if "--jpeg" in args else ".png")))
    print("RENDER", key, s.render.filepath, flush=True)
    bpy.ops.render.render(write_still=True)
