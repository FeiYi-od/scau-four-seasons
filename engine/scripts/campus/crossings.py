# SPDX-License-Identifier: MIT
"""Source-limited continuity repairs. Both lines are tagged bridge=yes.
Width and profile come from the pinned model, not a field measurement."""
from common import *

def spans():
    # Use just the crossings where the rasterized terrain water cuts *both*
    # the OSM centre and the visible primary asphalt for more than 2 m.
    for r in load('base')['roads']:
        if r['id'] not in [694564812,896046315]: continue
        assert r['tags']['bridge']=='yes' and len(r['xy'])==2
        (x,y),(u,v)=r['xy']
        dx,dz=u-x,y-v
        length=math.hypot(dx,dz)
        width=r['width_m']
        side=np.array([-dz,dx])*width/(2*length)
        ends=np.linspace([x,-y],[u,-v],math.ceil(length/.7)+1)
        edges=[]
        for sign in (-1,1):
            xs,zs=(ends+side*sign).T
            edges.append(np.stack([xs,sample(xs,zs),zs],axis=1))
        a,b=np.round(np.stack(edges)*1000)/1000
        yield dict(id=str(r['id']),width=width,sides=[a.tolist(),b.tolist()])
def rails():
    faces=[]
    for r in spans():
        for side in r['sides']:
            p=np.array(side)
            up=[0,1.055,0]
            # A narrow continuous parapet from deck to handrail, rather
            # than a full-width invisible barrier at the water's edge.
            faces.extend([np.stack([p[:-1],p[1:],p[1:]+up],1),np.stack([p[1:]+up,p[:-1]+up,p[:-1]],1)])
    return np.concatenate(faces)
