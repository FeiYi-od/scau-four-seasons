# SPDX-License-Identifier: GPL-3.0-only
"""R23 • Add irregular planted verges and walkway life to the broader campus.
No change to original four studies. Coordinates within individual verges are illustrative."""
import bpy, math, os, sys, random
import numpy as np
from pathlib import Path
from mathutils import Vector as V
from math import cos,sin,pi,tau
from collections import defaultdict
root=Path(__file__).resolve().parent
os.chdir(root);sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
from arena.gym import Fabric,FINISH
import green
D=bpy.data
def run():
 c=D.collections.new('五山 · 林荫与日常');D.collections['五山 · 全域共用'].children.link(c)
 seasons=[D.collections[t+' · 物候与光照'] for t in '春夏秋冬']
 r=random.Random(81643);u=r.uniform
 dem=np.load('build/relief.npy')
 def z(x,y):
  i=(x+1780)/2-.5;j=(1270-y)/2-.5;a,b=int(i),int(j);s=i-a;t=j-b
  return float((1-t)*((1-s)*dem[b,a]+s*dem[b,a+1])+t*((1-s)*dem[b+1,a]+s*dem[b+1,a+1]))
 points=defaultdict(list)
 def shrub(x,y,h,s,k=None):
  m=k or r.choice(['PH_fern_02_b','PH_fern_02_c','PH_fern_02_d','PH_shrub_02_a_LOD1','PH_shrub_02_b_LOD1','PH_shrub_03_b_LOD1'])
  points[m].append((x,y,h-.034,u(0,tau),s,s*u(.78,1.19),s*u(.78,1.26)))
 def grove(x,y,s,k=0,H=None):
  h=z(x,y) if H is None else H
  a=u(0,tau);rot=(u(-.056,.056),u(-.093,.093),a)
  if k==1:
   key=r.choice(['0','3','4'])
   for j in range(2):
    obj=D.objects.new('院落 · 春花' if j==0 else '院落 · 枝叶',None if j==0 else D.meshes['PH_tree_small_02_LOD1'])
    if j==0:obj.instance_type='COLLECTION';obj.instance_collection=D.collections['双裂叶 · 花径 '+key];obj.empty_display_size=.1
    obj.scale=(s,s*u(.87,1.15),s*u(.95,1.15)) if j==0 else (s*1.93,s*1.82,s*2.15)
    obj.location=(x,y,h-.12);obj.rotation_euler=rot
    for season in (seasons[:1] if j==0 else seasons[1:]):season.objects.link(obj)
  else:
   name,scale=r.choice([('PH_island_tree_01_LOD1',1.88),('PH_island_tree_02_LOD1',2.53),('PH_jacaranda_tree_LOD1',.48)])
   points[name].append((x,y,h-.17,a,scale*s,s*scale*u(.87,1.13),scale*s*u(1.02,1.36)))
  for j in range(40):
   dx=u(-1.92,1.92);dy=u(-1.04,1.04)
   shrub(x+dx,y+dy,z(x+dx,y+dy) if H is None else h,u(.26,1.05))
 # Plant the sides, keeping the main east-west walk to the museum open.
 for x,y,s,k in [(-957,-35.45,1.16,0),(-953.1,-13.1,1.23,0),(-947.4,-28.91,1.29,1),(-945.4,-14.88,1.44,1),(-941.75,-30.82,.88,1),(-939.3,-13.35,1.32,1),(-932.4,-31.22,.88,1),(-930.16,-12.13,.81,1),(-942.03,-34.16,1.18,0),(-940.13,-7.2,1.2,0),
 (1211.2,631.51,.92,1),(1214.25,621.25,1.33,0),(1218.68,618.86,1.3,0),(1224.81,623.34,1.17,0),(1234.44,626.28,1.11,1),(1238.6,624.65,1.54,0),(1245.7,629.11,1.39,1),(1236.2,615.78,1.43,0),
 (-707.3,-498.45,1.54,1),(-670.29,-498.16,1.25,1),(-697.08,-505.65,1.35,0),(-674.24,-503.53,1.37,0)]:grove(x,y,s,k)
 for side in [-1,1]:
  for j in range(41):
   cx=u(-955,-929);cy=-22+side*u(5.76,10.32)
   for p in range(r.randint(5,17)):
    x=cx+u(-.71,.71);y=cy+u(-.47,.47)
    shrub(x,y,z(x,y),u(.2,.89))
 for j in range(33):
  cx=r.choice([u(1207,1215),u(1228,1249)]);cy=u(621.27,632.3)
  for p in range(9):
   x=cx+u(-.87,.87);y=cy+u(-.43,.43)
   shrub(x,y,z(x,y),u(.22,.83))
 # Rainwater channels and street trees outside the swimming hall. Confirm paving level on the geometry.
 from mathutils.bvhtree import BVHTree
 paving=[]
 for ob in D.objects:
  if ob.type=='MESH' and ob.name.startswith(('三馆 · 地面分格','泳馆 · 入口石阶','人行道与连通','入口铺地与校道侧缘','路缘石及慢行','校道与','校园车行道','路侧立缘')):
   pts=[ob.matrix_world@v.co for v in ob.data.vertices]
   if len(pts)>0:paving.append(BVHTree.FromPolygons(pts,[p.vertices[:] for p in ob.data.polygons]))
 def lev(x,y):
  hits=[z(x,y)+.005]
  for mesh in paving:
   hit=mesh.ray_cast((x,y,.49),(0,0,-1),1.3)[0]
   if hit:hits.append(hit.z)
  return max(hits)
 FINISH.update({'雨口石':('827d70',.8,.024),'铁篦':('454340',.61,.38),'雨口':('1e1a17',.98,.01),'香樟落叶':('8e652c',.89,.0),'褐叶末':('694229',.9,.0),'新叶末':('90813f',.8,.0)})
 m=Fabric(c);m.part('泳馆 · 树池与路缘雨口')
 bikes=[o for o in D.objects if o.name.startswith(('通勤单车','电动自行车')) and o.type=='MESH']
 def cycles(x,y,n,ang,get):
  for j in range(n):
   if r.random()<.18:continue
   a=x+.83*j;b=y+u(-.29,.27);q=r.choice(bikes).copy();q.name='廊下 · 课间停放';q.animation_data_clear()
   q.location=(a,b,get(a,b));q.rotation_euler.z=ang+u(-.27,.27);c.objects.link(q)
 cycles(-45.2,-560.65,7,1.62,lev);cycles(-21.3,-564.38,6,1.29,lev)
 cycles(1231.2,634.69,8,1.77,lambda x,y:z(x,y)+.033)
 cycles(708.51,-550.65,9,1.4,lambda x,y:10.305)
 for x,y,s in [(-53.32,-571.2,1.34),(-46.58,-571.67,.87),(-17.26,-576.52,1.1)]:
  h=lev(x,y)
  m.box(x-2.13,x+2.13,y-1.13,y+1.13,h-.31,h+.126,'雨口石')
  m.box(x-2.02,x+2.02,y-1.02,y+1.02,h+.124,h+.136,'雨口')
  grove(x,y,s,0,h+.17)
 for x,y in [(-49.67,-569.27),(-37.61,-571.37),(-21.4,-574.18),(-9,-576.31)]:
  h=lev(x,y)+.012
  m.box(x-.388,x+.388,y-.225,y+.225,h-.038,h,'铁篦')
  for row in [-1,1]:
   for j in range(15):
    a=x-.353+.047*j;b=y+.094*row
    m.box(a,a+.023,b-.078,b+.078,h,h+.002,'雨口')
 # Accumulated leaves vary in scale and curl, with the bulk near the path edges.
 for x,y in [(-938,-25.87),(-943,-18.57),(-935,-18.5),(-948,-26.29),(-941,-25.8),(-932,-25.68),(1231,634.3),(1237.91,634.7),(-45.24,-570.95),(-52.16,-570.95)]:
  for i in range(83):
   a=x+r.gauss(0,1.71);b=y+r.gauss(0,.41)
   h=(lev(a,b) if -100<a<0 else z(a,b)+.029)+u(.0025,.007)
   t=u(0,tau);l=u(.022,.078);w=l*u(.26,.52)
   def tip(u,v,h1):return (a+u*l*cos(t)-v*w*sin(t),b+u*l*sin(t)+v*w*cos(t),h+h1)
   poly=[tip(-1,0,.006),tip(-.31,-1,.001),tip(.48,-.7,0),tip(1,0,.014),tip(.28,.88,.002),tip(-.45,.87,.003)]
   m.prism([(a1,b1,h1-.0017) for a1,b1,h1 in poly],poly,r.choice(['香樟落叶','褐叶末','新叶末']))
 m.flush()
 for name,t in points.items():green.emitter('廊下林缘 · '+name,D.meshes[name],t,c,D.collections['种植原型'])
 # Re-space people at the approaches, retaining each mesh, away from the access to the circular lecture hall.
 for who,x,y in [('教四 · 同行.001',684.12,-559.6),('教四 · 课间.005',685.03,-559.86),('教四 · 课间.006',716.8,-550.1),('教四 · 课间.001',666.51,-559.41),('三馆 · 同行.002',40.2,-544.66),('三馆 · 课间.010',41.31,-544.91),('图书馆 · 课间.005',-491.63,-5.33)]:
  if who in D.objects:
   ob=D.objects[who];ob.location.x=x;ob.location.y=y
   if who.startswith('图书馆'):ob.location.z=D.objects['图书馆 · 课间.003'].location.z
 if D.objects.get('城中 · 路人.008'):
  ob=D.objects['城中 · 路人.008'];ob.location=(-932.14,-23.75,z(-932.14,-23.75)+.027)
  pair=D.objects['城中 · 路人.009'];pair.location=(-931.93,-25.03,z(-931.93,-25.03)+.026)
  pair.hide_render=False;pair.hide_viewport=False;pair.rotation_euler.z=ob.rotation_euler.z+2.84
 cam=next(ob for ob in D.objects if ob.name.startswith('W71 ·'))
 cam.location=(-958.37,-25.48,14.27)
 q=V((-920.14,-21.03,8.38))-cam.location
 cam.rotation_euler=q.to_track_quat('-Z','Y').to_euler();cam.data.dof.focus_distance=q.length;cam.data.lens=24.2;cam.data.shift_y=.013
 D.lights['五号楼 · 反光面'].energy=1345
 # Rebuild the three projecting elliptical eaves from the measured footprint, with continuous shading on curved strips.
 import clocktower as ct
 for i,(key,(x,y,rx,ry,h)) in enumerate(ct.HALLS.items()):
  old=D.objects['教四 ∙ '+'西中东'[i]+'圆厅 ∙ 白色悬挑屋顶'];p=ct.part(c);n=384
  def oval(prof,mat):
   p.sweep([[((rx+d)*cos(t*tau/n),(ry+d)*sin(t*tau/n),zz) for t in range(n)] for zz,d in prof],mat)
  oval([(h-.767,-2.68),(h-.554,-.229),(h-.492,-.027),(h-.074,0),(h-.04,-.102)],'白檐')
  oval([(h-.078,-.081),(h+.053,-.084),(h+.092,-.178)],'灰钢')
  oval([(h+.067,-.171),(h+.109,-.238)],'屋顶铝板')
  for j in range(-int((ry-.3)/.558),int((ry-.3)/.558)+1):
   v=j*.558;w=(rx-.251)*max(.0001,1-(v/(ry-.24))**2)**.5
   p.slab(0,v,2*w,.032,h+.108,h+.147,'合金')
  tmp=ct.commit(p,'收边 · 悬挑屋盖',x,y)
  old.data=tmp.data;D.objects.remove(tmp,do_unlink=True)
 print('VERGE',sum(map(len,points.values())),flush=True)
if __name__=='__main__':run()
