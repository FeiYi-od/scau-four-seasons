# SPDX-License-Identifier: GPL-3.0-only
from places import *
def planters(common):
 g=section('15　牌坊︱花钵与路障球',common);r=random.Random(815);u=r.uniform
 earthen=surface('花钵 · 米色石料','concrete_tiles_02',3.6,(1.25,1.05,.92),.006)
 stone=basic('路障球 · 浅灰麻石','999282',.61)
 soil=basic('腐殖土','352922')
 colors=[foliage('灌木 · '+str(i),t) for i,t in enumerate(['31451d','7e982b','92ab43','c23340','a02038','e56d79','521f18'])]
 pot=Batch();cap=Batch()
 def turning(batch,path):
  batch.grid([[(w*cos(j*tau/60),w*sin(j*tau/60),z) for j in range(60)] for w,z in path],0,True)
 turning(pot,[(.29,.044),(.3,.063),(.29,.096),(.22,.115),(.23,.169),(.32,.249),(.43,.31),(.5,.39),(.51,.44),(.495,.465),(.445,.465),(.435,.399),(.42,.35)])
 pot.face([(.431*cos(j*tau/48),.431*sin(j*tau/48),.405)for j in range(48)],1)
 turning(cap,[(.262*sin(j*pi/30),.297-.25*cos(j*pi/30)) for j in range(31)])
 base=pot.finish('翻沿矮钵',[earthen,soil],True);boll=cap.finish('花岗石球',[stone],True)
 for side in (-1,1):
  for i in range(3):add('圆形路障',boll,g,G+V((side*(.76+i*1.18),-16.35,0)))
  for x,num in [(3.72,4),(9.59,5)]:
   for j in range(num):
    loc=G+V((x*side,-6.38-j*2.72,0))
    a=Batch()
    for k in range(720):
     angle=k*2.4;rad=.474*sqrt(r.random());up=V((0,0,1))
     p=V((rad*cos(angle),rad*sin(angle),.419+.279*sqrt(1-(rad/.49)**2)+u(-.11,.064)))
     ang=u(0,tau);e=V((cos(ang),sin(ang),u(.1,1.18)));w=e.cross(up)
     q=p+e*.068
     a.face([p,(p+q)*.5+w*.021+up*.018,q,(p+q)*.5-w*.021],r.randrange(3))
     if (j%2==0 or x>9 and j%3!=1) and r.random()<.7:
      p+=up*.044;mi=r.choice([3,3,4,5])
      for l in range(5):
       an=l*tau/5;v=V((cos(an),sin(an),u(.31,.79)))*.036
       a.face([p,p+.65*v+v.cross(up)*.34,p+v,p+.65*v-v.cross(up)*.34],mi)
    add('翻沿花钵',base,g,loc);add('红花与灌木',a.finish('花钵插植',colors,True),g,loc)
def soften(common,lib):
 g=section('16　常绿冠层补植与林下过渡',common)
 r=random.Random(104);u=r.uniform
 for side in [-1,1]:
  for i in range(54):
   x=A.x+side*u(47,104);y=A.y+u(25,91)
   if y>-132 and abs(x-A.x)<73:continue
   dest=V((x,y,-.18))
   sc=u(.62,1.14)
   ob=add('乔木 · 楼后',lib['PH_jacaranda_tree_LOD1'],g,dest,u(0,tau),(sc,sc,u(.67,1.1)));ob.display_type='BOUNDS'
  for i in range(37):
   x=A.x+side*u(61,80);y=A.y+u(-102,-27)
   if (-302<y<-277 and x<-559) or abs(y+226)<4:continue
   sc=u(1.06,2.8)
   ob=add('侧园 · 乔木',lib['PH_tree_small_02_LOD1'],g,(x,y,-.03),u(0,tau),(sc,sc,u(1.72,3.46)));ob.display_type='BOUNDS'
  for i in range(31):
   x=A.x+side*u(13,58);y=A.y+u(-97,-38);sc=u(.52,1.14)
   add('下层灌木',lib['PH_shrub_02_a_LOD1'],g,(x,y,-.036),u(0,tau),sc).display_type='BOUNDS'
  # palms and the layered canopy visible through two sides of the arch
  for i in range(12):
   x=G.x+side*u(19.4,24.5);y=G.y+u(-16,18)
   add('茶山 · 矮植',lib['PH_shrub_02_b_LOD1'],g,(x,y,-.025),u(0,tau),u(1.1,1.47)).display_type='BOUNDS'
 # Lakeshore woodland outside the pavilion; a compact understory prevents open horizons.
 for j in range(56):
  x=u(-848,-831);y=u(-230,-189);sc=u(1.8,3.3)
  add('惠泽亭后 · 常绿',lib['PH_island_tree_02_LOD1'],g,(x,y,-.15),u(0,tau),sc).display_type='BOUNDS'
 for i in range(65):
  x=u(-480,-449);y=u(211.46,214.72)
  if abs(x+462)<4:continue
  add('宁荫湖 · 草甸',lib['PH_shrub_03_b_LOD1'],g,(x,y,-.09),u(0,tau),u(.6,1.3)).display_type='BOUNDS'
