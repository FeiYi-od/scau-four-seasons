# SPDX-License-Identifier: MIT
from shapely.geometry import Polygon,LineString,Point, MultiPolygon,box
from shapely.ops import polygonize,unary_union,linemerge
from shapely import affinity
import json,collections,math
from pathlib import Path
def xy(p):return (round((p[0]-113.353)*102400,2),round((p[1]-23.160)*110750,2))
pts,ww,rr=json.load(open('refs/area.json'))
W={i:(list(map(xy,p)),t) for i,p,t in ww}
R={i:(r,t) for i,r,t in rr}
def rel(i):
 ref,t=R[i];parts=lambda how:unary_union(list(polygonize([LineString(W[j][0]) for j,s in ref if s==how])))
 return parts('outer').difference(parts('inner'))
campus=rel(12384400)
def way(i):
 p,t=W[i]
 if len(p)>3 and p[-1]==p[0]:return Polygon(p).buffer(0)
 return LineString(p)
features=[(i,way(i),t) for i,(p,t) in W.items() if t and campus.buffer(1).intersects(way(i))]
features+=[(i,rel(i),t) for i,(r,t) in R.items() if i!=12384400 and t.get('type')=='multipolygon' and any(way(j).intersects(campus) for j,s in r)]
buildings=[(i,g,t) for i,g,t in features if 'building' in t and g.area>3 and g.intersection(campus).area>g.area*.5]
def info(i,g,t):return ' '.join(map(str,[i,t.get('name','-'),*[round(a) for a in g.bounds],int(g.area),t.get('building',''),t.get('building:levels','')]))
if __name__=='__main__':
 print(campus.area,campus.bounds,[(p.bounds,round(p.area)) for p in getattr(campus,'geoms',[campus])]);print(len(buildings),len(features))
 print(collections.Counter(t.get('building') for i,g,t in buildings),collections.Counter(t.get('building:levels') for i,g,t in buildings))
 print(collections.Counter(t.get('highway') for i,g,t in features),collections.Counter(t.get('leisure') for i,g,t in features))
 for i,g,t in features:
  if 'water' in t or 'natural' in t or 'sport' in t or 'leisure' in t or 'landuse' in t:print(info(i,g,t),t.get('natural',''),t.get('landuse',''),t.get('leisure',''),t.get('sport',''))
 for i,g,t in sorted(buildings,key=lambda a:a[1].centroid.x):
  print('B',info(i,g,t))
