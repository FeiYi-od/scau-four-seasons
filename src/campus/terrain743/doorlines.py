# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
def thresholds():
 codes={str(i):sh.from_geojson(g)for i,n,g,*_ in read('blocks.json')}
 for name,(i,q) in read('bases/doors.json').items():
  p=np.array(q).reshape(-1,6,3);rows=[]
  for v in p:
   a=np.unique(v[:,:2],axis=0)
   if len(a)!=4:continue
   center=a.mean(0)
   _,s,vh=np.linalg.svd(a-center,full_matrices=False)
   tangent=vh[0];out=vh[1]
   b=codes[i];a=sh.get_coordinates(sh.shortest_line(b,Point(center)))
   if len(a)==2 and (a[1]-a[0])@out<0:out=-out
   d=np.linalg.norm(a[1]-a[0])
   if d<2.024:continue
   if i=='914297532'and abs(center[0]-71.23)<6.21:continue
   yield i,name,center,out,tangent,s[0]
def doorpoly(c,n,t,w,a=.167):
 return Polygon([c+u*t*(w*.5)+v*n for u,v in ((-1,a),(1,a),(1,-2.19),(-1,-2.19))])
