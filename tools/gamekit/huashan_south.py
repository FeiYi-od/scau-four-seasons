# SPDX-License-Identifier: MIT
"""Four Huashan engineering buildings, in survey metres east / north / up.

OSM outlines © OpenStreetMap contributors (ODbL 1.0). Stair locations and
portico: https://country.southcn.com/xczx/b3e38f5f1c.shtml (photo 3).
Riser counts follow local terrain. Roof pitches, storeys,
planting beds, fenestration and materials are estimates from the 8–17 s
fly-through and the overhead reference, not measured construction details.
"""
from math import atan2, cos, sin, pi, tau
from itertools import pairwise


IDS = [865860587, 693341416, 1065818651, 1065818652]
# Suppress corresponding supports as well as the original generic geometry.
REMOVED_ENTRIES = {865860587: (1, 2, 3, 4, 5), 693341416: (1, 5, 6),
                   1065818651: (1,), 1065818652: (2,)}
WHITE = '#efece1'
TRIM = '#d6d4c9'
CONCRETE = '#bab7af'
SHADOW = '#565e60'
GLASS = '#52616a'
BRICK = '#b56d5c'
SALMON = '#ca8373'
TILE = '#486750'
RIDGE = '#344e40'


class Block:
    """A local frame whose front is the negative Y face."""

    def __init__(self, m, base, center, yaw=0):
        self.m = m
        self.x, self.y, self.z = center[0], center[1], base
        self.a, self.c, self.s = yaw, cos(yaw), sin(yaw)

    def p(self, x, y, z):
        return self.x+x*self.c-y*self.s, self.y+y*self.c+x*self.s, self.z+z

    def at(self, x, y, z=0, a=0):
        X, Y, Z = self.p(x, y, z)
        return Block(self.m, Z, (X, Y), self.a+a)

    def box(self, x, y, z, w, d, h, col, a=0):
        self.m.box(self.p(x, y, z), (w, d, h), col, self.a+a)

    def line(self, start, end, w, h, col):
        self.m.beam(self.p(*start), self.p(*end), w, h, col)

    def face(self, pts, col):
        self.m.mesh([self.p(*q) for q in pts], [tuple(range(len(pts)))], col)

    def rod(self, x, y, z, r, h, col, n=10):
        self.m.cylinder(self.p(x, y, z), r, h, col, n)

    def panel(self, x, y, z, w, h, col):
        self.face([(x-w/2, y, z-h/2), (x+w/2, y, z-h/2),
                   (x+w/2, y, z+h/2), (x-w/2, y, z+h/2)], col)


def window(f, x, z, w, h, panes=4, shade=GLASS, frame=TRIM):
    """Recess shadow, blue-grey glazing and projecting sill at the facade."""
    f.panel(x, -.027, z, w+.18, h+.15, frame)
    f.panel(x, -.048, z, w, h, shade)
    f.panel(x, -.054, z+h*.34, w, h*.25, '#738186')
    for j in range(1, panes):
        f.panel(x-w*.5+w*j/panes, -.064, z, .058, h, frame)
    f.panel(x, -.068, z+h*.19, w, .063, frame)
    f.box(x, -.078, z-h/2-.052, w+.28, .206, .099, frame)


def door(f, x=0, width=3.08, height=2.91):
    f.box(x, -.06, height/2, width+.32, .19, height+.12, TRIM)
    f.panel(x, -.166, height/2, width, height, '#304651')
    for d in (-1, 1):
        f.panel(x+d*(width/4), -.178, .95, width/2-.14, 1.65, '#52646a')
        f.box(x+d*.14, -.212, 1.16, .046, .08, .44, '#cdc2a1')
    f.box(x, -.177, 2.2, width, .064, .079, WHITE)
    f.box(x, -.177, height/2, .066, .059, height, WHITE)


def parapet(f, w, d, z, col=WHITE, rise=.59):
    for s in (-1, 1):
        f.box(s*(w/2-.094), 0, z+rise*.5, .185, d, rise, col)
        f.box(0, s*(d/2-.094), z+rise*.5, w-.38, .185, rise, col)
        f.box(0, s*(d/2-.094), z+rise, w, .255, .063, '#dddacf')
        f.box(s*(w/2-.094), 0, z+rise, .255, d-.5, .063, '#dddacf')


def ac(f, x, z):
    f.box(x, -.24, z, .897, .46, .639, '#d1d0c5')
    f.panel(x-.11, -.48, z, .49, .47, '#888d89')
    for j in range(4):
        f.panel(x-.11, -.489, z-.15+.1*j, .48, .035, '#b8b8ae')
    f.panel(x+.27, -.483, z+.07, .125, .192, '#849da3')


