# SPDX-License-Identifier: MIT
"""Huashan sports grounds. Metres east, north, up in the campus survey frame.

Ground control comes from the campus OSM polygons (© OpenStreetMap contributors,
ODbL 1.0). The 14–23 s fly-through supplies colours, profiles and visible fittings.
The deck, roof and barrier heights and fine details are visual estimates.

References: SCAU Sports, Huashan field, https://tyb.scau.edu.cn/tycg/list.htm
2024 swimming meet, https://rw.scau.edu.cn/2024/0520/c3694a375078/page.htm
See src/districts/huashan/evidence.md for the survey and canopy studies.
Pool facade: https://m.thepaper.cn/newsDetail_forward_27596796
The rear openings, wall fixtures and shadowed recess depth are estimates.
"""
from math import atan2, ceil, cos, dist, hypot, pi, sin, sqrt, tau
from itertools import pairwise


IDS = [921932536]
LEVEL = -6.29
TURF = '#2f654f'
CHALK = '#edece3'
STEEL = '#dbdfda'
INK = '#203746'
BRICK = '#b96d5a'
OXIDE = '#ae4a48'
TRACK = (-1384.0, 289.8, -.094)
COURTS = (693383725, 912254646, 912254647, *range(922693990, 922693997))
# Baked survey bounds keep surface() usable before geometry generation.
# Axes aligned with each court's short and long sides respectively.
_PADS = [
    (-1445.519, 363.858, 12.792, 27.330, -.07895),
    (-1463.798, 364.911, 12.789, 27.331, -.07446),
    (-1455.882, 336.874, 12.727, 27.483, -1.67253),
    (-1461.135, 185.102, 13.947, 27.610, 0),
    (-1442.658, 184.582, 13.952, 27.609, 0),
    (-1464.725, 143.555, 13.952, 27.599, 0),
    (-1446.016, 143.072, 13.952, 27.610, 0),
    (-1484.642, 151.317, 13.731, 12.551, .02338),
    (-1494.574, 180.622, 8.847, 19.525, -.00124),
    (-1479.122, 180.284, 8.847, 19.525, -.00249),
]
_AXES = [(x, y, w/2+.91, h/2+.91, cos(a), sin(a)) for x, y, w, h, a in _PADS]


def surface(x, y):
    """Target walk level. Keep all road shoulders outside these footprints."""
    if not (-1504 <= x <= -1327 and 126 <= y <= 384):
        return None
    # The active ground is a 2 m triangulation. Grade every vertex of the
    # edge triangles, including the ones just outside the visible floor.
    if -1432 <= x <= -1370 and 134 <= y <= 196:
        return LEVEL
    if y > 200:
        dx, dy = x-TRACK[0], y-TRACK[1]
        c, s = cos(TRACK[2]), sin(TRACK[2])
        u, v = dx*c+dy*s, dy*c-dx*s
        if 43 < u <= 49.43 and -48.3 < v < 47.5 and not (2.5 < v < 13):
            return LEVEL
        if hypot(u, max(abs(v)-40, 0)) <= 47.34:
            return LEVEL
        if -50.8 <= u <= -42 and -35.6 <= v <= 33.4:
            return LEVEL
    if x < -1432:
        for cx, cy, w, h, c, s in _AXES:
            dx, dy = x-cx, y-cy
            if abs(dx*c+dy*s) <= w+2.24 and abs(dy*c-dx*s) <= h+2.24:
                return LEVEL
    return None


class Frame:
    """Local drawing frame. Flat paint and ribbons use upward-facing triangles."""

    def __init__(self, m, x, y, yaw=0):
        self.m, self.x, self.y, self.a = m, x, y, yaw
        self.c, self.s = cos(yaw), sin(yaw)

    def p(self, x, y, z=0):
        return (self.x+self.c*x-self.s*y, self.y+self.s*x+self.c*y, LEVEL+z)

    def box(self, x, y, z, w, d, h, col, yaw=0):
        self.m.box(self.p(x, y, z), (w, d, h), col, yaw=self.a+yaw)

    def beam(self, a, b, w, h, col):
        self.m.beam(self.p(*a), self.p(*b), w, h, col)

    def disc(self, x, y, z, r, h, col, n=16):
        self.m.cylinder(self.p(x, y, z), r, h, col, sides=n)

    def face(self, coords, col):
        self.m.mesh([self.p(*p) for p in coords], [tuple(range(len(coords)))], col)

    def rect(self, x, y, z, w, d, col):
        u, v = w/2, d/2
        self.face([(x-u, y-v, z), (x+u, y-v, z), (x+u, y+v, z), (x-u, y+v, z)], col)

    def boundary(self, x, y, z, w, d, width=.085, col=CHALK):
        for sign in (-1, 1):
            self.rect(x+sign*w/2, y, z, width, d-width, col)
            self.rect(x, y+sign*d/2, z, w+width, width, col)

    def arc(self, x, y, z, r, width, col=CHALK, start=0, end=tau, n=32):
        assert start < end and r > width/2
        pts = []
        for i in range(n+1):
            t = start + i*(end-start)/n
            for k in (r-width/2, r+width/2):
                pts.append(self.p(x+k*cos(t), y+k*sin(t), z))
        self.m.mesh(pts, [(j, j+1, j+3, j+2) for j in range(0, 2*n, 2)], col)


def measured(m, record):
    """Average opposite sides of a near-rectangular survey polygon."""
    p, q, r, s = record['xy'][:4]
    dx, dy = (r[i]-q[i]+s[i]-p[i] for i in range(2))
    w, h = hypot(dx, dy)/2, hypot(*[p[i]-q[i]+s[i]-r[i] for i in range(2)])/2
    a = atan2(dy, dx)
    if record['id'] in COURTS[:3]:
        w, h, a = h, w, a-pi/2
    return Frame(m, *record['center'], a), w, h


