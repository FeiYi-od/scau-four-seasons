# SPDX-License-Identifier: MIT
"""Roof support for individually authored buildings, without inferred slabs."""
from collections import Counter, defaultdict
from dataclasses import dataclass

import numpy as np
import shapely as sh

from common import load, world
from .source import ARENA
from .probes import Column


@dataclass
class Parcel:
    owner: int
    tag: str
    shape: object
    floor: float
    witness: np.ndarray
    station: str | None


def parcels(src,audit,probe,claimed):
    # Protect the existing top landing. Lower DS01 platforms already have
    # their own site-nav floor, ramp and perimeter contacts.
    stations = []
    for site in load('walk')['sites']:
        if not site.get('mask') or not site.get('floors'):
            continue
        shape = sh.union_all([sh.Polygon([world(site,[*q,0])[::2] for q in ring])
                              for ring in site['mask']])
        high = max(world(site,[0,0,r[0]])[1] for r in site['floors'])
        stations.append((site['id'],shape,high))
    tags = audit.tags(probe.ref)
    for j in np.setdiff1d(np.arange(len(src.plots)),claimed):
        parcel = (audit.group==j)&(tags>=0)
        if not np.any(parcel):
            continue
        key,n = Counter(tags[parcel].tolist()).most_common(1)[0]
        tag = audit.names[key]
        if n < .38*parcel.sum():
            continue
        q = parcel&(tags==key)
        shape,station = src.outlines[j],None
        low,mid = np.quantile(probe.y[q],[.05,.50])
        floor = max(src.base[j]+2.2,min(low-.7,mid-2.8))
        if tag=='site-base':
            station,mask,z = max(stations,key=lambda value:value[1].intersection(shape).area)
            if mask.intersection(shape).area < shape.area*.55:
                raise ValueError('Unidentified multi-storey station')
            shape,floor = mask,z+1.95
        elif tag==ARENA:
            if src.plots[j]['key'] != src.arena['outline']:
                raise ValueError('GLB is not the primary model on this plot')
            floor = min(low-.8,mid-6)
        yield Parcel(int(j),tag,shape,float(floor),np.unique(probe.ref[q]),station)


def upper(p,normals,projected,rows,witness,*,tiles=False):
    """Expose only real outer triangles. Probe evidence retains long ridges
    whose centroid is behind a small ventilator or another roof detail.
    """
    normal = np.linalg.norm(normals,axis=1)
    top = (projected>.5*normal)&(projected>.001)
    ids = np.flatnonzero(top)
    faces = p[ids].astype('f8')
    mid = faces.mean(1)
    visible = Column(mid[:,[0,2]],np.full(len(mid),-1e4))
    visible.hit(faces)
    seen = visible.y-mid[:,1] <= .012
    direct = np.isin(rows[ids],witness)
    # Ignore fine ornamental beads, individual cable strands and tiny facets.
    # Do not remove the supporting structure under them.
    mask = seen&(projected[ids]>(.001 if tiles else .015))
    broad = np.flatnonzero(~mask&(projected[ids]>.14))
    if len(broad):
        pts = (faces[broad]*.8+mid[broad,None,:]*.2).reshape(-1,3)
        check = Column(pts[:,[0,2]],np.full(len(pts),-1e4))
        check.hit(faces)
        mask[broad] = ((check.y-pts[:,1]).reshape(-1,3)<=.012).any(1)
    keep = np.zeros(len(p),bool)
    keep[ids[mask|direct]] = True
    # Only fascia or stand-up returns at an exposed edge. No vertical
    # extrusion, no stitching between roof levels or over a stairwell.
    height = np.ptp(p[:,:,1],axis=1)
    edge = (projected<=.5*normal)&(normal>.04)&(height>.105)&(height<2.5)
    q = np.flatnonzero(edge)
    if len(q) and keep.any():
        from scipy.spatial import cKDTree
        vertices = cKDTree(p[keep].reshape(-1,3))
        close = vertices.query(p[q].reshape(-1,3),distance_upper_bound=.045)[0].reshape(-1,3)
        keep[q] = np.sum(np.isfinite(close),axis=1)>=2
    return keep


