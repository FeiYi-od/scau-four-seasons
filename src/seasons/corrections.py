# SPDX-License-Identifier: GPL-3.0-only
"""Geometric survey corrections taken from camera audit and road cross sections."""
from places import *
def revise(common):
 g=section('17　平面复核 · 玉泉路与粤汉路',common)
 mat=surface('湖岸 · 花岗石贴面','concrete_tiles_02',2.3,(.76,.74,.67),.014)
 data=jsonload('westwall');a=Batch()
 top=surface('湖岸 · 勾缝','brown_mud_leaves_01',1.44,(.72,.73,.69),.01)
 for j,(p,q) in enumerate(zip(data,data[1:])):
  if abs(p[1]-335.44)<2.1:continue
  def cross(p):
   x,y,k=p;return [(x-.025,y,.056),(x+.12,y,.056),(x+.16,y,.026),(k-.28,y,.025),(k-.26,y,.113),(k-.033,y,.113),(k-.033,y,-.694)]
  a.grid([cross(p),cross(q)],0)
  if j%4==0:
   a.cube(p[2]-.15,p[1],.115,.226,.021,.002,1)
 add('西岸 · 挡墙与压顶',a.finish('步行岸线',[mat,top]),g)
 # Old ribbon rocks were sampled for a sloping bank and now conflict with the wall.
 for o in list(D.collections['09　水岸石与林下层'].objects):
  x,y,z=o.location
  if -600<x<-581 and 328<y<436:
   w=data[min(len(data)-1,max(0,round((y-328)*2)))][-1]
   if w-4<x<w+.7:b.data.objects.remove(o,do_unlink=True)
 r=random.Random(721)
 for o in list(D.collections['09　水岸石与林下层'].objects):
  x,y,z=o.location
  if o.name.startswith('驳岸石') and -478<x<-448 and 205<y<216:
   o.scale*=r.uniform(.74,1.43);o.rotation_euler.x=r.uniform(-.23,.36);o.rotation_euler.z+=r.uniform(-.42,.41)
   o.location.z+=r.uniform(-.11,.03)
 group=section('18　行政楼南广场复核',common)
 stone=surface('南广场 · 圆形石墩','concrete_tiles_02',1.32,1.34,.007)
 ball=Batch();ball.grid([[(.213*sin(i*pi/24)*cos(t*tau/36),.213*sin(i*pi/24)*sin(t*tau/36),.239-.208*cos(i*pi/24))for t in range(36)]for i in range(25)],0,True)
 model=ball.finish('巷口石墩',[stone],True)
 for j in range(-7,8):add('石墩 · 南广场',model,group,A+V((j*1.553,-34.5,0)),r.random()*tau)
 band=Batch()
 for y in (-44,-60):
  for j in range(7):band.cube(.09,y-.582*j,.042,22.41,.091,.004)
 add('广场 · 横向分色石条',band.finish('灰麻石带',[basic('广场 · 灰石','716859',.69)]),group,A)
 # The long straight joints are broken by dispersed material inclusions.
 t=Batch()
 for j in range(832):
  x=r.uniform(-11.15,11.15);y=r.uniform(-88,-35)
  if abs(x)<6 and r.random()<.74:continue
  v=V((x,y,.046));d=V((r.uniform(.004,.051),r.uniform(.003,.047),0));w=V((-d.y,d.x,0))*r.uniform(.31,1.27)
  t.face([v-d,v+w,v+d,v-w],r.randint(0,1))
 add('铺地 · 杂色矿物与斑点',t.finish('斑点',[basic('湿麻石','6d675a'),basic('钙斑','c3baab')]),group,A)