def traditional_roof(f, w, d, eave, rise, hip, rows=8, gable=False):
    """Swept eaves, a curved pitch, tiled courses and raised ridge caps.

    Both long slopes and both end hips share their boundary samples. With
    gables the hips stop at a vertical plaster tympanum beneath the ridge.
    """
    half, depth = w/2, d/2
    def profile(i):
        t = i/rows
        return half-hip*min(t*(2 if gable else 1), 1), depth*(1-t), eave+rise*(.53*t+.47*t*t)
    def pos(i, u, side):
        r, b, h = profile(i)
        sweep = abs(u)**6*(1-i/rows)**1.8
        return u*r, side*b, h+sweep*min(.69, rise*.161)
    count = max(12, int(w/.58))
    for side in (-1, 1):
        for i in range(rows):
            for j in range(8):
                a, b = -1+j*.25, -1+(j+1)*.25
                pts = [pos(i, a, side), pos(i, b, side), pos(i+1, b, side), pos(i+1, a, side)]
                f.face(pts if side < 0 else pts[::-1],
                       ('#577360', '#55715d', '#586f5d', '#52705a')[(j+3*i) % 4])
        for j in range(count+1):
            t = -1+2*j/count
            for i in range(0, rows, 2):
                # Follow the same sampled facets as the skin.
                a = pos(i, t, side)
                b = pos(min(rows, i+2), t, side)
                f.line(a, b, .056 if j % 4 else .083, .088,
                       '#405d4e' if j % 2 else '#66806a')
        # Sweep one continuous eave instead of overlapping beam end caps.
        for width,h,drop,color in [(.22,.231,0,RIDGE),(.165,.209,.22,'#734939')]:
            pts = []
            faces = [(0,3,2,1)]
            for j in range(17):
                x,y,z = pos(0,-1+j/8,side)
                pts.extend(f.p(x,y+dy*width/2,z-drop+dz*h/2)
                           for dy,dz in ((-1,-1),(1,-1),(1,1),(-1,1)))
                if j:
                    for k in range(4):
                        a,b = 4*j+k,4*j+(k+1)%4
                        faces.append((a-4,b-4,b,a))
            faces.append((64,65,66,67))
            f.m.mesh(pts,faces,color)
    endrow = rows//2 if gable else rows
    for side in (-1, 1):
        for i in range(endrow):
            a, b = pos(i, side, -1), pos(i, side, 1)
            c, e = pos(i+1, side, 1), pos(i+1, side, -1)
            pts = [a, b, c, e] if i+1 < rows else [a, b, c]
            f.face(pts if side > 0 else pts[::-1], TILE)
            for v in (-1, 1):
                f.line(pos(i, side, v), pos(i+1, side, v), .249, .23, RIDGE)
        if gable:
            a, b = pos(endrow, side, -1), pos(endrow, side, 1)
            c = pos(rows, side, 1)
            pts = [a, b, c]
            f.face(pts if side > 0 else pts[::-1], '#f1e9cf')
            for v in (-1, 1):
                for j in range(endrow, rows):
                    f.line(pos(j, side, v), pos(j+1, side, v), .25, .272, RIDGE)
            f.line((c[0], 0, c[2]-.21), (c[0], 0, a[2]), .18, .18, '#99634b')
        f.line((side*(half-hip-.18), 0, eave+rise),
               (side*(half-hip+.43), 0, eave+rise+.342), .324, .377, RIDGE)
    f.box(0, 0, eave+rise, w-2*hip, .406, .44, RIDGE)
    f.box(0, 0, eave+rise+.227, w-2*hip+.19, .24, .095, '#7c8b74')


def terrace_steps(f):
    """Visible east dogleg and the separate north pavilion approach."""
    def surface(x0, x1, y0, y1, top):
        f.m.step(f.p(x0,y0,top), f.p(x1,y0,top), f.p(x1,y1,top), f.p(x0,y1,top))

    def tread(x, y, w, d, top, low):
        f.box(x, y, (top+low)/2, w, d, top-low, '#d9d6ce')
        surface(x-w/2, x+w/2, y-d/2, y+d/2, top)

    # Carry the walking surface from the eastern landing across the paving
    # to the main door, and along the terrace to the north pavilion steps.
    # Keep it outside the hall and both wings.
    surface(6.49,20.88,-44.46,44.46,.398)
    surface(20.88,21.305,-44.46,44.46,.354)
    surface(1.6,6.49,-10.71,10.71,.398)
    # The ground meets the paving at the northwest corner.
    surface(-18.35,4.03,39.93,44.46,.398)
    surface(4.03,6.49,39.93,44.46,.354)
    surface(-20.43,4.03,-44.46,-39.93,.398)
    surface(4.03,6.49,-44.46,-39.93,.354)
    for y in (-44.705,44.705):
        surface(-18.35,21.305,y-.245,y+.245,.354)
    for x in (6.62,14.04):
        surface(x-.1295,x+.1295,-44.42,44.42,.477)

    # East stair turns north at a landing. Terrain rises west of the
    # second run, so its foot exits to the west along the same contour.
    tread(21.24, 0, .52, 3.18, .41, -.74)
    for i in range(10):
        tread(21.68+.36*i, 0, .36, 3.18, .41-.12*(i+1), -2.34)
    tread(26.54, 0, 2.88, 3.18, -.79, -3.55)
    for i in range(9):
        tread(26.54, 1.77+.36*i, 2.88, .36, -.79-.117*(i+1), -3.45)
    tread(26.54, 5.63, 2.88, 1.6, -1.843, -3.28)
    for a,b in [((21.41,-1.55,1.39),(25.1,-1.55,.19)),
                ((21.41,1.55,1.39),(25.1,1.55,.19)),
                ((25.1,-1.55,.19),(27.94,-1.55,.19)),
                ((27.94,-1.55,.19),(27.94,1.59,.19)),
                ((25.14,1.59,.19),(25.14,4.83,-.863)),
                ((27.94,1.59,.19),(27.94,4.83,-.863)),
                ((27.94,4.83,-.863),(27.94,6.36,-.863)),
                ((27.94,6.36,-.863),(25.2,6.36,-.863))]:
        f.line(a,b,.123,.126,WHITE)
        for i in range(5):
            u,v,h = (x+(y-x)*i/5 for x,y in zip(a,b))
            f.box(u,v,h-.48,.107,.108,1.201,TRIM)
    # Short north approach to the raised central door between two posts.
    tread(-7.8,40.29,3.94,1.3,1.358,.34)
    for j in range(6):
        tread(-7.8,41.1+.32*j,3.94,.32,1.358-.137*(j+1),.34)
    for x in (-9.7,-5.9):
        f.line((x,40.94,2.246),(x,42.86,1.424),.146,.131,WHITE)
        for i in range(4):
            f.box(x,40.94+i*.64,1.79-.274*i,.133,.136,1.02,TRIM)


