# SPDX-License-Identifier: GPL-3.0-only
"""GIS companion from the reopened 3D surfaces.

The affine map is the inverse of project coordinates. Elevations are rough
project values Z+30 m, not a vertical transformation to a formal datum.
The lower layer is exposed soil and fitted lake bottom, not hidden cuts.
"""
from base74 import *
from bankindex import Triangles
from lakebed import targets,shape
import csv
from rasterio.transform import from_origin
def soils(folder):
 z=np.load(folder/'bed.npy').astype(float)
 a=np.load(ROOT/'model/final.npz')
 z+=a['walkbed']-a['prebank']
 # Query both actual meshes, respecting the dry seam and all island holes.
 pg=[shape(k[1])for k in targets]
 near=paint(sh.union_all(pg).buffer(10.5),1)
 xy=np.c_[X[near],Y[near]]
 shore=Triangles(folder)(xy)
 bed=Triangles(folder,('silt',))(xy)
 vals=np.where(np.isfinite(shore),shore,np.where(np.isfinite(bed),bed,z[near]))
 z[near]=vals
 z+=30.
 free=z.copy();depth=np.full(z.shape,np.nan)
 report=read(folder/'reopen.json')['shore']
 for row,g in zip(targets,pg):
  mask=sh.contains_xy(g, X,Y)
  plane=30.+float(report[row[1]][1]);free[mask]=plane
  depth[mask]=np.maximum(0.,plane-z[mask])
 return z,free,depth
def ll(x,y):return [round(113.353+x/102400,9),round(23.16+y/110750,9)]
def write_geo(folder,out):
 out.mkdir(parents=True,exist_ok=True)
 bottom,land,depth=soils(folder)
 mask=sh.contains_xy(domain,X,Y)
 attr='Project grid, local Z + 30 m, non-survey. OSM contributors (ODbL), GEDTM30 and Copernicus GLO-30. R74.3'
 tr=from_origin(113.353-1780/102400,23.16+1270/110750,2/102400,2/110750)
 for label,z,desc in [('01 地形与湖面',land,'Bare ground, water surface at seven fitted lakes'),('02 地形与湖床',bottom,'Bare ground with wet lake-bed surfaces'),('03 七处湖盆水深',depth,'Fitted depth in 7 basins')]:
  f=out/(label+'.tif')
  a=np.where(np.isfinite(z)&mask,z,-9999.).astype('f')
  with rio.open(f,'w',driver='GTiff',width=nc,height=nr,crs='EPSG:4326',transform=tr,count=1,dtype='float32',nodata=-9999.,compress='deflate',predictor=3,tiled=True)as ds:
   ds.write(a,1);ds.set_band_description(1,desc+' (m)');ds.update_tags(source=attr,unit='metre',grid='2 m nominal')
  with rio.open(f)as ds:
   assert ds.crs.to_epsg()==4326 and np.array_equal(a,ds.read(1))
   assert np.allclose(ds.xy(0,0),ll(-1779.,1269.),rtol=0.,atol=.000000001)
  print(label,int(sum((a!=-9999).ravel())),np.round(np.percentile(a[a!=-9999],[0,1,50,99,100]),2))
 def save(n,features):
  f=out/(n+'.geojson')
  f.write_text(json.dumps(dict(type='FeatureCollection',source=attr,features=features),separators=(',',':'),ensure_ascii=False,allow_nan=False))
  check=read(f)['features'];assert len(check)==len(features)
  assert all(abs(item['geometry']['coordinates'][0]-113.353)<.021 and abs(item['geometry']['coordinates'][1]-23.16)<.015 for item in check)
  print(n,len(check))
 def point(x,y,**props):
  # Keep H as a property, not a GeoJSON third axis suggesting ellipsoidal height.
  return dict(type='Feature',properties=props,geometry=dict(type='Point',coordinates=ll(x,y)))
 features=[]
 for typ in ['drive','foot']:
  for r in csv.DictReader((folder/('路面复测_'+typ+'.csv')).open(encoding='utf-8-sig')):
   if r['新中Z'].lower()in ('','nan'):continue
   x,y=map(float,[r['新X'],r['新Y']])
   props=dict(way_id=str(r['底图编号']),kind=typ,name=r['名称'],surface=r['新版表面'])
   for k,t in zip(['station_m','width_m','left_est_m','right_est_m','centre_est_m','cross_pct','edge_delta_m','grade_abs_pct'],['新沿线m','新路宽m','新左Z','新右Z','新中Z','新横坡%','新边差m','新纵坡%']):
    try:v=float(r[t])
    except ValueError:v=np.nan
    if np.isfinite(v):props[k]=round(v+(30. if 'est_m'in k else 0.),5)
   features.append(point(x,y,**props))
 save('04 道路复测点',features)
 views=read('model/views.json')
 save('05 摄影机', [point(u,v,frame=i,name=name,shot=k,local_x=u,local_y=v,local_z=round(z[1],4),focal_mm=lens)for i,(k,(name,(u,v),z,vec,lens))in enumerate(views.items(),1)])
 controls=list(csv.reader((folder/'粤汉路控制点.csv').open(encoding='utf-8-sig')))[1:]
 save('06 图4-5拟合点',[point(float(x),float(y),number=j,reference_m=float(h),layer=where,model_est_m=float(z),difference_m=float(d))for j,(x,y,h,where,z,d)in enumerate(controls,1)])
if __name__=='__main__':write_geo(Path(sys.argv[1]),Path(sys.argv[2]))
