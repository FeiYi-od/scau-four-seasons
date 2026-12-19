# SPDX-License-Identifier: MIT
"""Huashan residence exteriors. Local metres, X east, Y north, Z above datum.

Building footprints © OpenStreetMap contributors (ODbL). The game supplies
ground, roof and landing levels. Custom entry slabs share their walking mesh.
The user video at 14–16 s shows the peach wings and square stair heads,
18–22 s the curved lake galleries and 26–28 s the paired high corridors.
At 17 s the lake wings step back twice, at 26.5 s the eastern pair
has deeper terraces. Also see https://tyb.scau.edu.cn/tycg/list.htm .
Bay counts, setback dimensions and equipment on hidden faces are estimates.
"""
from __future__ import annotations

from collections import defaultdict
from itertools import pairwise
from math import atan2, ceil, cos, dist, hypot, pi, sin, sqrt

# First number in each outline. The 12/13 courtyard is an existing interior.
BLOCKS = {
    1: 694564807, 2: 694564808, 3: 694564809,
    4: 693341427, 5: 693341426, 6: 693341425, 7: 693341424,
    8: 614119148, 10: 614119150, 14: 317145478, 17: 584464449,
    19: 614119145, 20: 693341417, 21: 693341418, 22: 693341419,
    23: 693341420, 24: 693341421,
}
IDS = list(BLOCKS.values())
# Attached five-storey block, supplied by the game rather than the survey
# footprint subset. Its short approach remains in the original building layer.
ANNEX_ID = 1207105385

# Generated slope-spanning stairs with no matching exterior flight in the
# references. Use the same exclusion list for doors, visual pages and physics.
REMOVED_ENTRIES = {
    BLOCKS[1]: (1,), BLOCKS[2]: (2,), BLOCKS[4]: (1, 2, 3), BLOCKS[7]: (4,),
    BLOCKS[10]: (1,), BLOCKS[14]: (2, 4), BLOCKS[20]: (2,), ANNEX_ID: (1,),
}

PORCELAIN = '#f5f1e7'
IVORY = '#e9e2d7'
CONCRETE = '#b0aaa0'
SHADE = '#75665f'
IRON = '#5f6666'
RECESS = '#473d3b'
GLASS = ('#394c56', '#526770', '#34505b', '#69818a', '#445960')
BRICK = '#af6356'
ROSE = '#ce9083'
SALMON = '#db917f'
RUST = '#b96750'
TILE = '#e1d6c8'
SLATE = '#626f76'
FLOOR = 3.15
# Measured design parameters of the author's independent 12/13 model in
# src/districts/huashan/dorm_12_13/{architecture,balconies}.py. We retain
# its proportions here, evaluated directly on the game's registered bays.
PAIR_RISE = .205
BAY = 78 / 19
CERAMIC = '#acbcb4'
CLAY = '#c78170'
RED_TILE = '#b97466'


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
        self.flights = []
        self.trim = [0., 0.]
        self.shared = False

    def clear_gate(self, u):
        return (all(abs(u-p) > 1.72 for p in self.gates) and
                all(u < a-.18 or u > b+.18 for a, b in self.flights))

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
        if (key.isdecimal() and (int(key) in IDS or int(key) == ANNEX_ID) and
                name.startswith(('architecture-entry-', 'architecture-apron-')) and
                int(name.split('-')[-2]) not in REMOVED_ENTRIES.get(int(key), ())):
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


def _track_stairs(e, base, direction):
    """No. 1, two flights parallel to the gallery, climbing away from the lobby."""
    m = e.m
    start = .68 if direction > 0 else e.length-.68
    inner, outer = 1.38, 3.05
    mid = (inner+outer)*.5
    # The direction and landing are visible in the track aerial. Match the
    # game's height at each foot independently. The step count is estimated.
    foot = m.ground(*e.p(start, mid)[:2])
    count = max(1, ceil((base-foot)/.165))
    rise, run = (base-foot)/count, .315
    end = start+direction*count*run
    landing = end+direction*.92
    e.gates.append(landing)
    e.flights.append(tuple(sorted((start, landing+direction*.92))))

    def slab(u, length, inside, z, thick, color):
        e.box(u, (outer+inside)/2, z-thick/2, length, outer-inside, thick, color)
        a, b = u-length/2, u+length/2
        m.step(e.p(a, inside, z), e.p(b, inside, z),
               e.p(b, outer, z), e.p(a, outer, z))

    # Keep the space below open. The sloping soffit meets each riser.
    for j in range(count):
        u = start+direction*(j+.5)*run
        top = foot+(j+1)*rise
        slab(u, run, inner, top, rise+.035, '#c4bdb3')
        e.box(u-direction*(run/2-.023), mid, top-.012, .046, outer-inner, .026, TILE)
    m.beam(e.p(start, mid, foot-.09), e.p(end, mid, base-.09),
           outer-inner-.08, .19, CONCRETE)
    slab(landing, 1.84, .01, base, .24, IVORY)
    for d in (inner+.06, outer-.06):
        for z, w, h, col in ((.13, .13, .73, PORCELAIN), (.86, .065, .065, IRON)):
            m.beam(e.p(start, d, foot+z), e.p(end, d, base+z), w, h, col)
        for j in range(0, count+1, 3):
            e.box(start+direction*j*run, d, foot+j*rise+.67, .05, .05, .4, IRON)
    # Solid white upstand on the landing, with a fine horizontal rail.
    for u, d, w, depth in ((landing, outer-.06, 1.84, .13),
                            (landing+direction*.86, mid, .13, outer-inner)):
        e.box(u, d, base+.24, w, depth, .51, PORCELAIN)
        e.box(u, d, base+.86, w, depth, .065, IRON)
    for u in (end, landing+direction*.86):
        e.box(u, outer-.06, base+.67, .06, .06, .41, IRON)
        bottom = m.ground(*e.p(u, outer-.22)[:2])-.16
        e.box(u, outer-.22, (base+bottom)/2, .32, .34, base-bottom, IVORY)
    e.face(landing, .085, base, 1.8, 2.48, RECESS)
    for sign in (-1, 1):
        e.face(landing+sign*.415, .1, base+.085, .78, 2.23, GLASS[2])
        e.face(landing+sign*.10, .13, base+.82, .04, .55, PORCELAIN)
    e.box(landing, .69, base+2.53, 2.14, 1.4, .12, PORCELAIN)


