# SPDX-License-Identifier: MIT
"""Lecture hall and the stepped courtyard buildings behind Xiyuan.
OSM plan coordinates, approximate visible floor counts (fly-through 26–30 s).
"""
from itertools import pairwise
from math import atan2, cos, dist, sin, pi

IDS = [614119144, 8503653, 8503652, 8503654]
CREAM, SILL, BRICK = "#f2e8d9", "#cebbae", "#af5646"
GLASS = ["#344756", "#607381", "#465860", "#415a69"]

# Project the retained architecture-entry landings onto the survey edge
# (ring index, edge index, distance from start). The studio starts at pt 28.
DOORS = {
    614119144: [(0,0,16.11),(0,2,10),(0,9,1.63)],
    8503652: [(0,6,18.92),(0,7,20.12),(0,8,14.04),(1,0,14.28),(1,2,14.28)],
    8503653: [(0,0,26.78),(0,3,27.54),(0,12,14.35),(0,13,47.37),
              (1,0,10.68),(1,2,10.68),(2,0,10.68),(2,1,18.98),(2,2,10.67),(2,3,18.98)],
    8503654: [(0,0,15.05),(0,6,18.41),(0,7,36.64),(0,14,21.91),(0,17,18.91),
              (0,18,15.45),(0,19,19.04),(1,0,10.88),(1,2,10.9)],
}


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


