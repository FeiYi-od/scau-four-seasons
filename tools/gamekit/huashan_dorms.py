# SPDX-License-Identifier: MIT
"""Huashan residence exteriors. Local metres, X east, Y north, Z above datum.

Building footprints © OpenStreetMap contributors (ODbL). The game supplies
ground, roof and landing levels. Retained treads keep their original supports.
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


def _landings(m, edges, supports, *, number):
    # Reuse the game's remaining short entrance pads at their original height.
    for name, tris in supports.items():
        levels = defaultdict(list)
        for t in tris:
            levels[round(max(p[2] for p in t), 3)].append(t)
        # The original visible treads and their support must stay together.
        # Only project their upper edge onto the replacement facade.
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
        ordinal = int(name.split('-')[-2])
        lip = min(edge.local(p)[1] for p in points)
        if lip > .01:
            edge.box(u, lip*.5, z-.11, 2.88, lip+.035, .22, TILE)
        if number in _LAKE_SETBACKS:
            _terrace_door(edge, u, z)
        elif number in (8,10):
            _pair_door(edge, u, z, number, ordinal)
        elif number in (14,17,19):
            _north_door(edge, u, z, number, ordinal)
        elif 20 <= number <= 25:
            _south_door(edge, u, z)
        else:
            raise ValueError(f"未登记的宿舍入口 {number}.{ordinal}")


def _balcony(m, start, end, z, rise, color, rail):
    _line(m, start, end, z, rise, color)
    if rail:
        _line(m, start, end, z+rise+.32, .055, IRON)


def _parapet(e, u, d, z, w, h, cap, brick):
    # The game renders both sides. Reversing the same quad with a second
    # colour makes the front sparkle. Give the sill a real inside edge.
    e.box(u, d-.055, z+h*.5, w, .11, h, brick)
    e.box(u, d-.055, z+h+cap*.5, w+.016, .145, cap, PORCELAIN)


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
            for p in (front(t0), front(t1)):
                e.face(p, d0+.008, z, .052, 1.045, IRON)
        elif mode == 'brick':
            _parapet(e, (front(t0)+front(t1))*.5, d0, z, front(t1)-front(t0),
                     .82, .205, CLAY if group < 14 else RED_TILE)
        else:
            rise = .46 if group >= 20 else .56
            _balcony(m, a, b, z, rise, IVORY if group < 20 else SALMON, True)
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
            # A row of balcony doors over the hillside would imply entrances
            # without landings. Reserve the ground level for mapped doorways.
            if gallery and (i or raised or n in (1, 4)):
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


def _north_door(e, u, z, number, ordinal):
    """Frame the retained landing. No independent stair or projecting porch."""
    # Keep the opening in the back wall of the covered walk. In the two
    # connector faces of 14–16 the upper floor itself shelters the doorway.
    link = number == 14 and ordinal in (3,6)
    w = 2.66 if link else 2.42
    jamb = SALMON if number == 19 else PORCELAIN
    e.face(u, .091, z, w+.17, 2.53, RECESS)
    for side in (-1,1):
        e.box(u+side*(w/2+.09), .142, z+1.27, .19, .26, 2.54, jamb)
        e.face(u+side*w/4, .11, z+.045, w/2-.095, 2.075, GLASS[2])
        e.face(u+side*w/4, .145, z+.06, w/2-.095, .22, IRON)
        e.box(u+side*.115, .17, z+1.14, .033, .044, .57, IVORY)
    e.face(u, .117, z+2.20, w-.1, .24, GLASS[3])
    e.box(u, .23, z+2.55, w+.48, .51, .13, IVORY)
    e.box(u, .57, z+2.716, .67, .24, .052, '#fff4d7')


def _link_bay(e, base, floors, deck, curved, *, lower=False):
    """The gaps between parallel bars are open above the ground-floor lobby."""
    m = e.m
    # The fly-through shows a continuous parapet alternating with short
    # horizontal metal grilles. The space behind each panel is open to sky.
    a, b = e.trim[0], e.length-e.trim[1]
    width = b-a
    e.wall(0, base, FLOOR, '#88746d')
    for u in (a+.105, a+width*.23, b-.105):
        foot = min(base, m.ground(*e.p(u, .381)[:2])-.14)
        e.box(u, .381, (foot+deck)/2, .39, .45, deck-foot, PORCELAIN)
    for level in range(1, floors):
        z = base+level*FLOOR
        for j in range(5):
            u = a+width*(j+.5)/5
            step = width/5
            e.box(u, .292, z+.42, step*.67, .16, .85, BRICK)
            e.box(u, .292, z+.865, step*.67, .18, .041, CLAY)
            for k in range(5):
                e.box(u, .292, z+.095+k*.19, step, .059, .032, IRON)
        e.box((a+b)/2, .3, z+1.02, width, .083, .066, IRON)
    if not curved:
        return
    # At 27.7 s each of the two west-facing bridges has a round, glazed
    # first storey over a sheltered approach. Both have a brick patio rim.
    radius = min(4.88, width*.354)
    center = (a+b)*.5
    top, sill = base+2*FLOOR, base+FLOOR-.23
    if lower:
        top, sill = base+FLOOR, base-.23
    for j in range(16):
        def arc(k,r):
            return e.p(center-r*cos(k*pi/16), .48+r*sin(k*pi/16))
        p, q = arc(j,radius), arc(j+1,radius)
        s, t = arc(j,radius-.23), arc(j+1,radius-.23)
        glass = Edge(m, s, t)
        glass.wall(0, sill, top-sill-.24, '#b4b3a9')
        glass.wall(.022, sill+.55, 1.93, GLASS[(j//3)%len(GLASS)])
        glass.wall(.048, sill+.50, .068, PORCELAIN)
        glass.wall(.048, sill+2.01, .045, TILE)
        for u in (0, glass.length*.5):
            glass.box(u, .056, sill+1.51, .052, .075, 1.97, IVORY)
        _line(m, p, q, sill-.08, .19, PORCELAIN)
        _line(m, p, q, top-.31, .33, IVORY)
        _line(m, p, q, top+.02, .86, BRICK)
        _line(m, p, q, top+.88, .085, PORCELAIN)
        m.mesh([e.p(center,.48,top), _up(p,top), _up(q,top)], [(0,1,2)], TILE)
        m.mesh([e.p(center,.48,sill), _up(q,sill), _up(p,sill)], [(0,1,2)], CONCRETE)
        if j in (3,13):
            # Integrated supports run all the way down to grade.
            foot = m.ground(*s[:2])-.12
            m.cylinder(_up(s, (foot+top)/2), .205, top-foot, IVORY, 12)


def _north_roofs(m, n, edges, deck):
    """Solar banks, one transverse service room on each of the staggered bars."""
    if n == 19:
        # At 23.65 s four closely spaced rows terminate at two transverse
        # service rooms. The end terraces extend beyond these rooms.
        e = edges[12]
        for u in (-4.7, e.length+5.1):
            bay = Edge(m, e.p(u-2.22,-2.95), e.p(u+2.22,-2.95))
            _head(bay, deck, 2.22, 4.44, 8.08, 2.65, ROSE, False)
            bay.box(2.22,-4.04,deck+2.48,4.59,8.26,.37,IVORY)
            for p in (.21,4.23):
                bay.box(p,-4.05,deck+1.17,.22,8.19,2.35,IVORY)
        for i in range(4):
            d = 1.08-2.94*i
            _collectors(Edge(m,e.p(0,d),e.p(e.length,d)), deck, .5, e.length-.35)
        for u in (-1.45, e.length+.9):
            m.cylinder(e.p(u,-2.36,deck+.94),.81,1.88,CONCRETE,12)
            m.cylinder(e.p(u,-2.36,deck+1.93),.86,.10,IVORY,12)
        return
    # Stations run along a surveyed side of each bar. Reverse the north
    # edges so all collectors face the same way. Depth differs on each wing.
    bars = {14: ((8,12.,3), (14,10.,3), (18,6.5,2)),
            17: ((5,9.5,3), (13,9.5,3))}
    for k, depth, rows in bars[n]:
        edge = edges[k]
        if edge.x < 0:
            edge = Edge(m, edge.p(edge.length,-depth),edge.p(0,-depth))
        u = edge.length*.52
        roof = Edge(m,edge.p(0,-.6),edge.p(edge.length,-.6))
        _head(roof, deck, u, 4.82, depth-1.2, 2.37, ROSE, False)
        roof.box(u, .02, deck+2.24, 4.88, .21, .29, PORCELAIN)
        for side in (-1,1):
            roof.box(u+side*2.31, .05, deck+1.12, .21, .19, 2.23, PORCELAIN)
        tanks = (n,k) == (14,14)
        for i in range(rows):
            d = 1.70-depth*(i+.5)/rows+1.27
            bank = Edge(m,edge.p(0,d),edge.p(edge.length,d))
            _collectors(bank,deck,.85,u-2.97)
            if not tanks:
                _collectors(bank,deck,u+2.97,edge.length-.86)
        if tanks:
            for i in range(4):
                t = u+4.4+2.61*i
                for h,r,height,color in ((1.,1.,2.,'#abaea9'),(2.04,1.045,.10,IVORY),
                                          (.78,1.017,.048,SLATE),(1.56,1.017,.04,SLATE)):
                    m.cylinder(edge.p(t,-4.25,deck+h),r,height,color,12)


def _nineteen_rail(e, base, width):
    """Tile planters, round pink supports and the metal rail in the 19 photo."""
    m = e.m
    pitch = e.length/max(1,round(e.length/3.86))
    for i in range(round(e.length/pitch)):
        u = pitch*(i+.5)
        if any(abs(u-g)<pitch*.5+1.46 for g in e.gates):
            continue
        low = min(base-.2,m.ground(*e.p(u,width)[:2])-.12)
        w = pitch-.49
        e.box(u,width-.19,(low+base+.69)/2,w,.39,base+.69-low,'#dad3be')
        e.box(u,width-.19,base+.713,w+.07,.45,.056,PORCELAIN)
        for k in range(3):
            e.box(u,width-.014,base+.83+.13*k,w,.035,.038,IRON)
        for sign in (-1,1):
            e.box(u+sign*w/2,width-.014,base+.89,.052,.065,.43,IRON)
            e.box(u+sign*w*.28,width-.19,base+.78,.67,.21,.15,'#688644')


def _north_dorm(m, n, ring, edges, base, floors, entries, *, front=None):
    """14–18 around Xiyuan and the long single lakeside block 19."""
    _landings(m, edges, entries, number=n)
    links = {14: {1:15, 5:11}, 17: {2:10}, 19: {}}[n]
    both = set(links) | set(links.values())
    deck = base+floors*FLOOR+.67
    # 19 has short end terraces on the last storey. Retain the full
    # footprint on the ground, including its small rounded west return.
    outline = ring
    if n == 19:
        axis = edges[12]
        outline = _cut_end(ring, axis, -9.6, 1)
        outline = _cut_end(outline, axis, axis.length+9.7, -1)
        m.mesh([_up(p,deck-.67-FLOOR) for p in ring], _roof(ring), TILE)
    m.mesh([_up(p,deck) for p in outline], _roof(outline), '#c0b8ae')
    for side,back in links.items():
        e,f = edges[side],edges[back]
        for i in range(1,floors):
            z = base+i*FLOOR
            pts = [e.a,e.b,f.a,f.b]
            _quad(m,TILE,*[_up(p,z) for p in pts])
            _quad(m,CONCRETE,*[_up(p,z-.36) for p in reversed(pts)])
    for section in range(2 if n == 19 else 1):
        walls = edges if not section else [Edge(m,a,b) for a,b in pairwise(outline+[outline[0]])]
        count = 1 if section else floors-1 if n == 19 else floors
        bottom = base if not section else base+(floors-1)*FLOOR
        high = deck if n != 19 or section else bottom+count*FLOOR
        spans = [.52 if k in both else 1.31 if abs(e.x)>.65 and e.length>5.95
                 else .29 for k,e in enumerate(walls)]
        _trim_joints(walls,spans)
        for k,e in enumerate(walls):
            width = spans[k]
            gallery = width>.7
            length = e.length
            center = length*.5
            color = ROSE if n == 19 else '#d89082'
            if front and k == 4:
                front(e, bottom, count, high)
                continue
            if not section and not (front and k in (5, 6, 7, 8)):
                low = min(m.ground(*e.a),m.ground(*e.b),bottom)-.55
                e.wall(0,low,bottom-low,'#9e8f81')
            if k in both:
                _link_bay(e,bottom,count,high, n == 14 and k in links, lower=bool(front and k==5))
            elif gallery:
                e.wall(0,bottom,high-bottom,color)
                _rooms(e,n,bottom,count,width,color,k+13*n,raised=bool(section))
                for u in (.14+e.trim[0],length-.14-e.trim[1]):
                    if section or e.clear_gate(u):
                        foot = bottom if section else min(bottom,m.ground(*e.p(u,width)[:2])-.12)
                        e.box(u,width-.11,(foot+high)/2,.23,.23,high-foot,PORCELAIN)
                if n == 19 and not section and e.x < 0:
                    _nineteen_rail(e,bottom,width)
            else:
                # The white frame and unpierced top panel on the west gables
                # are particularly clear at 24.1–26.9 s.
                e.wall(0,bottom,high-bottom,PORCELAIN)
                if length>1.3:
                    for level in range(count if n == 19 else count-1):
                        z = bottom+level*FLOOR
                        e.face(center,.041,z+.22,length-.48,FLOOR-.43,color)
                        if n != 19 and length > 6:
                            e.face(length*.79,.055,z+.21,.38,FLOOR-.4,PORCELAIN)
            nxt = (k+1)%len(walls)
            for i in range(1,count+1):
                z = high if i == count else bottom+i*FLOOR
                rail = i != count or (n == 19 and not section and
                                        (k in (1,9,10,14,15,16) or 2 <= k <= 8))
                _gallery(e, rail and gallery, z, length, width, n, SHADE)
                if rail and not gallery and k not in both and n == 19 and i == count:
                    e.wall(width+.01,z,.67,ROSE)
                    e.wall(width+.02,z+.67,.09,IVORY)
                _corner(m,e,walls[nxt],e.b,width,spans[nxt],z,
                        rail and (gallery or spans[nxt]>.7),IVORY,True)
            if high == deck:
                e.box(center, .03, deck+.46, length, .16, .92, IVORY)
                e.face(center,.128,deck+.32,length,.34,CERAMIC)
                e.box(center, .04, deck+.947, length, .21, .074, PORCELAIN)
    _north_roofs(m,n,edges,deck)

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
    """Follow the actual oval (8/9) and the east arc with a west notch (10/11)."""
    xs, ys = zip(*outline)
    cx, cy = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2
    # Same width as the gallery where it meets each wing. Keep both long
    # chords open. The intervening void continues through the roof.
    inner = [(cx+(x-cx)*.79, cy+(y-cy)*.72) for x,y in outline]
    if len(outline) == 17:
        # 10/11: offset the six corners of the western recess towards the
        # building interior. Radial scaling would invert both short returns.
        for i,dy in enumerate((-1.46,1.46,1.46,-1.27,-1.27,1.27),11):
            x,y = outline[i]
            inner[i] = x+1.68,y+dy
    for j, (a,b) in enumerate(pairwise(outline+[outline[0]])):
        c, d = inner[(j+1) % len(inner)], inner[j]
        if min(_cross(a,b,c),_cross(a,c,d)) <= 0:
            raise ValueError('华山连廊内圈交叉')
        joined = abs(b[0]-a[0]) > 7
        foot = min(base, m.ground(*a))-.18
        if j % 2 == 0 or joined:
            m.box((*a, (foot+deck)/2), (.27,.27,deck-foot), PORCELAIN)
        for level in range(floors+1):
            z = base+level*FLOOR if level < floors else deck
            _quad(m, TILE, *(_up(q,z) for q in (a,b,c,d)))
            _quad(m, SHADE, *(_up(q,z-.34) for q in (d,c,b,a)))
            # The school's east-facing photo shows masonry panels separated
            # by three rails on the outside. The light well has a solid rim.
            for p,q in (((c,d),) if joined else ((a,b),(c,d))):
                _line(m,p,q,z-.34,.41,PORCELAIN)
                e = Edge(m,p,q)
                e.wall(.012,z-.25,.105,CERAMIC)
                if level == 0:
                    continue
                if level == floors or p == c:
                    _line(m,p,q,z+.07,.69,brick)
                    e.box(e.length/2,0,z+.81,e.length,.16,.1,PORCELAIN)
                    if level == floors:
                        e.box(e.length/2,0,z+.99,e.length,.065,.055,IRON)
                else:
                    w = .54*e.length
                    e.box(.5*w,0,z+.42,w,.125,.7,brick)
                    e.box(.5*w,0,z+.79,w,.15,.06,TILE)
                    for h in (.27,.51,.75,.97):
                        _line(m,p,q,z+h,.048,IRON)
                    e.box(w,0,z+.54,.064,.068,.94,IRON)


def _pair_door(edge, u, z, number, ordinal):
    """Keep the supplied landing centre and elevation, including the inner courts."""
    # The campus approaches end at 08-09.3 and 10-11.2. Door leaves,
    # glazing and offsets beyond the surveyed pads are visual estimates.
    main = (number,ordinal) in ((8,3),(10,2))
    w = 3.34 if main else 2.86
    edge.face(u,.08,z,w,2.67,RECESS)
    for s in (-1,1):
        edge.box(u+s*(w/2-.119),.14,z+1.325,.238,.30,2.65,PORCELAIN)
        edge.face(u+s*.526,.096,z+.09,1.01,2.16,GLASS[1])
        edge.face(u+s*.526,.114,z+.18,1.01,.16,IRON)
        edge.face(u+s*.526,.114,z+1.91,1.01,.065,IVORY)
        edge.box(u+s*.126,.155,z+1.10,.046,.074,.48,TILE)
        if main:
            edge.face(u+s*1.242,.105,z+.12,.34,2.1,GLASS[2])
    edge.face(u,.12,z+2.28,w-.48,.24,GLASS[3])
    edge.face(u,.15,z+.035,.058,2.48,IVORY)
    edge.box(u,.86,z+2.665,w+.35,1.81,.17,PORCELAIN)
    edge.box(u,1.782,z+2.64,w+.35,.052,.142,CLAY)
    edge.box(u,.8,z+2.565,.81,.22,.043,'#f1e8cc')


def _pair_head(axis, u, d, deck, brick):
    # Low flat housings on the clear tiled roof. The ends have white
    # corner bands and a raised rim, with no bank of solar collectors.
    e = Edge(axis.m, axis.p(u-2.06,d+4.31), axis.p(u+2.06,d+4.31))
    e.box(2.06,-4.31,deck+1.18,4.12,8.62,2.36,brick)
    for x in (.14,3.98):
        for y in (-.145,-8.475):
            e.box(x,y,deck+1.17,.32,.33,2.34,PORCELAIN)
    e.box(2.06,-4.31,deck+2.25,4.23,8.72,.32,PORCELAIN)
    e.box(2.06,-4.31,deck+2.39,4.27,8.77,.11,CERAMIC)
    e.box(2.06,-4.31,deck+2.463,4.01,8.48,.055,'#777373')
    e.face(1.19,.02,deck+.02,1.17,2.09,IVORY)
    e.face(1.19,.031,deck+.035,1.04,1.99,SLATE)
    e.face(2.97,.024,deck+1.09,.78,.81,GLASS[0])
    e.face(2.97,.033,deck+1.09,.046,.81,IVORY)


def _pair_roof(m, face, axis, deck, brick, n, north):
    # SCAU, 2022-09-13, https://www.thepaper.cn/newsDetail_forward_19891968
    # The long wings have an open drying deck and a crosswise head near
    # the oval. The video at 27.8 s shows two heads on each short wing.
    lo, hi = min(p[0] for p in face), max(p[0] for p in face)
    y0, y1 = min(p[1] for p in face), max(p[1] for p in face)
    cx = axis.a[0]
    mid = (y0+y1)*.5
    heads = (lo+3.45, (-968.9 if north else -959.7) if n == 8 else hi-3.45)
    for x in heads:
        _pair_head(axis,x-cx,axis.a[1]-mid,deck,brick)
    # Roof joints stop inside the parapet even at the 8/9 offset.
    for j in range(1,ceil((hi-lo)/3.2)):
        x = lo+3.2*j
        _quad(m,'#b2aaa2',(x-.019,y0+1.85,deck+.018),(x+.019,y0+1.85,deck+.018),
              (x+.019,y1-.26,deck+.018),(x-.019,y1-.26,deck+.018))
    if n == 8:
        for y in (mid-3.73, mid+3.73):
            for j in range(int((hi-lo)/4.2)):
                x = lo+2.1+4.2*j
                if all(abs(x-h)>2.55 for h in heads):
                    m.box((x,y,deck+.74),(.076,.076,1.48),IVORY)


def _pair_end(e, low, high, level, north):
    # In the 25.7-27.8 s west views the short walls are blind peach panels.
    # The rounded corner is on the left as seen from the lake.
    for u in (.148,e.length-.148):
        e.box(u,.075,(low+high)*.5,.296,.19,high-low,PORCELAIN)
    if e.y < 0 and level:
        u = e.length-1.09
        if level < 3 or north:
            _condenser(e,u,low+1.64)
        e.box(u+.49,.076,(low+high)*.5,.087,.102,high-low,IVORY)


def _pair_undercroft(e, bottom, base):
    """10/11: recessed glazing only where the slope exposes a full bay."""
    # The college locates its innovation centre in the 10/11 undercroft:
    # https://dzxy.scau.edu.cn/2020/0529/c9655a234343/page.htm
    # Trees obscure the glazing in the west view at 25.7 s. Bay spacing
    # follows the rooms above. Neither door positions nor stairs are inferred.
    m = e.m
    depth, foot, head = .56, base-2.83, base-.32
    count = max(1, round(e.length/3.86))
    pitch = e.length/count
    bays = []
    for i in range(count):
        # Leave a solid return at each end, wider than the recess so that
        # two perpendicular strips cannot cut through each other at a corner.
        a = max(.76, i*pitch+.19)
        b = min(e.length-.76, (i+1)*pitch-.19)
        if b-a < 2 or not all(e.clear_gate(u) for u in (a,(a+b)/2,b)):
            continue
        if all(m.ground(*e.p(a+(b-a)*j/8, d)[:2]) < foot-.09
               for j in range(9) for d in (0,-depth/2,-depth)):
            bays.append((a,b))
    if not bays:
        e.wall(0,bottom,base-bottom,'#ad9d90')
        return

    # Replace this section of the old opaque plinth. Everything stays
    # inside the footprint, including the sill and the column returns.
    def solid(a,b):
        # Carry the piers down to grade even where the retaining wall
        # under the windows is exposed on the downhill side.
        if b-a < .8:
            e.face((a+b)/2,0,bottom,b-a,head-bottom,IVORY)
        else:
            jamb = .28
            e.face(a+jamb/2,0,bottom,jamb,head-bottom,IVORY)
            e.face((a+b)/2,0,bottom,b-a-2*jamb,head-bottom,'#ad9d90')
            e.face(b-jamb/2,0,bottom,jamb,head-bottom,IVORY)

    e.wall(0,head,base-head,IVORY)
    last = 0
    for a,b in bays:
        solid(last,a)
        last = b
        for u in (a,b):
            _line(m,e.p(u,0),e.p(u,-depth),bottom,head-bottom,'#bdb3a6')
        _quad(m,SHADE,e.p(a,0,head),e.p(b,0,head),e.p(b,-depth,head),e.p(a,-depth,head))
        mid = (a+b)/2
        e.face(mid,-depth,bottom,b-a,foot+.61-bottom,'#918782')
        e.face(mid,-depth,foot+.61,b-a,head-foot-.61,GLASS[0])
        e.box(mid,-depth+.055,foot+.61,b-a,.11,.076,TILE)
        e.box(mid,-depth+.032,head-.47,b-a,.064,.052,SLATE)
        for j in (1,2,3):
            e.box(a+(b-a)*j/4,-depth+.038,(foot+.65+head)/2,
                  .059,.076,head-foot-.65,CONCRETE)
    solid(last,e.length)


def _pair_terraces(m, n, ring, base, floors, brick, entries):
    """Paired lake-front dorms. The OSM outlines group the two numbers."""
    ring = [tuple(p) for p in ring]
    if n == 8:
        wings = (ring[:11], ring[16:22])
        link = ring[10:17]+ring[21:]
    else:
        wings = (ring[:4]+ring[22:], ring[13:18])
        link = ring[3:14]+ring[17:23]
    deck = base+floors*FLOOR+.67
    _open_link(m,link,base,deck,floors,brick)
    chords = {frozenset((a,b)) for a,b in pairwise(link+[link[0]]) if abs(a[0]-b[0])>7}

    def perimeter(face):
        return [Edge(m,a,b) for a,b in pairwise(face+[face[0]])]

    outlines = [perimeter(wing) for wing in wings]
    _landings(m,[e for edges in outlines for e in edges],entries,number=n)
    for north,(wing,outline) in enumerate(zip(wings,outlines)):
        west = min(wing)
        axis = Edge(m,west,(max(wing)[0],west[1]))
        # Three exposed terraces face the lake. Dimensions from the video
        # are approximate. Keep the surveyed ground floor and both ends of
        # the link fixed even where the upper floors recede.
        for level in range(4):
            count = 1 if level else floors-3
            low = base+(floors-4+level)*FLOOR if level else base
            high = deck if level == 3 else low+count*FLOOR
            face = _cut_end(wing,axis,level*(4.35 if n == 8 else 4.85),1) if level else wing
            edges = perimeter(face) if level else outline
            m.mesh([_up(p,high) for p in face],_roof(face),'#c8bdb5' if level==3 else TILE)
            for e in edges:
                e.shared = frozenset((e.a,e.b)) in chords
            spans = [0 if e.shared else 1.33 if abs(e.x)>.7 else .42 for e in edges]
            _trim_joints(edges,spans)
            for k,e in enumerate(edges):
                width = spans[k]
                if not level:
                    bottom = min(base-.51,m.ground(*e.a)-.54,m.ground(*e.b)-.54,
                                 m.ground(*e.p(e.length*.5,0)[:2])-.54)
                    if n == 10 and not e.shared and bottom < base-2.83:
                        _pair_undercroft(e,bottom,base)
                    else:
                        e.wall(0,bottom,base-bottom,'#ad9d90')
                e.wall(0,low,high-low,brick)
                if e.shared:
                    # The ring itself is the gallery here. A second slab and
                    # balustrade across this chord would block both openings.
                    _rooms(e,n,low,count,1.35,brick,k+13*n,raised=bool(level))
                    continue
                if width > .7:
                    _rooms(e,n,low,count,width,brick,k+13*n,raised=bool(level))
                elif e.length > 5:
                    _pair_end(e,low,high,level,north)
                nxt = (k+1) % len(edges)
                for i in range(1,count+1):
                    z = high if i == count else low+i*FLOOR
                    roof = level == 3 and i == count
                    _gallery(e,not roof and width>.7,z,e.length,width,n,SHADE)
                    if width <= .7 or roof:
                        e.wall(width+.012,z-.31,.37,PORCELAIN)
                        e.wall(width+.017,z+.06,.59,brick)
                        e.wall(width+.02,z+.65,.082,PORCELAIN)
                        e.wall(width+.021,z-.22,.117,CERAMIC)
                        _line(m,e.p(e.length,width),e.p(0,width),z,.73,CONCRETE)
                        _quad(m,TILE,e.p(0,width,z+.732),e.p(e.length,width,z+.732),
                              e.p(e.length,width-.14,z+.732),e.p(0,width-.14,z+.732))
                    if not edges[nxt].shared:
                        _corner(m,e,edges[nxt],e.b,width,spans[nxt],z,True,IVORY,True)
            if level == 3:
                _pair_roof(m,face,axis,deck,brick,n,north)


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


# Estimated from the two rows in the 8.28 s aerial and the landings at
# 22.25 s. Distances from each end of the outline at the two upper levels.
_LAKE_SETBACKS = {
    2: ((8.0, 8.0), (16.0, 16.0)),
    3: ((8.0, 10.0), (16.0, 18.0)),
    5: ((6.5, 6.5), (13.0, 13.0)),
    6: ((7.2, 7.2), (14.4, 14.4)),
    7: ((6.4, 6.4), (12.8, 12.8)),
}


def _terrace_door(edge, u, z):
    """Keep the game's short landings. Door leaves behind the trees
    are approximate. The gallery above already covers each threshold."""
    edge.face(u, .09, z, 2.94, 2.79, RECESS)
    for sign in (-1, 1):
        edge.box(u+sign*1.36, .155, z+1.39, .22, .34, 2.78, PORCELAIN)
        edge.face(u+sign*.6, .117, z+.04, 1.16, 2.24, IRON)
        edge.face(u+sign*.6, .139, z+.29, 1.03, 1.91, GLASS[0])
        edge.face(u+sign*.6, .156, z+1.07, 1.04, .066, TILE)
        edge.box(u+sign*.15, .176, z+1.13, .04, .07, .44, IVORY)
    edge.face(u, .123, z+2.34, 2.38, .34, GLASS[3])
    for j in (-1, 0, 1):
        edge.face(u+j*.595, .153, z+2.33, .052, .36, IVORY)
    edge.box(u, .167, z+2.73, 2.95, .35, .12, PORCELAIN)


def _shop_window(e, u, pitch, z):
    """No. 3, facing the lakeside road 613986272. OSM nodes 8857415243
    (bakery) and 11185197766 (copy shop) are inside the building, not
    entrances. Only widen the corresponding ground-floor window bays.
    The glass divisions and sill heights are estimates."""
    shops = ((-1100.861, 313.256), (-1095.721, 309.712))
    if not any(-4 < d < 0 and abs(x-u) < pitch*.5 for x,d in map(e.local, shops)):
        return False
    w = pitch-.48
    left, right = u-w*.5, u+w*.5
    # Keep the transom level. The base follows the grade at both jambs
    # rather than extending a level slab out onto the descending street.
    a, b = (e.m.ground(*e.p(x, .09)[:2]) for x in (left, right))
    sill, head = max(z+.36, a+.48, b+.48), z+2.38
    _quad(e.m, CONCRETE, e.p(left,.032,a-.16), e.p(right,.032,b-.16),
          e.p(right,.032,sill), e.p(left,.032,sill))
    e.face(u, .045, sill, w, head-sill, IVORY)
    for j in range(3):
        x = left+(j+.5)*w/3
        e.face(x, .059, sill+.08, w/3-.074, head-sill-.16, GLASS[1])
    e.face(u, .072, head-.48, w, .062, IVORY)
    e.box(u, .094, sill, w+.055, .195, .085, TILE)
    return True


def _lake_walk(e, low, count, width, high, level, steps, brick, axis, towers):
    """North side: pink aprons interrupted by short open iron panels.
    See 19.4–23.8 s and SCAU's campus panorama (photo of Huashan):
    https://www.thepaper.cn/newsDetail_forward_19891968
    The white soffit brackets run across the gallery, not down to ground."""
    a, b = e.trim[0], e.length-e.trim[1]
    bays = max(1, round((b-a)/3.86))
    pitch = (b-a)/bays
    # Open vertical bays under the two roof heads, visible across the lake.
    # Assign by plan station so the slots stay aligned as the ends recede.
    slots = set()
    for j in range(bays):
        x, y = (axis.local(e.p(a+t*pitch, 0))[0] for t in (j, j+1))
        if pitch > 2.2 and any(min(x,y) <= u < max(x,y) for u in towers):
            slots.add(j)
    for i in range(count):
        z = high if i == count-1 else low+(i+1)*FLOOR
        _gallery(e, False, z, e.length, width, 2, SHADE)
        if level == steps and i == count-1:
            continue
        for j in range(bays):
            left = a+j*pitch
            gap = pitch-.29 if j in slots else min(1.16, pitch*.31)
            right = left+pitch
            v = left+gap
            u = (v+right)*.5
            _parapet(e, u, width, z, right-v, .75, .105, brick)
            e.face((left+right)*.5, width+.018, z+.94, pitch, .055, IRON)
            for h in (.22, .50, .76):
                e.face(left+gap*.5, width+.007, z+h, gap, .04, IRON)
            for x in (left+.025, v-.025):
                e.face(x, width+.011, z, .05, .955, IRON)
    if pitch < 1.8:
        return
    for j in range(bays):
        u = a+(j+.5)*pitch
        p = a+j*pitch+.09
        for i in range(count):
            z = low+i*FLOOR
            if i or e.clear_gate(p):
                h = (high if i == count-1 else z+FLOOR)-.36
                _quad(e.m, IVORY, e.p(p, 0, h), e.p(p, 0, h-.63),
                      e.p(p, width-.27, h-.12), e.p(p, width, h))
                e.box(p, width*.5, h-.06, .13, width, .12, IVORY)
            if not i and any(abs(u-x) < 1.55+pitch*.5 for x in e.gates):
                continue
            if not level and not i:
                # Keep the plinth closed except at a retained landing.
                if _shop_window(e, u, pitch, z):
                    continue
                w = min(1.88, pitch-.45)
                e.face(u, .029, z+.84, w+.15, 1.56, IVORY)
                e.face(u, .045, z+.92, w, 1.40, GLASS[2])
                e.face(u, .055, z+.92, .057, 1.40, IVORY)
                e.face(u, .057, z+1.97, w, .058, IVORY)
                continue
            if j in slots:
                e.face(u, .027, z+.035, pitch-.24, 2.72, RECESS)
                for sign in (-1,1):
                    e.box(u+sign*(pitch*.5-.135), width-.115, z+1.397,
                          .23, .23, 2.794, PORCELAIN)
                for h in (.26, .54, .82):
                    e.face(u, .046, z+h, pitch-.25, .049, IRON)
                continue
            w = min(.94, .36*pitch)
            mid = u-.19*pitch
            e.face(mid, .029, z+.02, w+.12, 2.42, IVORY)
            e.face(mid, .045, z+.02, w, 2.31, '#725a52')
            e.face(mid, .055, z+1.96, w, .36, GLASS[2])
            e.face(u+.18*pitch, .026, z+1.05, w+.11, 1.32, IVORY)
            e.face(u+.18*pitch, .045, z+1.13, w, 1.16, GLASS[0])
            e.face(u+.18*pitch, .055, z+1.13, .052, 1.16, IVORY)
        foot = low if e.clear_gate(p) else low+FLOOR
        e.box(p, .077, (foot+high)*.5, .085, .115, high-foot, TILE)


def _lake_balcony(e, z, width):
    """Paired south bays, with dark open rails above a shallow white kerb.
    8.22–8.39 s shows the white paired fronts. The finer grille follows
    the end of this row in https://www.thepaper.cn/newsDetail_forward_12305402
    (a related block, so the repeat and heights are estimates)."""
    start, end = e.trim[0], e.length-e.trim[1]
    count = max(1, round(e.length/3.86))
    pitch = (end-start)/count
    for j in range(0, count, 2):
        pair = min(2, count-j)
        pieces = 4 if pair == 2 else 2
        for k in range(pieces):
            def point(i):
                u = (j+pair*i/pieces)/count
                d = width+_sag(pitch*pair, i/pieces)
                return e.p(start+u*(end-start), d), e.p(e.length*u, 0)
            a, c = point(k)
            b, d = point(k+1)
            _quad(e.m, TILE, _up(a,z), _up(b,z), _up(d,z), _up(c,z))
            _quad(e.m, SHADE, _up(c,z-.36), _up(d,z-.36), _up(b,z-.36), _up(a,z-.36))
            edge = Edge(e.m, a, b)
            edge.wall(0, z-.36, .71, PORCELAIN)
            edge.wall(.013, z-.27, .125, CERAMIC)
            edge.wall(.008, z+.35, .052, CONCRETE)
            for h in (.45, .87, 1.0):
                edge.wall(.01, z+h, .045, '#493f3b')
            for t in (.03, .5, .97):
                edge.face(t*edge.length, .02, z+.38, .051, .64, '#493f3b')
            if (round(z*9+e.a[0])+k*5+j) % 13 == 2 and edge.length > 1.25:
                tone = ('#9a7c72', '#617f99', '#efe0c8')[(j+k)%3]
                edge.face(edge.length*.5, .055, z+.23, .57, .81, tone)


def _lake_roof(m, n, ring, axis, deck, brick):
    """Aerial at 8.22 s: tanks grouped at the west end of the north row.
    Use the varying roof centreline so the panels follow the curved wings."""
    _roof_bank(m, ring, axis, deck, brick, panels=False)
    outline = [axis.local(p) for p in ring]
    start = min(x for x, _ in outline)+6.
    end = max(x for x, _ in outline)-6.
    def center(u):
        ds = [a+(b-a)*(u-x)/(y-x)
              for (x,a),(y,b) in pairwise(outline+[outline[0]])
              if min(x,y) <= u < max(x,y)]
        return (min(ds)+max(ds))*.5
    tanks = 3 if n in (5, 7) else 2
    for i in range(tanks):
        x = start+1.12+i*2.34
        y = center(x)-2.96
        for z, radius, height, color in ((.13, .97, .26, IRON),
                                         (1.18, .905, 1.86, '#afa99c'),
                                         (2.16, .935, .12, PORCELAIN)):
            m.cylinder(axis.p(x,y,deck+z), radius, height, color, 12)
        for z in (.51, 1.86):
            m.cylinder(axis.p(x,y,deck+z), .928, .07, TILE, 12)
    for offset in (-3., 0., 3.):
        left = start+tanks*2.34+.14 if offset < 0 else start
        count = max(1, round((end-left)/3.4))
        for j in range(count):
            a = left+j*(end-left)/count
            b = left+(j+1)*(end-left)/count-.064
            d, f = center(a)+offset, center(b)+offset
            panel = [axis.p(a,d+1.13,deck+.33), axis.p(b,f+1.13,deck+.33),
                     axis.p(b,f-1.13,deck+1.42), axis.p(a,d-1.13,deck+1.42)]
            _quad(m, '#536270', *panel)
            # From the lake the backs of the inclined panels are visible.
            _quad(m, '#393f47', *((x,y,z-.05) for x,y,z in reversed(panel)))
            for off,h in ((1.13,.33), (-1.13,1.42)):
                m.beam(axis.p(a,d+off,deck+h), axis.p(b,f+off,deck+h), .08, .09, TILE)
                for u,v in ((a,d),(b,f)):
                    axis.box(u,v+off,deck+h*.5,.066,.067,h,IRON)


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
    if n in (8, 10):
        return _pair_terraces(m, n, ring, base, floors, brick, entries)
    wings = (ring,)
    deck = base+floors*FLOOR+.67
    perimeters = [[Edge(m, a, b) for a, b in pairwise(wing+[wing[0]])]
                  for wing in wings]
    _landings(m, [e for edges in perimeters for e in edges], entries, number=n)
    for outline, perimeter in zip(wings, perimeters):
        # Endpoints of the long axis, from the cadastral polygon.
        i, j = {1: (0, 16), 2: (0, 18), 3: (3, 13), 4: (1, 7),
                5: (1, 3), 6: (1, 5), 7: (1, 4)}[n]
        west, east = ring[i], ring[j]
        axis = Edge(m, west, east)
        stations = [axis.local(p)[0] for p in outline]
        start, end = min(stations), max(stations)
        setbacks = _LAKE_SETBACKS.get(n, ((6.4, 6.4), (12.8, 12.8)))
        steps = len(setbacks)
        towers = start+setbacks[-1][0]+2.8, end-setbacks[-1][1]-2.8
        for level in range(steps+1):
            count = floors-steps if level == 0 else 1
            low = base if level == 0 else base+(floors-steps+level-1)*FLOOR
            high = low+count*FLOOR if level < steps else deck
            face = outline
            edges = perimeter
            if level:
                left, right = setbacks[level-1]
                face = _cut_end(outline, axis, start+left, 1)
                face = _cut_end(face, axis, end-right, -1)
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
                walk = n in _LAKE_SETBACKS and width > .7 and e.x < 0
                if width > .7:
                    if walk:
                        _lake_walk(e, low, count, width, high, level, steps, brick, axis, towers)
                    else:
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
                    if n in _LAKE_SETBACKS and width > .7 and e.x > 0 and rail and e.length > 3:
                        _lake_balcony(e, z, width)
                    elif not walk:
                        _gallery(e, rail and width > .7, z, e.length, width, n, SHADE)
                    if width <= .7 or not rail:
                        e.wall(width+.012, z-.34, .47, PORCELAIN)
                        e.wall(width+.017, z+.13, .55, IVORY)
                        e.wall(width+.02, z+.68, .08, PORCELAIN)
                        e.wall(width+.021, z-.22, .123, CERAMIC)
                        _line(m, e.p(e.length, width), e.p(0, width), z, .68, CONCRETE)
                    _corner(m, e, edges[nxt], e.b, width, spans[nxt], z,
                            True, IVORY, True)
                    if not rail:
                        _quad(m, TILE, e.p(0, width, z+.68), e.p(e.length, width, z+.68),
                              e.p(e.length, width-.15, z+.68), e.p(0, width-.15, z+.68))
            if level == steps:
                if n in _LAKE_SETBACKS:
                    _lake_roof(m, n, face, axis, deck, brick)
                else:
                    _roof_bank(m, face, axis, deck, brick)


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
    if n in (14, 17, 19):
        return _north_dorm(m, n, ring, edges, base, floors, entries)

    deck = base+FLOOR*floors+.67
    _landings(m, edges, entries, number=n)
    # The oblique view at 10.13 s shows straight upper storeys. The
    # curved lobes in the aerial are below the residential roofline.
    if n in (20, 21, 24):
        ring, edges = _lower_return(m, n, edges, base)
    m.mesh([_up(p, deck) for p in ring], _roof(ring), '#ccc1b4')
    # Count paired balconies between the west end and each stair core.
    # The west end of 22 sits over the common wall with the annex.
    front, back, west_pairs, east_pairs = {
        20: (1, 3, 3, 2), 21: (1, 3, 3, 2), 22: (2, 4, 2, 2),
        23: (1, 3, 3, 3), 24: (1, 3, 4, 2),
    }[n]
    south = edges[front]
    west = 2.20 if n != 22 else -6.04
    left = 4.40 if n != 22 else 0.
    # Compare roof proportions, not absolute aerial offsets. The front
    # edge of 22 starts east of the shared wall, unlike its full roof.
    full = south.length+(edges[1].length if n == 22 else 0)
    ratio = {20: .60, 21: .60, 22: .56, 23: .55, 24: .63}[n]
    tower = south.length-(1-ratio)*full
    # Keep the rear stair windows on the same axis as their roof head.
    axis = south.p(tower, -5)
    spans = []
    for k, e in enumerate(edges):
        e.shared = (n, k) in ((22, 1), (23, 4))
        gallery = k in (front, back)
        spans.append(0. if e.shared else 1.12 if gallery else .27)
    _trim_joints(edges, spans)
    for k, e in enumerate(edges):
        width = spans[k]
        length = e.length
        ground = min(m.ground(*e.a), m.ground(*e.b), m.ground(*e.p(length/2, 0)[:2]))
        low = min(ground-1.25, base-1.04)
        e.wall(0, low, base-low, '#9a8b7c')
        if n == 20 and k == back:
            # The pool-facing lobby is recessed into the block. Close the
            # wall above it, leaving the entire ground-level opening clear.
            e.wall(0, base+FLOOR, deck-base-FLOOR, SALMON)
            start = e.local(axis)[0]+1.91
            e.face((length+start)/2, 0, base, length-start, FLOOR, SALMON)
        else:
            e.wall(0, base, deck-base, SALMON)
        if e.shared:
            # The shared wall remains visible on the taller upper floors.
            e.wall(-.016, deck, .64, SALMON)
            _line(m, e.b, e.a, deck, .64, '#998f87')
            _quad(m, TILE, e.p(0, 0, deck+.64), e.p(length, 0, deck+.64),
                  e.p(length, -.19, deck+.64), e.p(0, -.19, deck+.64))
            continue
        if base-ground > 1.95 and length > 5.5:
            slots = max(1, round(length/3.85))
            for j in range(slots):
                u = (j+.5)*length/slots
                if e.clear_gate(u):
                    e.face(u, .032, base-1.61, 1.51, .89, RECESS)
            e.wall(.018, base-.51, .45, CONCRETE)

        if k == front:
            if left:
                _south_stack(e, 2.20, 4.40, base, deck, floors, width, True)
            _south_stack(e, tower, 3.82, base, deck, floors, width, False)
            _south_bays(e, left, tower-1.91, west_pairs, base, floors, width, n)
            _south_bays(e, tower+1.91, length-e.trim[1], east_pairs, base, floors, width, n)
        elif k == back:
            u = e.local(axis)[0]
            if n == 20:
                _pool_lobby(e, u+1.91, base, floors, width)
            else:
                _south_stack(e, u, 3.82, base, deck, floors, width, False)
            end = length-e.trim[1]
            if n in (20, 21, 24):
                # At the pool end the stair window column projects just
                # beyond the neighbouring corridor. See 15.8 s and the
                # starts in https://rw.scau.edu.cn/2024/0520/c3694a375078/page.htm .
                end -= 3.77
                _south_stack(e, end+1.885, 3.77, base, deck, floors, width, False, twin=True)
            for a,b in ((e.trim[0],u-1.91), (u+1.91,end)):
                if n == 20 and a < u:
                    continue
                if b-a < 4.5:
                    for i in range(floors):
                        _south_window(e, (a+b)/2, .04, base+i*FLOOR+.84, 1.24, 1.41)
                        if i:
                            e.face((a+b)/2, width, base+i*FLOOR, b-a, .94, SALMON)
                else:
                    _south_bays(e, a, b, max(1,round((b-a)/7.6)), base, floors, width, n, rear=True)
        elif k == front+1:
            # The east gables facing the engineering site have white
            # floor bands over a blind salmon wall, not paired windows.
            for i in range(1, floors):
                e.wall(.032, base+i*FLOOR-.07, .54, PORCELAIN)
            if n in (22, 23):
                # Dark recess beneath the east end between red piers.
                e.wall(.034, base-.15, FLOOR-.11, '#534540')
                for u in (.20, length*.5, length-.20):
                    foot = min(base, m.ground(*e.p(u,.14)[:2]))-.14
                    e.box(u,.127,(base+FLOOR+foot)/2,.40,.26,base+FLOOR-foot,SALMON)
        elif length > 8.5:
            _stair_end(e, base, deck, SALMON)
        else:
            _rooms(e, n, base, floors, width, SALMON, k+13*n)

        nxt = (k+1) % len(edges)
        for i in range(1, floors+1):
            z = deck if i == floors else base+i*FLOOR
            _gallery(e, False, z, length, width, n, SHADE)
            if spans[nxt]:
                _corner(m, e, edges[nxt], e.b, width, spans[nxt], z,
                        i < floors and width > .7 and spans[nxt] > .7, SALMON, False)
        if width > .7:
            # Deep peach fascia over the open white-edged bays.
            a,b = e.trim[0],length-e.trim[1]
            e.box((a+b)/2, width-.08, deck-.25, b-a, .21, 1.75, SALMON)
        e.wall(.016, deck, .54, SALMON)
        _line(m, e.b, e.a, deck, .64, '#998f87')
        e.wall(.022, deck+.54, .10, PORCELAIN)
        _quad(m, TILE, e.p(0, .045, deck+.64), e.p(length, .045, deck+.64),
              e.p(length, -.19, deck+.64), e.p(0, -.19, deck+.64))
    # Low rectangular roofs and paired windows in the video. Keep the
    # pale roof between them free of the collector banks of blocks 14/17.
    for u,w in ((west,4.40), (tower,3.82)):
        depth = 8.04
        south.box(u, -depth/2, deck+1.21, w, depth, 2.42, SALMON)
        south.box(u, -depth/2, deck+2.46, w+.18, depth+.18, .12, '#91847c')
        _south_window(south, u, .02, deck+.76, 1.41, 1.25)
        side = Edge(m, south.p(u+w/2, -depth), south.p(u-w/2, -depth))
        side.face(w/2,.02,deck,1.16,2.15,SLATE)


def _pool_lobby(e, end, base, floors, width):
    """North face of 20. Campus project proposal fig. 3-54 and SCAU
    newspaper issue 641, p. 4, 20022905520.JPG (upper right).

    The surveyed strip is east of the removed procedural stair. The
    photograph shows a raised open hall, tiled cheek and an inset rail.
    Treat it as one approach. The hidden riser count is an estimate.
    """
    m = e.m
    center, half = 17.8, 2.28
    left, right = center-half, center+half
    face = width+.025
    # A covered landing, with the back wall set in from the pillars.
    # Returns behind the opening continue into a shaded cross-corridor.
    # End the visible floor at the original collision line, with the
    # interior rendered as a shallow reveal rather than a second entrance.
    e.face(center, -2.42, base, 2*half+.32, 2.71, '#b6b4ae')
    e.face(center, -2.40, base, 2*half+.32, .28, '#746e65')
    e.box(center, -1.21, base-.075, 2*half+.32, 2.46, .15, '#b1aaa0')
    e.box(center, -.65, base+2.64, 2*half+.32, 3.60, .17, PORCELAIN)
    e.box(center, -.93, base+2.50, 2*half, .28, .17, '#bbb9b0')
    e.box(center, .36, base+2.525, 1.28, .17, .068, '#fffef1')
    for u in (left+.05, right-.05):
        e.box(u, .41, base+1.3, .11, 1.46, 2.60, IVORY)
        e.box(u, -1.38, base+1.26, .12, 2.12, 2.52, '#696968')
        e.box(u, -2.24, base+1.26, .24, .36, 2.52, '#b2b0a9')
    for a,b in ((0,left),(right,end)):
        low = min(base-.32, m.ground(*e.p(a,face)[:2])-.35, m.ground(*e.p(b,face)[:2])-.35)
        e.box((a+b)/2,face/2,(low+base+2.71)/2, b-a,face,base+2.71-low,SALMON)
        e.box((a+b)/2,face+.016,(base+low)/2,b-a,.04,base-low,'#b3aba1')
        for u in (a+.09,b-.09):
            e.box(u,face+.025,base+1.34,.18,.09,2.68,SALMON)
    # Solid tiled bays with security grilles and paired condenser brackets.
    for level in range(floors):
        z = base+level*FLOOR
        if level:
            e.box(end/2,face/2,z+1.30,end,face,3.16,SALMON)
            e.face(center+.48,face+.017,z+.24,2.46,2.59,RECESS)
            e.face(center+.48,face+.029,z+.24,2.27,2.55,'#908681')
            for j in range(6):
                e.face(center+.48,face+.082,z+.28+.19*j,2.46,.04,IRON)
            e.face(center+.48,face+.092,z+.24,.047,1.04,IRON)
            _south_window(e,end-1.08,face+.02,z+.86,1.07,1.5)
        for j in range(4 if level else 3):
            u = 2.08+j*3.81
            _south_window(e,u,face+.03,z+.69,2.15,1.75)
            for k in range(12):
                e.face(u-1.044+k*.19,face+.093,z+.69,.022,1.89,'#b5b6af')
            for h in (.71,1.55,2.53):
                e.face(u,face+.1,z+h,2.22,.037,IRON)
            if j in (1,3):
                x = u+1.58
                e.box(x,face+.205,z+.99,.75,.43,.55,IVORY)
                e.face(x,face+.43,z+.79,.43,.41,IRON)
        e.box(end/2,face/2,z+2.94,end,face+.012,.47,SALMON)
    e.face(center,face+.045,base+2.97,.49,.275,'#5681a0')
    for i in range(3):
        e.face(center,face+.051,base+3.04+i*.047,.33 if i else .21,.013,IVORY)
    e.box(left-.13,face+.051,base+1.37,.04,.044,2.74,IVORY)
    e.box(center,face+.056,base+2.765,2*half+.35,.055,.046,IVORY)
    # Cast the visible treads and their live support from identical corners.
    outer, landing = 3.31, 1.07
    height = base-m.ground(*e.p(center,outer)[:2])
    risers = max(2, ceil(height/.17))
    rise, run = height/risers, (outer-landing)/(risers-1)
    def slab(a,b,top):
        e.box(center,(a+b)/2,top-.126,2*half,b-a,.252,'#c9c1b7')
        e.box(center,b-.024,top-.014,2*half,.048,.032,TILE)
        m.step(e.p(left,a,top),e.p(right,a,top),e.p(right,b,top),e.p(left,b,top))
    slab(.009,landing,base)
    for i in range(1,risers):
        slab(landing+(i-1)*run,landing+i*run,base-i*rise)
    for u in (left,right):
        for d,h,q,k in ((.05,base+.75,landing,base+.75),
                        (landing,base+.75,outer,base-height+.75)):
            for side in (-.115,.115):
                _quad(m,IVORY,e.p(u+side,d,base-height-.46),e.p(u+side,q,base-height-.46),
                      e.p(u+side,q,k),e.p(u+side,d,h))
            m.beam(e.p(u,d,h),e.p(u,q,k),.265,.083,PORCELAIN)
        e.box(u,outer,base-height+.15,.23,.06,1.20,IVORY)


def _return_plan(m, n, outline):
    """Use the same cut for the rendered slabs and the player's roof support."""
    # Intersect the long wall with the east gable. Reuse the measured
    # vertices, including the three short arc segments at 20 and 21.
    northern = n == 24
    run = outline[5 if northern else 1]
    end = outline[2 if northern else 6]
    _, y = run.local(end.a)
    t = y/(run.x*end.y-run.y*end.x)
    join = end.p(t, 0)[:2]
    if northern:
        low = [join, outline[4].a, outline[5].a]
        ring = [outline[0].a, outline[1].a, outline[2].a, join]
        main = [outline[0], outline[1], Edge(m,end.a,join), Edge(m,join,run.b)]
        wall = main[3]
        shift = wall.local(run.a)[0]
        blocked = (0., shift)
    else:
        low = [e.a for e in outline[2:7]]+[join]
        ring = [outline[0].a, run.a, join, end.b]
        main = [outline[0], Edge(m,run.a,join), Edge(m,join,end.b), outline[7]]
        wall, shift = main[1], 0.
        blocked = (run.length, wall.length)
    wall.gates = [g+shift for g in run.gates]
    wall.flights = [(a+shift,b+shift) for a,b in run.flights]+[blocked]
    return ring, main, low


