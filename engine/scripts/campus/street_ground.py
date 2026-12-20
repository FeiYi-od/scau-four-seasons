# SPDX-License-Identifier: MIT
"""Reassemble two original street.py benches and grade the two continuous
granite kerbs before either the scene or the contact model is batched.

Upstream placements are authored approximations, not a pedestrian survey.
The source model is pinned by decode.mjs. No compiled face IDs are used.
"""
from common import *

# src/seasons/places.py:48, two .23 x .18 m granite kerbs. The web source
# trims their southern ends to the turning circle. Retain those endpoints.
GRANITE = (174,172,163)
CORNERS = (((-502.884,228.52,288.492),(-502.656,228.52,288.530)),
           ((-479.886,228.52,292.182),(-479.655,228.52,292.220)))
# Both instances use street.py:190, all ten planks, two steel frames and
# their fasteners. Keep the original XZ at the pavilion. Restore the clipped
# west bench 30 cm inward, enough to stand all feet on the new 83 m apron.
BENCHES = {'pond':(-823.58,213.02,0.),'life':(83.1,536.1,.30)}
FINISHES = ((36,44,41),(188,189,184),(130,87,55),(149,103,68))


def kerb_mask(p):
    x,z=p[:,:,0],p[:,:,2]
    result=np.zeros(len(p),bool)
    for section in CORNERS:
        on=np.zeros_like(x,dtype=bool)
        for u,a,b in section:
            on|=(abs(x-u)<.009)&((abs(z-a)<.009)|(abs(z-b)<.009))
        result|=on.all(1)
    return result


def kerbs():
    """Same grade as the 2 m triangulated field, sampled at every
    grid edge and diagonal. Two continuous top strips support heels."""
    tops=[];sides=[];bottoms=[]
    def quad(dst,a,b,c,d):
        dst.extend(((a,b,c),(a,c,d)))
    for section in CORNERS:
        low=min(a for _,a,_ in section)
        high=max(b for _,_,b in section)
        cuts={low,high}
        for v in np.arange(math.floor(low/STEP)*STEP,high+STEP,STEP):
            for t in (v,*(v-x%STEP for x,_,_ in section)):
                if low+.06<t<high-.06:cuts.add(float(t))
        prev=None
        for z in sorted(cuts):
            row=[]
            for x,start,end in section:
                v=max(start,min(end,z))
                y=sample(x,v)+.165
                row.extend(((x,y,v),(x,y-.18,v)))
            a,b,c,d=row
            if prev is None:
                quad(sides,a,c,d,b)
            else:
                e,f,g,h=prev
                quad(tops,e,a,c,g)
                quad(bottoms,f,h,d,b)
                quad(sides,e,f,b,a)
                quad(sides,g,c,d,h)
            prev=row
        quad(sides,a,b,d,c)
    return tuple(np.asarray(p,dtype='f4') for p in (tops,sides,bottoms))


def contact(walls,kinds):
    replaced=(kinds==load('kinds').index('built'))&kerb_mask(walls)
    if replaced.sum()!=8:raise ValueError('Granite edge contacts changed')
    top,sides,_=kerbs()
    return (top,np.concatenate((walls[~replaced],sides)),
            np.r_[kinds[~replaced],np.full(len(sides),load('kinds').index('built'))])


def bench_faces(p,rgb,kind,tag):
    x,z,shift=BENCHES[tag]
    near=(abs(p[:,:,0]-x)<.42).all(1)&(abs(p[:,:,2]-z)<.96).all(1)&(kind==0)
    selected=np.flatnonzero(near)
    if not len(selected):return near
    keys=rgb[selected,0,:]
    chosen=[np.all(keys==mat,axis=1) for mat in FINISHES]
    if not any(a.any() for a in chosen):return near&False
    if [a.sum() for a in chosen]!=[636,560,60,60]:
        raise ValueError('Survey bench no longer matches its complete source '+tag)
    near[selected]=np.logical_or.reduce(chosen)
    group=p[near].copy()
    group[:,:,0]+=shift
    # Preserve the shape of the frame. The low point of each steel foot
    # pair follows the terrain. Interpolate that adjustment for every plank.
    offsets=[]
    for sign in (-1,1):
        v=z+sign*.695
        feet=group[abs(group[:,:,2]-v)<.074]
        offsets.append(sample(x+shift,v)-feet[:,1].min())
    ratio=.5+(group[:,:,2]-z)/1.39
    group[:,:,1]+=offsets[0]+ratio*(offsets[1]-offsets[0])
    p[near]=group
    return near


def companion(p,rgb,kind):
    # src/campus/finish.py always instantiates a recycling bin 1.87 m
    # beyond one end of this bench. The same apron cut sheared its lid.
    x,z,shift=BENCHES['life']
    x+=1.87*math.cos(1.57)
    z-=1.87*math.sin(1.57)
    mask=(abs(p[:,:,0]-x)<.25).all(1)&(abs(p[:,:,2]-z)<.52).all(1)&(kind==0)
    if not mask.any():return mask
    color=rgb[mask,0]
    if [np.all(color==mat,axis=1).sum() for mat in
        [(83,87,82),(28,81,74),(130,87,55),(149,103,68),(37,36,34),(224,220,202),(33,100,148)]]!=[156,114,72,72,24,24,12] or mask.sum()!=474:
        raise ValueError('Original double-bin assembly changed')
    p[mask,:,0]+=shift
    p[mask,:,1]+=sample(x+shift,z)-p[mask,:,1].min()
    return mask


def street_meshes(tag, *, provenance=False):
    """Attach decoded face ordinals only for the offline structure compiler.
    A replaced bridge or remeshed kerb has no raw face in the retired export."""
    if provenance:
        groups = load('groups')[tag]
        starts = np.cumsum([0]+[g[0]//3 for g in groups])
        offsets = [starts[i] for i,g in enumerate(groups) if g[0] and not g[1]]
    count=0
    if tag=='ground':
        from huijing_span import OLD, legacy_mask, build
    for index,(p,rgb,k,n,_) in enumerate(get_meshes(tag)):
        retained=None
        if provenance: ids = np.arange(len(p), dtype=np.uint32) + int(offsets[index])
        if tag=='ground' and index in OLD:
            keep=~legacy_mask(index,p,rgb)
            p,rgb,k,n=p[keep],rgb[keep],k[keep],n[keep]
            if provenance: ids = ids[keep]
        if tag=='built':
            mask=(k==0)&np.all(rgb[:,0,:]==GRANITE,axis=1)&kerb_mask(p)
            count+=mask.sum()
            if mask.any():
                keep=~mask
                p,rgb,k,n=p[keep],rgb[keep],k[keep],n[keep]
                if provenance: ids = ids[keep]
        if tag in BENCHES:
            retained=bench_faces(p,rgb,k,tag)
            if tag=='life':retained|=companion(p,rgb,k)
            count+=retained.sum()
        yield (p,rgb,k,n,retained,ids) if provenance else (p,rgb,k,n,retained)
    if tag=='ground':
        yield build().geometry()
    if tag=='built':
        if count!=16:raise ValueError('Granite edge geometry changed')
        p=np.concatenate(kerbs())
        color=np.broadcast_to(np.uint8(GRANITE),p.shape)
        normals=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        normals=np.int8(normals/np.linalg.norm(normals,axis=1)[:,None]*127)
        yield p,color,np.zeros(len(p),'u1'),normals[:,[0,2,1]],None
    if tag in BENCHES and count!=1316+(474 if tag=='life' else 0):
        raise ValueError('Expected one complete bench '+tag)