def exposed(layer,models,edits):
    src = layer.src
    assigned = set()
    info = {}
    by_tag = defaultdict(list)
    for model in models:
        by_tag[model.tag].append(model)
        if src.plots[model.owner]['key']=='693481413':
            # The pavilion's upper tiles are a separate authored close-up
            # mesh, not the lower ceiling in the primary block export.
            by_tag['urban_near'].append(model)
    registered = set()
    for tag,group in sorted(by_tag.items()):
        if tag==ARENA:
            p = src.facade
            ix = src.nfaces+np.arange(len(p))
            ink = np.zeros(len(p),'u1')
        else:
            ix = np.flatnonzero((src.labels>>24)==src.names.index(tag))
            ix = ix[~layer.assigned[ix]]
            p = src.faces['p'][ix]
            ink = src.faces['ink'][ix,3]
        claim = np.full(len(p),-1,'i4')
        if tag in edits:
            w,host,y = edits[tag]
            loc = np.searchsorted(ix,w)
            if not np.array_equal(ix[loc],w):
                raise ValueError('Claimed family changed')
            p[loc,:,1] = y
            claim[loc] = host
        centroids = p.mean(1)
        candidates = []
        for model in group:
            j = model.owner
            direct = np.flatnonzero(np.isin(ix,model.witness))
            valid = sh.contains_xy(model.shape.buffer(2.2),centroids[:,0],centroids[:,2])
            valid[direct] = True
            valid |= claim==j
            valid &= (claim==-1)|(claim==j)
            if tag!=model.tag:
                valid &= claim==j
            valid &= (centroids[:,1]>model.floor)&(~np.isin(ink,[3,4,5,7,8,9,70,71,72]))
            r = np.flatnonzero(valid)
            v = p[r]
            normal = np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
            sel = upper(v,normal,abs(normal[:,1]),ix[r],model.witness,
                        tiles=model.shape.area<32 or len(r)>60000)
            if not sel.any():
                continue
            r = r[sel]
            dist = sh.distance(model.shape,sh.points(centroids[r][:,[0,2]]))
            dist[np.isin(r,direct)] -= 100
            candidates.append((r,np.full(len(r),j),dist))
            info[src.plots[j]['id']] = dict(source=model.tag,station=model.station,
                floor=round(model.floor,3),witnesses=len(model.witness))
        if not candidates:
            continue
        r,g,d = (np.concatenate(b) for b in zip(*candidates))
        order = np.lexsort((g,d,r))
        keep = order[np.unique(r[order],return_index=True)[1]]
        r,g = r[keep],g[keep]
        if tag!=ARENA:
            if tag in edits:
                register(layer,tag,edits[tag],ix[r])
                registered.add(tag)
            fresh = claim[r]<0
            layer.visual(ix[r[fresh]],p[r[fresh],:,1].astype('f8'),layer.bind(g[fresh],'roof',tag))
        layer.add_roof(g,p[r],tag if tag!=ARENA else 'arena.glb',selected=True)
        assigned.update(g.tolist())
        print('Additional',tag,len(np.unique(g)),len(r),flush=True)
    for model in models:
        j = model.owner
        if j not in assigned:
            continue
        layer.notes[j] = (
            '按原站点上层外露面登记。保留已建楼梯、平台、洞口。未推定通顶楼梯。' if model.station else
            '按竞赛馆原 GLB 的弧形屋面登记。入口、楼梯和下层场地沿用原接触。' if model.tag==ARENA else
            '按现有高模的外露上表面登记。部件和檐口可能高于主体，未推定通顶楼梯。')
    for tag in sorted(set(edits)-registered):
        register(layer,tag,edits[tag],np.empty(0,'i8'))
    layer.audit['individual'] = info


