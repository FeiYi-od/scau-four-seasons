# SPDX-License-Identifier: MIT
"""Constrained trial for clipped lawn fragments. Distances and heights in m.

Coordinates select candidates but never establish ownership. Each changed
corner needs an intact retained neighbour and a removed parent triangle from
the two replays of the same input, before and after the road adjustment.
"""
from collections import defaultdict
from dataclasses import dataclass, replace
from math import atan, degrees, hypot

Point = tuple[float, float, float]
Key = tuple[int, int]
Edge = tuple[Key, Key]
# RL44 rounds XZ to 5 mm, so a clipped child may be sqrt(2)*2.5 mm off.
CLIP_EPS = .00354
LIMIT = .03


def key(p: Point) -> Key:
    return round(p[0]*1000), round(p[2]*1000)


def cross(a, b, p):
    return (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])


def contains(xz, p, eps):
    turn = cross(*xz)
    if abs(turn) < 1e-8:
        return False
    return all((1 if turn > 0 else -1)*cross(a,b,p) >= -eps*hypot(a[0]-b[0],a[1]-b[1])
               for a,b in zip(xz, xz[1:]+xz[:1]))


@dataclass(frozen=True)
class Face:
    frame: str
    face: int
    v: tuple[Point, Point, Point]
    ink: int
    kind: int
    role: str
    step: float

    @property
    def ref(self):
        return f'{self.frame}/{self.face}'

    @property
    def keys(self):
        return tuple(key(p) for p in self.v)

    def y(self, xy):
        return self.v[self.keys.index(xy)][1]

    def moved(self, heights):
        return replace(self, v=tuple((x, heights.get(key(p),y), z)
                                     for p in self.v for x,y,z in (p,)))

    def slope(self):
        a,b,c = self.v
        x,y,z = (b[j]-a[j] for j in range(3))
        u,v,w = (c[j]-a[j] for j in range(3))
        scale = abs(x*w-u*z)
        if scale < 1e-10:
            return 90.
        return degrees(atan(hypot(y*w-v*z, x*v-u*y)/scale))


def edges(faces):
    """Return opposite-side lawn pairs; retain incidence counts for vetoes."""
    table = defaultdict(list)
    for f in faces:
        if f.kind != 4:
            continue
        k = f.keys
        if not cross(*k):
            continue
        for i,third in enumerate(k):
            a,b = sorted((k[i-2], k[i-1]))
            table[(a,b)].append((f,cross(a,b,third)))
    pairs = {}
    for e,uses in table.items():
        if len(uses) != 2:
            continue
        (a,u),(b,v) = uses
        if u*v < 0 and a.ink == b.ink and {a.role,b.role} == {'legacy','rim'}:
            pairs[e] = (a,b) if a.role == 'legacy' else (b,a)
    return pairs, table


def gap(edge, pair):
    a,b = pair
    return max(abs(a.y(k)-b.y(k)) for k in edge)


def owner_candidates(cuts):
    by_corner = defaultdict(list)
    for row in cuts:
        for p in row['vertices']:
            by_corner[key((p['east'],None,p['south']))].append((row,p))
    return by_corner


def covers(cut, child):
    parent = [(p['east'],p['south']) for p in cut['vertices']]
    return all(contains(parent,(x,z),CLIP_EPS) for x,_,z in child.v)


def propose(point, fan, removed, table):
    if not removed:
        return 'no-cut-owner'
    if any(f.kind!=4 or f.ink!=fan[0].ink or f.role not in ('legacy','rim') for f in fan):
        return 'protected-or-mixed'
    if any(c['kind']!=4 or c['ink']!=fan[0].ink for c,_ in removed):
        return 'other-removed-layer'
    if any(p['tile'] is not None for _,p in removed):
        return 'true-grid-anchor'
    if any(len(table[tuple(sorted((point,p)))])!=2 for f in fan for p in f.keys if p!=point):
        return 'open-or-nonmanifold-fan'
    carriers = [f for f in fan if f.role=='legacy']
    fragments = [f for f in fan if f.role=='rim']
    target = carriers[0].y(point)
    if any(abs(f.y(point)-target)>1e-7 for f in carriers):
        return 'multi-level-coarse'
    before = fragments[0].y(point)
    if any(abs(f.y(point)-before)>1e-7 for f in fragments):
        return 'multi-level-rim'
    if any(abs(p['elevated']-target) > 1e-7 for _,p in removed):
        return 'unmatched-carrier'
    tolerance = max(f.step for f in carriers)*.5001 + 2e-6
    if any(abs(p['baked']-before)>.000501 or abs(p['soil']-target)>tolerance for _,p in removed):
        return 'not-explained-by-road-fit'
    if any(abs(p['base']+p['rise']-p['baked'])>tolerance for _,p in removed):
        return 'other-elevation-rule'
    parents = {}
    for f in fragments:
        candidates = [c for c,_ in removed if covers(c,f)]
        if len(candidates)!=1:
            return 'ambiguous-cut-owner'
        c = candidates[0]
        parents[f.ref] = f"{c['frame']}/{c['face']}"
    return dict(key=point, before=before, after=target, carrier=[f.ref for f in carriers],
                parents=parents, replay=removed[0][1])


def candidates(faces, cuts, selected, protected=()):
    pairs, table = edges(faces)
    targets = [e for e in selected if e in pairs and gap(e,pairs[e]) > LIMIT]
    fan = defaultdict(list)
    for f in faces:
        for k in f.keys:
            fan[k].append(f)
    proposed, rejected = {}, {}
    original = owner_candidates(cuts)
    for point in sorted({p for e in targets for p in e}):
        if all(abs(a.y(point)-b.y(point))<=.001 for e,(a,b) in pairs.items() if point in e):
            rejected[point] = 'already-within-mm'
            continue
        candidate = ('protected-contact' if point in protected else
                     propose(point,fan[point],original.get(point),table))
        if isinstance(candidate,str):
            rejected[point] = candidate
        else:
            proposed[point] = candidate
    return proposed,rejected,fan


def plan(faces, cuts, selected, protected=()):
    """Return a copy; a rejected point never moves in any incident triangle."""
    proposed,rejected,_ = candidates(faces,cuts,selected,protected)
    # Never turn a shoulder into a near-vertical wall. Recheck the neighbours
    # of a rejected vertex because partial moves change the slope of a fan.
    incident = [f for f in faces if f.role=='rim' and any(k in proposed for k in f.keys)]
    while proposed:
        heights = {p:x['after'] for p,x in proposed.items()}
        unsafe = []
        for f in incident:
            old,new = f.slope(),f.moved(heights).slope()
            if new > max(55.,old+3.):
                unsafe.append((new-max(55.,old+3.),f.ref,f))
        if not unsafe:
            break
        # If one change destabilises two triangles, removing all of their
        # other proposals would also discard valid neighbouring repairs.
        _,_,worst = max(unsafe)
        k = min((p for p in worst.keys if p in heights),
                key=lambda p:(worst.moved({i:h for i,h in heights.items() if i!=p}).slope(),p))
        rejected[k] = 'steepened-cliff'
        del proposed[k]
    heights = {p:x['after'] for p,x in proposed.items()}
    after = [f.moved(heights) if f.role=='rim' and any(k in heights for k in f.keys) else f
             for f in faces]
    return after, proposed, rejected
