# SPDX-License-Identifier: GPL-3.0-only
"""Barycentric query on the exposed dry bank, never on the hidden excavation."""
from base74 import *
from contacts import heightbed
class Triangles:
 def __init__(self,path='model',include=('inlet',),limit=None):
  parts=[]
  for nm in sorted(read('model/sediment.json').values()):
   if not nm.startswith(include):continue
   f=np.load(Path(path)/(nm+'.npz'))
   v=f['p'][f['t']].astype('d')
   parts.append(v)
  self.v=np.concatenate(parts)
  self.g=sh.STRtree(sh.polygons(self.v[:,:,:2]))
 def __call__(self,q,fill=np.nan):
  z=np.full(len(q),fill,dtype='d')
  for start in range(0,len(z),85000):
   p=q[start:start+85000,:2]
   j,i=self.g.query(sh.points(p))
   j2=j+start
   o=self.v[i,0];a=self.v[i,1]-o;b=self.v[i,2]-o;d=p[j]-o[:,:2]
   def cross(r,s):return r[:,0]*s[:,1]-r[:,1]*s[:,0]
   det=cross(a,b)
   u=cross(d,b)/det;v=cross(a,d)/det
   ok=(u>-.0000005)&(v>-.0000005)&(u+v<1.0000005)
   z[j2[ok]]=(o[:,2]+u*a[:,2]+v*b[:,2])[ok]
  return z
