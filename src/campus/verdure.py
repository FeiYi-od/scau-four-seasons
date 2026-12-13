# SPDX-License-Identifier: GPL-3.0-only
"""Reuse the actual branch, flower and scan meshes from the four seasonal studies. Transforms in metres."""
import bpy,json,random,math,numpy as np
from math import sin,cos,radians
from collections import defaultdict
D=bpy.data
def plant(root,layer,annual,green):
 r=random.Random(181008)
 src=layer('种植原型');src.hide_render=True
 mass=layer('乔木与花海');und=layer('林缘与地被')
 types=['PH_island_tree_01_LOD1','PH_tree_small_02_LOD1','PH_island_tree_02_LOD1','PH_jacaranda_tree_LOD1']
 small=['PH_shrub_02_a_LOD1','PH_shrub_02_b_LOD1','PH_fern_02_c','PH_fern_02_b','PH_shrub_03_b_LOD1']
 scale=[(1.89,1.81,2.14),(2.21,2.05,2.41),(2.58,2.39,2.83),(.476,.513,.59)]
 T=defaultdict(list);row=defaultdict(list);U=defaultdict(list)
 raw=json.load(open(root/'build/plants.json'))
 bloom=[c for c in D.collections if c.name.startswith(('苗圃 · bloom.f0','苗圃 · bloom.f4','苗圃 · bloom.f3'))]
 cedar=[c for c in D.collections if c.name.startswith('苗圃 · cedar.w')]
 def link(t,x,y,z,a,u,v,w):
  A=scale[t]
  T[t].append([x,y,z,a,u*A[0],v*A[1],w*A[2]])
 def shrub(x,y,z,k,s):
  U[k].append([x,y,z-.022,r.uniform(0,6.28),s,s*r.uniform(.82,1.19),s*r.uniform(.81,1.15)])
 def tree(x,y,z,s):link(r.choice([0,1,2,3]),x,y,z,r.uniform(0,6.28),s,s*r.uniform(.79,1.17),s*r.uniform(.89,1.17))
 def flowering(x,y,z,a,u,v,w):
  item=D.objects.new('宫粉与白花 · 花径',None);item.instance_type='COLLECTION';item.instance_collection=r.choice(bloom);item.empty_display_size=.12;item.location=(x,y,z);item.scale=(u,v,w);item.rotation_euler=(r.uniform(-.082,.082),r.uniform(-.067,.067),a);annual[0].objects.link(item)
  t=r.choice([0,1,2]);A=scale[t]
  row[('summergreen',t)].append([x,y,z,a,u*A[0]*.77,v*A[1]*.77,w*A[2]*.75])
 for typ,v,x,y,z,a,sx,sy,sz in raw:
  if typ in ('ficus','camphor'):
   link(v,x,y,z,a,sx,sy,sz*(1.08 if typ=='ficus' else .95))
  elif typ=='bau' and bloom:
   flowering(x,y,z,a,sx,sy,sz)
  elif typ=='cypress' and cedar:
   item=D.objects.new('湿地 · 杉树',None);item.instance_type='COLLECTION';item.instance_collection=r.choice(cedar);item.empty_display_size=.11;item.location=(x,y,z);item.scale=(sx,sy,sz);item.rotation_euler=(r.uniform(-.06,.06),r.uniform(-.05,.05),a);annual[3].objects.link(item)
   row[('cypress',v)].append([x,y,z,a,sx,sy,sz])
  else:row[(typ,v)].append([x,y,z,a,sx,sy,sz])
  if r.random()<.47:
   for i in range(r.randint(3,10)):
    ang=r.random()*6.283;rad=r.uniform(.37,1.62)
    shrub(x+rad*cos(ang),y+rad*sin(ang),z+.14,r.choice([0,1,2,3]),r.uniform(.38,1.08))
 # 教四庭树沿照片中的树池位置植入。地坪采用楼前基准 10.24。
 for x,y in [(640,-568),(653,-576),(646,-554),(667,-568),(681,-553),(696,-552),(707,-554),(724,-552),(736,-553),(748,-553),(766,-556),(779,-555),(789,-556),(799,-555),(798,-571),(803,-593)]:
  tree(x,y,10.47,r.uniform(.47,.74))
  for j in range(22):shrub(x+r.uniform(-.84,.84),y+r.uniform(-.84,.84),10.53,r.choice([0,1,3]),r.uniform(.21,.49))
 for x,y in [(86.8,-566.61),(82.9,-541.27),(48.4,-548.13),(41.8,-531.4),(94.51,-511.87)]:
  for j in range(73):shrub(x+r.uniform(-3.42,3.42),y+r.uniform(-1.40,1.40),.756,r.choice([0,1,2,3]),r.uniform(.46,.95))
 # Irregular backed beds at both edges of the sports complex.
 for x,y in [(-37,-567),(-24,-568),(-9,-572),(24,-575),(39,-581),(89,-578),(233,-555),(246,-557),(256,-556),(278,-554),(289,-560),(299,-552)]:
  tree(x,y,-.03,r.uniform(.65,1.06))
  for j in range(22):shrub(x+r.uniform(-2,2),y+r.uniform(-1.46,1.46),.02,r.choice([0,1,2]),r.uniform(.48,.96))
 # Northern sports boulevard and tree-lined connector
 for j in range(34):
  x=-55+10.5*j
  if 53<x<112:continue
  if j%4:flowering(x,-497.61,0.,r.uniform(0,6.28),.91,.84,1.08)
  else:tree(x,-497.61,0.,.92)
  for l in range(11):shrub(x+r.uniform(-3.85,3.85),-497.6+r.uniform(-.94,.94),.01,r.choice([0,1]),r.uniform(.38,.77))
 a=radians(11.73)
 for side in (-1,1):
  for j in range(32):
   for k in range(2):
    x=side*14.43-9.92+(k-.5)*.45;y=-33.8+.512*j
    shrub(-496+x*cos(a)-y*sin(a),19+x*sin(a)+y*cos(a),.146*(j+1)+.225,r.choice([0,1]),r.uniform(.44,.64))
 for x,y in [(-518,-16),(-482,-8),(-510,-23),(-476,-21),(-481,-36)]:
  flowering(x,y,-.05,r.random()*6.28,1.01,1.015,1.21)
 for k in range(45):
  x=13.47-9.92+r.uniform(-2.45,2.45);y=-39.64+r.uniform(-1.16,1.39)
  if abs(x-3.55)<1.38 and y<-39.2:continue
  shrub(-496+x*cos(a)-y*sin(a),19+x*sin(a)+y*cos(a),.104,r.choice([0,1,2,3]),r.uniform(.34,.76))
 for j in range(33):
  shrub(37.2+r.uniform(-.79,.79),-545.19+r.uniform(-2.32,1.74),.78,r.choice([1,2,3,0]),r.uniform(.44,.91))
 # Extend the planted verge, retain the service vehicle centre line.
 for x,y in [(57.2,-553.13),(55,-535.6),(42.2,-544.7),(80.6,-557.7),(79.66,-537.1),(122.8,-494.9),(223,-554),(182,-594)]:
  tree(x,y,-.024,r.uniform(.55,.72))
  for j in range(28):shrub(x+r.uniform(-1.3,1.3),y+r.uniform(-1.7,1.7),.092,r.choice([0,1,2,3]),r.uniform(.42,.83))
 # actual per-point geometry across all camera angles
 for t,R in T.items():green.emitter('全域 · 乔木 '+str(t),D.meshes[types[t]],R,mass,src)
 for t,R in U.items():green.emitter('全域 · 林下 '+str(t),D.meshes[small[t]],R,und,src)
 for (ty,v),R in row.items():
  if ty=='summergreen':
   ob=green.emitter('花径 · 展叶 '+str(v),D.meshes[types[v]],R,annual[1],src)
   for j in (2,3):annual[j].objects.link(ob)
   continue
  phases={'cypress':'绿绿黄冬','bau':'花绿绿绿','flame':'绿花绿绿'}.get(ty,'绿绿绿绿')
  for st in sorted(set(phases)):
   if st=='冬' and cedar:continue
   ix=[i for i,p in enumerate(phases) if p==st]
   ob=green.emitter('全域 · '+ty+str(v)+' '+st,green.prototype(ty,v,st),R,mass if len(ix)==4 else annual[ix[0]],src)
   if len(ix)!=4:
    for k in ix[1:]:annual[k].objects.link(ob)
 print('Nursery',sum(map(len,T.values())),sum(map(len,U.values())),len(bloom),len(cedar),flush=True)
