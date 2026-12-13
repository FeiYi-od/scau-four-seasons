# SPDX-License-Identifier: GPL-3.0-only
"""Yuehan Road. Bind surface details to actual tree openings and lamp geometries, metres."""
from math import pi,tau,sin,cos
import random,bpy
from mathutils import Vector as V,Matrix as M
from avenue24 import tr,loc,dust
from arena.gym import Fabric,material,FINISH
D=bpy.data
def apply():
 c=D.collections['五山 · 粤汉路步道 26'];m=Fabric(c)
 r=random.Random(712230);u=r.uniform;ci=tr.inverted()
 shades={'压边26':('888373',.82,.0),'暖石26':('b3aa94',.75,.0),'浇水26':('51412f',.9,.0),'松土26':('67543d',.9,.0),'原土26':('796046',.92,.0),'卡箍26':('6d716b',.44,.62),'灯柱26':('b2b0a7',.42,.33),'锈斑26':('645342',.62,.35),'格栅26':('585650',.49,.77),'渗水26':('1d1b18',.91,.07)}
 FINISH.update(shades)
 for k in list(shades)[:5]:dust(material(k),2.6,94.)
 m.part('树池 · 分瓣压边与腐殖质')
 ob=D.objects['粤汉路 · 羽状复叶及老叶基'];me=ob.data
 pits=[ci@ob.matrix_world@p.center for p in me.polygons if len(p.vertices)==30 and p.normal.z>.9 and '根围' in me.materials[p.material_index].name]
 assert len(pits)==4,[tuple(v) for v in pits]
 for x,y,z in pits:
  off=u(0,.85)
  def polar(t,a,h):return (x+cos(a)*t,y+sin(a)*t,z+h)
  def patch(ri,ro,a,b,h,mat):
   pts=[(ri,a),(ro,a),(ro,(a+b)/2),(ro,b),(ri,b),(ri,(a+b)/2)]
   m.prism([polar(t,f,-.066) for t,f in pts],[polar(t,f,h) for t,f in pts],mat)
  for j in range(16):
   t=off+j*pi/8
   patch(.65,.793,t+.003,t+pi/8-.003,u(.025,.032),r.choice(['压边26','暖石26','压边26']))
   patch(.62,.775,t,t+pi/8,.011,'锈斑26')
  m.column(x,y,z-.025,z+.006,.65,'松土26',48)
  for j in range(230):
   a=u(0,tau);t=u(.28,.645);e=u(.018,.076)
   mat=r.choice(['浇水26','松土26','原土26']) if j%5 else '榕叶26 '+str(j%6)
   p=V(polar(t,a,u(.003,.011)));fa=u(0,tau)
   ax=V((cos(fa),sin(fa),0));ay=V((-sin(fa),cos(fa),0))
   tip=p+V((0.,0.,u(.004,.018)))
   ring=[p+e*(ax*cos(f)+ay*sin(f)*.45) for f in (0,1.28,2.47,3.48,4.13,5.6)]
   for k in range(6):m.face([ring[k-1],ring[k],tip],mat)
  for j in range(18):
   a=u(0,tau);t=u(.82,1.075);p=V(polar(t,a,-.047));fa=u(0,tau);k='榕叶26 '+str(j%6)
   if abs(p.x)<5.84:continue
   ax=V((cos(fa),sin(fa),.08))*u(.032,.074);ay=V((-sin(fa),cos(fa),.13))*.019
   m.face([p-ax,p-ay,p+ax],k);m.face([p-ax,p+ax,p+ay],k)
 m.part('校门 · 双臂灯基础和检修孔')
 def lamp(x,y,z,mat):
  m.box(x-.226,x+.226,y-.214,y+.214,z-.13,z+.071,'压边26')
  m.box(x-.179,x+.179,y-.179,y+.179,z+.069,z+.101,'卡箍26')
  for h1,h2,t,k in [(.1,.125,.149,'锈斑26'),(.124,.212,.128,'卡箍26'),(.21,.269,.12,mat),(.268,.53,.106,mat),(.517,.544,.111,'卡箍26')]:
   m.column(x,y,z+h1,z+h2,t,k,20)
  for s in (-1,1):
   for b in (-1,1):
    m.column(x+s*.13,y+b*.138,z+.096,z+.131,.022,'锈斑26',6)
    m.column(x+s*.13,y+b*.138,z+.13,z+.144,.011,'卡箍26',8)
  m.box(x-.038,x+.038,y-.093,y-.072,z+.584,z+.821,'卡箍26')
  m.box(x-.033,x+.033,y-.094,y-.076,z+.594,z+.815,mat)
 for x in (-5.61,5.61):lamp(x,12.27,.135,'灯柱26')
 ob=D.objects['行道路灯'];v=ob.data.vertices;count=0
 for i in range(0,len(v)-7,24):
  x,y,z=ci@ob.matrix_world@(sum((v[j].co for j in range(i,i+8)),V())*.125)
  if 3.75<abs(x)<7.5 and 18.<y<84:
   lamp(x,y,z-2.9+(.165 if y<35 else .067),'格栅26');count+=1
 m.part('棕榈道 · 带框雨水篦')
 for sign,cy in ((1,20.51),(-1,22.97),(1,33.81)):
  def g(x1,x2,y1,y2,z1,z2,k):
   a,b=sorted([sign*x1,sign*x2])
   m.slab([(x-.0212*(cy+y-14.787),cy+y) for x,y in [(a,y1),(b,y1),(b,y2),(a,y2)]],z1,z2,k)
  g(4.29,4.682,-.332,.332,.112,.118,'渗水26')
  for x in (4.291,4.486,4.66):g(x,x+.022,-.332,.332,.117,.123,'格栅26')
  for k in range(15):g(4.292,4.681,-.331+k*.046,-.312+k*.046,.118,.124,'锈斑26' if k%7==0 else '格栅26')
 m.flush()
 for o in m.parts:o.matrix_world=tr@M.Translation(o.location)
 return {'pits':[list(p) for p in pits],'pole_bases':2+count,'scuppers':3}
