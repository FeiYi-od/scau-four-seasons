# SPDX-License-Identifier: GPL-3.0-only
from studio import *
from climate import lake
A=V((-491.27,-194.52,0));G=V((-134.44,-540.10,0));H=V((-820.98,-209.38,0));N=V((-460,221,0))
def shift(objects,group,loc):
 for o in objects:
  for c in list(o.users_collection):c.objects.unlink(o)
  group.objects.link(o)
  if not o.parent:o.location+=V(loc)
def geo():
 return json.loads((root/'research/geo/sites.json').read_text())
def jsonload(n):return json.loads((root/'stage'/(n+'.json')).read_text())
def terrain(common):
 g=section('01　地表 · OSM 与插值湖床',common)
 mats={'grass':surface('草海 · 枯荣斑驳','grass_ground',3.3,(.69,.85,.63),.037),'asphalt':surface('沥青 · 骨料','asphalt_02',4.6,.76,.014),'paving':surface('步道 · 混凝土','concrete_tiles_02',3.6,.91,.013),'mud':surface('驳岸 · 腐殖土','brown_mud_leaves_01',2.7,.47,.04),'bed':surface('沉积物 · 水底','forest_ground_05',2.8,(.29,.45,.24),.034),'water':lake()}
 mats['bridge']=mats['paving']
 for n,data in jsonload('land').items():
  add(n,mesh(n,data['v'],data['f'],[mats[n]],smooth=n in ['water','bed','mud']),g)
 stone=basic('旧石 · 白桥','ccc8b6',.68)
 for br in jsonload('bridges'):
  batch=Batch();a,c=[V((*p,0)) for p in (br['xy'][0],br['xy'][-1])];dr=c-a;lat=dr.normalized().cross(V((0,0,1)));ang=atan2(dr.y,dr.x)
  count=round(dr.length/1.88)
  for k in [-1,1]:
   def pt(t):return a+t*dr+lat*k*(br['width_m']*.5-.12)+V((0,0,.033+br['rise_m']*4*t*(1-t)))
   for j in range(count+1):
    p=pt(j/count)
    batch.cube(p.x,p.y,p.z+.56,.21,.21,1.15,0,ang);batch.cube(p.x,p.y,p.z+1.16,.24,.24,.1,0,ang)
    if j==count:continue
    q=pt((j+1)/count)
    for z,r in [(1.03,.072),(.24,.058),(.83,.037)]:batch.tube([v+V((0,0,z)) for v in [p,q]],[r,r],8)
    for idx in range(1,9):
     b0=p.lerp(q,idx/9);batch.cube(b0.x,b0.y,b0.z+.54,.064,.068,.61,0,ang)
    if j%3==1:batch.cube(p.x,p.y,p.z-1,.52,.52,2,0,ang)
  add('白桥 · '+br['name'],batch.finish('栏杆',[stone]),g)
 return mats