def register(layer,tag,edit,roof):
    w,host,y = edit
    from .bindings import glass
    glazed = glass(layer.src.faces['ink'][w])
    owners = np.empty_like(host)
    top = np.isin(w,roof)
    for role,sel in [('roof',top),('window',~top&glazed),
                     ('detail' if tag in ('fine','urban_near') else 'shell',~top&~glazed)]:
        owners[sel] = layer.bind(host[sel],role,tag)
    layer.visual(w,y,owners)
    print('Paired',tag,layer.match(tag,w,y,owners),flush=True)


def terraces(layer):
    """Additional decks below a site's top floor, keyed by the actual source
    surface, not by an inferred closed footprint or a rectangular landing.
    """
    src = layer.src
    plots = {p['key']:j for j,p in enumerate(src.plots)}
    audit = []
    if len(plots)!=len(src.plots):
        raise ValueError('Ambiguous building key')
    def add(key,tag,ix,n,authored):
        j = plots[key]
        if len(ix)!=n:
            raise ValueError(f'Terrace source changed at {key}, expected {n} faces, found {len(ix)}')
        p = src.faces['p'][ix].astype('f8')
        actual = np.flatnonzero(~layer.assigned[ix])
        fresh = ix[actual]
        owners = np.full(len(fresh),j)
        y = layer.visual(fresh,p[actual,:,1],layer.bind(owners,'roof',tag))
        v = p[actual]
        v[:,:,1] = y
        layer.add_roof(owners,v,tag)
        audit.append(dict(host=src.plots[j]['id'],source=tag,author=authored,faces=len(ix),
                          level=[round(float(h),4) for h in (p[:,:,1].min(),p[:,:,1].max())],
                          added=len(fresh),area=round(float(sh.union_all(sh.polygons(p[:,:,[0,2]])).area),3)))
    tag = 'site-base'
    w = np.flatnonzero(src.labels>>24==src.names.index(tag))
    p = src.faces['p'][w]
    up = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1]>1e-7
    for key,level,ink,n,doc in (
        ('317102401',7.138,'b3b1ac00',7,'models/xiyuan/architecture.js#L153-L154'),
        ('613986275',17.4,'8c877e00',216,'src/districts/huashan/dorm_12_13/architecture.py#L3327-L3330'),
        ('613986275',20.9,'8c877e00',216,'src/districts/huashan/dorm_12_13/architecture.py#L3331-L3335')):
        area = src.outlines[plots[key]].buffer(6)
        tone = (src.faces['ink'][w]==np.frombuffer(bytes.fromhex(ink),'u1')).all(1)
        valid = tone&up&(abs(p[:,:,1]-level).max(1)<.0011)
        mask = sh.contains_xy(area,*p[:,:,[0,2]].mean(1).T)
        add(key,tag,w[valid&mask],n,doc)
    # gym.links() west loop has a *graded* approach, sharing the pool's
    # plan boundary but not its roof datum. Preserve the rail and stair pitch.
    key,tag = '1492101746','built'
    w,part,raw = src.frames(tag)
    tone = (part['ink']==[222,220,213,0]).all(1)
    q = np.flatnonzero(tone&(abs(raw+2.87).max(1)<.0011))
    p = part['p'][q]
    inside = sh.contains_xy(src.outlines[plots[key]].buffer(1.),*p[:,:,[0,2]].mean(1).T)
    up = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1]>1e-7
    add(key,tag,w[q[inside&up]],13,'src/campus/arena/gym.py#links.loop1')
    layer.notes[plots[key]] = '含原西端回转坡道的上表面，沿用已有坡度、台阶和栏杆。'
    layer.notes[plots['1492101743']] = '游泳馆为分段坡屋顶，仅按已有外露上表面登记。'
    layer.audit['terraces'] = audit
    print('Decks',audit,flush=True)
