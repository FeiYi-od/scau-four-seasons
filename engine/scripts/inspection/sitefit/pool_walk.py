# SPDX-License-Identifier: MIT
"""Restore the south footway between the 2.98 m pool lane and dormitory 20.

Project the buried road only out to the surviving outer paving. Two ragged
holes have no paired edge. Cut ten new triangles into their adjacent WSP
panels, retaining the original picking IDs and the campus stone material.
Requires Shapely 2.1. Run from engine/ after a --source-road capture.
"""
from pathlib import Path
import argparse
import json
import numpy as np
import shapely as sh
from project_roads import check, read, Section, Survey
from pool_bank import BLOCKS, conform

ROADS = Path('src/view/roadSurfaces.json')
SOURCES = {('2950f329a51f6197',15),('b0295ee984dfe8dd',11),
           ('63a978b7546dacd5',3),('63a978b7546dacd5',9),
           ('47e72438f3984a44',0),('47e72438f3984a44',8)}
ASPHALT, STONE, BACK = (121,123,119,5),(181,173,153,0),(174,170,153,0)
# Paired vertices taken from the exposed borders, on the source 10 cm grid.
# Pull the five old inner notches under the kerb, not past the centreline.
SEAM = {(-1410.4,-127.5):(-1409.9,-127.4),(-1405.8,-127.6):(-1405.4,-127.2),
        (-1401.2,-127.6):(-1400.9,-127.5),(-1396.6,-127.6):(-1396.4,-127.3),
        (-1388.6,-127.7):(-1388.6,-127.4),(-1381.9,-127.7):(-1381.9,-127.5)}
NOTCH = {(-1405.8,-129.1):(-1405.8,-129.76),(-1401.2,-128.6):(-1401.2,-129.68),
         (-1396.6,-129.1):(-1396.6,-129.40),(-1388.6,-128.7):(-1388.6,-129.60),
         (-1375.8,-128.75):(-1375.8,-129.56)}
WELD = {**SEAM,**NOTCH}
STRIP = sh.box(-1409.9,-129.02,-1372.9,-126.2)


def xz(vertex):
    return round(float(vertex[0]),3),round(float(vertex[2]),3)


def interior(p):
    x,z = p
    return -1410.4<=x<=-1372.9 and -129.8<=z<=-126.45


def footprint(triangles):
    return sh.union_all([sh.Polygon(t) for t in triangles])


def survey(folder):
    e = Section(folder)
    frame = read(folder/'fragment-frames.json')
    atlas = read('content/campus/atlas.json')
    check(frame['native'] and frame['geometry']==e.meta['geometry']==atlas['geometry']['sha256']
          and len(frame['frames'])==len(e.scene) and e.meta['layers']==atlas['layers']
          and e.meta['step']==.0625,'Use a new 1/16 m --source-road capture')
    rows = {}
    fixed = {}
    for i,(page,chunk,band,_,_,_) in enumerate(e.scene):
        if (page,chunk) not in SOURCES:continue
        check(band==0,'Expected native ground')
        for r in e.tris[e.si==i]:
            colour = tuple(r['ink'])
            if colour not in (ASPHALT,STONE,BACK):continue
            p = r['p'].astype(float)
            if p[:,0].max()<-1420 or p[:,0].min()>-1369 or p[:,2].min()>-125 or p[:,2].max()<-131:continue
            key = (page,chunk,int(r['face']))
            check(key not in rows,'Road or paving already subdivided')
            rows[key] = (colour,p,frame['frames'][i])
            if colour==BACK:
                for v in p:
                    prior = fixed.setdefault(xz(v),v[1])
                    check(abs(prior-v[1])<.002,'New rear step')
    check({k[:2] for k in rows}==SOURCES,'Missing street page')
    return e,rows,fixed


