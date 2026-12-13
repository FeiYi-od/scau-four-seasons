# SPDX-License-Identifier: GPL-3.0-only
"""R22. Detail pass applied to R21 without changing its views, solar lighting or the original hero assets."""
import bpy,sys,os
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent;os.chdir(root);sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
import botany_detail,campuswear,fenestration,kioskpatina
D=bpy.data
c=D.collections.new('五山 · 近景修订');D.collections['五山 · 全域共用'].children.link(c)
print('COURTS',botany_detail.build(c),flush=True)
print('PAVING',campuswear.build(c),flush=True)
fenestration.build(c);kioskpatina.build(c)
# Dampen the metre-scale colour noise and restore shore reflections in the secondary lakes.
m=D.materials['五山 / lake · 岸浅风纹']
for n in m.node_tree.nodes:
 if n.type=='VALTORGB':
  for e in n.color_ramp.elements:
   e.color=[.54*a+.46*b for a,b in zip(e.color,(.028,.052,.038,1))]
 if n.type=='BUMP':n.inputs['Strength'].default_value*=.67
 if n.type=='BSDF_PRINCIPLED':
  n.inputs['Coat Weight'].default_value=.255;n.inputs['Coat IOR'].default_value=1.333;n.inputs['Coat Roughness'].default_value=.062
# Ground the stair visitors. During a spring or summer shoot the court is still a shared public walk.
for ob in list(D.objects):
 if ob.type!='MESH':continue
 if ob.name.startswith(('三馆 · 同行','三馆 · 课间')) and -546.64<ob.location.y<-543.1 and 38.31<ob.location.x<47.7:
  ob.location.z+=.759-min((ob.matrix_world@Vector(p)).z for p in ob.bound_box)
 if ob.name.startswith(('教四 · 课间','教四 · 同行')) and 708.1<ob.location.x<711.1 and -560<ob.location.y<-557:
  ob.location.x+=.95*(ob.location.x-709.6);ob.rotation_euler.z+=.37
for sc in D.scenes:sc['五山全校版本']='R22'
txt=D.texts['先读我 · 五山.txt'];txt.from_string(txt.as_string().replace('R21','R22'))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/'Wushan_L.blend'),compress=True)
