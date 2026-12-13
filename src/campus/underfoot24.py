# SPDX-License-Identifier: GPL-3.0-only
"""Campus ground detailing in world space. Seeded by paths, actual mesh contacts and slope."""
import bpy, numpy as np, math, random
from math import pi,tau,sin,cos,sqrt
from mathutils import Vector as V,Matrix as M
from mathutils.bvhtree import BVHTree
from pathlib import Path
from collections import defaultdict
import green
from arena.gym import Fabric,material,FINISH
from avenue24 import loc,dust,tr,soil
D=bpy.data
def source():
 # Only evaluate sealed surfaces of the urban fabric. Terrain interpolation below exactly matches landscape.py's triangles.
 xyz=[];indices=[];names=[];off=0
 for ob in D.objects:
  if ob.type!='MESH' or not ob.name.startswith(('老舍、竹园、饭堂','门前石板','校园车行道','入口铺地与校道','路缘石及慢行带','人行道与连通','西南门外 · 退让','西南门 · 花坛','教四 ∙ 庭院方格','三馆 · 地面','庭院与泳馆 · 石砌','树伞广场 / 花池','泳馆 · 入口','稻香园 ∙ 前廊','图书馆 · 南入口｜前坪','图书馆 · 南入口｜石阶','西南门外 · 围树','西南门 · 前景灌丛','五号楼 · 校史馆')):continue
  mesh=ob.data;p=np.empty((len(mesh.vertices),3),'f');mesh.vertices.foreach_get('co',p.ravel());t=np.asarray(ob.matrix_world)
  xyz.append((p@t[:3,:3].T+t[:3,3]).astype('f'))
  f=np.empty((len(mesh.loop_triangles),3),'i');mesh.loop_triangles.foreach_get('vertices',f.ravel())
  indices.append(f+off);names.append((ob.name,len(f)));off+=len(p)
 return BVHTree.FromPolygons(np.vstack(xyz).tolist(),np.vstack(indices).tolist(),all_triangles=True)
