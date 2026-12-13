# SPDX-License-Identifier: GPL-3.0-only
"""Staggered shore level planting and an irregular wet zone in the surveyed plan."""
from places import *
def shoreline(common,lib):
 r=random.Random(2231);u=r.uniform
 g=section('湿土 · 岸间层',common)
 def place(n,pt,sz):
  ob=add('岸畔 · '+n,lib['PH_'+n],g,pt,u(0,tau),(sz*u(.72,1.21),sz*u(.64,1.16),sz));ob.display_type='BOUNDS'
 def stagger(x,y,dx,dy,n):
  d=V((dx,dy)).normalized();out=V((-d.y,d.x))
  if n=='ningyin' and out.y>0:out=-out
  if n=='hongze' and out.x>0:out=-out
  for i in range(12):
   a=u(-.4,1.15);w=u(.13,1.97)
   pt=V((x,y))+d*a+out*w
   z=max(-.56,min(0,-.55+.39*min(w,.74)+.218*max(0,w-.74)))
   place(r.choice(['fern_02_d','fern_02_b','shrub_03_b_LOD1','shrub_02_a_LOD1','fern_02_c']),(*pt,z-.085),u(.38,1.05))
  for j in range(4):
   w=u(1.86,3.97);pt=V((x,y))+out*w+d*u(-.3,1.3)
   if n=='hongze' and -216<pt.y<-204:continue
   if n=='ningyin' and abs(pt.x+463)<4:continue
   place(r.choice(['shrub_02_b_LOD1','shrub_03_a_LOD1','shrub_02_a_LOD1']),(*pt,-.038),u(.68,1.66))
 for n,pts in jsonload('shore').items():
  for (x,y),(x2,y2) in zip(pts,pts[1:]):
   if n=='ningyin' and -481<x<-448 and 205<y<216:stagger(x,y,x2-x,y2-y,n)
   if n=='hongze' and -839<x<-810 and -237<y<-183 and abs(y+209.38)>4:stagger(x,y,x2-x,y2-y,n)
 for x,y,sz in [(-449,201,1.5),(-458,207,1.35),(-472,209,1.45),(-454,202,1.8),(-467,206,1.37)]:
  place('island_tree_01_LOD1',(x,y,-.14),sz)
 # Thousands of short grass blades share 5 local shapes and alternating growth axes.
 grass=[foliage('湖畔草甸 '+str(i),c,.24) for i,c in enumerate(('77853a','6c7932','8c923e','948337','465615'))]
 patches=[]
 for j in range(5):
  a=Batch()
  for i in range(220):
   s=u(0,tau);dist=u(0,.42);pt=V((cos(s)*dist,sin(s)*dist,-.014));height=u(.062,.21);h=V((0,0,height))
   theta=s+u(-1.5,1.5);v=V((cos(theta),sin(theta),0))*height*u(.12,1);w=V((-sin(theta),cos(theta),.22))*u(.002,.009)
   mid=pt+h*.67+v*.22;end=pt+h*u(.65,1.28)+v;ii=r.randrange(5)
   a.face((pt-w,pt+w,mid+.72*w,mid-.72*w),ii);a.face((mid-.72*w,mid+.72*w,end),ii)
  patches.append(a.finish('草簇 '+str(j),grass,True))
 def clump(x,y,z=-.004,sc=1):
  o=add('沿岸覆草',r.choice(patches),g,(x,y,z),u(0,tau),(sc*1.34,sc*1.23,sc));o.display_type='BOUNDS'
 for i in range(530):
  x=u(-474,-448);y=u(198,214);shore=215.4+min(0,-(x+461)*.55)
  if y>shore-1.93 or y<shore-8:continue
  clump(x,y,sc=u(.7,1.7))
 for s in [-1,1]:
  for i in range(525):
   x=u(11.83,22);y=u(-92,-38)
   if abs(x-18)<.97 or abs(y+74)<.99:continue
   clump(A.x+x*s,A.y+y,sc=u(.55,1.1))
 # Vertical and lateral joint lines in the forecourt. Slight variations in slab aggregate.
 a=Batch();mats=[basic('铺缝 · 花岗岩','70665c',.77)]
 for i in range(-9,10):
  for k in range(16):
   a.cube(i*1.1+u(-.003,.003),-36.55-k*3.88,.0386,.011,3.87,.002)
 for i in range(70):
  a.cube(0,-34.8-i*.9,.0386,20.52,.013,.002)
 add('广场 · 石材拼缝',a.finish('地缝',mats),g,A)
