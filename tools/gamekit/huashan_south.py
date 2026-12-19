# SPDX-License-Identifier: MIT
"""Four Huashan engineering buildings, in survey metres east / north / up.

OSM outlines © OpenStreetMap contributors (ODbL 1.0). The entry stairwells
are retained from the engine's architecture layer. Roof pitches, storeys,
planting beds, fenestration and materials are estimates from the 8–13 s
fly-through and the overhead reference, not measured construction details.
"""
from math import atan2, cos, sin, pi, tau
from itertools import pairwise


IDS = [865860587, 693341416, 1065818651, 1065818652]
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
    for x, w, c in [(10.32, 7.16, '#d2cdbf'), (15.41, 2.66, '#bdb7a8'),
                    (18.88, 4, '#aaa49d'), (-8.2, 24.46, '#c4bcae')]:
        f.box(x, 0, .374, w, 88.92, .048, c)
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
    # South portal below the driveway. Keep the original entry stair at
    # centre clear. The portal is only a recess in this exterior model.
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
                window(side, (j-2.5)*3.48, 2.55, 2.53, 2.21, 3, '#354247', '#d6ada0')
            for j in range(7):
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
    main.box(0, 0, 4.132, 47.76, 18.96, .164, '#cf9481')
    for d in (-1, 1):
        side = main.at(0, d*9.45, 0, pi if d > 0 else 0)
        for i in range(13):
            x = (i-6)*3.553
            window(side, x, 6.117, 1.679, 2.12, 3, '#37444a', '#8b594b')
            if abs(i-6) > 1:
                window(side, x, 2.531, 1.773, 2.04, 3, '#304047', '#865246')
        door(side.at(0, 0, .396), 0, 3.28)
        for k in (-1, 1):
            side.box(3.69*k, -1.62, 2.185, .425, .422, 3.64, '#ae684d')
            side.box(3.69*k, -1.62, .756, .594, .618, .729, TRIM)
        traditional_roof(side.at(0, -1.38), 10.1, 4.927, 3.917, 1.55, 1.557, 4)
        for j in range(4):
            side.box(0, -2.764-j*.382, .371-j*.074, 8.18, .413, .219, '#d4c6b5')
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
    f.box(0, 0, -2.384, 55.63, 34.06, 5.13, '#ac9d8f')
    f.box(0, 0, .155, 55.59, 34, .398, '#b2aaa1')
    for side in (-1, 1):
        # Both long bars enclose a skylit court. The inner one has a plain roof.
        f.box(0, side*11.25, roof/2, 54.92, 11.32, roof, BRICK)
        f.box(0, side*11.25, roof+.1, 55.45, 11.64, .29, '#827d73')
        f.box(0, side*11.25, roof-.19, 55.22, 11.76, .27, '#e8e2d4')
        face = f.at(0, side*16.92, 0, 0 if side < 0 else pi)
        face.box(0, -.054, 2.454, 54.93, .15, 4.96, WHITE)
        gate = front_gate if side<0 else back_gate
        door(face.at(0, -.127, .404), gate, 3.82, 3.49)
        face.box(gate,-.96,4.12,5.94,2.16,.23,WHITE)
        face.box(gate,-2.01,4.18,6.04,.14,.31,'#a15949')
        for a,b in ((-24.1,gate-2.74),(gate+2.74,24.1)):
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
            face.box(0, -.134, z+.371, 55.37, .343, .234, WHITE)
            face.box(0, -.234, z+3.18, 55.49, .64, .219, '#e2ddd3')
            for i in range(15):
                face.box((i-7)*3.21,-.297,z+3.409,.135,.441,.32,WHITE)
            for i in range(7):
                x = (i-3)*6.416
                window(face, x, z+2, 5.954, 1.985, 7,
                       ('#788084', '#656e73', '#7b8281')[(i+2*j) % 3])
                if side < 0 and j < 4:
                    ac(face, x+2.53, z+.744)
                    if (i+j) % 3 == 0:
                        ac(face, x+1.48, z+.744)
            face.box(0, -.246, z+3.468, 44.93, .36, .158, '#c5bbb0')
        for x in (-24.7,24.7):
            face.box(x,-.205,roof/2+2.43,.159,.21,roof-4.8,TRIM)
        parapet(f.at(0, side*11.25), 55.45, 11.67, roof+.238)
    for k in (-1, 1):
        f.box(k*23.85, 0, roof/2, 7.18, 19.72, roof, BRICK)
        side = f.at(k*27.473, 0, 0, k*pi/2)
        side.box(0, .059, 1.859, 33.64, .196, 3.861, '#dad1c4')
        if k in end_gates:
            x = end_gates[k]
            door(side.at(0,0,.408), x, 2.77, 2.99)
            side.box(x,-.91,3.664,4.44,2.09,.232,WHITE)
        # Solid red lift tower and a recessed gallery at either side.
        side.box(0, -.042, 13.786, 6.17, .28, 21.01, '#aa6052')
        for i in range(5):
            z = first+floor*i
            side.box(0, -.203, z, 34.19, .439, .234, '#efebe1')
            side.panel(0, -.207, z+1.671, 2.31, 3.236, '#414e54')
            side.panel(0, -.217, z+1.625, .079, 3.236, WHITE)
            for j in (-1, 1):
                for d in (5.29, 9.25, 13.29):
                    window(side, j*d, z+1.967, 3.27, 1.994, 4)
        f.box(k*24.17, 0, roof+.871, 6.38, 8.83, 1.864, '#ae6451')
        f.box(k*24.17, 0, roof+1.885, 6.73, 9.14, .225, '#d7cfc2')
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
    # Open concrete pergola across the roof, with occasional shade panels.
    for x in (-24.56, 24.56):
        f.box(x, -11.39, roof+1.715, 5.4, 9.63, 3.268, '#ac6151')
        f.box(x, -11.39, roof+3.411, 5.72, 9.95, .212, WHITE)
    for k in range(10):
        x = (k-4.5)*5.039
        f.box(x, -4, roof+3.305, .368, 25.42, .442, WHITE)
        for y in (-15.7, -6.49, 6.923):
            f.box(x, y, roof+1.67, .37, .37, 3.289, '#ede9da')
        if 1 <= k <= 3:
            for y in (-14.85,-9.17):
                f.box(x+2.52,y,roof+3.46,5.16,.155,.22,TRIM)
            f.box(x+2.52, -12.02, roof+3.596, 4.43, 6.78, .163, '#646563')
            for j in range(4):
                f.box(x+2.52, -14.57+1.72*j, roof+3.695, 4.46, .071, .055, '#aaa99e')
    for y in (-16.05, -6.91, 7.91):
        f.box(0, y, roof+3.439, 50.02, .335, .367, '#f5f1e6')
    # Roof plant mounted on the rear bar, clear of the light well.
    for x in (-18,-12,12,18):
        f.box(x,12.1,roof+.451,4.49,3.76,.438,CONCRETE)
        f.box(x,12.1,roof+1.378,4.04,3.22,1.49,'#b8b7ae')
        for i in range(5):
            f.box(x,13.75,roof+.89+i*.228,3.83,.14,.075,SHADOW)
        for sign in (-1,1):
            f.rod(x+sign,12.1,roof+2.204,.821,.194,'#5b6564',12)
            f.rod(x+sign,12.1,roof+2.316,.216,.068,TRIM)
    for x in (-6,6):
        f.rod(x,12.2,roof+1.131,.513,1.788,'#959993')
        f.rod(x,12.2,roof+2.109,.714,.206,WHITE)


