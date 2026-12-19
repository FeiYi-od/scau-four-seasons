# SPDX-License-Identifier: MIT
"""Huashan residence exteriors. Local metres, X east, Y north, Z above datum.

Building footprints © OpenStreetMap contributors (ODbL). The game supplies
ground, roof and landing levels and keeps its original collision triangles.
The user video at 14–16 s shows the peach wings and square stair heads,
18–22 s the curved lake galleries and 26–28 s the paired high corridors.
Bay counts, flat colours and equipment on hidden faces are approximations.
"""
from __future__ import annotations

from collections import defaultdict
from itertools import pairwise
from math import atan2, cos, dist, hypot, pi, sin

# First number in each outline. The 12/13 courtyard is an existing interior.
BLOCKS = {
    1: 694564807, 2: 694564808, 3: 694564809,
    4: 693341427, 5: 693341426, 6: 693341425, 7: 693341424,
    8: 614119148, 10: 614119150, 14: 317145478, 17: 584464449,
    19: 614119145, 20: 693341417, 21: 693341418, 22: 693341419,
    23: 693341420, 24: 693341421,
}
IDS = list(BLOCKS.values())

PORCELAIN = '#f5f1e7'
IVORY = '#e9e2d7'
CONCRETE = '#b0aaa0'
SHADE = '#75665f'
IRON = '#5f6666'
RECESS = '#473d3b'
GLASS = ('#394c56', '#526770', '#34505b', '#69818a', '#445960')
BRICK = '#af6356'
ROSE = '#ce9083'
SALMON = '#d88970'
RUST = '#b96750'
TILE = '#e1d6c8'
SLATE = '#626f76'
FLOOR = 3.15


def _quad(m, color, a, b, c, d):
    m.mesh([a, b, c, d], [(0, 1, 2, 3)], color)


def _up(p, z):
    return (p[0], p[1], z)


def _line(m, a, b, z, h, color):
    _quad(m, color, _up(a, z), _up(b, z), _up(b, z+h), _up(a, z+h))


def _cross(a, b, c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])


def _roof(ring):
    """Ear clipping keeps the two narrow links and the gaps between wings."""
    ids = list(range(len(ring)))
    faces = []
    while len(ids) > 2:
        for i, j in enumerate(ids):
            l, r = ids[i-1], ids[(i+1) % len(ids)]
            a, b, c = ring[l], ring[j], ring[r]
            if _cross(a, b, c) <= 1e-8:
                continue
            if any(min(_cross(a, b, ring[k]), _cross(b, c, ring[k]),
                       _cross(c, a, ring[k])) >= -1e-8 for k in ids if k not in (l, j, r)):
                continue
            faces.append((l, j, r))
            ids.pop(i)
            break
        else:
            raise ValueError('华山宿舍屋顶轮廓不完整')
    return faces


class Edge:
    """u along a CCW facade. d positive towards the outside."""

    def __init__(self, m, a, b):
        self.m, self.a, self.b = m, a, b
        dx, dy = b[0]-a[0], b[1]-a[1]
        self.length = hypot(dx, dy)
        self.x, self.y = dx/self.length, dy/self.length
        self.yaw = atan2(dy, dx)
        self.gates = []

    def p(self, u, d, z=0):
        return (self.a[0]+self.x*u+self.y*d, self.a[1]+self.y*u-self.x*d, z)

    def local(self, p):
        x, y = p[0]-self.a[0], p[1]-self.a[1]
        return self.x*x+self.y*y, self.y*x-self.x*y

    def box(self, u, d, z, width, depth, height, color):
        self.m.box(self.p(u, d, z), (width, depth, height), color, self.yaw)

    def face(self, u, d, z, w, h, color):
        _line(self.m, self.p(u-w*.5, d), self.p(u+w*.5, d), z, h, color)

    def wall(self, d, z, h, color):
        self.face(self.length*.5, d, z, self.length, h, color)


def _gate_meshes(arch):
    """Read precisely the engine's horizontal support triangles, in metres."""
    header, data = arch
    grouped = defaultdict(lambda: defaultdict(list))
    offset = 0
    for tx, tz, name, n, *_ in header['pages']:
        key = name.rsplit('-', 1)[-1]
        if (key.isdecimal() and int(key) in IDS and
                name.startswith(('architecture-entry-', 'architecture-apron-'))):
            for i in range(n):
                values = []
                for col in range(9):
                    pos = offset+i+n*2*col
                    v = data[pos]+256*data[pos+n]
                    values.append((v-65536 if v >= 32768 else v)*.01)
                tri = [(32*tx+x, -32*tz-z, y) for x, y, z in zip(
                    values[::3], values[1::3], values[2::3])]
                if _cross(*tri) < 0:
                    tri.reverse()
                grouped[int(key)][name].append(tri)
        offset += n*18
    return grouped


