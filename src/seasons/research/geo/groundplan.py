# SPDX-License-Identifier: MIT
"""Procedural survey-site ground mesh. Python 3.10+, shapely >= 2.1, numpy.
All inputs are local; scripts use WGS84-derived metre coordinates. See README.md.
"""
from pathlib import Path
import json, math, random
from collections import defaultdict
import shapely as s
from shapely import Polygon, Point, LineString, box
import numpy as np

ROOT=Path(__file__).resolve().parent
OUT=ROOT.parents[1]/'stage'
OUT.mkdir(exist_ok=True)
def save(name,data):
    tmp=OUT/(name+'.part')
    tmp.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n')
    tmp.replace(OUT/name)
sites=json.loads((ROOT/'sites.json').read_text())
context=json.loads((ROOT/'context.json').read_text())['features']
pol=lambda k: Polygon(sites[k]['xy']).buffer(0)
hx,hy=sites['admin']['center']
gx,gy=sites['gate']['center']
exclusions=s.union_all([box(hx-70,hy-105,hx+70,hy+24),box(gx-19,gy-48,gx+19,gy+48)])
study=s.union_all([pol('admin'),pol('ningyin_w'),pol('ningyin_e'),pol('hongze'),Point(gx,gy)])
# Connect the camera blocks without extending over the full campus.
routes=LineString([(-450,234),(-462,-181),(-381,-293),(-203,-376),(gx,gy)])
scene=study.buffer(180,quad_segs=18).union(routes.buffer(120)).buffer(12).buffer(-12)
scene=s.union_all([Polygon(i.exterior) for i in s.get_parts(scene)])
layers={k:{'v':[],'f':[]} for k in ('grass','asphalt','paving','mud','bed','water','bridge')}
indices=defaultdict(dict)
def polygons(g):
    if g.geom_type=='Polygon':
        if not g.is_empty and g.area>1e-6:yield g
    elif hasattr(g,'geoms'):
        for part in g.geoms:yield from polygons(part)
def point(k,x,y,z):
    key=(round(float(x),4),round(float(y),4),round(float(z),4))
    v=layers[k]['v']; m=indices[k]
    if key not in m:m[key]=len(v);v.append(key)
    return m[key]
def triangle(k,p):
    a,b,c=p; v=layers[k]['v']
    x,y,_=v[a]; X,Y,_=v[b]; u,w,_=v[c]
    area=(X-x)*(w-y)-(Y-y)*(u-x)
    if abs(area)>1e-7:layers[k]['f'].append([a,b,c] if area>0 else [a,c,b])
def surface(k,g,fn):
    for patch in polygons(g):
        co=s.get_coordinates(s.constrained_delaunay_triangles(patch)).reshape(-1,4,2)
        for tri in co:
            triangle(k,[point(k,x,y,fn(x,y) if callable(fn) else fn) for x,y in tri[:3]])
def skirt(k,g,base,top):
    for patch in polygons(g):
        patch=s.orient_polygons(patch)
        for r in (patch.exterior,*patch.interiors):
            p=list(r.coords)
            for (x,y),(X,Y) in zip(p,p[1:]):
                z=top(x,y) if callable(top) else top; Z=top(X,Y) if callable(top) else top
                a,b,c,d=point(k,x,y,z),point(k,X,Y,Z),point(k,X,Y,Z+base),point(k,x,y,z+base)
                if a!=b:layers[k]['f'].extend([[a,d,c],[a,c,b]])
def noise(x,y):
    return .43*math.sin(x*.54+y*.37)+.34*math.sin(y*.79-x*.067)+.23*math.cos(1.47*x+.6*y)
def softened(p,amount):
    # Close small concavities, then round corners. Avoid global shape scaling.
    q=p.buffer(amount).buffer(-2*amount).buffer(amount).simplify(.042)
    q=s.segmentize(q,max_segment_length=1.55)
    def warp(c):
        x,y=c[:,0],c[:,1]
        return np.column_stack((x+.21*np.sin(.36*x+.21*y)+.12*np.sin(.79*y),y+.16*np.sin(.45*y-.11*x)+.094*np.cos(.69*x)))
    return s.transform(q,warp).buffer(0)
lakes={'hongze':softened(pol('hongze'),4.2),'ningyin':softened(pol('ningyin_e').union(pol('ningyin_w')),3.2)}
for g in context:
    if g['tags'].get('natural')=='water' and g['way'] in (205382430,205382434):
        p=Polygon(g['xy']).buffer(0)
        if p.intersection(scene).area>120:
            lakes[str(g['way'])]=softened(p,2.7)
            scene=scene.union(p.buffer(19))