def pool(m, record, lanes):
    f, w, h = measured(m, record)
    # The water lies below the coping. Pale slivers break up the alternating
    # deep and shallow bands while keeping the floor markings conspicuous.
    f.rect(0, 0, -.035, w+.04, h+.04, '#16c3d1')
    pitch = (w-.94)/lanes
    for i in range(lanes):
        x = (i-(lanes-1)/2)*pitch
        f.rect(x, 0, -.032, pitch-.065, h-.12,
               ('#1ec5d5', '#26cfd8', '#18bfcd', '#25cad6')[i % 4])
        f.rect(x, 0, -.026, .19, h-2.1, '#145572')
        for d in (-1, 1):
            f.rect(x, d*(h/2-1.06), -.024, 1.16, .19, '#145572')
            f.rect(x, d*(h/2-.1), -.024, .23, .22, '#144a65')
            if lanes > 4:
                # North bank blue blocks, pale blocks against the south wall.
                front = h/2
                f.box(x, d*(front+.434), .016, .593, .576, .183, '#a8ac9e')
                f.box(x, d*(front+.42), .263, .363, .427, .412, '#b6c3bb')
                f.box(x, d*(front+.36), .508, .746, .691, .101, '#dddcd0')
                f.box(x, d*(front+.36), .58, .719, .65, .046,
                      '#378cb4' if d > 0 else '#ddccaf')
                for side in (-1, 1):
                    f.box(x+.223*side, d*(front+.074), .373, .033, .04, .183, '#63767c')
                    f.box(x+.223*side, d*(front+.196), .308, .033, .269, .034, '#63767c')
                f.box(x, d*(front+.06), .309, .477, .045, .041, '#63767c')
                for j in range(4):
                    f.rect(x, d*(front+.19+j*.115), .607, .659, .023, '#8ababf' if d > 0 else '#eed9c1')
        for j in range(ceil(h*.91)):
            # Deterministic small broken highlights, with no coplanar layers.
            u = x + pitch*.35*sin(3.3*j+.15*i+1.1)
            v = (j+.45+.24*sin(i+j*2.1))*h/ceil(h*.91)-h/2
            b = .09+.115*(1+sin(i*3+j*13))
            for k in range(3):
                uu = u+.094*k+.062*sin(j*3+k)
                vv = v+.058*k
                f.face([(uu-b, vv-.012, -.014), (uu+b, vv+.008, -.014),
                        (uu+b*.29, vv+.024, -.014)], '#7ee6e0' if k == 1 else '#59ddd9')
    if lanes > 4:
        for d in (-1, 1):
            f.rect(0, d*12.5, -.021, w, .17, '#24566e')
        for i in range(1, lanes):
            x = (i-lanes/2)*pitch
            f.box(x, 0, -.002, .054, h, .067, '#a9e4df')
            # Separate rounded discs threaded on the lane-line cable.
            for j in range(100):
                y = (j-49.5)*h/100
                col = ('#b33442' if j < 10 or j > 89 else
                       '#e7aa39' if i in (3,4,5) else '#165479') if j % 2 else '#f6f3e9'
                pts = [f.p(x+.068*cos(k*pi/4), y+offset, .01+.068*sin(k*pi/4))
                       for offset in (-.196, .196) for k in range(5)]
                m.mesh(pts, [(k, k+5, k+6, k+1) for k in range(4)]+[
                    (0, 1, 2, 3, 4), (9, 8, 7, 6, 5)], col)
    for d in (-1, 1):
        f.box(d*(w/2+.145), 0, .031, .29, h, .116, '#e5d5b6')
        f.box(0, d*(h/2+.145), .031, w+.58, .29, .116, '#e9dbbd')
        f.rect(d*(w/2+.435), 0, -.044, .203, h, '#536566')
        for k in range(int(h*5)):
            f.rect(d*(w/2+.435), -.5*h+(k+.5)*.2, -.032, .192, .126, '#abb8ae')
        for y in (-h/2+2.1, h/2-2.1):
            if lanes == 4 and (d < 0 or y < 0):
                continue
            for offset in (-.27, .27):
                x0 = d*(w/2-.23)
                f.box(x0, y+offset, .235, .048, .048, .77, STEEL)
                f.box(x0+d*.6, y+offset, .265, .048, .048, .681, STEEL)
                f.disc(x0+d*.6, y+offset, -.018, .073, .066, '#93a3a3', 10)
                line = [(x0+d*(.3-.3*cos(k*pi/7)), y+offset, .6+.3*sin(k*pi/7))
                        for k in range(8)]
                for a, b in pairwise(line):
                    f.beam(a, b, .051, .051, STEEL)
            f.box(d*(w/2-.23), y, .17, .115, .59, .048, STEEL)


CANOPY_X = -1391.48
CANOPY_Y = (136.12+189.05)/2
SPAN = (189.05-136.12)/2


def posts():
    for i in range(16):
        y = -SPAN+.035+i*(2*SPAN-.07)/15
        for d in (-1, 1):
            if d > 0 and 174 < y+CANOPY_Y < 185.5:
                continue
            yield 1.036*d, y