def agricultural(m, record):
    p = record['xy']
    yaw = atan2(p[5][1]-p[0][1], p[5][0]-p[0][0])
    center = [(p[0][i]+p[4][i])/2 for i in range(2)]
    f = Block(m, m.pads[record['id']], center, yaw)
    # The survey polygon wraps the whole raised platform, including the
    # paved eastern half and the southwest notch beside the service stair.
    f.box(0, 0, -2.122, 42.63, 89.9, 4.86, '#d3d2c9')
    f.box(-25.34, -34.12, -1.59, 8.099, 21.66, 3.794, '#d2d2c6')
    f.box(0, 0, .332, 42.61, 89.9, .044, '#b6b0a4')
    terrace_steps(f)
    for x, w, c in [(10.32, 7.16, '#d2cdbf'), (15.41, 2.66, '#bdb7a8'),
                    (18.88, 4, '#aaa49d'), (-8.2, 24.46, '#c4bcae')]:
        f.box(x, 0, .374, w, 88.92, .048, c)
    f.box(5.26, 0, .374, 2.46, 21.42, .048, '#c4bcae')
    for x in (6.62, 14.04):
        f.box(x, 0, .418, .259, 88.84, .118, '#716f69')
    for side in (-1, 1):
        f.box(5.64, 25.31*side, .46, 1.61, 29.2, .15, '#687944')
        f.box(21.21, side*23.84, .667, .212, 41.89, .739, WHITE)
        for j in range(12):
            f.box(21.156, side*(3.3+j*3.7), .905, .385, .405, 1.247, '#d8d9d2')
            f.box(21.156, side*(3.3+j*3.7), 1.553, .469, .485, .139, WHITE)
        f.box(21.159, side*23.73, 1.309, .122, 41.45, .166, '#e0e0d6')
        f.box(0, side*44.88, -.407, 42.86, .38, 1.42, '#eceae1')
    garage = f.at(21.335, 0, 0, pi/2)
    for i in range(11):
        x = (i-5)*7.87
        garage.panel(x, -.04, -1.93, 6.63, 2.179, SHADOW)
        garage.box(x, -.108, -.76, 7.02, .342, .21, WHITE)
    # South vehicle portal below the driveway, without the generic staircase.
    portal = f.at(11.65, -45.106)
    portal.panel(0, -.019, -2.193, 5.74, 3.18, '#485250')
    portal.box(0, -.26, -.526, 6.17, .617, .44, WHITE)
    for d in (-1, 1):
        portal.box(2.97*d, -.17, -2.135, .264, .417, 3.266, '#d8d7cb')
        portal.panel(d*2.537, -.03, -2.079, .25, 2.726, '#858477')
    for j in range(4):
        portal.panel(0, -.041, -.893-.097*j, 5.676, .089, '#cabfaf')
    # Front and rear pavilions interrupt the long hall. Their roof ridges
    # turn through 90° and expose the small pale gables visible in the clip.
    for d in (-1, 1):
        g = f.at(-7.8, d*31.46)
        g.box(0, 0, 3.328, 22.35, 16.37, 5.83, '#a96252')
        g.box(0, 0, .644, 23.11, 16.94, .513, WHITE)
        for k in (-1, 1):
            side = g.at(0, k*8.195, 0, 0 if k < 0 else pi)
            for j in range(6):
                if d > 0 and k > 0 and j in (2, 3):
                    continue
                window(side, (j-2.5)*3.48, 2.55, 2.53, 2.21, 3, '#354247', '#d6ada0')
            if d > 0 and k > 0:
                door(side.at(0,0,1.358),0,3.47,2.89)
            for j in range(7):
                if d > 0 and k > 0 and j == 3:
                    continue
                x = (j-3)*3.48
                side.box(x, -.8, 3.09, .41, .49, 5.38, '#ce8f7f')
                side.box(x, -.8, .724, .66, .75, .65, '#d3c5b4')
                side.line((x, -.79, 3.69), (x, -1.97, 5.736), .26, .276, '#dab3a2')
            side.box(0, -1.38, 5.408, 23.68, .329, .297, '#775043')
            edge = g.at(k*11.19, 0, 0, k*pi/2)
            for j in (-1, 0, 1):
                window(edge, j*4.17, 2.45, 2.76, 2.25, 4, '#334446')
            for i in range(5):
                edge.box((i-2)*3.74, -.711, 3.083, .379, .426, 5.4, '#d59783')
        traditional_roof(g, 26.82, 21.12, 5.92, 5.48, 4.42, gable=True)
    main = f.at(-7.85, 0, 0, pi/2)
    main.box(0, 0, 4.228, 47.5, 18.88, 7.67, '#a76150')
    main.box(0, 0, .718, 47.88, 19.47, .64, WHITE)
    # The projecting entrance faces the east terrace only (9.8 and 13 s).
    for d in (-1, 1):
        side = main.at(0, d*9.45, 0, pi if d > 0 else 0)
        for i in range(-5,6):
            x = i*3.941
            window(side, x, 6.117, 1.607, 1.843, 2, '#37444a', '#8b594b')
            if (d < 0 and abs(i)>1) or d > 0:
                window(side, x, 2.531, 1.746, 1.99, 2, '#304047', '#865246')
        if d > 0:
            continue
        door(side.at(0, 0, .398), 0, 3.28)
        for k in (-6.21,-2.28,2.28,6.21):
            side.rod(k, -3.18, 2.185, .258, 3.64, '#be322c', 16)
            side.rod(k, -3.18, .681, .397, .567, TRIM, 12)
            side.rod(k, -3.18, .96, .359, .117, WHITE, 12)
        side.box(0,-3.18,3.741,13.131,.398,.423,'#205a60')
        for i in range(-6,7):
            side.box(i,-3.391,3.733,.749,.052,.139,'#c69d4c')
        for x in (-3.977,3.977):
            window(side,x,2.21,2.46,1.84,3,'#354247','#63554b')
        traditional_roof(side.at(0, -2.24), 15.31, 6.232, 3.917, 1.78, 1.955, 4, gable=True)
    traditional_roof(main, 52.79, 24.468, 7.803, 6.24, 11.387, 10)
    # Columns beneath the veranda and the strip of shade on the eave line.
    for d in (-1, 1):
        main.box(0, 10.42*d, 7.38, 45.18, .25, .33, '#724333')
        for i in range(-6, 7):
            main.line((i*3.44, d*9.31, 6.991), (i*3.44, d*11.43, 7.743),
                      .187, .276, '#784634')


