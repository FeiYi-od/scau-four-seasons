# SPDX-License-Identifier: GPL-3.0-only
"""华农五号楼。用 Blender 打开后按 F12 渲染。
blender --factory-startup -P src/campus/demo_five.py
命令末尾加 -- --explode 可打开四层拆解图。
"""
import sys
from unittest.mock import patch
from math import radians, sin, cos
from pathlib import Path

import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from landmarks import landmarks

ANGLE = 18  # 相对正立面的取景角度，改为 0 看正面。


def exploded(scene):
    """在原脚本生成各截面时分组。保留原始尺寸，只沿 Z 轴拉开层距。"""
    groups = (
        (0, ("台基", "门前石阶与露台", "双翼侧阶")),
        (21, ("六根廊柱与彩绘梁枋", "铁艺门窗与匾面", "门廊屋顶")),
        (50, ("三层主楼与双翼",)),
        (77, ("主楼屋面", "左翼歇山", "左连座屋面", "右翼歇山", "右连座屋面")),
    )
    parts = {name: landmarks.Section(name, "geo", scene.collection)
             for _, names in groups for name in names}
    sweep = landmarks.Section.sweep
    roof, column, steps = landmarks.roof, landmarks.column, landmarks.steps
    roofs = iter((*groups[-1][1], "门廊屋顶"))  # 与 five() 中六次 roof 调用对应

    def target(section, name):
        piece = parts[name]
        piece.origin = section.origin.copy()
        return piece

    def route(section, rings, color, *args, **kwargs):
        if section.title == "三层主楼、双翼和连座":
            name = "台基" if color in ("麻石", "石英") else "三层主楼与双翼"
        elif section.title == "石阶、廊柱与飞檐彩画":
            top = max(p[2] for row in rings for p in row)
            name = "门前石阶与露台" if top < 3 else "六根廊柱与彩绘梁枋"
        elif section.title == "铁艺窗与门楣":
            name = "铁艺门窗与匾面"
        else:
            return sweep(section, rings, color, *args, **kwargs)
        return sweep(target(section, name), rings, color, *args, **kwargs)

    def stairs(section, *args, **kwargs):
        name = "双翼侧阶" if section.title == "铁艺窗与门楣" else "门前石阶与露台"
        return steps(target(section, name), *args, **kwargs)

    # 单独分配柱脚、台阶和屋顶，确保各构件完整。离开上下文即恢复原函数。
    with patch.object(landmarks.Section, "sweep", route), patch.multiple(
        landmarks,
        steps=stairs,
        column=lambda s, *a: column(target(s, "六根廊柱与彩绘梁枋"), *a),
        roof=lambda s, *a: roof(target(s, next(roofs)), *a),
    ):
        landmarks.five(scene.collection)
    if len(scene.objects) or not all(part.faces for part in parts.values()):
        raise RuntimeError("五号楼的构件分组有变化，请核对 landmarks.five()")
    for height, names in groups:
        for name in names:
            parts[name].push()
            obj = scene.objects[-1]
            obj.location.z += height
            obj.data.polygons.foreach_set("use_smooth", [False] * len(obj.data.polygons))


def main():
    scene = bpy.data.scenes.new("华农 · 五号楼")
    bpy.context.window.scene = scene
    # 跳过依赖系统字体的可选门楣题字，保留原有匾面。
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    separate = "--explode" in args
    with patch.object(landmarks, "letters", lambda *args: None):
        if separate:
            exploded(scene)
        else:
            landmarks.five(scene.collection)

    def add(data, location):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = location
        return obj

    _, _, x, y, yaw = landmarks.SITES["geo"]
    turn = Matrix.Rotation(radians(yaw), 3, "Z")
    center = Vector((x, y, 10))
    a = radians(ANGLE)
    offset = turn @ Vector((130 * sin(a), -130 * cos(a), 49))
    if separate:
        # 构图以局部坐标为准。方位角和俯角都为 22 度。
        a = radians(22)
        center = Vector((x, y, 0)) + turn @ Vector((-6.212, 15.375, 41.042))
        offset = turn @ Vector((sin(a)*cos(a), -cos(a)**2, sin(a))) * 275
    camera = add(bpy.data.cameras.new("五号楼 · 轴测"), center + offset)
    camera.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
    camera.data.type, camera.data.ortho_scale = "ORTHO", 115
    scene.camera = camera

    scene.world = bpy.data.worlds.new("天光")
    bg = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (.70, .83, 1, 1)
    bg.inputs[1].default_value = .79
    direction = turn @ Vector((-1, -1.15, 1.32))
    sun = add(bpy.data.lights.new("斜阳", "SUN"), center + direction * 55)
    sun.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    sun.data.color, sun.data.energy, sun.data.angle = (1, .85, .68), 4.9, radians(5)
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    scene.render.resolution_x, scene.render.resolution_y = 1800, 900
    scene.render.film_transparent = True
    scene.view_settings.look = "AgX - Medium High Contrast"

    if separate:
        camera.data.ortho_scale = 123.3385
        scene.render.resolution_x, scene.render.resolution_y = 2680, 2967
        scene.cycles.samples = 40

    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type, view.shading.color_type = "SOLID", "MATERIAL"
            view.overlay.show_overlays = False
            view.region_3d.view_location = center
            view.region_3d.view_distance = 80
            view.region_3d.view_rotation = camera.rotation_euler.to_quaternion()
            view.region_3d.view_perspective = "CAMERA"
            view.region_3d.view_camera_zoom = 10


if __name__ == "__main__":
    main()
