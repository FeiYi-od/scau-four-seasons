# SPDX-License-Identifier: GPL-3.0-only
"""Explicitly CPU only. Open the generated file in a clean background instance."""

import bpy as b, sys
from pathlib import Path

args = sys.argv[sys.argv.index("--") + 1 :]
directory = Path(args[0]).resolve()
directory.mkdir(exist_ok=True, parents=True)
sc = b.context.scene
assert b.app.background and sc.name.startswith("华农")
sc.cycles.device = "CPU"
sc.cycles.denoising_use_gpu = False
sc.cycles.samples = int(args[1])
sc.cycles.max_bounces = 3
sc.cycles.diffuse_bounces = 2
sc.cycles.adaptive_threshold = 0.075
sc.render.resolution_x = int(args[2])
sc.render.resolution_y = round(sc.render.resolution_x * 10 / 16)
sc.render.resolution_percentage = 100
sc.render.threads_mode = "FIXED"
sc.render.threads = 9
for num in args[3:]:
    cam = next(o for o in sc.objects if o.type == "CAMERA" and o.name.startswith(num + " "))
    sc.frame_set(int(num))
    sc.camera = cam
    sc.render.filepath = str(directory / (num + ".png"))
    if num == "07":
        sc.render.resolution_y = round(sc.render.resolution_x * 0.75)
    else:
        sc.render.resolution_y = round(sc.render.resolution_x * 10 / 16)
    b.ops.render.render(write_still=True)
    print("CPU PREVIEW", cam.name, flush=True)
