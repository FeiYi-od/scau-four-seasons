# SPDX-License-Identifier: GPL-3.0-only
"""Shared training-room construction. Fitout is inferred except where the plans show courts."""
from math import pi
from courts import basketball, badminton, tennis


def gym_room(c, w, d, h, title, floor, wall="pale"):
    c.box(floor, 0, 0, -.085, w, d, .17)
    c.box("plaster", 0, 0, h, w, d, .162)
    for side in range(4):
        length, depth = (w, d) if side%2 == 0 else (d, w)
        with c.at(yaw=side*pi/2):
            with c.at(0, depth/2, 0):
                c.box(wall, 0, 0, h/2, length, .118, h)
                c.box("teal", 0, -.071, 1.16, length, .086, 2.32)
                c.box("oak", 0, -.09, 2.494, length, .121, .199)
                c.box("iron", 0, -.097, .073, length, .119, .146)
                n = max(2, round(length/5.72))
                for i in range(n):
                    x = length*((i+.5)/n-.5)
                    if side in (0, 1, 3):
                        c.glazing(x, -.094, h*.54, length/n-.54, h*.29,
                                  "sky" if side == 3 else "window")
                    c.box("porcelain", x-length/n/2, -.143, h/2, .311, .307, h)
                    for j in range(6):
                        c.box("grass", x+length/n*(j-2.5)/6, -.134, 1.15,
                              .012, .019, 2.243, fine=True)
                if side == 2:
                    c.box("teal", 0, -.141, h*.702, min(14, length-.4), .13, 1.646)
                    c.sign("chalk", "SCAU    /    "+title, 0, -.226, h*.702,
                           min(11, length-.5), .837)
                    for i in (-1, 1):
                        c.use("door.pair", i*(length*.5-2.61), -.163, .0)
                elif side == 0:
                    c.use("door.pair", 0, -.187, 0)
                if side%2:
                    for i in range(int(length/9)):
                        if side==1 and c.name=="gym" and i==1:
                            continue
                        c.use("bench.1800", i*8.3-length/2+4.36, -.47, .0)
    rows, cols = max(2, round(d/5.1)), max(2, round(w/5.4))
    for i in range(rows):
        y = d*((i+.5)/rows-.5)
        if h > 8:
            with c.at(0, y, 0, pi/2):
                c.truss(0, w-.53, h-.266, 0, min(1.48, h*.119), cols*2, "pipe")
        else:
            c.box("porcelain", 0, y, h-.157, w, .34, .314)
        for j in range(cols):
            x = w*((j+.5)/cols-.5)
            c.use("light.strip", x, y+1.09, h-.67)
            c.rod("pipe", (x, y-1.059, h-.13), (x, y+1.414, h-.13), .048, True)


def practice(c):
    gym_room(c, 17.19, 67.9, 10.84, "篮 球 训 练", "maple")
    for i in (0, 1):
        c.layer("practice."+str(i))
        with c.at(0, -16.9+i*33.8, 0, pi/2):
            basketball(c, False)


def shuttles(c):
    gym_room(c, 17.19, 67.9, 9.52, "羽 毛 球 训 练", "mint")
    # The fourth-floor plan draws seven courts. The spacing follows the bays.
    for i in range(7):
        c.layer("shuttle."+str(i))
        with c.at(0, (i-3)*8.11, 0):
            badminton(c)


def rackets(c):
    lower = c.name=="net"
    gym_room(c, 44.06, 38.51, 10.67 if lower else 13.36,
             "网 球 训 练    B1" if lower else "网 球 训 练    2F",
             "grass" if lower else "court", "pale" if lower else "porcelain")
    for i in (0, 1):
        c.layer("racket."+str(i))
        with c.at(-10.86+i*21.72, 0, 0, pi/2):
            tennis(c)
    c.layer("divider")
    for y in range(-18, 19, 2):
        c.rod("teal", (0, y, 0), (0, y, 3.31), .034)
    for i in range(25):
        c.rod("teal", (0, -18, .135*i+.08), (0, 18, .135*i+.08), .009)


def paddles(c):
    gym_room(c, 15.44, 28.52, 5.378, "多 功 能 训 练", "lacquer", "plaster")
    for i in range(3):
        for s in (-1, 1):
            c.layer("table."+str(i*2+int(s>0)))
            c.use("ping", s*3.42, (i-1)*9.19, 0, pi/2)
    c.layer("screens")
    for i in (-1, 1):
        for j in range(6):
            x = (j-2.5)*2.071
            c.box("teal", x, i*4.59, .358, 2.004, .044, .666)
            c.box("iron", x, i*4.59, .668, 2.024, .051, .045)
            c.sign("chalk", "SCAU", x, i*4.59-.036, .342, 1.12, .24)
            c.box("iron", x+.9, i*4.59, .031, .044, .471, .062)
    for i in range(10):
        c.use("locker", -6.17+.438*i, 13.734, 0)