shore={name:list(next(polygons(w)).exterior.coords) for name,w in lakes.items()}
save('shore.json',shore)
levels={'hongze':(1.,1.5),'ningyin':(.9,1.3)}
W=-.55
cut=[]; lake_stats={}
for name,water in lakes.items():
    surface('water',water,W)
    outer=water.buffer(1.92,quad_segs=3).simplify(.054)
    mid=water.buffer(.74,quad_segs=3).simplify(.044)
    cut.append(outer)
    middle={tuple(xy) for xy in s.get_coordinates(mid)}
    zero={tuple(xy) for xy in s.get_coordinates(outer)}
    def bank(x,y):
        if (x,y) in zero:return 0
        if (x,y) in middle:return -.225+noise(x,y)*.10
        return W
    surface('mud',outer.difference(mid),bank)
    surface('mud',mid.difference(water),bank)
    # Estimate bathymetry from distance to shore. Solve the depth scale for a target
    # volume by integrating the actual triangular bed, never by deepening the fringe.
    mean,maxdepth=levels.get(name,(.85,1.35))
    contours=[water]; dist=[0.]
    for d in (.63,1.6,3.,5.6,8.5,12.,16.,21.,27.,35.,45.,60.):
        q=water.buffer(-d,quad_segs=3).simplify(.07)
        if q.is_empty:break
        contours.append(s.segmentize(q,4.5));dist.append(d)
    start=len(layers['bed']['v']); firstface=len(layers['bed']['f'])
    measure={}
    for d,q in zip(dist,contours):
        for x,y in s.get_coordinates(q):measure[round(x,4),round(y,4)]=d*(1+.11*noise(x*.36,y*.36))
    for a,b in zip(contours,contours[1:]):surface('bed',a.difference(b),W)
    surface('bed',contours[-1],W)
    pts=np.array(layers['bed']['v'][start:])
    f=np.array(layers['bed']['f'][firstface:])-start
    assert f.min()>=0
    a,b,c=np.moveaxis(pts[f,:2],1,0); ab=b-a;ac=c-a
    ar=(ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0])*.5
    dst=np.array([measure.get((x,y),0.) for x,y,z in pts])
    lo,hi=.1,80.
    for _ in range(24):
        span=(lo+hi)*.5
        t=np.clip(dst/span,0,1)
        depth=maxdepth*t*(2-t)
        weighted=np.average(depth[f].mean(axis=1),weights=ar)
        if weighted>mean:lo=span
        else:hi=span
    pts[:,2]=np.round(W-depth,4)
    layers['bed']['v'][start:]=pts.tolist()
    lake_stats[name]={'area_m2':round(water.area,2),'estimated_mean_m':round(float(weighted),4),'estimated_max_m':round(float(depth.max()),4),'source':'Tianhe planning table' if name in levels else 'illustrative'}
basin=s.union_all(cut)
surface('grass',scene.difference(basin),0.)
roads=[];walk=[];bridges=[];buildings=[];lawns=[];boulevards=[];woods=[]
dev=scene.difference(exclusions)
widths={'residential':7.5,'service':5.6,'unclassified':7.5,'secondary':9.5,'tertiary':8.4,'tertiary_link':6.8,'living_street':5.4,'footway':2.35,'steps':2.7,'path':1.95,'pedestrian':3.6,'cycleway':2.3}
for g in context:
    t=g['tags'];i=g['way'];p=g['xy'];h=t.get('highway'); name=t.get('name','')
    if g['closed'] and len(p)>3:
        q=Polygon(p).buffer(0)
        if 'building' in t:buildings.append(q)
        if t.get('leisure') in ('pitch','stadium','track','sports_centre','sports_hall') or t.get('landuse')=='grass':lawns.append(q)
        if t.get('landuse')=='forest' or t.get('natural')=='wood':woods.append(q)
        if t.get('area')=='yes' or h=='pedestrian':walk.append(q);continue
    if h not in widths or t.get('layer')=='-1':continue
    l=LineString(p)
    if not l.intersects(dev):continue
    major=h not in ('footway','path','steps','pedestrian','cycleway')
    w=widths[h]
    if name=='鄱阳路':w=9.5
    if '粤汉' in name:w=12.
    if '紫薇西' in name:w=7.5
    if t.get('oneway')=='yes' and h in ('service','residential'):w=5.7
    if t.get('bridge') and i in (205495144,693383709,693481411,856284160,962341680):
        w=9.5 if major else 3.6
        rise=.76 if i==205495144 else .23
        deck=l.buffer(w/2,cap_style=2).intersection(dev)
        def elevation(x,y):
            d=l.project(Point(x,y))/l.length
            return .033+rise*4*d*(1-d)
        deck=s.segmentize(deck,1.35)
        surface('bridge',deck,elevation)
        skirt('bridge',deck,-.26,elevation)
        bridges.append({'way':i,'name':name,'xy':p,'width_m':w,'rise_m':rise,'end_z':.033,'thickness_m':.26,'profile':'z=end_z+rise_m*4*t*(1-t), t=station/length'})
        continue
    (roads if major else walk).append(l.buffer(w/2,quad_segs=4))
    if major and l.length>25:boulevards.append((l,w))
