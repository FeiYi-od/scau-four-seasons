# SPDX-License-Identifier: MIT
"""Optional upstream conversion only. Blender reads the bundled npz, never the other project."""
import pathlib,sys,os,json
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
old=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root.parent/'scau-campus'
sys.path.insert(0,str(old/'src'))
os.chdir(old)
from mesh import *
from architecture import special
import heritage,modern,shapely as shp
included={'library','hong','museum','schoolgate','econ','six','five'}
out={}
shore=json.loads((root/'stage/shore.json').read_text())
lakes=shp.union_all([Polygon(g).buffer(0) for g in shore.values()])
land=json.loads((root/'stage/land.json').read_text())['grass']
ground=shp.union_all([Polygon(v[:,:2]) for v in np.asarray(land['v'])[land['f']]])
src=json.loads((root/'research/geo/context.json').read_text())['features']
for kind,n,x,y,w,d,a,ids in special:
 if kind not in included:continue
 m=Mesh(n,'地标',x,y,0,radians(a))
 (modern if kind in ('library','econ','six') else heritage).build(kind,m,w,d)
 v,ix,c=m.arrays();tr=m.tr
 q=np.array(((cos(radians(a)),-sin(radians(a))),(sin(radians(a)),cos(radians(a)))))
 pts=v[:,:2]@q.T+[x,y]
 inside=shp.contains_xy(lakes,pts[:,0],pts[:,1])
 print(kind, 'inside lake',sum(inside),'beyond ground',sum(~shp.contains_xy(ground,pts[:,0],pts[:,1])),'near lake',shp.distance(shp.MultiPoint(pts),lakes))
 assert not inside.any()
 out[kind+'_vertices']=v;out[kind+'_faces']=ix;out[kind+'_swatches']=c[ix[:,0],0,:];out[kind+'_xform']=tr
np.savez_compressed(root/'stage/neighborhood.npz',**out)
