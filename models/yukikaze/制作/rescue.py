# SPDX-License-Identifier: GPL-3.0-only
"""Independent lifesaving gear. Coordinates in Blender metres, Z up."""
from math import cos, pi, sin, sqrt, tau
from contextlib import contextmanager

import parts as p
from parts import B, pipe, poly, tube, tx, ty, tz


@contextmanager
def item(name, location, **extras):
    """Preserve the parent mesh builder while creating a movable part."""
    previous = p.buf
    p.start('Shell_' + name)
    try:
        yield
        obj = p.done()
        obj.location = location
        for key, value in extras.items():
            obj[key] = value
    finally:
        p.buf = previous


def lifering(tag, x, y, z, side):
    """An enamelled rack stays in place when the life ring is lifted."""
    if tag == "Stores":
        z += .552  # above the nearby spare-torpedo rack
    key = tag + ('_P' if side < 0 else '_S')
    loc = (x, y + side * .238, z)
    with item('RingRack_' + key, loc):
        for u in (-.172, .172):
            B(u, -.143 * side, -.186, .054, .038, .288, 1, .013)
            for h in (-.258, -.107):
                ty(u, -.115 * side, h, .035, .015, 6, 6)
            pipe([(u, side * b, h) for b, h in
                  ((-.201, -.227), (-.091, -.227), (-.068, -.309),
                   (.061, -.309), (.091, -.241))], .017, 6, 7)
        B(0, -.15 * side, .291, .111, .105, .162, 1, .014)
        ty(0, -.098 * side, .291, .061, .028, 7, 8)

    with item('LifeRing_' + key, loc):
        # Continuous torus with four reflective straps. The perimeter line
        # runs through four lashings and bows between them.
        n, m = 64, 10
        pts, faces, mats = [], [], []
        for i in range(n):
            a = tau * i / n
            for j in range(m):
                b = tau * j / m
                r = .302 + .075 * cos(b)
                pts.append((r * cos(a), .075 * sin(b), r * sin(a)))
                k, l = m * i, m * ((i + 1) % n)
                t = (j + 1) % m
                faces.append((k+j, k+t, l+t, l+j))
                mats.append(27 if (i + 2) % 16 < 4 else 12)
        poly(pts, faces, 12, len(faces))
        p.buf[3][-len(faces):] = mats
        line = []
        for i in range(49):
            a = tau * i / 48
            r = .377 + .043 * sin(2*a)**2
            line.append((r*cos(a), .006, r*sin(a)))
        pipe(line, .011, 24, 6)
        for i in range(4):
            a = i * pi / 2
            pt = (.374*cos(a), .006, .374*sin(a))
            d = (-.031*sin(a), 0, .031*cos(a))
            tube(tuple(x+y for x,y in zip(pt,d)), tuple(x-y for x,y in zip(pt,d)), .019, 7, 8)


def dinghy(length, beam):
    # Continuous shell: keel, lower strakes, rubbing strip, gunwale, inner skin.
    n = 48
    def rim(i, scale, height):
        a = tau * i / n
        v = cos(a)
        return (length*.5 * v * scale, beam*.5 * sin(a)*scale*(1+.103*v), height+.15*v*v)
    sections = [(.18, .025, 1), (.66, .183, 1), (.835, .402, 0),
                (.923, .558, 15), (.989, .764, 1), (1.015, .797, 8),
                (1.015, .837, 8), (1, .85, 14), (1, .91, 14),
                (.928, .91, 24), (.898, .761, 24), (.759, .395, 24), (.2, .106, 24)]
    for (r0,h0,mat), (r1,h1,_) in zip(sections, sections[1:]):
        pts = [rim(i,r,h) for r,h in ((r0,h0),(r1,h1)) for i in range(n)]
        poly(pts, [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)], mat, n)
    for j, mat in ((0,1),(-1,24)):
        r,h,_ = sections[j]
        poly([rim(i,r,h) for i in range(n)], [tuple(range(n)) if j else tuple(reversed(range(n)))], mat)
    B(0,0,.064,length*.475,.091,.109,1,.035)
    # Batten floor and clear rowing stations, with bronze rowlocks.
    for i in range(-4,5):
        y = i * beam * .068
        B(0,y,.409,length*(.708 - .0067*i*i),beam*.064,.045,14 if i%2 else 20,.009)
    for dx in (-.365,-.201,-.057,.091,.233,.369):
        x = dx * length
        end = beam * .419 * sqrt(1-(2*dx)**2) * (1+.21*dx)
        B(x,0,.711,.218,2*end,.069,14,.024)
        for s in (-1,1):
            B(x,s*end*.905,.645,.152,.183,.085,20,.016)
            tz(x,s*end*.779,.746,.014,.019,7,8)
        if abs(dx)<.33:
            for s in (-1,1):
                y = s*end*1.15
                h = .9+.15*(2*dx)**2
                tz(x,y,h+.03,.093,.031,7,8)
                pipe([(x+u,y,h+v) for u,v in [(-.055,.144),(-.051,.083),
                      (0,.056),(.051,.083),(.055,.144)]],.01,7,6)
    for s in (-1,1):
        y = s*beam*.285
        tx(-.027,y,.782,length*.45,.02,14,9)
        B(length*.247,y,.788,length*.122,.093,.026,14,.01)
        tx(-length*.212,y,.782,.154,.025,20,9)
        # The lifting bridles move with the hull, up to the travelling blocks.
        x = s * length * .31
        for t in (-1,1):
            a = t*beam*.374*(1+s*.063)
            tube((x,a,.961),(x,0,1.422),.014,24,8)
            tx(x,a,.965,.118,.026,4,9)
        ty(x,0,1.464,.135,.079,4,12)
        ty(x,0,1.464,.152,.031,7,10)
        B(length*.453*s,0,.991,.168,.184,.066,14,.019)
        tz(length*.453*s,0,1.064,.115,.027,7,10)
        tx(length*.453*s,0,1.122,.159,.022,7,8)


