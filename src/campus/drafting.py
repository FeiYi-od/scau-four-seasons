# SPDX-License-Identifier: MIT
"""Geometry builders with metric east-north coordinates; intermediate is a stream of typed mesh arrays."""
from region import *
from math import sin,cos,atan2,pi,radians,tau,hypot,ceil,sqrt
from array import array
import mapbox_earcut as ear
elev=np.load('build/relief.npy')
def level(x,y):return float(sample(elev,x,y))
def openstage(n):
 global stream
 stream=open('build/'+n+'.bin','wb')
def send(group,name,org,v,tri,ids,keys,info={}):
 v=np.asarray(v,'f4').reshape(-1,3);tri=np.asarray(tri,'i4').reshape(-1,3)
 if not len(tri):return
 assert len(ids)==len(tri) and np.isfinite(v).all(),name
 pickle.dump((group,name,org,v,tri,np.asarray(ids,'i4'),keys,info),stream,protocol=5)
def cap(p):
 rings=[np.array(r.coords)[:-1,:2] for r in [p.exterior,*p.interiors]]
 vs=np.concatenate(rings)
 t=ear.triangulate_float64(vs,np.cumsum([len(r) for r in rings],dtype='u4')).reshape(-1,3)
 return vs,t
class Piece:
 def __init__(self):self.v=array('f');self.t=array('i');self.i=array('i');self.keys={}
 def surf(self,pts,c):
  k=len(self.v)//3
  for a in pts:self.v.extend(a)
  ix=self.keys.setdefault(c,len(self.keys))
  for j in range(1,len(pts)-1):self.t.extend((k,k+j,k+j+1));self.i.append(ix)
 def box(self,x,y,z,a,b,h,c,r=0):
  u=cos(r)*a*.5;v=sin(r)*a*.5;d=sin(r)*b*.5;e=cos(r)*b*.5
  base=[(x-u+d,y-v-e),(x+u+d,y+v-e),(x+u-d,y+v+e),(x-u-d,y-v+e)]
  k=len(self.v)//3
  for w in [z-h*.5,z+h*.5]:
   for X,Y in base:self.v.extend((X,Y,w))
  self.t.extend((k,k+2,k+1,k,k+3,k+2,k+4,k+5,k+6,k+4,k+6,k+7))
  for a in range(4):
   l=k+a;m=k+(a+1)%4;self.t.extend((l,m,m+4,l,m+4,l+4))
  self.i.extend([self.keys.setdefault(c,len(self.keys))]*12)
 def prism(self,g,z0,z1,c,top=None):
  for p in slices(sh.orient_polygons(g)):
   v,t=cap(p);k=len(self.v)//3
   if len(t)==0:continue
   for x,y in v:self.v.extend((x,y,z1))
   self.t.frombytes((t+k).astype('i4').tobytes());self.i.extend([self.keys.setdefault(top or c,len(self.keys))]*len(t))
   if z0==None:continue
   for r in [p.exterior,*p.interiors]:
    pts=list(r.coords)
    for a,b in zip(pts,pts[1:]):self.surf([(*a,z0),(*b,z0),(*b,z1),(*a,z1)],c)
 def finish(self,group,name,org=(0.,0.,0.),info={}):
  send(group,name,org,np.frombuffer(self.v,'f4'),np.frombuffer(self.t,'i4'),self.i,list(self.keys),info)
def scatterface(group,name,g,c,offset=.03,zplane=None,scale=5.8,smooth=False):
 # Adaptive longest-side bisection per triangle so roads and grass remain on the terrain.
 xy=[];it=[];n=0
 for p in slices(g):
  if zplane==None and p.length>55:
   u=sh.constrained_delaunay_triangles(sh.segmentize(p,scale*.92))
   v=sh.get_coordinates(u).reshape(-1,4,2)[:,:3,:].reshape(-1,2)
   t=np.arange(len(v),dtype='i4').reshape(-1,3)[:,::-1]
  else:v,t=cap(p)
  if len(t):xy.append(v);it.append(t+n);n+=len(v)
 if not it:return
 v=np.concatenate(xy);t=np.concatenate(it).astype('i4')
 if zplane==None:
  done=[]
  for k in range(24):
   p=v[t];q=p[:,[1,2,0]]-p;dist=(q*q).sum(2);large=dist.max(1)>scale*scale
   if not np.any(large):break
   done.append(t[~large]);u=t[large];j=dist[large].argmax(1);a,b,d=[u[np.arange(len(j)),(j+s)%3] for s in range(3)]
   e=np.arange(len(a),dtype='i4')+len(v)
   v=np.concatenate((v,(v[a]+v[b])*.5));t=np.vstack([np.stack((a,e,d),1),np.stack((e,b,d),1)])
  t=np.concatenate(done+[t])
 z=sample(elev,v[:,0],v[:,1])+offset if zplane==None else np.full(len(v),zplane)
 send(group,name,(0,0,0),np.column_stack((v,z)),t,np.zeros(len(t),'i4'),[c],{'smooth':smooth})
def rectaxis(p):
 a,b,c,d=list(p.minimum_rotated_rectangle.exterior.coords)[:4]
 if math.dist(a,b)<math.dist(b,c):a,b,c=b,c,d
 return math.dist(a,b),math.dist(b,c),atan2(b[1]-a[1],b[0]-a[0])
