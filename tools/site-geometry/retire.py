# SPDX-License-Identifier: MIT
"""Retire R41/OSM geometry without reindexing borrowable vehicles.

The surveyed layer differs from the source pack after grade.split,
detail744 and the R78 frontage corrections. Match the final layer only.
"""
from pathlib import Path
import json
import numpy as np
import shapely as sh

from layers import masks, flat, pieces, unfit, fit
from frontage import prepare_frontage
from south_road import SouthRoad

ROOT=Path(__file__).resolve().parents[2]
WEB=ROOT/'web/source/web'
OSM=ROOT/'src/campus/terrain74/inputs/terrain74/blocks.json'
ORIGINAL={'hs':613986275,'xy':317102401,'js':205503549}

def runs(indices):
    indices=np.unique(indices)
    if not len(indices):return []
    return [[int(group[0]),len(group)] for group in np.split(indices,np.nonzero(np.diff(indices)>1)[0]+1)]

def protected(stock):
    return np.concatenate([np.arange(first,first+n) for item in stock.values() for first,n in item['triangles']])

def shores(path,site,terrain):
    """Tie the underside of the new platforms back to the surrounding terrain."""
    grid=np.fromfile(path/'heights-{}.bin'.format(['hs','xy','js'].index(site['id'])),'<f').reshape(-1,3)
    lo=grid[:,:2].min(0)
    h=grid[:,2].reshape(-1,len(np.unique(grid[:,1])))
    lower=site['placement']['translation'][2]+min(f['z'] for f in site['floors'])-.12
    def height(a):
        u,v=(a-lo)*2
        i,j=int(u),int(v)
        x,y=u-i,v-j
        return ((h[i,j]*(1-x)+h[i+1,j]*x)*(1-y)+(h[i,j+1]*(1-x)+h[i+1,j+1]*x)*y)
    tris=[]
    for p in sh.get_parts(terrain):
        if p.geom_type!='Polygon':continue
        for ring in (p.exterior,*p.interiors):
            xy=sh.get_coordinates(sh.segmentize(ring,.64))
            for a,b in zip(xy,xy[1:]):
                l,r=(*a,lower),(*b,lower)
                u,v=(*a,max(lower,height(a)-.014)),(*b,max(lower,height(b)-.014))
                tris.extend(([l,r,u],[r,v,u]))
    result=[pieces(tris,[149,144,129])]
    bed=[np.c_[t,[lower]*3] for t in flat(terrain)]
    result.append(pieces(bed,[156,150,133]))
    result.extend(prepare_frontage(path,site))
    return result

