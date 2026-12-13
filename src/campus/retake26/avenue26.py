# SPDX-License-Identifier: GPL-3.0-only
"""Pedestrian strip on the approach to Yuehan Rd. Dimensions are estimates in metres."""
import math,bpy,random
from math import cos,sin,pi
from avenue24 import loc,rot,dust
from arena.gym import Fabric,FINISH,material
import walk25
D=bpy.data
def apply():
 assert '五山 · 粤汉路步道 26' not in D.collections
 c=D.collections.new('五山 · 粤汉路步道 26');D.collections['五山 · 全域共用'].children.link(c)
 r=random.Random(11991);u=r.uniform
 m=Fabric(c)
 def Q(x,y,z):return tuple(loc(x-.0212*(y-14.787),y,z))
 tones=['路砖26 %d'%i for i in range(5)]
 leaves=['榕叶26 %d'%i for i in range(6)]
 for k,v in zip(tones+leaves+['边缝26'],['948d80','9b9589','a69e92','a19a8a','8c897e','985e31','a78946','7d693b','735132','645031','b3974b','5b554e']):
  FINISH[k]=(v,.82,.0)
  if k in tones:dust(material(k),1.29,120.)
 height=lambda y:.067+.098*max(0,min(1.,(y-18.4)/1.6,(36-y)/1.6))
 def block(side,x,w,y,l,key,dz=0.):
  a,b=sorted([x*side,(x+w)*side])
  xy=[(a,y),(b,y),(b,y+l),(a,y+l)]
  m.prism([Q(i,j,.042) for i,j in xy],[Q(i,j,height(j)+dz) for i,j in xy],key)
 for s in (-1,1):
  m.part('入校 · 缓坡和沿石 '+str(s))
  for j in range(22):
   y=18.4+.8*j
   block(s,4.702,.995,y,.8,'边缝26',-.018)
   block(s,4.69,.148,y+.003,.794,tones[r.choice((2,2,3,1))],.003)
   for k in range(2):
    for t in range(2):
     block(s,4.845+.424*k,.419,y+.4*t+.003,.394,r.choice(tones),u(-.0008,.0008))
  m.part('入校 · 路缘散叶 '+str(s))
  for n in range(167):
   y=u(18.8,35.4);x=s*(4.607-min(1.15,r.expovariate(5.2)))
   z=.1187
   a=u(-pi,pi);l=u(.034,.075);w=l*u(.254,.47);tilt=u(-.002,.003);bow=u(.002,.009)
   def L(i,j):
    return Q(x+l*i*cos(a)-w*j*sin(a),y+l*i*sin(a)+w*j*cos(a),z+bow*i*i+abs(j)*.003+tilt*j)
   key=r.choice(leaves)
   for sign in [-1,1]:
    for v,t in zip((-1.,-.35,.26),(-.35,.26,1.)):
     face=[L(v,0),L(t,0)]
     if t<1:face.append(L(t,sign))
     if v>-1:face.append(L(v,sign))
     m.face(face if sign==1 else face[::-1],key)
 m.flush()
 results={}
 for i,(id,s,y,dir,speed,period,phase) in enumerate([(0,-1,27.51,0,1.043,1.131,.16),(2,1,23.69,pi,1.075,1.116,.678),(4,-1,31.19,pi,1.16,1.033,.762)]):
  src=D.objects[walk25.WALKS[id][0]]
  ob=src.copy();ob.animation_data_clear();ob.name='棕榈道 · 步行 %02d'%(i+1)
  ob.data=D.meshes.get(src['步行源网格']) or src.data.copy()
  if ob.data.shape_keys:
   assert ob.data.users==1
   ob.shape_key_clear()
  ob.parent=None;c.objects.link(ob)
  xw,yw,_=Q(s*5.26,y,0)
  old=walk25.floor;walk25.floor=lambda *args:(.164,0.)
  try:results[ob.name]=walk25.setup(ob,(ob.name,152,251,202,xw,yw,rot+math.atan(.0212)+dir,speed,period,phase))
  finally:walk25.floor=old
  results[ob.name]['source']=src.name
 return results