def _shop_sign(e, base):
    # 竹铭书屋. Local strokes keep the small fascia legible without depending
    # on the player's installed fonts or packaging a photograph of the sign.
    characters = (
        ("201204", "1242", "2229", "706254", "6292", "727968"),
        ("201203", "1232", "1444", "0646", "242947", "706143", "61916446", "5364", "5559898555"),
        ("127275", "05959978", "4049", "8192"),
        ("111709", "11919313", "1494", "442686", "7586", "5659", "2787", "1999"),
    )
    for i, strokes in enumerate(characters):
        for line in strokes:
            points = [e.p(e.length/2+(i-1.5)*.49+(int(x)-4.5)*.039, 1.76,
                          base+.47-int(y)*.039) for x,y in zip(line[::2],line[1::2])]
            for a, b in pairwise(points):
                e.m.beam(a, b, .032, .03, '#304251')


def _bookshop(e, base):
    """Open colonnade and flush glazed shopfront below the central gallery."""
    m, mid = e.m, e.length/2
    pitch = e.length/3
    floor = m.ground(*e.p(mid, .58)[:2])
    e.flights.append((0., e.length))
    e.gates.extend((pitch/2, mid, e.length-pitch/2))
    # White piers extend to the gallery above the entrance. Keep the centre
    # open down to grade, without a basement window strip across the doors.
    e.wall(.032, floor-.48, base+FLOOR-floor+.48, PORCELAIN)
    for i in range(4):
        u = .19+(e.length-.38)*i/3
        bottom = m.ground(*e.p(u, 1.48)[:2])-.16
        e.box(u, 1.48, (bottom+base+FLOOR)/2, .41, .44, base+FLOOR-bottom, PORCELAIN)
        e.box(u, 1.48, bottom+.34, .425, .455, .68, '#878385')
    e.box(mid, .87, base+.29, e.length, 1.72, .50, PORCELAIN)
    _shop_sign(e, base)
    e.box(mid, .86, base+FLOOR-.22, e.length, 1.73, .32, IVORY)
    for i in range(3):
        u = pitch*(i+.5)
        sill = floor if i == 1 else floor+.44
        e.face(u, .08, sill, pitch-.42, base+.02-sill, '#31383b')
        e.face(u, .09, base+1.54, pitch-.4, 1.22, GLASS[0])
        for delta in (-1, 0, 1):
            e.face(u+delta*(pitch-.4)/4, .11, base+1.54, .048, 1.22, IVORY)
        if i == 1:
            for sign in (-1, 1):
                e.face(u+.72*sign, .105, sill, 1.39, base-sill, '#354549')
                e.box(u+.14*sign, .16, sill+1.14, .038, .045, .99, IVORY)
        else:
            # Dark glazing, low book stacks and warm pendants behind it.
            e.face(u, .108, sill+.055, pitch-.56, base-sill-.1, '#574739')
            for j in range(3):
                x = u+(j-1)*.91
                e.face(x, .122, sill+.11, .80, .66, ('#755844', '#725341', '#654934')[j])
                e.face(x, .132, sill+.44, .8, .04, '#ab855c')
                e.face(x, .132, base-.42, .026, .42, RECESS)
                e.face(x, .14, base-.46, .16, .11, '#ffcd76')
            e.face(u, .15, sill+.08, .052, base-sill-.1, SLATE)
    # The path flares into a shallow forecourt connecting both flights.
    def surface(t, depth):
        x, y, _ = e.p(t, depth)
        return x, y, m.ground(x,y)+.058

    for j in range(-1, 13):
        u, v = j*e.length/12, (j+1)*e.length/12
        for a, b in ((.04,.82), (.82,1.68), (1.68,2.44), (2.44,3.15)):
            if a < .82 and j in (-1, 12):
                continue
            _quad(m, '#c4bcb0', surface(u,a), surface(u,b), surface(v,b), surface(v,a))


def _landings(m, edges, supports, *, keep_steps=False):
    # Reuse the game's remaining short entrance pads at their original height.
    for name, tris in supports.items():
        levels = defaultdict(list)
        for t in tris:
            levels[round(max(p[2] for p in t), 3)].append(t)
        low = min(levels)
        for z, top in (() if keep_steps else levels.items()):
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
        # The annex's upper landing is split into two patches 1 cm apart.
        points = {p for h, ts in levels.items() if h >= max(levels)-.011
                  for t in ts for p in t}
        mid = [sum(q)/len(q) for q in zip(*points)]

        def miss(edge):
            s, d = edge.local(mid)
            return hypot(max(-s, s-edge.length, 0), d-.68)

        edge = min(edges, key=miss)
        u, _ = edge.local(mid)
        z = max(levels)
        edge.gates.append(u)
        for tri in tris:
            us, ds = zip(*(edge.local(p) for p in tri))
            if min(ds) < 1.46 and max(ds) > .52:
                edge.flights.append((min(us), max(us)))
        # Reserve both bays when a landing straddles a survey seam.
        k = edges.index(edge)
        for neighbor in (edges[k-1], edges[(k+1) % len(edges)]):
            if edge.x*neighbor.x+edge.y*neighbor.y < .97:
                continue
            s, d = neighbor.local(mid)
            if -.6 < s < neighbor.length+.6 and abs(d-.68) < .7:
                neighbor.gates.append(s)
        # Close the shadow gap underneath the projecting canopy. The two
        # overhead lights stop before its outer edge and clear the landing.
        for sign in (-1, 1):
            edge.box(u+sign*1.03, 1.33, z+2.452, .31, .34, .045, '#ffefc4')
            edge.face(u+sign*.565, .16, z+1.85, 1.04, .062, IVORY)
            edge.face(u+sign*.565, .16, z+.18, 1.04, .20, IRON)
        edge.box(u, 1.006, z+2.684, 3.32, 1.88, .045, '#aaa291')
        edge.box(u, 2.012, z+2.54, 2.04, .052, .17, '#743e31')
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