def _handrails(m, levels):
    """Use tread centres to follow the steep flights down to the lake."""
    if len(levels) < 8:
        return
    flight = []
    for z in sorted(levels, reverse=True)[1:]:
        corners = {p for t in levels[z] for p in t}
        x, y, _ = (sum(axis)/len(axis) for axis in zip(*corners))
        if flight and dist((x, y), flight[-1][:2]) > .43:
            return
        flight.append((x, y, z))
    path = Edge(m, flight[0], flight[-1])
    radius = min(max(abs(path.local(p)[1]) for t in levels[z] for p in t)
                 for _, _, z in flight)-.08
    if radius < .44 or path.length < 1.1:
        return
    for side in (-radius, radius):
        start = path.p(0, side, flight[0][2]+.94)
        end = path.p(path.length, side, flight[-1][2]+.94)
        m.beam(start, end, .065, .072, IRON)
        m.beam(_up(start, start[2]-.39), _up(end, end[2]-.39), .04, .04, IRON)
        for i, p in enumerate(flight):
            if i % 5 == 0 or i == len(flight)-1:
                m.box(path.p(path.local(p)[0], side, p[2]+.46), (.064, .064, .98), IRON)


def _landings(m, edges, supports):
    # Each horizontal sheet gets a closed stone nosing. Long flights retain
    # their exact turn and elevation, including the lower lakeside entrances.
    for name, tris in supports.items():
        levels = defaultdict(list)
        for t in tris:
            levels[round(max(p[2] for p in t), 3)].append(t)
        low = min(levels)
        for z, top in levels.items():
            verts, faces, boundary = [], [], {}
            for tri in top:
                i = len(verts)
                faces.append((i, i+1, i+2))
                verts.extend(tri)
                for a, b in pairwise(tri+[tri[0]]):
                    if (b, a) in boundary:
                        del boundary[(b, a)]
                    else:
                        boundary[a, b] = True
            m.mesh(verts, faces, TILE if z == max(levels) else '#c6bcb0')
            for a, b in boundary:
                if dist(a, b) > .01:
                    _line(m, a, b, low-.25, z-low+.25, CONCRETE)
        if 'apron' in name:
            continue
        _handrails(m, levels)
        points = {p for t in levels[max(levels)] for p in t}
        mid = [sum(q)/len(q) for q in zip(*points)]

        def miss(edge):
            s, d = edge.local(mid)
            return hypot(max(-s, s-edge.length, 0), d-.68)

        edge = min(edges, key=miss)
        u, _ = edge.local(mid)
        z = max(levels)
        edge.gates.append(u)
        # A few top landings stop short of the facade. Fill that gap with
        # a threshold under the doors and keep their centreline clear.
        lip = min(edge.local(p)[1] for p in points)
        if lip > .01:
            edge.box(u, lip*.5, z-.11, 2.88, lip+.035, .22, TILE)
        edge.face(u, .11, z, 2.84, 2.68, RECESS)
        for sign in (-1, 1):
            edge.face(u+.56*sign, .123, z+.12, 1.04, 2.15, GLASS[1])
            edge.box(u+1.32*sign, .145, z+1.25, .23, .30, 2.5, IVORY)
            edge.face(u+.13*sign, .14, z+.88, .045, .54, PORCELAIN)
        edge.box(u, .94, z+2.57, 3.48, 2.03, .18, IVORY)
        edge.box(u, 1.96, z+2.53, 3.48, .08, .18, BRICK)
        edge.face(u, .129, z+2.31, 2.14, .18, '#799698')


def _balcony(m, start, end, z, rise, color, rail):
    _line(m, start, end, z, rise, color)
    if rail:
        _line(m, start, end, z+rise+.32, .055, IRON)
        _line(m, end, start, z+rise+.32, .055, IRON)


