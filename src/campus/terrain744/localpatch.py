# SPDX-License-Identifier: GPL-3.0-only
"""Adaptive terrain cells. Keep the original R60 vertex order and material
assignment. Only cells intersecting a local cut/fill gain detail. One ring of
transition triangles conforms to the original grid. No duplicate terrain."""
from pathlib import Path
from functools import lru_cache
import numpy as np
from contacts import grid,heightbed
from base74 import nr,nc
N=16
W=(nc-1)*N+1
def code(xy):
 g=np.rint((xy-np.array([-1779.,1269.]))*np.array([.5*N,-.5*N])).astype('i')
 return g[:,1]*W+g[:,0]
def coord(ids):
 return np.c_[np.remainder(ids,W)*2./N-1779.,1269.-(ids//W)*2./N]
def corner(cell):
 return (cell//(nc-1))*W*N+(cell%(nc-1))*N
def rind(mask):
 # In local lattice coordinates the two parent triangles are
 # top left, bottom left, top right / bottom left, bottom right, top right.
 # Fan from the interior to each boundary segment to retain the coarse diagonal.
 pts=np.array([[0,0],[0,N],[N,0],[N,N]],int)
 tris=[];mat=[]
 for side,(v,links) in enumerate([([0,1,2],[8,0,1]),([2,1,3],[0,4,2])]):
  if not any(mask&k for k in links):tris.append(pts[v]);mat.append(side);continue
  poly=[]
  for j,link in enumerate(links):
   a,b=pts[v[j]],pts[v[(j+1)%3]]
   if mask&link:poly.extend(a+(b-a)*np.arange(N)[:,None]//N)
   else:poly.append(a)
  c=np.rint(pts[v].mean(0)).astype('i')
  for a,b in zip(poly,poly[1:]+poly[:1]):tris.append(np.stack([a,b,c]));mat.append(side)
 p=np.stack(tris)
 return p[:,:,0]+p[:,:,1]*W,np.array(mat)
def build(bed,indices,Z,out):
 # Include all cells that share a changed vertex. No changed point is on
 # an exterior boundary, so the transition ring has its original height.
 gx=indices%W;gy=indices//W
 cells=np.unique(np.concatenate([((gy-y)//N)*(nc-1)+(gx-x)//N for x in [0,1]for y in [0,1]]))
 assert min(cells)>nc+1 and max(cells)<(nc-1)*(nr-2)-2
 size=(nr-1)*(nc-1);active=np.zeros(size,'?');active[cells]=True
 mask=np.zeros(size,'u1')
 for j,delta in enumerate([1-nc,1,nc-1,-1]):mask[cells-delta]|=1<<j
 mask[cells]=0
 band=np.flatnonzero(mask)
 # Model each 2m cell in metres with the same SE-NE-SW diagonal as the base.
 root=corner(cells)
 ox,oy=np.meshgrid(np.arange(N),np.arange(N));q=ox.ravel()+oy.ravel()*W
 p0=root[:,None]+q[None,:]
 tri=[];mat=[]
 for i,d in enumerate([(0,W,1),(1,W,W+1)]):
  tri.append((p0[:,:,None]+np.asarray(d,dtype='i')).reshape(-1,3))
  x=(ox+oy+i>=N);mat.append((cells[:,None]+size*x.ravel()[None]).ravel())
 # The second half of a mini-cell on the parent diagonal belongs to the far side.
 for value in np.unique(mask[band]):
  pick=band[mask[band]==value]
  t,sub=rind(value);tri.append((corner(pick)[:,None,None]+t).reshape(-1,3))
  mat.append((pick[:,None]+size*sub[None]).ravel())
 lattice=np.vstack(tri).astype('i')
 parents=np.concatenate(mat).astype('i')
 removed=np.unique(np.r_[cells,cells+size,band,band+size]).astype('i')
 assert np.array_equal(np.unique(parents),removed)
 keys,it=np.unique(lattice,return_inverse=True);pts=coord(keys)
 tags=(keys%W%N==0)&(keys//W%N==0)
 coarse=keys[tags]//W//N*nc+(keys[tags]%W)//N
 add=np.arange((~tags).sum(),dtype='i')+nc*nr
 globalidx=np.empty(len(keys),'i');globalidx[tags]=coarse;globalidx[~tags]=add
 orig=heightbed(bed,pts)
 ix=np.searchsorted(keys,indices)
 assert (keys[ix]==indices).all()
 orig[ix]=Z
 p=np.c_[pts,orig].astype('f')
 it=it.reshape(-1,3).astype('i')
 # Check mesh orientation, exact plan area per replaced coarse triangle and boundary.
 v=pts[it];a=v[:,1]-v[:,0];b=v[:,2]-v[:,0]
 area=.5*(a[:,0]*b[:,1]-a[:,1]*b[:,0]);assert area.min()>0
 kx=np.searchsorted(removed,parents)
 assert np.max(abs(np.bincount(kx,weights=area)-2.))<1.e-8
 corners=np.arange(N+1);cu=(corners[:,None]*W+corners[None]).ravel()
 map0=np.searchsorted(keys,root[:,None]+cu).astype('i')
 assert (keys[map0]==root[:,None]+cu).all()
 np.savez_compressed(out/'relief744.npz',p=p,t=it,gid=globalidx,cells=cells.astype('i'),address=map0,removed=removed,src=parents)
 print('adaptive',len(cells),'transition',len(band),'new pts',len(add),'faces',len(it),'net add',len(it)-len(removed))
class Grade:
 def __init__(self,src):
  d=np.load(Path(src)/'relief744.npz');cells=d['cells']
  self.index=np.full((nr-1)*(nc-1),-1,'i');self.index[cells]=np.arange(len(cells))
  self.z=d['p'][d['address'],2].astype('d')
 def query(self,bed,p):
  value=heightbed(bed,p)
  u=(p[:,0]+1779)*.5;v=(1269.-p[:,1])*.5
  # Correct the precision before taking a cell number in projections near grid lines.
  if p.dtype.itemsize<8:
   u=(p[:,0].astype('d')+1779)*.5;v=(1269.-p[:,1].astype('d'))*.5
  col=np.floor(u).astype('i').clip(0,nc-2);row=np.floor(v).astype('i').clip(0,nr-2)
  k=self.index[row*(nc-1)+col];sel=np.flatnonzero(k>=0)
  if not len(sel):return value
  u=((u[sel]-col[sel])*N).clip(0,N);v=((v[sel]-row[sel])*N).clip(0,N)
  ix=np.minimum(np.floor(u).astype('i'),N-1);iy=np.minimum(np.floor(v).astype('i'),N-1)
  x=u-ix;y=v-iy;rev=x+y>1
  a=iy*(N+1)+ix;ii=k[sel]
  value[sel]=self.z[ii,a+rev*(N+2)]*abs(1-x-y)+self.z[ii,a+1]*np.where(rev,1-y,x)+self.z[ii,a+N+1]*np.where(rev,1-x,y)
  return value
@lru_cache(6)
def here(d):
 return Grade(d) if (Path(d)/'relief744.npz').is_file()else None
def local(src,bed,p):
 g=here(str(src));return g.query(bed,p)if g is not None else heightbed(bed,p)
