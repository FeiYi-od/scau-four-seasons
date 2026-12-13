# SPDX-License-Identifier: MIT
"""Re-extract stream and channel centerlines from the local OSM snapshot."""
from pathlib import Path
from xml.etree.ElementTree import parse
from shapely import box, LineString, Polygon
import json
H=Path(__file__).resolve().parent
D=json.loads((H/'base.json').read_text())
root=parse(H/'map.osm').getroot()
coords={n.get('id'):[round((float(n.get('lon'))-113.353)*102400,3),round((float(n.get('lat'))-23.16)*110750,3)] for n in root.findall('node')}
clip=box(-1638.4,-886.,1638.4,1218.25)
out=[]
for w in root.findall('way'):
    props={tag.get('k'):tag.get('v') for tag in w.findall('tag')}
    if not props.get('waterway'):continue
    centerline=LineString([coords[n.get('ref')] for n in w.findall('nd')]).intersection(clip)
    if not centerline.length:continue
    width=13.0 if props['waterway']=='drain' else 2.15
    key=int(w.get('id'))
    out.append(dict(id=key,source='way',type='LineString',name=props.get('name','间歇性溪流'),
        tags=props,xy=list(centerline.coords),holes=[],width_m=width,width_basis='estimate',bbox=centerline.bounds,
        center=list(centerline.interpolate(.5,normalized=True).coords[0]),length_m=round(centerline.length,3)))
    print(key,len(centerline.coords),round(centerline.length,1),[
        r['id'] for r in D['buildings'] if Polygon(r['xy'],r['holes']).distance(centerline)<width/2])
(H/'streams.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
