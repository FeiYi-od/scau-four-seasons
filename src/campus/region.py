# SPDX-License-Identifier: MIT
"""Metric domain for Wushan. Source geometry from fresh university-area OSM API extract.
The surface trend is a model, not surveyed heights. Campus + separate context layers."""
import json,math,pickle,random,sys
from pathlib import Path
import numpy as np, shapely as sh
from shapely.geometry import Polygon,Point,LineString,box,shape
from shapely import affinity
from shapely.ops import unary_union as union
from scipy.ndimage import gaussian_filter,map_coordinates,distance_transform_edt,percentile_filter
from scipy.spatial import cKDTree
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
base=json.load(open('geo/base.json'));extensions=json.load(open('geo/extension.json'))
def poly(a):return Polygon(a['xy'],a.get('holes',[])).buffer(0)
def slices(g):
 if g.is_empty:return
 if g.geom_type=='Polygon':
  if g.area>.014:yield g
 elif hasattr(g,'geoms'):
  for p in g.geoms:yield from slices(p)
def spread(it):return union([poly(a) for a in it])
def line(a):return LineString(a['xy'])
core=spread(base['boundary']);add=spread(extensions);site=core.union(add)
zone=box(-1630,-866,1630,1170)
houses=spread([a for a in extensions if a['kind']=='housing'])
forest=spread(a for a in base['land'] if a['id']==12562302 or a['tags'].get('landuse')=='forest')
courts=[a for a in base['sport'] if a['id']!=1492101786 and not 'building' in a['tags']]
games=spread(courts)
lakes=spread(base['water']+[a for a in extensions if a['kind']=='pond']).buffer(1.5).buffer(-1.5).simplify(.19)
orchards=spread([a for a in extensions+base['land'] if a.get('kind')=='farmland' or a.get('id') in [205485832,875393864,400487940]])
gym=box(-78,-593,310,-495)
study=union([box(-696,-501,-645,-470),box(-516,-32,-473,15),box(-571,-295,-416,-158),box(-162,-607,-103,-491),Point(-821,-209).buffer(15),Point(-559.4,325.4).buffer(8)])
protected=study.union(gym)
parks=union([box(622,-636,815,-521),box(-696,-527,-641,-438),protected,box(-850,-60,-779,129),box(-735,-152,-614,-45),games,lakes,box(-1218,32,-1081,83)])
def district(x,y):
 if houses.contains(Point(x,y)):return '茶山'
 if x>455:return ('启林北' if (x>1024 and y>286) or y>535 else '启林南') if y>0 else '泰山'
 if y>407 and x>-658 or x>-358 and y>248:return '燕山'
 if x<-1000 or x<-664 and y>136:return '华山'
 if x>-363 and y>-168:return '嵩山'
 if y<-291:return '南区'
 if x<-605:return '历史建筑区'
 return '中心区'
# Prefer traced ground-floor footprints. Keep non-OSM detections only when spatially distinct.
building=[]
for b in base['buildings']+base['context_buildings']:
 g=poly(b)
 if b['id'] in (360054041,991905327,205495143,205495149,205495154) or b['tags'].get('layer')=='-1' or b.get('omit_duplicate_of') or not zone.contains(g.centroid) or g.is_empty:continue
 building.append((b,g))
roads=[r for k in ('roads','context_roads') for r in base[k] if line(r).intersects(zone) and len(r['xy'])>1]
rivers=json.load(open('geo/streams.json'))
channel=union([line(q).buffer(q['width_m']*.52,quad_segs=3) for q in rivers]);
roadmask=union([line(r).buffer(max(.8,r['width_m']*.42),quad_segs=2) for r in roads if not r['tags'].get('bridge') and r['tags'].get('layer')!='-1'])
occupied=union([g for b,g in building]).buffer(1.3,quad_segs=2)
skips=union([channel,occupied,parks,roadmask,forest.buffer(-5),orchards.buffer(-7)])
sh.prepare(skips);sh.prepare(site)
kept=[]
for a in json.load(open('prep/extra.json')):
 if a['src'][0]['dataset']!='doi:10.5281/zenodo.8174931':continue
 q=affinity.scale(affinity.translate(shape(a['g']),-113.353,-23.16),102400,110750,origin=(0,0)).buffer(0)
 if not zone.contains(q) or q.area<44 or q.area>12000:continue
 c=q.centroid
 if skips.intersects(q) and q.intersection(skips).area>q.area*.11:continue
 if not site.covers(c) and (q.area<120 or site.distance(c)>185):continue
 hull=q.minimum_rotated_rectangle
 if hull.area<1.12*q.area and not hull.intersects(occupied):q=hull
 else:q=q.simplify(1.35)
 if any(g.intersection(q).area>.15*q.area for _,g in kept[-15:]):continue
 e={'id':a['id'],'name':'','tags':{'building':'residential' if houses.contains(c) else 'yes'},'source':'EAB','levels_hint':None,'area_m2':round(q.area,1)}
 kept.append((e,q))
