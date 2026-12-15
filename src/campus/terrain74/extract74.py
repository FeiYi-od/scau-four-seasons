# SPDX-License-Identifier: GPL-3.0-only
import bpy as b, os, json,collections,sys
from pathlib import Path
import numpy as np
folder=Path(os.environ['T'])/'initial';folder.mkdir(exist_ok=True)
db=json.load(open(folder.parent/'inventory.json'))
pick={}
for name,r in db.items():
 if r[1]!='MESH' or r[3]:continue
 group=r[0];B=r[11]
 if not ('路网'in group or '桥隧与快速路'in group or '地形与水系'in group or '校外环境'in group or name.startswith('林荫 · ') or ((B[3]-B[0]>95 or B[4]-B[1]>95) and r[12]<1900000 and r[13]<3)):continue
 o=b.data.objects[name]
 p=np.empty((len(o.data.vertices),3),'f');o.data.vertices.foreach_get('co',p.ravel())
 m=np.asarray(o.matrix_world,dtype='f')
 if not np.allclose(m,np.eye(4)):p=p@m[:3,:3].T+m[:3,3]
 a={'p':p}
 if ('路网'in group or '桥隧与快速路'in group or '地形与水系'in group) and len(p)<1000000:
  f=o.data.loop_triangles
  t=np.empty((len(f),3),'i');f.foreach_get('vertices',t.ravel());a['t']=t
  mats=np.empty(len(f),'i');f.foreach_get('material_index',mats);a['m']=mats
 if '桥隧与快速路'in group:
  e=np.empty((len(o.data.edges),2),'i');o.data.edges.foreach_get('vertices',e.ravel());a['e']=e
 path=str(len(pick))+'.npz';pick[name]=path
 np.savez(folder/path,**a)
(folder/'map.json').write_text(json.dumps(pick,ensure_ascii=False,indent=2))
print(len(pick),'source meshes',flush=True)
