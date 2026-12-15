# SPDX-License-Identifier: GPL-3.0-only
"""Survey actual triangle footprints of fixed paving near new approach steps."""
from pathlib import Path
from functools import lru_cache
import numpy as np,shapely as sh
from scipy.spatial import cKDTree
def near_surface(src,mids,include=False,rad=13):
 src=Path(src);kd=cKDTree(mids);tri=[];ids=[];names=[]
 keys=['drive','verge','foot','paving','gate','reclipCourt0','backfill']
 if include:keys+=['west0','kerb','caps','walled','fence','steps']
 for k in keys:
  f=np.load(src/(k+'.npz'));p=f['p']
  if 't' not in f:
   import json
   tab=json.load(open('surfaces/map.json'))
   f=np.load(Path('surfaces')/tab['西坡 · 顺坡面层'][0])
  t=f['t']
  if k in ('gate','west0','reclipCourt0') and 'm'in f:t=t[f['m']==0]
  names.append(k)
  for j in range(0,len(t),100000):
   a=p[t[j:j+100000]].astype('d')
   nr=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
   ok=(np.abs(nr[:,2])>.62*np.linalg.norm(nr,axis=1))&(np.abs(nr[:,2])>1.e-8)
   a=a[ok];u=a[:,:,:2].mean(1)
   w=np.linalg.norm(a[:,:,:2]-u[:,None,:],axis=-1).max(1)
   keep=kd.query(u,workers=5)[0]<rad+w
   tri.append(a[keep]);ids.append(np.full(int(keep.sum()),len(names)-1,'i'))
 return np.vstack(tri),np.concatenate(ids),np.asarray(names)
class Ground:
 def __init__(self,src,mids,extended=False,rad=13):
  t,self.codes,self.names=near_surface(src,mids,extended,rad)
  self.n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
  self.g=-self.n[:,:2]/self.n[:,2,None];self.b=t[:,0,2]-np.einsum('ij,ij->i',t[:,0,:2],self.g)
  self.v=t;self.tree=sh.STRtree(sh.polygons(t[:,:,:2]))
 def maximum(self,pts,pad=0.003,which=False):
  base=sh.polygons(pts)
  if pad:base=sh.buffer(base,pad,join_style=2)
  a,b=self.tree.query(base)
  inter=sh.intersection(base[a],self.tree.geometries[b])
  xy,k=sh.get_coordinates(inter,return_index=True)
  ii,jj=a[k],b[k]
  z=(self.g[jj]*xy).sum(1)+self.b[jj]
  if which:
   out=np.full((len(self.names),len(pts)),-300.)
   np.maximum.at(out,(self.codes[jj],ii),z)
  else:
   out=np.full(len(pts),-300.)
   np.maximum.at(out,ii,z)
  return out
 def bound(self,q,r=.19):
  # Conservative floor for fills close to paved surfaces.
  a,b=self.tree.query(sh.points(q),predicate='dwithin',distance=r)
  res=np.full(len(q),1e6)
  z=(self.g[b]*q[a]).sum(1)+self.b[b]-np.linalg.norm(self.g[b],axis=1)*r
  ok=self.codes[b]<=7
  np.minimum.at(res,a[ok],z[ok]);return res
@lru_cache(None)
def stable():
 from doorlines import thresholds
 return Ground(Path('model'),np.array([x for _,_,x,*_ in thresholds()]))
def correct(x,d,t,w,H,pitch,dd,turned=False):
 # Never replace a grade-separated structure by soil. Test only the local wearing courses.
 a=np.r_[0,np.cumsum(dd)];arm=a[:-1];leg=a[1:];k=np.arange(1,len(leg)+1)
 b=w*.5+(.013 if turned else 0.);r=.0075 if turned else .0015
 qs=np.stack([x+d*u[:,None]+t*v for u,v in [(arm-r,-b),(arm-r,b),(leg+r,b),(leg+r,-b)]],1)
 levels=stable().maximum(qs)
 return min(pitch,np.min((H-levels-.014)/k))
if __name__=='__main__':
 from toes import collect
 import sys
 src=Path(sys.argv[1]if len(sys.argv)>1 else 'model')
 a=collect(src);p=np.vstack([s.src[:,:,:2] for s in a])
 t=Ground(src,np.array([s.tip for s in a]),True)
 levels=t.maximum(p,0.,True)
 z=np.concatenate([s.Z for s in a])
 for i,row in enumerate(levels):
  ok=np.flatnonzero(row>z-.004)
  print(t.names[i],len(ok),round(max(row-z),3))
  if i>=7 and len(ok)>0:
   ss=np.searchsorted(np.cumsum([s.n for s in a]),ok,side='right')
   print([(a[j].i,a[j].j,a[j].key) for j in np.unique(ss)[:12]])