def foot(c):
 r=random.Random(940892);u=r.uniform
 dem=np.load(Path(__file__).resolve().parent/'build/relief.npy',mmap_mode='r')
 def H(x,y):return soil(x,y,dem)
 FINISH.update({'树箅混凝土':('857c6a',.81,.02),'树箅缝':('45392c',.79,.03),'旧石米白':('aa9b87',.73,.05),'旧石暖灰':('a29889',.74,.04),'木樨叶':('846239',.82,.01),'朽叶褐':('5c412f',.72,.01),'旧叶黄':('ac812c',.88,.0),'早春青':('74803e',.81,.01),'灰枝':('544333',.84,.0)})
 for key in ('旧石米白','旧石暖灰','树箅混凝土'):dust(material(key),1.24,96)
 m=Fabric(c);m.part('门前石板 · 接通五号楼石阶')
 for i in range(9):
  x0=-930+i*.614;x1=x0+.607
  for j in range(11):
   y0=-26.64+j*.756;y1=y0+.749
   pts=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
   h=u(.021,.026)
   top=[(x,y,H(x,y)+h) for x,y in pts];m.prism([(x,y,z-.32) for x,y,z in top],top,r.choice(['旧石米白','旧石暖灰']))
 # Move the old forecourt planting to an actual sunken well by cutting away the slabs it traversed.
 plaza=next(ob for ob in D.objects if ob.name.startswith('西南门外 · 退让广场'))
 import bmesh
 bm=bmesh.new();bm.from_mesh(plaza.data);bm.verts.ensure_lookup_table()
 centers=[(-697.08,-505.65),(-674.24,-503.53)]
 mats=[s.name for s in plaza.data.materials]
 blocks=defaultdict(list)
 for f in bm.faces:blocks[min(q.index for q in f.verts)//8].append(f)
 # The street slab section consists of independent eight-vertex prisms.
 to_remove=[];clear=[]
 inv=tr.inverted()
 for a,b in centers:
  q=inv@V((a,b,.13));match=[]
  for group in blocks.values():
   if not any(f.normal.z>.82 and min((plaza.matrix_world@v.co).z for v in f.verts)>.07 for f in group):continue
   verts=set(v for f in group for v in f.verts)
   vs=[inv@(plaza.matrix_world@v.co) for v in verts]
   x=sum(v.x for v in vs)/len(vs);y=sum(v.y for v in vs)/len(vs)
   if abs(q.x-x)<1.59 and abs(q.y-y)<1.56:match+=vs;to_remove+=group
  if match:
   clear.append((min(p.x for p in match),max(p.x for p in match),min(p.y for p in match),max(p.y for p in match)))
 if to_remove:bmesh.ops.delete(bm,geom=list(set(to_remove)),context='FACES')
 bm.to_mesh(plaza.data);bm.free();plaza.data.update()
 m.flush()
 m=Fabric(c);m.part('西南门外 · 围树石沿')
 for xa,xb,ya,yb in clear:
  for l,h in ((xa,xa+.157),(xb-.157,xb)):
   for j in range(4):m.box(l,h,ya+j*(yb-ya)/4,ya+(j+1)*(yb-ya)/4-.006,-.2,.228,'树箅混凝土')
  for l,h in ((ya,ya+.157),(yb-.157,yb)):
   for j in range(3):m.box(xa+.157+j*(xb-xa-.314)/3,xa+.151+(j+1)*(xb-xa-.314)/3,l,h,-.2,.228,'树箅混凝土')
 if clear:
  m.flush()
  for o in m.parts:o.matrix_world=tr@M.Translation(o.location)
 bpy.context.view_layer.update()
 print('WELLS',clear,flush=True)
 bvh=source()
 groups=defaultdict(list);leaves=[];nt=0;types=['草簇 '+str(i) for i in range(5)]
 # Basal texture clumps follow actual terrain. Draw over contoured bare spots but never on paving.
 batches=[
  (-957,-927,-32,-12,9),(-952,-931,-29.18,-15.91,10),
  (1206,1245,621,635,6),(1220,1238,627,634.11,10),
  (-1226,-1208,49.22,60.68,8),(-1223,-1208,60.7,71,4),
  (-698,-673,-514,-492,5),(-711,-696,-495,-462,3),(-683,-661,-479,-448,2.4),
  (-599,-557,-357,-337,1.7),(-232,-193,-267,-219,.86),(-528,-476,-43,-21,2),
  (603,650,-600,-554,1.3),(-51,-9,-584,-559,1.1),
  (38,84,-592,-545,.86),(1197,1248,616,650,1),(-702,-657,-164,-128,1.1),
  (-1423,-1378,158,192,.82),(-226,-177,-675,-650,.78),(708,741,290,314,1),
  (-264,-206,457,509,.5),(-510,-443,-447,-424,.74),(869,934,-543,-500,.37)]
 for x0,x1,y0,y1,d in batches:
  for i in range(int(d*(x1-x0)*(y1-y0))):
   x=u(x0,x1);y=u(y0,y1);z=H(x,y)-.064
   hit=bvh.ray_cast((x,y,z+1.12),(0,0,-1),1.27)
   if hit[0] and hit[0].z>z-.013:
    if r.random()<.026 and hit[1].z>.91:leaves.append(tuple(hit[0]))
    continue
   if -1217.98<x<-1214.15 and 58.15<y<62.11:continue
   if -936<x<-926 and (y<-29 or y>-14):continue
   patch=.67+.17*cos(2.36*x+1.7*sin(y*.65))+.11*sin(3.1*y+.39*x)
   if r.random()>patch+.13:continue
   kind=r.choice(types);s=u(.55,1.22)
   rise=H(x+.17,y)-H(x-.17,y);pitch=H(x,y+.17)-H(x,y-.17);yaw=u(0,tau)
   ax=math.atan((pitch*cos(yaw)-rise*sin(yaw))/.34);ay=-math.atan((pitch*sin(yaw)+rise*cos(yaw))/.34)
   if (-959.5<x<-924.1 and -26.64<y<-18.32) or (1217<x<1226.7 and 611.8<y<634.1):continue
   groups[kind].append((x,y,z-.003,yaw,s*u(.97,1.32),s*s**.3,s*patch*u(.68,1.54),ax,ay))
   if r.random()<.019:leaves.append((x,y,z+.009))
 for k,v in groups.items():
  ob=green.emitter('五山草地 · '+k,D.meshes[k],[p[:7] for p in v],c,D.collections['种植原型'])
  axis=np.asarray([(p[-2],p[-1],p[3]) for p in v],dtype='f')
  ob.data.attributes['Rotation'].data.foreach_set('vector',axis.ravel());ob.data.update();nt+=len(v)
 # Discontinuous leaves and shed twigs on edges of paths. Small windrows accumulate near the high side.
 drawn=0
 for x,y,w,l,n in [(-697,-503,2.38,3.1,130),(-673,-502,2.7,3.5,170),(-689,-497,1.88,.46,180),(-683,-496,3.81,.58,95),(-684,-510,4.81,1.8,96),(1230,634.15,4,.34,96),(1226.3,631,1.22,2.93,78),(-943,-18.7,4.2,.27,72),(-937,-26.2,4.7,.43,113),(-1213,54,3.8,1.2,64),(-41,-561.39,6,.72,89),(-32,-570.53,6.7,1.18,115),(-495,-22.25,3,3,83),(702,-555.72,5,1.3,131),(681,-555.22,3.2,1.3,166),(50,-555.75,2.56,.91,72)]:
  for i in range(n):
   a=x+r.gauss(0,w*.57);b=y+r.gauss(0,l*.65);h=H(a,b)
   p,normal,*_=bvh.ray_cast((a,b,h+1.7),(0,0,-1),2.)
   if p and normal.z>.96 and p.z<h+.8:leaves.append((a,b,p.z+.0017))
 m=Fabric(c);m.part('林下 · 卷叶与细梗')
 for x,y,z in leaves:
  angle=u(0,tau);t=V((cos(angle),sin(angle),0));s=V((-sin(angle),cos(angle),0))
  p=V((x,y,z+.002));l=u(.014,.063);w=l*u(.26,.52);k=r.choice(['木樨叶','朽叶褐','旧叶黄','早春青'])
  if r.random()<.072:
   m.rod(p-t*l,p+t*l*.95+V((0,0,.005)),u(.0012,.0033),'灰枝',5)
   continue
  a=p-l*t+V((0,0,u(.002,.008)));b=p+t*l+V((0,0,u(.003,.019)))
  for sign in (-1,1):
   mid=p+sign*w*s+V((0,0,u(.003,.011)))
   m.face([a,p,mid],k);m.face([p,b,mid],k)
  drawn+=1
 m.flush()
 # Spread the parked cycles in small clusters rather than cloning precisely aligned silhouettes.
 for ob in sorted((o for o in D.objects if o.type=='MESH' and o.name.startswith('廊下 · 课间停放')),key=lambda x:x.name):
  if ob.location.x<0:
   ob.location.y+=u(-.36,.31);ob.rotation_euler.z+=u(-.29,.31);ob.scale*=u(.935,1.019)
   p,*_=bvh.ray_cast((ob.location.x,ob.location.y,.57),(0,0,-1),.78)
   if p:ob.location.z=p.z-min(v.co.z for v in ob.data.vertices)*ob.scale.z-.003
   for slot in ob.material_slots:
    key=slot.material
    if '烤漆钢架' in key.name or '轮圈蓝' in key.name:
     nm=key.copy();nm.name='通勤 · '+key.name;slot.link='OBJECT';slot.material=nm
     bs=nm.node_tree.nodes.get('Principled BSDF')
     if bs and not bs.inputs[0].is_linked:bs.inputs[0].default_value=green.e(r.choice(['1d3337','274a72','383c37','ac8a35','8e4239','369fc1']))
 print('UNDERFOOT',nt,drawn,flush=True);return nt,drawn
def apply():
 c=D.collections.new('五山 · 林下细部');D.collections['五山 · 全域共用'].children.link(c)
 return foot(c)