def lab_wing(f, front_gate, back_gate, end_gates):
    """Engineering main range, local front looking outwards to the street."""
    floor, first = 3.69, 4.98
    roof = first+floor*5
    east = 1 if f.c > 0 else -1
    f.box(0, 0, -2.384, 55.63, 34.06, 5.13, '#ac9d8f')
    f.box(0, 0, .155, 55.59, 34, .398, '#b2aaa1')
    for side in (-1, 1):
        # Both long bars enclose a skylit court. The inner one has a plain roof.
        # The east corner is open to the air above a stack of pale slabs.
        cut = 4.31 if side < 0 else 0
        f.box(-east*cut/2, side*11.25, roof/2, 54.92-cut, 11.32, roof, BRICK)
        f.box(0, side*11.25, roof+.1, 55.45, 11.64, .29, '#827d73')
        f.box(0, side*11.25, roof-.19, 55.22, 11.76, .27, '#e8e2d4')
        face = f.at(0, side*16.92, 0, 0 if side < 0 else pi)
        face.box(-east*cut/2, -.054, 2.454, 54.93-cut, .15, 4.96, WHITE)
        gate = front_gate if side<0 else back_gate
        # South facade at 10.1 s: uninterrupted line of workshop shutters.
        portals = [(-21.8,21.8)]
        if not (side < 0 and east > 0):
            door(face.at(0, -.127, .404), gate, 3.82, 3.49)
            face.box(gate,-.96,4.12,5.94,2.16,.23,WHITE)
            face.box(gate,-2.01,4.18,6.04,.14,.31,'#a15949')
            portals = [(-21.8,gate-2.74),(gate+2.74,21.8)]
        for a,b in portals:
            count = round((b-a)/6.48)
            dx = (b-a)/count
            for i in range(count+1):
                x = a+i*dx
                face.box(x, -.16, 2.521, .468, .433, 4.98, '#e6e2da')
                if i == count:
                    continue
                face.panel(x+dx/2, -.143, 2.275, dx-.74, 3.62, '#79766e')
                for j in range(10):
                    face.panel(x+dx/2, -.163, .61+j*.347, dx-.77, .048, '#99948c')
        face.box(0, -.194, first-.11, 55.39, .588, .36, '#f5f1e9')
        # The video shows long pale sunshades, brick spandrels and groups
        # of external air conditioners along the south face.
        for j in range(5):
            z = first+floor*j
            face.box(0, -.134, z+.371, 44.94, .343, .234, WHITE)
            face.box(0, -.234, z+3.18, 45.19, .64, .219, '#e2ddd3')
            for i in range(15):
                face.box((i-7)*3.21,-.297,z+3.409,.135,.441,.32,WHITE)
            for i in range(7):
                x = (i-3)*6.416
                window(face, x, z+2, 6.219, 1.985, 8,
                       ('#8c9090', '#717a7f', '#909597')[(i+2*j) % 3])
                if side < 0 and j < 4:
                    ac(face, x+2.53, z+.744)
                    if (i+j) % 3 == 0 or j==1:
                        ac(face, x+1.48, z+.744)
            face.box(0, -.246, z+3.468, 44.93, .36, .158, '#c5bbb0')
        if side < 0:
            # Red corner pier, left of the continuous ribbon windows in
            # the southern view. The opposite end opens to the corner loggia.
            face.box(-east*24.87,-.095,roof/2,5.17,.31,roof,BRICK)
            for j in range(5):
                face.box(-east*24.87,-.267,first+floor*j,5.19,.13,.157,WHITE)
            face.box(0,-.29,roof-.11,45.33,.34,.47,WHITE)
        parapet(f.at(0, side*11.25), 55.45, 11.67, roof+.238)
    for k in (-1, 1):
        f.box(k*23.85, 0, roof/2, 7.18, 11.25, roof, BRICK)
        side = f.at(k*27.473, 0, 0, k*pi/2)
        side.box(0, .059, 1.859, 33.64, .196, 3.861, '#dad1c4' if k == east else BRICK)
        if k in end_gates:
            x = end_gates[k]
            door(side.at(0,0,.408), x, 2.77, 2.99)
            side.box(x,-.91,3.664,4.44,2.09,.232,WHITE)
        if k == east:
            east_loggia(f, k, first, floor, roof)
        else:
            west_tower(f, side, k, first, floor, roof)
        # Glazing facing the rooftop light court.
        interior = f.at(0, k*5.52, 0, 0 if k > 0 else pi)
        for j in range(5):
            z = first+floor*j
            interior.panel(0, -.043, z+1.983, 39.97, 2.246, '#586365')
            interior.box(0, -.456, z+.328, 39.92, 1.42, .227, TRIM)
            for dz in (.93,1.57):
                interior.box(0,-1.12,z+dz,39.91,.09,.07,SHADOW)
            for i in range(9):
                interior.panel((i-4)*4.64, -.08, z+1.983, .179, 2.245, WHITE)
                interior.box((i-4)*4.64,-1.12,z+.99,.081,.077,1.14,TRIM)
    # A shaded, open top storey. The exposed Y-shaped brackets are visible
    # in profile in the western fly-by, particularly at 14.8 s.
    f.box(24.73*east, -11.39, roof+3.438, 5.51, 10.91, .285, WHITE)
    f.box(-24.64*east,-11.36,roof+1.22,5.5,10.98,2.37,BRICK)
    f.box(-24.64*east,-11.36,roof+2.46,5.61,11.12,.19,TRIM)
    for k in range(10):
        x = (k-4.5)*5.039
        f.box(x, -4, roof+3.305, .368, 25.42, .442, WHITE)
        for y in (-16.51, -6.49, 6.923):
            f.box(x, y, roof+1.67, .37, .37, 3.289, '#ede9da')
        for sign in (-1,1):
            f.line((x,-16.51,roof+1.85),(x+1.38*sign,-16.51,roof+3.38),.282,.254,WHITE)
        if k < 9:
            f.box(x+2.52,-16.83,roof+1.34,5.04,.08,.086,TRIM)
            for i in range(12):
                f.box(x+.21+i*.42,-16.83,roof+1.06,.045,.063,.618,TRIM)
        if 0 <= k <= 8:
            for y in (-14.85,-9.17):
                f.box(x+2.52,y,roof+3.46,5.16,.155,.22,TRIM)
            f.box(x+2.52, -12.02, roof+3.596, 4.43, 6.78, .163, '#4f5150')
            for j in range(4):
                f.box(x+2.52, -14.57+1.72*j, roof+3.695, 4.46, .071, .055, '#aaa99e')
    for y in (-16.56, -6.91, 7.91):
        f.box(0, y, roof+3.439, 50.02, .335, .367, '#f5f1e6')
    # The two inward facing roof strips are flat and empty in the overhead view.
    f.box(0,16.91,roof+.86,54.59,.22,1.27,BRICK)
    f.box(0,16.91,roof+1.52,54.74,.28,.11,WHITE)