def _lower_return(m, n, outline, base):
    """Keep the mapped ground footprint and entrances below the long slab."""
    northern = n == 24
    ring, main, low = _return_plan(m, n, outline)
    # A single storey is estimated. Set the top just below the gallery
    # slab to avoid coplanar surfaces; do not move the original door of 24.
    top = base+FLOOR-.05
    m.mesh([_up(p,top) for p in low], _roof(low), '#d4cbc1')
    for j, (a,b) in enumerate(pairwise(low)):
        side = Edge(m,a,b)
        foot = min(base, m.ground(*a), m.ground(*b))-.65
        side.wall(0,foot,base-foot,'#98897b')
        side.wall(0,base,top-base,SALMON)
        side.wall(.016,base,.24,SHADE)
        # The campus survey shows quarter turns on 20 and 21. Round the
        # coping over each survey chord. The shallow bow on 24 is only
        # a roof detail; the straight entrance wall stays on its landing.
        if northern and j == 0:
            count, sag = 10, .75
        elif not northern and 1 <= j <= 3:
            count, sag = 4, side.length**2/(8*11.)
        else:
            count, sag = 1, 0.

        def lip(k):
            u = k/count
            return side.p(side.length*u, .035+4*sag*u*(1.-u))

        for k in range(count):
            a1, b1 = lip(k), lip(k+1)
            _line(m,a1,b1,top-.28,.35,IVORY)
            _quad(m,IVORY,_up(a1,top+.07),_up(b1,top+.07),
                  side.p(side.length*(k+1)/count,-.08,top+.07),
                  side.p(side.length*k/count,-.08,top+.07))
            _quad(m,SHADE,_up(b1,top-.28),_up(a1,top-.28),
                  side.p(side.length*k/count,-.01,top-.28),
                  side.p(side.length*(k+1)/count,-.01,top-.28))
    return ring, main