def annex(m, base):
    """Stepped circular lecture wing with an open central court."""
    f = Block(m, base, (-1280.46, 146.32))
    def p(r, a, z):
        return (r*cos(a), r*sin(a), z)

    def count(i):
        return 1 if 21 <= i <= 31 else 3 if i in (19, 20, 32, 33) else 4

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
            band(a, b, 11.82, 22.15, z+.083, z+3.89, '#af6654', '#968c7f')
            band(a, b, 10.29, 22.74, z+3.89, z+4.21, '#f0e8d9', '#88857b')
            for inward in (False, True):
                r = 11.716 if inward else 22.115
                # Chord length multiplied by the cosine inset avoids
                # placing window panels behind the faceted curtain wall.
                x, y, _ = p(r, t, z)
                face = f.at(x, y, z, t-pi/2 if inward else t+pi/2)
                if j==0 and i in (23,27,30):
                    door(face.at(0,0,.162),0,1.54 if inward else 2.84,2.93)
                elif inward or (levels > 1 and i % 5):
                    window(face, 0, 2.028, 1.678 if inward else 3.349,
                           2.134, 2 if inward else 4, '#546367', '#d3c7b3')
            if levels > 1 and j:
                f.line(p(10.334, a, z+1.193), p(10.334, b, z+1.193), .062, .095, SHADOW)
                f.line(p(10.334, a, z+.522), p(10.334, b, z+.522), .086, .098, '#efebde')
                x,y,_ = p(10.302,t,z)
                f.box(x,y,z+.643,.073,.081,1.16,SHADOW,t)
        for r in (10.398, 22.42):
            x, y, _ = p(r, a, 0)
            rise = max(levels,count((i-1)%36))*4.11
            f.box(x, y, rise/2, .317, .383, rise+.26, WHITE, a)
            f.box(x,y,.43,.49,.54,.69,TRIM,a)
        if levels == 1:
            band(a+.009, b-.009, 11.38, 21.79, top+.09, top+.294, '#b6ad98', '#6b894b')
            f.line(p(11.01, a, top+.21), p(22.49, a, top+.21), .175, .37, TRIM)
        else:
            band(a, b, 10.29, 10.55, top+.098, top+.799, TRIM, WHITE)
            band(a, b, 22.47, 22.68, top+.098, top+.72, TRIM, WHITE)
            if i%3==1:
                x,y,_ = p(16.57,t,0)
                f.box(x,y,top+.49,4.83,1.98,.81,TRIM,t)
                f.box(x,y,top+.94,4.94,2.06,.14,'#82989c',t)
                for r in (15.1,16.57,18.04):
                    x,y,_=p(r,t,0)
                    f.box(x,y,top+1.023,.096,2.11,.077,WHITE,t)
    f.rod(0, 0, .086, 10.247, .172, '#bbb3a1', 36)


