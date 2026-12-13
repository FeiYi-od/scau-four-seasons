# SPDX-License-Identifier: GPL-3.0-only
import bpy, numpy as np, math, bmesh
def clear_conflicts():
 seen=set()
 for ob in list(bpy.data.objects):
  if ob.type!='MESH' or not ob.modifiers or len(ob.data.polygons)>0 or len(ob.data.vertices)==0 or ob.data in seen:continue
  if not ob.name.startswith(('全域 · 林下','全域 · 乔木','全域 · flame','林间更新','林缘 · 斑块','花径 · 展叶')):continue
  me=ob.data;seen.add(me)
  if len(me.edges):continue
  u=np.empty((len(me.vertices),3),'f');me.vertices.foreach_get('co',u.ravel());t=np.asarray(ob.matrix_world);w=u@t[:3,:3].T+t[:3,3];x,y,z=w.T
  a=(-x-365.65-y-108.60)/math.sqrt(2);b=(y+108.6-x-365.65)/math.sqrt(2)
  if ob.name.startswith('全域 · 乔木'):
   for cx,cy in [(-347.9,-85.6),(-615.18,100.72),(-672.35,115.04),(-680.05,123.85),(-383.05,-97.95)]:
    for j in np.where((x-cx)**2+(y-cy)**2<.08)[0]:
     from mathutils import Vector
     pt=Vector(w[j].tolist());pt.z-=.264
     me.vertices[int(j)].co=ob.matrix_world.inverted()@pt
     me.update()
  portal=(abs(a)<6.4)&(b>1)&(b<14.12)
  apron=(x>-692)&(x<-674)&(y<120)&(y>97)
  east=(x>-626)&(x<-609.7)&(y>83)&(y<99)
  idx=np.where(portal|apron|east)[0]
  if len(idx):
   me['R41 种植冲突']=str(w[idx].round(3).tolist())
   bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
   bmesh.ops.delete(bm,geom=[bm.verts[int(i)] for i in idx],context='VERTS');bm.to_mesh(me);bm.free();me.update()
   print('CLEAR',ob.name,len(idx),flush=True)
def plant(street):
 import random
 from pathlib import Path
 t=[m for m in bpy.data.meshes if m.name.startswith("林缘 · 成熟阔叶")]
 if not t:return
 grid=np.load(Path(__file__).resolve().parents[1]/'build'/'relief.npy',mmap_mode='r')
 def elevation(x,y):
  u=(x+1779)/2;v=(1269-y)/2
  i=int(u);j=int(v);a=u-i;b=1-(v-j)
  return float((1-max(a,b))*grid[j+1,i]+min(a,b)*grid[j,i+1]+max(a-b,0)*grid[j+1,i+1]+max(b-a,0)*grid[j,i])-.06
 rng=random.Random(70904)
 for i,(x,y,s) in enumerate([(-383,-90,1.32),(-377,-88,1.21),(-367,-93,1.16),(-382,-112,.85),(-382,-119,1.28),(-381,-130,1.41),(-382,-138,1.38),(-382,-149,1.53),(-378,-154,1.34),(-372,-160,1.33),(-361,-161,1.21),(-346,-164,1.14),(-332,-161,1.27),(-329,-150,1.28),(-329,-139,1.17),(-328,-127,1.09),(-368,-85,1.44),(-381,-82,1.16),(-380,-74,1.29)]):
  o=bpy.data.objects.new('沿街树荫 · 冠幅拟合 %02d'%i,rng.choice(t))
  street.objects.link(o);o.location=(x,y,elevation(x,y))
  o.scale=(s*rng.uniform(.87,1.18),s*rng.uniform(.87,1.16),s*rng.uniform(1.12,1.36));o.rotation_euler.z=rng.random()*math.tau
  o['说明']='对照西南航片和入口照片估算树带和冠高，单株未实测'
def groundcover():
 import random
 import green as g
 from pathlib import Path
 rows=np.load(Path(__file__).resolve().parents[1]/'build'/'relief.npy',mmap_mode='r')
 def height(x,y):
  u=(x+1779)/2;v=(1269-y)/2
  i=int(u);j=int(v);a=u-i;b=1-(v-j)
  return float((1-max(a,b))*rows[j+1,i]+min(a,b)*rows[j,i+1]+max(a-b,0)*rows[j+1,i+1]+max(b-a,0)*rows[j,i])
 rng=random.Random(3284);u=rng.uniform
 b=g.Batch('三角市 · 树池腐殖质与沿街叶丛')
 for x,y,r in [(-347.90,-85.6,1.27),(-340.1,-89.6,1.08)]:
  for i in range(760):
   a=u(0,math.tau);d=u(.3,1.74)*r;xx=x+math.cos(a)*d;yy=y+math.sin(a)*d
   z=height(xx,yy)+max(.019,.159*(1-d/1.72))
   if i<104 and d<1.56:
    b.rod((xx,yy,z-.33),(xx+.08,yy-.03,z-.038),.31,'檐灰' if i%5==1 else '古铜框',9,.178,True)
   if i%5:
    phi=u(0,math.tau);ll=u(.032,.112);m=math.cos(phi)*ll;n=math.sin(phi)*ll
    b.add([(xx-m,yy-n,z),(xx+n*.4,yy-m*.4,z+.008),(xx+m,yy+n,z+.015),(xx-n*.4,yy+m*.4,z+.006)],[(0,1,2,3)],rng.choice(['米黄砂岩','绿篱','深砖','古铜框','细叶']))
   elif d>1.09:
    for j in range(12):
     phi=u(0,math.tau);ll=u(.097,.396);m=math.cos(phi)*ll;n=math.sin(phi)*ll
     b.add([(xx,yy,z-.11),(xx+m*.38+n*.073,yy+n*.38-m*.073,z+ll*.6),(xx+m,yy+n,z+ll*.39),(xx+m*.42-n*.073,yy+n*.42+m*.073,z+ll*.56)],[(0,1,2,3)],rng.choice(['绿篱','浅绿','细叶']))
 ob=b.commit()
 source=g.collection;target=bpy.data.collections['R41 · 三角市综合楼']
 target.objects.link(ob);source.objects.unlink(ob);ob.name='三角市 · 树下覆土与叶丛'
