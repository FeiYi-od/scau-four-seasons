# SPDX-License-Identifier: MIT
"""Wushan plan from the bundled OSM API Map extract. Python 3.10+, Shapely 2.x."""
from pathlib import Path
from collections import defaultdict
import hashlib, json, re, xml.etree.ElementTree as ET
from shapely import Polygon, Point, LineString, box, make_valid
from shapely.ops import polygonize, unary_union
from shapely.geometry.polygon import orient

here=Path(__file__).resolve().parent
xml=here/'map.osm'
tree=ET.parse(xml).getroot()
def tags(element):return {t.get('k'):t.get('v') for t in element.findall('tag')}
def put(filename,x): (here/filename).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n')
def projected(node):
    return round(102400*(float(node.get('lon'))-113.353),3),round(110750*(float(node.get('lat'))-23.16),3)
def geographic(p):return [round(113.353+p[0]/102400,7),round(23.16+p[1]/110750,7)]
def anonymous_id(el):return int(el.get('id'))
def rings(geom,kind='Polygon'):
    if geom.is_empty:return
    if geom.geom_type==kind:yield geom
    elif hasattr(geom,'geoms'):
        for g in geom.geoms:yield from rings(g,kind)
def object_for(b,typ,idx,attr,**extra):
    x1,y1,x2,y2=b.bounds
    mid=[round((x1+x2)/2,3),round((y1+y2)/2,3)]
    rec=dict(id=idx,source=typ,type=b.geom_type,name=attr.get('name',''),tags=attr,
        bbox=list(map(lambda z:round(z,4),b.bounds)),center=mid,holes=[],**extra)
    def sequence(c):return [[round(x,5),round(y,5)] for x,y in c]
    if isinstance(b,Polygon):
        fixed=orient(b,1)
        rec.update(xy=sequence(fixed.exterior.coords),holes=[sequence(h.coords) for h in fixed.interiors],
            area_m2=round(fixed.area,2),point_on_surface=sequence(fixed.representative_point().coords)[0])
    else: rec.update(xy=sequence(b.coords),length_m=round(b.length,2))
    return rec
pts={anonymous_id(n):projected(n) for n in tree.findall('node')}
lines={anonymous_id(w):[pts[int(nd.get('ref'))] for nd in w.findall('nd')] for w in tree.findall('way')}
entries={}
for w in tree.findall('way'):
    key=anonymous_id(w); data=tags(w)
    if not data:continue
    co=lines[key]
    if len(co)<2:continue
    is_ring=(co[0]==co[-1] and len(co)>3)
    geo=make_valid(Polygon(co)) if is_ring else LineString(co)
    entries[('way',key)]=(geo,data)
partial=[]
for r in tree.findall('relation'):
    attr=tags(r)
    if attr.get('type')!='multipolygon':continue
    idx=anonymous_id(r)
    members=defaultdict(list)
    for mem in r.findall('member'):
        if mem.get('type')=='way':members[mem.get('role') or 'outer'].append(int(mem.get('ref')))
    if any(k not in lines for v in members.values() for k in v):
        partial.append(idx); continue
    areas={role:unary_union(list(polygonize(LineString(lines[k]) for k in members[role]))) for role in ('outer','inner')}
    entries[('relation',idx)]=(areas['outer'].difference(areas['inner']),attr)
matches=[(k,v) for k,v in entries.items() if k[0]=='relation' and v[1].get('name')=='华南农业大学']
assert len(matches)==1
(origin,relation_id),(study,attrs)=matches[0]
assert study.is_valid and not study.is_empty
window=box(*projected(ET.Element('n',lon='113.337',lat='23.152')),*projected(ET.Element('n',lon='113.369',lat='23.171')))
datasets={k:[] for k in ('buildings','roads','water','sport','land','plazas')}
datasets.update({'context_'+k:[] for k in list(datasets)})
datasets.update(boundary=[],pois=[])
for body in sorted(rings(study),key=lambda z:z.centroid.x):
    area_name='本部' if body.centroid.x<0 else '泰山' if body.centroid.y<0 else '启林'
    datasets['boundary'].append(object_for(body,origin,relation_id,attrs|{'name':area_name},part=area_name))
def width(flags):
    match=re.fullmatch(r'([0-9]+(?:\.[0-9]+)?)\s*m?',flags.get('width','').strip())
    if match:return float(match.group(1)),'osm'
    code=flags['highway']
    if code in ('motorway','motorway_link','trunk','trunk_link') and flags.get('lanes','').isdigit():
        return round(3.55*int(flags['lanes'])+1.5,2),'lane estimate'
    base={'service':5,'tertiary':9,'residential':7.2,'footway':2.3,'pedestrian':4.6,'unclassified':6.5,
        'cycleway':2.25,'path':1.9,'steps':2.6,'motorway':12,'trunk':11,'primary':11,'secondary':10,'motorway_link':6.6}
    return base.get(code,4.0),'estimate'
