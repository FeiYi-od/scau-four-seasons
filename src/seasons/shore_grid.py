# SPDX-License-Identifier: MIT
"""Build multi-resolution water meshes in local metres. Run from project root with numpy, scipy, shapely."""
from pathlib import Path
import numpy as np,shapely as sh,json
from scipy.spatial import Delaunay
root=Path(__file__).resolve().parent
data=json.loads((root/'stage/shore.json').read_text())
result={}
for name,pts in data.items():
 if name not in ('hongze','ningyin'):continue
 poly=sh.Polygon(pts);sh.prepare(poly);a,b,c,d=poly.bounds
 tx,ty=(-800,-210) if name=='hongze' else (-460,221)
 points=[np.array(poly.exterior.segmentize(.28).coords[:-1])]
 for r1,r2,step in [(29,1000,.59),(12,29,.207),(0,12,.061)]:
  xx,yy=np.meshgrid(np.arange(max(a,tx-r2),min(c,tx+r2),step),np.arange(max(b,ty-r2),min(d,ty+r2),step))
  di=np.hypot(xx-tx,yy-ty);k=(di>=r1)&(di<r2)&sh.contains_xy(poly,xx,yy)
  points.append(np.array([xx[k],yy[k]]).T)
 # Fine water under all 4 trajectories without a second sheet or coincident vertices.
 p=np.vstack(points)
 x0,x1,y0,y1=(-807.5,-802.4,-213.95,-205.32) if name=='hongze' else (-463.47,-456.7,219.1,223.1)
 # Larger cells near the outer margins, jittered samples to avoid grid aligned waves.
 select=(p[:,0]>x0)&(p[:,0]<x1)&(p[:,1]>y0)&(p[:,1]<y1)
 p=p[~select];step=.016
 xg,yg=np.meshgrid(np.arange(x0+.008,x1,step),np.arange(y0+.008,y1,step))
 extra=np.column_stack((xg.ravel(),yg.ravel()));extra+=np.random.default_rng(56741).uniform(-.002,.002,extra.shape)
 p=np.vstack([p,extra[sh.contains_xy(poly,*extra.T)]]);f=Delaunay(p).simplices
 ref=p[f].mean(axis=1);f=f[sh.contains_xy(poly,*ref.T)]
 result[name+'p']=p.astype('f');result[name+'f']=f.astype('i');print(name,len(p),len(f))
np.savez_compressed(root/'stage/water.npz',**result)