def _trim_joints(edges, spans):
    """Meet the two outer edges at concave turns instead of crossing them."""
    for k, e in enumerate(edges):
        f = edges[(k+1) % len(edges)]
        turn = e.x*f.y-e.y*f.x
        if turn > -.01:
            continue
        x, y = e.p(e.length, spans[k])[:2]
        a, b = f.p(0, spans[(k+1) % len(edges)])[:2]
        du = ((a-x)*f.y-(b-y)*f.x)/turn
        dv = ((a-x)*e.y-(b-y)*e.x)/turn
        e.trim[1] = max(0., min(.42*e.length, -du))
        f.trim[0] = max(0., min(.42*f.length, dv))


def _sag(length, u):
    # Two equal rooms share a shallow bow in the edge beam. Use the original
    # ratio for a shorter bay. Keep piers and rear walls on the survey line.
    rise = min(PAIR_RISE, PAIR_RISE*(length/(2*BAY))**2)
    radius = length*length/(8*rise)+rise/2
    return sqrt(radius*radius-((u-.5)*length)**2)-radius+rise


def _gallery(e, story, z, length, width, group, shade):
    """Paired bowed balconies face south. Open access galleries face north."""
    if e.shared:
        return
    m = e.m
    thick = .25 if group >= 20 else .36
    count = max(1, round(length/3.86)) if story and length > 5.8 else 1
    bowed = count > 1 and e.x > 0 and group < 20
    start, end = e.trim[0], length-e.trim[1]
    pitch = (end-start)/count
    if pitch < 1.7:
        count, bowed = 1, False

    def front(u):
        return start+(end-start)*u

    def panel(t0, t1, d0, d1, mode):
        a, b = e.p(front(t0), d0), e.p(front(t1), d1)
        c, d = e.p(t1*length, 0), e.p(t0*length, 0)
        _line(m, a, b, z-thick, thick, PORCELAIN)
        _quad(m, CONCRETE, _up(a, z), _up(b, z), _up(c, z), _up(d, z))
        _quad(m, shade, _up(d, z-thick), _up(c, z-thick),
              _up(b, z-thick), _up(a, z-thick))
        if group < 20 and (story or length > 4):
            _line(m, e.p(front(t0), d0+.014), e.p(front(t1), d1+.014),
                  z-thick+.076, .096, CERAMIC)
        if not story:
            return
        if mode == 'rail':
            for height in (.19, .40, .61, .82, 1.0):
                _line(m, a, b, z+height, .041, IRON)
                if height in (.19, .61, 1.0):
                    _line(m, b, a, z+height, .041, IRON)
            for p in (front(t0), front(t1)):
                e.face(p, d0+.008, z, .052, 1.045, IRON)
        elif mode == 'brick':
            _line(m, a, b, z, .82, CLAY if group < 14 else RED_TILE)
            _line(m, a, b, z+.82, .205, PORCELAIN)
            _line(m, b, a, z, 1.025, CONCRETE)
        else:
            rise = .46 if group >= 20 else .56
            _balcony(m, a, b, z, rise, IVORY if group < 20 else SALMON, True)
            _line(m, b, a, z, rise, CONCRETE)
            _line(m, a, b, z+rise, .065, PORCELAIN)
            _line(m, a, b, z+rise+.14, .033, IRON)
            if mode == 'bow':
                e.face(front(t0), d0+.009, z+rise, .045, .375, IRON)
            # Drape over the handrail along its actual segment, not the
            # straight chord between the two piers.
            tag = round(17*z+front(t0)*13+e.a[0])
            if mode == 'bow' and tag % 5 == 1:
                tone = ('#b76253', '#778fa6', '#aea073', '#f1d0c5')[tag % 4]
                def point_on(t):
                    return e.p(front(t0+(t1-t0)*t), d0+(d1-d0)*t+.026)
                _line(m, point_on(.32), point_on(.62), z+.17, .79, tone)
                _line(m, point_on(.32), point_on(.62), z+.96, .028, TILE)

    if bowed:
        for j in range(0, count, 2):
            pair = min(2, count-j)
            parts = pair+1
            def point(k):
                return (j+pair*k/parts)/count, width+_sag(pitch*pair, k/parts)
            for k in range(parts):
                t0, a = point(k)
                t1, b = point(k+1)
                panel(t0, t1, a, b, 'bow')
    elif count > 1 and 7 < group < 20:
        for j in range(count):
            pivot = (j+.38)/count
            panel(j/count, pivot, width, width, 'rail')
            panel(pivot, (j+1)/count, width, width, 'brick')
    else:
        panel(0, 1, width, width, 'straight')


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


def _condenser(e, u, z):
    """12/13 outdoor unit, one polygon for the fan behind a pale grille."""
    e.box(u, .185, z+.283, .842, .334, .566, '#e6e4db')
    fan = [e.p(u+.099+.24*cos(k*pi/4), .357, z+.283+.24*sin(k*pi/4))
           for k in range(8)]
    e.m.mesh(fan, [tuple(range(8))], '#657477')
    for h in (.19, .35):
        e.face(u+.099, .366, z+h, .476, .024, '#bbc4be')
    e.face(u-.275, .362, z+.40, .135, .07, '#52828b')
    e.face(u, .374, z-.043, .90, .052, CONCRETE)


def _kerb_clearance(e, u, width):
    # Gallery ends above the 4 / 19 / 21 road bends cantilever past the
    # masonry. End the corresponding pier at the slab, outside walking space.
    x, y = e.p(u, width-.1)[:2]
    return all(dist((x, y), point) > .48 for point in
               ((-1341.05, 223.49), (-1251.54, 366.48), (-1384.7, 74.86)))


