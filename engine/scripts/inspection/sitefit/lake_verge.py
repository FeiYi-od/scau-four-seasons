# SPDX-License-Identifier: MIT
"""Refine the signed turf bed and retire the previous bitumen below the stair.
Use the same curved centreline as the pavement exporter. Terrain is sampled
once at authoring time. No location-dependent tests in the client.
"""
import argparse
from pathlib import Path
from collections import Counter
import numpy as np
from project_roads import check,read,Section,publish
from lane_fit import coordinates,offset,smooth,OUT,WAY

def lattice(n):
    index={};weights=[];cells=[]
    for i in range(n+1):
        for k in range(n+1-i):
            index[i,k]=len(weights);weights.append([n-i-k,i,k])
    for i in range(n):
        for k in range(n-i):
            cells.append([index[i,k],index[i+1,k],index[i,k+1]])
            if i+k<n-1:cells.append([index[i+1,k],index[i+1,k+1],index[i,k+1]])
    return np.array(weights),np.array(cells)

def project(source):
    e=Section(source)
    meta=read(source/'fragment-frames.json')
    check(meta['native'] and meta['geometry']==e.meta['geometry'] and e.meta['step']<=.125,'Capture final native road first')
    deps=['campus/sitefit.bin.gz','campus/roadbed.bin.gz','campus/hsreal.bin.gz']
    layers={r['path']:r['sha256']for r in e.meta['layers']if r['path'] in deps}
    check(len(layers)==len(deps),'Missing site or street')
    def sample(p):
        x0,z0,*_=e.meta['rect']
        x,z=((p[:,[0,2]]-[x0,z0])/e.meta['step']-.5).T
        i=x.astype(int);j=z.astype(int)
        check(np.all((i>=0)&(i+1<e.meta['w'])&(j>=0)&(j+1<e.meta['h'])),'Extend shore capture')
        a,b,c,d=(e.grid[j+dz,i+dx,1]for dx,dz in [(0,0),(1,0),(0,1),(1,1)])
        x-=i;z-=j
        return a+x*(b-a)+z*(c-a)+np.maximum(0.,x+z-1.)*(a+d-b-c)
    def grade(p):
        s,t=coordinates(p)
        t=t-offset(s)
        projected=p.copy()
        projected[:,[0,2]]-=t[:,None]*OUT
        ref=sample(p)
        crown=sample(projected)
        edge=smooth((4.01-abs(t))/1.1)*smooth((s+4.8)/5.)*smooth((28.-s)/6.)
        # The road is above the finish grade. Keep a reveal under both
        # kerbs, even at the edge of a large grass triangle on the slope.
        floor=np.minimum(ref,crown)-.075
        normal=p[:,1]+np.minimum(0.,floor-p[:,1])*edge
        # Above the outside kerb use a continuous bank section. The
        # native 2 m samples alone would form hard vertical sawteeth.
        skirt=projected.copy()
        skirt[:,[0,2]]+=4.37*OUT
        top=sample(skirt)
        profile=crown-.075+(top-crown+.075)*smooth((t-2.52)/1.85)
        strength=smooth((s-6.)/2.55)*smooth((21.-s)/3.)
        strength*=smooth((t-1.45)/.58)*smooth((4.11-t)/.68)
        return normal+strength*(profile-normal)
    counts=Counter(zip(e.si,e.tris['face']))
    cells={}
    kinds=Counter()
    base=e.view.p
    u,t=coordinates(base.reshape(-1,3))
    u=u.reshape(-1,3);t=t.reshape(-1,3)
    d=t-offset(u)
    touch=(u.max(1)>-4.8)&(u.min(1)<28.)&(d.min(1)<4.52)&(d.max(1)>-4.52)
    apron=(u.mean(1)>-3.)&(u.mean(1)<30.)&(abs(t.mean(1))<2.08)
    divisions=7
    weight,index=lattice(divisions)
    extra=0
    for k in np.flatnonzero(touch|apron):
        ink=e.tris['ink'][k]
        tag=int(e.si[k]);number=int(e.tris['face'][k])
        page,chunk,band,*_=e.scene[tag]
        colour=bytes(ink).hex()
        grass=colour=='99b76104' and touch[k]
        walk=colour=='797b7705' and apron[k]
        if not grass and not walk:continue
        check(counts[tag,number]==1,('Already split',page,chunk,number))
        frame=meta['frames'][tag];step=frame[-1];origin=np.array(frame[1:4])
        before=np.rint((base[k]-origin)/step).astype(int)
        if grass:
            pts=(weight@before)*step/divisions+origin
            pts[:,1]=grade(pts)
            result=np.rint((pts-origin)/step).astype(int)
            if np.array_equal(result,np.rint(weight@before/divisions).astype(int)):continue
            out=result[index]
            ax=out[:,1]-out[:,0];bx=out[:,2]-out[:,0]
            winding=ax[:,0]*bx[:,2]-ax[:,2]*bx[:,0]
            check(np.all(winding*winding[0]>0),('Folded shore',page,chunk,number))
            extra+=len(out)-1
        else:out=before
        check(np.max(abs(out))<=32767,'Shore overflow')
        entry=cells.setdefault(tag,dict(page=page,chunk=chunk,frame=frame,covers=[],marks=[],panels=[]))
        entry['panels'].append([number,*before.ravel().tolist(),*ink.tolist(),*out.ravel().tolist()])
        if walk:entry.setdefault('paving',[]).append(number)
        kinds[colour]+=1
    check(len(kinds)==2 and 0<extra<3350,'Shore budget changed')
    print('Shoreline',dict(kinds),'extra',extra)
    return dict(id='lake',way=WAY,geometry=e.meta['geometry'],layers=layers,chunks=list(cells.values()))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('out',type=Path)
    args=p.parse_args()
    publish(project(args.source),args.out)
