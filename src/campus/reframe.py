# SPDX-License-Identifier: GPL-3.0-only
"""Re-site W63 and W64 to keep their subjects clear of the planted verge and the entrance queue."""
import bpy,os
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent;D=bpy.data
for k,eye,target,lens,shift in [(63,(719.62,-554.82,12.05),(697,-573.2,16.84),24,.021),(64,(-495.23,-27.36,1.62),(-503.2,1.26,9.48),20.5,.056)]:
 o=next(ob for ob in D.objects if ob.name.startswith('W%02d · '%k))
 o.location=eye;direction=Vector(target)-Vector(eye);o.rotation_euler=direction.to_track_quat('-Z','Y').to_euler();o.data.dof.focus_distance=direction.length;o.data.lens=lens;o.data.shift_y=shift
 o['选镜依据']='复核树池、台阶及入口人群遮挡后移位'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/'Wushan_K.blend'),compress=True)
