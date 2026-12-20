# SPDX-License-Identifier: MIT
"""Extract the actual, sometimes sloping water triangles of the pinned source.
The input carries no bathymetry. Model depths are simulation parameters."""
from common import *
from shapely import Polygon, union_all
import argparse

def basins():
    raw = np.concatenate([adjust(p[k == 3].copy()) for p, _, k, _, _ in get_meshes('ground')])
    flat = [Polygon(v[:, [0,2]]) for v in raw]
    outlines = union_all(flat)
    records = []
    source = load('base')
    names = [(Polygon([(x,-north) for x,north in v['xy']]),v) for v in source['water'] + source['context_water']
             if v.get('type') == 'Polygon']
    covered = set()
    for area in sorted(outlines.geoms,key=lambda p:p.bounds):
        domain = area.buffer(.002)
        ids = [i for i,p in enumerate(flat) if p.area > 1e-7 and domain.covers(p.centroid)]
        if not ids:
            continue
        assert not covered.intersection(ids)
        covered.update(ids)
        tri = raw[ids].astype('f8')
        cx,cz = round(area.centroid.x),round(area.centroid.y)
        cy = round(float(np.median(tri[:,:,1])),3)
        origin = [cx,cy,cz]
        def key(v):
            return 'm'+str(abs(v)) if v<0 else 'p'+str(v)
        hits = sorted([(a.intersection(area).area,b) for a,b in names if a.intersects(area)],
                      key=lambda pair:-pair[0])
        match = hits[0][1] if hits and hits[0][0] > .32*area.area else {}
        title = match.get('name') or ('水道' if np.ptp(tri[:,:,1]) > .3 else '池塘')
        eid = 'campus.water.'+key(cx)+'.'+key(cz)
        faces = np.round(tri - origin,4).tolist()
        water = {'depth':3.4 if area.area>1000 else 1.1,'faces':faces,'basin':True}
        records.append(dict(id=eid,name=title,p=origin,water=water,
            source=dict(material=3,mesh='ground',outline=match.get('id'),rev=load('inputs')['rev'],
                        surface_m2=round(area.area,2),indices=ids)))
    assert len(covered)==sum(p.area>1e-7 for p in flat)
    return records

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    out = SOURCE/'hydrology.json'
    rows=basins()
    b=b'[\n'+b',\n'.join(compact(row) for row in rows)+b'\n]\n'
    if args.check:
        assert out.read_bytes()==b,'Water geometry differs from the source'
    else:
        out.write_bytes(b)
    for row in rows:
        print(row['id'],row['name'],len(row['water']['faces']),row['source']['surface_m2'])