def canopy(m):
    f = Frame(m, CANOPY_X, CANOPY_Y)
    # Keep the whole post shoe between the coping and the building. The
    # concrete service steps and two access bays interrupt the eastern row.
    profile = [(2.43*sin(i*.11), .672+2.43*cos(i*.11)) for i in range(-6, 7)]
    for i, ((x, z), (u, v)) in enumerate(pairwise(profile)):
        for j in range(15):
            a = -SPAN+j*2*SPAN/15
            b = a+2*SPAN/15
            f.face([(x, a, z), (u, a, v), (u, b, v), (x, b, z)],
                   ('#2b9681', '#2ca389', '#33b794', '#42b997', '#48bc9b', '#56bfa1')[
                       min(5, min(i, 11-i)+(j % 2))])
        f.face([(x, -SPAN, z-.039), (x, SPAN, z-.039), (u, SPAN, v-.039),
                (u, -SPAN, v-.039)], '#427968')
    for i in range(31):
        y = -SPAN+.035+i*(2*SPAN-.07)/30
        for (x, z), (u, v) in pairwise(profile):
            f.beam((x, y, z), (u, y, v), .045 if i % 2 else .074, .115, '#a0cfbe')
        if i % 2 == 0:
            f.box(0, y, 2.602, 2.97, .078, .091, '#72a099')
    for x, y in posts():
        f.box(x, y, 1.294, .112, .12, 2.727, '#6d9289')
        f.beam((x, y, 2.08), (.47*x, y, 2.602), .073, .09, '#81a99b')
        f.box(x, y, .077, .294, .29, .285, '#58695f')
        f.box(x, y, .233, .269, .259, .032, '#adbdaf')
        for sign in (-1, 1):
            f.box(x+.093*sign, y+.095, .258, .023, .023, .026, STEEL)
    for d in (-1, 1):
        f.box(d*1.488, 0, 2.568, .12, 2*SPAN+.089, .129, '#80a99a')
        f.box(d*1.529, 0, 2.634, .039, 2*SPAN+.091, .062, '#adc8b9')
        for y in (-SPAN+.52, SPAN-.52):
            f.disc(d*1.362, y, 1.227, .053, 2.571, '#8daaa1', 8)
            f.beam((d*1.364, y, 2.429), (d*1.5, y, 2.545), .093, .095, '#91b5a8')
            for h in (.32, 2.31):
                f.disc(d*1.362, y, h, .064, .058, '#64776c', 8)


def _pool_windows(side, positions):
    """High, narrow openings in the blue tiled wall. Local +y points in."""
    for u in positions:
        side.box(u, -.012, 2.371, .723, .053, 1.50, '#466577')
        side.box(u, -.051, 2.397, .608, .034, 1.361, '#193648')
        for i in range(9):
            side.box(u, -.082, 1.778+i*.154, .602, .065, .035, '#899999')
        side.box(u, -.058, 1.601, .789, .161, .061, '#b1cecf')


def _pool_wall(side, start, end, windows):
    width, x = end-start, (start+end)/2
    # Continuous tiled dado and glazed border below the vent sills.
    side.box(x, -.012, .066, width, .033, .209, '#60747b')
    side.box(x, -.017, .838, width, .047, 1.335, '#659db9')
    side.box(x, -.029, 1.528, width, .059, .055, '#b6cfd0')
    for i in range(1, 11):
        side.box(x, -.043, .168+i*.121, width, .009, .009, '#81b5c9')
    count = round(width/.153)
    for i in range(1, count):
        side.box(start+i*width/count, -.043, .836, .007, .008, 1.325, '#8ab7cd')
    _pool_windows(side, windows)


def _pool_eaves(f, w, h):
    # Flared white concrete lip, blue-grey underside and shallow dark roof.
    # Only the rim projects over the inner edge of the barrel vault.
    hw, hh = w/2, h/2
    profile = [(0, 3.251), (.38, 3.317), (.81, 3.543), (1.014, 3.753),
               (1.037, 3.895), (.906, 3.907), (.899, 3.798)]
    colors = ['#527d8f', '#7baabc', '#bed3d5', '#eeeeda', '#f7f5ea', '#afb8b9']
    def edge(d, z):
        return [(a*(hw+d), b*(hh+d), z) for a, b in ((-1,-1), (1,-1), (1,1), (-1,1))]
    for (lo, hi), color in zip(pairwise(profile), colors):
        a, b = edge(*lo), edge(*hi)
        for i in range(4):
            f.face([a[i-1], a[i], b[i], b[i-1]], color)
    # Dark membrane, with irregularly offset seams at the roll ends.
    f.box(0, 0, 3.603, w+.92, h+.92, .358, '#464346')
    for i in range(12):
        pitch = (w+1.806)/12
        x = (i-5.5)*pitch
        k = h*.244*sin(i*4.36)
        for j,(a,b) in enumerate(pairwise([-hh-.903,k,hh+.903])):
            f.rect(x,(a+b)/2,3.798,pitch,b-a,
                   ('#464649','#494748','#454445','#4c4a49')[(i*3+j)%4])


def _pool_ring(f):
    # The fly-through (16.1–17.2 s) shows the blue inside of this open drum.
    # Its outer diameter occupies just over a quarter of the long roof edge.
    x, y, r = -3.69, 5.53, 2.689
    f.disc(x, y, 3.82, r-.12, .036, '#568aa3', 48)

    def rim(t, radius, z):
        return x+radius*cos(t), y+radius*sin(t), z
    for i in range(48):
        a, b = i*tau/48, (i+1)*tau/48
        f.face([rim(a,r,3.79),rim(b,r,3.79),rim(b,r,5.133),rim(a,r,5.133)], '#eeeadd')
        f.face([rim(a,r-.141,5.133),rim(b,r-.141,5.133),rim(b,r-.141,3.79),
                rim(a,r-.141,3.79)], '#7db4cd')
        f.beam(rim(a,r-.07,5.141), rim(b,r-.07,5.141), .19, .064, '#f4f2e8')
        f.beam(rim(a,r,3.85), rim(b,r,3.85), .094, .105, '#aca79e')
    f.disc(x-2.588, y-.825, 4.476, .048, 1.373, '#867e74', 10)
    f.box(x+1.725,y+1.815,4.703,.427,.165,.251,'#506777', yaw=-.76)


