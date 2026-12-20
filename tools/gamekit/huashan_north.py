# SPDX-License-Identifier: MIT
"""Lecture hall and the stepped courtyard buildings behind Xiyuan.
OSM plan coordinates, approximate visible floor counts (fly-through 26–35 s).
"""
from itertools import pairwise
from math import atan2, cos, dist, sin, pi

IDS = [614119144, 8503653, 8503652, 8503654]
CREAM, SILL, BRICK = "#f2e8d9", "#cebbae", "#af5646"
GLASS = ["#344756", "#607381", "#465860", "#415a69"]

# Neither the fly-through nor the college entrance photos in SCAU Alumni
# (110th anniversary, pp. 128, 132) locate these long generated stairs at 48.
# Keep the original one-based architecture-entry IDs for the scene and physics.
REMOVED_ENTRIES = {8503654: (1, 4, 5, 6, 7)}

# Landings in original entry order (ring, edge, distance from start).
# The studio starts at pt 28.
_ENTRY_SITES = {
    614119144: [(0,0,16.11),(0,2,10),(0,9,1.63)],
    8503652: [(0,6,18.92),(0,7,20.12),(0,8,14.04),(1,0,14.28),(1,2,14.28)],
    8503653: [(0,0,26.78),(0,3,27.54),(0,12,14.35),(0,13,47.37),
              (1,0,10.68),(1,2,10.68),(2,0,10.68),(2,1,18.98),(2,2,10.67),(2,3,18.98)],
    8503654: [(0,0,15.05),(0,6,18.41),(0,7,36.64),(0,14,21.91),(0,17,18.91),
              (0,18,15.45),(0,19,19.04),(1,0,10.88),(1,2,10.9)],
}
DOORS = {
    ident: [site for i, site in enumerate(sites, 1) if i not in REMOVED_ENTRIES.get(ident, ())]
    for ident, sites in _ENTRY_SITES.items()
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


def lab_face(m, at, quad, yaw, length, base, floors, story, door, *, gallery, blind, inset):
    """Brick piers, six-light laboratory bays and the recessed court balustrades."""
    if blind or inset:
        # The stair returns are mostly masonry. Narrow vents appear in threes
        # on both the 47 west elevation and the 48 south stair (26, 32–34 s).
        if length >= 6.8 and (blind or inset[0] > 6.8):
            for i in range(floors):
                if not i and door is not None:
                    continue
                z = base + i*story
                for j in range(3):
                    u = (length*.32 if blind else inset[0]/2) + .73*(j-1)
                    quad(u-.19,u+.19,z+1.23,z+1.6,.055,CREAM)
                    quad(u-.13,u+.13,z+1.29,z+1.54,.069,"#383637")
        if blind:
            return
    left, right = inset or (.18, length-.18)
    bays = max(1, round((right-left)/7.3))
    pitch = (right-left)/bays
    for j in range(bays):
        a, b = left+j*pitch+.29, left+(j+1)*pitch-.29
        mid = (a+b)*.5
        w = b-a
        panes = 6 if w > 4.9 else 4
        for i in range(floors):
            if not i and door is not None and a < door+1.6 and b > door-1.6:
                continue
            z = base+i*story
            if gallery:
                quad(a,b,z+.19,z+story-.36,.031,"#605753")
                quad(a+.05,b-.05,z+1.33,z+story-.39,.05,"#394449")
                for k in range(1,panes):
                    u = a+w*k/panes
                    quad(u-.045,u+.045,z+1.31,z+story-.38,.076,"#282828")
                m.box(at(mid,.19,z+.21),(w,.44,.16),"#ad8978",yaw)
                quad(a,b,z+.32,z+1.27,.32,"#847e76")
                for k in range(5):
                    lo = z+.35+k*.205
                    quad(a,b,lo,lo+.12,.36,"#bdbbb2")
                for k in range(5):
                    u = a+.04+(w-.08)*k/4
                    quad(u-.036,u+.036,z+.28,z+1.32,.38,"#54494a")
                continue
            quad(a,b,z+.24,z+story-.57,.052,"#eee9e1")
            quad(a+.11,b-.11,z+1.08,z+story-.68,.068,GLASS[(i+2*j)%4])
            for k in range(1,panes):
                u = a+w*k/panes
                quad(u-.043,u+.043,z+1.06,z+story-.66,.089,CREAM)
            quad(a+.09,b-.09,z+story-1.16,z+story-1.08,.094,CREAM)
            m.box(at(mid,.151,z+1.01),(w,.34,.105),"#c4c0b9",yaw)
            if i and (i+j)%4 and w > 4:
                u = a+.62 if j%2 else b-.62
                m.box(at(u,.255,z+.59),(.96,.48,.61),"#d7d2c6",yaw)
                quad(u-.41,u+.18,z+.37,z+.81,.505,"#776f69")
                for k in range(3):
                    quad(u-.395,u+.17,z+.42+k*.135,z+.46+k*.135,.52,"#b4b5ab")


def block(m, rings, base, floors, brick=BRICK, story=3.48, *, ident=None, podium=False,
          upper=False):
    lab = ident in (8503653,8503654) or upper
    top = base+floors*story
    cap(m, rings, top, "#ddcfbd" if lab else "#999488")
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

            foot = base if upper else min(base,m.ground(*p),m.ground(*q))-.4
            quad(0,length,foot,top if podium else top+.7,0,brick)
            if not podium:
                m.box(at(length/2,0,top+.75), (length+.04,.28,.12), SILL if lab else CREAM, yaw)
                if lab:
                    quad(length,0,top,top+.69,-.05,"#9c8d82")
                    if length > 8:
                        m.box(at(length/2,0,top+1.11), (length,.058,.065), "#908c83",yaw)
                        for i in range(round(length/3)+1):
                            m.box(at(length*i/round(length/3),0,top+.95),(.065,.065,.36),"#908c83",yaw)
                else:
                    quad(0,length,top+.34,top+.5,.028,"#904638")
            if not lab:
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
            if lab:
                # On 47 the upper U follows four edges of the larger court.
                # Only the inner long elevations are galleries.
                wing = (upper and not n and 3 <= key <= 7)
                # The south elevation has three white window groups beyond a
                # blank return. Its setback is also visible from above (7.75 s).
                inset = None
                if upper and not n and key == 9:
                    inset = (.2,8.65)
                elif not n and ((upper and key == 17) or (ident == 8503653 and key == 12)):
                    inset = (7.7,length-.18)
                elif upper and not n and key == 3:
                    inset = (8.1,length-.18)
                blank = not n and ((upper and 10 <= key <= 15) or
                                   (ident == 8503653 and 6 <= key <= 11) or
                                   (ident == 8503654 and key in (1,2,3,4,5,9,10,11,12,16)))
                gallery = ((n and length > 16) or (wing and key == 5) or
                           (ident == 8503654 and not n and key == 7))
                lab_face(m,at,quad,yaw,length,base,floors,story,door,
                         gallery=gallery, blind=blank, inset=inset)
                continue
            if length>10 and not podium:
                m.box(at(.34,.09,(base+top)/2),(.125,.2,top-base),SILL,yaw)
            for i in range(floors):
                low = base+i*story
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
        top = block(m, [outer, rings[1]], podium, 7, upper=True)
        towers = [(-26.6,41,5.4), (-26.2,-8.7,5.1), (-21.5,-27,9.84)]
        box(-17,12.5,podium+.18,14,28,.32,"#a29b8d")
        for u in (-25.65,-7.95):
            box(u,13,podium+.49,.2,32.8,.98,CREAM)
        rooms = [(-21.1,42.3),(22.1,42),(21.6,-43.8)]
        vents = [(21,k) for k in range(-32,34,7)]
    elif ident == 8503654:
        top = block(m, rings, base, 9, "#b2624e", ident=ident)
        towers = []
        rooms = [(-11.35,-39.6),(-39,42.1),(40,-34.3)]
        vents = [(k,-38) for k in range(1,36,6)]
        # The stair projects above the SW end wall. The narrow windows
        # alongside the three square vents continue into its roof landing.
        for j in range(10):
            z = base+j*3.48+1.98
            box(-15.33,-41,z,.18,2.16,1.69,CREAM)
            box(-15.445,-41,z,.09,1.95,1.46,"#39434a")
            for k in range(-1,2):
                box(-15.5,-41+k*.49,z,.06,.07,1.5,CREAM)
            box(-15.5,-41,z+.37,.06,2,.07,CREAM)
    else:
        # In the 7.75 s aerial the link is low, with a dark roof around
        # an open court. Preserve all five landings and the original outline.
        top = block(m, rings, base, 1, "#97877a", ident=ident)
        for u in (-17.4,15.2):
            box(u,-5,top+.12,3.4,13,.23,"#6f754a")
        box(-.65,-18,top+.12,18,3.1,.23,"#6f754a")
        return
    for u,v,width in towers:
        h = top-base+1.9
        pad = min(base,m.ground(*at(u-1.3,v)))-.4
        box(u,v,(pad+base+h)/2,2.5,width,base+h-pad,"#7a4236")
        box(u-1.3,v,base+h/2,.22,width-.21,h,"#738884")
        count = round(width/1.48)
        for j in range(count+1):
            box(u-1.47,v+(j/count-.5)*(width-.25),base+h/2,.09,.078,h,"#383a36")
        for j in range(9):
            z = base+j*3.48
            box(u-1.43,v,z+2.59,.07,width-.22,1.14,"#92a196")
            for t in range(4):
                box(u-1.54,v,z+.46+t*.87,.14,width-.15,.087,"#babfb9")
        box(u,v,top+1.85,3,width+.28,.46,BRICK)
        box(u,v,top+2.14,3.1,width+.38,.16,CREAM)
    for u,v in rooms:
        box(u,v,top+1.82,7.8,7.25,3.64,BRICK)
        box(u,v,top+3.65,8.12,7.61,.2,CREAM)
        box(u,v,top+3.77,7.66,7.14,.08,"#746e68")
        sign = 1 if v < 0 else -1
        box(u+.73,v+sign*3.65,top+1.19,1.25,.09,2.38,"#88483e")
        box(u+.73,v+sign*4.07,top+2.62,1.92,.97,.13,"#a8a299")
        for dx in (-.35,.35):
            box(u+2.9+dx,v+sign*3.8,top+1.89,.06,.065,3.78,"#a6a29b")
        for j in range(10):
            box(u+2.9,v+sign*3.8,top+.21+j*.37,.76,.06,.07,"#a6a29b")
    for u,v in vents:
        box(u,v,top+.49,1.14,1.14,.98,"#87877f")
        box(u,v,top+1.05,1.46,1.46,.16,"#756f66")
        box(u+.91,v,top+.54,.78,.75,.54,"#a3a49f")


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
                polar(c,18.49,11.59),polar(c,2.08,13.03)],[(0,1,2,3)],"#a3c6d8")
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