def _rooms(e, n, base, floors, width, brick, seed, *, raised=False):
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
            # Keep the outer piers under the slab where the plan bends.
            if j > 0:
                p = e.trim[0]+(e.length-sum(e.trim))*j/count
                foot = (base if raised else
                        base+FLOOR if not e.clear_gate(p) or not _kerb_clearance(e, p, width)
                        else min(base-.12, e.m.ground(*e.p(p, width)[:2])-.18))
                ht = base+floors*FLOOR+(.67 if raised else .25)-foot
                e.box(p, width-.09, foot+ht*.5, .15, .18, ht,
                      PORCELAIN if n < 20 else SALMON)
            if (n in (14, 17) or n >= 20) and j % 2 == 0 and j > 0:
                # Brick wing walls between pairs of rooms.
                x = j*pitch
                a, b = e.p(x, .02), e.p(p, width-.17)
                _line(e.m, a, b, base+FLOOR, (floors-1)*FLOOR, brick)
                _line(e.m, b, a, base+FLOOR, (floors-1)*FLOOR, brick)

        if n >= 20 and e.length > 22 and abs(u-e.length*.53) < 1.78:
            continue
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
                if code % 4 == 0 and pitch > 2.92:
                    _condenser(e, u+pitch*.5-.58, z+2.085)
                if i and n >= 20:
                    e.face(u, width+.008, z+.46, .045, .37, IRON)
                e.face(u-.21*full, .059, z+1.00, .042, .23, TILE)
            else:
                w = min(2.24, pitch-.65)
                e.face(u, .025, z+.78, w+.22, 1.86, IVORY)
                e.face(u, .042, z+.88, w, 1.63, pane)
                e.face(u, .055, z+.88, .065, 1.63, IVORY)
                e.face(u, .056, z+2.16, w, .062, IVORY)
                if code % 3 == 0:
                    _condenser(e, u+.23*w, z+.22)


def _head(e, deck, offset, w, d, height, color, stair=True):
    """Flat concrete stair enclosure with a recessed service hatch."""
    u = offset
    e.box(u, -d*.5, deck+height*.5, w, d, height, color)
    e.box(u, -d*.5, deck+height+.06, w+.18, d+.18, .15, CONCRETE)
    e.box(u, -d*.5, deck+height+.135, w-.18, d-.18, .05, '#817a74')
    if stair:
        e.face(u, .046, deck+.86, 1.35, 1.31, IVORY)
        e.face(u, .061, deck+.95, 1.16, 1.13, GLASS[0])
        e.face(u, .071, deck+.95, .062, 1.13, TILE)
        e.face(u, .072, deck+1.79, 1.16, .052, TILE)
        # The service door faces the usable roof, opposite the clerestory.
        inside = Edge(e.m, e.p(u+w*.5, -d), e.p(u-w*.5, -d))
        inside.face(w*.5, .014, deck, 1.32, 2.25, PORCELAIN)
        inside.face(w*.5, .031, deck, 1.17, 2.14, SLATE)
        inside.face(w*.5+.48, .045, deck+.95, .04, .32, TILE)
        for k in range(5):
            inside.face(w*.5, .046, deck+1.57+.091*k, .9, .045, IRON)
        e.box(u, -d-.21, deck+2.27, 1.65, .55, .085, CONCRETE)
        e.box(u, -d-.15, deck+.045, 1.48, .41, .09, TILE)
    # Paired capped exhausts over the equipment bay.
    for du in (-.62, .62):
        e.m.cylinder(e.p(u+du, -d*.59, deck+height+.37), .18, .46, SLATE, 8)
        e.m.cylinder(e.p(u+du, -d*.59, deck+height+.63), .245, .095, IVORY, 8)


def _collectors(e, deck, start, end):
    """Short framed sections and manifold. Leave access around the stair."""
    if end-start < 3.0:
        return
    count = int((end-start)/1.4)
    pitch = (end-start)/count
    for k in range(count):
        a = start+k*pitch
        b = a+pitch-.055
        _quad(e.m, '#637788', e.p(a, -1.81, deck+.34), e.p(b, -1.81, deck+.34),
              e.p(b, -4.18, deck+1.38), e.p(a, -4.18, deck+1.38))
        for u in (a, b):
            e.m.beam(e.p(u, -1.81, deck+.34), e.p(u, -4.18, deck+1.38),
                     .045, .072, CONCRETE)
    for d, z in ((-1.81, .34), (-4.18, 1.38)):
        e.box((start+end)/2, d, deck+z, end-start, .10, .13, TILE)
        for u in (start+.13, end-.13):
            e.box(u, d, deck+.5*z, .11, .11, z, IRON)


def _rooftop(m, edges, deck, n, wall):
    # Pick one representative long edge per roof wing from the footprint.
    # Each station specifies a real edge in the original CCW walk.
    if n == 19:
        _roof_bank(m, [e.a for e in edges], edges[12], deck, wall)
        return
    roofs = {
        14: (8, 14, 18), 17: (5, 13),
        20: (1,), 21: (1,), 22: (2,), 23: (1,), 24: (1,)
    }
    for j in roofs[n]:
        e = edges[j]
        length = e.length
        if n in (14, 17):
            # A central stair divides the tilted strips on each bar.
            depth = 5.1 if j == 18 else 6.25
            u = length*.52
            _head(e, deck, u, 4.8, depth, 2.43, wall)
            for side in (e, Edge(m, e.p(0, -2.68), e.p(length, -2.68))):
                _collectors(side, deck, 1., u-2.9)
                if (n, j) not in ((14, 14), (17, 13)):
                    _collectors(side, deck, u+2.9, length-1.)
            if (n, j) in ((14, 14), (17, 13)):
                for x in (u+6, u+9, u+12):
                    m.cylinder(e.p(x, -3., deck+1.08), 1., 2.16, IVORY)
        else:
            # West end stair and an off-centre head, leaving the pale
            # concrete roof open as seen over the swimming pool at 15.4 s.
            for k in ((2.48, length*.62) if n != 22 else (-5.96, length*.55)):
                _head(e, deck, k, 4.46, 8.04, 2.34, SALMON)
                e.box(k, -4.02, deck+2.40, 4.64, 8.25, .12, CONCRETE)
            _collectors(e, deck, 5.6, length*.53-1.1)


