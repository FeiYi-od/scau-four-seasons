# SPDX-License-Identifier: GPL-3.0-only
from places import *
from math import exp
def extend(common,lib,mats):
 import horizon
 horizon.make(common,lib)
def litter(seasons):
 r=random.Random(402);u=r.uniform
 mats=[foliage('落英 · '+str(i),v,.32) for i,v in enumerate(['dc78a5','fdd2e0','ffeeda','f6c225','c59628','d2803a','b14116','926032'])]
 for phase in [0,2,3]:
  g=section(('稻香花落','夏','异木棉落花','落杉 · 水面')[phase],seasons[phase]);a=Batch()
  count=(15700,0,2900,3600)[phase]
  for i in range(count):
   if phase==0:
    x=r.choice([-1,1])*(11+u(-1,1)*(r.random()**.72)*19);y=u(-90,-35);coord=A+V((x,y,.048 if abs(x)<11.6 else .029))
    mat=r.choice([3,3,4,3,2]) if abs(x)<18 else r.randrange(3)
   elif phase==2:
    x=r.choice([-1,1])*u(10,18);y=u(-11,28);coord=G+V((x,y,.16 if abs(x)>14.55 else .054));mat=r.randrange(3)
   else:
    t=u(-13,15);coord=V((-813+u(2,24),-211+t,-.545));mat=r.randrange(5,8)
   t=u(0,tau);q=V((cos(t),sin(t),0))*u(.026,.061);w=V((-q.y,q.x,0))*(.097 if phase==3 else u(.19,.46));a.face([coord,coord+q*.4+w,coord+q+V((0,0,u(.001,.011))),coord+q*.57-w],mat)
  add('地表凋落物',a.finish('卷边落瓣',mats),g)
  if phase==3:continue
  paths=[]
  for j in range(8):
   a=Batch()
   for i in range(9):
    z=u(-.3,.3);p=V((u(-.55,.55),u(-.5,.5),z));q=V((u(-.021,.021),.034,.01));w=V((.012,0,u(-.005,.008)));a.face([p,p+q*.46+w,p+q,p+q*.52-w],r.randrange(4 if not phase else 3))
   paths.append(a.finish('随风花瓣',mats))
  for j in range(78):
   p=(A if phase==0 else G)+V((r.choice([-1,1])*u(9,22),u(-85,-38) if not phase else u(-20,24),u(4,8)))
   ob=add('飘落 · '+str(j),r.choice(paths),g);off=r.random()*tau;rate=u(.38,.95);st=u(-2,9)
   for t in range(-6,20):
    z=p.z-max(t-st,0)*rate
    ob.location=p+V((max(t-st,0)*.27+.41*sin(t*1.35+off),.42*cos(t*1.49+off),max(-.72,z)-p.z))
    ob.rotation_euler=(t*rate,off+sin(t*1.16),off+t*.44)
    ob.keyframe_insert('location',frame=t*24+1);ob.keyframe_insert('rotation_euler',frame=t*24+1)