def lobby(c):
    # Under the north stand. The two stairs, folded fascia and coffers follow
    # the published foyer photograph. Bay dimensions are a fit, not a survey.
    c.box("terrazzo", 0, 0, -.079, 52, 12.54, .158)
    c.box("porcelain", 0, 3.17, 7.091, 52, 6.19, .235)
    for j in range(23):
        x = (j-11)*2.32
        c.box("porcelain", x, 3.08, 6.64, .524, 6.42, .846)
        c.box("warm", x-.289, .124, 6.32, .062, .36, .038)
    c.box("plaster", 0, 3.67, 6.185, 52, .47, .512)
    c.glazing(0, 6.16, 0, 51.87, 7, "sky", 2.12)
    for i in range(7):
        x = (i-3)*8.35
        c.box("iron", x, 5.82, 3.44, .63, .67, 6.88)
        c.box("led", x, 5.473, 4.02, .35, .124, .206)
        if abs(i)!=3 and i!=-1:
            c.use("bench.1800", x+1.61, 5.584, 0)
    # The lower part of the tilted cladding is above the reception niche.
    with c.at(0, -6.19, 0, pi):
        c.box("cement", 0, 0, 2.06, 52, .15, 4.12)
        for j in range(24):
            x = (j-12)*2.165
            for k in range(3):
                y = -.226-2*k
                z = 3.27+1.209*k
                c.face("iron", (x, y, z), (x+2.163, y, z), (x+2.163, y-1.998, z+1.208),
                       (x, y-1.998, z+1.208))
                c.rod("night", (x, y, z-.006), (x, y-2, z+1.203), .012, True)
                if k==1:
                    c.rod("led", (x+.571, y-.65, z+.356), (x+.571, y-.65, z+.395), .077)
        c.box("iron", 0, -6.179, 6.942, 52, .183, .519)
        c.box("slate", 0, -.419, .544, 10.42, .307, 1.088)
        c.box("iron", 0, -1.914, .549, 8.53, .667, 1.098)
        c.box("stone", 0, -1.914, 1.108, 8.596, .712, .052)
        c.box("warm", 0, -2.237, .872, 8.46, .062, .021)
        for i in (-1, 0, 1):
            c.box("night", 2.93*i, -1.825, 1.432, .648, .083, .411)
            c.box("pipe", 2.93*i, -1.816, 1.21, .149, .069, .219)
        c.box("iron", 0, -1.241, 3.523, 11.623, .135, .872)
        c.sign("porcelain", "华 南 农 业 大 学    /    综 合 体 育 馆", 0, -1.331, 3.54, 10.25, .426)
        for i in (-1, 1):
            for j in range(9):
                c.use("locker", i*(10.921+.44*j), -.389, 0)
            for x in (8, 23):
                if x==8 and i>0:
                    continue  # The walkable south portal has its own two-sided sign.
                c.use("door.pair", x*i, -.164, 0)
                c.box("night", x*i, -.96, 3.228, 3.51, .078, .62)
                c.sign("gold", "赛事服务  /  SERVICE",
                       x*i, -1.02, 3.228, 3.11, .312)
    for s in (-1, 1):
        with c.at(s*25.92, 0, 0, -s*pi/2):
            c.box("slate", 0, 0, 3.52, 12.46, .132, 7.04)
            c.use("door.pair", 2.28*s, -.093, 0)
        with c.at(s*18.49, -3.39, 0):
            colour = "mustard" if s<0 else "redwall"
            c.box(colour, 0, -1.92, 1.21, 4.77, 1.65, 2.42)
            for flight in range(2):
                for j in range(12):
                    k = (11-j) if flight else j
                    h = .201*(j+1+12*flight)
                    c.box("stone", (1.155 if flight else -1.155)*s, 2.565-k*.317,
                          h-.123, 2.27, .319, .246)
                    c.box("iron", (1.155 if flight else -1.155)*s, 2.704-k*.317,
                          h-.013, 2.27, .039, .026)
                z1, z2 = (4.824, 2.412) if flight else (0, 2.412)
                for n in (0, 1):
                    x = (1 if flight else -1)*2.307*n*s
                    c.face(colour if flight or n else "iron", (x, 2.77, z1-.19),
                           (x, -1.157, z2-.19), (x, -1.157, z2+1.062), (x, 2.77, z1+1.062))
                    x += (1 if flight else -1)*(.119 if not n else -.119)*s
                    c.rod("inox", (x, 2.64, z1+.893), (x, -1.16, z2+.939), .035)
            c.box(colour, 0, -2.699, 2.01, 4.71, .152, 3.808)
            c.box(colour, 1.15*s, 3.483, 4.688, 2.46, 1.691, .273)
            c.box(colour, 1.15*s, 4.227, 5.315, 2.46, .149, 1.147)
            c.sign("chalk", "看台   ·   二层平台", 1.15*s, 4.331, 5.375, 2.18, .316, pi)
            c.rail((-2.29,2.91),(2.29,2.91),0)
            c.box(colour, 4.89*s, 3.486, 4.688, 5.061, 1.696, .273)
            for y in (2.684, 4.22):
                c.rail((2.31*s,y),(7.39*s,y),4.822)
            c.box("night", 7.303*s, 3.48, 5.855, .105, 1.52, 2.05)
