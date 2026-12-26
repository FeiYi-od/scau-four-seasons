# SPDX-License-Identifier: GPL-3.0-only
"""Illustrative gunner stations in local Blender coordinates. Forward is -X."""
from math import cos, sin, tau


def anchors(kind):
    """Seat surface, seated eye and threshold; all follow turret traverse."""
    if kind == 'M':
        return (-.386, -1.324, .975), (-.54, -1.324, 1.786), (1.49, -2.78, 0)
    if kind == 'T':
        return (.672, -.721, .653), (.574, -.721, 1.529), (1.073, -.64, 0)
    return (.534, -.09, .717), (.498, -.09, 1.55), (1.05, -.09, 0)


def hatch(b):
    """Hinged door about the aft jamb. Vertices in hinge coordinates."""
    b.box(-.418, .055, .799, .819, .066, 1.593, 'Hull', .026)
    for side in (-1, 1):
        y = .055 + .056 * side
        b.box(-.418, y, .799, .742, .056, 1.5, 'Deep', .069)
        b.box(-.418, y+.017*side, .799, .687, .054, 1.44,
              'Ivory' if side > 0 else 'Hull', .055)
        b.ty(-.418, y+.053*side, 1.106, .056, .162, 'Iron', 22)
        b.ty(-.418, y+.083*side, 1.106, .018, .125, 'Glass', 22)
        for j in range(8):
            a = tau*j/8
            b.ty(-.418+.142*cos(a), y+.088*side, 1.106+.142*sin(a),
                 .014, .011, 'Chrome', 6)
        for z in (.25, .395):
            b.box(-.418, y+.062*side, z, .556, .043, .048, 'Lip', .019)
        b.ty(-.68, y+.091*side, .708, .119, .052, 'Deep')
        b.tx(-.587, y+.136*side, .708, .208, .017, 'Brass')
        b.tx(-.526, y+.136*side, .708, .127, .021, 'Leather')
    for z in (.22, .774, 1.359):
        b.box(-.079, -.025, z, .21, .058, .117, 'Deep', .026)
        b.tz(0, -.036, z, .174, .038, 'Steel', 10)
        b.tz(0, -.036, z+.094, .02, .043, 'Graphite', 10)
        b.ty(-.138, -.058, z, .026, .021, 'Lip', 6)


def _ring(b, x, y, z, radius, width, depth, mat, n=44):
    # Turned rolled rims. Paired lands preserve the profile under smooth shading.
    angles = [(cos(tau*i/n), sin(tau*i/n)) for i in range(n)]
    lip = min(width, depth)*.214
    d, ro, ri = depth/2, radius, radius-width
    bands = [(-d, ro-lip), (-d+lip, ro), (d-lip, ro), (d, ro-lip),
             (d, ri+lip), (d-lip, ri), (-d+lip, ri), (-d, ri+lip),
             (-d, ro-lip)]
    b.rings([[(x+dx, y+r*c, z+r*s) for c,s in angles] for dx,r in bands],mat,False)


def _fastener(b,x,y,z,r):
    b.tx(x,y,z,r*.23,r*1.24,'Graphite',12)
    b.tx(x+r*.23,y,z,r*.44,r,'Steel',12)
    b.tx(x+r*.46,y,z,r*.046,r*.56,'Void',6)


