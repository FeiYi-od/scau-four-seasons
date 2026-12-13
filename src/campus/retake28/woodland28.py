# SPDX-License-Identifier: GPL-3.0-only
"""Planting around the three halls. Run offline to bake, call apply() inside Blender."""
from pathlib import Path
import json
base=Path(__file__).resolve().parent
root=base.parent
fn=base/'woodland28.json'
key='三馆 · 南北林带 28'
sources=['全域 · 乔木 '+str(i) for i in range(3)]+['全域 · 林下 0','全域 · 林下 1']

def apply():
    import bpy
    import numpy as np
    d=bpy.data
    data=json.loads(fn.read_text())
    if key in d.collections:
        return data['stats']
    templates=[d.objects[n] for n in sources]
    parent=d.collections['五山 · 全域共用']
    group=d.collections.new(key)
    parent.children.link(group)
    for src,rows in zip(templates,data['rows']):
        if not rows:continue
        name='三馆林带 · '+src.name.split(' · ')[1]
        points=d.meshes.new(name)
        a=np.asarray(rows,dtype='f4')
        points.vertices.add(len(a))
        points.vertices.foreach_set('co',a[:,:3].copy().ravel())
        points.update()
        rot=np.zeros((len(a),3),'f4')
        rot[:,2]=a[:,3]
        for label,values in [('Rotation',rot),('Scale',a[:,4:])]:
            attr=points.attributes.new(label,'FLOAT_VECTOR','POINT')
            attr.data.foreach_set('vector',values.copy().ravel())
        points.update()
        obj=src.copy()
        obj.data=points
        obj.name=name
        obj['依据']='按实拍林带范围及原有几何净距估计，树位与冠幅未经实测'
        group.objects.link(obj)
    # The previous generic plaza slab runs under the south verge. Cap only
    # this strip with a low bed that returns beneath the slab at its edges.
    bed=d.meshes.new('泳馆南 · 林下种植床')
    bed.from_pydata(data['bed'][0],[],data['bed'][1])
    bed.materials.append(d.materials['五山 / woods'])
    bed.materials.append(d.materials['SCAU · 馆 / 壤土'])
    for p in bed.polygons:
        if len(p.vertices)==4:p.material_index=1
    bed.update()
    group.objects.link(d.objects.new(bed.name,bed))
    return data['stats']

