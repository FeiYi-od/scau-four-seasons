# SPDX-License-Identifier: GPL-3.0-only
"""Support queries on final campus ground and paved surfaces near bicycles."""
from base74 import *
from contacts import heightbed
from scipy.spatial.transform import Rotation
from collections import Counter
from functools import lru_cache
from time import time
import csv
P=ROOT/'curbbase'
M=ROOT/'model'
rows=read(P/'posed743.json')
names=[r[0]for r in rows]
labels=np.array(['校道' if r[1]>=0 else '共享' if r[0].startswith('R57') else '专模' for r in rows])
ids=np.arange(len(rows));xy0=np.array([r[3]for r in rows]);ang0=np.array([r[4]for r in rows]);scale=np.array([r[5]for r in rows]);N=len(rows)
class Shape:
 def __init__(self,src):
  self.parts=[];self.feet=[];self.foot0=[]
  for side in [-1,1,0]:
   if side:s=src[(src[:,0]*side>.284)&(np.abs(src[:,1])<.109)]
   else:s=src[(np.abs(src[:,1])>.109)&(src[:,2]<.113)]
   z0=s[:,2].min();s=s[s[:,2]<z0+.044]
   # Retain real heel vertices. Repeated template vertices have no effect.
   s=np.unique(np.round(s,6),axis=0)
   if len(s)>7:
    from scipy.spatial import ConvexHull
    try:s=s[ConvexHull(s).vertices]
    except Exception:pass
   self.parts.append(s)
   f=s[s[:,2]<z0+.0028]
   if side:self.feet.append([*f[:,:2].mean(0),z0])
   self.foot0.append(len(s))
  self.feet=np.array(self.feet)
  self.p=np.concatenate(self.parts)
  self.sid=np.repeat([0,1,2],self.foot0)
  # Keep a true convex envelope of each template for pose/obstacle tests.
  from scipy.spatial import ConvexHull
  self.hull=src[ConvexHull(src).vertices]
  self.wheel=src[(src[:,2]<.164)]
  self.wheel=self.wheel[ConvexHull(self.wheel).vertices]
  self.size=src.max(0)-src.min(0)
@lru_cache
def templates():
 f=np.load(P/'cycle_hulls.npz')
 return {n:Shape(f[n].astype('d')) for n in f.files}
@lru_cache
def feet0():
 q=templates();return np.stack([q[r[2]].feet for r in rows])*scale[:,None,:]
def transfer(q,euler):
 a=Rotation.from_euler('xyz',euler).as_matrix();return q@a.transpose(0,2,1)
def calculate(src,anchors=None):
 T=Path(src)
 def one(name):
  with np.load(T/(name+'.npz')) as z:return z['p'][z['t']]
 cloud=[];names=[];lab=[]
 near=cKDTree(xy0[:,:2] if anchors is None else anchors[:,:2])
 def register(v,n):
  if not len(v):return
  u=v[:,:,:2].astype('d')
  mid=u.mean(1)
  radius=np.sqrt(((u-mid[:,None,:])**2).sum(2).max(1))
  use=near.query(mid,workers=4)[0]<13+radius
  if use.any():
   x=v[use];area=np.cross(x[:,1]-x[:,0],x[:,2]-x[:,0])
   x=x[np.abs(area[:,2])>.58*np.linalg.norm(area,axis=1)]
   if len(x):
    cloud.append(x);lab.append(np.full(len(x),len(names),'i'));names.append(n)
 for n in ('drive','verge','paving','foot','gate','reclipCourt0','reclipCourt1','sportsS','backfill'):
  register(one(n),n)
 for k in sorted(read('model/sediment.json').values()):
  if k.startswith('inlet'):register(one(k),k)
 f=np.load(T/'courts743.npz' if (T/'courts743.npz').exists() else P/'terraces743.npz')
 for n in f.files:register(f[n],n)
 return np.concatenate(cloud).astype('d'),np.concatenate(lab),np.array(names+['土面'])
class Floor:
 def __init__(self,src=M,anchors=None):
  src=Path(src)
  self.path=src
  self.bed=np.load(src/'bed.npy') if (src/'bed.npy').is_file() else np.load(src/'final.npz')['bed']
  self.v,self.labels,self.layer=calculate(src,anchors)
  self.tree=sh.STRtree(sh.polygons(self.v[:,:,:2]))
  self.hard=np.array([not (x.startswith('inlet')or x=='土面')for x in self.layer])
  print('ground',len(self.v),len(self.layer),flush=True)
 def z(self,arr,labels=False):
  shape=arr.shape[:-1];out=np.empty(np.prod(shape),'d')
  who=np.full(len(out),-1,'i')
  for j in range(0,len(out),40000):
   p=arr.reshape(-1,arr.shape[-1])[j:j+40000,:2]
   from localpatch import local
   h=local(self.path,self.bed,p)
   a,b=self.tree.query(sh.points(p))
   if len(a):
    u=self.v[b,0];d=self.v[b,1]-u;e=self.v[b,2]-u;w=p[a]-u[:,:2]
    def cr(q,r):return q[:,0]*r[:,1]-q[:,1]*r[:,0]
    den=cr(d,e);i=cr(w,e)/den;l=cr(d,w)/den
    ok=(i>=-1.e-7)&(l>=-1.e-7)&(i+l<1.0000001)
    val=(u[:,2]+i*d[:,2]+l*e[:,2])[ok]
    aa=a[ok];np.maximum.at(h,aa,val)
    if labels:
     match=h[aa]==val
     who[j+aa[match]]=self.labels[b[ok][match]]
   out[j:j+len(p)]=h
  return (out.reshape(shape),who.reshape(shape)) if labels else out.reshape(shape)
def initialcheck(floor):
 q=xy0[:,None,:]+transfer(feet0(),ang0)
 zh,who=floor.z(q,True)
 dz=q[:,:,2]-zh
 for label in ['校道','共享','专模']:
  m=(labels==label);dv=dz[m];d=np.abs(dv).max(1)
  print(label,'n',m.sum(),'above',sum((dv>.04).any(1)),'below',sum((dv<-.04).any(1)),'gap',np.percentile(d,[0,50,75,95,99,100]).round(3),'slope',np.percentile(np.abs(np.diff(zh[m],axis=1)),[50,95,100]).round(2))
  print(Counter(floor.layer[who[m].ravel()].tolist()).most_common(7))
  for i in np.where(m)[0][np.argsort(-d)[:4]]:print(i,names[i],xy0[i].round(2),dv[ids[m]==i].round(2),floor.layer[who[i]])
 for i in np.flatnonzero((xy0[:,0]>601)&(xy0[:,0]<610)&(xy0[:,1]>249)&(xy0[:,1]<256)):print('case',i,names[i],xy0[i],dz[i],floor.layer[who[i]])
if __name__=='__main__':initialcheck(Floor())