def _south_window(e, u, d, z, w, h):
    e.face(u, d, z, w+.14, h+.14, '#b27765')
    e.face(u, d+.02, z+.07, w, h, GLASS[0])
    e.face(u, d+.03, z+.07, .055, h, CONCRETE)
    e.face(u, d+.04, z+h*.8, w, .048, CONCRETE)
    e.face(u, d+.05, z, w+.18, .067, TILE)


def _south_stack(e, u, w, base, deck, floors, width, west, twin=False):
    # Above a landing leave the entire first storey clear, including the
    # side jambs. The survey entry and stair window need not be coaxial.
    start = int(any(abs(u-g) < w*.5+1.78 for g in e.gates))
    z = base+start*FLOOR
    e.box(u, width*.5, (z+deck)/2, w, width+.12, deck-z, SALMON)
    for i in range(start, floors):
        level = base+i*FLOOR
        if west and i:
            e.box(u, width+.078, level+.07, w, .12, .69, PORCELAIN)
        if twin:
            for offset in (-.94, .94):
                _south_window(e, u+offset, width+.072, level+1.05, 1.08, 1.19)
        else:
            _south_window(e, u, width+.072, level+.90, 1.38, 1.43)


def _south_bays(e, a, b, pairs, base, floors, width, number, rear=False):
    """Shared solid centre between open railings on each pair of rooms."""
    pitch = (b-a)/pairs
    for j in range(pairs+1):
        u = a+j*pitch
        foot = (min(base-.1, e.m.ground(*e.p(u,width)[:2])-.14)
                if e.clear_gate(u) and _kerb_clearance(e,u,width) else base+FLOOR)
        top = base+floors*FLOOR+.25
        e.box(u, width-.09, (foot+top)/2, .16, .18, top-foot, SALMON)
        if j == pairs:
            continue
        mid = u+.5*pitch
        # The white fascia is continuous behind short solid screens.
        for i in range(floors):
            z = base+i*FLOOR
            if i:
                e.face(mid,width+.01,z-.015,pitch,.26,IVORY)
                rails = (.32,.49,.66,.83,1.,1.17) if rear else (.58,.93)
                for h in rails:
                    e.face(mid,width+.024,z+h,pitch,.046,IRON)
                panel = min(1.72,pitch*.27) if not rear else 1.17
                e.face(mid,width+.043,z+.235,panel,.71,SALMON)
                e.face(mid,width+.055,z+.92,panel+.04,.20 if rear else .072,IVORY)
                for s in (-1,1):
                    e.face(mid+s*pitch*.32,width+.032,z+.22,.049,.97 if rear else .76,IRON)
            for side in (-1, 1):
                x = mid+side*pitch*.25
                w = min(3.32,pitch*.5-.46)
                if not i and (any(abs(x-g) < w*.5+1.78 for g in e.gates)
                              or any(x+w*.5 > lo and x-w*.5 < hi for lo,hi in e.flights)):
                    continue
                if not i:
                    _south_window(e, x, .023, z+.84, min(w-.25, 2.08), 1.54)
                    continue
                code = number+7*i+3*j+side
                if rear:
                    # Paired white doors and dark high vents on the open
                    # corridor. The larger glazing is on the opposite side.
                    door = x+side*.49
                    e.face(door,.027,z+.025,1.13,2.49,RECESS)
                    e.face(door,.044,z+.055,.99,2.079,'#ded8cf')
                    e.face(door,.06,z+1.68,.52,.16,SLATE)
                    e.face(door-side*.38,.061,z+.93,.044,.18,IRON)
                    e.face(x-side*.72,.04,z+1.72,.89,.77,'#70493f')
                    e.face(x-side*.72,.055,z+1.78,.77,.65,RECESS)
                    continue
                e.face(x,.024,z+.04,w,2.55,RECESS)
                e.face(x-side*w*.31,.043,z+.12,w*.31,2.33,GLASS[code%5])
                pane = x+side*w*.175
                e.face(pane,.043,z+.77,w*.55,1.68,GLASS[(code+2)%5])
                e.face(pane,.055,z+.77,.058,1.68,CONCRETE)
                e.face(pane,.06,z+.71,w*.57,.073,TILE)
                e.face(x,.064,z+2.07,w*.94,.05,CONCRETE)
                if code % 4 == 0:
                    _condenser(e, x+side*(w*.5-.5), z+2.12)
            if not rear and i and (number+3*j+i)%4 == 0:
                e.face(mid-pitch*.31,width+.052,z+.40,.94,.62,
                       ('#af8471','#74868d','#d8d1ba')[(i+j)%3])


