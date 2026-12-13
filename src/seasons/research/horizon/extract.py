# SPDX-License-Identifier: MIT
"""Build optional horizon cache with numpy, pillow, scipy. Paths refer to the studio root."""
import hashlib,json,numpy as np
from pathlib import Path
from PIL import Image
from scipy.ndimage import percentile_filter, gaussian_filter
R=Path(__file__).resolve().parents[2]
f=R/'research/geo/raw/cop30.tif'
m=json.load(open(R/'research/geo/dsm_reference.json'))
assert hashlib.sha256(f.read_bytes()).hexdigest()==m['sha256']
data=np.array(Image.open(f),dtype=np.float32)
# Rows ordered south to north. 28.44 × 30.76 m. Retain taller peaks and real saddles.
x=(np.arange(905,1636)/3600-.353)*102400
y=(.84-np.arange(3210,2644,-1)/3600)*110750
xx,yy=np.meshgrid(x,y)
arr=data[2645:3211,905:1636][::-1].copy()
dist=np.minimum.reduce([np.hypot(xx-X,yy-Y) for X,Y in [(-750,-200),(-491,-200),(-135,-541),(-805,-171),(-575,350),(-398,228),(-583,480),(-265,264)]])
# Smooth only urban lowlands. The vegetation silhouettes of the ridge remain in the DSM.
low=gaussian_filter(percentile_filter(arr,25,size=5),1.0)
ridge=np.clip((low-58)/62,0,1)
surf=low+(arr-low)*(.22+.78*ridge)
fall=np.clip((dist-332)/452,0,1);fall=fall*fall*(3-2*fall)
Z=(-3.95+(surf-33.2)*fall).astype('f')
# farther sectors need no ground detail for these four sites; decimate grid beyond 5km.
def samples(a):
 k=np.arange(len(a))
 return ((abs(a)<4600)|(k%2==0))
ix=samples(x);iy=samples(y)
np.savez_compressed(R/'stage/horizon.npz',x=x[ix].astype('f'),y=y[iy].astype('f'),z=Z[iy,:][:,ix],raw=arr[iy,:][:,ix])
print(Z.shape,Z.min(),Z.max(),'grid',int(sum(ix)*sum(iy)))
# OSM point and distant off-campus building silhouettes. No implicit raster geometry.
src=Path(__file__).with_name('outline.json')
if not src.exists():
 legacy=R.parent/'scau-campus/refs/area.json'
 ns,ways,_=json.loads(legacy.read_text())
 def xy(p):return [round((p[0]-113.353)*102400,2),round((p[1]-23.16)*110750,2)]
 objects=[]
 for id,points,t in ways:
  if 'building' not in t or len(points)<4 or points[0]!=points[-1]:continue
  pts=[xy(p) for p in points[:-1]];cx,cy=np.mean(pts,axis=0)
  if cy<980 and not (cy>150 and cx>920):continue
  if abs(cx+500)>2200 or cy>2900:continue
  area=abs(sum(u[0]*v[1]-u[1]*v[0] for u,v in zip(pts,pts[1:]+pts[:1]))*.5)
  if area<168:continue
  objects.append([id,pts,t.get('building:levels'),t.get('building')])
 tower=next([id,xy(p)] for id,p,t in ns if id==10677742347)
 meta={'license':'© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright','source_sha256':hashlib.sha256(legacy.read_bytes()).hexdigest(),'tower':tower,'outlines':objects}
 src.write_text(json.dumps(meta,ensure_ascii=False,indent=1))
 print(len(objects),tower)
p=json.load(open(R/'research/architecture/photocal/C15.json'))
tower=json.load(open(src))['tower']
for z in [17,22,24,25,26,30]:
 u,v,w=np.array(p['world_rotation_rows']).T @ ([*tower[1],z]-np.array(p['world_camera']))
 print(z,515-u/w*1030*p['lens_mm_on_36mm']/36,231.5+v/w*1030*p['lens_mm_on_36mm']/36)
