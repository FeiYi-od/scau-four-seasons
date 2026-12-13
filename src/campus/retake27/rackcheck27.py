# SPDX-License-Identifier: GPL-3.0-only
"""Read just the selected animated objects and camera from the packed, saved file."""
from pathlib import Path
import bpy,sys,math,json
from mathutils import Vector as V
from bpy_extras.object_utils import world_to_camera_view
base=Path(__file__).resolve().parent
d=bpy.data;s=bpy.context.scene;s.render.resolution_x=1920;s.render.resolution_y=1080
with d.libraries.load(str(base.parent/'build/Wushan_27e.blend')) as (ls,ld):
 ld.objects=[n for n in ls.objects if n in ('黑天鹅 · Cygnus atratus','莲 · 单株 · open') or n.startswith(('J12 ·','J13 ·','B12 ·'))]
for o in ld.objects:s.collection.objects.link(o)
c=next(o for o in ld.objects if o.name.startswith('B12 ·'))
assert len(ld.objects)==5
flower=d.objects['莲 · 单株 · open'];bird=d.objects['黑天鹅 · Cygnus atratus']
top=max(bird.data.vertices,key=lambda p:p.co.z).co.copy()
def point(cam,v):
 x,y,z=world_to_camera_view(s,cam,v)
 return [round(x,5),round(1-y,5),round(z,5),round((z-cam.data.dof.focus_distance)*1000,2)]
out=[]
for f in range(21,117):
 s.frame_set(f);p=flower.matrix_world@V((0,0,.895));b=bird.matrix_world@top
 row=[f,round(c.data.dof.focus_distance,6),point(c,p),point(c,b)]
 out.append(row)
 if f in [21,39,55,65,81,96,116]:print(row,flush=True)
assert all(t[1]>0 and t[2][2]>0 and t[3][2]>0 for t in out)
s.frame_set(18);delta=(b-(bird.matrix_world@top)).length
payload={'key':['localFrame','focus_m','lotus','swan'],'point':['u','v_from_top','depth_m','delta_mm'],'lens':c.data.lens,'aperture':c.data.dof.aperture_fstop,'cut_to_J13_skull_discontinuity_m':delta,'frames':out}
print('CUT',delta)
(base/'work/log').mkdir(exist_ok=True,parents=True)
(base/'work/log/rackcheck27e.json').write_text(json.dumps(payload,ensure_ascii=False,indent=1))