for (typ,key),(geo,flags) in entries.items():
    if not geo.intersects(window):continue
    if 'highway' in flags and typ=='way' and flags.get('area')!='yes' and flags.get('place')!='square':
        centerline=LineString(lines[key]).intersection(window)
        if not centerline.length:continue
        link=flags.get('name')=='紫荆桥' or (flags.get('highway')=='residential' and flags.get('layer')=='-1' and 245<centerline.centroid.x<790 and 150<centerline.centroid.y<265)
        m,method=width(flags)
        arterial=flags['highway'] in {'motorway','motorway_link','trunk','trunk_link'}
        cuts=[('roads',centerline)] if link else [('context_roads',centerline)] if arterial else [('roads',centerline.intersection(study)),('context_roads',centerline.difference(study))]
        for name,pieces in cuts:
            for part,seg in enumerate(rings(pieces,'LineString')):
                if seg.length>=0.05:datasets[name].append(object_for(seg,typ,key,flags,width_m=m,width_basis=method,part=part))
    if geo.area<=0.5 or key==relation_id:continue
    categories=[]
    if flags.get('building','no')!='no':categories.append('buildings')
    if flags.get('natural')=='water' or flags.get('waterway')=='riverbank':categories.append('water')
    if flags.get('leisure') in ['pitch','sports_centre','sports_hall','track','swimming_pool','stadium','fitness_station']:categories.append('sport')
    if flags.get('place')=='square' or flags.get('highway') and flags.get('area')=='yes':categories.append('plazas')
    if flags.get('landuse') or flags.get('natural') in ['wood','grassland','shrub','wetland','scrub'] or flags.get('leisure') in ['garden','park','nature_reserve'] or flags.get('amenity') in ['school','kindergarten','parking']:categories.append('land')
    for kind in categories:
        for footprint in rings(geo):
            if footprint.area<1:continue
            outside=footprint.intersection(study).area < footprint.area*.5
            group=('context_' if outside else '')+kind
            if not window.intersects(footprint):continue
            rec=object_for(footprint,typ,key,flags)
            if kind=='buildings':
                count=flags.get('building:levels','')
                fallback=6 if flags.get('building') in ['dormitory','apartments','residential'] else 1 if footprint.area<150 else 3 if footprint.area<800 else 5
                levels=int(count) if count.isdigit() else fallback
                h=flags.get('height','').replace('m','').strip()
                measured=re.fullmatch(r'[0-9]+(\.[0-9]+)?',h)
                rec.update(levels_hint=levels,height_hint_m=float(h) if measured else round(3.55*levels+0.7,2),height_basis='osm' if measured else 'storey estimate' if count.isdigit() else 'estimate')
            datasets[group].append(rec)
for node in tree.findall('node'):
    features=tags(node)
    if not features.get('name'):continue
    pt=pts[anonymous_id(node)]
    if study.distance(Point(pt))>220:continue
    datasets['pois'].append(dict(id=anonymous_id(node),source='node',center=pt,lonlat=geographic(pt),name=features['name'],tags=features))
footprints=[]
for rec in datasets['buildings']:
    g=Polygon(rec['xy'],rec['holes'])
    for alt,f in footprints:
        if not g.intersects(f):continue
        ratio=g.intersection(f).area/max(g.area,f.area)
        if ratio>.40:
            rec.update(omit_duplicate_of=alt['id'],overlap_ratio=round(ratio,3))
            print('overlap',rec['id'],alt['id'],rec['overlap_ratio'])
            break
    else:footprints.append((rec,g))
counts={k:len(v) for k,v in datasets.items()}
datasets['meta']=dict(
    source='https://api.openstreetmap.org/api/0.6/map?bbox=113.337,23.152,113.369,23.171',
    source_sha256=hashlib.sha256(xml.read_bytes()).hexdigest(),
    copyright='© OpenStreetMap contributors | https://www.openstreetmap.org/copyright | ODbL 1.0',
    osm_id=relation_id,origin=[113.353,23.16],metres_per_degree=[102400,110750],
    crs='WGS84 local equirectangular; metres east and north',bbox=list(study.bounds),
    area_m2=round(study.area,1),counts=counts,incomplete_relations=partial)
for k in datasets:
    if k in ('meta','pois'):continue
    for obj in datasets[k]:
        geom=Polygon(obj['xy'],obj['holes']) if obj['type']=='Polygon' else LineString(obj['xy'])
        assert geom.is_valid and not geom.is_empty,(k,obj['id'])
print(counts,study.area,study.bounds,partial)
put('base.json',datasets)
