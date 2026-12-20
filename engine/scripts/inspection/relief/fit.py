# SPDX-License-Identifier: MIT
"""Second, advisory trial: preserve measured contact as well as source ownership.

The support field is a check, never permission to join unrelated surfaces.
All proposals still require matching removed parents on confirmed fragments.
"""
from dataclasses import replace
from math import ceil, floor, hypot

from .repair import candidates,cross,gap

CONTACT = .25      # Existing inspection threshold, in metres.
MAX_ANGLE = 55.    # Trial quality budget, not a gameplay rule.
RESERVE = 3.       # Leave angular headroom for WSP adjustment on steep fans.


def fitted(faces,cuts,selected,protected,grid):
    moves,declined,fan = candidates(faces,cuts,selected,protected)
    bounds = {}
    for p,m in list(moves.items()):
        h = grid.sample(p[0]/1000,p[1]/1000)
        low,high = sorted([m['before'],m['after']])
        if h is None or low>h+CONTACT or high<h-CONTACT:
            declined[p]='no-contact-overlap'
            del moves[p]
            continue
        lo,hi=max(low,h-CONTACT),min(high,h+CONTACT)
        bounds[p] = lo,hi,h
        m['carrierHeight']=m['after']
        m['support']=h
        # Prefer the original paved shoulder where supported. If it misses
        # the inspection budget, use the measured grid rather than moving
        # the shared vertex to an arbitrary tolerance boundary.
        if not lo<=m['after']<=hi:
            m['after']=min(hi,max(lo,h))
    incident = [f for f in faces if any(k in moves for k in f.keys)]
    while moves:
        heights = {p:m['after'] for p,m in moves.items()}
        invalid = [(f.moved(heights).slope()-max(MAX_ANGLE,f.slope()+RESERVE),f.ref,f)
                   for f in incident]
        over,_,worst = max(invalid)
        if over<=0:
            break
        alternatives = []
        for p in worst.keys:
            if p not in moves:
                continue
            lo,hi,h = bounds[p]
            # At most 501 mm samples because the support bracket is bounded.
            # A replacement is legal only for the *whole* incident fan.
            for mm in sorted(range(ceil(lo*1000),floor(hi*1000)+1),key=lambda n:abs(n*.001-h)):
                test = heights | {p:mm*.001}
                if all(f.moved(test).slope()<=max(MAX_ANGLE-RESERVE,f.slope()) for f in fan[p]):
                    alternatives.append((abs(mm*.001-h),p,mm*.001))
                    break
        if alternatives:
            _,p,y=min(alternatives)
            moves[p]['after']=y
            moves[p]['angleLimited']=True
        else:
            p=min((k for k in worst.keys if k in moves),
                  key=lambda k:(worst.moved({j:y for j,y in heights.items() if j!=k}).slope(),k))
            del moves[p]
            declined[p]='no-safe-slope'
    heights = {k:m['after'] for k,m in moves.items()}
    trial = [f.moved(heights) if any(k in heights and f.y(k)!=heights[k] for k in f.keys) else f
             for f in faces]
    return trial,moves,declined


def split(f,edge,y=None):
    """Bisect in the original winding; the unaltered version remains planar."""
    k=f.keys
    i=next(i for i in range(3) if set((k[i],k[(i+1)%3]))==set(edge))
    a,b,c = f.v[i],f.v[(i+1)%3],f.v[(i+2)%3]
    p = tuple((u+v)*.5 for u,v in zip(a,b))
    if y is not None:
        p=p[0],y,p[2]
    children=(replace(f,v=(a,p,c)),replace(f,v=(p,b,c)))
    if any(cross(*child.keys)*cross(*k)<=0 for child in children):
        raise ValueError('Invalid projected winding')
    return children


def subdivide(before,trial,pairs,grid):
    """Fit shared support knots along long segments. Split both sides or
    neither; never leave an exposed T-junction. Parent addresses are retained
    on both children. Return parallel arrays for a matched-view comparison."""
    before,trial = list(before),list(trial)
    inserts=[]
    for e,pair in sorted(pairs.items(),key=lambda item:(-gap(*item),item[0])):
        if hypot(e[0][0]-e[1][0],e[0][1]-e[1][1])*.001<=grid.step:
            continue
        x,z=[(a+b)*.0005 for a,b in zip(*e)]
        sample=grid.sample(x,z)
        if sample is None:
            continue
        parent={f.ref for f in pair}
        idx=[i for i,f in enumerate(trial) if f.ref in parent and all(k in f.keys for k in e)]
        if len(idx)!=2 or gap(e,[trial[i] for i in idx])>.00101:
            continue
        def mean_y(f):
            return (f.y(e[0])+f.y(e[1]))*.5
        low,high=sorted(map(mean_y,pair))
        target=min(high,max(low,sample))
        baseline=sum(mean_y(trial[i]) for i in idx)*.5
        if abs(baseline-sample)-abs(target-sample)<.03 or abs(target-sample)>CONTACT:
            continue
        options={i:split(trial[i],e,target) for i in idx}
        if any(c.slope()>max(MAX_ANGLE,trial[i].slope()) for i in idx for c in options[i]):
            continue
        for i in reversed(idx):
            before[i:i+1]=split(before[i],e)
            trial[i:i+1]=options[i]
        inserts.append(dict(edge=e,xz=[x,z],height=target,support=sample,linear=baseline,
                            parents=sorted(parent)))
    return before,trial,inserts