def _gallery(e, story, z, length, width, group, shade):
    """Continuous sill, railing and the return at each room divider."""
    m = e.m
    thick = .25 if group >= 20 else .36
    a, b = e.p(0, width), e.p(length, width)
    _line(m, a, b, z-thick, thick, PORCELAIN)
    _quad(m, CONCRETE, _up(a, z), _up(b, z), e.p(length, 0, z), e.p(0, 0, z))
    _quad(m, shade, e.p(0, 0, z-thick), e.p(length, 0, z-thick),
          _up(b, z-thick), _up(a, z-thick))
    if story:
        rise = .46 if group >= 20 else .56
        _balcony(m, a, b, z, rise, IVORY if group < 20 else SALMON, True)
        _line(m, b, a, z, rise, CONCRETE)
        _line(m, a, b, z+rise, .065, PORCELAIN)
        _line(m, a, b, z+rise+.14, .033, IRON)


def _corner(m, e, f, pos, t, u, z, rail, tone, wide):
    """Rounded slab end where a gallery turns around an exposed corner."""
    dot = e.x*f.x+e.y*f.y
    turn = atan2(e.x*f.y-e.y*f.x, dot)
    if abs(turn) < .01 and abs(t-u) < .005:
        return
    # Intersections on inside corners close inside the adjoining facade.
    if turn <= 0:
        return
    n = (4 if turn > .8 else 2) if wide else 1
    thick = .25 if tone == SALMON else .36
    for j in range(n):
        def at(i):
            angle = e.yaw+turn*i/n
            d = t+(u-t)*i/n
            return pos[0]+d*sin(angle), pos[1]-d*cos(angle)
        a, b = at(j), at(j+1)
        _line(m, a, b, z-thick, thick, PORCELAIN)
        verts = [_up(pos, z), _up(a, z), _up(b, z),
                 _up(pos, z-thick), _up(a, z-thick), _up(b, z-thick)]
        m.mesh(verts, [(0, 1, 2), (5, 4, 3)], CONCRETE)
        if rail:
            _balcony(m, a, b, z, .46 if tone == SALMON else .56, tone, True)

def _rooms(e, n, base, floors, width, brick, seed):
    """Alternating open bays and recessed sash windows."""
    if e.length < 2.75:
        return
    gallery = width > .7
    stair = not gallery and e.length < 14.5
    if stair:
        count = 1
    else:
        count = max(1, round(e.length/3.86))
    pitch = e.length/count
    for j in range(count):
        u = pitch*(j+.5)
        if gallery:
            # Three faces of the continuous pilaster. The fourth is inside
            # the slab return. Skip piers intersecting the approach below.
            if j > 0:
                p = j*pitch
                foot = (base+FLOOR if any(abs(p-x) < 1.76 for x in e.gates)
                        else min(base-.12, e.m.ground(*e.p(p, width)[:2])-.18))
                ht = base+floors*FLOOR+.25-foot
                e.box(p, width-.09, foot+ht*.5, .15, .18, ht,
                      PORCELAIN if n < 20 else SALMON)
            if (n in (14, 17) or n >= 20) and j % 2 == 0 and j > 0:
                # Brick wing walls between pairs of rooms.
                x = j*pitch
                a, b = e.p(x, .02), e.p(x, width-.17)
                _line(e.m, a, b, base+FLOOR, (floors-1)*FLOOR, brick)
                _line(e.m, b, a, base+FLOOR, (floors-1)*FLOOR, brick)

        for i in range(floors):
            if i == 0 and any(abs(u-x) < 2.65 for x in e.gates):
                continue
            code = (17*i+13*j+seed)
            z = base+FLOOR*i
            pane = GLASS[(code*code+3*code+i) % len(GLASS)]
            if stair:
                # The short ends are mostly blind, with a small landing window.
                if n in (14, 17) and i >= floors-2:
                    continue
                w = min(1.25, pitch*.5)
                e.face(u, .035, z+1., w+.21, 1.45, IVORY)
                e.face(u, .053, z+1.085, w, 1.28, pane)
                e.face(u, .068, z+1.085, .064, 1.28, IVORY)
                continue
            full = min(3.12, pitch-.42)
            if full < .7:
                continue
            if gallery:
                # Flush charcoal recesses read as deep openings in aerial views.
                e.face(u, .021, z+.045, full, 2.55, RECESS)
                e.face(u-.30*full, .043, z+.13, full*.29, 2.28,
                       GLASS[(code+1) % len(GLASS)])
                e.face(u+.164*full, .043, z+.75, full*.55, 1.68, pane)
                e.face(u+.167*full, .054, z+.75, .055, 1.68, IVORY)
                e.face(u+.16*full, .056, z+.70, full*.58, .07, TILE)
                e.face(u-.015*full, .062, z+2.01, .88*full, .048, CONCRETE)
                if code % 3 == 1:
                    e.face(u+.305*full, .066, z+.76, full*.20, 1.21, '#9a958a')
                if code % 4 == 0:
                    # Outdoor compressors in the shade of the edge beam.
                    a = u+.26*full
                    e.box(a, .253, z+2.27, .75, .39, .47, '#d7d6cc')
                    e.face(a+.08, .456, z+2.11, .39, .32, '#727f80')
                    e.face(a+.08, .466, z+2.25, .39, .034, '#c0c2b9')
                if i:
                    e.face(u, width+.008, z+.39, .045, .58, IRON)
                if (code % 7 == 1 or code % 11 == 3) and i:
                    tone = ('#b76253', '#778fa6', '#aea073', '#f1d0c5')[code % 4]
                    e.face(u+.24, width+.015, z+.17, .56, .76, tone)
            else:
                w = min(2.24, pitch-.65)
                e.face(u, .025, z+.78, w+.22, 1.86, IVORY)
                e.face(u, .042, z+.88, w, 1.63, pane)
                e.face(u, .055, z+.88, .065, 1.63, IVORY)
                e.face(u, .056, z+2.16, w, .062, IVORY)
                if code % 3 == 0:
                    e.box(u+.23*w, .21, z+.54, .80, .36, .45, TILE)
                    e.face(u+.23*w, .405, z+.4, .47, .28, '#657475')


