# SPDX-License-Identifier: MIT
"""Split the existing TIN along the authored alignment and the surveyed
approach. Keep face ancestry. Requires Shapely 2.1 (constrained Delaunay, GEOS 3.10+)."""
from collections import Counter
from seam_lattice import Lattice,conform
from pathlib import Path
import argparse
import numpy as np
import shapely as sh
from service_lane import PLAN,route
from gallery import Gallery
from trim import Grade
from project_roads import check,Section,read,publish

def area(p):
    b=p[:,1]-p[:,0];c=p[:,2]-p[:,0]
    return b[:,0]*c[:,2]-b[:,2]*c[:,0]

def split(raw,origin,step,poly,pieces,abc,lattice,approach=None):
    # Child faces start on their parent plane. Regrade the approach itself
    # without stacking a second drawing on the original road.
    xz=abc[:,::2]
    v=np.linalg.solve(xz[1:]-xz[:1],abc[1:,1]-abc[0,1])
    sign=area(raw[None])[0]
    result=[];paint=[]
    parts=approach.cut(poly,pieces) if approach else (
        (slot,poly.intersection(region)) for slot,region in pieces if region.intersects(poly))
    for slot,part in parts:
        if not part.area:continue
        mesh=sh.constrained_delaunay_triangles(part)
        triangles=sh.get_parts(mesh)
        if not len(triangles):continue
        t=sh.get_coordinates(triangles).reshape(-1,4,2)[:,:3]
        xyz=np.empty((len(t),3,3))
        xyz[:,:,::2]=t
        xyz[:,:,1]=abc[0,1]+(t-xz[0])@v
        out=lattice.cuts(xyz,abc,origin,step)
        if approach:approach.project(out,origin,step,lattice.pitch)
        q=area(out)
        out[q*sign<0]=out[q*sign<0,::-1]
        valid=out[q!=0]
        result.extend(valid);paint.extend([slot]*len(valid))
    check(result,'Sub-millimetre service surface')
    out=np.asarray(result)
    a=area(out)
    # Quantising an intersection to a half-step in X and Z admits at
    # most sqrt(1/2) steps of perpendicular drift per original edge.
    # Limit both the physical strip and the fractional area of slivers.
    p=raw[:,::2]
    perimeter=np.linalg.norm(p-np.roll(p,1,axis=0),axis=1).sum()
    limit=min(perimeter*np.sqrt(.5)*lattice.pitch/step+1.,max(2.,.025*abs(sign)))
    check(np.all(a*sign>0) and abs(a.sum()-sign)<=limit and
          np.max(abs(out))<=32767 and len(a)<=97,('Check service lane tessellation',sign,a))
    return out,paint

def service(source):
    e=Section(source)
    meta=read(source/'fragment-frames.json')
    check(meta['native'] and meta['geometry']==e.meta['geometry'],'Export the native road first')
    active=['campus/roadbed.bin.gz','campus/sitefit.bin.gz']
    layers={r['path']:r['sha256']for r in e.meta['layers']if r['path']in active}
    check(len(layers)==len(active),'Missing support')
    path=sh.LineString(route())
    old=sh.LineString(PLAN['before'])
    build=path.buffer(PLAN['width']/2,cap_style='flat',join_style='mitre')
    drive=path.buffer(PLAN['width']/2-PLAN['edge'],cap_style='flat',join_style='mitre')
    side=build.difference(drive)
    # Do not repaint the adjoining through road or its pedestrian crossing.
    main=sh.LineString([(801.15,-457.21),PLAN['before'][-1],(793.91,-482.37)]).buffer(3.26)
    apron=old.buffer(2.55,cap_style='flat',join_style='mitre').difference(build).difference(main)
    side=side.difference(main)
    drive=drive.union(build.intersection(main))
    region=build.union(apron)
    base=e.view.p
    frames=meta['frames']
    cells={};kinds=Counter()
    extra=0
    counts=Counter(zip(e.si,e.tris['face']))
    eligible=np.flatnonzero((e.view.lo[:,0]<809)&(e.view.hi[:,0]>667)&
                            (e.view.hi[:,2]>-484)&(e.view.lo[:,2]<-457))
    cohort=[k for k in eligible if bytes(e.tris['ink'][k]).hex()in('99b76104','797b7705','b5ad9900')]
    halo=path.buffer(4.63)
    flush=path.buffer(3.1)
    lattice=Lattice(base,{k:frames[e.si[k]]for k in cohort},cohort,
                    lambda x,z:halo.contains(sh.Point(x,z)),lambda x,z:flush.contains(sh.Point(x,z)))
    approach=Gallery(e,PLAN['gallery']).approach(Grade(e))
    patches={}
    for k in cohort:
        ink=e.tris['ink'][k]
        colour=bytes(ink).hex()
        if colour not in ('99b76104','797b7705','b5ad9900'):continue
        tag=int(e.si[k]);number=int(e.tris['face'][k])
        page,chunk,band,*_=e.scene[tag]
        frame=frames[tag];step=frame[-1];origin=np.array(frame[1:4])
        before=np.rint((base[k]-origin)/step).astype(int)
        abc=lattice.by_face[k]
        poly=sh.Polygon(abc[:,::2])
        same=np.array_equal(before,np.rint((abc-origin)/step))
        approach_grade=approach if approach.region.intersects(poly) else None
        if poly.area<1e-6 or same and not approach_grade and not region.intersects(poly):continue
        check(counts[tag,number]==1,('Previously cut road face',page,chunk,number))
        pieces=[(1,drive),(2,side)]
        if colour=='797b7705':pieces.extend([(3,apron),(0,poly.difference(region))])
        else:pieces.append((0,poly.difference(build)))
        out,paint=split(before,origin,step,poly,pieces,abc,lattice,approach_grade)
        patches[k]=(before,out,paint)
    joins=conform(lattice,patches,area)
    for k,(before,out,paint) in patches.items():
        tag=int(e.si[k]);number=int(e.tris['face'][k])
        page,chunk,band,*_=e.scene[tag]
        frame=frames[tag];ink=e.tris['ink'][k];colour=bytes(ink).hex()
        if len(out)==1 and (paint==[0]or paint==[1]and colour=='797b7705')and set(map(tuple,before))==set(map(tuple,out[0])):continue
        entry=cells.setdefault(tag,dict(page=page,chunk=chunk,frame=frame,covers=[],marks=[],panels=[],coats=[]))
        entry['panels'].append([number,*before.ravel().tolist(),*ink.tolist(),*out.ravel().tolist()])
        entry['coats'].append([number,*paint])
        extra+=len(paint)-1
        kinds[colour]+=1
    print('Service',dict(kinds),'extra',extra,'welded',lattice.changed,'joins',joins)
    check(len(kinds)==3 and 150<extra<=2300,'Missing substrate or subdivision budget exceeded')
    return dict(id=PLAN['id'],way=PLAN['way'],geometry=e.meta['geometry'],layers=layers,chunks=list(cells.values()))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    publish(service(a.source),a.output)
