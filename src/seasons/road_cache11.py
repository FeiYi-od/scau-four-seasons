# SPDX-License-Identifier: MIT
"""Run with Shapely 2.1+ from the source root. Data © OSM contributors, ODbL."""
import shapely as s,numpy as np,json
from pathlib import Path
ctx={f['way']:f for f in json.load(open('research/geo/context.json'))['features']}
domain=s.box(-561.27,-299.52,-421.27,-263.52)
def path(i,width):return s.LineString(ctx[i]['xy']).buffer(width/2,quad_segs=4)
bridge=path(614119182,9.5)
road=bridge.union(path(1492124751,5.6))
plaza=s.Polygon(ctx[614119165]['xy']).intersection(s.box(-543,-300,-445,-277))
wing=plaza.difference(s.box(-502.62,-300,-479.89,-270))
pavement=road.buffer(1.28,quad_segs=3).union(wing).union(path(693383713,2.35)).union(path(1492124752,2.35)).difference(road)
data={}
for k,region,z in [('road',road,.018),('foot',pavement,.052)]:
 geom=region.intersection(domain)
 v=[];f=[]
 for p in s.get_parts(geom):
  if p.geom_type!='Polygon':continue
  for tri in s.get_coordinates(s.constrained_delaunay_triangles(p)).reshape(-1,4,2):
   if not s.is_ccw(s.LinearRing(tri)):tri=tri[::-1]
   i=len(v);f.append((i,i+1,i+2));v.extend((x,y,z) for x,y in tri[:3])
  for ring in [p.exterior,*p.interiors]:
   for a,b in zip(list(ring.coords),list(ring.coords)[1:]):
    i=len(v);v.extend([(*a,z),(*a,0),(*b,0),(*b,z)]);f.extend([(i,i+1,i+2),(i+2,i+3,i)])
 data[k+'v']=np.array(v,'f');data[k+'f']=np.array(f,'i')
print('cross sections on forecourt, x, road and pavement y extents from new polygons')
for x in (-502.62,-491.27,-479.89):
 seg=s.LineString([(x,-305),(x,-270)])
 print(x,road.intersection(seg).bounds[3],road.buffer(1.28).intersection(seg).bounds[3])
data['line']=np.asarray(ctx[614119182]['xy'])
np.savez_compressed('stage/pyroad.npz',**data)
