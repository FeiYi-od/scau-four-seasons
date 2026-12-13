# SPDX-License-Identifier: MIT
from geo import *
from mesh import *
import random
import modern,heritage
special=[
 ('observatory','天文台 · 十号楼',-779,314,57.8,18,0,[360701428]),
 ('schoolgate','农林讲习所门楼',-821,-142,19.7,5,-90,[]),
 ('two','二号楼 · 农林化学馆',-1184.3,53.3,36.4,18.5,94.2,[614119153]),
 ('three','三号楼 · 农学馆',-1113.8,59.7,33.2,17.6,-85.8,[614119152]),
 ('econ','经济管理学院',-.6,-424.7,87,78,0,[205486720]),
 ('admin','行政楼',-491.3,-194.5,126.5,42.4,0,[614119172]),
 ('library','图书馆',-501.07,23.43,142,153,11.725,[614119183,614119184,614119185]),
 ('arena','综合体育馆',120.5,-545,374,85,0,[1492101743,1492101744,1492101745,1492101746]),
 ('six','第六教学大楼',-225.5,-358,95,86,0,[205485830]),
 ('five','五号楼 · 校史展览馆',-913.7,-20.4,89.3,36.11,-85.9,[614119155]),
 ('hong','红满堂',-679.9,-116.9,30,30,0,[205489317]),
 ('gate','牌坊门',-134.4,-540,30,6,1.5,[]),
 ('museum','华南农业博物馆',-681.2,-19.0,54,42,-1.9,[205503560]),
 ('bell','石坊钟亭',-1014.92,-81.19,4,4,4,[])]
def rect(x,y,w,d,ang=0):return affinity.rotate(box(x-w/2,y-d/2,x+w/2,y+d/2),ang)
def pavilion(m,r=3):
 for i in range(3):m.cylinder(0,0,.095+.19*i,r*(1.13-.07*i),.19,'#dad1bb',8)
 for x,y in ring(0,0,r*.8,8):
  m.cylinder(x,y,2.24,.13,3.55,'#8c4830',8)
  m.cylinder(x,y,.79,.22,.44,'#eee4d0',8)
 for k in range(2):
  R=r*(1.27-.57*k);z=3.86+k*1.34
  vs=ring(0,0,1,8)
  for (ax,ay),(bx,by) in zip(vs,vs[1:]+vs[:1]):
   for i in range(4):
    def q(x,y,t):return (x*R*(1-t),y*R*(1-t),z+t*t*2.11)
    m.face([q(ax,ay,i/4),q(bx,by,i/4),q(bx,by,(i+1)/4),q(ax,ay,(i+1)/4)],'#286558' if i%2 else '#38766a')
  m.cylinder(0,0,z-.055,R,.17,'#ddc387',8)
 m.cylinder(0,0,7.45,.135,.63,'#c79b57',8)
def old_roof(m,g,z):
 rect0=g.minimum_rotated_rectangle
 A,B,C,D=list(rect0.exterior.coords)[:-1]
 if dist(A,B)<dist(B,C):A,B,C,D=B,C,D,A
 p=rect0.centroid;x,y=p.x,p.y
 a=atan2(B[1]-A[1],B[0]-A[0]);w=dist(A,B)/2+1.15;d=dist(B,C)/2+1.25
 def pt(u,v,h):return x+cos(a)*u-sin(a)*v,y+sin(a)*u+cos(a)*v,z+h
 m.box(x,y,z,w*2,d*2,.6,'#f3e0bd',a)
 for s in [-1,1]:
  h=min(4.8,d*.46)
  for j in range(5):
   def q(side,t):return pt(side*(w-d*.62*t),d*s*(1-t),.32+h*(.54*t+.46*t*t))
   v=[q(-1,j/5),q(1,j/5),q(1,(j+1)/5),q(-1,(j+1)/5)]
   m.face(v if s<0 else v[::-1],['#2b7160','#397962'][j%2])
  v=[pt(w*s,-d,.32),pt(w*s,d,.32),pt((w-d*.62)*s,0,h+.32)]
  m.face(v if s>0 else v[::-1],'#366957')
 m.box(x,y,z+h+.5,2*w-1.2*d,.52,.49,'#b0a981',a)