def _head(e, deck, offset, w, d, height, color, stair=True):
    """Flat concrete stair enclosure with a recessed service hatch."""
    u = offset
    e.box(u, -d*.5, deck+height*.5, w, d, height, color)
    e.box(u, -d*.5, deck+height+.06, w+.18, d+.18, .15, CONCRETE)
    e.box(u, -d*.5, deck+height+.135, w-.18, d-.18, .05, '#817a74')
    if stair:
        e.face(u, .046, deck+.55, 1.35, 1.43, IVORY)
        e.face(u, .061, deck+.64, 1.16, 1.25, GLASS[0])
        e.face(u, .071, deck+.64, .062, 1.25, TILE)


def _rooftop(m, edges, deck, n, wall):
    # Pick one representative long edge per roof wing from the footprint.
    # Each station specifies a real edge in the original CCW walk.
    roofs = {
        1: (19, 24), 2: (20, 23), 3: (6, 9), 4: (1, 6),
        5: (1, 2), 6: (2, 3), 7: (1, 2), 8: (4, 7, 18),
        10: (0, 14), 14: (8, 14, 18), 17: (5, 13), 19: (12,),
        20: (1,), 21: (1,), 22: (2,), 23: (1,), 24: (1,)
    }
    for ix, j in enumerate(roofs[n]):
        e = edges[j]
        length = e.length
        if length < 6:
            continue
        u = length*.53
        width = min(length*.65, 5.5)
        if n in (14, 17):
            # A continuous pair of tilted solar strips is visible on the
            # narrow wings in the upper courtyard shot.
            depth = 4.6 if j == 18 else 6.05
            count = max(2, int((length-7)/2.25))
            pitch = (length-7)/count
            for k in range(count):
                a, b = 1.5+pitch*k, 1.5+pitch*(k+1)-.08
                _quad(m, '#62737f', e.p(a, -1.55, deck+.45), e.p(b, -1.55, deck+.45),
                      e.p(b, -depth, deck+1.37), e.p(a, -depth, deck+1.37))
            e.box((length-4)*.5, -depth, deck+.66, length-7, .12, 1.32, CONCRETE)
            _head(e, deck, length-2.65, 4.8, depth, 2.43, wall)
        elif n >= 20:
            # Three raised blocks cap the continuous salmon stair bays.
            for k in (2.75, u, length-2.82):
                _head(e, deck, k, 4.63, 4.89, 2.45, SALMON)
                e.box(k, .18, deck+.12, 4.5, .55, 1.2, SALMON)
                e.box(k, .41, deck+.73, 4.76, .20, .11, PORCELAIN)
            e.box(length*.5, -3.9, deck+.42, length-2., .21, .84, TILE)
        else:
            _head(e, deck, u, width, 4.21, 2.53, wall)
            if length > 25:
                _head(e, deck, length-.14*length, 3.62, 4.25, 1.34, wall, False)
            # Drain and pipe enclosure on the inward side of the stair.
            e.box(u+1.3, -4.68, deck+.54, 1.5, 1.15, 1.08, CONCRETE)
            e.box(u+1.3, -4.68, deck+1.11, 1.65, 1.27, .09, IVORY)