def engineering(m, record):
    base = m.pads[record['id']]
    lab_wing(Block(m, base, (-1332.21, 84.277), .00662), -1.81, 4.35, {-1:4.75,1:6.23})
    lab_wing(Block(m, base, (-1331.685, 139.489), pi+.00662), 3.15, -4.59, {1:6.61})
    # The connecting range leaves both street-side stair landings free.
    link = Block(m, base, (-1307.818, 112.012), -.149)
    link.box(0, 0, 8.989, 10.7, 22.11, 19.62, BRICK)
    link.box(0, 0, 18.85, 11.05, 22.31, .38, WHITE)
    link.box(0, 0, 19.098, 10.79, 22.09, .153, '#8b8a83')
    for d in (-1, 1):
        side = link.at(5.37*d, 0, 0, d*pi/2)
        gate = 4.47 if d>0 else .94
        door(side.at(0,0,.4), gate, 3.1, 3.04)
        side.box(gate,-.97,3.71,4.66,2.08,.26,WHITE)
        for i in range(4):
            z = 5.04+3.512*i
            side.box(0, -.18, z-.84, 21.9, .451, .265, WHITE)
            for j in range(4):
                window(side, (j-1.5)*5.1, z+1.032, 4.642, 2.142, 5)
    annex(m, base)


