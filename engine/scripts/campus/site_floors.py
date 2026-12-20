# SPDX-License-Identifier: MIT
"""Compile the Xiyuan fan, forecourt and stone boundaries from the surveyed walk and visible mesh.

The incremental CLI emits an isolated proposal. It never writes to the installed
atlas or changes the source survey. Full bakes use surveyed_floors() and
surveyed_edges() below.
"""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import struct

import numpy as np
import shapely as sh

import common as source


def require(condition, detail):
    if not condition:
        raise ValueError('Review Xiyuan contact sources: '+detail)


def outline(site, points):
    return sh.Polygon([(x,z) for x,_,z in (source.world(site,[*pt,0]) for pt in points)])


def footprint(site, ramp):
    a,b,_,u,v,_,width=ramp
    f=width*.5/np.hypot(a-u,b-v)
    dx,dy=(b-v)*f,(u-a)*f
    return outline(site,[(a+dx,b+dy),(a-dx,b-dy),(u-dx,v-dy),(u+dx,v+dy)])


def inside(faces, polygon):
    return sh.contains_xy(polygon.buffer(.007),faces[:,:,0],faces[:,:,2]).all(1)


def slab(faces, polygon, elevation):
    return inside(faces,polygon)&(np.abs(faces[:,:,1]-elevation)<.001).all(1)


def forecourt(site, faces, ties):
    # The apron strips supersede the outer edge of street.forecourt. Earcut
    # cannot represent its two holes sharing edges with the outer contour.
    # Keep the true interior to the joint. Leave all inclined strips untouched.
    require(len(ties)==58,'apron strips')
    ties=ties[np.argsort(ties[:,1])]
    x,_,h,u,_,_,width=ties[0]
    require(u>x and np.allclose(ties[:,[0,2,3,6]],[x,h,u,width])
            and np.allclose(ties[:,1],ties[:,4])
            and np.max(np.abs(np.diff(ties[:,1])-width))<.00002,'apron strip alignment')
    matches=[(ring,holes) for height,ring,holes in site['floors'] if abs(height-h)<.0001
             and sh.contains_xy(sh.Polygon(ring),ties[:,0],ties[:,1]).all()]
    require(len(matches)==1,'ambiguous forecourt')
    (ring,holes),=matches
    outer=sh.Polygon(ring)
    left,bottom,right,top=outer.bounds
    require(len(holes)==2 and all(min(q[0] for q in p)==x for p in holes)
            and abs(right-u)<.001 and outer.is_valid,'forecourt boundary')
    cut=outer.intersection(sh.box(left-1,bottom-1,x,top+1))
    require(cut.geom_type=='Polygon' and not cut.interiors,'forecourt cut')
    keep=outline(site,cut.exterior.coords[:-1])
    old=slab(faces,outline(site,ring),source.world(site,[0,0,h])[1])
    require(old.sum()==26 and keep.difference(sh.union_all(sh.polygons(faces[old][:,:,[0,2]]))).area<.01,
            'unexpected hole inside the retained forecourt')
    new=np.array([[source.world(site,[*pt,h]) for pt in t.exterior.coords[:3]]
                  for t in sh.get_parts(sh.constrained_delaunay_triangles(cut))])
    require(len(new)==18,'apron triangulation')
    return old,new