def block(m, rings, base, floors, brick=BRICK, story=3.48, *, ident=None, podium=False):
    top = base+floors*story
    cap(m, rings, top, "#b0a9a1")
    for n, ring in enumerate(rings):
        area = sum(a[0]*b[1]-b[0]*a[1] for a,b in pairwise(ring))
        reverse = (area < 0) != bool(n)
        if reverse:
            ring = ring[::-1]
        for k, (p, q) in enumerate(pairwise(ring)):
            length = dist(p,q)
            if length < .08:
                continue
            yaw = atan2(q[1]-p[1], q[0]-p[0])
            c, s = cos(yaw), sin(yaw)

            def at(u, d, z):
                return (p[0]+u*c+s*d, p[1]+u*s-c*d, z)

            def quad(u, v, low, high, d, col):
                m.mesh([at(u,d,low),at(v,d,low),at(v,d,high),at(u,d,high)], [(0,1,2,3)], col)

            foot = min(base,m.ground(*p),m.ground(*q))-.4 if ident else base
            quad(0,length,foot,top if podium else top+.7,0,brick)
            if not podium:
                m.box(at(length/2,0,top+.75), (length+.04,.28,.12), CREAM, yaw)
                quad(0,length,top+.34,top+.5,.028,"#904638")
            quad(0,length,top-.45,top,.04,CREAM)
            if length < 4:
                continue
            bays = max(1, round((length-1.3)/3.5))
            step = (length-1.3)/bays
            key = len(ring)-2-k if reverse else k
            door = next((length-u if reverse else u for r,e,u in DOORS.get(ident,())
                         if r == n and e == key),None)
            if door is not None:
                u = door
                m.box(at(u,.14,base+1.64),(3.13,.36,2.92),CREAM,yaw)
                quad(u-1.44,u+1.44,base+.36,base+2.96,.34,"#29404b")
                for sign in (-1,1):
                    v = u+.7*sign
                    quad(v-.63,v+.63,base+.57,base+2.48,.36,"#577480")
                    m.box(at(u+.15*sign,.39,base+1.53),(.045,.09,.56),CREAM,yaw)
                m.box(at(u,.39,base+2.55),(2.88,.09,.08),CREAM,yaw)
                m.box(at(u,.97,base+3.09),(3.74,2.08,.18),CREAM,yaw)
                m.box(at(u,1.99,base+3.16),(3.75,.11,.15),"#865445",yaw)
            if length>10 and not podium:
                m.box(at(.34,.09,(base+top)/2),(.125,.2,top-base),SILL,yaw)
            for i in range(floors):
                low = base+i*story
                if i and (n or not ident) and length>10:
                    # Open galleries. Keep the landings below clear.
                    m.box(at(length/2,.59,low+.05),(length-.38,1.34,.22),CREAM,yaw)
                    for dz in (.6,1.21):
                        m.box(at(length/2,1.19,low+dz),(length-.44,.09,.08),"#706864",yaw)
                    for j in range(bays+1):
                        m.box(at(.65+j*step,1.19,low+.67),(.085,.09,1.09),SILL,yaw)
                quad(.13,length-.13,low+.12,low+.37,.035,CREAM)
                quad(.5,length-.5,low+.75,low+story-.43,.045,SILL)
                for j in range(bays):
                    x = .65+j*step
                    edge = x+step
                    if not i and door is not None and x < door+1.55 and edge > door-1.55:
                        continue
                    quad(x,edge-.15,low+.86,low+story-.45,.065,CREAM)
                    quad(x+.12,edge-.27,low+.99,low+story-.63,.083,GLASS[(i+3*j)%4])
                    quad(x+step*.45,x+step*.45+.07,low+.96,low+story-.55,.1,CREAM)
                    quad(x+.11,edge-.26,low+story-1.14,low+story-1.065,.115,CREAM)
                    quad(x+.13,edge-.28,low+story-1.06,low+story-.65,.095,"#768c95")
                    if i and not n and ident and j%3 == 1:
                        m.box(at(x+.61,.26,low+.76), (.94,.45,.53), "#cbc8bc", yaw)
                        quad(x+.19,x+.76,low+.54,low+.98,.5,"#7b8282")
                        for t in range(3):
                            quad(x+.21,x+.74,low+.61+t*.12,low+.65+t*.12,.51,SILL)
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
        podium = block(m, rings, base, 2, ident=ident, podium=True)
        outer = rings[0][:4]+[at(-7.6,37.3)]+rings[2][:3]+[at(-25.87,-3.9)]+rings[0][4:]
        top = block(m, [outer, rings[1]], podium, 7)
        towers = [(-26.6,41,5.4), (-26.2,-8.7,5.1), (-21.5,-24.5,8.7)]
        box(-17,12.5,podium+.18,14,28,.32,"#a29b8d")
        for u in (-25.65,-7.95):
            box(u,13,podium+.49,.2,32.8,.98,CREAM)
        rooms = [(18,37),(21,-18),(-13,-23)]
    elif ident == 8503654:
        top = block(m, rings, base, 8, "#b0604f", ident=ident)
        towers = [(-13.6,20,6.9),(-13.6,-17,6.2)]
        rooms = [(-7,8),(-29,41),(33,-34)]
    else:
        top = block(m, rings, base, 5, "#a49083", ident=ident)
        towers = [(-21.8,0,5)]
        rooms = [(0,17)]
    for u,v,width in towers:
        h = top-base+1.9
        pad = min(base,m.ground(*at(u-1.3,v)))-.4
        box(u,v,(pad+base+h)/2,2.5,width,base+h-pad,"#7a4236")
        box(u-1.3,v,base+h/2,.22,width-.43,h,"#657f83")
        for j in range(5):
            box(u-1.47,v+(j-2)*(width-.55)/4,base+h/2,.09,.095,h,CREAM)
        for j in range(round(h/1.73)):
            box(u-1.49,v,base+.9+1.73*j,.085,width-.44,.08,"#bcc4bf")
        box(u,v,top+2.02,3.0,width+.28,.24,CREAM)
        for j in range(round((top-base)/3.48)):
            for t in range(4):
                box(u-1.55,v,base+j*3.48+2.84+t*.148,.24,width-.23,.061,"#c6c9bc")
    for u,v in rooms:
        box(u,v,top+1.57,6.6,8.4,3.14,BRICK)
        box(u,v,top+3.2,7,8.75,.22,CREAM)
        for sign in (-1,1):
            box(u+sign*3.33,v,top+1.87,.11,5.4,1.38,"#555e5c")
            for i in range(6):
                box(u+sign*3.41,v,top+1.29+i*.21,.17,5.58,.082,"#c8c5b8")
            xy = at(u+sign*1.48,v)
            for z,r,h,col in [(3.5,1.19,.39,"#616863"),(4.18,1.03,1.11,"#b6b6a8"),
                              (4.76,1.12,.14,CREAM),(4.85,.79,.07,"#565b59")]:
                m.cylinder((*xy,top+z),r,h,col,12)


