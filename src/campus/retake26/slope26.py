# SPDX-License-Identifier: GPL-3.0-only
"""Patchy lower storey on the woodland polygon. No baked paths, metric emitter points."""
from pathlib import Path
import random,json,math
base=Path(__file__).resolve().parent;root=base.parent
def make():
 import sys,os
 os.chdir(root);sys.path.insert(0,str(root))
 import drafting as t
 from shapely.geometry import Polygon,LineString,Point
 from shapely.ops import unary_union
 b=json.loads((root/'geo/base.json').read_text())
 q=next(g for g in b['land'] if g['id']==1492129157)
 poly=Polygon(q['xy'],q['holes']).buffer(-.42).intersection(t.box(-681,-454,-648,-394))
 skip=unary_union([LineString(i['xy']).buffer(i['width_m']*.5+1.48) for i in b['roads'] if LineString(i['xy']).distance(poly)<18]+[Polygon(i['xy']).buffer(2) for i in b['buildings']+b['sport']+b['water'] if Polygon(i['xy']).distance(poly)<7])
 poly=poly.difference(skip);r=random.Random(3299);p=[]
 for cx,cy in [(-672,-443),(-669,-434),(-663,-429),(-666,-420),(-661,-412),(-658,-405),(-666,-401)]:
  for i in range(42):
   x,y=r.gauss(cx,3.25),r.gauss(cy,2.56)
   if not poly.contains(Point(x,y)) or any((x-a)**2+(y-b)**2<.42 for a,b,*_ in p):continue
   s=r.uniform(.51,1.4)*(1 if i%6 else 1.5)
   p.append([x,y,t.level(x,y)-.11,r.random()*math.tau,s,s*r.uniform(.79,1.22),s*r.uniform(.55,1.27)])
 print('Woodland',q['tags'],len(p))
 assert len(p)>35
 (base/'slope26.json').write_text(json.dumps(p))
def apply():
 import green,bpy
 D=bpy.data;path=json.loads((base/'slope26.json').read_text())
 for i,prototype in enumerate(('PH_shrub_02_a_LOD1','PH_shrub_03_b_LOD1')):
  green.emitter('林缘地被 · 粤汉路东坡 %s'%i,D.meshes[prototype],path[i::2],D.collections['五山 · 粤汉路步道 26'],D.collections['种植原型'])
 # Avoid an oncoming walker crossing the first person's route on a one-metre footway.
 from avenue24 import loc,rot
 from mathutils import Vector
 import walk25
 ob=D.objects['棕榈道 · 步行 03'];ob.animation_data_clear()
 a=rot+math.atan(.0212);ob.rotation_euler.z=a
 for f in (152,251):
  y=31.8-(f-202)*1.16/24*math.cos(math.atan(.0212))
  ob.location=loc(-5.26-.0212*(y-14.787),y,.164)
  ob.keyframe_insert('location',frame=f)
 walk25.linear(ob.animation_data)
 sc=bpy.context.scene;walks=[D.objects['棕榈道 · 步行 %02d'%i] for i in (1,2,3)]
 separation=1000
 for frame in range(154,250):
  sc.frame_set(frame)
  p=[o.matrix_world.translation.copy() for o in walks]
  separation=min(separation,min((a-b).length for j,a in enumerate(p) for b in p[:j]))
 assert separation>3
 return {'groundcover':len(path),'closest_m':separation,'checked':96}
if __name__=='__main__':make()