def west_tower(f, side, k, first, floor, roof):
    """Pool side at 16.6 s. Solid stepped cheek walls and one vertical slit."""
    f.box(k*24.11,0,roof+1.65,6.61,8.04,3.32,BRICK)
    f.box(k*24.11,0,roof+3.39,6.88,8.37,.208,TRIM)
    # At 16.58 s the west wall runs down to the grass beneath the glass.
    side.box(0,-.23,2.085,7.8,.61,4.17,BRICK)
    side.box(0,-.23,(roof+7.45)/2,7.8,.61,roof-.89,BRICK)
    side.panel(-.67,-.56,roof/2+.328,3.24,roof-.73,'#314754')
    for x in (-2.28,-1.56,.26,.94):
        side.box(x,-.63,roof/2+.328,.075,.103,roof-.73,TRIM)
    for j in range(27):
        side.box(-.67,-.688,.725+j*.869,3.26,.085,.065,TRIM)
    side.box(-.67,-.68,roof+.05,3.48,.44,.27,WHITE)
    for d in (-1,1):
        side.box(d*9.56,-.026,roof/2+2.16,10.26,.139,roof-4.32,BRICK)
        for i in range(5):
            z = first+floor*i
            side.box(d*10.49,-.104,z,12.64,.212,.155,WHITE)
            if d == -k:
                for u in (-1,0,1):
                    for v in (-1,0,1):
                        side.panel(d*11.87+u*.45,-.124,z+1.82+v*.393,.214,.199,'#844737')


