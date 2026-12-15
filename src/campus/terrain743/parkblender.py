# SPDX-License-Identifier: GPL-3.0-only
"""Preserve every bike's type, materials, helmet, point index and links.
Only apply world translation and a rigid three-axis rotation."""
import bpy as b,json,numpy as np
from mathutils import Vector
def apply(F):
 src=json.loads((F/'curbbase/posed743.json').read_text())
 z=np.load(F/'model/cycle743.npz');pos=z['pos'];rot=z['rot']
 names={}
 for l,(n,i,k,p,r,s) in enumerate(src):
  o=b.data.objects[n]
  if i>=0:
   names.setdefault(n,{})[i]=l
  else:
   assert not o.parent and not o.constraints and not o.animation_data
   assert np.linalg.norm(o.delta_rotation_euler)<.0001
   o.location=Vector(pos[l])-o.delta_location
   o.rotation_mode='XYZ'
   o.rotation_euler=rot[l].tolist()
   o['R74.3 · 校道接地']='两轮与脚撑'
 for n,d in names.items():
  o=b.data.objects[n];a=o.data
  assert len(a.vertices)==len(d)and set(d)==set(range(len(d)))and a.users==1
  ids=[d[i]for i in range(len(d))]
  a.vertices.foreach_set('co',pos[ids].astype('f').ravel())
  a.attributes['Rotation'].data.foreach_set('vector',rot[ids].astype('f').ravel())
  a.update()
  o['R74.3 · 校道接地']=len(ids)
 print('cycle poses applied',len(src),len(names),flush=True)