def _numeral(b,x,y,z,h,n):
    # Small raised index marks on enamel. Four scale divisions plus zero.
    width=h*.54
    q=[(y+width*(j%2-.5), z+h*(.5-j//2*.5)) for j in range(6)]
    links=((0,1),(1,3),(3,5),(5,4),(4,2),(2,0),(2,3))
    for j in ('012345','12','01643','01623','5612')[n]:
        a,c=links[int(j)]
        b.tube((x,*q[a]),(x,*q[c]),h*.055,'Graphite',4,caps=False)


def _dial(b, x, y, z, radius, angle):
    """Ivory enamel, brass rolled rim, engraved graduations and pivot cap."""
    b.tx(x, y, z, .046, radius, 'Graphite', 44)
    b.tx(x+.026, y, z, .012, .921*radius, 'Burnished', 44)
    b.tx(x+.034, y, z, .009, .855*radius, 'Scale', 44)
    _ring(b,x+.039,y,z,.931*radius,.082*radius,.015,'Brass',52)
    for j in range(49):
        a = (j-24)*.09675
        def point(r):
            return x+.04, y+radius*r*sin(a), z+radius*r*cos(a)
        if j%12==0:
            _numeral(b,*point(.475),radius*.134,j//12)
        major=j%4==0
        b.tube(point(.621 if major else .704), point(.794),
               .00199 if major else .00094, 'Red' if j>39 else 'Graphite', 4)
    b.tube((x+.044, y-radius*.21*sin(angle), z-radius*.21*cos(angle)),
           (x+.044, y+radius*.709*sin(angle), z+radius*.709*cos(angle)),
           .0046, 'Red', 7, .00113)
    _fastener(b,x+.047,y,z,radius*.079)
    for j in range(4):
        a = (j+.5)*tau/4
        _fastener(b,x+.044,y+.896*radius*sin(a),z+.896*radius*cos(a),.003)


def upholstery(b, x, y, z, width, depth, height):
    """Moulded seat pan and backrest with a rolled leather welt on each."""
    def loft(back):
        span = (depth*.84 if back else depth)*.5
        half = width*(.455 if back else .50)
        corner = min(.052,half*.31)
        thick = height*(.73 if back else 1)
        def outline(t,margin):
            row=[]
            for i,(a,c) in enumerate(((span-corner,half-corner),
                                      (corner-span,half-corner),
                                      (corner-span,corner-half),
                                      (span-corner,corner-half))):
                for j in range(4):
                    ang=tau*(i+j/3)/4
                    u=a+(corner-margin)*cos(ang)
                    v=c+(corner-margin)*sin(ang)
                    if back:
                        row.append((x+.475*depth+(t-.5)*thick+.046*u,y+v,z+span*.968-u))
                    else:
                        row.append((x+u,y+v,z+(t-1)*thick))
            return row
        seq=[(.0,.018),(.124,.005),(.29,.0),(.641,.0),
             (.718,-.0022),(.769,.0),(.923,.007),(1.,.024)]
        b.rings([outline(t,d) for t,d in seq],
                ['Leather']*3+['Piping']*2+['Leather']*2)
    loft(False)
    loft(True)


def _chair(b, x, y, z, width, main):
    """Ribbed cushion, side piping, pivot head and a curved-back support."""
    depth = .405 if main else .285
    b.tz(x, y, z-.154, .139, .058, 'Steel',20)
    b.tz(x, y, z-.192, .055, .073, 'Graphite', 10)
    b.box(x, y, z-.104, depth*.96, width*.96, .045, 'Iron', .02)
    upholstery(b,x,y,z,width,depth,.095)
    if main:
        for j in range(6):
            b.box(x, y+(j-2.5)*width/6, z-.011, depth-.025, .007, .012, 'Stitch')
    for s in (-1,1):
        off = y+s*width*.344
        b.pipe([(x, off, z-.134), (x+depth*.532, off, z-.121),
                (x+depth*.593, off, z-.093), (x+depth*.593, off, z+.272)],
               .018, 'Iron', 10)
        b.ty(x+depth*.593,off,z-.084,.059,.031,'Burnished',10)
        b.ty(x+depth*.593,off+s*.031,z-.084,.01,.021,'Steel',6)
        for dz in (.031, .23):
            b.tx(x+depth*.563, off, z+dz, .042, .021, 'Graphite', 10)
            _fastener(b,x+depth*.593+.017,off,z+dz,.012)


def _console(b):
    """Low coaming under the corner opening, with power leads and repeaters."""
    b.box(-1.282, -1.324, 1.26, .14, .575, .432, 'Enamel', .032)
    b.box(-1.265, -1.324, 1.479, .238, .587, .029, 'Deep', .011)
    b.ty(-1.149,-1.324,1.488,.573,.012,'Burnished',16)
    b.box(-1.234,-1.324,1.496,.103,.237,.006,'Iron')
    b.box(-1.234,-1.324,1.5,.086,.221,.004,'Graphite')
    for i in range(25):
        length=.043 if i%6==0 else .023 if i%3==0 else .013
        b.box(-1.199-length*.5,-1.324+(i-12)*.008,1.503,length,.0017,.0016,
              'Scale' if i!=12 else 'Red')
    for side in (-1,1):
        b.tz(-1.234,-1.324+side*.114,1.501,.006,.005,'Steel',12)
    # Painted inspection covers, countersunk screws, conduit and clips.
    for x,z,w,h in [(-.71,.708,.579,.419),(.202,1.343,.72,.757),(.756,.768,.345,.411)]:
        y=-1.73+.043*(z-.279)
        b.box(x,y+.034,z,w,.071,h,'Shade',.031)
        b.box(x,y+.073,z,w-.049,.019,h-.048,'Ivory',.027)
        b.box(x,y+.087,z+h*.286,w*.51,.012,.057,'Enamel',.009)
        for s in (-1,1):
            for t in (-1,1):
                b.ty(x+s*(w/2-.043),y+.095,z+t*(h/2-.048),.027,.012,'Steel',8)
    b.tx(.113,-1.58,1.841,1.712,.019,'Copper',12)
    for j in range(5):
        x=-.658+.396*j
        b.tx(x,-1.58,1.841,.032,.026,'Burnished',12)
        b.ty(x,-1.62,1.841,.088,.014,'Graphite',8)
    # Trim around the corner opening, following the taper of the steel plate.
    for t in (.608,.871):
        x=-1.973+.668*t+(.542-.052*t)*.888
        y=-1.357+.089*t-.443*.888
        z=.279+2.034*t
        b.tx(x+.037,y+.046,z,.05,.019,'Shade',12)
        _fastener(b,x+.063,y+.046,z,.012)
    for y in (-1.543,-1.114):
        b.beam((-1.293,y,.367),(-1.34,y,1.191),.034,.054,'Iron')
        for z in (1.176,1.414):
            b.tx(-1.205,y,z,.032,.014,'Steel',6)
    _dial(b, -1.194, -1.425, 1.338, .096, .54)
    _dial(b, -1.194, -1.217, 1.338, .078, -.39)
    for i,m in enumerate(('Red','Signal','Brass','Lamp')):
        y=-1.474+i*.096
        b.tx(-1.203, y, 1.146, .049, .026, 'Iron', 12)
        b.tx(-1.173, y, 1.146, .022, .019, m, 16)
        _ring(b,-1.174,y,1.146,.024,.004,.014,'Burnished',16)
    for i,m in enumerate(('Copper','Graphite','Steel')):
        y=-1.448+i*.068
        b.pipe([(-1.247,y,1.08),(-1.211,y,.817),(-1.28,y,.728),
                (-1.6,y,.728)],.018,m,8)
    for y in (-1.514,-1.136):
        b.tube((-1.247,y,1.079),(-.967,y,1.047),.026,'Iron')
        b.tube((-.967,y,1.047),(-.925,y,1.21),.02,'Brass')
        b.tube((-.947,y,1.122),(-.911,y,1.242),.033,'Leather',10)
    for x in (-.421, .452, 1.283):
        b.box(x,-1.218,2.214,.217,.317,.098,'Iron',.023)
        b.box(x,-1.218,2.154,.171,.26,.044,'Lamp',.017)
        for dy in (-.095,0,.095):
            b.pipe([(x-.102,-1.218+dy,2.19),(x-.102,-1.218+dy,2.12),
                    (x+.102,-1.218+dy,2.12),(x+.102,-1.218+dy,2.19)],.009,'Steel')
    for y in (-1.411,-1.476):
        b.pipe([(-.617,y,2.269),(-.617,y,2.223),(-.586,y,2.211),
                (1.644,y,2.211),(1.679,y,2.224),(1.679,y,2.269)],.016,'Copper',8)
        for x in (-.509,-.33,.264,.863,1.443):
            b.tx(x,y,2.211,.033,.023,'Shade',8)
            b.tz(x,y,2.247,.043,.009,'Iron',6)
    # Textured steps inside the doorway.
    for x in (.058,.452,.846,1.24,1.634):
        b.box(x,-1.324,.327,.358,.651,.043,'Mat',.014)
        for j in range(4):
            b.box(x+.072*(j-1.5),-1.324,.353,.031,.557,.012,'Floor')


def operator(b, kind):
    seat, eye, _ = anchors(kind)
    x, y, z = seat
    if kind == 'M':
        _console(b)
        b.tz(x,y,.357,.106,.217,'Iron',20)
        b.tz(x,y,.621,.436,.088,'Graphite',12)
        _chair(b,x,y,z,.438,True)
        b.box(x-.424,y,.465,.276,.332,.054,'Iron')
        for i in range(4):
            b.box(x-.529+i*.063,y,.498,.043,.31,.016,'Lip')
    elif kind != 'T':
        b.beam((0,0,.327),(x,y,z-.259),.084,.071,'Hull')
        b.tz(x,y,z-.23,.122,.062,'Iron',8)
        _chair(b,x,y,z,.336,False)
        for sign in (-1,1):
            off=y+sign*.157
            b.beam((0,0,.318),(.276,off,.194),.065,.051,'Graphite')
            b.box(.283,off,.204,.213,.116,.036,'Iron')
            for dx in (-.06,.06):
                b.box(.283+dx,off,.224,.034,.113,.009,'Lip')
    # Offset bearing supports an optical ring, articulated about the seated eye.
    ex,ey,ez=eye
    yy = ey-.22 if kind!='M' else ey-.237
    if kind=='T':
        b.beam((.256,-.817,.92),(ex-.303,yy,ez-.082),.035,.043,'Iron')
    elif kind=='M':
        b.ty(-.887,-1.71,.897,.094,.072,'Graphite',14)
        b.beam((-.887,-1.681,.897),(-.838,yy,ez-.082),.035,.043,'Iron')
    else:
        b.beam((0,-.201,.897),(ex-.303,yy,ez-.082),.035,.043,'Iron')
    b.pipe([(ex-.303,yy,ez-.082),(ex-.303,yy,ez),(ex,yy,ez)],.018,'Graphite',8)
    # Visible traverse-side locking wheel with recessed hex socket.
    b.ty(ex-.303,yy,ez-.082,.056,.034,'Graphite',28)
    for side in (-1,1):
        cy=yy+side*.032
        b.ty(ex-.303,cy,ez-.082,.012,.031,'Burnished',28)
        b.ty(ex-.303,cy+side*.009,ez-.082,.008,.02,'Steel',16)
        b.ty(ex-.303,cy+side*.014,ez-.082,.003,.009,'Void',6)
    b.tx(ex-.236,yy,ez,.052,.021,'Iron',14)
    for offset in (-.021,.021):
        b.tx(ex-.236+offset,yy,ez,.006,.023,'Burnished',14)
    b.ty(ex,yy,ez,.086,.046,'Steel',10)
    b.ty(ex,yy-.046,ez,.023,.029,'Brass',8)


def sight(b, kind):
    """Pose about the same pitch axis as the reference tube, in eye space."""
    x=-.463 if kind=='M' else -.423
    y=-.237 if kind=='M' else -.22
    r=.101 if kind=='M' else (.085 if kind=='T' else .073)
    b.pipe([(0,y+.034,0),(x,y+.034,0),(x,-r,0)],.008,'Iron',8)
    # Two locking ferrules and a short reeded collar are visible close up.
    b.tx(x*.53,y+.034,0,.143,.011,'Burnished',18)
    for dx in (-.066,.061):
        b.tx(x*.53+dx,y+.034,0,.013,.013,'Steel',16)
        b.tx(x*.53+dx+.006,y+.034,0,.003,.0132,'Graphite',16)
    for j in range(6):
        b.tx(x*.53+.033+j*.004,y+.034,0,.0022,.012,'Brass',14)
    b.ty(x,y+.066,0,.065,.0115,'Iron',14)
    b.ty(x,y+.084,0,.009,.013,'Burnished',12)
    _fastener(b,x+.009,y+.04,0,.0068)
    _ring(b,x,0,0,r,.006,.014,'Graphite',56)
    _ring(b,x+.008,0,0,r-.004,.0016,.003,'Burnished',48)
    _ring(b,x,0,0,r*.5,.0016,.004,'Iron',36)
    for i in range(12):
        a=tau*i/12
        inner=.166 if i%3==0 else .792
        b.tube((x,r*inner*cos(a),r*inner*sin(a)),
               (x,r*.932*cos(a),r*.932*sin(a)),.00146,'Graphite',5)
    for sign in (-1,1):
        b.tx(x,sign*r,0,.024,.009,'Burnished',14)
        _fastener(b,x+.013,sign*r,0,.0069)
    # The witness mark sits outside the opening, clear of the cross wires.
    b.box(x+.007,0,r-.003,.002,.0022,.005,'Scale')