def changing_room(m, record):
    """HS-048. West entrance from the SCAU meet photos, south wall from 16.09 s."""
    f, w, h = measured(m, record)
    # One deep porch interrupts the single-storey facade. Put the two unequal
    # wings either side of it, leaving an actual shadowed reveal, not a decal.
    west = Frame(m, *f.p(-w/2,0)[:2], f.a-pi/2)
    left, right, depth = -3.67, 1.64, 1.48
    blue = '#70b1ce'
    f.box(depth/2, 0, 1.601, w-depth, h, 3.39, blue)
    for a,b in ((-h/2,left),(right,h/2)):
        west.box((a+b)/2,depth/2,1.601,b-a,depth,3.39,blue)
    west.box((left+right)/2,depth/2,3.038,right-left,depth,.507,blue)
    _pool_wall(west,-h/2,left,[-8.07,-6.96,-5.85,-4.74])
    _pool_wall(west,right,h/2,[2.72,4,5.28,6.56,7.84])
    mid = (left+right)/2
    west.box(mid,depth/2,.001,right-left,depth+.136,.113,'#bab4a3')
    west.box(mid,.657,2.762,right-left,.948,.053,'#bdcbc6')
    west.box(mid,1.454,1.374,right-left-.008,.058,2.736,'#455964')
    west.box(mid-.77,1.406,1.195,2.573,.067,2.313,'#172f37')
    for d in (-1,1):
        west.box(mid-.77+d*.682,1.353,1.205,1.25,.079,2.331,'#527881')
        west.box(mid-.77+d*.682,1.297,1.53,1.117,.036,1.426,'#2c4c55')
        west.box(mid-.77+d*.119,1.214,1.227,.045,.11,.407,STEEL)
    # Low metal entry turn rails align with the original game collision edge.
    for x in (left+.13,mid-.69,right-.13):
        west.disc(x,.019,.555,.047,1.117,STEEL,10)
        west.box(x,.568,1.095,.073,1.136,.074,STEEL)
        west.disc(x,1.103,.555,.047,1.116,STEEL,10)
    for a,b in ((left+.14,mid-.71),(mid-.66,right-.14)):
        west.box((a+b)/2,.02,1.093,b-a,.077,.075,STEEL)
        for i in range(1,12):
            west.box(a+i*(b-a)/12,.02,.652,.026,.027,.854,'#829391')
    for x in (left-.172,right+.172):
        west.disc(x,-.103,1.591,.057,3.278,'#d8e0d7',10)
        west.beam((x,-.103,3.187),(x,-.451,3.331),.101,.105,'#d4dcd5')
    # The short wall facing the small pool has two distinct groups of slots.
    south = Frame(m, *f.p(0,-h/2)[:2], f.a)
    north = Frame(m, *f.p(0,h/2)[:2], f.a+pi)
    east = Frame(m, *f.p(w/2,0)[:2], f.a+pi/2)
    for side in (south,north):
        _pool_wall(side,-w/2,w/2,[-5.57,-4.43,-3.29,.97,2.11,3.25,4.39,5.53])
    _pool_wall(east,-h/2,h/2,[(i-6)*1.302 for i in range(13) if i not in (5,6,7)])
    _pool_eaves(f, w, h)
    _pool_ring(f)


def pool_stand(m):
    """White west stand. Eight stepped rows face east, service bays face the courts."""
    # Section from the survey photographs and the survey at 16.9 s. The roofline
    # seen from the courts is a split red backboard, not a flat shed roof.
    f = Frame(m, -1426.91, 165.5, pi/2)
    n, run, rise = 8, .676, .412
    for i in range(n):
        top = rise*(i+1)
        y = -2.84+(i+.5)*run
        f.box(0,y,top/2-.053,22.98,run,top+.106,'#bcbcb6')
        f.box(0,y,top+.01,23.007,run-.008,.041,'#deddd5')
        f.box(0,y-run/2,top-.057,23.009,.065,.084,'#aaa59c')
        for x in (-9.91,-5.15,-.39,4.37,9.13):
            f.box(x,y,top+.034,.022,run-.021,.014,'#aaa79b')
    f.box(0,2.702,1.816,22.98,.276,3.804,'#efede7')
    for x in (-5.75,5.75):
        f.box(x,2.526,3.945,10.41,.094,.761,'#a02342')
        f.box(x,2.527,4.349,10.454,.124,.065,'#cb465e')
        for d in (-1,1):
            f.box(x+d*4.932,2.659,3.794,.062,.176,1.068,'#937b73')
    for x in (-8.75,-4.19,.64,5.45,9.63):
        f.box(x,2.861,1.664,1.865,.092,1.17,'#cdcbc6')
        f.box(x,2.929,1.664,1.698,.061,1.03,'#394852')
        f.box(x,2.971,1.664,.049,.036,1.046,'#b3b3ad')
        f.box(x,2.971,1.664,1.717,.037,.062,'#b3b3ad')
    for x in (-6.48,2.96,11.02):
        f.box(x,2.875,1.124,1.36 if x<10 else .842,.105,2.289,'#959591')
        f.box(x,2.94,1.115,.055,.033,2.215,'#565653')
        f.box(x-.13,2.976,1.09,.032,.052,.271,'#acb3af')
    for x in (6.9,7.67):
        f.box(x,2.886,2.935,.328,.118,.328,'#7d7e7e')
    for sign in (-1,1):
        for i in range(n):
            y = -2.84+(i+.5)*run
            top = (i+1)*rise
            f.box(sign*11.38,y,top/2, .224,run,top+.29,'#eeece5')


def rail(f, length, gap=4.9, foot=.24, top=1.87, stone=False):
    """Brick piers and narrow dark iron panels along the local x axis."""
    count = ceil(length/gap)
    span = length/count
    metal = '#405352'
    if foot > 0:
        f.box(0, 0, foot/2-.12, length, .32, foot+.24, '#666e68' if stone else '#bb8371')
        f.box(0, 0, foot+.036, length, .365, .072, '#d6c8b0')
    for k in range(count+1):
        x = span*k-length/2
        f.box(x, 0, (top+foot)/2, .346, .384, top-foot, BRICK)
        f.box(x, 0, top-.045, .411, .452, .118, '#e5c9ad')
        f.box(x, 0, top+.04, .439, .468, .062, '#a25b4c')
    for z in (foot+.19, top-.27):
        f.box(0, 0, z, length, .062, .063, metal)
    n = ceil(span/.26)
    for j in range(count):
        for k in range(1, n):
            x = span*(j+k/n)-length/2
            f.box(x, 0, (top+foot-.04)/2, .028, .032, top-foot-.24, metal)