building+=kept
special={371361763,371362290,205495150,614119152,614119153,614119155,205503560,360701428,205489317,614119172,693481413,1492101743,1492101744,1492101745,1492101746}
allblocks=union([g for _,g in building]+[protected])
print('buildings',len(building),'EAB new',len(kept),'inside',sum(site.covers(g.centroid) for _,g in kept),'chashan',sum(houses.contains(g.centroid) for _,g in kept),flush=True)
# 2-m interpolation grid. Filter treetop and rooftop spikes; fade into level pads at anchored sites.
STEP=2;XMIN=-1780;YMAX=1270;NC=1780;NR=1140
tx=from_origin(XMIN,YMAX,STEP,STEP)
def paint(geom):return rasterize([(geom,1)],out_shape=(NR,NC),transform=tx,all_touched=True,dtype='uint8')
def indices(x,y):return [(YMAX-y)/STEP-.5,(x-XMIN)/STEP-.5]
def sample(field,x,y):
 p=np.array(indices(np.asarray(x),np.asarray(y)))
 return map_coordinates(field,p.reshape(2,-1),order=1,mode='nearest').reshape(p.shape[1:])
def DEM():
 with rasterio.open('prep/surface.tif') as t:
  tile=t.read(1,window=((2920,3078),(1190,1358)))
  f=gaussian_filter(percentile_filter(tile,20,size=6),2.5)
  X=113.353+(XMIN+STEP*(.5+np.arange(NC)))/102400;Y=23.16+(YMAX-STEP*(.5+np.arange(NR)))/110750
  x,y=np.meshgrid(X,Y);c,r=(~t.transform)*(x,y)
  dem=map_coordinates(f,[r-2920-.5,c-1190-.5],order=3,mode='nearest')
  dem=np.clip((dem-np.percentile(dem,18))*.67,-3.7,21.)
 fl=union([box(-1196,26,-1110,78),box(-564,-63,-425,71),Point(-996.6,-24.9).buffer(13),box(-715,-503,-640,-451),lakes.buffer(5),games.buffer(8),protected.buffer(7),box(-151,-620,329,-470),box(287,-520,568,-449),Point(-996.66,-24.99).buffer(8),Point(-1015,-81).buffer(10),box(410,155,783,267)]+[g.buffer(5) for a,g in building if a['id'] in special])
 edge=distance_transform_edt(1-paint(fl))*STEP
 mask=np.clip(edge/72,0,1);dem*=mask**2*(3-2*mask)
 # Softly level each building's pad to minimise floating steps.
 pad=rasterize([(g.buffer(1.5),j+1) for j,(_,g) in enumerate(building)],out_shape=dem.shape,transform=tx,dtype='int32')
 dist,idx=distance_transform_edt(pad==0,return_indices=True)
 heights=np.array([0.]+[float(sample(dem,g.centroid.x,g.centroid.y)) for _,g in building])
 nearest=heights[pad[tuple(idx)]];alpha=np.clip(1-dist*.16,0,1)
 dem=dem*(1-alpha)+nearest*alpha
 dem[edge<1]=0
 pad4=paint(union([box(627,-610,806,-546)]+[g.buffer(3) for b,g in building if b['id'] in (205495146,205381523)]))
 blend=np.clip(1-distance_transform_edt(1-pad4)*.068,0,1)
 dem=dem*(1-blend)+blend*10.24
 print('relief extrema',dem.min(),dem.max(),flush=True)
 return dem.astype('f4')
if __name__=='__main__':
 h=DEM();np.save('build/relief.npy',h)
 for a,g in building:
  if a['id']==614119184:print([tuple(round(t,1) for t in p) for p in list(affinity.rotate(g,-11.73,origin=(-496,19)).exterior.coords)[:10]])
