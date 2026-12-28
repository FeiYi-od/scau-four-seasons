# SPDX-License-Identifier: GPL-3.0-only
"""Registration of the exterior apron and threshold on LS-017's present grade.
Coordinates are post-node glTF world metres. Never deform the building itself.
Only the two courtyard slabs are subdivided, with every parent index retained.
"""
import numpy as np
UP=.260
MID=-.790
LOW=-1.270
FIRST=.45
U0=14.74125
U1=15.86875
DELTA=MID+1.8
LAND=LOW+2.4
# The source is a self-contained local Y-up glTF. fit_run validates its hash.

def rise(h):
    h=np.asarray(h)
    # Keep each tread's support, fascia and anti-slip return together. Panels
    # below the lower plaza and all original basement corners stay buried.
    return np.interp(h,[-2.60,-2.45,-2.4,-1.8,0,.45,.456],[-2.60,LOW-.05,LOW,MID,UP,FIRST,FIRST+.006])

def court(x,z):
    return np.minimum(np.minimum(.358,.079+.033*(x+20.11)),.065+.055*(z+16.07))

def split_plane(polys,plane):
    out=[]
    for pts,i in polys:
        heights=pts@plane[:3]+plane[3]
        if heights.min()>=-1e-9 or heights.max()<=1e-9:
            out.append((pts,i));continue
        for sign in [-1,1]:
            cut=[]
            for j,p in enumerate(pts):
                d,e=heights[j-1],heights[j]
                if (d < -1e-9 and e>1e-9) or (d>1e-9 and e<-1e-9):
                    cut.append(pts[j-1]+(p-pts[j-1])*d/(d-e))
                if sign*e>=-1e-9:cut.append(p)
            if len(cut)>=3:out.append((np.asarray(cut),i))
    return out

def seat_court(t):
    # A low west entrance at z≈−4, a rising slab over the DTM crown near
    # (−4,−7), then a fall to the actual three north porch steps at z=−16.
    # Piecewise planar envelope; the same planes cut paving and footing.
    rows=[(v,i) for i,v in enumerate(t)]
    a=np.array([.033,0,0,.079+.033*20.11])
    b=np.array([0,0,.055,.065+.055*16.07])
    c=np.array([0,0,0,.358])
    for plane in (a-b,a-c,b-c):
        rows=split_plane(rows,plane)
    triangles=[];source=[]
    for polygon,i in rows:
        p=polygon.copy()
        p[:,1]+=court(p[:,0],p[:,2])*np.minimum(1,(p[:,1]+2.6)/2.46)
        for j in range(2,len(p)):
            tri=p[[0,j-1,j]]
            if np.linalg.norm(np.cross(tri[1]-tri[0],tri[2]-tri[0]))>1e-10:
                triangles.append(tri);source.append(i)
    a=np.asarray(triangles,float);ix=np.asarray(source,np.int64)
    assert len(np.unique(ix))==len(t)
    return a,ix

def east(x,z):
    return .116-.074*(z-14)-.063*(x-21.60)

def repair_with_source(node,primitive,triangles):
    t=np.asarray(triangles,np.float64)
    src=np.arange(len(t),dtype=np.int64)
    if primitive!=0:return t,src
    if node in (5,7):return seat_court(t)
    if node not in (3,4,6,34,35,36,37,38,39,40,41,42,43,44,45,46,47,49,50,51,52,53,100):
        return t,src
    t=t.copy()
    x,y,z=t.transpose((2,0,1))
    if node in (3,4,6):
        # Leave the retaining bed below the paving; keep the four verified
        # planters, soil and masonry caps rigid above it.
        y[y>.1]+=.225
    elif node in (34,35,39):
        threshold=(z<20)
        # Seat only the outermost end of the threshold to close the east
        # granite return against the ground crest; clear of the handrail.
        x[threshold&(abs(x-19.15)<1e-5)]=19.60
        y[:]=rise(y)
    elif node in (36,37,38):
        # Existing hedge / cheek follows the drainage line, without scaling
        # its thickness or trunk. The single low stair foundation remains.
        old=y.copy()
        low=z>=32
        y[low]=rise(old[low])
        walk=~low&(old>-2.59)
        frac=np.clip((z[walk]-25.5)/3.84,0,1)
        y[walk]=old[walk]+UP+(DELTA-UP)*frac
    elif node in (40,41,42,43):
        y+=DELTA
    elif node in (44,45):
        # The upper apron, intermediate platform and the east side path
        # are distinct connected components inside one signed primitive.
        # Distance to x=21.60 alone would also include two upper plaza sides.
        side=(t[:,:,0].min(axis=1)>21.59995)&(t[:,:,1].max(axis=1)<-.24999)
        side&=(node==44)
        assert side.sum()==(108 if node==44 else 0)
        active=y> -2.58
        regular=active&~side[:,None]
        y[regular]+=np.where(z[regular]>28,DELTA,UP)
        on=active&side[:,None]
        y[on]+=east(x[on],z[on])+.25
    elif node==46:
        # Ball bollards remain round, based on their actual centres.
        y+=east(np.where(x<24,22.65,25.45),19.80)+.25
    elif node==47:
        y+=UP
    elif node in (49,50,51,52,53,100):
        # Monolith, red lettering, rockery and curb share a single translation.
        y[y> -2.585]+=LAND
    return t,src

def repair(node,primitive,triangles):
    return repair_with_source(node,primitive,triangles)[0]

def extra():
    # Short granite threshold from the retained four lower steps towards
    # the existing way 860508651. Each row controls the lateral fall at
    # the west shoulder and the old measured steps under the east margin.
    xs=[10.2,11.35,13.35,14.75,16.90,19.,20.38]
    bank=[
        (34.34,[-1.170,-1.19,-1.26,-1.27,-1.27,-1.27,-1.27]),
        (34.93,[-1.158,-1.191,-1.30,-1.36,-1.37,-1.37,-1.37]),
        (36.70,[-1.29,-1.34,-1.45,-1.59,-1.70,-1.666,-1.69])]
    profiles=[[[x,h,z] for x,h in zip(xs,row)] for z,row in bank]
    slab=[];skirt=[]
    def side(a,b,dir):
        c,d=[b[0],-2.1,b[2]],[a[0],-2.1,a[2]]
        for t in ([a,b,c],[a,c,d]):
            n=np.cross(np.subtract(t[1],t[0]),np.subtract(t[2],t[0]))
            skirt.append(t if np.dot(n,dir)>0 else t[::-1])
    for row,nextrow in zip(profiles,profiles[1:]):
        for j in range(len(xs)-1):
            a,b,c,d=row[j],nextrow[j],nextrow[j+1],row[j+1]
            slab.extend([[a,b,d],[d,b,c]])
        for j,n in ((0,[-1,0,0]),(-1,[1,0,0])):
            start=np.array(row[j])
            if row is profiles[0]:
                # The ramp starts just inside the old riser, to keep the
                # projection sealed after rounding contacts to centimetres.
                start+=(np.array(nextrow[j])-start)*((np.float32(34.36)-start[2])/(nextrow[j][2]-start[2]))
            side(start.tolist(),nextrow[j],n)
    for j in range(len(xs)-1):
        side(profiles[-1][j],profiles[-1][j+1],[0,0,1])
    # No extra wall along z=34.36: the old 34.0 riser already closes it.
    return [('history-landing',5,'walk',np.asarray(slab,float)),
            ('history-return',7,'wall',np.asarray(skirt,float))]
