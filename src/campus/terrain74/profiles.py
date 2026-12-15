# SPDX-License-Identifier: GPL-3.0-only
"""Centre profiles in local metres. All intermediate grade-control points are
tunable estimates, not measured bridge or highway levels."""
from cross import *
from scipy.interpolate import PchipInterpolator as spline
from shapely.ops import substring
def tie(l):
 return r(*np.asarray(l.coords)[[0,-1]].T)+.135
def g(i):return ls[i]
for i in bridges|{283585449,653664023}:
 ls[i]=linemerge([LineString(a['xy'])for a in roads if a['id']==i])
# Southern and northern cloverleaf. Routes with common non-ground abutments
# share one height. This is a deliberately separate layer to the Wushan lanes.
ramp={
 205491392:[(92,2.85),(144,1.53)],
 196816734:[(0,4.68),(83,5.93),(175,7.42),(240,7.15),(340,4.79),(414,2.22)],
 123630264:[(13,-.45),(24,.05),(35,.07),(46,-.18)],
 123630282:[(26,-.15),(37,-.22)],
 123630306:[(53,-.44),(104,-.18)],
 123630276:[(0,4.68),(68,5.96),(88,5.97),(-1,5.12)],
 1557640946:[(-1,4.68)],645864182:[(0,5.12),(32,3.61)],
 442162171:[(80,2.23),(159,2.69),(207,2.33)],
 442162173:[(94,2.34),(139,2.67),(218,2.22)],
 123630316:[(47,11.62),(91,14.58),(158,16.8),(196,16.94),(267,15.65)],
 442159759:[(73,15.16),(135,16.85),(195,16.29),(243,14.23)],
 123630274:[(36,10.53),(68,12.10),(96,12.60),(164,11.72),(212,11.54),(234,11.02)],
 205488201:[(22,8.05),(85,11.58),(146,13.99),(181,13.95),(213,12.79)],
 442163183:[(71,.07),(132,-.25),(211,-5.1)],
 442163184:[(103,-5.10),(187,-.35),(248,.05)]}
fast=spline([-950,-833,-725,-663,-610,-564,-482,-449,-404,-304,-212,-93,-19,31,71,146,248,354,445,510,563,625,730,874,958,1008,1098,1220,1270],
 [-5,-.5,3.47,5.4,7.28,7.59,6.985,7.72,7.15,9.15,7.69,3.18,3.15,3.81,3.76,.83,1.44,1.3,1.12,.69,.27,-.05,-4.4,-7.85,-6.65,-6.61,-9.05,-10.30,-10.50])
def func(i):
 l=ls[i];a,b=tie(l)
 if i<0:return lambda u:fast(sh.get_coordinates(sh.line_interpolate_point(l,np.atleast_1d(u)))[:,1])
 if i==0:return lambda u:r(*sh.get_coordinates(sh.line_interpolate_point(l,np.atleast_1d(u))).T)+.146
 if i in (188244779,853584765):
  # A flatter crown improves clearance across the full footprint of both decks.
  return lambda u:blend(a,b,smooth(u/l.length))+6.236*np.sin(np.clip(u*np.pi/l.length,0,np.pi))**1.64
 if i in (283585449,653664023):
  if i==283585449:
   return spline([0,4.7,9.5,22,38,68,114,177,l.length],[a-.019,a-.004,6.316,7.15,8.17,8.78,7.62,4.63,b])
  return spline([0,81,139,l.length-67,l.length-38,l.length-22,l.length-9.5,l.length-4.7,l.length],[a,4.62,7.7,8.78,8.17,7.15,6.316,b-.004,b-.019])
 if i in bridges:
  arch={205495144:.31,613986242:.41,693481411:.76,856284160:.53,962341680:.36}
  if ids[i]['tags']['highway']=='footway':a-=.119;b-=.119
  return lambda u:blend(a,b,u/l.length)+arch.get(i,.5)*np.sin(u*np.pi/l.length)
 m={0:a,l.length:b}
 for v,h in ramp[i]:m[v if v>=0 else l.length]=h
 return spline(sorted(m),[m[t] for t in sorted(m)])
def check():
 results=[]
 for i,l in ls.items():
  p=func(i);u=np.linspace(0,l.length,201);z=p(u)
  xx,yy=sh.get_coordinates(sh.line_interpolate_point(l,u)).T
  results.append([i,l.length,z[0],z[-1],z.min(),z.max(),100*np.max(np.abs(np.gradient(z,u)))])
  if results[-1][-1]>8:print('grade',i,round(results[-1][-1],2))
 with open('model/profiles.csv','w',encoding='utf-8-sig') as f:
  wr=csv.writer(f);wr.writerow(['键','长度','起点','终点','最低','最高','最大纵坡%']);wr.writerows(results)
 gaps=[]
 for j,(i,l) in enumerate(ls.items()):
  for k,b in list(ls.items())[:j]:
   for u in sh.get_coordinates(l.intersection(b)):
    t=l.project(Point(u));s=b.project(Point(u))
    if min(t,l.length-t,s,b.length-s)<1:continue
    a0=func(i)(np.array([t]))[0];b0=func(k)(np.array([s]))[0]
    delta=abs(a0-b0);gaps.append([i,k,*u,a0,b0,delta])
    if delta<5.27:print('tight',i,k,round(delta,2))
 print('gap',len(gaps),np.round(np.min(np.asarray(gaps)[:,-1]),2))
 with open('model/gaps.csv','w',encoding='utf-8-sig')as f:
  wr=csv.writer(f);wr.writerow(['上跨或下穿 A','上跨或下穿 B','X','Y','A面','B面','路面标高差']);wr.writerows(gaps)
if __name__=='__main__':check()
