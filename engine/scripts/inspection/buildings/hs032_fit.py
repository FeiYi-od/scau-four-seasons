# SPDX-License-Identifier: GPL-3.0-only
"""HS-032 local Y-up. Keep the photographed three + seven upper steps;
finish the missing descent onto way 875393847. Do not flatten the land."""
import numpy as np

AXIS = .385
Z0 = float(np.float32(16.400))
Z1 = 21.44
SHOULDER = float(np.float32(16.605))
CAP = float(np.float32(16.665))
OLD_Y = 6.00 - 9.031   # Current original way at x −756 / −755, z −233.
LAND = OLD_Y + .028     # A positive reveal above the old way, not a coplanar tile.
JOIN = 22.00
N = 12
RISE = (-.96 - OLD_Y)/(N+1)
BASE = -3.32
UP = (0,1,0)
def repair(node,primitive,triangles):
    t=np.asarray(triangles,dtype=np.float64)
    if node!=3 or primitive not in (2,3,6):
        return t
    t=t.copy()
    if primitive in (2,3):
        # Extend the hanging lip at the low end of the concrete blocks only.
        # The sample valley reaches −2.44 m under this plinth. A corner-only
        # drape on its 11.2 m wide riser would leave the centre open.
        mask=(abs(t[:,:,1]+1.45)<2e-6)&(t[:,:,2]>8.4)
        if not np.any(mask):raise ValueError('HS-032 plinth source')
        t[:,:,1][mask]=-2.83
    else:
        # Same 4mm positive reveal as the source red centre strip. No change
        # to the actual load-bearing treads, pillars, cheek or retaining cap.
        low=t.min(1); high=t.max(1)
        strips=(low[:,2]>13.8)&(high[:,0]<=5.9851)&(low[:,0]>=-5.2151)
        if strips.sum()!=84:raise ValueError('HS-032 nosing set')
        sub=t[strips].copy()
        for k in range(7):
            vertex=abs(sub[:,:,1]+.16*k)<2e-6
            if np.sum(vertex)!=18:raise ValueError('HS-032 tread source')
            sub[:,:,1][vertex]+=.004
        t[strips]=sub
    return t

def repair_with_source(node,primitive,triangles):
    return repair(node,primitive,triangles),np.arange(len(triangles),dtype=np.int64)

def half(z):
    return 5.60-4.55*np.clip((z-CAP)/(Z1-CAP),0.,1.)

def tread(i):
    return -.96-(i+1)*RISE

def quad(dst,a,b,c,d,want):
    for t in [[a,b,c],[a,c,d]]:
        n=np.cross(np.subtract(t[1],t[0]),np.subtract(t[2],t[0]))
        if np.linalg.norm(n)<1e-10:continue
        s=np.dot(n,want)
        if abs(s)<1e-10:raise ValueError('invalid support orientation')
        dst.append(t if s>0 else t[::-1])

def extra():
    stairs=[]; cheeks=[]; caps=[]
    def top(z,h,side):
        return [AXIS+side*half(z),h,z]
    # The original last riser closes z0. Do not place a second wall over it.
    edges=[Z0]+[16.4+.42*i for i in range(1,N+1)]
    for i in range(N+1):
        a=edges[i]
        b=edges[i+1] if i<N else JOIN
        h=tread(i) if i<N else LAND
        cuts=[a,CAP,b] if i==0 else [a,b]
        for u,v in zip(cuts,cuts[1:]):
            quad(stairs,top(u,h,-1),top(u,h,1),top(v,h,1),top(v,h,-1),UP)
        next_y=(tread(i+1) if i<N-1 else LAND if i<N else BASE)
        quad(stairs,top(b,h,-1),top(b,h,1),top(b,next_y,1),top(b,next_y,-1),(0,0,1))
    # All vertical surfaces visible below a tread are closed by tapered
    # retained-earth cheeks. Suppress shared cap/bottom and internal faces.
    for side in (-1,1):
        def local(z,y,x):return [AXIS+side*x,y,z]
        def width(z):return .85-.64*np.clip((z-CAP)/(Z1-CAP),0.,1.)
        def high(z):return -.55+(tread(N-1)+.25+.55)*np.clip((z-CAP)/(Z1-CAP),0.,1.)
        def coping(z,x,lower):
            return local(z,high(z)-(.16 if lower else 0),half(z)+(width(z) if x else 0))
        def bottom(z,x):return local(z,BASE,half(z)+(width(z) if x else 0))
        outward=(side,0,0)
        # The old parapet overhangs its wall by 60mm. Start the masonry
        # against the former, the parapet at the actual end of the old cap.
        a,b=SHOULDER,CAP
        quad(cheeks,bottom(a,1),bottom(b,1),coping(b,1,True),coping(a,1,True),outward)
        quad(cheeks,top(a,tread(0),side),top(b,tread(0),side),coping(b,0,True),coping(a,0,True),(-side,0,0))
        for i in range(N):
            a=max(CAP,edges[i]);b=edges[i+1]
            quad(cheeks,bottom(a,1),bottom(b,1),coping(b,1,True),coping(a,1,True),outward)
            quad(cheeks,top(a,tread(i),side),top(b,tread(i),side),coping(b,0,True),coping(a,0,True),(-side,0,0))
            quad(caps,coping(a,0,False),coping(b,0,False),coping(b,1,False),coping(a,1,False),UP)
            for k in (0,1):
                quad(caps,coping(a,k,False),coping(b,k,False),coping(b,k,True),coping(a,k,True),(side if k else -side,0,0))
        # The end fascia of each shoulder terminates at the small landing.
        quad(cheeks,bottom(Z1,0),bottom(Z1,1),coping(Z1,1,True),coping(Z1,0,True),(0,0,1))
        quad(caps,coping(Z1,0,True),coping(Z1,1,True),coping(Z1,1,False),coping(Z1,0,False),(0,0,1))
        quad(stairs,top(Z1,BASE,side),top(JOIN,BASE,side),top(JOIN,LAND,side),top(Z1,LAND,side),outward)
    return [('music-run',19,'steps',np.asarray(stairs,float)),
            ('music-return',20,'wall',np.asarray(cheeks,float)),
            ('music-coping',22,'rail',np.asarray(caps,float))]