def workshop(f, w, d, levels, color, bays, *, wing=0):
    """Factory sash glazing and deep spandrels between concrete piers."""
    floor = 3.92
    height = levels*floor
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
                over_gate = not wing and front and sign<0 and k==count//2+1
                bottom = 3.58 if over_gate else -.36
                g.box(x, -.132, (height+.36+bottom)/2, .411, .445, height+.36-bottom, '#efebe2')
                g.box(x, -.166, height+.66, .516, .457, .694, '#d8d4cb')
            for j in range(levels):
                z = j*floor
                g.box(0, -.099, z+.112, span, .269, .212, '#d0ccc4')
                for k in range(count):
                    x = (k-(count-1)/2)*stride
                    if not wing and not front and sign>0 and x>=0:
                        continue
                    if j == 0 and k == count//2 and (front or (not wing and sign<0)):
                        if not wing and sign<0 and front:
                            x += 2.21
                        door(g.at(0,0,.412), x, min(3.11, stride-.71), 3.062)
                        g.box(x,-.81,3.593,4.19,1.78,.143,WHITE)
                    elif not wing and front and sign < 0 and not j and k == count//2+1:
                        window(g,x+.72,2.112,stride-2.29,1.93,4)
                    else:
                        window(g, x, z+2.112, stride-.836, 2.57 if j else 1.93, 6,
                               ('#6a7882', '#727d85', '#516169')[(k+j) % 3], '#c4c8c8')
                        if j == 1 and (k+1) % 3 == 0:
                            ac(g, x+.61, z+.446)
    return height


def training(m, record):
    f = Block(m, m.pads[record['id']], record['center'], .01594)
    # Two pink workshop ranges, separated by a long narrow roof light.
    for k in (-1, 1):
        g = f.at(0, k*8.64)
        workshop(g, 38.69, 11.48, 3, '#e3c7c4', 7, wing=k)
    g = f.at(0, 0)
    g.box(0, 0, 5.024, 38.65, 5.83, 12.71, '#d7c4bc')
    for k in (-1, 1):
        door(g.at(k*19.33, 0, .413, k*pi/2))
        for z in (5.84,9.56):
            window(g.at(k*19.33,0,0,k*pi/2),0,z,3.78,2.81,5)
    for j in range(6):
        x = (j-2.5)*4.055
        f.box(x, 0, 11.781, 3.97, 4.032, 1.79, '#7d8991')
        f.box(x, 0, 12.716, 4.05, 5.144, .184, '#faf6e8')
        f.box(x+1.94, 0, 12.41, .226, 5.217, 1.72, WHITE)
    # Sloped corrugated red canopy on the southern facade.
    for i in range(17):
        x = (i-8)*1.57
        f.line((x, -14.43, 7.741), (x, -18.74, 6.167), 1.571, .143,
               '#813a37' if i % 2 else '#933f41')
        f.line((x+.765, -14.43, 7.879), (x+.765, -18.74, 6.274), .063, .075, '#ac655e')
    for d in (-1, 1):
        f.box(d*12.64, -18.58, 3.121, .207, .236, 6.194, '#948882')


def mechanical(m, record):
    p = record['xy']
    center = [(p[0][i]+p[2][i])/2 for i in range(2)]
    f = Block(m, m.pads[record['id']], center, .00876)
    z = workshop(f, 44.284, 28.95, 4, '#e6e2d7', 7)
    # Small east return on the northern half of the workshop.
    g = f.at(24.78, 7.614)
    g.box(0, 0, z/2-1.6, 5.31, 13.68, z+3.22, '#e6e1d6')
    g.box(0, 0, z+.123, 5.42, 13.69, .34, '#969186')
    side = g.at(2.67, 0, 0, pi/2)
    for j in range(4):
        for d in (-1, 1):
            window(side, d*3.131, j*3.92+2.01, 4.92, 2.31, 6)
    # Distinctive roof ventilator flanked by white service enclosures.
    hood = f.at(2.15, 1.84, z+.171)
    for d in (-1, 1):
        hood.box(14.61*d, 0, 1.163, 4.21, 6.028, 2.357, WHITE)
        hood.box(14.61*d, 0, 2.364, 4.39, 6.194, .19, '#b5aba0')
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
        for x in (-14.61,14.61):
            for j in range(6):
                hood.box(x,sign*3.033,.46+j*.244,3.24,.19,.094,SHADOW)
            hood.rod(x,sign*1.29,2.574,1.014,.248,'#677072',12)
            hood.rod(x,sign*1.29,2.716,.28,.097,TRIM)


def build(m, geo):
    buildings = {record['id']: record for record in geo['buildings']}
    agricultural(m, buildings[IDS[0]])
    engineering(m, buildings[IDS[1]])
    training(m, buildings[IDS[2]])
    mechanical(m, buildings[IDS[3]])
