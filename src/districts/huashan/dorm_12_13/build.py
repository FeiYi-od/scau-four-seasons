# SPDX-License-Identifier: GPL-3.0-only
"""独立复建华山 12、13 栋，不向整校文件追加网格。"""

import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
# 机位、视线、向上方向、焦距（36 mm 宽传感器）
CAMERAS = {
    "383": [[61.029999, 1.49, 1.49], [-0.63178, 0.723403, 0.278462], [0.167886, -0.22301, 0.96025], 28.83],
    "b1": [[18.549999, 13.5, 4.54], [0.399507, -0.790161, -0.464801], [0.244288, -0.396925, 0.884745], 45.6],
    "388": [[21.1, 15.39, 8.87], [0.610375, -0.718648, -0.333148], [0.235279, -0.237117, 0.94256], 14.53],
    "384": [
        [73.769997, -0.59, 5.39],
        [0.420699, -0.891973, -0.165521],
        [0.070608, -0.149705, 0.986206],
        14.35,
    ],
    "b6": [[64.209999, -0.74, 1.61], [-0.737247, 0.651194, 0.18004], [0.116401, -0.140069, 0.983276], 16.5],
}


def main():
    if not bpy.app.background or bpy.data.filepath or "--" not in sys.argv:
        raise SystemExit("请使用空白的 Blender 后台进程，并在 -- 后指定输出目录")
    out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    out.mkdir(exist_ok=True, parents=True)
    target = out / "huashan-12-13.blend"
    if target.exists():
        raise FileExistsError(target)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for module in ["architecture", "trees", "balconies"]:
        print("Building", module, flush=True)
        runpy.run_path(str(HERE / (module + ".py")))
        bpy.context.view_layer.update()
    scene = bpy.context.scene
    for key, (pos, forward, up, lens) in CAMERAS.items():
        data = bpy.data.cameras.new(key)
        data.lens = lens
        obj = bpy.data.objects.new("C_" + key, data)
        scene.collection.objects.link(obj)
        f = Vector(forward).normalized()
        right = f.cross(Vector(up)).normalized()
        obj.matrix_world = Matrix((right, right.cross(f), -f)).transposed().to_4x4()
        obj.location = pos
    scene.camera = scene.objects["C_383"]
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Sky")
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.82, 0.89, 1.0, 1.0)
    background.inputs["Strength"].default_value = 1.25
    scene.view_settings.exposure = 0.6
    sun = bpy.data.lights.new("Sun", "SUN")
    sun.energy = 2.4
    sun.angle = 0.14
    ob = bpy.data.objects.new("Sun", sun)
    scene.collection.objects.link(ob)
    ob.rotation_euler = (0.5, -0.45, -0.7)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    runpy.run_path(str(HERE / "check.py"))
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)


if __name__ == "__main__":
    main()
