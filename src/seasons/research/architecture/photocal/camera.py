# SPDX-License-Identifier: GPL-3.0-only
"""Add the reference camera to the shared collection without changing a scene.
Usage inside Blender: import camera; cam = camera.install(common)
"""
import json
from pathlib import Path
def install(common):
    import bpy
    from mathutils import Matrix, Vector
    p=json.loads(Path(__file__).with_name('C15.json').read_text())
    if bpy.data.objects.get('C15'):raise ValueError('C15 already exists')
    lens=bpy.data.cameras.new('行政楼 · 正面参考片复核')
    cam=bpy.data.objects.new('C15',lens);common.objects.link(cam)
    cam.location=p['world_camera']
    cam.rotation_euler=Matrix(p['world_rotation_rows']).to_euler()
    lens.sensor_fit='HORIZONTAL';lens.sensor_width=36
    lens.lens=p['lens_mm_on_36mm'];lens.clip_start=.05;lens.clip_end=5000.
    lens.dof.use_dof=True;lens.dof.focus_distance=(Vector(p['world_aim'])-cam.location).length
    lens.dof.aperture_fstop=8;lens.dof.aperture_blades=9
    cam['构图中心']=p['world_aim']
    cam['参考画幅']='3984 × 1792 · 249:112 · 校方 115 周年图集'
    cam['说明']='52 点软 L1 反算。假设主点居中、焦距按水平 36 mm 换算。'
    return cam