def boat(x,y,z,length,beam):
    """Two cradles, two outboard sliding davits, and a separately movable boat."""
    s = 1 if y > 0 else -1
    key = ('Fore' if x < 0 else 'Waist') + ('_P' if s < 0 else '_S')
    with item('Tender_' + key,(x,y,z),lengthM=length,beamM=beam,seatX=.233*length):
        dinghy(length, beam)
    hanger = 2.49
    with item('Davit_' + key, (x,y,z)):
        for j in (-1,1):
            xx = j*.31*length
            # Cushioned cradles bear the keel. A small winch is accessible from deck.
            B(xx,0,-.242,.197,beam*.894,.498,1,.044)
            for t in (-1,1):
                B(xx,t*.279*beam,.102,.171,.173,.235,14,.031)
                B(xx,t*.279*beam,.224,.179,.171,.046,4,.017)
            if z>4:
                for t in (-1,1):
                    zz = z-.478
                    B(xx,t*.3*beam,(2.8+zz)/2-z,.113,.136,zz-2.8,0)
                    tube((xx,t*.3*beam,2.8-z),(xx,-t*.3*beam,zz-z),.029,1,7)
            y0 = -s*.82
            pipe([(xx,y0,2.806-z),(xx,y0,1.97),(xx,-s*.65,2.37),
                  (xx,-s*.4,2.578),(xx,0,2.578)],.083,0,12)
            for h in [2.903-z,.424,1.66]:
                tz(xx,y0,h,.109,.113,6,10)
            ty(xx,-s*.316,2.578,.613,.115,1,12)
            for t in (-1,1):
                tx(xx+t*.136,s*beam*.295,3.7-z,.039,.145,4,12)
            tx(xx,s*beam*.295,3.7-z,.254,.101,24,14)
            tx(xx,s*beam*.295,3.7-z,.398,.046,7,10)
            # Locker plate under the winch.
            B(xx,s*beam*.295,3.442-z,.384,.186,.318,1,.018)
            B(xx,s*beam*.295,3.159-z,.201,.122,.372,0,.015)
    # All three hoist axes named in glTF. Linear scale extends the narrow
    # middle sections only. The sheaves retain their shape at either end.
    with item('DavitHead_' + key,(x,y,z+hanger)):
        for j in (-1,1):
            xx=j*.31*length
            ty(xx,0,.081,.312,.079,6,14)
            ty(xx,0,-.018,.183,.112,4,14)
            ty(xx,0,-.018,.212,.047,7,12)
            for t in (-1,1):
                B(xx+t*.109,0,.022,.032,.165,.206,0,.012)
    with item('DavitRail_' + key,(x,y-s*.33,z+hanger+.087)):
        for j in (-1,1):
            yy=s*.33
            tube((j*.31*length,0,0),(j*.31*length,yy,0),.068,6,10)
    with item('DavitFalls_' + key,(x,y,z+hanger-.07)):
        for j in (-1,1):
            for t in (-1,1):
                xx=j*.31*length + t*.051
                tube((xx,0,0),(xx,0,1.464-hanger+.07),.014,24,7)
