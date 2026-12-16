# SPDX-License-Identifier: GPL-3.0-only
"""The roof pitches step eastward over the 50 m pool. All coordinates start at the deck."""
from math import pi, sin, cos
from kit import Parts


def swim_parts(lib, web):
    p = lib["block"] = Parts("block", web)
    p.box("porcelain", 0, 0, .263, .375, .463, .526)
    p.box("grout", 0, 0, .533, .718, .601, .069)
    p.box("hardcourt", 0, 0, .586, .726, .607, .042)
    p.box("porcelain", -.264, 0, .665, .14, .543, .121)
    for s in (-1, 1):
        p.rod("inox", (.134, .168*s, .49), (.423, .168*s, .231), .022)
    p.rod("inox", (.423, -.241, .231), (.423, .241, .231), .021)
    p = lib["ladder"] = Parts("ladder", web)
    for s in (-.31, .31):
        p.rod("inox", (s, -.35, -1.38), (s, -.35, .31), .031)
        p.rod("inox", (s, .46, .0), (s, .46, .31), .031)
        p.rod("inox", (s, .46, .0), (s, .46, .057), .078)
        for j in range(12):
            def pt(i):
                return s, .055-.405*cos(pi*i/12), .31+.543*sin(pi*i/12)
            p.rod("inox", pt(j), pt(j+1), .031)
    for j in range(5):
        p.box("inox", 0, -.372, -.174-.267*j, .636, .148, .042)


def basin(c, length, lanes, pool_width=None, deck=None):
    # pool_width overrides the 2.5 m lane pitch; deck is the side deck width.
    w, d = length, pool_width or 2.5*lanes
    lane = d/lanes
    x, y = w/2, d/2
    depth = 2.06 if w == 50 else 1.55
    c.box("pooltile", 0, 0, -depth-.069, w, d, .138)
    for s in (-1, 1):
        c.box("tile", s*(x+.087), 0, -depth/2, .175, d, depth)
        c.box("tile", 0, s*(y+.087), -depth/2, w, .175, depth)
        apron = 3.22 if length == 50 else 2.65
        side = deck or (3.336 if length == 50 else 2.64)
        c.box("deck", s*(x+apron/2), 0, -.12, apron, d, .24)
        c.box("deck", 0, s*(y+side/2), -.12, w+2*apron, side, .24)
        for offset, mat, width in ((.054, "lapis", .057), (.298, "stone", .23),
                                    (.491, "plaster", .085), (1.012, "wheat", .27)):
            c.box(mat, 0, s*(y+offset), .004, w+2*offset, width, .007)
        for i in range(1, 12):
            c.box("grout", 0, s*(y+.18+.02*i), .009, w+.632, .007, .004, fine=True)
        c.box("deck", s*(x+.46), 0, .113, .92, d+.12, .226)
        c.box("lapis", s*(x+.057), 0, .226, .066, d+.14, .009)
        for pos in (-x+4, x-4):
            c.use("ladder", pos, s*y, 0, 0 if s == 1 else pi)
        for i in range(lanes):
            b = -y+lane/2+i*lane
            c.use("block", s*(x+.389), b, .226, 0 if s<0 else pi)
            c.box("lapis", s*(x+.39), b-.24, .473, .312, .018, .41)
            c.sign("chalk", str(i+1), s*(x+.39), b-.254, .463, .263, .342)
            c.box("lapis", s*(x-.018), b, -.758, .02, .244, 1.22)
            c.box("lapis", s*(x-.024), b, -.693, .025, .94, .223)
            c.box("lapis", s*(x-2), b, -depth+.015, .224, 1.05, .019)
        a = s*(x-5)
        for b in (-y-.69, y+.69):
            c.rod("inox", (a, b, 0), (a, b, 2.156), .029)
        c.rod("pale", (a, -y-.69, 2.155), (a, y+.69, 2.155), .009)
        for j in range(int((d+1.23)/.48)):
            b = -y-.526+j*.48
            c.face(("lapis", "honey", "chalk")[j%3], (a, b-.196, 2.15),
                   (a, b+.196, 2.15), (a, b, 1.775))
    for i in range(lanes):
        c.box("lapis", 0, -y+lane/2+i*lane, -depth+.014, w-4, .236, .026)
    for i in range(lanes+1):
        b = -y+lane*i
        mat = "teal" if i in (0, lanes) else "gold" if abs(i-lanes/2)<2 else "lapis"
        for a in range(-int(w/2), int(w/2)+(w%2)):
            u = a-w%2*.5
            col = "lacquer" if abs(u+.5)>x-5 else mat
            c.rod(col, (u, b, -.071), (u+1, b, -.071), .061)
            for j in range(5):
                t = u+j*.2
                c.rod("chalk" if j == 0 and a%5 == 0 else col,
                      (t, b, -.071), (t+.056, b, -.071), .077, True)
    c.box("water", 0, 0, -.133, w, d, .009)


