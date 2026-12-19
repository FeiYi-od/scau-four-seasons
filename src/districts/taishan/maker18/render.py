# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋）多机位 Cycles 试渲脚本（优先使用 Metal GPU）。

用法：
  blender --factory-startup -b review/maker18/maker18_in_context.blend --python-exit-code 1 \
    -P src/districts/taishan/maker18/render.py -- --out review/maker18/renders --views front,front_clear,sw_aerial,entry_close,tower_close,south_facade,west_grade,east_roof --res 1080x720 --samples 32
"""
from __future__ import annotations
import argparse
import sys
from pathlib import Path
import bpy


def _enable_gpu(scene: bpy.types.Scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("METAL", "OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            devs = [d for d in prefs.devices if d.type == backend]
            if devs:
                for d in devs:
                    d.use = True
                scene.cycles.device = "GPU"
                print(f"Using Cycles {backend}: {[d.name for d in devs]}", flush=True)
                return
        except Exception:
            pass
    scene.cycles.device = "CPU"
    print("Using Cycles CPU", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--views", default="front,front_clear,sw_aerial,entry_close,tower_close,south_facade,west_grade,east_roof")
    ap.add_argument("--res", default="1080x720")
    ap.add_argument("--samples", type=int, default=32)
    ap.add_argument("--prefix", default="")
    args = ap.parse_args(argv)

    scene = bpy.context.scene
    _enable_gpu(scene)
    w, h = (int(x) for x in args.res.lower().split("x"))
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.transparent_max_bounces = 12
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "PNG"

    args.out.mkdir(parents=True, exist_ok=True)
    for key in [v.strip() for v in args.views.split(",") if v.strip()]:
        cam = bpy.data.objects.get(f"Cam_{key}")
        if cam is None:
            raise KeyError(f"未找到相机 Cam_{key}")
        scene.camera = cam
        fp = args.out / f"{args.prefix}{key}.png"
        scene.render.filepath = str(fp.resolve())
        bpy.ops.render.render(write_still=True)
        print("Rendered", fp, flush=True)


if __name__ == "__main__":
    main()
