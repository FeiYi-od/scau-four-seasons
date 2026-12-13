# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import bpy,sys,json
from mathutils import Vector
root=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(root));import route
views={i:(t[0],t[1:4]) for i,t in enumerate(route.shots,1)}
p={}
for ob in bpy.data.objects:
 if ob.type!='CAMERA':continue
 k=ob.name.split()[0]
 if len(k)!=3 or k[0] not in ('C','W') or k in ('W00',):continue
 if k[0]=='C' and not k[1:].isdigit():continue
 if k[0]=='W' and not k[1:].isdigit():continue
 m=ob.matrix_world.copy();q=m.to_quaternion();d=ob.data.dof.focus_distance
 if ob.data.dof.focus_object:d=(ob.data.dof.focus_object.matrix_world.translation-m.translation).length
 elif k[0]=='W' and int(k[1:])<=56:d=(m.translation-Vector(views[int(k[1:])][1])).length
 p[k]=[ob.name,[round(i,5) for i in m.translation],[round(i,6) for i in (q@Vector((0,0,-1)))],round(ob.data.lens,3),round(d,4),ob.data.dof.use_dof, bool(ob.animation_data),bool(ob.constraints),ob.data.type]
 if k[0]=='C':print('ORIG',k,p[k][1:])
for s in bpy.data.scenes:
 t=s.world.node_tree
 print('SKY',s.name,t.animation_data.action if t.animation_data else None,t.nodes['Mapping'].inputs[2].path_from_id('default_value'))
 if t.animation_data and t.animation_data.action:
  for layer in t.animation_data.action.layers:
   for strip in layer.strips:
    for bag in strip.channelbags:
     for fc in bag.fcurves:print(fc.data_path,fc.array_index,[(round(k.co.x,3),round(k.co.y,5)) for k in fc.keyframe_points][:4])
(root/'journey24/poses.json').write_text(json.dumps(p,ensure_ascii=False))