def retaining(m, a, b):
    # Along the southern and eastern boundary, match the changing height of
    # the street behind the wall, independently of the flat deck in front.
    length = dist(a, b)
    yaw = atan2(b[1]-a[1], b[0]-a[0])
    n = ceil(length/3.6)
    span = length/n
    f = Frame(m, *a, yaw)
    for j in range(n):
        t = (j+.5)*span
        X, Y, _ = f.p(t, -2.85)
        height = max(.44, m.ground(X, Y)-LEVEL+.19)
        f.box(t, -.11, height/2-.135, span+.005, .63, height+.27, '#554f4c')
        f.box(t, -.11, height+.042, span, .685, .11, '#a38b77')
        rows = max(1, round(height/.48))
        for k in range(rows):
            for i in range(4):
                f.box(t+(i-1.5)*span/4, .206, height*(k+.5)/rows, span/4-.029,
                      .018+.018*((k+j+i) % 3), height/rows-.031,
                      ('#736960', '#746756', '#615e55', '#8b7c68', '#826e61')[(k*3+j+i*i) % 5])
        for z in (.26, 1.03):
            f.box(t, -.07, height+z, span, .065, .063, '#374540')
        for k in range(14):
            f.box(t+(k-6.5)*span/14, -.07, height+.65, .029, .031, 1.19, '#3b453e')
        f.box(t-span/2, -.08, height+.628, .405, .444, 1.34, BRICK)
        f.box(t-span/2, -.08, height+1.164, .46, .49, .10, '#e3c6aa')
        f.box(t-span/2, -.08, height+1.30, .498, .535, .09, '#995247')


# A narrow raised planting bed closes the join against the foot of the east
# retaining wall. This landscaped edge is a game treatment, not a survey item.
BED = (-1372.49, 151.99, 1.584, 26.33)


def planting_bed(m):
    x, y, w, d = BED
    f = Frame(m, x, y)
    f.box(0, 0, .217, w-.09, d-.11, .617, '#907361')
    f.box(0, 0, .54, w-.352, d-.348, .047, '#594b39')
    for sign in (-1, 1):
        f.box(0, sign*(d/2-.106), .558, w, .212, .142, '#cebaa0')
        f.box(sign*(w/2-.108), 0, .558, .215, d-.438, .142, '#cebaa0')
        for i in range(16):
            f.box(sign*(w/2-.048), (i-7.5)*(d-.18)/16, .222, .064, (d-.18)/16-.022,
                  .496, ('#af785e', '#ac735a', '#b47c5d')[i % 3])
    # Staggered low plants. Every tip remains inside the stone edge.
    for j in range(72):
        t = (j-35.5)*.35
        u = (-1 if j % 2 else 1)*.243
        high = .895+.087*sin(j*2.05)
        phase = j*2.39996
        for k in range(9):
            a = phase+tau*k/9
            r = .336+.063*sin(3.47*k+j)
            c, s = cos(a), sin(a)
            b = .559
            mid = (u+r*.42*c, t+r*.42*s, high-.098)
            base = (u, t, b)
            side1 = (mid[0]-.097*s, mid[1]+.097*c, mid[2]-.054)
            side2 = (mid[0]+.097*s, mid[1]-.097*c, mid[2]-.054)
            tip = (u+r*c, t+r*s, high-.055+.105*sin(k*2.893+j))
            shade = ('#567837', '#6f913f', '#487243', '#89a34e', '#6b8b40')[(k+3*j) % 5]
            f.m.mesh([f.p(*pt) for pt in (base, side2, mid, side1, tip)],
                     [(0, 1, 2), (1, 4, 2), (4, 3, 2), (3, 0, 2)], shade)
        if j % 3 == 1:
            f.disc(u, t, high-.08, .018, .34, '#658c4a', 5)
            for k in range(5):
                a = phase+tau*k/5
                f.disc(u+.045*cos(a), t+.045*sin(a), high+.075, .042, .043,
                       '#e9b076' if j % 2 else '#ebd9b5', 6)


def pool_deck(m, sport, house):
    f = Frame(m, -1401, 165.2)
    # The tiled deck is below the water plane. Slightly raised precast
    # coping, individual non-reflective joints and alternating tile courses.
    f.box(0, 0, -.193, 59.1, 60.6, .25, '#c8c3b4')
    for k in range(51):
        y = (k-25)*1.18
        f.rect(0, y, -.059, 59.03, 1.148, ('#c9c8bd', '#c7c6b9', '#d2cfc3')[k % 3])
    for k in range(49):
        f.rect((k-24)*1.19, 0, -.054, .019, 60.48, '#96978d')
    for k in range(51):
        f.rect(0, (k-25)*1.18+.59, -.05, 59.05, .016, '#a7a59b')
    for x in (-25, -19, -9, 1, 12, 22):
        f.rect(x, 27.02, -.047, .5, .55, '#687575')
        for j in range(4):
            f.rect(x+(j-1.5)*.102, 27.02, -.041, .05, .5, '#9c9e97')
    pool(m, sport[693294863], 8)
    pool(m, sport[693383728], 4)
    canopy(m)
    changing_room(m, house)
    planting_bed(m)
    retaining(m, (-1430.16, 135.04), (-1371.28, 135.04))
    retaining(m, (-1371.28, 135.04), (-1371.28, 189.13))
    rail(Frame(m, -1430.22, 165.1, pi/2), 59.74)
    rail(Frame(m, -1414.5, 195.12), 31.45, foot=.14)
    # A row of wheeled lane-line reels alongside the gate to the track.
    for i in range(9):
        x = -27.4+i*1.62
        for d in (-1, 1):
            f.box(x+d*.474, 29.05, .512, .057, 1.01, 1.096, '#b6bcad')
            f.box(x+d*.474, 29.05, .05, .104, 1.35, .106, '#596765')
        for j in range(12):
            t = tau*j/12
            col = ('#e5ca7f', '#7abfb3', '#ece5d2', '#79b9b4')[i % 4]
            f.box(x, 29.05+.371*cos(t), .622+.371*sin(t), .904, .21, .213, col)
    pool_stand(m)
    for j in range(6):
        y = -19.5+j*7.67
        f.box(-29.48, y, .98, .062, 4.23, 1.17, '#e4ded8')
        for i in range(5):
            f.box(-29.519, y+(i-2)*.77, .88+.13*(i % 2), .032,
                  .565, .42+.29*(i % 2), ('#913b43', '#525f74', '#873f36')[i % 3])


