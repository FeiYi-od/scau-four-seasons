# SPDX-License-Identifier: GPL-3.0-only
"""Add two temporary detail views of Zijing-04. No edits are saved to the blend."""

import bpy
from mathutils import Vector

scene = bpy.context.scene
assert bpy.app.background and scene.frame_end == 9
scene.frame_end = 11


def aim(frame, label, eye, target, lens, aperture):
    cam = scene.camera.copy()
    cam.data = scene.camera.data.copy()
    scene.collection.objects.link(cam)
    cam.name = f"{frame:02} {label}"
    cam.location = eye
    ray = Vector(target) - Vector(eye)
    cam.rotation_euler = ray.to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "PERSP"
    cam.data.lens = lens
    cam.data.clip_start = 0.012
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = ray.length
    cam.data.dof.aperture_fstop = aperture
    scene.timeline_markers.new(cam.name, frame=frame).camera = cam


driver = scene.objects["Driver"]
driver["系好安全带"] = True
driver.update_tag()
bus = scene.objects["Zijing.04"]
bus["拿起手咪"] = 0.54
bus["按下通话键"] = True
bus.update_tag()
bpy.context.view_layer.update()
mic = scene.objects["Radio.Handset"].matrix_world.translation
assert scene.objects["Belt.00.Closed"].scale.x == 1
assert scene.objects["Belt.01.Open"].scale.x == 1
assert scene.objects["Radio.TX"].scale.x == 1
aim(10, "前排 · 驾驶位扣好与副驾解开", (-0.034, -2.006, 1.622), (0.014, -1.604, 0.869), 19, 8)
aim(11, "对讲机 · 按下通话键", mic + Vector((0.153, 0.195, 0.248)), mic, 43, 9)
light = bpy.data.lights.new("车内柔光", type="AREA")
light.energy = 5.2
light.shape = "DISK"
light.size = 0.64
fill = bpy.data.objects.new("车内柔光", light)
scene.collection.objects.link(fill)
fill.location = (0.402, -1.786, 1.865)
scene.frame_set(10)
