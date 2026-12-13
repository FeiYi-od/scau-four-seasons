# SPDX-License-Identifier: MIT
"""Clip CHMv2 from the public Vantor-derived canopy dataset for the four prototype sites."""
import numpy as np,rasterio,math,hashlib,json,urllib.request
from pathlib import Path
from scipy.ndimage import map_coordinates
here=Path(__file__).resolve().parent
src=here/'raw/1321222210.tif'
url='https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/1321222210.tif'
if not src.exists():
 src.parent.mkdir(exist_ok=True,parents=True);urllib.request.urlretrieve(url,src)
with rasterio.open(src) as ds:
 assert ds.crs.to_epsg()==3857
 X=np.arange(-1420,1001,1);Y=np.arange(1320,-941,-1)
 v=6378137*np.arcsinh(np.tan(np.radians(23.16+Y/110750)))
 u=6378137*np.radians(113.353+X/102400)
 x=(u-ds.transform.c)/ds.transform.a-.5;y=(v-ds.transform.f)/ds.transform.e-.5
 x0,y0=math.floor(x[0])-3,math.floor(y[0])-3
 win=rasterio.windows.Window(x0,y0,math.ceil(x[-1])-x0+4,math.ceil(y[-1])-y0+4)
 a=ds.read(1,window=win)
 print(win,a.shape,ds.scales,ds.units)
 field=map_coordinates(a.astype('f'),np.meshgrid(y-y0,x-x0,indexing='ij'),order=1)
 print(np.percentile(field,[0,10,50,75,85,95,99,100]))
 np.savez_compressed(here/'crown.npz',h=np.rint(field*10).astype('uint16'),x=X,y=Y)
 meta={'source':url,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'window':list(win.flatten()),'affine':list(ds.transform),'crs':'EPSG:3857','height_per_unit':.1,'copyright':'Meta and World Resources Institute (WRI), 2026. Version 2 High Resolution Canopy Height Maps (CHMv2). Source imagery for CHM © 2016 Vantor. Accessed 12 December 2026. CC BY 4.0. Cropped and resampled to a 1 m local grid aligned to WGS84.'}
 (here/'source.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
