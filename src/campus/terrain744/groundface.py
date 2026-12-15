# SPDX-License-Identifier: GPL-3.0-only
"""Sample true wearing surfaces under entrances, including partly offset curbs.
Barycentric coordinates refer to the mesh triangle split used by Blender."""
import numpy as np
from pathlib import Path
from scipy.spatial import cKDTree
from contacts import heightbed
class Pavement:
 def __init__(self,path,ground,detailed=False):
  self.local=Path(path) if detailed else None
  self.ground=ground;src=Path(path);v=[];t=[]
  for k in ['drive','verge','foot','paving','gate','west0','reclipCourt0','backfill']+(['apron'] if detailed else []):
   if not(src/(k+'.npz')).is_file():continue
   f=np.load(src/(k+'.npz'))
   p=f['p']
   if 't'in f:idx=f['t']
   elif k=='west0':
    import json
    tab=json.load(open('surfaces/map.json'))
    f=np.load(Path('surfaces')/tab['西坡 · 顺坡面层'][0]);idx=f['t']
   else:raise ValueError(k)
   if k in ('gate','west0','reclipCourt0') and 'm'in f:
    idx=idx[f['m']==0]
   v.append(p[idx])
  u=np.concatenate(v,axis=0).astype('d')
  n=np.cross(u[:,1]-u[:,0],u[:,2]-u[:,0])
  good=(np.abs(n[:,2])>.62*np.linalg.norm(n,axis=1))&(abs(n[:,2])>1e-8)
  self.tri=u[good];self.xy=self.tri[:,:,:2];self.kd=cKDTree(self.xy.mean(1))
  self.A=self.xy[:,0];self.U=self.xy[:,1]-self.A;self.V=self.xy[:,2]-self.A;self.det=n[good,2]
 def __call__(self,p,detail=False):
  p=p.astype('d');ground=heightbed(self.ground,p)
  if self.local is not None:
   from localpatch import local
   ground=local(self.local,self.ground,p)
  out=np.full(len(p),-1.e6)
  for ii in range(0,len(p),4000):
   pts=p[ii:ii+4000];sel=self.kd.query(pts,k=36,workers=1)[1]
   d=pts[:,None,:]-self.A[sel];b=self.U[sel];c=self.V[sel];den=self.det[sel]
   s=(d[:,:,0]*c[:,:,1]-d[:,:,1]*c[:,:,0])/den
   t=(b[:,:,0]*d[:,:,1]-b[:,:,1]*d[:,:,0])/den
   ok=(s>=-2e-6)&(t>=-2e-6)&(s+t<=1.000002)
   a=self.tri[sel,:,2]
   z=(1-s-t)*a[:,:,0]+s*a[:,:,1]+t*a[:,:,2]
   out[ii:ii+len(pts)]=np.where(ok,z,-1.e6).max(1)
  h=np.maximum(out,ground)
  return (h,out>ground,ground) if detail else h