def goal(f, y, sign):
    for side in (-1, 1):
        x = side*3.66
        f.box(x, y, 1.247, .112, .11, 2.45, CHALK)
        f.beam((x, y+sign*.71, 2.405), (x, y+sign*1.79, .056), .075, .075, STEEL)
        f.box(x, y+sign*.36, 2.402, .069, .721, .072, STEEL)
        f.box(x, y+sign*.91, .065, .072, 1.82, .074, STEEL)
    f.box(0, y, 2.45, 7.434, .114, .118, CHALK)
    f.box(0, y+sign*1.79, .065, 7.39, .078, .09, STEEL)
    for i in range(21):
        x = (i-10)*.362
        f.beam((x, y+sign*.71, 2.39), (x, y+sign*1.79, .064), .018, .018, '#ced3cc')
    for i in range(1, 8):
        f.box(0, y+sign*(1.79-1.08*i/8), .064+2.33*i/8, 7.31, .018, .018, '#ced3cc')


def football(m, record):
    f, width, length = measured(m, record)
    # The 18 s view shows a series of transverse light and dark strips.
    # Inset the white markings from the surveyed grass perimeter.
    # The north corners of the survey rectangle extend into lane one.
    # Bevel the grass only, retaining the full surveyed line layout.
    for i in range(22):
        y = (i-10.5)*length/22
        a, b = i*length/22-length/2, (i+1)*length/22-length/2
        xa = width/2-.04
        xb = xa-(.945 if i == 21 else 0)
        f.face([(-xa, a, .013), (xa, a, .013), (xb, b, .013), (-xb, b, .013)],
               ('#487553', '#28503f', '#4e7f50', '#294d3b')[i % 4])
        for d in (-1, 1):
            pts = [(d*(xa-.72), a, .019), (d*xa, a, .019),
                   (d*xb, b, .019), (d*(xb-.72), b, .019)]
            f.face(pts if d > 0 else pts[::-1], '#36715a' if i % 2 else '#42765a')
        for j in range(11):
            f.rect((j-5)*5.74, y, .021, .035, length/22,
                   '#42724e' if i % 2 == 0 else '#2c5340')
    w, h = width-3.02, length-3.34
    ink = '#dfdfcd'
    f.boundary(0, 0, .041, w, h, .15, ink)
    f.rect(0, 0, .039, w, .145, ink)
    f.arc(0, 0, .046, 9.15, .149, ink, n=72)
    for s in (-1, 1):
        y = s*h/2
        for depth, half in [(16.5, 20.16), (5.5, 9.16)]:
            f.rect(0, y-s*depth, .043, 2*half, .143, ink)
            for d in (-1, 1):
                f.rect(d*half, y-s*depth/2, .042, .141, depth, ink)
        a = -s*pi/2
        f.arc(0, y-s*11, .044, 9.15, .12, ink, a-.923, a+.923, 24)
        for d in (-1, 1):
            t = atan2(-s, -d)
            f.arc(d*w/2, y, .045, 1, .11, ink, t-pi/4, t+pi/4, 8)
        f.disc(0, y-s*11, .043, .18, .019, ink)
        goal(f, y, s)
    f.disc(0, 0, .055, .185, .016, ink)


def tent(f, x, y):
    for a in (-1, 1):
        for b in (-1, 1):
            f.box(x+a*1.66, y+b*1.77, 1.08, .069, .074, 2.15, STEEL)
    for sign in (-1, 1):
        f.box(x, y+sign*1.84, 2.076, 3.7, .045, .19, '#285996')
        f.box(x+sign*1.84, y, 2.076, .053, 3.68, .19, '#244e91')
        f.box(x+.4*sign, y, .38, .375, 3.18, .087, '#d6d7b9')
        for k in (-1, 1):
            f.box(x+.4*sign, y+k*1.27, .19, .24, .15, .38, '#706958')
    for i in range(4):
        pts = [(x+1.84*cos(t)*sqrt(2), y+1.84*sin(t)*sqrt(2), 2.17)
               for t in [i*pi/2+pi/4, i*pi/2+3*pi/4]]
        f.face(pts+[(x, y, 2.96)], ('#3c78b9', '#4186d1', '#356baa', '#498fd8')[i])


def track_ring(f, r, width, z, color, run=40):
    for d in (-1, 1):
        f.rect(d*r, 0, z, width, run*2, color)
        a = d*pi/2
        f.arc(0, run*d, z, r, width, color, a-pi/2, a+pi/2, 72)


