# SPDX-License-Identifier: GPL-3.0-only
"""Bound triangle clearance over the *entire* overlapping area."""
from collections import defaultdict
from math import floor


def tiles(tri):
    xs, _, zs = zip(*tri)
    for x in range(floor(min(xs)),floor(max(xs))+1):
        for z in range(floor(min(zs)),floor(max(zs))+1):
            yield x,z


def plane(tri):
    (x,y,z),(a,b,c),(d,e,f) = tri
    u,v,w = a-x,b-y,c-z
    r,t,s = d-x,e-y,f-z
    det = u*s-w*r
    return x,y,z,(v*s-w*t)/det,(u*t-v*r)/det


def gap(top, soil):
    # Clip paving against the three edges of the clockwise (XZ) WSP
    # triangle. Height difference is affine, so an extremum lies at
    # a resulting vertex, not necessarily at one of the six input corners.
    poly = top
    for i in range(3):
        x,_,z = soil[i-1]
        a,_,b = soil[i]
        dx,dz = a-x,b-z
        out = []
        prev = poly[-1]
        h = dz*(prev[0]-x)-dx*(prev[2]-z)
        for q in poly:
            g = dz*(q[0]-x)-dx*(q[2]-z)
            if (g>=0)!=(h>=0):
                t = h/(h-g)
                out.append(tuple(u+t*(v-u) for u,v in zip(prev,q)))
            if g>=0:
                out.append(q)
            prev,h = q,g
        if len(out)<3:
            return
        poly = out
    x,y,z,a,b = plane(soil)
    return min(h-y-(u-x)*a-(v-z)*b for u,h,v in poly)


def resolve(points, faces, ground, margin=.016):
    index = defaultdict(list)
    for row in ground:
        if row[0] not in (0,4,7):
            continue
        tri = [row[k:k+3] for k in [4,7,10]]
        for cell in tiles(tri):
            index[cell].append(tri)
    before, after, raises = 999,999,{}
    for pass_no in (0,1):
        for face in faces:
            top = [points[j] for j in face]
            tested = set()
            for cell in tiles(top):
                for other in index[cell]:
                    if id(other) in tested:
                        continue
                    tested.add(id(other))
                    delta = gap(top,other)
                    if delta is None:
                        continue
                    if pass_no:
                        after = min(after,delta)
                    else:
                        before = min(before,delta)
                        if delta<margin:
                            for j in face:
                                raises[j] = max(raises.get(j,0.), margin-delta)
        if not pass_no:
            for j,change in raises.items():
                points[j][1] += change
    high = max(raises.values(),default=0.)
    print('WSP / paving',len(faces),'minimum clearance',before,'->',after,
          'changed corners',len(raises),'largest correction',high)
    assert margin-1e-6<=after<.06 and high<.045
    return raises