def _bridge_face(e, base, deck, floors):
    # Red low parapets of the elevated galleries. Keep the core recessed
    # and shadowed where the game still has a continuous wall collider.
    span = e.length
    for level in range(floors):
        z = base+level*FLOOR
        e.wall(.087, z+.025, 2.95, '#534745')
        if e.gates and not level:
            continue
        e.wall(.14, z+.13, .94, BRICK)
        e.wall(.15, z+1.07, .09, PORCELAIN)
        e.wall(.15, z+2.46, .31, '#795146')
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
            # At 27.7 s there is a projecting, glazed storey below each
            # half-round terrace. The space under it stays clear at grade.
            s, t = (e.p(center-(radius-.39)*cos(v), .24+(radius-.39)*sin(v))
                    for v in (a,b))
            _line(e.m, s, t, top-2.95, 2.37, '#9a9d96')
            glazing = Edge(e.m, s, t)
            glazing.wall(.021, top-2.31, 1.51, '#485560')
            for u in (0., glazing.length/2):
                glazing.box(u, .055, top-1.55, .064, .066, 1.57, IVORY)
            glazing.wall(.045, top-2.36, .068, PORCELAIN)
            glazing.wall(.033, top-2.95, .18, IVORY)
            e.m.mesh([e.p(center,.24,top-2.95), _up(t,top-2.95), _up(s,top-2.95)],
                     [(0,1,2)], CONCRETE)
            _quad(e.m, IVORY, _up(s,top-.59), _up(t,top-.59), _up(q,top-.59), _up(p,top-.59))
            _line(e.m, p, q, top-.59, .74, BRICK)
            _line(e.m, p, q, top+.15, .13, IVORY)
            e.m.mesh([e.p(center, .24, top+.19), _up(p, top+.19), _up(q, top+.19)],
                     [(0, 1, 2)], TILE)
            if j in (2,8):
                e.m.cylinder(_up(s, top-1.755), .165, 2.45, PORCELAIN)

def _stair_end(e, base, deck, color):
    """Solid salmon stair end with white belts and narrow corner windows."""
    height = deck-base
    e.wall(.034, base+.26, height-.26, color)
    for level in range(int(height/FLOOR)):
        z = base+level*FLOOR
        if level:
            e.box(e.length*.5, .125, z+.13, e.length, .31, .84, PORCELAIN)
            e.wall(.29, z+.07, .11, IVORY)
        for p in (1.12, e.length-1.12):
            e.face(p, .054, z+.88, 1.22, 1.83, IVORY)
            e.face(p, .07, z+.97, 1.05, 1.64, GLASS[0])
            e.face(p, .083, z+.97, .065, 1.64, CONCRETE)
            e.face(p, .086, z+2.19, 1.05, .067, CONCRETE)


def _cut_end(ring, axis, limit, sign):
    """Cut a terrace perpendicular to the long axis, retaining curved sides."""
    result = []
    for a, b in pairwise(ring+[ring[0]]):
        x, y = (sign*(axis.local(p)[0]-limit) for p in (a, b))
        if x >= 0:
            result.append(a)
        if x*y < 0:
            result.append(tuple(v+(w-v)*x/(x-y) for v, w in zip(a, b)))
    return result


def _roof_bank(m, ring, axis, deck, brick, *, panels=True):
    """Stair towers flank the central collectors. Fit along the roof chord."""
    stations = [axis.local(p)[0] for p in ring]
    a, b = min(stations), max(stations)

    def across(u):
        ds = []
        for s, t in pairwise(ring+[ring[0]]):
            x, d = axis.local(s)
            y, f = axis.local(t)
            if min(x, y) <= u < max(x, y):
                ds.append(d+(u-x)*(f-d)/(y-x))
        return max(ds), min(ds)

    for u in (a+2.8, b-2.8):
        front, back = across(u)
        depth = min(8.5, front-back-1.1)
        edge = Edge(m, axis.p(u-2.25, (front+back+depth)*.5),
                    axis.p(u+2.25, (front+back+depth)*.5))
        _head(edge, deck, 2.25, 4.5, depth, 2.53, brick)
        edge.box(2.25, -depth*.5, deck+2.22, 4.55, depth+.06, .41, IVORY)
    if not panels:
        return
    length = b-a-12.
    count = max(2, round(length/3.8))
    for j in range(count):
        start = a+6+j*length/count
        end = start+length/count-.085
        front, back = across((start+end)*.5)
        mid = (front+back)/2
        for offset in (-3., 0., 3.):
            d = mid+offset
            _quad(m, '#536270', axis.p(start, d+1.17, deck+.33),
                  axis.p(end, d+1.17, deck+.33), axis.p(end, d-1.17, deck+1.48),
                  axis.p(start, d-1.17, deck+1.48))
            axis.box((start+end)*.5, d-1.17, deck+.72, end-start, .09, 1.44, IRON)
            axis.box((start+end)*.5, d+1.17, deck+.21, end-start, .085, .33, TILE)


def _open_link(m, outline, base, deck, floors, brick):
    """An open oval gallery surrounds a light well between the two wings."""
    xs, ys = zip(*outline)
    cx, cy = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2
    inner = [(cx+(x-cx)*.69, cy+(y-cy)*.66) for x, y in outline]
    for j, (a, b) in enumerate(pairwise(outline+[outline[0]])):
        c, d = inner[(j+1) % len(inner)], inner[j]
        # Floor plates on the straight north and south edges join the
        # wings. Avoid putting a second wall across the gallery entrances.
        joined = dist(a, b) > 7 and abs(b[0]-a[0]) > abs(b[1]-a[1])
        foot = min(base, m.ground(*a))-.18
        m.box((*a, (foot+deck)/2), (.24, .24, deck-foot), PORCELAIN)
        for level in range(floors+1):
            z = base+level*FLOOR if level < floors else deck
            _quad(m, TILE, *(_up(q, z) for q in (a, b, c, d)))
            _quad(m, SHADE, *(_up(q, z-.23) for q in (d, c, b, a)))
            for p, q in (((c, d),) if joined else ((a, b), (c, d))):
                _line(m, p, q, z-.23, .36, PORCELAIN)
                _line(m, p, q, z+.13, .62, brick)
                _line(m, q, p, z-.23, .98, CONCRETE)
                _line(m, p, q, z+.75, .10, PORCELAIN)
                _line(m, p, q, z+.96, .055, IRON)