def stadium(m, sport):
    f = Frame(m, *TRACK)
    # Fill both bends in sectors, keeping the radius and tangent common to
    # the rubber lanes, the thin white lane markings and both drainage bands.
    f.box(0, 0, -.229, 88.88, 80, .441, '#44765b')
    f.rect(0, 0, 0, 86.8, 80, OXIDE)
    for d in (-1, 1):
        t = d*pi/2
        pts = [(0, d*40, 0)] + [(43.4*cos(t-pi/2+i*pi/72), d*40+43.4*sin(t-pi/2+i*pi/72), 0)
                                 for i in range(73)]
        m.mesh([f.p(*p) for p in pts], [(0, i+1, i+2) for i in range(72)], OXIDE)
        for k in range(72):
            p, q = pts[k+1], pts[k+2]
            f.face([p[:2]+(-.46,), q[:2]+(-.46,), q, p], '#805f52')
        f.arc(0, d*40, -.01, 43.89, 1.03, '#4c775e', t-pi/2, t+pi/2, 72)
        # Full outer fascia. The previous bend had a free horizontal flange.
        for k in range(72):
            a, b = t-pi/2+k*pi/72, t-pi/2+(k+1)*pi/72
            x, y = 44.405*cos(a), d*40+44.405*sin(a)
            u, v = 44.405*cos(b), d*40+44.405*sin(b)
            f.face([(x, y, -.428), (u, v, -.428), (u, v, -.01), (x, y, -.01)], '#527961')
    for i in range(6):
        track_ring(f, 37.4+i+.5, 1, .011,
                   ('#ac4443', '#b74b48', '#b74e4a', '#b04747', '#ad4647', '#b04a48')[i])
    track_ring(f, 37.16, .46, .024, '#44836f')
    for i in range(7):
        track_ring(f, 37.4+i, .104, .037, '#f2d4c2')
    for s in (-1, 1):
        f.rect(40.41*s, s*25.34, .052, 6.07, .116, CHALK)
        for i in range(6):
            f.rect((37.9+i)*s, s*(24.7-i*3.32), .046, .87, .072, '#edd6be')
            f.rect((37.9+i)*s, s*(26.8-i*3.32), .047, .208, .45, '#69a59f')
        # Long jump sand and runway on opposite ends.
        y = -52.35 if s < 0 else 56.9
        x = 20.45*s
        f.rect(x, y, .019, 8.06, 4.78, '#e0b995')
        f.rect(x, y, .028, 7.77, 4.5, '#f3d6aa')
        for z in (-1.3, 0, 1.3):
            f.rect(-3.5*s, y+z, .025, 39.65, .069, '#dfb59e')
        f.rect(x-5*s, y, .02, .268, 2.57, CHALK)
    # Two covered landing mats and the board at the far end of the video.
    for x, col in [(-14, '#774b47'), (1, '#85ccea')]:
        f.box(x, 61.13, .446, 7, 4.18, .88, '#dbdbd3' if x < 0 else '#255486')
        f.box(x, 61.13, .965, 7.12, 4.27, .17, col)
        for k in (-1, 1):
            f.box(x+k*1.27, 61.13, 1.054, .065, 4.23, .033, '#afa2a1')
    for s in (-1, 1):
        f.box(16+s*2.56, 82.91, 2.6, .225, .26, 5.56, '#54574f')
    f.box(16, 82.91, 4.05, 7.04, .415, 3.85, '#77796b')
    f.box(16, 82.68, 4.05, 6.79, .061, 3.56, '#2c3637')
    for sign in (-1, 1):
        f.box(16+sign*3.466, 82.651, 4.051, .086, .099, 3.765, '#757a70')
        f.box(16, 82.656, 4.05+sign*1.846, 6.921, .092, .065, '#808477')
        f.beam((16+sign*2.56, 82.868, 1.023),
               (16+sign*1.025, 82.868, 2.151), .115, .124, '#63665a')
    football(m, sport[316797587])
    tent(f, -35.42, -35.4)
    tent(f, -46.2, 48.24)
    for j in range(6):
        for k in range(3):
            f.rect(-25+j*1.66, -36.7+k*1.58, .036, .367, .173, '#e2d373')
    for y0, y1 in [(-46, 1.3), (15, 45)]:
        rail(Frame(m, *f.p(46.64, (y0+y1)*.5)[:2], TRACK[2]+pi/2),
             y1-y0, 4.54, foot=.29, top=1.86)
    # Low stepped terrace west of lane six, split by cross-aisles.
    for center in (-23.3, -1.2, 20.9):
        for i in range(6):
            x, z = -45.06-i*.75, .29+i*.33
            f.box(x, center, z*.5-.22, .764, 20.32, z+.44, '#aaab9f')
            f.box(x, center, z+.038, .778, 20.33, .072, '#dddace')
            for j in range(6):
                f.box(x+.12, center+(j-2.5)*3.22, z+.121, .394, 3.05, .119,
                      '#719297' if (i+j) % 3 else '#729b97')
        f.box(-49.3, center, 1.04, .193, 20.41, 3.16, '#adaba2')
        f.box(-49.3, center, 2.711, .25, 20.54, .21, '#ece6d7')


def hoop(f, y, d):
    f.box(0, y+d*.627, 1.471, .121, .128, 2.97, '#2b6484')
    f.beam((0, y+d*.62, 2.43), (0, y-d*.94, 3.42), .093, .129, '#2b6484')
    f.box(0, y-d*.92, 3.422, 1.79, .086, 1.04, '#e3eeee')
    f.box(0, y-d*.971, 3.422, 1.59, .028, .877, '#8fb3bc')
    f.box(0, y-d*1.01, 3.32, .68, .046, .513, CHALK)
    f.box(0, y-d*1.044, 3.32, .558, .033, .405, '#617f89')
    f.arc(0, y-1.304*d, 3.083, .272, .058, '#c15439', n=14)
    for i in range(8):
        a = i*tau/8
        f.beam((.253*cos(a), y-1.304*d+.253*sin(a), 3.065),
               (.146*cos(a), y-1.304*d+.146*sin(a), 2.686), .022, .022, CHALK)