def swimming(c):
    basin(c, 50, 10)
    for s in (-1, 1):
        c.box("stone", 0, s*16.523, -.11, 58.43, 1.398, .22)
        c.box("stone", s*28.695, 0, -.11, .95, 32.02, .22)
        with c.at(0, s*17.01, 0, 0 if s == 1 else pi):
            c.box("pale", 0, .09, 5.88, 58.5, .165, 11.76)
            c.box("stone", 0, -.05, 1.743, 58.54, .233, 3.486)
            c.box("tile", 0, -.492, 3.647, 58.47, 1.561, .392)
            for i in range(7):
                x = -24.72+i*8.24
                c.glazing(x, -.153, 4.21, 7.598, 2.89, "sky" if s>0 else "window")
                if s>0 and i in (1, 2, 3, 4, 5):
                    c.glazing(x, -.223, .086, 7.62, 3.24)
                c.box("porcelain", x-3.88, -.25, 5.43, .53, .38, 3.54)
                c.use("light.strip", x, -.799, 7.056)
                c.box(("avocado", "grout", "tile")[i%3], x-1.96, -.19, 9.176, 1.672, .248, 4.153)
                for k in (-1, 1):
                    c.rod("porcelain", (x+k, -.265, 8.145), (x+k, -.356, 8.145), .147)
                    c.rod("slate", (x+k, -.356, 8.145), (x+k, -.369, 8.145), .102)
                    c.box("grout", x+k, -.294, 10.208, .728, .065, .498)
                    for j in range(6):
                        c.box("pale", x+k, -.344, 10.05+j*.063, .724, .028, .019, fine=True)
            c.rail((-28, -1.16), (28, -1.16), 3.861)
            for x in (-23, -17, 17, 23):
                c.use("bench.1800", x, -.996, 0)
            if s == 1:
                c.box("poolblue", 0, -1.3, 3.91, 31, .061, .712)
                c.sign("chalk", "华南农业大学    /    游 泳 馆              S C A U    •    5 0  M",
                       0, -1.345, 3.902, 29.4, .443)
                c.box("night", 0, -1.3, 2.966, 2.66, .372, .939)
                c.sign("digit", "00:00", 0, -1.51, 2.97, 2.21, .684)
            else:
                for i in (-1, 0, 1):
                    c.use("door.pair", i*14, -.234, .0)
            for i in range(38):
                c.box("grout", -28.539+i*1.54, -.023, 9.14, .019, .02, 4.27, fine=True)
        with c.at(s*29.09, 0, 0, -s*pi/2):
            c.box("pale", 0, .16, 5.61, 34.36, .248, 11.22)
            c.box("stone", 0, -.032, 1.88, 34.36, .18, 3.76)
            c.use("door.pair", 0, -.242, 0)
            for j in range(5):
                x = (j-2)*6.69
                c.glazing(x, -.047, 4.11, 5.86, 2.517, "window")
                c.box("avocado" if not j%3 else "tile", x, -.045, 8.705, 1.88, .167, 4.095)
                c.use("light.strip", x, -.766, 3.392)
    # Five west-facing clerestories. The leading beam drops BELOW the glazing,
    # clear of the previous soffit. Ridges line up with the shell at X=-37.85.
    for i in range(5):
        x = -20.97+8.26*i
        z = 8.75+i*1.09
        c.box("pale", x, 0, z-.471, .476, 34.14, 1.01)
        c.box("porcelain", x, 0, z-.974, .513, 34.14, .05)
        with c.at(x-.18, 0, z+.034, pi/2):
            c.glazing(0, 0, 0, 34.07, 1.469, "daylight", 1.439)
        c.box("daylight", x-.266, 0, z+.045, .18, 33.94, .034)
        # Secondary joints and supporting fins below the aluminium panels.
        for j in range(13):
            b = -17.018+j*2.616
            c.face("porcelain", (x-.23, b, z+1.52), (x+8.26, b, z+1.09),
                   (x+8.26, b+2.617, z+1.09), (x-.23, b+2.617, z+1.52))
            c.rod("pale", (x-.184, b, z+1.51), (x+8.26, b, z+1.08), .009, True)
    c.box("porcelain", -25.11, 0, 8.82, 8.38, 34.2, .14)
    c.box("porcelain", 24.79, 0, 14.27, 8.99, 34.2, .143)
    for s in (-1, 1):
        c.box("pale", 0, s*17.09, 12.8, 58.34, .16, 5.141)
    c.box("pale", 29.2, 0, 12.49, .18, 34.17, 3.57)


def small_pool(c):
    # The basement plan draws six lanes in a pool about half as wide as the
    # 50 m pool. 25 x 12.5 m with six lanes is the usual training size.
    basin(c, 25, 6, pool_width=12.5, deck=1.29)
    c.box("porcelain", 0, 0, 8.67, 30.55, 15.31, .19)
    for s in (-1, 1):
        with c.at(y=s*7.64, yaw=0 if s>0 else pi):
            c.box("tile", 0, 0, 4.34, 30.55, .184, 8.68)
            c.box("stone", 0, -.09, 1.528, 30.53, .075, 3.056)
            for i in range(5):
                x = (i-2)*6.21
                c.glazing(x, -.113, 3.43, 5.09, 2.794, "sky" if s<0 else "window")
                c.box("avocado" if i%2 == 0 else "grout", x-2.887, -.122, 4.152, .56, .18, 8.3)
                c.use("light.strip", x, -4, 8.105)
            c.use("door.pair", -9.37, -.205, .0)
        with c.at(x=s*15.16, yaw=-s*pi/2):
            c.box("pale", 0, 0, 4.34, 15.32, .273, 8.68)
            c.box("teal", 0, -.19, 3.996, 11, .174, 1.27)
            c.sign("chalk", "25 m   /   训 练 池", 0, -.293, 4.003, 9.2, .639)
            c.use("bench.1800", 2, -.727, 0)