def east_loggia(f, k, first, floor, roof):
    """Only the pier and landing edges are visible at 9–11 s."""
    for y in (-16.73,-11.6,-5.79):
        f.box(27.19*k,y,roof/2+1.61,.41,.39,roof+3.23,BRICK)
    for j in range(5):
        z = first+floor*j
        f.box(k*25.26,-11.22,z,4.27,11.32,.295,WHITE)
        f.box(k*25.26,-11.53,z+1.72,3.19,6.21,3.18,'#625e58')
        f.box(k*25.25,-16.799,z+1.19,4.11,.102,.084,TRIM)
        f.box(k*27.32,-11.259,z+1.19,.084,11.41,.083,TRIM)
        for i in range(8):
            f.box(k*(23.47+i*.5),-16.799,z+.632,.044,.048,1.13,TRIM)
        for i in range(19):
            f.box(k*27.32,-16.55+i*.59,z+.656,.054,.051,1.09,TRIM)
        f.box(k*27.48,5.66,z,.217,22.4,.19,WHITE)
    f.box(k*23.13,-11.22,first/2,.21,11.21,first,BRICK)


def annex(m, base):
    """Stepped circular lecture wing with an open central court."""
    f = Block(m, base, (-1280.46, 146.32))
    def p(r, a, z):
        return (r*cos(a), r*sin(a), z)

    def count(i):
        if 21 <= i <= 31:
            return 1
        if i >= 32 or i < 2:
            return 2
        return 3 if i < 8 or i > 17 else 4

    def band(a, b, inner, outer, z, top, color, cap):
        pts = [p(r, t, h) for h in (z, top) for r, t in
               ((inner, a), (outer, a), (outer, b), (inner, b))]
        faces = [(1,2,6,5),(3,0,4,7)]
        for neighbor,face in [((i-1)%36,(0,1,5,4)),((i+1)%36,(2,3,7,6))]:
            if inner == 11.38 or z >= count(neighbor)*4.11 or (inner in (10.29,22.47)
                    and outer-inner<1 and count(neighbor)!=levels):
                faces.append(face)
        if outer == 22.74:
            faces.append((3,2,1,0))
        f.m.mesh([f.p(*v) for v in pts], faces, color)
        f.face(pts[4:], cap)

    for i in range(36):
        a, b = i*tau/36, (i+1)*tau/36
        t = (a+b)*.5
        # Lower south arcade opening to the courtyard, tall north arc.
        levels = count(i)
        top = 4.11*levels
        band(a, b, 10.26, 22.58, -2.05, .11, '#ab9886', '#b6b09f')
        for j in range(levels):
            z = 4.11*j
            band(a, b, 13.51, 22.15, z+.083, z+3.89, '#af6654', '#968c7f')
            band(a, b, 10.29, 22.74, z+3.89, z+4.21, '#f0e8d9', '#88857b')
            for inward in (False, True):
                r = 13.442 if inward else 22.115
                # Chord length multiplied by the cosine inset avoids
                # placing window panels behind the faceted curtain wall.
                x, y, _ = p(r, t, z)
                face = f.at(x, y, z, t-pi/2 if inward else t+pi/2)
                if j==0 and i in (23,27,30):
                    door(face.at(0,0,.162),0,1.54 if inward else 2.84,2.93)
                elif inward:
                    face.panel(0,-.033,2.02,2.23,3.57,'#62463e')
                    if i%3==0:
                        face.panel(0,-.058,1.65,1.37,3.02,'#443c37')
                elif levels > 1 and i % 5:
                    window(face, 0, 2.028, 1.678 if inward else 3.349,
                           2.134, 2 if inward else 4, '#546367', '#d3c7b3')
            if levels > 1 and j:
                band(a,b,10.31,10.54,z+.09,z+.846,'#d9cec5',WHITE)
                f.line(p(10.334, a, z+1.193), p(10.334, b, z+1.193), .062, .095, SHADOW)
                x,y,_ = p(10.302,t,z)
                f.box(x,y,z+.643,.073,.081,1.16,SHADOW,t)
        for r in (10.398, 22.42):
            if r < 11 and i%2 and count((i-1)%36)==levels:
                continue
            x, y, _ = p(r, a, 0)
            rise = max(levels,count((i-1)%36))*4.11
            f.box(x, y, rise/2, .317, .383, rise+.26, WHITE, a)
            f.box(x,y,.43,.49,.54,.69,TRIM,a)
        if levels == 1:
            band(a+.009, b-.009, 11.38, 21.79, top+.09, top+.294, '#b6ad98', '#4f723c')
            for j in range(4):
                x,y,_=p(12.6+2.49*j,t,0)
                f.rod(x,y,top+.327,1.03+j*.1,.513 if (i+j)%3 else .73,
                      ('#648744','#5a7539','#486738')[(j+i)%3],8)
            f.line(p(11.01, a, top+.21), p(22.49, a, top+.21), .175, .37, TRIM)
        else:
            band(a, b, 10.29, 10.55, top+.098, top+.799, TRIM, WHITE)
            band(a, b, 22.47, 22.68, top+.098, top+.72, TRIM, WHITE)
            if 4 <= i < 8:
                band(a,b,11.08,22.29,top+.21,top+.985,TRIM,'#c18775')
    f.rod(0, 0, .086, 10.247, .172, '#bbb3a1', 36)


