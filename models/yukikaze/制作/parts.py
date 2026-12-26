# SPDX-License-Identifier: GPL-3.0-only
"""Longitudinal display cutaways. Historical topology, illustrative space and equipment."""
from pathlib import Path
import sys,math
from math import pi,cos,sin
import bpy as b
import numpy as np
from mathutils import Vector
D=Path(__file__).resolve().parent
BASE=D.parent
pal=[
 ('Oxide','953D39',.16),('Waterline','182F3B',.21),('Hull','687F92',.32),('Structures','A2B4BD',.26),('Steel','546A75',.35),('Teak','C19F77',.04),
 ('Graphite','253846',.25),('Frames','75888C',.34),('Cut','FFC56C',.37),('Bulkhead','39505A',.28),('Ivory','EEE1C4',.11),('Trim','A4BDC0',.37),
 ('Burner','E78337',.45),('Copper','B6562D',.52),('Brass','F7B764',.49),('Blue','276B86',.3),('Turbine','309D94',.31),('Seafoam','85DBBD',.25),
 ('Machined','D0D8D6',.63),('SteelRed','D94534',.33),('Canvas','9FB6C3',.06),('White','FFF3DC',.09),('Walnut','A9613F',.1),
 ('Birch','D19B62',.06),('Rubber','101F27',.12),('Lamps','FFF0BB',0),('Tile','5F877D',.26),('Marine','11586A',.38),('Deck','425660',.22)]
def rgb(h):
 def ch(c):
  v=int(c,16)/255
  return ((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
 return (*(ch(h[i:i+2]) for i in (0,2,4)),1)
def material(name,c,m):
 mat=b.data.materials.new(name);mat.use_nodes=True
 mat.diffuse_color=rgb(c);pr=mat.node_tree.nodes.get('Principled BSDF')
 pr.inputs['Base Color'].default_value=rgb(c)
 pr.inputs['Roughness'].default_value=.48-.35*m
 pr.inputs['Metallic'].default_value=m
 if name in ('Lamps','Cut'):
  pr.inputs['Emission Color'].default_value=rgb(c)
  pr.inputs['Emission Strength'].default_value=2.0 if name=='Lamps' else .10
 return mat
def mesh(name,p,f,ids,smooth=None):
 me=b.data.meshes.new(name)
 me.from_pydata(p,[],f);me.update()
 mi,ids=np.unique(np.asarray(ids,dtype='i4'),return_inverse=True)
 for i in mi:me.materials.append(mats[i])
 me.polygons.foreach_set('material_index',ids.flatten().astype('i4'))
 if smooth is not None:me.polygons.foreach_set('use_smooth',np.array(smooth,bool))
 me.validate(clean_customdata=True);me.update()
 assert not me.validate(),name
 ob=b.data.objects.new(name,me)
 col=name.split('_')[0]
 if col not in cols:
  cols[col]=b.data.collections.new(col+' · '+names[col]);scene.collection.children.link(cols[col])
 cols[col].objects.link(ob);return ob
names=dict(Rig='回转关节',Shell='外形与上层建筑',Cover='可拆侧板',Deck='甲板与隔壁',Living='住舱与膳食',Boiler='锅炉',Engine='轮机',Shaft='传动轴系',Service='冷库与勤务')
def start(name):
 global buf
 buf=[name,[],[],[],[]]
def done():
 name,p,f,ids,s=buf
 return mesh(name,p,f,ids,s)
def poly(p,faces,m,smooth=0):
 _,pts,fs,ms,sm=buf
 off=len(pts);pts.extend(p)
 fs.extend([tuple(off+i for i in f) for f in faces])
 ms.extend([m]*len(faces));sm.extend([True]*smooth);sm.extend([False]*(len(faces)-smooth))
def panel(x,y,z,w,d,h,m,r=0):
 # section in XZ extruded along Y. Optional bevel across its four long edges.
 u=w/2;v=h/2
 xz=([(-u,-v),(u,-v),(u,v),(-u,v)] if not r else
     [(-u+r,-v),(u-r,-v),(u,-v+r),(u,v-r),(u-r,v),(-u+r,v),(-u,v-r),(-u,-v+r)])
 n=len(xz)
 poly([(x+a,y+j*d*.5,z+c) for j in (-1,1) for a,c in xz],
      [tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],m)
B=panel
def slab(a,c,w1,w2,z,h,m,y=0):
 poly([(x,y+q*w,r) for r in (z-h,z) for x,w in ((a,w1),(c,w2)) for q in (1,-1)],
      [(3,2,0,1),(4,5,7,6),(0,4,6,2),(1,3,7,5),(0,1,5,4),(3,2,6,7)],m)
def tube(a,c,r,m,n=10,r2=None):
 p=Vector(a);q=Vector(c);l=(q-p).normalized()
 u=l.cross(Vector((0,0,1) if abs(l.z)<.9 else (1,0,0))).normalized();v=l.cross(u)
 ring=[u*cos(2*pi*i/n)+v*sin(2*pi*i/n) for i in range(n)]
 poly([tuple(o+d*w) for o,w in ((p,r),(q,r if r2 is None else r2)) for d in ring],
 [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(reversed(range(n))),tuple(range(n,2*n))],m,n)
def tx(x,y,z,s,r,m,n=14):tube((x-s/2,y,z),(x+s/2,y,z),r,m,n)
def ty(x,y,z,s,r,m,n=16):tube((x,y-s/2,z),(x,y+s/2,z),r,m,n)
def tz(x,y,z,s,r,m,n=12):tube((x,y,z-s/2),(x,y,z+s/2),r,m,n)
def pipe(path,r,m,n=8):
 for p,q in zip(path,path[1:]):tube(p,q,r,m,n)
def wheel(x,y,z,r,m=19):
 ty(x,y,z,.18,.075,18,10)
 def pt(i):return (x+r*cos(i*pi/6),y-.08,z+r*sin(i*pi/6))
 for i in range(12):
  tube(pt(i),pt(i+1),.026,m,6)
  if i%4==0:tube(pt(i),(x,y-.08,z),.018,m,5)
def dial(x,y,z,r=.15):
 ty(x,y,z,.085,r,6);ty(x,y-.05,z,.024,r*.78,21)
 tube((x,y-.066,z),(x-.38*r,y-.066,z+.51*r),.014,19,5)