def mend(rows):
    points = {v:{xz(p) for colour,tri,_ in rows.values() if colour==v for p in tri} for v in (ASPHALT,STONE)}
    check(WELD.keys()<=points[ASPHALT] and set(SEAM.values())<=points[STONE],'New border')
    old = [list(map(xz,p)) for _,p,_ in rows.values()]
    new = {k:[WELD.get(xz(v),xz(v)) for v in p] for k,(_,p,_) in rows.items()}
    for t,q in zip(old,new.values()):
        check(sh.Polygon(t).exterior.is_ccw==sh.Polygon(q).exterior.is_ccw and sh.Polygon(q).area>.001,
              'Folded or collapsed footway')
    gap = STRIP-footprint(new.values())
    check(abs(gap.area-6.48)<.001 and len(sh.get_parts(gap))==2,'New cuts at the stair')
    fill = {}
    # Use pairs of triangles, like every other page subdivision. Assign the
    # nearest *visible* parent in this same paving strip, never the building.
    for hole in sh.get_parts(gap):
        parts = sorted(sh.get_parts(sh.constrained_delaunay_triangles(hole)),
                       key=lambda t:(t.centroid.x,t.centroid.y))
        check(len(parts) in (2,8),'Unexpected seam boundary')
        for first,second in zip(parts[::2],parts[1::2],strict=True):
            centre = sh.union(first,second).centroid
            parent = min((k for k in new if rows[k][0]==STONE),
                         key=lambda k:(sh.Polygon(new[k]).distance(centre),k))
            check(sh.Polygon(new[parent]).distance(centre)<1.,'Unowned projection')
            for t in (first,second):
                fill.setdefault(parent,[]).append(list(sh.orient_polygons(t,exterior_cw=True).exterior.coords)[:3])
    polygons = list(new.values())+[t for ts in fill.values() for t in ts]
    union = footprint(polygons)
    check(sum(sh.Polygon(p).area for p in polygons)-union.area<1.e-6 and
          (STRIP-union).area<1.e-6,'Overlapping footway or exposed grass')
    print('Uncovered m²',round((STRIP-footprint(old)).area,3),'->',round((STRIP-union).area,4))
    return new,fill


def bake(folder):
    e,rows,fixed = survey(folder)
    sections,extra = mend(rows)
    grade = Survey(e)
    # Hold the untouched plinth. For every new shared edge use the coarsest
    # 2 mm grid, even across pieces with 0.5 and 1 mm local quantization.
    def height(x,z):
        if (x,z) in fixed:return fixed[(x,z)]
        y = grade.sample(x,z)+.032
        return y
    chunks = {}
    for key,(colour,p,frame) in sorted(rows.items()):
        if colour==BACK:continue
        page,chunk,face = key
        nodes = list(map(xz,p))
        if not any(interior(r) for r in nodes) and key not in extra:continue
        _,x,y,z,scale = frame
        origin = np.array([x,y,z])
        before = np.rint((p-origin)/scale).astype(int)
        check(np.max(abs(before*scale+origin-p))<.0001,'Different road coordinates')
        def corner(v,old=None):
            if old is not None and not interior(xz(old)):return old
            a,b = v
            h = height(a,b)
            check(old is None or abs(h-old[1])<.25,'Different height layer')
            return [a,round(h*500)*.002,b]
        positions = [[corner(a,b) for a,b in zip(sections[key],p,strict=True)]]
        positions.extend([[corner(a) for a in t] for t in extra.get(key,[])])
        out = np.rint((np.array(positions)-origin)/scale).astype(int)
        check(np.max(np.abs(out))<32767,'WSP coordinate overflow')
        def area(t):
            return np.cross(t[...,1,:]-t[...,0,:],t[...,2,:]-t[...,0,:])[...,1]
        check(np.all(area(out)*area(before)>0),'Inverted compiled panel')
        record = chunks.setdefault(key[:2],dict(page=page,chunk=chunk,frame=frame,covers=[],marks=[],panels=[],coats=[]))
        record['panels'].append([face,*before.ravel().tolist(),*map(int,colour),*out.ravel().tolist()])
        if key in extra or all(-1411<=u<=-1372 for u,v in nodes) or max(v for u,v in nodes)>=-127.7:
            record['coats'].append([face]+[3]*len(out))
    conform(e,chunks)
    required = {'campus/roadbed.bin.gz','campus/hsreal.bin.gz','campus/sitefit.bin.gz'}
    layers = {a['path']:a['sha256'] for a in e.meta['layers'] if a['path'] in required}
    check(layers.keys()==required,'Incomplete street signatures')
    print(len(chunks),'pieces',sum(len(v['panels']) for v in chunks.values()),'faces',sum(map(len,extra.values())),'children')
    return dict(id='pool-walk',way='693341422.0',geometry=e.meta['geometry'],layers=layers,chunks=list(chunks.values()))


def build(folder):
    part = bake(folder)
    pack = read(ROADS)
    keep = [p for p in pack['parcels'] if p['id']!=part['id']]
    check(pack['schema']==1 and not (SOURCES|BLOCKS).intersection((r['page'],r['chunk']) for p in keep for r in p['chunks']),
          'Resolve overlapping projections')
    pack['parcels'] = sorted(keep+[part],key=lambda r:r['id'])
    return (json.dumps(pack,separators=(',',':'))+'\n').encode()


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('capture',type=Path)
    p.add_argument('--out',type=Path)
    a = p.parse_args()
    result = build(a.capture)
    if a.out:
        with a.out.open('xb') as f:f.write(result)
    else:check(ROADS.read_bytes()==result,'Stage the new result with --out')