def engineering(m, record):
    base = m.pads[record['id']]
    lab_wing(Block(m, base, (-1332.21, 84.277), .00662), -1.81, 4.35, {1:6.23})
    lab_wing(Block(m, base, (-1331.685, 139.489), pi+.00662), 3.15, -4.59, {})
    # The dark upper bridge spans the gap above a much lower entrance
    # canopy. Keep the original doors below, aligned to their game steps.
    link = Block(m, base, (-1307.818, 112.012), -.149)
    link.box(0,0,1.579,10.7,22.11,6.482,'#6e625b')
    link.box(0,0,4.897,11.17,22.31,.275,WHITE)
    link.box(0,0,5.061,10.79,22.09,.092,'#bdaea0')
    bridge = Block(m,base,(-1309.27,111.965))
    bridge.box(0,0,19.752,4.72,21.67,.464,WHITE)
    bridge.box(0,0,23.56,4.72,21.67,.283,TRIM)
    bridge.box(0,0,23.726,4.49,21.53,.09,'#475158')
    for i in range(18):
        bridge.box(0,(i-8.5)*1.19,23.828,4.46,.059,.118,'#818f96')
    for d in (-1, 1):
        side = link.at(5.37*d, 0, 0, d*pi/2)
        gate = 4.47 if d>0 else .94
        door(side.at(0,0,.4), gate, 3.1, 3.04)
        side.box(gate,-.97,3.71,4.66,2.08,.26,WHITE)
        for x in (-10.37,-5.14,0,5.14,10.37):
            if abs(x-gate)>2.3:
                side.box(x,-.087,2.391,.381,.39,4.95,BRICK)
        bridge.box(d*2.13,0,21.705,.103,21.57,3.49,'#445660')
        bridge.box(d*2.28,0,21.167,.13,21.63,.103,TRIM)
        for i in range(13):
            bridge.box(d*2.24,(i-6)*1.781,21.72,.135,.127,3.58,WHITE)
    # Narrow covered walkway visible on the east of the southern corner.
    canopy = Block(m,base,(-1303.13,87.39))
    canopy.box(0,0,4.89,4.38,34.94,.241,TRIM)
    canopy.box(0,0,5.027,4.21,34.82,.081,'#988d80')
    for i in range(7):
        y = (i-3)*5.76
        canopy.box(0,y,5.09,4.49,.194,.213,WHITE)
        if abs(y-3.23)>3.12:
            canopy.box(1.93,y,2.18,.236,.246,5.34,BRICK)
    annex(m, base)


def workshop(f, w, d, floors, color, bays, *, wing=0):
    """Factory sash glazing and deep spandrels between concrete piers."""
    height = sum(floors)
    f.box(0, 0, height/2-1.803, w, d, height+3.606, color)
    f.box(0, 0, -.612, w+.29, d+.292, 1.471, '#a7a49c')
    f.box(0, 0, height-.033, w+.46, d+.46, .24, '#e5dfd1')
    f.box(0, 0, height+.116, w+.21, d+.21, .117, '#87857d')
    parapet(f, w+.25, d+.25, height+.148, color, .73)
    for sign in (-1, 1):
        for front in (True, False):
            if front and sign == -wing:
                continue
            if front:
                g = f.at(0, d/2*sign, 0, 0 if sign < 0 else pi)
                span, count = w, bays
            else:
                g = f.at(w/2*sign, 0, 0, sign*pi/2)
                span, count = d, max(2, round(d/5.7))
            stride = (span-.57)/count
            for k in range(count+1):
                x = (k-count*.5)*stride
                bottom = -.36
                g.box(x, -.132, (height+.36+bottom)/2, .411, .445, height+.36-bottom, '#efebe2')
                g.box(x, -.166, height+.66, .516, .457, .694, '#d8d4cb')
            for j, floor in enumerate(floors):
                z = sum(floors[:j])
                g.box(0, -.099, z+.112, span, .269, .212, '#d0ccc4')
                for k in range(count):
                    x = (k-(count-1)/2)*stride
                    if not wing and not front and sign>0 and x>=0:
                        continue
                    if j == 0 and k == count//2 and (front and (wing or sign>0)
                                                       or not wing and not front and sign<0):
                        door(g.at(0,0,.412), x, min(3.11, stride-.71), 3.062)
                        g.box(x,-.81,3.593,4.19,1.78,.143,WHITE)
                    else:
                        band = 1.76 if wing and j else 3.41 if j==1 else 2.14 if j else 1.68
                        window(g, x, z+floor*.52, stride-.759, band, 7,
                               ('#6a7882', '#727d85', '#516169')[(k+j) % 3], '#c4c8c8')
                        if j == 1 and (k+1) % 3 == 0:
                            ac(g, x+.61, z+.446)
    return height


