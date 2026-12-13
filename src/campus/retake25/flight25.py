# SPDX-License-Identifier: GPL-3.0-only
"""Metric high obliques: open from the whole boundary and close over it with an optical pull."""
from math import sin,cos,radians
from mathutils import Vector as V,Matrix
from bpy_extras.object_utils import world_to_camera_view
from pathlib import Path
import json, bpy
from walk25 import linear
import takes
def apply():
 poly=json.loads((Path(__file__).resolve().parents[1]/'geo/base.json').read_text())['boundary']
 points=[V((*xy,6.)) for ring in poly for xy in ring['xy']]
 r={}
 for i in (1,42):
  s=takes.set_take(i);a=s.camera
  a.animation_data_clear();a.data.animation_data_clear()
  a.data.shift_x=0.;a.data.shift_y=0.;a.data.sensor_width=36.;a.data.sensor_fit='HORIZONTAL'
  first=s.frame_start;last=s.frame_end
  # Different straight aerial runs. Relative to the published survey grid.
  for f in sorted(set([first,last]+list(range(first-3,last+5,3)))):
   p=(f-first)/(last-first);p=p if i==1 else 1.-p
   z=2970.-(91 if i==1 else 81)*p
   loc=V((10.,-371.,2970.))+V(((-97 if i==1 else 85)*p,(58 if i==1 else -83)*p,z-2970.))
   pan=p*(.74+.26*p*(3.-2*p))
   aim=V((10.-(238 if i==1 else 188)*pan,66.-(159 if i==1 else 96)*pan,6.))
   a.location=loc
   axis=(aim-loc).normalized();right=axis.cross(V((0,1,0))).normalized()
   a.rotation_euler=Matrix((right,right.cross(axis),-axis)).transposed().to_euler()
   a.data.lens=32.22+(7.1 if i==1 else 5.7)*pan
   a.data.dof.focus_distance=(aim-loc).length
   a.keyframe_insert('location',frame=f);a.keyframe_insert('rotation_euler',frame=f)
   a.data.keyframe_insert('lens',frame=f);a.data.dof.keyframe_insert('focus_distance',frame=f)
  linear(a.animation_data);linear(a.data.animation_data)
  rows=[]
  for f in (first,(first+last)//2,last):
   s.frame_set(f);bpy.context.view_layer.update()
   u=[world_to_camera_view(s,a,v) for v in points];xr=[p.x for p in u];yr=[p.y for p in u]
   rows.append(dict(frame=f,rangeX=[min(xr),max(xr)],rangeY=[min(yr),max(yr)],vertices=len(u),inside=sum(.001<=p.x<=.999 and .001<=p.y<=.999 and p.z>0 for p in u),lens=a.data.lens))
  r[str(i)]=rows
  print('PERIMETER',i,rows,flush=True)
  row=rows[0 if i==1 else -1]
  assert row['inside']==len(points),row
  a['总览轮廓顶点数']=row['inside'];a['校界取自']='geo/base.json → boundary | 本部、泰山、启林'
 return r
