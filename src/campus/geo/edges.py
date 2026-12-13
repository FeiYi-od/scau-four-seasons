# SPDX-License-Identifier: MIT
"""Supplement the main SCAU relation with adjacent contextual geometry, without ownership claims."""
from pathlib import Path
import json
from shapely import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
here=Path(__file__).resolve().parent
data=json.loads((here/'base.json').read_text())
def poly(r):return Polygon(r['xy'],r['holes'])
areas=unary_union([poly(k) for k in data['boundary']])
def each(shape):
    if shape.is_empty:return
    if isinstance(shape,Polygon):yield shape
    elif hasattr(shape,'geoms'):
        for g in shape.geoms:yield from each(g)
way={r['id']:r for layer in ('context_land','context_water','roads') for r in data[layer]}
roads=data['roads']+data['context_roads']
extra=[]
joined=areas
def add(label,kind,refs,rank,geom=None):
    global joined
    if geom is None:geom=unary_union([poly(way[k]) for k in refs])
    clean=geom.difference(joined)
    for part in each(clean):
        if part.area<2:continue
        g=orient(part,1.0)
        assert g.is_valid
        extra.append(dict(name=label,kind=kind,xy=list(g.exterior.coords),holes=[list(o.coords) for o in g.interiors],
            confidence=rank,source_ids=refs,area_m2=round(g.area,2),center=list(g.representative_point().coords[0]),bbox=g.bounds))
    joined=joined.union(geom)
add('茶山教工宿舍','housing',[400487950],'high')
add('茶山广场北侧绿地','garden',[360207045],'medium')
for j,i in enumerate((400487938,931675672,931675673,372102582,372102580,372102581)):
    add('启林北试验田邻接地块'+str(j+1),'farmland',[i],'medium')
add('北侧华农食品园区','farmyard',[400487939],'high')
add('北侧养殖水塘','pond',[372102583],'medium')
# Use a road shoulder width only for a visual mesh continuation across land parcel gaps.
for label,kind,keys,w in [('紫荆桥','bridge',[188244779,853584765],6),('启林下穿','underpass',[871061291,871061296,871061297,871775482,256585675],7.8)]:
    surface=unary_union([LineString(way[k]['xy']).buffer(w,quad_segs=3) for k in keys])
    add(label,kind,keys,'medium',surface)
# Local envelopes clipped to main boundary, avoiding distinct school grounds to the south.
apron=Polygon([(-694,-437),(-600,-437),(-400,-515),(-120,-505),(-62,-555),
 (-80,-590),(-158,-600),(-220,-594),(-349,-603),(-421,-602),(-543,-590),(-681,-578),(-697,-506)])
add('西南门至牌坊门沿街','frontage',[442153166,442159756,442159757,914308010], 'low', apron)
for row in extra:print(row['name'],row['area_m2'])
print('extension',len(extra),sum(row['area_m2'] for row in extra))
assert all(poly(row).is_valid and poly(row).intersection(areas).area<0.05 for row in extra)
(here/'extension.json').write_text(json.dumps(extra,ensure_ascii=False,separators=(',',':'))+'\n')
corridors={}
for name in ['华南快速','广州环城高速','华南东侧路','紫荆桥','粤汉路','汇景北路','岳洲路','华农紫荆路','紫荆路','启林南路','玉泉路','鄱阳路']:
    corridors[name]=list(dict.fromkeys(r['id'] for r in roads if r['name']==name))
corridors['启林通道']=[871061291,871061296,871061297,871775482,256585675,871061298,957193799]
corridors['北侧匝道']=[r['id'] for r in data['context_roads'] if r['tags']['highway']=='motorway_link' and 265<r['center'][0]<770 and 45<r['center'][1]<600]
(here/'corridors.json').write_text(json.dumps(corridors,ensure_ascii=False,indent=2)+'\n')