def _terrace_end(e, n, low, high, level):
    """Short side returns with white corner piers and stepped balcony edges."""
    if e.length < 4.4:
        return
    for u in (.135, e.length-.135):
        e.box(u, .061, (low+high)/2, .27, .18, high-low, PORCELAIN)
    if level and e.length > 6.5:
        # The last room opens onto an uncovered terrace. The service pipe
        # and condenser are visible on the upper setbacks in the 27.7 s view.
        u = e.length-1.12 if e.y < 0 else 1.12
        if n in (8,10) or level == 1:
            _condenser(e, u, low+1.77)
        e.box(u+.41, .079, (low+high)/2, .074, .103, high-low, IVORY)
        if level >= 2:
            x = e.length-u
            e.face(x, .023, low+.72, .674, 1.62, IVORY)
            e.face(x, .031, low+.81, .56, 1.44, GLASS[2])
            e.face(x, .044, low+1.88, .57, .063, TILE)


def _corner_wall(m):
    """Short planted retaining curve by the west end of no. 4 (16.6 s)."""
    # Keep the existing gap to the street and stop short of the side path.
    run = [(-1343.95, 212.6), (-1344.23, 211.24), (-1344.02, 209.76),
           (-1343.35, 208.32), (-1342.28, 207.22), (-1340.97, 206.51),
           (-1339.4, 206.15), (-1336.35, 205.96), (-1332.25, 205.73),
           (-1328.52, 205.56), (-1325.75, 205.47)]
    tones = ('#655d56', '#736960', '#84786a', '#564f49', '#7e7164')
    for k, (a, b) in enumerate(pairwise(run)):
        e = Edge(m,a,b)
        u = e.length/2
        ground = m.ground(*e.p(u, .18)[:2])
        top = ground+1.1
        e.box(u, 0, ground+.12, e.length+.09, .46, 1.92, '#51473d')
        e.box(u, 0, top, e.length+.09, .49, .12, '#918478')
        m.barriers.append((e.p(u, 0, ground+.12), (e.length+.09, .46, 1.92), e.yaw))
        for row in range(4):
            count = max(2, round(e.length/.47)+row%2)
            for i in range(count):
                t = (i+.5)*e.length/count
                e.box(t, .23, top-.195-.265*row, e.length/count-.025, .058, .242,
                      tones[(k+2*row+3*i) % len(tones)])
        # Low irregular shrubs behind the coping.
        for j in range(ceil(e.length/.52)):
            t = (j+.5)*e.length/ceil(e.length/.52)
            x,y,_ = e.p(t,-.43)
            bottom = min(top-.25, m.ground(x,y)-.1)
            crown = top+.55+.13*sin(19*k+3*j)
            color = ('#496537','#556f3b','#405933')[(k+j)%3]
            m.cylinder((x,y,(bottom+crown-.17)/2), .4, crown-.17-bottom, color, 7)
            for s in range(3):
                angle = j+3.12*k+s*2.095
                cx,cy = x+.19*cos(angle), y+.19*sin(angle)
                h = crown+.1*sin(angle*3.78)
                ring = [(cx+.32*cos(i*pi/3),cy+.32*sin(i*pi/3),h-.18) for i in range(6)]
                upper = [(cx+.19*cos(i*pi/3+.3),cy+.19*sin(i*pi/3+.3),h+.04)
                         for i in range(6)]
                m.mesh(ring+upper, [(i,(i+1)%6,6+(i+1)%6,i+6) for i in range(6)]
                       + [tuple(range(6,12))], ('#628247','#587b39','#486735')[s])



