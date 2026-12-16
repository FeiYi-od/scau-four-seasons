# SPDX-License-Identifier: GPL-3.0-only
"""Exchangeable sports equipment. Every court has its long axis along local X."""
from math import asin, cos, pi, sin
from kit import Parts


def equipment(lib, web):
    c = lib["basket"] = Parts("basket", web)
    c.box("night", 4.17, 0, .38, 2.08, 1.14, .732)
    c.box("key", 3.63, 0, 1.385, .74, 1.02, 2.73)
    c.box("charcoal", 3.45, 0, 2.784, .48, .768, .28)
    for s in (-1, 1):
        c.rod("iron", (4.77, s*.38, .59), (3.74, s*.38, 2.72), .068)
        c.rod("aluminium", (3.55, s*.196, 2.86), (.49, s*.196, 3.39), .075)
        c.rod("aluminium", (2.49, s*.22, 3), (.42, s*.729, 2.994), .037)
        c.box("chalk", .361, .891*s, 3.475, .022, .041, 1.05)
        c.box("chalk", .352, .287*s, 3.276, .023, .045, .45)
        c.box("rubber", 4.59, s*.555, .127, .34, .124, .252, fine=True)
    c.box("board", .393, 0, 3.475, .038, 1.8, 1.05)
    for z in (2.96, 3.992):
        c.box("chalk", .361, 0, z, .022, 1.82, .044)
    for z in (3.052, 3.501):
        c.box("chalk", .352, 0, z, .024, .592, .046)
    c.box("key", .38, 0, 2.927, .126, 1.828, .081)
    c.box("flame", .299, 0, 3.032, .166, .152, .054)
    def pt(i, r, z):
        return (r*cos(i*pi/12), r*sin(i*pi/12), z)
    for i in range(24):
        c.rod("flame", pt(i, .228, 3.05), pt(i+1, .228, 3.05), .012)
        if i%2 == 0:
            for j in (-1, 1):
                c.rod("chalk", pt(i, .224, 3.04), pt(i+j, .14, 2.796), .0038)
                c.rod("chalk", pt(i+j, .14, 2.796), pt(i+2*j, .14, 2.606), .0038, True)
    c.rod("iron", (.48, 0, 3.51), (.48, 0, 4.44), .042)
    c.box("black", .48, 0, 4.44, .14, .83, .644)
    c.sign("digit", "24", .401, 0, 4.44, .615, .47, -pi/2)
    c.sign("chalk", "SCAU", 3.25, 0, 1.82, .81, .229, -pi/2)

    # Shorter mobile base in the twin training courts. The rim, backboard and
    # clock stay fixed. This leaves a gap between the two back-to-back supports.
    base = lib["basket.training"] = Parts("basket.training", web)
    def compact(x):
        return x if x<1.8 else 1.8+(x-1.8)*.727
    for record in c.layers["building"]:
        r = record.copy()
        if r[0]=="b":
            x,w = r[2],r[5]
            r[2]=(compact(x-w/2)+compact(x+w/2))/2
            r[5]=compact(x+w/2)-compact(x-w/2)
        elif r[0]=="r":
            r[2],r[5]=compact(r[2]),compact(r[5])
        elif r[0]=="t":
            r[3]=compact(r[3])
        base.group.append(r)

    c = lib["ping"] = Parts("ping", web)
    c.box("lapis", 0, 0, .737, 2.74, 1.525, .046)
    c.border("chalk", 0, 0, 2.715, 1.498, .762, .02)
    c.box("chalk", 0, 0, .763, 2.74, .005, .003)
    for s in (-1, 1):
        c.box("iron", 0, s*.729, .683, 2.71, .047, .066)
        for t in (-1, 1):
            c.box("iron", s*.888, .605*t, .347, .064, .064, .652)
            c.rod("rubber", (s*.888, .56*t, .066), (s*.888, .65*t, .066), .066)
            c.rod("aluminium", (s*.888, .605*t, .16), (s*.207, .605*t, .69), .023, True)
        c.box("iron", s*.888, 0, .118, .044, 1.27, .049)
    net(c, 1.83, .1525, .1525, .76, .009, .033)


def hoops(c, competition):
    for s in (-1, 1):
        c.use("basket" if competition else "basket.training", s*12.425, 0, 0, pi if s<0 else 0)