def fan(site, faces, flights):
    # Three rectangular ramps miss both sides of the flared second flight.
    # Match the two intermediate landings by local datum and actual overlap.
    flights=flights[np.argsort(flights[:,2])]
    require(len(flights)==3 and (np.diff(flights[:,6])<0).all()
            and np.allclose(flights[:-1,5],flights[1:,2]),'flight order')
    hulls=[footprint(site,r) for r in flights]
    y0=source.world(site,[0,0,0])[1]
    remove=np.zeros(len(faces),dtype=bool)
    for i,(row,hull) in enumerate(zip(flights,hulls)):
        a,b=row[2],row[5]
        old=(inside(faces,hull)&(abs(faces[:,:,1].min(1)-y0-a)<.001)
             &(abs(faces[:,:,1].max(1)-y0-b)<.001))
        require(old.sum()==2,'flight support')
        remove|=old
        if i:
            landings=[outline(site,ring) for h,ring,holes in site['floors'] if abs(h-a)<.0001 and not holes]
            landings=[p for p in landings if max(p.distance(hull),p.distance(hulls[i-1]))<.01]
            require(len(landings)==1,'ambiguous fan landing')
            old=slab(faces,landings[0],y0+a)
            require(old.sum()==2,'landing support')
            remove|=old

    base,crest=y0+flights[0,2],y0+flights[-1,5]
    area=sh.union_all(hulls).convex_hull.buffer(flights[:,6].max()*.2)
    treads=[]
    # Identify the original stone faces by swatch, horizontal orientation,
    # flight elevation, footprint and topology. No references to chunk IDs.
    for p,rgb,kind,normal,_ in source.get_meshes('site-base'):
        match=(kind==0)&(np.abs(normal[:,2])==127)&(rgb==[225,237,242]).all(axis=(1,2))
        t=p[match]
        if not len(t):
            continue
        projected=np.abs(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1])*.5
        band=(t[:,0,1]-base)*33/(crest-base)
        on=(np.ptp(t[:,:,1],axis=1)<.001)&(projected>.02)&(band>.5)&(band<33.5)
        on&=(abs(band-np.rint(band))<.01)&sh.contains_xy(area,t[:,:,0].mean(1),t[:,:,2].mean(1))
        if on.any():
            treads.append(t[on])
    require(treads,'missing treads')
    t=np.concatenate(treads).astype(float)
    levels=np.rint((t[:,0,1]-base)*33/(crest-base)).astype(int)
    require(Counter(levels)=={i:16 if i%11==0 and i<33 else 2 for i in range(1,34)},
            'expected 33 treads including two landings')
    # Maintain a continuous walk/tyre grade at the surveyed corners. Each
    # riser contributes two endpoints at the mean of the two adjacent treads.
    # This avoids disconnected horizontal shelves on the descending path.
    edges=defaultdict(set)
    for tri,level in zip(t,levels):
        for x,_,z in tri:
            edges[x,z].add(level)
    require(Counter(tuple(sorted(v)) for v in edges.values() if len(v)>1)=={(i,i+1):2 for i in range(1,33)},
            'unmatched riser corners')
    heights={i:t[levels==i,0,1].mean() for i in set(levels)}
    for p in t.reshape(-1,3):
        levels_at_vertex=edges[p[0],p[2]]
        if len(levels_at_vertex)>1:
            p[1]=.5*(heights[min(levels_at_vertex)]+heights[max(levels_at_vertex)])
        elif 1 in levels_at_vertex:
            p[1]=base
    return remove,t


def surveyed_floors(raw=None):
    if raw is None:
        raw=source.orient(source.floats('floors',3).reshape(-1,3,3))
    site,=[s for s in source.load('walk')['sites'] if s['id']=='xy']
    ramps=np.asarray(site['ramps'])
    ties=ramps[ramps[:,6]<1]
    flights=ramps[(ramps[:,6]>6)&(ramps[:,5]-ramps[:,2]>1)]
    apron,flat=forecourt(site,raw,ties)
    stairs,grade=fan(site,raw,flights)
    require(not (apron&stairs).any() and stairs.sum()==10,'ambiguous original supports')
    return np.concatenate((raw[~(apron|stairs)],flat,grade)).astype(raw.dtype)


def surveyed_edges():
    """Restore only the visible stair-end cladding and exposed granite side.

    The portal level and south return are determined from the upstream
    landing and apron. Never extrude a terrain boundary above its stone lip.
    """
    site,=[s for s in source.load('walk')['sites'] if s['id']=='xy']
    door=next(p['target'] for p in site['spawns'] if p['id']=='stairdoor')
    ties=[r for r in site['ramps'] if r[-1]<1]
    x0,y,base,x1,_,_,width=min(ties,key=lambda q:q[1])
    nearby=[(h,ring,holes) for h,ring,holes in site['floors']
            if abs(h-base)<.12 and sh.contains_xy(sh.Polygon(ring),*door[:2])]
    portal,=[(h,ring) for h,ring,holes in nearby if not holes]
    slab,=[ring for h,ring,holes in nearby if len(holes)==2 and abs(h-base)<.001]
    y0=source.world(site,[0,0,portal[0]])[1]
    area=outline(site,portal[1]).buffer(.01)
    # Resolve the curved stone return from its first tie to the stair.
    seam=next(i for i,(u,v) in enumerate(slab) if abs(u-x1)<.002 and abs(v-y+width*.5)<.002)
    end=next(i for i in range(seam+1,len(slab)) if slab[i][0]<x0)
    edge=sh.LineString([(x,z) for x,_,z in (source.world(site,[*pt,0]) for pt in slab[seam:end+1])])
    screens=[]
    sides=[]
    for p,rgb,kind,normal,_ in source.get_meshes('site-base'):
        vertical=(kind==0)&(np.abs(normal[:,2])<2)
        panel=vertical&(rgb==[225,237,242]).all(axis=(1,2))
        panel&=(abs(p[:,:,1].min(1)-y0)<.025)&(np.ptp(p[:,:,1],axis=1)>2)
        panel&=sh.contains_xy(area,p[:,:,0],p[:,:,2]).all(1)
        if panel.any():
            screens.append(p[panel])
        t=p[vertical&(rgb==[176,171,160]).all(axis=(1,2))]
        if len(t):
            selected=sh.distance(sh.points(t[:,:,[0,2]]),edge).max(1)<.04
            if selected.any():
                sides.append(t[selected])
    require(screens and sides,'missing stone surfaces')
    panel,side=np.concatenate(screens),np.concatenate(sides)
    points=np.unique(panel.reshape(-1,3),axis=0)
    projected=sh.MultiPoint(points[:,[0,2]]).convex_hull
    require(len(panel)==4 and len(points)==8 and len(np.unique(points[:,1]))==2
            and .18<projected.area<.19 and 3.08<np.ptp(points[:,1])<3.1,'portal end cladding')
    projection=sh.union_all(sh.linestrings(side[:,:,[0,2]]))
    require(len(side)==59 and side[:,:,1].max()<=y0 and edge.difference(projection.buffer(.04)).is_empty,
            'granite side')
    return np.concatenate((panel,side))


