# SPDX-License-Identifier: MIT
"""Lecture hall and the stepped courtyard buildings behind Xiyuan.
OSM plan coordinates, approximate visible floor counts (fly-through 26–30 s).
"""
from itertools import pairwise
from math import atan2, cos, dist, sin, pi

IDS = [614119144, 8503653, 8503652, 8503654]
CREAM, SILL, BRICK = "#f2e8d9", "#cebbae", "#af5646"
GLASS = ["#344756", "#607381", "#465860", "#415a69"]


def cap(m, rings, z, colour):
    """Trapezoidal decomposition. Leave every courtyard open to the sky."""
    levels = sorted({y for ring in rings for x, y in ring})
    for lo, hi in pairwise(levels):
        spans = []
        for ring in rings:
            for (x0, y0), (x1, y1) in pairwise(ring):
                if min(y0, y1) <= lo and max(y0, y1) >= hi:
                    slope = (x1-x0)/(y1-y0)
                    spans.append((x0+(lo-y0)*slope, x0+(hi-y0)*slope))
        spans.sort(key=sum)
        for (a,b), (c,d) in zip(spans[::2], spans[1::2]):
            m.mesh([(a,lo,z),(c,lo,z),(d,hi,z),(b,hi,z)], [(0,1,2),(0,2,3)], colour)


def block(m, rings, base, floors, brick=BRICK, story=3.48):
    top = base+floors*story
    cap(m, rings, top, "#b0a9a1")
    for n, ring in enumerate(rings):
        area = sum(a[0]*b[1]-b[0]*a[1] for a,b in pairwise(ring))
        if (area < 0) != bool(n):
            ring = ring[::-1]
        for p, q in pairwise(ring):
            length = dist(p,q)
            if length < .08:
                continue
            yaw = atan2(q[1]-p[1], q[0]-p[0])
            c, s = cos(yaw), sin(yaw)

            def at(u, d, z):
                return (p[0]+u*c+s*d, p[1]+u*s-c*d, z)

            def quad(u, v, low, high, d, col):
                m.mesh([at(u,d,low),at(v,d,low),at(v,d,high),at(u,d,high)], [(0,1,2,3)], col)

            quad(0,length,base-.3,top+.7,0,brick)
            m.box(at(length/2,0,top+.75), (length+.04,.28,.12), CREAM, yaw)
            quad(0,length,top-.45,top,.04,CREAM)
            if length < 4:
                continue
            bays = max(1, round((length-1.3)/3.5))
            step = (length-1.3)/bays
            for i in range(floors):
                low = base+i*story
                quad(.13,length-.13,low+.12,low+.37,.035,CREAM)
                quad(.5,length-.5,low+.75,low+story-.43,.045,SILL)
                for j in range(bays):
                    x = .65+j*step
                    edge = x+step
                    if not n and i == 0 and j == bays//2 and length > 14:
                        quad(x,edge,base,low+2.86,.064,"#203c44")
                        m.box(at(x+step/2,.7,low+2.96), (step+1,1.6,.17), CREAM, yaw)
                        continue
                    quad(x,edge-.15,low+.86,low+story-.45,.065,CREAM)
                    quad(x+.12,edge-.27,low+.99,low+story-.63,.083,GLASS[(i+3*j)%4])
                    quad(x+step*.45,x+step*.45+.07,low+.96,low+story-.55,.1,CREAM)
                    if i and not n and j%3 == 1:
                        m.box(at(x+.61,.3,low+.76), (.94,.45,.53), "#b3afa6", yaw)
    return top


def courtyard(m, record):
    ident = record["id"]
    base = m.pads[ident]
    ox, oy = record["center"]
    a = .196 if ident == 8503652 else .17

    def at(u,v):
        return [ox+u*cos(a)-v*sin(a),oy+u*sin(a)+v*cos(a)]

    def box(u,v,z,w,d,h,col):
        m.box((*at(u,v),z),(w,d,h),col,a)

    rings = [record["xy"], *record["holes"]]
    if ident == 8503653:
        # Low west gallery at the larger court, seven upper storeys around
        # the remaining three sides. The south atrium pierces both parts.
        podium = block(m, rings, base, 2)
        upper = [(-26,37.3),(-7.6,37.3),(-7.6,29.9),(13.7,29.9),
                 (13.7,-3.9),(-25.9,-3.9)]
        outer = rings[0][:3]+[at(*p) for p in upper]+rings[0][4:]
        top = block(m, [outer, rings[1]], podium, 7)
        towers = [(-26.2,40,5.4), (-26.2,-8.7,5.1), (-21.5,-24.5,8.7)]
        box(-17,12.5,podium+.18,14,28,.32,"#a29b8d")
    elif ident == 8503654:
        top = block(m, rings, base, 8, "#b0604f")
        towers = [(-13.6,20,6.9),(-13.6,-17,6.2)]
    else:
        top = block(m, rings, base, 5, "#a49083")
        towers = [(-21.8,0,5)]
    for u,v,width in towers:
        h = top-base+1.9
        box(u,v,base+h/2,2.5,width,h,"#7a4236")
        box(u-1.3,v,base+h/2,.22,width-.43,h,"#657f83")
        for j in range(5):
            box(u-1.47,v+(j-2)*(width-.55)/4,base+h/2,.09,.095,h,CREAM)
        for j in range(round(h/1.73)):
            box(u-1.49,v,base+.9+1.73*j,.085,width-.44,.08,"#bcc4bf")
        box(u,v,top+2.02,3.0,width+.28,.24,CREAM)
    for u,v in ([(18,37),(21,-18)] if ident==8503653 else [(-8,9)]):
        box(u,v,top+1.57,6.6,8.4,3.14,BRICK)
        box(u,v,top+3.2,7,8.75,.22,CREAM)


def auditorium(m, record):
    # Circular auditorium and the attached, angled studio.
    base = m.pads[record["id"]]
    x,y = -995.51,200.49
    m.cylinder((x,y,base+5.32),18.37,11.2,"#c8b19c",48)
    for i in range(48):
        a = (i+.5)*pi/24
        for dz, h, w, depth, col in [(1.7,2.92,2.23,18.28,"#4c6470"),
                                     (7.6,2.52,2.16,18.35,"#31465a"),
                                     (6.2,10.55,.24,18.52,CREAM)]:
            m.box((x+depth*cos(a),y+depth*sin(a),base+dz),(w,.29,h),col,a+pi/2)
    for z,r,h,col in [(3.38,18.81,.37,CREAM),(9.2,18.88,.48,CREAM),
                      (11.16,18.94,.52,"#dddcd1"),(11.48,18.55,.25,"#9dbbca"),
                      (11.87,2.2,.56,"#748d9d")]:
        m.cylinder((x,y,base+z),r,h,col,48)
    for i in range(12):
        a = i*pi/6
        m.beam((x,y,base+11.63),(x+18.4*cos(a),y+18.4*sin(a),base+11.63),.11,.11,"#9eacb4")
    wing = record["xy"][28:]+[record["xy"][28]]
    top = block(m, [wing], base, 4, "#c79077", 3.27)
    m.cylinder((-947.4,214.4,top+.8),4.7,1.6,"#e4d7bf",24)
    m.cylinder((-947.4,214.4,top+1.68),4.45,.24,"#8198a6",24)


def build(m,geo):
    for r in geo['buildings']:
        if r["id"] in IDS:
            (auditorium if r["id"] == 614119144 else courtyard)(m,r)