def basketball(c, competition=True):
    mat = "chalk" if competition else "lacquer"
    if competition:
        c.box("edge", 0, 0, .004, 34.8, 20.6, .008)
        c.box("maple", 0, 0, .012, 28, 15, .008)
        c.box("maple", 0, 0, .017, 27.65, 14.65, .003)
    c.border(mat, 0, 0, 28, 15, .031)
    c.box(mat, 0, 0, .032, .05, 15, .004)
    c.arc(mat, 0, 0, 1.8, .032)
    if competition:
        for j in range(2):
            with c.at(yaw=j*pi):
                for i in range(5):
                    c.line("teal", (.06+i*.08, -.84+i*.355), (.758+i*.076, -.36+i*.355), .035, .148)
    for s in (0, pi):
        with c.at(yaw=s):
            if competition:
                c.box("key", 11.1, 0, .023, 5.8, 4.9, .009)
            c.border(mat, 11.1, 0, 5.8, 4.9, .032)
            c.arc(mat, 8.2, 0, 1.8, .033, pi/2, 1.5*pi, n=42)
            c.arc(mat, 12.425, 0, 1.28, .033, pi/2, 1.5*pi, n=32)
            a = asin(6.6/6.75)
            c.arc(mat, 12.425, 0, 6.75, .033, pi-a, pi+a, n=88)
            for side in (1, -1):
                c.line(mat, (12.425-6.75*cos(a), side*6.6), (14, side*6.6), .032)
                c.line(mat, (12.425, side*1.28), (12.8, side*1.28), .032)
                for x in (8.8, 9.67, 10.62, 11.5, 12.25):
                    c.line(mat, (x, side*2.45), (x, side*2.62), .033, fine=True)
    hoops(c, competition)


def net(c, span, top, height, base=0, r=.037, pitch=.105, sag=0):
    z = base+top
    for s in (-1, 1):
        c.rod("iron", (0, s*span/2, base), (0, s*span/2, z+.04), r)
        c.rod("chalk", (0, s*span/2, z-height), (0, 0, z-height-sag), .004)
        c.rod("chalk", (0, s*span/2, z), (0, 0, z-sag), min(.024, r))
        count = round(height/pitch)
        for i in range(1, count):
            c.rod("night", (0, s*span/2, z-height*i/count), (0, 0, z-height*i/count-sag), .003)
    n = round(span/(pitch*(1.7 if c.web else 1)))
    for i in range(n):
        y = span*(i/n-.5)
        h = z-sag*(1-abs(y*2/span))
        c.rod("night", (0, y, h-height), (0, y, h), .0028)


def badminton(c):
    c.box("court", 0, 0, .004, 15.16, 7.36, .008)
    c.border("chalk", 0, 0, 13.4, 6.1, .014, .04)
    for s in (-1, 1):
        c.line("chalk", (-6.7, s*2.59), (6.7, s*2.59), .014, .04)
        for x in (1.98, 5.94):
            c.line("chalk", (s*x, -3.05), (s*x, 3.05), .014, .04)
        c.line("chalk", (s*1.98, 0), (s*6.7, 0), .014, .04)
        c.box("lapis", 0, s*3.24, .107, .39, .45, .214)
    net(c, 6.1, 1.55, .76, sag=.026)


def tennis(c):
    c.box("hardcourt", 0, 0, .004, 23.77, 10.97, .007)
    c.border("chalk", 0, 0, 23.77, 10.97, .013)
    c.border("chalk", 0, 0, 12.8, 8.23, .014)
    c.box("chalk", 0, 0, .014, 12.8, .054, .004)
    for s in (-1, 1):
        c.box("chalk", 0, s*4.115, .013, 23.77, .05, .004)
        c.box("chalk", s*11.83, 0, .014, .11, .05, .004)
    net(c, 12.8, 1.07, .91, sag=.156, pitch=.075)


def volleyball(c):
    c.box("court", 0, 0, .005, 23.8, 13.6, .01)
    c.box("wheat", 0, 0, .012, 18, 9, .005)
    c.border("chalk", 0, 0, 18, 9, .018)
    for i in (-3, 0, 3):
        c.box("chalk", i, 0, .019, .05, 9, .004)
    net(c, 10, 2.43, 1)
    for s in (-1, 1):
        c.rod("lapis", (0, s*5, .02), (0, s*5, 1.97), .105)
        c.rod("flame", (0, s*4.5, 1.43), (0, s*4.5, 3.23), .016)
