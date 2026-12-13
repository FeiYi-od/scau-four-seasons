# SPDX-License-Identifier: GPL-3.0-only
"""教四钟楼和圆厅。用 Blender 打开后按 F12 渲染。
blender --factory-startup -P src/campus/demo_landmark.py
"""
import sys
from math import radians, sin, cos
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import clocktower

ANGLE = -36  # 相机方位角（度）。改成 -58 可看清西面的钟盘。


def main():
    scene = bpy.data.scenes.new("华农 · 教四钟楼")
    bpy.context.window.scene = scene
    objects = clocktower.build(scene.collection)

    def add(data, location):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = location
        return obj

    # 样景只含钟楼、三座圆厅、北廊和庭院。地板延伸到取景框外，用来接收阴影。
    base = Vector((*clocktower.CLOCK, clocktower.GRADE))
    bpy.ops.mesh.primitive_plane_add(size=400, location=base)
    floor = bpy.context.object
    floor.name = "示例底板"
    floor.data.materials.append(clocktower.lm.shader("灰铺砖"))

    center = base + Vector((3, 0, 17))
    a = radians(ANGLE)
    offset = Vector((100 * sin(a), 100 * cos(a), 81))
    camera = add(bpy.data.cameras.new("钟楼近景"), center + offset)
    scene.camera = camera
    camera.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
    camera.data.type, camera.data.ortho_scale = "ORTHO", 48

    scene.world = bpy.data.worlds.new("天光")
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value = (.61, .78, 1, 1)
    background.inputs[1].default_value = .67
    sun = add(bpy.data.lights.new("斜阳", "SUN"), center + Vector((24, 10, 36)))
    sun.rotation_euler = Vector((-1, -.42, -.9)).to_track_quat("-Z", "Y").to_euler()
    sun.data.color, sun.data.energy, sun.data.angle = (1, .84, .65), 4.6, radians(3)

    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    scene.render.resolution_x, scene.render.resolution_y = 1200, 1000
    scene.view_settings.look = "AgX - Medium High Contrast"

    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type, view.shading.color_type = "SOLID", "MATERIAL"
            view.overlay.show_overlays = False
            view.region_3d.view_location = center
            view.region_3d.view_distance = 45
            view.region_3d.view_rotation = camera.rotation_euler.to_quaternion()
            view.region_3d.view_perspective = "CAMERA"
            view.region_3d.view_camera_zoom = 10
    print(f"已建立 {len(objects)} 个教四建筑与庭院部件")


if __name__ == "__main__":
    main()