def retire(path,layouts):
    blocks={r[0]:r[2] for r in json.loads(OSM.read_text())}
    stock=protected(json.loads((WEB/'src/parking.json').read_text()))
    cut,extras={},{}
    regions=[]
    by_id={s['id']:s for s in layouts}
    for site in layouts:
        key=site['id']
        mask=masks(site,'mask')
        terrain=masks(site,'terrain')
        old=sh.from_geojson(blocks[ORIGINAL[key]])
        extras[key]=shores(path,site,terrain)
        regions.append((key,mask,terrain,old))
    for layer in ('urban','urban_near','walls','ground'):
        count=int((path/(layer+'.count')).read_text())
        A=np.fromfile(path/(layer+'.bin'),'<f').reshape(-1,15)
        pts=A[:,1:10].reshape(-1,3,3).astype(float)
        centers=pts.mean(1)
        indices=A[:,0].astype(int)
        kind=A[:,13]
        selected=np.zeros(len(A),bool)
        for key,mask,terrain,old in regions:
            inside=sh.contains_xy(mask,*centers[:,:2].T)
            if layer.startswith('urban'):
                if key=='js':
                    expected=64156 if layer=='urban' else 110057
                    assert inside.sum()==expected,(layer,inside.sum())
                    if layer=='urban_near':
                        # Masking out every old R41 face would also delete R57.
                        inside&=~np.isin(indices,stock)
                    selected|=inside
                else:
                    # Tree cages and lamp heads below the replacement roof.
                    selected|=inside&sh.contains_xy(terrain,*centers[:,:2].T)
                continue
            if layer=='walls':
                if key!='js':
                    # Includes the original porch, doors and rails outside the OSM line.
                    selected|=sh.contains_xy(old.buffer(3.55),*centers[:,:2].T)
                continue
            if key!='js':
                # R74 procedural roof, rooftop machines and facade plinths.
                around=sh.contains_xy(old.buffer(3.1),*centers[:,:2].T)
                oldRoof=around&np.isin(kind,[1,2,11])
                oldRoof|=around&(kind==0)&(pts[:,:,2].max(1)>(15 if key=='xy' else 18))
                # R74 details of the now retired entrance. Preserve the sidewalk
                # outside the excavation but exclude the old metal ramp rails.
                details=around&(indices>2400000)&np.isin(kind,[0,40,41,42])
                if key=='xy':
                    details|=(indices>2400000)&(centers[:,0]<-1195)&(centers[:,0]>-1201)&(centers[:,1]>462)&(centers[:,1]<474)&(kind==0)
                selected|=oldRoof|details
            if key=='js':
                # The R41 grass was left behind after retiring the north
                # plaza. Repaint the *original tilted triangles*, keeping
                # both the old grade and the parking contacts exact.
                edge=np.array([[37.4,41.04],[74.9,41.04],[74.9,52.93],[37.4,52.93]])
                plaza=sh.Polygon(fit(by_id[key]['placement'],np.c_[edge,np.zeros(len(edge))])[:,:2])
            else:plaza=None
            road=None
            work=terrain if plaza is None else sh.union(terrain,plaza)
            if key=='xy' and by_id[key].get('southRoad'):
                road=SouthRoad(by_id[key],path,WEB/'tools/ride-lines.json.gz',terrain)
                work=sh.union(terrain,road.cut)
            # Remove only the interior of each excavation. Recreate the exterior
            # fragments of crossing triangles using the exact original plane.
            x0,y0,x1,y1=work.bounds
            low,high=pts.min(1),pts.max(1)
            candidates=np.flatnonzero((low[:,0]<x1)&(high[:,0]>x0)&(low[:,1]<y1)&(high[:,1]>y0)&(kind!=9)&~selected)
            shapes=sh.polygons(pts[candidates,:,:2])
            for i,g in zip(candidates,shapes):
                if not g.is_valid or g.area<1e-9:
                    if terrain.covers(sh.Point(centers[i,:2])):selected[i]=True
                    continue
                road_face=road is not None and road.surface(A[i]) and g.intersects(road.cut)
                area=work if road_face or (plaza is not None and kind[i]==4) else terrain
                if not area.intersects(g):continue
                part=g.difference(area)
                if g.area-part.area<1e-9:continue
                selected[i]=True
                abc=np.linalg.solve(np.c_[pts[i,:,:2],np.ones(3)],pts[i,:,2])
                if road_face:road.join(g,abc)
                if area is work and plaza is not None:
                    brick=g.intersection(plaza)
                    if brick.area>1.e-8:
                        top=[np.c_[t,np.c_[t,np.ones(3)]@abc] for t in flat(brick)]
                        extras[key].append(pieces(top,[168,125,107]))
                if part.area<1e-8:continue
                left=[np.c_[points,np.c_[points,np.ones(3)]@abc] for points in flat(part)]
                if left:
                    # Preserve the original building's quantisation bounds.
                    # Fragments touched only by the road use its own tiles.
                    target=road.parts if road_face and g.intersection(terrain).area<1e-9 else extras[key]
                    target.append(pieces(left,A[i,10:13],kind[i]))
            if road:by_id[key]['_roadMesh']=road.parts
        ids=indices[selected]
        if layer=='urban_near':assert not np.intersect1d(ids,stock).size
        print('R78',layer,len(ids),'of',count,'in',len(runs(ids)),'ranges',flush=True)
        cut[layer]=[count,runs(ids)]
    return cut,extras