def auditorium(m, record):
    # Circular auditorium and the attached, angled studio.
    base = m.pads[record["id"]]
    x,y = -995.51,200.49
    foot = min(base, *(m.ground(x+18*cos(j*pi/8),y+18*sin(j*pi/8)) for j in range(16)))-.38
    m.cylinder((x,y,(foot+base+10.92)/2),18.37,base+10.92-foot,"#c8b19c",48)
    def polar(a,r,z):
        return x+r*cos(a),y+r*sin(a),base+z
    for i in range(48):
        a = (i+.5)*pi/24
        if i not in (3,4):
            for dz, h, w, depth, col in [(1.7,2.92,2.23,18.28,"#4c6470"),
                                         (7.6,2.52,2.16,18.35,"#31465a"),
                                         (4.82,2.48,2.19,18.3,"#a06550")]:
                m.box(polar(a,depth,dz),(w,.29,h),col,a+pi/2)
            for dz, height, radius in [(1.7,2.92,18.46),(7.6,2.52,18.52)]:
                m.box(polar(a,radius,dz),(.057,.09,height),SILL,a+pi/2)
                m.box(polar(a,radius,dz+.67),(2.21,.11,.083),CREAM,a+pi/2)
            b = i*pi/24
            m.box(polar(b,18.43,5.45),(.24,.44,11.04),CREAM,b+pi/2)
            m.box(polar(b,18.44,.25),(.42,.57,.56),SILL,b+pi/2)
        b,c = i*pi/24,(i+1)*pi/24
        m.mesh([polar(b,2.08,13.03),polar(b,18.49,11.59),
                polar(c,18.49,11.59),polar(c,2.08,13.03)],[(0,1,2,3)],"#93aab5")
    for z,r,h,col in [(3.38,18.81,.37,CREAM),(9.2,18.88,.48,CREAM),
                      (11.16,18.94,.52,"#dddcd1"),(11.48,18.55,.25,"#9dbbca"),
                      (12.49,2.2,1.48,"#748d9d"),(13.29,2.32,.18,CREAM)]:
        m.cylinder((x,y,base+z),r,h,col,48)
    for i in range(24):
        a = i*pi/12
        m.beam(polar(a,2.17,13.06),polar(a,18.5,11.62),.11,.11,"#ccd3cf")
    wing = record["xy"][28:]+[record["xy"][28]]
    top = block(m, [wing], base, 4, "#c79077", 3.27, ident=record["id"])
    m.cylinder((-947.4,214.4,top+.8),4.7,1.6,"#e4d7bf",24)
    m.cylinder((-947.4,214.4,top+1.68),4.45,.24,"#8198a6",24)
    for i in range(12):
        a=i*pi/6
        m.box((-947.4+4.7*cos(a),214.4+4.7*sin(a),top+.78),(.2,.14,1.54),CREAM,a)
    for u in (-961,-956):
        m.box((u,213.2,top+.83),(3.31,4.8,1.66),"#aeaaa2")
        for v in (212.1,214.3):
            m.cylinder((u,v,top+1.73),.92,.18,"#505959",12)
            m.cylinder((u,v,top+1.85),.23,.11,CREAM,8)


def build(m,geo):
    for r in geo['buildings']:
        if r["id"] in IDS:
            (auditorium if r["id"] == 614119144 else courtyard)(m,r)
