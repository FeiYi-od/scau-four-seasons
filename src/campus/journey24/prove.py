# SPDX-License-Identifier: GPL-3.0-only
import bpy,sys,json,math
from pathlib import Path
base=Path(__file__).resolve().parent;sys.path.insert(0,str(base))
import takes
from scoreboard import shots
from mathutils import Vector as V
D=bpy.data
assert D.texts['takes.py'].as_string().strip()==(base/'takes.py').read_text().strip()
takes.register()
assert len(D.scenes)==4 and not D.libraries
rows=[]
for i,d in shots.items():
 if i in [1,6,13,16,22,28,35,40,42]:
  assert bpy.ops.wushan.travel_shot(number=i)=={'FINISHED'}
  sc=bpy.context.scene
 else:sc=takes.set_take(i,go=True)
 cam=sc.camera
 assert cam.name.startswith('J%02d ·'%i) and cam['全片首帧']==d['start']+1 and sc.frame_end-sc.frame_start+1==d['count'] and sc.render.fps==24
 assert cam.animation_data and cam.animation_data.action and not cam.constraints
 assert all((sc.render.resolution_x==1920,sc.render.resolution_y==1080,sc.render.use_motion_blur))
 path=[]
 for f in (sc.frame_start,(sc.frame_start+sc.frame_end)//2,sc.frame_end):
  sc.frame_set(f)
  p=cam.matrix_world.translation
  path.append([*[round(k,5) for k in p],round(cam.data.dof.focus_distance,5)])
  assert abs(sc.world.node_tree.nodes['Mapping'].inputs[2].default_value.z-cam['天光角度'])<.0001
 assert (V(path[0][:3])-V(path[-1][:3])).length>.01,(i,path)
 rows.append([cam.name,sc.name,d['count'],round(cam['曝光 EV'],4),path])
 print('CHECK',i,path[0][:3],path[-1][:3],flush=True)
assert sum(d[2] for d in rows)==5472
(base/'log'/'checks.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1))
print('TIMELINE OK',flush=True)
