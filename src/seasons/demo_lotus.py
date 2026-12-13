# SPDX-License-Identifier: GPL-3.0-only
"""在新场景预览宁荫湖荷花。空格播放微风，F12 渲染当前帧。
blender --factory-startup -P src/seasons/demo_lotus.py
"""
import runpy
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector


def main():
    lotus = runpy.run_path(str(Path(__file__).with_name("aquatic.py")))["lotus"]
    scene = bpy.data.scenes.new("宁荫湖 · 单株荷花")
    bpy.context.window.scene = scene
    flower = lotus(0, 0)
    scene.frame_start, scene.frame_end = 1, 254
    scene.frame_set(1)

    # 沿用首页示例的拍摄角度与灯光，为风吹时的花瓣留出画面边距。单位为米。
    center = Vector((-0.013977, 0.012064, 0.810863))
    camera = bpy.data.cameras.new("正交镜头")
    camera.type, camera.ortho_scale = "ORTHO", 0.270
    scene.camera = bpy.data.objects.new("荷花近景", camera)
    scene.collection.objects.link(scene.camera)
    scene.camera.rotation_euler.x = radians(42)
    aim = center + Vector((0.008347, 0, 0))
    scene.camera.location = aim + scene.camera.rotation_euler.to_matrix() @ Vector((0, 0, 1.5))

    def light(name, offset, power, size, color):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.shape, lamp.energy, lamp.size, lamp.color = "DISK", power, size, color
        obj = bpy.data.objects.new(name, lamp)
        scene.collection.objects.link(obj)
        obj.location = center + Vector(offset)
        obj.rotation_euler = (-Vector(offset)).to_track_quat("-Z", "Y").to_euler()

    light("主光", (-.38, -.24, .62), 9.5, .42, (1, .91, .83))
    light("轮廓光", (.31, .48, .27), 13, .28, (1, .88, .70))
    light("补光", (.49, -.50, .35), 3.5, .63, (.78, .87, 1))
    scene.world = bpy.data.worlds.new("柔光")
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value = (.78, .88, 1, 1)
    background.inputs[1].default_value = .42
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 96, True
    scene.render.resolution_x, scene.render.resolution_y = 1000, 800
    scene.render.film_transparent = True
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces = 8, 4
    scene.cycles.glossy_bounces, scene.cycles.transmission_bounces = 3, 6
    scene.cycles.sample_clamp_indirect = 5
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.05

    # 实体预览读取模型自带的「色素」顶点颜色。F12 使用完整的节点材质。
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type, view.shading.color_type = "SOLID", "VERTEX"
            view.overlay.show_overlays = False
            view.region_3d.view_location = aim
            view.region_3d.view_distance = .35
            view.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
            view.region_3d.view_perspective = "CAMERA"
            view.region_3d.view_camera_zoom = 11
    mesh = flower.data
    print(f"{flower.name} · {len(mesh.vertices):,} 顶点 · {len(mesh.edges):,} 边 · {len(mesh.polygons):,} 面")


if __name__ == "__main__":
    main()
