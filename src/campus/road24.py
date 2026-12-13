# SPDX-License-Identifier: GPL-3.0-only
"""Conform the gatehouse lane and adjoining verge on a common surface."""
from pathlib import Path
import bpy,numpy as np,bmesh
from avenue24 import soil
D=bpy.data
def apply():
 dem=np.load(Path(__file__).resolve().parent/'build/relief.npy',mmap_mode='r')
 def H(x,y):return soil(x,y,dem)
 x,y=-1216.63,65.47
 ob=D.objects['老园 · 庭荫.001'];ob.location=(x,y,H(x,y)-.149)
 for name,offset in [('路缘石及慢行带',.067),('校园车行道',.116)]:
  mesh=D.objects[name].data
  bm=bmesh.new();bm.from_mesh(mesh)
  near=lambda v,r: -1216-r<v.co.x<-1216+r and 60-r<v.co.y<60+r
  edges=[e for e in bm.edges if any(near(v,34) for v in e.verts)]
  bmesh.ops.subdivide_edges(bm,edges=edges,cuts=7,use_grid_fill=True)
  for v in bm.verts:
   if near(v,33):
    x,y,z=v.co;t=min(1,(33-max(abs(x+1216),abs(y-60)))/6)
    v.co.z=z+(H(x,y)+offset-z)*t
  bm.normal_update();bm.to_mesh(mesh);bm.free();mesh.update()
  print('REGRADED',name,len(edges),flush=True)
 # The trial-bed generator originally included an ornamental front yard as crops.
 for ob in D.objects:
  if not ob.name.startswith('试验条田 · '):continue
  bm=bmesh.new();bm.from_mesh(ob.data)
  ff=[f for f in bm.faces if any(-1233<v.co.x<-1212 and 35<v.co.y<69 for v in f.verts)]
  if ff:
   bmesh.ops.delete(bm,geom=ff,context='FACES');bm.to_mesh(ob.data);ob.data.update()
  bm.free()
