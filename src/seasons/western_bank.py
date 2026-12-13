# SPDX-License-Identifier: MIT
"""Replace the uniform 1.92 m shelf with a near-vertical bank along Yuehan Rd.
Run AFTER groundplan.py. Stationing and uncertainties in research/geo/recheck.
"""
from pathlib import Path
import json,shapely as s,numpy as np
from shapely import Polygon, LineString
root=Path(__file__).resolve().parent
stage=root/'stage'
land=json.loads((stage/'land.json').read_text())
ny=Polygon(json.loads((stage/'shore.json').read_text())['ningyin'])
road=LineString(next(f['xy'] for f in json.loads((root/'research/geo/context.json').read_text())['features'] if f['way']==857432471))
def edge(y):
 line=LineString([(-625,y),(-575,y)])
 x=road.intersection(line).x
 east=line.intersection(ny.boundary).bounds[0]
 gap=east-x;blend=min(1,max(0,(y-328)/10),max(0,(436-y)/11))
 return (x,east,blend)
# Cross section expressed as distance in metres east of the OSM road axis.
# The ramp converges toward the old 1.92 m shelf outside the edited interval.
samples=[]
for y in np.arange(328,436.1,.5):
 x,e,b=edge(y)
 old=min(x+6,e-1.92)
 join=old*(1-b)+min(x+3.5,e-1.87)*b
 landedge=join+(e-join-1.92)*(1-b)+1.32*b
 samples.append((x,y,e,join,landedge))
def strip(i,k):
 return Polygon([(p[i],p[1]) for p in samples]+[(p[k],p[1]) for p in reversed(samples)]).buffer(0)
region=strip(0,2);asph=strip(0,3);walk=strip(3,4)
# Retain source geometry beyond the street segment, including the bridge head.
bridge=LineString([(-596.30,335.44),(-549.17,335.47)]).buffer(1.8)
def addtop(key,mask,z):
 a=land[key];src=[Polygon([a['v'][i][:2] for i in f]) for f in a['f'] if all(a['v'][i][2]>0 for i in f)]
 flat=s.union_all(src).difference(region).union(mask.difference(bridge)).buffer(0)
 result={'v':[],'f':[]};index={}
 def pt(p,h):
  co=tuple(round(v,5) for v in (*p,h))
  if co not in index:index[co]=len(result['v']);result['v'].append(co)
  return index[co]
 for geom in s.get_parts(flat):
  if geom.area<.00001:continue
  for tri in s.get_parts(s.constrained_delaunay_triangles(geom)):
   coords=list(tri.exterior.coords[:-1])
   if not tri.exterior.is_ccw:coords.reverse()
   if tri.area>1.e-7:result['f'].append([pt(p,z) for p in coords])
  for ring in [geom.exterior]+list(geom.interiors):
   for p,q in zip(ring.coords,ring.coords[1:]):result['f'].append([pt(p,z),pt(q,z),pt(q,-z),pt(p,-z)])
 land[key]=result
addtop('asphalt',asph,.018);addtop('paving',walk,.052)
# An above-grade stone coping and full retaining wall meet the original lake boundary.
# The original sloping earth stays in place underneath the engineered bank.
walls=[]
for p in samples:
 x,y,e,k,m=p;walls.append([round(v,4) for v in (m,y,e)])
(stage/'westwall.json').write_text(json.dumps(walls))
(stage/'land.json').write_text(json.dumps(land,separators=(',',':')))
print('380',samples[104])