def court(m, record):
    f, w, h = measured(m, record)
    kind = record['tags']['sport']
    basket = kind == 'basketball'
    tennis = kind == 'tennis'
    apron = '#97403f' if basket else '#558776'
    color = '#1797c7' if basket else '#35889a' if tennis else '#c37b5f'
    f.box(0, 0, -.194, w+1.78, h+1.78, .388, apron)
    f.rect(0, 0, .012, w, h, color)
    f.boundary(0, 0, .044, w, h)
    if basket:
        if h > 20:
            f.disc(0, 0, .023, 1.79, .013, '#c16151', 32)
            f.arc(0, 0, .041, 1.8, .08)
            f.rect(0, 0, .049, w, .08, CHALK)
        for d in ((-1, 1) if h > 20 else (-1,)):
            y = d*h/2
            f.rect(0, y-2.85*d, .024, 4.85, 5.7, '#b95c51')
            f.boundary(0, y-2.85*d, .042, 4.85, 5.7, .07)
            t = -d*pi/2
            f.arc(0, y-5.7*d, .039, 1.8, .075, CHALK, t-pi/2, t+pi/2)
            f.arc(0, y-1.22*d, .034, 6.47, .087, CHALK, t-pi/2, t+pi/2)
            for s in (-1, 1):
                f.rect(6.47*s, y-.61*d, .038, .076, 1.22, CHALK)
            hoop(f, y, d)
        return
    nw, nh = (10.97, 23.77) if tennis else (8.62, 18.0)
    if tennis:
        f.boundary(0, 0, .041, nw, nh, .065)
        f.boundary(0, 0, .049, 8.23, nh, .061)
        f.rect(0, 0, .05, .068, 12.8, CHALK)
    for s in (-1, 1):
        f.rect(0, s*(6.4 if tennis else 3), .038, 8.23 if tennis else nw, .075, CHALK)
    top = 1.05 if tennis else 2.42
    f.rect(0, 0, .04, nw, .068, CHALK)
    for k in (-1, 1):
        f.disc(k*(nw/2+.25), 0, top/2, .062, top+.15, '#3d5b65', 8)
    f.box(0, 0, top, nw+.52, .061, .079, CHALK)
    for k in range(6):
        f.box(0, 0, top-.16*(k+1), nw+.49, .018, .018, '#445453')
    for k in range(-21, 22):
        f.box(k*(nw+.45)/43, 0, top-.48, .018, .016, .96, '#495959')


def obstacles():
    """Oriented boxes, excluding the open approach across y=201 and both gates."""
    low = LEVEL
    out = [
        ((-1382.441, 179.825, low+1.927), (13.349, 17.982, 3.918), .01367),
        ((-1426.91, 165.5, low+1.844), (5.68, 22.98, 3.796), 0),
        ((-1430.22, 165.1, low+.88), (.39, 59.74, 1.89), 0),
        ((-1414.5, 195.12, low+.9), (31.45, .39, 1.89), 0),
        ((-1421.92, 194.25, low+.54), (14.18, 1.22, 1.08), 0),
        ((-1400.72, 135.04, low+2.6), (58.88, .64, 5.6), 0),
        ((-1371.28, 162.085, low+2.7), (.65, 54.09, 5.8), 0),
        ((-1407.16, 164.685, low+.23), (27.54, 50.06, .52), .00583),
        ((-1382.461, 151.296, low+.23), (14.06, 24.23, .52), -.00868),
    ]
    f = Frame(None, *TRACK)
    for y0, y1 in [(-46, 1.3), (15, 45)]:
        out.append((f.p(46.64, (y0+y1)/2, .89), (.38, y1-y0, 1.91), f.a))
    for y in (-23.3, -1.2, 20.9):
        out.append((f.p(-47.18, y, 1.19), (4.6, 20.38, 2.61), f.a))
    for x in (-14, 1):
        out.append((f.p(x, 61.13, .52), (7.1, 4.27, 1.05), f.a))
    for x in (-2.56, 2.56):
        out.append((f.p(16+x, 82.91, 2.6), (.24, .28, 5.5), f.a))
    for x, y in posts():
        out.append(((CANOPY_X+x, CANOPY_Y+y, low+1.25), (.28, .28, 2.67), 0))
    for x, y in ((-35.42, -35.4), (-46.2, 48.24)):
        for dx in (-1.66, 1.66):
            for dy in (-1.77, 1.77):
                out.append((f.p(x+dx, y+dy, 1.08), (.086, .086, 2.183), f.a))
        out.append((f.p(x, y, .225), (1.18, 3.18, .51), f.a))
    net = Frame(None, -1383.972, 292.38, -.09302)
    for y in (-49.582, 49.582):
        sign = 1 if y > 0 else -1
        for x in (-3.66, 3.66):
            out.append((net.p(x, y+sign*.902, 1.215), (.109, 1.833, 2.446), net.a))
        out.append((net.p(0, y+sign*1.248, 1.174), (7.316, .35, 2.387), net.a))
    for n, (x, y, w, h, a) in zip(COURTS, _PADS):
        f = Frame(None, x, y, a)
        if 922693990 <= n <= 922693994:
            for d in ((-1, 1) if h > 20 else (-1,)):
                out.append((f.p(0, d*(h/2+.627), 1.47), (.13, .13, 2.97), a))
        else:
            span = 11.47 if n in COURTS[:3] else 9.12
            out.append((f.p(0, 0, .76), (span, .08, 1.52), a))
    x, y, w, d = BED
    out.append(((x, y, low+.425), (w, d, .979), 0))
    return out


def build(m, geo):
    sport = {r['id']: r for r in geo['sport']}
    house = next(r for r in geo['buildings'] if r['id'] == IDS[0])
    pool_deck(m, sport, house)
    stadium(m, sport)
    for n in COURTS:
        court(m, sport[n])
