# SPDX-License-Identifier: GPL-3.0-only
import bpy as b,numpy as np,sys,json
from pathlib import Path
D=Path(__file__).resolve().parent
import os
folder={'mosaic':'','original':'原旗版','red':'教官团红旗版','white':'教官团白旗版'}[os.environ.get('YUKI_EDITION') or 'mosaic']
b.ops.wm.open_mainfile(filepath=str(D.parent/folder/'雪风号.blend'))
sc=b.context.scene;obs=sc.objects
tot=0;pts=[];turn=[];limits=[]
for o in obs:
 if o.type!='MESH' or o.name=='摄影棚地面':continue
 d=o.data
 assert not d.validate(),o.name
 tot+=len(d.loop_triangles)
 a=np.empty(len(d.vertices)*3,dtype='f4')
 d.vertices.foreach_get('co',a)
 p=a.reshape(-1,3)@np.array(o.matrix_world.to_3x3()).T+np.array(o.matrix_world.translation)
 pts.append(p)
ps=np.vstack(pts);np.save(D/'world.npy',ps)
print('World',tot,ps.min(0),ps.max(0))
sweep=[]
for name,x,y,z,angle,limit in json.loads((D/'bases.json').read_text()):
 # Overbound rigid pitch & yaw in the horizontal plane by a circle per assembly.
 pre='Rig_'+name
 radius=0
 yaw=obs[pre+'_Yaw']
 for ob in yaw.children_recursive:
  if ob.type!='MESH':continue
  vs=np.array([v.co[:] for v in ob.data.vertices])
  if ob.parent==yaw:
   radius=max(radius,float(np.linalg.norm(vs[:,:2],axis=1).max()))
  else:
   pitch=ob.parent if '_Pitch' in ob.parent.name else ob.parent.parent
   d=np.hypot(vs[:,0],vs[:,2])+.3
   dist=np.hypot(d+abs(pitch.location.x),np.abs(vs[:,1])+abs(pitch.location.y))
   radius=max(radius,dist.max())
 sweep.append([x,y,float(radius)])
 tips=[ob for ob in yaw.children_recursive if '_Tip' in ob.name]
 assert len(tips)==(2 if name[0]=='M' else 3 if int(name[1:])<=5 else 1)
 turn+=tips
assert len(turn)==35
(D/'swing.json').write_text(json.dumps(sweep))
def positions(f):
 sc.frame_set(f);return np.array([o.matrix_world.translation[:] for o in turn])
st=positions(1);rt=positions(70);fire=positions(83);last=positions(180)
err=np.linalg.norm(st-last,axis=1).max();print('Pose validation 35 tips',err,flush=True)
assert err<1e-5 and np.all(np.linalg.norm(st-rt,axis=1)>.01) and np.all(np.linalg.norm(fire-rt,axis=1)>.04)
print('Complete',tot,flush=True)
