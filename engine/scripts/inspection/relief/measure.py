# SPDX-License-Identifier: MIT
"""Compare measured source edges, signed WSP and a display-only trial."""
from collections import Counter
from math import ceil, hypot
import csv

import numpy as np

from .repair import LIMIT, cross, edges, gap, key


def point(row,i):
    return round(float(row[f'x{i}'])*1000),round(float(row[f'z{i}'])*1000)


def edge(row):
    return tuple(sorted((point(row,1),point(row,2))))


def measured(row,faces):
    a,b = [faces[f"{row['frame'+s]}/{row['face'+s]}"] for s in ('A','B')]
    for face,side in ((a,'A'),(b,'B')):
        if f'#{face.ink:06x}'!=row['color']:
            raise ValueError('Material drift at '+face.ref)
        for i in (1,2):
            if abs(face.y(point(row,i))-float(row[f'y{i}{side}']))>5.1e-6:
                raise ValueError('Endpoint drift at '+face.ref)
    if abs(gap(edge(row),(a,b))-float(row['gap']))>5.1e-6:
        raise ValueError('Incorrect pair gap at '+a.ref)
    return a,b


def inspect(path,source,web,game,window):
    with path.open(encoding='utf8',newline='') as f:
        rows = list(csv.DictReader(f))
    x,z,r = window
    indexes = [dict((f.ref,f) for f in layer) for layer in (source,web,game)]
    tables = {}
    stages = ['detailed','web','game']
    for step,index in zip(stages,indexes):
        table = {}
        for row in rows:
            if row['stage']!=step or row['type']!='lawn':
                continue
            if hypot(float(row['east'])-x,float(row['south'])-z)>r:
                continue
            e = edge(row)
            if e in table:
                raise ValueError('Ambiguous pair '+str(e))
            table[e] = measured(row,index)
        tables[step] = table
    pairs,_ = edges(source)
    selected = {e:pair for e,pair in pairs.items() if
                hypot((e[0][0]+e[1][0])*.0005-x,(e[0][1]+e[1][1])*.0005-z)<=r and
                round(gap(e,pair),5)>LIMIT}
    if not selected:
        raise ValueError('No supported clipped lawn seam in this window')
    for step,table in tables.items():
        for e in selected:
            if e not in table:
                raise ValueError('Missing witness at '+step+': '+str(e))
    if any(edge(row) in selected for row in rows
           if row['stage'] in ('elevated','split') and row['type']=='lawn'):
        raise ValueError('The discontinuity predates the relief insert')
    return selected,tables,rows


def edge_changes(selected,tables,new,trial):
    result = []
    delivered = {f.ref:f for f in trial}
    pairs,_ = edges(new)
    for e in sorted(selected):
        length = hypot(e[0][0]-e[1][0],e[0][1]-e[1][1])*.001
        game = tables['game'][e]
        result.append(dict(
            xz_mm=e,length=round(length,6),
            detailed=[f.ref for f in selected[e]],web=[f.ref for f in tables['web'][e]],
            game=[f.ref for f in game],
            sourceBefore=round(gap(e,selected[e]),6),sourceTrial=round(gap(e,pairs[e]),6),
            gameBefore=round(gap(e,game),6),gameTrial=round(gap(e,[delivered[f.ref] for f in game]),6)))
    return result


def at(f,x,z):
    a,b,c = [(v[0],v[2]) for v in f.v]
    area = cross(a,b,c)
    if abs(area) < 1.e-9:
        return None
    u,v = cross((x,z),b,c)/area,cross(a,(x,z),c)/area
    if min(u,v,1-u-v)<-1.e-7:
        return None
    return float(u*f.v[0][1]+v*f.v[1][1]+(1-u-v)*f.v[2][1])


def witness(game,trial,xyz,grid):
    x,y,z = xyz
    hits = [(a,b) for a,b in zip(game,trial) if a.kind==4 and at(a,x,z) is not None]
    if len(hits)!=1:
        raise ValueError(f'Expected one visible lawn layer, found {len(hits)}')
    a,b = hits[0]
    before,after = at(a,x,z),at(b,x,z)
    return dict(actor=xyz,face=a.ref,grid=grid.sample(x,z),before=before,trial=after,
                beforeMinusFoot=before-y,trialMinusFoot=after-y)


def distribution(values):
    if not values:
        return dict(count=0)
    return dict(count=len(values),median=float(np.median(values)),
                p95=float(np.quantile(values,.95)),maximum=float(np.max(values)))


def samples(before,after,grid,cohort=None):
    """Fixed 10 cm XZ lattice inside the changed WSP triangles. Do not
    count coincident points twice or mistake these for simulated steps."""
    impacts = {}
    for a,b in zip(before,after,strict=True):
        if (cohort is None and a is b) or (cohort is not None and a.ref not in cohort):
            continue
        xs,_,zs = zip(*a.v)
        for i in range(ceil(min(xs)*10),int(np.floor(max(xs)*10))+1):
            for j in range(ceil(min(zs)*10),int(np.floor(max(zs)*10))+1):
                x,z = i*.1,j*.1
                old = at(a,x,z)
                if old is None:
                    continue
                h = grid.sample(x,z)
                if h is not None:
                    impacts[i,j] = tuple(map(max,impacts.get((i,j),(0.,0.)),
                                               (abs(old-h),abs(at(b,x,z)-h))))
    values = list(impacts.values())
    if not values:
        raise ValueError('No supported samples')
    def worst(metric):
        i,j=max(impacts,key=lambda k:metric(*impacts[k]))
        a,b=impacts[i,j]
        return dict(xz=[i/10,j/10],before=a,trial=b)
    return dict(step=.1,before=distribution([a for a,b in values]),trial=distribution([b for a,b in values]),
                beforeOver25cm=sum(a>.25 for a,_ in values),trialOver25cm=sum(b>.25 for _,b in values),
                highest=worst(lambda a,b:b),increaseAt=worst(lambda a,b:b-a),
                improved=sum(b<a-.001 for a,b in values),worsened=sum(b>a+.001 for a,b in values),
                worstIncrease=max(b-a for a,b in values),worstDecrease=max(a-b for a,b in values))


def checks(source,after,game,trial):
    """No protected mutation or accidental new cracks from the copy."""
    for before,new in ((source,after),(game,trial)):
        owners=Counter()
        for f,g in zip(before,new,strict=True):
            if f is g:
                continue
            if f.kind!=4 or f.role not in ('legacy','rim','game') or f.keys!=g.keys or f.ref!=g.ref:
                raise ValueError('Changed protected geometry '+f.ref)
            for a,b in zip(f.v,g.v):
                if a[1]!=b[1]:
                    owners[key(a)]+=1
        # Verify all pairable lawn edges, including the rim's inner edges.
        _,table=edges(before)
        by_ref={g.ref:g for g in new}
        for e,uses in table.items():
            if len(uses)!=2 or not any(p in owners for p in e):
                continue
            a,b = [pair[0] for pair in uses]
            A,B = by_ref[a.ref],by_ref[b.ref]
            if any(abs(A.y(k)-B.y(k))>abs(a.y(k)-b.y(k))+.00101 for k in e):
                raise ValueError('New or enlarged discontinuity '+str(e))
    changed=[(a,b) for a,b in zip(source,after) if a is not b]
    return dict(changedFaces=len(changed),changedCorners=sum(p!=q for a,b in changed for p,q in zip(a.v,b.v)),
                roles=dict(Counter(f.role for f in source)),
                beforeDegrees=distribution([a.slope() for a,b in changed]),
                trialDegrees=distribution([b.slope() for a,b in changed]))