def landmarks(common,mats):
 import architecture as ar
 adm=section('02　行政楼 · 稻香草海',common);gate=section('03　牌坊 · 茶山广场',common)
 shift(ar.build_admin(),adm,A);shift(ar.build_gate(),gate,G+V((0,0,.05)))
 flag=basic('朱绸','c81816',.56);gold=basic('金丝','ffcf30',.42);silver=basic('铝合金','afb3ae',.24,.68);pale=basic('花岗石','aeaca3',.59)
 black=basic('黑漆','262523',.52,.21);yellow=basic('热熔道路黄线','d7a633',.78);white=basic('热熔道路白线','d1cfbd',.82)
 tiles=surface('盲道 · 赤砖','concrete_tiles_02',1.3,(1.3,.43,.32),.012)
 b0=Batch();b0.cube(.1,-60,-.011,22.9,82,.097)
 b0.cube(0,-31.9,-.013,139,6.8,.092,1)
 b0.cube(0,-17,-.045,129,11,.12,1)
 for side in [-1,1]:
  for i in range(3):b0.cube(side*(10.3-i*.44),-64,.039, .16,71,.008,2)
  b0.cube(side*11.5,-67,.075,.23,66,.18,3)
  b0.cube(side*63,0,-.019,6,65,.07,1)
  for j in range(23):b0.cube(side*5.5,-33-2.7*j,.041,10.8,.06,.009,2)
  for dx in (18,43):b0.cube(side*dx,-63,.013,1.78,60,.02)
  b0.cube(side*37,-74,.013,52,1.86,.02)
  # curved vehicle ramps enter the elevated porte cochère
  rows=[]
  for j in range(33):
   a=j/32*pi/2;z=.055+2.35*(cos(a)**1.24)
   pts=[((11.5+(27+r)*sin(a))*side,-31.3+(14.4+r)*cos(a),z+o) for r,o in [(-3,.084),(-2.69,.084),(-2.69,0),(2.69,0),(2.69,.084),(3,.084)]]
   rows.append(pts)
   for p in [pts[0],pts[-1]]:
    if j>0:
     i=-1 if p==pts[-1] else 0;q=rows[-2][i]
     b0.face([p,q,(*q[:2],0),(*p[:2],0)],3)
  b0.grid(rows,1)
 for j in range(3):
  b0.cube(0,-56,.10+.13*j,5.5-.65*j,4.1-.65*j,.13,3)
 b0.tube([V((0,-56,.41)),V((0,-56,14.7))],[.115,.047],14,4)
 add('前庭 · 弧形车道与旗台',b0.finish('地坪与车道',[surface('花岗岩 · 浅色步道','concrete_tiles_02',3.6,(1.58,1.55,1.54),.008),mats['asphalt'],basic('地缝 · 深灰砖','585155'),pale,silver]),adm,A)
 def cloth(u,v):
  return (u*2.63+.05,-56+.26*sin(u*8.8+v*1.84)*u+.126*sin(12.1*u),14.32-v*1.755-.69*u+.11*u*sin(u*8+v*7))
 q=Batch();q.grid([[cloth(u/36,v/24) for u in range(37)] for v in range(25)])
 for x,y,w,a in [(.167,.25,.099,0),(.333,.1,.032,.37),(.4,.2,.032,.99),(.4,.35,.032,.22),(.333,.45,.032,.7)]:
  for j in range(10):
   t=j*tau/10+a;t2=t+tau/10
   def p(t,d):
    co=cloth(x+w*d*sin(t),y-1.5*w*d*cos(t));return (co[0],co[1]-.007,co[2])
   q.face([p(0,0),p(t,1 if j%2==0 else .38),p(t2,1 if j%2 else .38)],1)
 fl=add('广场 · 国旗',q.finish('绸面',[flag,gold],True),adm,A)
 fl.shape_key_add(name='Basis');sk=fl.shape_key_add(name='风')
 for vs in sk.data:vs.co.y+=.14*sin(vs.co.x*5+vs.co.z)*vs.co.x
 for j in range(28):sk.value=(.5+.49*sin(j*1.98));sk.keyframe_insert('value',frame=1+j*9)
 q=Batch()
 q.cube(0,15,-.051,29,60,.193)
 # roundabout, outside southern piers
 cen=V((-.72,-37.8,0))
 def pt(t,r,h):return cen+V((r*cos(t),r*sin(t),h))
 for j in range(110):
  a=j*tau/110;f=(j+1)*tau/110
  q.face([pt(a,18.3,.046),pt(a,30.4,.046),pt(f,30.4,.046),pt(f,18.3,.046)])
  q.face([pt(a,18.25,.16),pt(a,18.57,.16),pt(f,18.57,.16),pt(f,18.25,.16)],4)
  q.face([pt(a,18.57,.16),pt(a,18.57,.045),pt(f,18.57,.045),pt(f,18.57,.16)],4)
  if j%3==0:q.face([pt(a,24.3,.052),pt(a,24.45,.052),pt(f,24.45,.052),pt(f,24.3,.052)],1)
 for side in (-1,1):
  q.cube(side*16.2,17,.061,3.4,62,.16,3);q.cube(side*14.56,17,.106,.26,62,.142,4);q.cube(side*15.5,17,.144,.24,62,.012,2)
  q.cube(side*.19,16,.049,.15,54,.008,2)
  for x in [4.4,9.2]:
   for y in [-11,-6,6,13,20,27,34,41]:q.cube(side*x,y,.05,.13,3.12,.009,1)
  for j in range(15):q.cube((.54+j*.93)*side,-4,.052,.41,2.94,.01,1)
  for x in [2.1,6.8,11.7]:
   q.cube(side*x,10,.056,.16,2.5,.016,1);q.face([(side*x-.54,10+side,.064),(side*x+.54,10+side,.064),(side*x,10+2.17*side,.064)],1)
  for j in range(7):
   x=side*16.21;y=j*17-13.7
   q.tube([V((x,y,.1)),V((x,y,8.85))],[.084,.038],10,5)
   path=[V((x-side*i*.38,y,7.26+.047*(i-2)**2)) for i in range(9)];q.tube(path,[.041]*9,6,5)
   q.cube(x-side*2.38,y,8.06,1.03,.32,.12,5);q.tube([V((x,y,8.81)),path[5]],[.016,.016],5,5)
 add('校门前路 · 环岛与导流线',q.finish('车道',[mats['asphalt'],white,yellow,tiles,pale,silver]),gate,G)
 try:
  import pavilion
  for white,loc in [(False,H),(True,V((-416.2,234.5,0)))]:
   grp=section('05　静思亭' if white else '04　惠泽亭',common)
   shift(pavilion.build_pavilion(white),grp,loc)
 except ImportError:pass