def _terraces(m, n, ring, base, floors, brick, entries):
    """Lake-side wings step back on their upper floors. The plinth and
    landings retain the surveyed footprint. The recesses are visual only."""
    if n == 4:
        _corner_wall(m)
    if n == 8:
        wings = (ring[:11], ring[16:22])
        link = ring[10:17]+ring[21:]
    elif n == 10:
        wings = (ring[:4]+ring[22:], ring[13:18])
        link = ring[3:14]+ring[17:23]
    else:
        wings = (ring,)
    deck = base+floors*FLOOR+.67
    if len(wings) > 1:
        _open_link(m, link, base, deck, floors, brick)
    perimeters = [[Edge(m, a, b) for a, b in pairwise(wing+[wing[0]])]
                  for wing in wings]
    _landings(m, [e for edges in perimeters for e in edges], entries)
    for outline, perimeter in zip(wings, perimeters):
        # Endpoints of the long axis, from the cadastral polygon.
        west, east = min(outline), max(outline)
        if n in (8, 10):
            east = (east[0], west[1])
        else:
            i, j = {1: (0, 16), 2: (0, 18), 3: (3, 13), 4: (1, 7),
                    5: (1, 3), 6: (1, 5), 7: (1, 4)}[n]
            west, east = ring[i], ring[j]
        axis = Edge(m, west, east)
        stations = [axis.local(p)[0] for p in outline]
        start, end = min(stations), max(stations)
        steps = 3 if n in (8, 10) else 2
        for level in range(steps+1):
            count = floors-steps if level == 0 else 1
            low = base if level == 0 else base+(floors-steps+level-1)*FLOOR
            high = low+count*FLOOR if level < steps else deck
            face = outline
            edges = perimeter
            if level:
                face = _cut_end(outline, axis, start+level*(5.2 if steps == 3 else 6.4), 1)
                if steps == 2:
                    face = _cut_end(face, axis, end-level*6.4, -1)
                edges = [Edge(m, a, b) for a, b in pairwise(face+[face[0]])]
            m.mesh([_up(p, high) for p in face], _roof(face), '#d2c4b9')
            spans = [1.27 if abs(e.x*axis.x+e.y*axis.y) > .63 else .39 for e in edges]
            _trim_joints(edges, spans)
            for k, e in enumerate(edges):
                width = spans[k]
                nxt = (k+1) % len(edges)
                if not level:
                    ground = min(m.ground(*e.a), m.ground(*e.b),
                                 m.ground(*e.p(e.length*.5, 0)[:2]))
                    bottom = min(base-.65, ground-1.)
                    e.wall(0, bottom, low-bottom, '#a89b91')
                    if n == 1 and k in (22, 23, 24):
                        if k == 23:
                            _bookshop(e, low)
                        else:
                            _track_stairs(e, low, -1 if k == 22 else 1)
                    elif n == 4 and k in (0, 1):
                        # The west end is a blind pink panel. The recessed
                        # south side sits on white piers above the planting.
                        e.wall(.018, bottom, low-bottom, '#bc8980' if k == 0 else '#8d867d')
                        if k == 1:
                            for j in range(5):
                                u = .21+(e.length-.42)*(j+.5)/5
                                e.face(u, .04, low-2.45, 2.75, 2.26, RECESS)
                                for sign in (-1,1):
                                    e.face(u+sign*.463, .055, low-2.45, .077, 2.26, SHADE)
                        for j in range(2 if k == 0 else 6):
                            u = .21+(e.length-.42)*j/(1 if k == 0 else 5)
                            e.box(u, .14, (low+bottom)/2, .38, .33, low-bottom, PORCELAIN)
                    elif low-ground > 1.95 and e.length > 5.5:
                        # Half-basement on the track and lake slopes.
                        slots = max(1, round(e.length/3.85))
                        for j in range(slots):
                            u = (j+.5)*e.length/slots
                            if e.clear_gate(u):
                                e.face(u, .03, low-1.92, 1.7, 1.18, IVORY)
                                e.face(u, .047, low-1.81, 1.51, .97, GLASS[0])
                                e.face(u, .065, low-1.81, .061, .97, IVORY)
                        e.wall(.018, low-.51, .45, CONCRETE)
                e.wall(0, low, high-low, brick)
                if width <= .7:
                    _terrace_end(e, n, low, high, level)
                if width > .7:
                    _rooms(e, n, low, count, width, brick, k+13*n, raised=bool(level))
                    for p in (.12+e.trim[0], e.length-.12-e.trim[1]):
                        foot = low if level or not e.clear_gate(p) else min(
                            low, m.ground(*e.p(p, width)[:2])-.14)
                        if e.length > 1.2 and (level or (e.clear_gate(p) and
                                _kerb_clearance(e, p, width))):
                            e.box(p, width-.105, (foot+high)/2, .165, .18, high-foot, IVORY)
                for i in range(1, count+1):
                    z = high if i == count else low+i*FLOOR
                    rail = not (level == steps and i == count)
                    _gallery(e, rail and width > .7, z, e.length, width, n, SHADE)
                    if width <= .7 or not rail:
                        e.wall(width+.012, z-.34, .47, PORCELAIN)
                        end_color = brick if steps == 3 and rail else IVORY
                        e.wall(width+.017, z+.13, .55, end_color)
                        e.wall(width+.02, z+.68, .08, PORCELAIN)
                        e.wall(width+.021, z-.22, .123, CERAMIC)
                        _line(m, e.p(e.length, width), e.p(0, width), z, .68, CONCRETE)
                    _corner(m, e, edges[nxt], e.b, width, spans[nxt], z,
                            True, IVORY, True)
                    if not rail:
                        _quad(m, TILE, e.p(0, width, z+.68), e.p(e.length, width, z+.68),
                              e.p(e.length, width-.15, z+.68), e.p(0, width-.15, z+.68))
            if level == steps:
                _roof_bank(m, face, axis, deck, brick, panels=n <= 7)


def _block(m, n, points, plot, entries):
    # Preserve the OSM start vertex. The signed-turn and wing indices below
    # describe the CCW outlines in the pinned base, including the tiny arcs.
    ring = [tuple(p) for p in points[:-1]]
    if points[-1] != points[0]:
        raise ValueError('宿舍轮廓未闭合')
    edges = [Edge(m, a, b) for a, b in pairwise(ring+[ring[0]])]
    base = plot['base']+.44
    floors = int(plot['floorsHint'])
    if n <= 10:
        _terraces(m, n, ring, base, floors, '#d99c92' if n <= 7 else '#dfa095', entries)
        return
    deck = base+FLOOR*floors+.67
    # Match the highest continuous surface in architecture-roof-<way>.
    m.mesh([_up(p, deck) for p in ring], _roof(ring), '#b7ada4')
    brick = SALMON if n >= 20 else '#ca8476' if n in (14, 17) else ROSE
    links = {14: (1, 5, 11, 15), 17: (2, 10)}.get(n, ())
    _landings(m, edges, entries)
    spans = []
    for k, e in enumerate(edges):
        long = e.length >= 5.8 and abs(e.x) > .57
        if k in links:
            depth = .68
        elif long:
            depth = 1.18 if n < 20 else 1.04
        elif n < 20 and e.length < 3.4:
            depth = .67
        else:
            depth = .27
        # The low service block 1207105385 abuts the two gable walls.
        e.shared = (n, k) in ((22, 1), (23, 4))
        spans.append(0. if e.shared else depth)

    _trim_joints(edges, spans)
    for k, e in enumerate(edges):
        width = spans[k]
        length = e.length
        center = .5*length
        ground = min(m.ground(*e.p(center, 0)[:2]), m.ground(*e.a), m.ground(*e.b))
        low = min(ground-1.25, base-1.04)
        color = PORCELAIN if n in (14, 17) and width < .5 else brick
        e.wall(0, low, base-low, '#9a8b7c')
        if e.shared:
            e.wall(0, base, deck-base, color)
            continue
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
        elif width < .5 and length > 8.5 and n >= 20:
            _stair_end(e, base, deck, brick)
        else:
            if not (n in (14, 17) and width < .5 and e.y < -.6):
                _rooms(e, n, base, floors, width, brick, k+13*n)
        if n in (14, 17) and width < .5 and e.length > 5.5:
            if e.y < -.6:
                e.box(length*.79, .053, (base+deck)*.5, .48, .178, deck-base, PORCELAIN)
            for i in range(floors-1):
                e.face(center, .018, base+FLOOR*i+.21, length-.78, 2.63, brick)
        nxt = (k+1) % len(edges)
        for i in range(1, floors+1):
            roof = i == floors
            z = deck if roof else base+i*FLOOR
            gallery = not roof and width > .7
            tone = SALMON if n >= 20 else IVORY
            _gallery(e, gallery, z, length, width, n, SHADE)
            if spans[nxt]:
                _corner(m, e, edges[nxt], e.b, width, spans[nxt], z,
                        gallery and spans[nxt] > .7, tone, n <= 10 or n == 19)
            if not gallery and not roof and n < 20:
                e.wall(.041, z-.20, .38, PORCELAIN)
        # Low two-sided coping with a thin light rim.
        rim = .64 if n >= 20 or k in links else 1.08
        e.wall(.016, deck, rim-.10, brick if n >= 20 else IVORY)
        _line(m, e.b, e.a, deck, rim, '#998f87')
        e.wall(.022, deck+rim-.10, .10, PORCELAIN)
        _quad(m, TILE, e.p(0, .045, deck+rim), e.p(length, .045, deck+rim),
              e.p(length, -.19, deck+rim), e.p(0, -.19, deck+rim))
        if k in links or length < 6.5:
            continue
        # End piers, downpipes and upper head band.
        height = deck-base
        if width > .7:
            for p in (.13+e.trim[0], length-.13-e.trim[1]):
                # End piers may share a landing with the next facade.
                foot = base+FLOOR if not _kerb_clearance(e, p, width) or any(dist(e.p(p, width), f.p(g, .66)) < 1.87
                    for f in (edges[k-1], e, edges[nxt]) for g in f.gates) else min(
                        base-.1, m.ground(*e.p(p, width)[:2])-.17)
                e.box(p, width-.105, (foot+deck)*.5, .16, .18, deck-foot, tone)
            e.wall(.03, deck-.68, .46, SHADE)
        if length > 12 and e.clear_gate(length-.38):
            e.box(length-.38, .092, base+height*.5, .10, .13, height, '#a09585')
            for i in range(floors):
                e.face(length-.38, .17, base+FLOOR*i+.80, .142, .074, IRON)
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


