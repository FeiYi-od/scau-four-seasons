# SPDX-License-Identifier: GPL-3.0-only
import bpy,sys,json,math
from pathlib import Path
folder=Path(__file__).resolve().parent/'work'/'log';folder.mkdir(parents=True,exist_ok=True)
base=Path(__file__).resolve().parents[1]/'journey24';sys.path.insert(0,str(base))
import takes
from scoreboard import shots
from mathutils import Vector as V
D=bpy.data
assert D.texts['takes.py'].as_string().strip()==(base/'takes.py').read_text().strip()
takes.register()
assert len(D.scenes)==4 and not D.libraries
import csv,io
table=list(csv.reader(io.StringIO(D.texts['镜头表.csv'].as_string())))
assert len(table)==43 and len(table[1])==13
assert sum(len(o.data.vertices) for o in D.objects if o.name.startswith('林间更新 · '))>15000
sys.path.insert(0,str(folder.parents[1]))
import optics28,walkers28
for n in range(1,10):
 lens=optics28.get(n)
 assert lens.type=='CAMERA' and lens.animation_data and lens.data.animation_data
 assert lens.data.dof.use_dof and not lens.constraints
 assert lens['素材末帧']>lens['素材首帧']
for name,*_ in walkers28.ROUTES:
 ob=D.objects[name]
 assert ob.animation_data and ob.data.shape_keys and '步距周期' in ob
if Path(D.filepath).stem not in ('Wushan_28b',):
 assert len(optics28.get(4).name)>5 and '西北门' in optics28.get(4).name
 assert D.objects['经济管理学院 ｜ 205486720'].hide_render
 assert D.objects['三馆 · 课间.013'].data.shape_keys
 for title in ('C1 · 双面九字的正面轮廓','C1 · 庭树 01 复叶','经管 · 南立面遮阳架和白色片墙','泳馆 · 上悬开启扇','C1 · 角厅门套与明框','C1 · 二层踏步鼻口与中央扶手'):
  assert all(title in sc.objects and not sc.objects[title].hide_render for sc in D.scenes),title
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
 if i in (1,42):
  assert cam['总览轮廓顶点数']==207 and (V(path[-1][:3])-V(path[0][:3])-V(tuple(map(float,table[i][6:9])))).length<.01
 if i in (16,17,18):
  assert (V(path[-1][:3])-V(path[0][:3])-V(tuple(map(float,table[i][6:9])))).length<.01
  assert cam['取景参照'].startswith('G') and cam.data.dof.use_dof
 if i==3:assert (V(path[-1][:3])-V(path[0][:3])-V(tuple(map(float,table[i][6:9])))).length<.01 and abs(cam.data.lens-26.4)<.001
 rows.append([cam.name,sc.name,d['count'],round(cam['曝光 EV'],4),path])
 print('CHECK',i,path[0][:3],path[-1][:3],flush=True)
assert sum(d[2] for d in rows)==5472
(folder/('checks_'+Path(D.filepath).stem+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=1))
print('TIMELINE OK',flush=True)