def make():
    import numpy as np, shapely as sh, os, sys
    os.chdir(root)
    sys.path.insert(0,str(root))
    import drafting as r
    from shapely import box, Polygon, MultiPoint, LineString, union_all as union
    from scipy.spatial import cKDTree
    rng=np.random.default_rng(121228)
    u=rng.uniform
    scope=box(-125,-650,316,-380)
    roads=[];routes={}
    for a in r.roads:
        line=r.line(a)
        if not scope.intersects(line):continue
        routes.setdefault(a['id'],a['xy'])
        w=a['width_m']/2
        if a['tags']['highway'] not in ('path','footway','steps','cycleway','track'):w+=1.1
        if a['tags'].get('bridge'):w=max(w,5.5)
        roads.append(line.buffer(w+.18))
    road=union(roads)
    buildings=union([g for b,g in r.building if scope.intersects(g)]+[r.study,
        box(-78,-560,50,-499),box(-14,-569,100,-547),box(46,-580,110,-498),
        box(96,-593,215,-495),box(211,-581,246,-502),box(243,-563,310,-502)])
    # Reserve the lens moves, west stair approach and the complete bridge mouth.
    views=union([MultiPoint([(-55.6,-580.55),(-42.4,-576.2),(-27,-554),(-37,-548)]).convex_hull.buffer(3.6),
        box(54,-637,84,-579),box(-80,-559,213,-500)])
    avoid=union([road,buildings.buffer(2.1),views,r.spread(r.base['plazas']+r.base['context_plazas']),
        r.games,r.lakes,r.channel,r.orchards])
    south=Polygon(routes[1492101742][5:]+routes[442159757][:3][::-1]+routes[442359268][-2::-1]+routes[442159758][-2::-1])
    south=south.intersection(box(-87,-635,234,-563))
    north=box(-84,-471,283,-410)
    edge=union([r.poly(a) for a in r.base['land'] if a['id'] in (1492101747,1492101748,1492101749,1492101776,1492101777,1492101778,1492101779)])
    edge=edge.intersection(box(-101,-552,275,-490))
    zones=[p.difference(avoid).buffer(-.6).buffer(.45) for p in [south.intersection(box(-90,-635,54,-555)),south.intersection(box(84,-635,234,-555)),north,edge]]
    # Actual tree anchors already authored in verdure.py, finalize.py and grove.py.
    old=[p[2:4] for p in json.load(open('build/plants.json'))]
    old.extend(p[:2] for k,g in json.load(open('build/border.json'))['points'].items() if '乔木' in k for p in g)
    old.extend(p[:2] for g in json.load(open('retake25/belts25.json'))['rows'].values() for p in g)
    old.extend([(-53.32,-571.2),(-46.58,-571.67),(-17.26,-576.52),(-47.82,-559.15),(10.3,-568.37),
                (-37,-560.75),(-24,-563.12),(-9,-565.88),(24,-570.51),(39,-571.45),(89,-578),(182,-594),(122.8,-494.9)])
    old.extend((-55+10.5*j,-497.61) for j in range(34) if not 53<-55+10.5*j<112)
    kd=cKDTree(old)
    # Shape covers only the generic hardscape below the southern planting strip.
    bed=zones[0].intersection(box(-77.9,-592.97,54,-560)).buffer(-.35).buffer(.32,quad_segs=3).simplify(.007)
    verts=[];faces=[]
    for p in r.slices(sh.orient_polygons(bed)):
        xy,tr=r.cap(p);i=len(verts)
        verts.extend((x,y,.071) for x,y in xy)
        faces.extend((tr+i).tolist())
        for ring in [p.exterior,*p.interiors]:
            for a,b in zip(ring.coords,list(ring.coords)[1:]):
                i=len(verts)
                verts.extend([(*a,.071),(*a,-.091),(*b,-.091),(*b,.071)])
                faces.append([i,i+1,i+2,i+3])
    anchors=[];sums=[];rows=[[] for _ in sources]
    sh.prepare(bed)
    for n,zone in enumerate(zones):
        sh.prepare(zone)
        x1,y1,x2,y2=zone.bounds
        q=u([x1,y1],[x2,y2],(int((x2-x1)*(y2-y1)*1.25),2))
        q=q[sh.contains_xy(zone,*q.T)]
        pts=sh.points(q)
        dist=sh.distance(pts,zone.boundary)
        wall=sh.distance(pts,buildings)
        lens=sh.distance(pts,views)
        existing=kd.query(q)[0]
        # Prefer deep sites for the largest crowns, keep small openings at the forest edge.
        x,y=q.T
        wave=np.sin(.113*x+.078*y)+.65*np.cos(.047*x-.213*y)
        order=np.argsort(-(np.minimum(dist,5)+u(0,3,len(q))+wave))
        counts=[]
        for tree in [True,False]:
            floor= [4.8,4.6,5.8,5.1][n] if tree else 1.10
            new=[]
            for j in order:
                x,y=q[j]
                if existing[j]<floor:continue
                if tree:
                    if dist[j]<1.6 or lens[j]<5.7 or wall[j]<5.25:continue
                    if n==2 and wave[j]<-1.24:continue
                    if any((a-x)**2+(b-y)**2<floor**2 for a,b in anchors):continue
                    k=int(rng.choice([0,1,2],p=[.46,.31,.23]))
                    size=u(.83,1.18)*[1.,.86,1.13,.80][n]*(.84+.04*min(dist[j],6))
                    sx,sy,sz=np.array([(1.93,1.84,2.32),(2.20,2.03,2.51),(2.41,2.31,3.04)])[k]*size*u(.91,1.09,3)
                    # Measured maximum mesh radii from 27e. Leave ordinary crown overhang above curbs.
                    limit=min(wall[j]-.6,lens[j]-.48)/[2.87,2.93,3.31][k]
                    sx=min(sx,limit);sy=min(sy,limit)
                    anchors.append((x,y))
                else:
                    if dist[j]<.95 or lens[j]<1.15:continue
                    if n==2 and (dist[j]>4.5 or wave[j]<.07):continue
                    if any((a-x)**2+(b-y)**2<1.26 for a,b in anchors):continue
                    if any((a-x)**2+(b-y)**2<1.59 for a,b in new):continue
                    if rng.random()>.41+.21*wave[j]:continue
                    k=int(rng.integers(3,5))
                    sx,sy,sz=np.minimum(u(.74,1.48)*u(.82,1.13,3),dist[j]-.03)
                new.append((x,y))
                z=r.level(x,y)+(.071 if sh.contains_xy(bed,x,y) else -.064)
                rows[k].append([x,y,z-(.11 if tree else .04),u(0,6.28318),sx,sy,sz])
            counts.append(len(new))
        sums.append(counts)
    rows=[np.array(g).round(4).tolist() for g in rows]
    pts=np.vstack(rows);trees=np.vstack(rows[:3]);p=sh.points(pts[:,:2])
    assert not np.any(sh.intersects(avoid,p))
    stats=dict(trees=len(trees),shrubs=len(pts)-len(trees),by_zone=sums,
               min_road_m=round(float(sh.distance(p,road).min()),3),
               min_old_tree_m=round(float(kd.query(trees[:,:2])[0].min()),3),
               min_tree_gap_m=round(float(cKDTree(trees[:,:2]).query(trees[:,:2],2)[0][:,1].min()),3),
               bed_m2=round(bed.area,1))
    print(stats,flush=True)
    fn.write_text(json.dumps(dict(stats=stats,rows=rows,bed=[np.array(verts).round(5).tolist(),faces]),separators=(',',':')))
if __name__=='__main__':make()
