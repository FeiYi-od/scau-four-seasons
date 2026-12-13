# SPDX-License-Identifier: MIT
"""Derive raised faces from the A1-01 artwork in SCAU's identity system. Academic identification only."""
import sys,json,pymupdf
from pathlib import Path
import shapely as sh,numpy as np
from shapely.geometry import Polygon
import mapbox_earcut as ear
pdf=pymupdf.open(sys.argv[1])
meshes=[]
def projection(p):return (round((p.x-539.607)/120.563,6),round((252.775-p.y)/120.563,6))
for art in pdf[5].get_drawings()[4:]:
 if not art['fill'] or art['rect'].y1>375:continue
 rings=[];p=[];end=None
 for spec in art['items']:
  k=spec[0];pts=spec[1:]
  if k not in ('c','l'):continue
  if not p or abs(pts[0]-end)>.001:
   if len(p)>2:rings.append(p)
   p=[pts[0]]
  if k=='c':
   a,k,h,z=pts
   steps=max(4,min(50,int(abs(z-a)*1.6)))
   for j in range(1,steps+1):
    t=j/steps;s=1-t;p.append(a*s**3+k*(3*s*s*t)+h*(3*s*t*t)+z*t**3)
  else:p.append(pts[-1])
  end=pts[-1]
 if len(p)>2:rings.append(p)
 if not rings:continue
 g=sh.symmetric_difference_all([Polygon(list(map(projection,r))).buffer(0) for r in rings])
 for polygon in sh.get_parts(sh.orient_polygons(g)):
  if polygon.area<.0000002:continue
  paths=[np.array(x.coords)[:-1,:] for x in [polygon.exterior,*polygon.interiors]]
  v=np.concatenate(paths);tri=ear.triangulate_float64(v,np.cumsum([len(x) for x in paths],dtype=np.uint32)).reshape(-1,3)
  meshes.append([v.tolist(),tri.tolist(),[len(x) for x in paths]])
print(len(meshes),'islands')
Path('prep/school_metal.json').write_text(json.dumps(meshes,separators=(',',':')))