def normal(m,g,i,t,levels):
 r=random.Random(i+41);kind=t.get('building')
 old=i in [614119152,614119153,371361763,693341412,383469181,383469182,360207032]
 dorm=kind in ('residential','dormitory')
 h0=3.2 if dorm else 3.82
 if old:h0=4.18
 h=levels*h0+.48
 brick=['#b96a50','#c5755c','#c06e53','#ba624b','#cf8465']
 stone=['#d7b48d','#debea5','#e4ceb1','#e0c1a2','#e4cfac']
 wall=r.choice(brick if old or (not dorm and g.area>1100) or r.random()<.41 else stone)
 trim=r.choice(['#fff0d6','#f2e3d1','#f5e8d2']);ledge='#e6d7bd'
 roof=r.choice(['#d4c4ae','#bba997','#dcc7b1','#c9bcaa','#e3cfb5'])
 if i in [205485826,1091015028]:roof='#99acac'
 g=orient_polygons(g.simplify(.25));m.extrude(g,.01,h,wall)
 m.extrude(g.buffer(.18,join_style=2),.03,.65,'#ab9580')
 m.extrude(g.buffer(.42,join_style=2),h-.38,h+.13,trim)
 if old:old_roof(m,g,h+.16)
 else:
  m.plane(g.buffer(-.2,join_style=2),h+.15,roof)
  # A raised top edge makes parapet shadows visible at scale.
  for poly in polys(g):
   for ring0 in [poly.exterior,*poly.interiors]:
    coords=list(ring0.coords)
    for a,b in zip(coords,coords[1:]):
     le=dist(a,b);ang=atan2(b[1]-a[1],b[0]-a[0])
     m.box((a[0]+b[0])*.5,(a[1]+b[1])*.5,h+.42,le+.06,.34,.66,ledge,ang)
  if g.area>160:
   pts=g.buffer(-3.8)
   if not pts.is_empty:
    p=pts.representative_point();q=g.minimum_rotated_rectangle.exterior.coords;a=atan2(q[1][1]-q[0][1],q[1][0]-q[0][0])
    m.box(p.x,p.y,h+1.36,5.5,4.4,2.53,wall,a);m.box(p.x,p.y,h+2.73,5.95,4.86,.3,trim,a)
    for k in range(min(8,int(g.area//235))):
     x,y=r.uniform(g.bounds[0],g.bounds[2]),r.uniform(g.bounds[1],g.bounds[3])
     if pts.contains(Point(x,y)):
      m.box(x,y,h+.75,2.6,1.83,1.2,'#dcd9c9',a);m.cylinder(x,y,h+1.36,.68,.07,'#7a827b',8)
 for poly in polys(g):
  for ring0 in [poly.exterior,*poly.interiors]:
   coords=list(ring0.coords)
   for A,B in zip(coords,coords[1:]):
    L=dist(A,B)
    if L<2.62:continue
    dx,dy=(B[0]-A[0])/L,(B[1]-A[1])/L
    a=atan2(dy,dx);num=max(1,int(L/(3.55 if dorm else 4.1)))
    step=L/num
    def pt(u,v,h):return (A[0]+dx*u+dy*v,A[1]+dy*u-dx*v,h)
    def face(u,v,z,w,b,c):m.face([pt(u-w/2,v,z-b/2),pt(u+w/2,v,z-b/2),pt(u+w/2,v,z+b/2),pt(u-w/2,v,z+b/2)],c)
    if L>9:
     for j in range(1,levels):
      z=.26+h0*j
      m.box(*pt(L/2,.15,z),L+.12,.54 if dorm else .39,.23 if dorm else .32,trim,a)
     for k in range(0,num+1,3):
      m.box(*pt(max(.22,min(L-.22,k*step)),.085,h/2),.4,.36,h-.56,trim if not dorm else tint(wall,.89),a)
    for k in range(num):
     u=step*(k+.5);w=min(step*.67,2.67)
     for j in range(levels):
      z=.25+(j+.53)*h0
      if j==0 and k==num//2 and L>13:
       face(u,.069,1.54,w+.35,3.04,'#425459');m.box(*pt(u,1,3.12),w+1.35,2.28,.24,trim,a)
       continue
      glass=r.choice(['#4c6870','#4e676b','#60777a','#58757b','#698287'])
      face(u,.07,z,w,h0*.54,glass)
      face(u,.092,z,.093,h0*.54,trim)
      face(u,.105,z-h0*.27,w+.15,.17,trim)
      if old:face(u,.11,z+h0*.16,w,.09,trim)
      if dorm and L>15:face(u,.185,z-h0*.23,w+.11,.41,'#caa787')
def build(scene):
 blocks=[];skip=set(range(1314295685,1314295689))
 for kind,n,x,y,w,d,a,ids in special:
  m=scene.make(n,'地标',x,y,0,radians(a));mod=modern if kind in ('admin','library','arena','six','econ') else heritage
  mod.build(kind,m,w,d)
  skip.update(ids)
  blocks.extend([way(i) for i in ids] or [rect(x,y,w,d,a)])
  if kind=='arena':blocks.extend([box(-67,-559,46,-500),box(99,-591,309,-501)])
  if kind=='admin':blocks.append(box(-557,-221,-425,-170))
  if kind=='library':blocks.append(rect(-502,15,137,145,11.725))
  if kind=='six':blocks.append(box(-274,-402,-181,-316))
 data=list(buildings);extras=json.load(open('refs/map/add.json'))
 extras+= [['竹园宾馆配楼',-182,-241,36,31,-4,4],['竹园餐厅',-243,-235,38,11,-1,2],['竹园配楼',-248,-214,19,7,-3,1],['六一片区配楼',-185,233,26,17,18,3],['洪泽湖西侧用房',-862,-139,21,11,6,2],['洪泽湖西侧用房',-853,-165,19,11,2,2],['洪泽湖西侧用房',-831,-159,13,9,2,1]]
 for j,(n,x,y,w,d,a,f) in enumerate(extras):
  data.append((3000000000+j,rect(x,y,w,d,a),{'name':n,'building':'yes','building:levels':f}))
 override={914297532:'科技资环楼',400487949:'园艺楼',1005782930:'林学与风景园林大楼',1005782929:'生命科学学院大楼',317102400:'绿榕园',614119152:'三号楼',614119153:'二号楼',371361763:'四号楼',693481410:'湿地水亭',693383712:'华瑞亭',8504759:'食品学院',205486720:'经济管理学院',400487945:'农学院',693341416:'工程学院',986109451:'竹园宾馆'}
 heights={914297532:6,400487949:6,1005782930:4,1005782929:5,400487945:6,317102401:3,613936879:2,205491391:3,317102400:5,614119152:2,614119153:2,371361763:2,693341412:2,205485826:3,205503559:2,205486720:7,205495146:7,957193796:6,1091015028:3,360207032:2}
 for i,g,t in data:
  if i in skip or t['building']=='grandstand':continue
  name=override.get(i,t.get('name','学生宿舍' if t['building']=='dormitory' else '住宅' if t['building']=='residential' else '校园建筑')).replace('华南农业大学','').strip()
  x,y=g.centroid.coords[0];blocks.append(g)
  m=scene.make(name+' · '+str(i),'宿舍与住宅' if t['building'] in ('dormitory','residential') else '教学与配套',x,y)
  if g.area<54 or '亭' in name:pavilion(m,max(1.75,min(3.9,sqrt(g.area/pi))));continue
  f=int(t.get('building:levels') or heights.get(i,(6 if t['building']=='dormitory' else (3+i%4) if t['building']=='residential' else (2 if g.area<300 else 3 if g.area<650 else 4+i%3))))
  normal(m,affinity.translate(g,-x,-y),i,t,f)
 for n,x,y,r in [('静思亭',-421,224,2.48),('爱心亭',-317.7,-168,2.26),('赏樱亭',-339.2,3,2.1)]:
  m=scene.make(n,'地标',x,y);pavilion(m,r);blocks.append(Point(x,y).buffer(r*1.2))
 print('Extra blocks:',len(extras));return unary_union(blocks)
