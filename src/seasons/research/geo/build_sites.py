# SPDX-License-Identifier: MIT
"""Geometric survey. Input XML OSM 0.6, output Blender-compatible metre coordinates (JSON)."""
from pathlib import Path
import xml.etree.ElementTree as ET
import json, math, hashlib
HERE=Path(__file__).resolve().parent
INPUT=HERE/'raw/map.osm'
LEGACY=HERE/'../../../scau-campus/refs/area.json'
SOURCE='https://api.openstreetmap.org/api/0.6/map?bbox=113.338,23.150,113.358,23.165'
def xy(lon,lat): return [round((lon-113.353)*102400,2), round((lat-23.160)*110750,2)]
def ll(x,y): return [round(113.353+x/102400,7),round(23.160+y/110750,7)]
def extent(p):
    x,y=zip(*p); return [min(x),min(y),max(x),max(y)]
def centre(box): return [round((box[i]+box[i+2])/2,2) for i in range(2)]
def area(p): return round(abs(sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(p,p[1:])))*0.5,2)
ids={'admin':614119172,'plaza':614119165,'admin_road':859118661,'hongze':205382436,'ningyin_w':205382435,'ningyin_e':205382432,'yuquan_bridge':205495144,'footbridge_w':693383709,'footbridge_e':856284160,'hongmantang':205489317,'huize':693481413,'gate_lane_w':854849167,'gate_lane_e':614119176,'gate_roundabout':205482909,'gate_island':360207045,'poyang_road':614119182,'museum':205503560}
def get():
    osm=ET.parse(INPUT).getroot()
    nd={int(n.get('id')):[float(n.get('lon')),float(n.get('lat'))] for n in osm.findall('node')}
    geom={}; raw={}; context=[]
    for w in osm.findall('way'):
        i=int(w.get('id')); t={t.get('k'):t.get('v') for t in w.findall('tag')}
        raw[i]=[nd[int(q.get('ref'))] for q in w.findall('nd')]
        p=[xy(*a) for a in raw[i]]
        box=extent(p); c=centre(box)
        g={'way':i,'tags':{k:t[k] for k in ('name','highway','water','building','building:levels','bridge','layer','width','lanes','area','leisure','landuse','natural','surface','oneway') if k in t},'center':c,'lonlat':ll(*c),'bbox':box,'xy':p,'closed':p[0]==p[-1]}
        if g['closed']:g['area']=area(p)
        geom[i]=g
        if box[0]>70 or box[1]>725 or box[2]<-1035 or box[3]<-755:continue
        if not any(s in t for s in ('highway','building','natural','leisure','landuse')):continue
        context.append(g)
    data={name:geom[i] for name,i in ids.items()}
    p=[xy(*nd[i]) for i in (5809450716,5809450721)]
    c=centre(extent(p))
    data['gate']={'note':'由两处道闸中心插值，为南门牌坊的定位估算。xy仅是两条车道的参考线，不代表外廓。','nodes':[5809450716,5809450721],'center':c,'lonlat':ll(*c),'xy':p,'angle_deg':round(math.degrees(math.atan2(p[1][1]-p[0][1],p[1][0]-p[0][0])),3),'span_approx_m':20}
    data['_meta']={'source':SOURCE,'copyright':'© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright','raw_sha256':hashlib.sha256(INPUT.read_bytes()).hexdigest(),'origin_wgs84':[113.353,23.16],'metres_per_degree':[102400,110750],'units':'m','axes':'east,north','center':'axis-aligned bounding box midpoint','z':'not provided','order':'xy = [x,y], lonlat = [longitude,latitude], bbox = [minx,miny,maxx,maxy]'}
    if LEGACY.exists():
        a,b,r=json.loads(LEGACY.read_text()); orig={i:p for i,p,t in b}
        qa={'legacy_sha256':hashlib.sha256(LEGACY.read_bytes()).hexdigest(),'matches':{k:orig.get(i)==raw[i] for k,i in ids.items()}}
        qa['gate_nodes_match']=all({i:p for i,p,t in a}[k]==nd[k] for k in data['gate']['nodes'])
        (HERE/'old_comparison.json').write_text(json.dumps(qa,indent=2))
    return data,context
if __name__=='__main__':
    data,context=get()
    for k,t in data.items():
        if k!='_meta': print(k,t['center'],t.get('area'), t['lonlat'])
    (HERE/'sites.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    (HERE/'context.json').write_text(json.dumps({'_meta':data['_meta'],'features':context},ensure_ascii=False)+'\n')
