# SPDX-License-Identifier: GPL-3.0-only
"""Extract actual water-plane rings and coverage of the legacy solids."""
import os,sys,json,bpy,numpy as np
from pathlib import Path
d=bpy.data;b=Path(os.environ['T']);target=b/'baselines'
target.mkdir(exist_ok=True)
lookup={}
for j,k in enumerate(['湖上风 · hongze','湖上风 · ningyin','竹园宾馆北侧水面','鄱阳湖湿地','鄱阳湖 · 西','西湖','昭阳湖','bed','mud','湖上风 · ningyin · 夏荷']):
 o=d.objects.get(k)
 if not o:continue
 p=np.zeros((len(o.data.vertices),3),dtype='f');t=np.zeros((len(o.data.loop_triangles),3),dtype='i')
 o.data.vertices.foreach_get('co',p.ravel());o.data.loop_triangles.foreach_get('vertices',t.ravel())
 m=np.array(o.matrix_world);p=p@m[:3,:3].T+m[:3,3]
 a=p[t];ab=a[:,1]-a[:,0];ac=a[:,2]-a[:,0];area=.5*(ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0])
 print(k,len(t),p.min(0).round(3),p.max(0).round(3), 'area', round(area.sum(),2),round(np.abs(area).sum(),2),flush=True)
 if k in ('mud','bed'):
  np.savez(target/(k+'.npz'),p=p.astype('f'),t=t)
 else:
  edges=np.sort(np.stack([t,t[:,[1,2,0]]],axis=2).reshape(-1,2),axis=1)
  pairs,n=np.unique(edges,axis=0,return_counts=True)
  cut=p[pairs[n==1],:2]
  lookup[k]=str(j)+'.npz';np.savez(target/lookup[k],edge=cut.astype('f'))
(target/'index.json').write_text(json.dumps(lookup,ensure_ascii=False))