def _bridge_face(e, base, deck, floors):
    # Red low parapets of the elevated galleries. Keep the core recessed
    # and shadowed where the game still has a continuous wall collider.
    span = e.length
    for level in range(floors):
        z = base+level*FLOOR
        e.wall(.087, z+.025, 2.95, '#534745')
        if e.gates and not level:
            continue
        e.wall(.14, z+.28, .68, BRICK)
        e.wall(.15, z+.95, .09, PORCELAIN)
        e.wall(.15, z+1.24, .047, IRON)
        for i in range(4):
            s = (i+.5)*span/4
            e.face(s, .21, z+.65, .72, .53, '#c5c3ba')
            e.face(s+.035, .23, z+.74, .46, .32, '#7c8382')
    for u in (.25, span*.27, span*.74, span-.25):
        e.box(u, .34, (deck+base)/2, .36, .5, deck-base+.55, PORCELAIN)
    e.box(span*.5, .28, deck-.01, span, .76, .47, PORCELAIN)
    if e.y < 0:
        # Semi-circular, two-storey entrance bay on the uphill side.
        radius, top = min(4.8, span*.28), base+5.89
        center = span*.50
        for j in range(10):
            a, b = j*pi/10, (j+1)*pi/10
            p = e.p(center-radius*cos(a), .24+radius*sin(a))
            q = e.p(center-radius*cos(b), .24+radius*sin(b))
            _line(e.m, p, q, top-.59, .74, BRICK)
            _line(e.m, p, q, top+.15, .13, IVORY)
            e.m.mesh([e.p(center, .24, top+.19), _up(p, top+.19), _up(q, top+.19)],
                     [(0, 1, 2)], TILE)
            e.m.mesh([e.p(center, .24, top-.59), _up(q, top-.59), _up(p, top-.59)],
                     [(0, 1, 2)], CONCRETE)

def _stair_end(e, base, deck, color):
    """Paired narrow stair windows and a return of the brick banding."""
    height = deck-base
    p = e.length*.45
    e.box(p, .18, base+height*.5, 3.27, .48, height+.08, color)
    e.face(p, .44, base+.40, 1.53, height-.42, '#f0dcce')
    e.face(p, .462, base+.50, 1.32, height-.56, GLASS[0])
    e.face(p, .475, base+.50, .062, height-.56, CONCRETE)
    for i in range(1, int(height/FLOOR)*2):
        e.face(p, .483, base+i*FLOOR*.5, 1.37, .056, CONCRETE)
    e.box(p, .23, deck+.18, 3.55, .76, .24, IVORY)


