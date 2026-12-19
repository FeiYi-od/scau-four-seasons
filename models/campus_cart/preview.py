# SPDX-License-Identifier: GPL-3.0-only
"""Check selected cameras on CPU with low samples in a fresh Blender process."""

import sys
from pathlib import Path

import bpy


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    scene = bpy.context.scene
    assert bpy.app.background and scene.name.endswith("校园购物车")
    scene.cycles.device = "CPU"
    scene.cycles.denoising_use_gpu = False
    scene.cycles.max_bounces = 4
    scene.cycles.samples = int(args[1])
    scene.cycles.adaptive_threshold = 0.04
    scene.render.resolution_x = int(args[2])
    scene.render.resolution_y = round(scene.render.resolution_x * 10 / 16)
    for token in args[3:]:
        frame = int(token)
        scene.frame_set(frame)
        assert scene.camera.name.startswith(f"{frame:02} ")
        print(scene.camera.name, flush=True)
        path = Path(args[0]).resolve() / f"Campus-Cart-{frame:02}.png"
        if path.exists():
            raise FileExistsError(path)
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