def propose(out):
    from surface import contact_pages
    require(not any(out.resolve().is_relative_to(d.resolve()) for d in
                    (Path('public'),Path('content'),source.SURVEY)),'use an isolated output directory')
    atlas=json.loads((source.SOURCE/'atlas.json').read_text())
    contact=atlas['contact']
    current=(source.DEST/'surface.bin.gz').read_bytes()
    sha=hashlib.sha256(current).hexdigest()
    require(sha==contact['sha256'] and len(current)==contact['bytes'],'contact hash')
    raw=gzip.decompress(current)
    n=struct.unpack_from('<I',raw)[0]
    header=json.loads(raw[4:n+4])
    require(header['schema']==1 and sum(r[3] for r in header['pages'])==atlas['triangles'],'contact layout')
    data=raw[4+n:]
    offset=len(data)-atlas['triangles']*18
    require(offset>0,'contact byte count')
    source_faces=source.orient(source.floats('floors',3).reshape(-1,3,3))
    original=list(contact_pages('floor',source_faces))
    rebuilt=list(contact_pages('floor',surveyed_floors(source_faces)))
    require(sum(r[2]=='floor' for r in header['pages'])==len(original),'floor page count')
    boundaries=list(contact_pages('wall-site',surveyed_edges()))
    require(sorted(r[3] for r,_ in boundaries)==[4,59],'stone edge packing')
    old_by_tile={tuple(r[:2]):(r,b) for r,b in original}
    require(set(old_by_tile)=={tuple(r[:2]) for r,b in rebuilt},'tile layout')
    changed=[r[:2] for r,b in rebuilt if (r,b)!=old_by_tile[tuple(r[:2])]]
    require(len(changed)==5,'unexpected changed tiles')
    body=bytearray(data[:offset])
    before=[]
    walls=[]
    output=[]
    for r in header['pages']:
        end=offset+r[3]*18
        chunk=data[offset:end]
        offset=end
        if r[2]=='wall-site':
            walls.append((r,chunk))
        if r[2]=='floor':
            before.append((r,chunk))
            r,chunk=rebuilt[len(before)-1]
        output.append(r)
        body.extend(chunk)
    require(before==original or before==rebuilt,'conflicting floor pages')
    require(not walls or walls==boundaries,'conflicting stone edges')
    if not walls:
        for r,chunk in boundaries:
            output.append(r)
            body.extend(chunk)
    header['pages']=output
    after=source.binary(header,bytes(body))
    payload=current if after==raw else source.zipped(after)
    contact.update(sha256=hashlib.sha256(payload).hexdigest(),bytes=len(payload))
    atlas['triangles']=sum(r[3] for r in output)
    report=dict(source=source.load('inputs')['rev'],before=sha,after=contact['sha256'],changed=changed,
                triangles=atlas['triangles'],edges=[r for r,_ in boundaries],alreadyCompiled=before==rebuilt and walls==boundaries)
    out.mkdir(parents=True,exist_ok=True)
    for filename,doc in [('atlas.json',atlas),('proof.json',report)]:
        with (out/filename).open('x',encoding='utf-8') as f:
            f.write(json.dumps(doc,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    with (out/'surface.bin.gz').open('xb') as f:
        f.write(payload)
    print(report)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',type=Path,default=source.SURVEY)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    source.SURVEY=args.snapshot
    propose(args.out)