def _block(m, n, points, plot, entries):
    # Preserve the OSM start vertex. The signed-turn and wing indices below
    # describe the CCW outlines in the pinned base, including the tiny arcs.
    ring = [tuple(p) for p in points[:-1]]
    if points[-1] != points[0]:
        raise ValueError('宿舍轮廓未闭合')
    edges = [Edge(m, a, b) for a, b in pairwise(ring+[ring[0]])]
    base = plot['base']+.44
    floors = int(plot['floorsHint'])
    deck = base+FLOOR*floors+.67
    # Match the highest continuous surface in architecture-roof-<way>.
    m.mesh([_up(p, deck) for p in ring], _roof(ring), '#b7ada4')
    brick = (SALMON if n >= 20 else BRICK if n in (14, 17) else
             '#c47b6b' if n in (8, 10, 19) else ROSE)
    links = {14: (1, 5, 11, 15), 17: (2, 10)}.get(n, ())
    arc = ((set(range(10, 16)) | set(range(21, 28))) if n == 8 else
           set(range(3, 12)) if n == 10 else set())
    _landings(m, edges, entries)
    spans = []
    for k, e in enumerate(edges):
        long = e.length >= 5.8 and abs(e.x) > .57
        if n <= 3 and k in ({1: (4, 13, 26), 2: (4, 15), 3: (4, 12)})[n]:
            long = False
        if k in links:
            depth = .68
        elif k in arc:
            depth = .78
        elif long:
            depth = (1.32 if n <= 3 else 1.18 if n < 20 else 1.04)
        elif n < 20 and e.length < 3.4:
            depth = .67
        else:
            depth = .27
        spans.append(depth)

    for k, e in enumerate(edges):
        width = spans[k]
        length = e.length
        center = .5*length
        ground = min(m.ground(*e.p(center, 0)[:2]), m.ground(*e.a), m.ground(*e.b))
        low = min(ground-1.25, base-1.04)
        color = PORCELAIN if n in (14, 17) and width < .5 else brick
        e.wall(0, low, base-low, '#9a8b7c')
        # Bases on a slope read as a darker, partially exposed storey.
        if base-ground > 1.95 and length > 5.5:
            slots = max(1, round(length/3.85))
            for j in range(slots):
                e.face((j+.5)*length/slots, .032, base-1.61, 1.51, .89, RECESS)
            e.wall(.018, base-.51, .45, CONCRETE)
        e.wall(0, base, deck-base, color)
        e.wall(.009, base, .24, SHADE)
        if k in links:
            _bridge_face(e, base, deck, floors)
        elif k in arc:
            # Continuous circular landing, separate from the straight wings.
            for level in range(floors):
                z = base+level*FLOOR
                e.wall(.035, z+.21, 2.47, GLASS[0])
                e.wall(.062, z+.27, .46, brick)
                e.box(.05, .07, z+1.46, .13, .19, 2.66, PORCELAIN)
        elif width < .5 and length > 8.5 and n >= 20:
            _stair_end(e, base, deck, brick)
        else:
            _rooms(e, n, base, floors, width, brick, k+13*n)
        if n in (14, 17) and width < .5 and e.length > 5.5:
            for i in range(floors-1):
                e.face(center, .018, base+FLOOR*i+.21, length-.78, 2.63, brick)
        nxt = (k+1) % len(edges)
        for i in range(1, floors+1):
            roof = i == floors
            z = deck if roof else base+i*FLOOR
            gallery = not roof and width > .7
            tone = SALMON if n >= 20 else IVORY
            _gallery(e, gallery, z, length, width, n, SHADE)
            _corner(m, e, edges[nxt], e.b, width, spans[nxt], z,
                    gallery and spans[nxt] > .7, tone, n <= 10 or n == 19)
            if not gallery and not roof and n < 20:
                e.wall(.041, z-.20, .38, PORCELAIN)
        # Low two-sided coping with a thin light rim.
        e.wall(.016, deck, .54, brick if n >= 20 else IVORY)
        _line(m, e.b, e.a, deck, .54, '#998f87')
        e.wall(.022, deck+.54, .10, PORCELAIN)
        _quad(m, TILE, e.p(0, .045, deck+.64), e.p(length, .045, deck+.64),
              e.p(length, -.19, deck+.64), e.p(0, -.19, deck+.64))
        if k in links or k in arc or length < 6.5:
            continue
        # End piers, downpipes and upper head band.
        height = deck-base
        if width > .7:
            for p in (.13, length-.13):
                # End piers may share a landing with the next facade.
                foot = base+FLOOR if any(dist(e.p(p, width), f.p(g, .66)) < 1.87
                    for f in (edges[k-1], e, edges[nxt]) for g in f.gates) else min(
                        base-.1, m.ground(*e.p(p, width)[:2])-.17)
                e.box(p, width-.105, (foot+deck)*.5, .16, .18, deck-foot, tone)
            e.wall(.03, deck-.68, .46, SHADE)
        if length > 12:
            e.box(length-.38, .092, base+height*.5, .10, .13, height, '#a09585')
        if n >= 20 and length > 22:
            # Main stair bay interrupts the white open gallery in the video.
            tx = length*.53
            start = int(any(abs(tx-g) < 3.1 for g in e.gates))
            foot = base+FLOOR*start
            e.box(tx, width-.25, (foot+deck)*.5+.13, 3.20, .69, deck-foot+.26, SALMON)
            for i in range(start, floors):
                e.face(tx, width+.115, base+FLOOR*i+.92, 1.28, 1.38, RUST)
                e.face(tx, width+.131, base+FLOOR*i+1., 1.14, 1.25, GLASS[0])
                e.face(tx, width+.144, base+FLOOR*i+1., .054, 1.25, CONCRETE)
            e.box(center, width*.48, deck+.04, length, width+.11, .82, SALMON)
    _rooftop(m, edges, deck, n, brick)


def build(m, geo):
    """Replace all ordinary Huashan residences in their game coordinate system."""
    outlines = {b['id']: b['xy'] for b in geo['buildings'] if b['id'] in IDS}
    plots = {e['id']: e['plot'] for e in m.site.world['entities'] if 'plot' in e}
    supports = _gate_meshes(m.arch)
    for number, ident in BLOCKS.items():
        plot = plots['campus.plot.'+str(ident)]
        _block(m, number, outlines[ident], plot, supports[ident])