def training(m, record):
    f = Block(m, m.pads[record['id']], record['center'], .01594)
    # Two pink workshop ranges, separated by a strip of roof lights.
    for k in (-1, 1):
        g = f.at(0, k*8.64)
        workshop(g, 38.69, 11.48, (5.38,3.94), '#e3c7c4', 7, wing=k)
    g = f.at(0, 0)
    g.box(0, 0, 3.894, 38.65, 5.83, 10.16, '#d7c4bc')
    for k in (-1, 1):
        if k > 0:
            door(g.at(k*19.33, 0, .413, k*pi/2))
        else:
            window(g.at(k*19.33,0,0,k*pi/2),0,2.21,3.78,1.89,5)
        window(g.at(k*19.33,0,0,k*pi/2),0,7.24,3.78,1.89,5)
    # At 12 s only a short, three-bay roof monitor is visible.
    g.box(-3.2,0,9.526,19.24,4.76,1.19,'#737a79')
    g.box(-3.2,0,10.184,19.54,5.36,.16,WHITE)
    for j in range(4):
        g.box(-12.8+j*6.4,0,10.045,.263,5.48,1.03,WHITE)
    # Sloped corrugated red canopy on the southern facade.
    for i in range(17):
        x = 5.69+(i-8)*1.57
        f.line((x, -14.43, 5.584), (x, -19.21, 3.255), 1.571, .143,
               '#813a37' if i % 2 else '#933f41')
        f.line((x+.765, -14.43, 5.688), (x+.765, -19.21, 3.362), .063, .075, '#ac655e')
    for d in (-1, 1):
        f.box(5.69+d*12.64, -18.99, 1.615, .207, .236, 3.414, '#948882')


def mechanical(m, record):
    p = record['xy']
    center = [(p[0][i]+p[2][i])/2 for i in range(2)]
    f = Block(m, m.pads[record['id']], center, .00876)
    # 10.5 s shows three distinct bands and a taller middle sash.
    floors = (4.05,5.19,3.82)
    z = workshop(f, 44.284, 28.95, floors, '#e6e2d7', 7)
    # Small east return on the northern half of the workshop.
    g = f.at(24.78, 7.614)
    g.box(0, 0, z/2-1.6, 5.31, 13.68, z+3.22, '#e6e1d6')
    g.box(0, 0, z+.123, 5.42, 13.69, .34, '#969186')
    side = g.at(2.67, 0, 0, pi/2)
    for j, floor in enumerate(floors):
        for d in (-1, 1):
            window(side,d*3.131,sum(floors[:j])+floor*.52,4.92,3.41 if j==1 else 1.96,7)
    # Distinctive roof ventilator flanked by white service enclosures.
    hood = f.at(2.15, 1.84, z+.171)
    for x,w,h in ((-14.41,3.12,2.28),(16.36,6.87,3.28)):
        hood.box(x,0,h/2,w,6.82,h,WHITE)
        hood.box(x,0,h+.075,w+.12,6.96,.16,'#a8a29e')
    hood.box(0, 0, .84, 25.4, 6.37, 1.68, '#758083')
    for i in range(20):
        x = (i-9.5)*1.29
        color = '#773333' if i in (0, 2, 7, 8, 9, 10, 14, 17) else '#dbe9e9'
        for s in (-1, 1):
            hood.line((x, 0, 3.104), (x, s*3.631, 1.744), 1.293, .103, color)
            hood.box(x+.63, 3.214*s, .837, .062, .087, 1.676, '#ced6ce')
            hood.line((x+.609, 3.223*s, .035), (x-.202, 3.223*s, 1.643), .058, .059, TRIM)
    hood.box(0, 0, 3.131, 25.93, .275, .142, '#8c4943')
    for sign in (-1,1):
        hood.box(0,sign*3.19,1.836,25.37,.192,.372,TRIM)


def build(m, geo):
    buildings = {record['id']: record for record in geo['buildings']}
    agricultural(m, buildings[IDS[0]])
    engineering(m, buildings[IDS[1]])
    training(m, buildings[IDS[2]])
    mechanical(m, buildings[IDS[3]])
