"""Read evaluated R69 bike poses only. Run with Blender in background."""
from pathlib import Path
import bpy,numpy as np
s=bpy.context.scene;s.frame_set(72)
root=s.objects['R60 · 小蓝']
T=np.linalg.inv(np.asarray(root.matrix_world))
eye=(T@np.asarray(s.objects['A · 小蓝骑行 · 眼位'].matrix_world))[:3,3];eye[1]=0.
E=np.eye(4);E[:3,:3]=[[0,-1,0],[1,0,0],[0,0,1]];E[:3,3]=-E[:3,:3]@eye
xf=E@T
parts=[]
for n in ['R60 · 小蓝','R64 · 左臂','R64 · 右臂']:
 for o in bpy.data.collections[n].all_objects:
  if o.type!='MESH' or o.hide_render:continue
  if n!='R60 · 小蓝':
   if o.data.shape_keys:parts.append((o,24))
  elif any(t in o.name for t in [' / throttle /',' / br /',' / bl /','制动杆 · 端头露底']):parts.append((o,22))
for ob,kind in parts:
 if kind==22:
  dec=ob.modifiers.new('WebGL · reduction','DECIMATE')
  dec.ratio=(.22 if '/ throttle /' in ob.name else .8 if '/ br /' in ob.name or '/ bl /' in ob.name else .68)
  dec.use_collapse_triangulate=True
bpy.context.view_layer.update()
def vertices():
 bpy.context.view_layer.update()
 dg=bpy.context.evaluated_depsgraph_get()
 vec=[]
 for o,part in parts:
  ob=o.evaluated_get(dg)
  m=ob.to_mesh()
  v=np.empty((len(m.vertices),3),dtype='f')
  m.vertices.foreach_get('co',v.ravel())
  q=xf@np.asarray(ob.matrix_world)
  vec.append(v@q[:3,:3].T+q[:3,3])
  ob.to_mesh_clear()
 return vec
rest=vertices()
for (o,part),v in zip(parts,rest):print('range',o.name, np.round(v.min(0),3),np.round(v.max(0),3))
root.animation_data_clear()
def pose(throttle,cover,brake):
 for k,v in [('throttle',throttle),('cover_brake',cover),('brake',brake)]:root[k]=float(v)
 root.update_tag();bpy.context.view_layer.update()
 q=vertices()
 print('pose',throttle,cover,brake, 'deltas mm',np.round([np.linalg.norm(v-u,axis=1).max()*1000 for v,u in zip(q,rest)],1))
 return np.concatenate(q)
poses=[pose(1,0,0),pose(0,0,0)]+[pose(0,x/6,0) for x in range(1,7)]+[pose(0,1,x/4) for x in range(1,5)]
np.savez(Path(__file__).with_name('poses.npz'),vr=np.concatenate(rest),pose=poses,part=np.concatenate([np.full(len(v),t) for v,(o,t) in zip(rest,parts)]))