bridge_mask=s.union_all([LineString(g['xy']).buffer(g['width_m']/2,cap_style=2) for g in bridges])
save('bridges.json',bridges)
dev=dev.difference(basin.union(bridge_mask))
asphalt=s.union_all(roads).intersection(dev).simplify(.025)
paving=s.union_all(walk).union(asphalt.buffer(1.28,quad_segs=3)).intersection(dev).difference(asphalt).simplify(.015)
for k,geom,z in [('asphalt',asphalt,.018),('paving',paving,.052)]:
    surface(k,geom,z)
    skirt(k,geom,-z,z)
save('land.json',layers)
# Exclude likely building pads even for landmarks absent from the OSM extract.
landmarks=[Point(-821,-142).buffer(12),box(-702,-137,-657,-96),box(-168,-603,-100,-515),
           box(-913,-184,-813,-126),box(-289,-417,-169,-303),box(-593,-302,-392,-158),
           box(-208,-559,-102,-482),box(-87,-597,253,-492),box(-149,-509,-124,-451),
           box(-437,-482,-283,-311)]
for x,y,w,d,a in [(-779,314,57.8,18,0),(-501.07,23.43,142,153,11.725),(-914,-20,90,37,-86),(-681,-19,54,42,-2)]:
    from shapely.affinity import rotate
    landmarks.append(rotate(box(x-w*.5,y-d*.5,x+w*.5,y+d*.5),a))
forbid=s.union_all([s.union_all(landmarks).buffer(2.4),s.union_all(lawns).buffer(.9),s.union_all(buildings).buffer(3.6),exclusions.buffer(2.8),
                    s.union_all(list(lakes.values())).buffer(10.15),asphalt.buffer(1.83),bridge_mask.buffer(1.35),paving.buffer(.78)])
grow=scene.buffer(-1.5).difference(forbid)
wood=s.union_all(woods);s.prepare(grow);s.prepare(wood)
rng=random.Random(190911)
cells=defaultdict(list);trees=[]
def plant(x,y,z,gap):
    x,y=round(x,2),round(y,2)
    if not s.contains_xy(grow,x,y):return
    i,j=math.floor(x/10),math.floor(y/10)
    for u in range(i-1,i+2):
        for v in range(j-1,j+2):
            if any((a-x)**2+(b-y)**2<max(gap,g)**2 for a,b,g in cells.get((u,v),[])):return
    cells[i,j].append((x,y,gap))
    trees.append([x,y,round(min(21,max(9,z)),2)])
for l,w in boulevards:
    for sign in (-1,1):
        row=l.offset_curve((w/2+2.57)*sign,quad_segs=3)
        m=rng.uniform(11,18)
        station=rng.uniform(1,7)
        while station<row.length-1:
            q=row.interpolate(station)
            plant(q.x+rng.uniform(-.31,.31),q.y+rng.uniform(-.31,.31),rng.gauss(m,1.42),5.4)
            station+=rng.uniform(6.3,9.7)
n_rows=len(trees)
a,b,c,d=grow.bounds
for i in range(int((c-a)*(d-b)/18.)):
    x=rng.uniform(a,c);y=rng.uniform(b,d)
    if not s.contains_xy(grow,x,y):continue
    forest=s.contains_xy(wood,x,y)
    density=.53+.35*noise(.075*x,.075*y)+.12*noise(.29*x,.29*y)
    if not forest and rng.random()>density:continue
    gap=rng.uniform(4.1,6.45) if forest else rng.uniform(4.5,8.5)
    h=rng.gauss(15.7 if forest else 13.6,2.34)+1.95*noise(.08*x,.08*y)
    plant(x,y,h,gap)
rng.shuffle(trees)
save('grove.json',trees)
report={'seed':190911,'domain_area_m2':round(scene.area,2),'connected':scene.geom_type=='Polygon','bounds':scene.bounds,'trees':len(trees),'street_trees':n_rows,'lakes':lake_stats,'water_level':W,'mesh':{k:[len(t['v']),len(t['f'])] for k,t in layers.items()}}
assert not any(s.contains_xy(forbid,x,y) for x,y,z in trees)
for k,d in layers.items():
    assert len(d['v']) and len(d['f']) and max(max(f) for f in d['f'])<len(d['v'])
save('land_checks.json',report)
print(json.dumps(report,ensure_ascii=False,indent=2))
