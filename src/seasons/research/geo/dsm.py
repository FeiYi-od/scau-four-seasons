# SPDX-License-Identifier: MIT
"""Re-extract the 1 arcsec GLO-30 campus surface context. Not used to set camera or ground height."""
from pathlib import Path
import hashlib, json, urllib.request
from PIL import Image
from build_sites import HERE,xy
url='https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N23_00_E113_00_DEM/Copernicus_DSM_COG_10_N23_00_E113_00_DEM.tif'
src=HERE/'raw/cop30.tif'
if not src.exists(): urllib.request.urlretrieve(url,src)
im=Image.open(src)
assert im.tag_v2[33922][3:5]==(113.,24.) and im.tag_v2[34735][11]==2
a,b,c,d=1211,2932,1382,3070
vals=im.crop((a,b,c,d))
data={'source':url,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'notice':'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.','warning':'DSM including trees and buildings, not a terrain model','x':[xy(113+i/3600,0)[0] for i in range(a,c)],'y':[xy(0,24-i/3600)[1] for i in range(b,d)],'z_m':[[round(vals.getpixel((x,y)),2) for x in range(c-a)] for y in range(d-b)]}
(HERE/'dsm_reference.json').write_text(json.dumps(data,ensure_ascii=False))
