# SPDX-License-Identifier: GPL-3.0-only
"""Deep porch. Fit the painted band to the unequal bays and model a real rolled cap profile."""
import bpy,bmesh
from math import sin,cos,pi,tau
from random import Random
from mathutils import Vector as V
from arena.gym import Fabric,material,FINISH
from avenue24 import dust
def apply():
 D=bpy.data
 port=D.objects['校史馆 ∙ 石阶、廊柱与飞檐彩画']
 FINISH.update({'釉缘':('3b574b',.39,.05),'釉暗':('254339',.4,.08),'釉斑':('4a664e',.41,.05),'鎏金磨损':('b48644',.54,.27),'鎏金亮部':('c49c58',.56,.27),'石青底':('354852',.81,.03),'花青':('566561',.74,.02)})
 for k in ('釉缘','釉暗','釉斑','鎏金磨损','鎏金亮部','石青底','花青'):dust(material(k),4.3,201)
 rng=Random(304998);u=rng.uniform
 bm=bmesh.new();bm.from_mesh(port.data)
 # All inlaid lozenges have pentagonal rods with centres at porch Y - 0.467.
 clean=[]
 for f in bm.faces:
  co=f.calc_center_median()
  if -6.011<co.y<-5.921 and 7.372<co.z<7.725 and all(-6.012<v.co.y<-5.921 and 7.371<v.co.z<7.725 for v in f.verts):clean.append(f)
 bmesh.ops.delete(bm,geom=clean,context='FACES');bm.to_mesh(port.data);bm.free();port.data.update()
 m=Fabric(port.users_collection[0])
 m.part('五号楼 · 五开间彩梁与金线')
 posts=(-9.30,-6.535,-2.31,2.31,6.535,9.30)
 for k,(a,b) in enumerate(zip(posts,posts[1:])):
  center=(a+b)*.5;w=b-a-1.265
  m.box(center-w*.5,center+w*.5,-5.984,-5.928,7.386,7.706,'石青底')
  for sg in [-1,1]:
   x=center+sg*w*.484
   m.box(x-.019,x+.019,-5.993,-5.984,7.4,7.692,'鎏金磨损')
   for side in (-1,1):
    for step in range(3):
     t=w*(.163+.033*step)
     m.rod((center+sg*t,-5.993,7.55),(center+sg*(t+.11),-5.993,7.55+side*.087),.009,'鎏金磨损',8)
    x=center+sg*w*.322
    for j in range(9):
     t=j*pi/9;h=(j+1)*pi/9
     def along(a):return (x+sg*.12*cos(a),-5.991,7.55+side*.082*sin(a))
     m.rod(along(t),along(h),.009,'鎏金亮部',7)
  for length,r,thick,color in [(.159,.127,.014,'鎏金亮部'),(.127,.085,.009,'鎏金磨损')]:
   pts=[(center+w*length*cos(t*pi*.5),-5.996,7.55+r*sin(t*pi*.5)) for t in range(5)]
   for p,q in zip(pts,pts[1:]):m.rod(p,q,thick,color,10)
  m.rod((center,-5.979,7.55),(center,-6.002,7.55),.037,'鎏金磨损',20)
 m.part('五号楼 · 门廊釉瓦端面与弧滴')
 n=round(22.77/.244);step=22.77/n
 for j in range(n):
  x=(j-(n-1)*.5)*step;y=-3.836-7.683*.5-.093
  z=8.86+.384*max(0,1-(11.385-abs(x))/(.38*7.683*.5))**2.1-.021
  color=rng.choice(['釉缘','釉缘','釉斑','釉暗'])
  m.rod((x,y+.127,z+.008),(x,y-.018,z),.095,color,28)
  m.rod((x,y-.017,z),(x,y-.026,z),.082,'釉暗',28)
  m.rod((x,y-.026,z),(x,y-.029,z),.069,color,28)
  m.rod((x,y-.027,z),(x,y-.039,z),.018,'釉缘',12)
  phase=u(-.1,.1)
  for t in range(6):
   a=t*tau/6+phase
   m.rod((x+.012*cos(a),y-.029,z+.012*sin(a)),(x+.057*cos(a),y-.032,z+.057*sin(a)),.008,'釉斑',7)
  if j==n-1 or abs(x)>9.7:continue
  x+=step*.5
  p=[(x+xx,z+zz) for xx,zz in ((-.105,.008),(-.095,-.031),(-.06,-.056),(0,-.099),(.06,-.056),(.095,-.031),(.105,.008))]
  m.prism([(a,y+.086,b) for a,b in p],[(a,y+.046,b) for a,b in p],color)
 m.flush()
 for ob in m.parts:
  v=ob.location.copy();ob.matrix_world=port.matrix_world.copy();ob.location=port.matrix_world@v
  ob['依据']='檐口轮廓按建筑图，花纹和釉色为推定'
 print('Frieze',len(clean),[len(o.data.polygons) for o in m.parts],flush=True)
