# SPDX-License-Identifier: GPL-3.0-only
"""Optional fixed-camera inspection of the standalone Huize test. No blend is written."""
from pathlib import Path
import sys

import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index("--")+1])
out.mkdir(parents=True)
scene = bpy.context.scene
assert scene.name == "惠泽亭 · 无雪母件"
scene.render.engine = "BLENDER_WORKBENCH"
scene.render.resolution_x = 1000
scene.render.resolution_y = 625
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = "BOTH"
camera = bpy.data.objects.new("核对机位", bpy.data.cameras.new("核对机位"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.clip_start = .03
camera.data.clip_end = 100
for label, xyz, target, lens in [("inside", (-1.32, -.78, 1.87), (0, 0, 1.06), 35),
                                 ("outside", (-9.6, -7.5, 5.5), (0, 0, 3.7), 27)]:
    camera.location = xyz
    camera.rotation_euler = (Vector(target)-Vector(xyz)).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = lens
    scene.render.filepath = str(out / (label+".png"))
    bpy.ops.render.render(write_still=True)