def _annex(m, plot, supports):
    """Flush end walls at the existing shared boundaries of 22 and 23."""
    # The two short edges already have a full-height common wall. Only
    # rebuild the exposed east/west sides, set back from adjoining balconies.
    ring = [(x, -z) for x, z in reversed(plot['shape'][0][0])]
    edges = [Edge(m, a, b) for a, b in pairwise(ring+[ring[0]])]
    _landings(m, edges, supports, keep_steps=True)
    # Match architecture-balcony (.86, 4.01, 7.16, 10.31) and the original
    # roof supports (13.84 deck, 14.34 rim, 17.12 stair cap).
    base = plot['base']+.23
    deck = base+5*FLOOR+.38
    m.mesh([_up(p, deck) for p in ring], _roof(ring), '#b7ada4')
    for k in (1, 3):
        edge = edges[k]
        low = min(base, m.ground(*edge.a), m.ground(*edge.b))-1.4
        edge.wall(0, low, base-low, '#9a8b7c')
        edge.wall(0, base, deck-base, SALMON)
        # Trim the entire slab, not just the outer rail, where the east
        # galleries return into the two neighbouring wings.
        setback = 1.18 if k == 1 else .34
        e = Edge(m, edge.p(setback, 0), edge.p(edge.length-setback, 0))
        e.gates = [u-setback for u in edge.gates]
        # Keep the remaining short entry clear below the first gallery.
        e.flights = [(a-setback, b-setback) for a, b in edge.flights]
        for name, triangles in supports.items():
            if 'apron' in name:
                us, ds = zip(*(e.local(p) for tri in triangles for p in tri))
                if min(ds) < 1.5 and max(ds) > .5:
                    e.flights.append((min(us), max(us)))
        width = 1.25
        # Use the straight balcony family without the central stair band.
        _rooms(e, 0, base, 5, width, SALMON, 23+k)
        for i in range(1, 6):
            z = base+i*FLOOR if i < 5 else deck
            _gallery(e, i < 5, z, e.length, width, 22, SHADE)
            for s in (0, e.length):
                a, b = e.p(s, 0), e.p(s, width)
                if s == 0:
                    a, b = b, a
                _line(m, b, a, z-.25, .25, IVORY)
                if i < 5:
                    _balcony(m, b, a, z, .46, SALMON, True)
        for s in (.08, e.length-.08):
            foot = min(base, m.ground(*e.p(s, width)[:2]))-.13
            e.box(s, width-.10, (foot+deck)/2, .16, .18, deck-foot, PORCELAIN)
        edge.box(edge.length/2, -.14, deck+.25, edge.length-.08, .28, .50, IVORY)
    cx, cy = (sum(axis)/4 for axis in zip(*ring))
    head = Edge(m, (cx-2.2, cy-2.8), (cx+2.2, cy-2.8))
    head.box(2.2, -2.8, deck+1.55, 4.4, 5.6, 3.10, SALMON)
    head.box(2.2, -2.8, deck+3.17, 4.8, 6.0, .22, IVORY)
    head.face(2.2, .026, deck, 1.43, 2.38, IVORY)
    head.face(2.2, .045, deck, 1.25, 2.25, SLATE)
    for k in range(5):
        head.face(2.2, .056, deck+1.55+.10*k, .94, .045, IRON)


def build(m, geo):
    """Replace all ordinary Huashan residences in their game coordinate system."""
    outlines = {b['id']: b['xy'] for b in geo['buildings'] if b['id'] in IDS}
    plots = {e['id']: e['plot'] for e in m.site.world['entities'] if 'plot' in e}
    supports = _gate_meshes(m.arch)
    for number, ident in BLOCKS.items():
        plot = plots['campus.plot.'+str(ident)]
        _block(m, number, outlines[ident], plot, supports[ident])
    annex = next((p for p in plots.values() if str(p.get('key')) == str(ANNEX_ID)), None)
    if annex is not None:
        _annex(m, annex, supports[ANNEX_ID])