def _south_door(edge, u, z):
    # Ground-floor doors are obscured by trees in the aerial. Reuse the
    # existing landing widths and levels, including the lower annex.
    edge.face(u,.08,z,2.84,2.53,RECESS)
    for s in (-1,1):
        edge.box(u+s*1.34,.13,z+1.25,.18,.27,2.50,IVORY)
        edge.face(u+s*.58,.112,z+.08,1.08,2.02,GLASS[1])
        edge.face(u+s*.58,.126,z+.12,1.08,.28,IRON)
        edge.face(u+s*.58,.128,z+1.63,1.08,.06,TILE)
        edge.box(u+s*.14,.16,z+1.12,.04,.048,.61,IVORY)
        edge.face(u+s*.58,.116,z+2.16,1.08,.28,'#70878a')
    edge.box(u,.895,z+2.57,3.32,1.82,.16,IVORY)
    edge.box(u,1.815,z+2.55,3.32,.062,.13,BRICK)


def _annex(m, plot, supports):
    """Flush end walls at the existing shared boundaries of 22 and 23."""
    # The two short edges already have a full-height common wall. Only
    # rebuild the exposed east/west sides, set back from adjoining balconies.
    ring = [(x, -z) for x, z in reversed(plot['shape'][0][0])]
    edges = [Edge(m, a, b) for a, b in pairwise(ring+[ring[0]])]
    _landings(m, edges, supports, number=25)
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
        # The previous group 0 call used the lakeside room module and
        # projected its piers through the shared end walls.
        _south_bays(e, 0, e.length, 4, base, 5, width, 25, rear=(k == 3))
        for i in range(1, 6):
            z = base+i*FLOOR if i < 5 else deck
            _gallery(e, False, z, e.length, width, 22, SHADE)
            for s in (0, e.length):
                a, b = e.p(s, 0), e.p(s, width)
                if s == 0:
                    a, b = b, a
                _line(m, b, a, z-.25, .25, IVORY)
                if i < 5:
                    _balcony(m, b, a, z, .46, SALMON, True)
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
