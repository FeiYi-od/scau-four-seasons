# SPDX-License-Identifier: GPL-3.0-only
"""Z-20 utility transport / bespoke shell, wheeled undercarriage, internal frames.
Coordinates are metres referenced to the main rotor mast and undeformed apron.
"""
from math import cos,sin,pi,tau,atan2
import bpy
from mathutils import Vector as V
from huey import Surface,rounded,rect,ry,rx,rz,span,letters,X,Y,Z
from forge import node,custom

P='Z20skin';S='Z20dark';L='Z20light';B='bolt';K='black';D='gun';W='window'
T='tire';H='case';F='frame';M='steel';C='pipe';A='yellow';R='zRoundel'
def palette():
    custom("ODlight","6B745C",.18,.57);custom("ODshade","364339",.17,.56)
    for k,c in [(P,'505C47'),(S,'364339'),(L,'6B745C'),('Z20chine','404C40'),('Z20deck','242B27'),('spar20','9C9A63'),('Z20metal','737B76'),('Z20serial','E2C867'),(R,'C42421'),('Z20edge','293932'),('Z20rubber','1A1C1A')]:custom(k,c,.18,.57)
    for k,c in [(D,'414747'),(C,'ADAFAB'),(H,'596562')]:custom(k,c,.63,.37)

def row(x,y,z,r,v,p=.8):
    def sg(a):return (-1 if a<0 else 1)*abs(a)**p
    return [(x,y+r*sg(cos(t)),z+v*sg(sin(t))) for t in span(0,tau,49)[:-1]]
def loop(q,pts,r,m,n=8):q.tube(pts+[pts[0]],r,m,n)
def edge(q,a,b,w,m):q.rod(a,b,w,m,8)

# Small rescue and exit placards. The strokes are hand-drawn on a 12 by 12
# grid and turned into polygons so the output doesn't need installed fonts.
STENCIL={
    '应': ('51 62','23 B3','23 27 1B','45 68','74 87','B4 A7 8A','3B BB'),
    '急': ('41 24','42 82 64','34 A4 A8 28','36 A6','2A 1B','49 4B 8B 9A','69 7A','A9 BB'),
    '出': ('21 25 A5 A1','61 6B','17 1B BB B7'),
    '口': ('22 2B','22 A2 AB','2A AA'),
    '救': ('13 63','41 4A 3B','51 62','15 26','65 56','18 37','57 69',
           '81 74 65','84 B4','A4 98 7B','75 88 BB'),
    '援': ('13 43','31 3A 2B','17 45','52 A1','53 64','73 84','B2 A4',
           '55 B5','47 B7','85 69 4B','68 A8 89 6B','79 BB')
}
def labels(q,word,x,y,z,s,w,h,m):
    from math import hypot
    for i,glyph in enumerate(word):
        for path in STENCIL[glyph]:
            points=[(int(a,16),int(b,16)) for a,b in path.split()]
            for (u,v),(r,t) in zip(points,points[1:]):
                dx,dy=r-u,t-v
                d=.45/hypot(dx,dy)
                k=len(q.v)
                for a,b,side in [(u,v,1),(r,t,1),(r,t,-1),(u,v,-1)]:
                    px=(i+(a+side*dy*d)/12)/len(word)-.5
                    pz=.5-(b-side*dx*d)/12
                    q.v.append((x-s*px*w,s*y,z+pz*h))
                q.face((k,k+1,k+2,k+3),m)

def aperture(q,x,z,w,h,cx,cz,ww,hh,r,s,y,th=.052,oval=False):
    out=rounded(x,z,w*.5,h*.5,.025,8)
    ap=rounded(cx,cz,ww*.5,hh*.5,r,8)
    def band(p,d=0):return [(a,(y-d)*s,b) for a,b in p]
    a=band(out);b=band(ap);c=band(out,th);d=band(ap,th)
    for u,v,m in [(b,a,P),(a,c,S),(c,d,H),(d,b,T)]:
        q.patch([u+u[:1],v+v[:1]],m,False,s<0)
    loop(q,b,.018,'Z20rubber',10);loop(q,d,.014,D)
    loop(q,a,.004,S,6)
    g=band(ap,.017);k=len(q.v);q.v.extend(g)
    q.face(tuple(range(k,k+len(g)))[::-s],W)
    for h0 in (z-h*.5+.041,z+h*.5-.044):
        q.rail((x-w*.5+.045,y*s,h0),(x+w*.5-.045,y*s,h0),.099,(0,s,0),S)

def latch(q,x,y,z,s):
    q.side(rect(x,z,.11,.045,.019),y*s,.014,S)
    q.side(rect(x,z,.091,.033,.014),(y+.009)*s,.008,K)
    q.box(x-.003,(y+.026)*s,z,.151,.024,.024,L,.008,ry(.082))
    q.cyl(x+.067,(y+.017)*s,z,.036,.02,'Z20metal',12,Y)
    q.box(x,(y-.073)*s,z,.126,.023,.026,D,.008,ry(-.267))
    q.cyl(x-.051,(y-.058)*s,z,.041,.017,B,10,Y)

def side_panel(q,parent,s):
    side='L' if s==1 else 'R'
    a=Surface();root=node('CargoDoor_'+side,parent)
    for i,x in enumerate((-1.248,-.181)):
        aperture(a,x,1.743,1.069,1.461,x,1.946,.879,.752,.095,s,1.295)
        a.box(x,s*1.239,1.286,.974,.028,.423,'Z20metal',.011)
        for u in (-.228,.228):
            a.side(rect(x+u,1.28,.188,.148,.052),s*1.221,.011,D)
            a.side(rect(x+u,1.28,.175,.134,.05),s*1.213,.01,H)
        a.rail((x-.421,s*1.295,1.525),(x+.421,s*1.295,1.525),.084,(0,s,0),S)
        a.box(x,s*1.298,2.374,.845,.012,.014,L,.004)
    a.box(-.714,s*1.296,1.743,.036,.023,1.387,P,.006)
    for x in (-1.734,.309):
        a.box(x,s*1.30,1.733,.038,.015,1.39,S,.004)
        for z in (1.037,2.451):
            a.box(x,s*1.277,z,.121,.082,.049,H,.009)
            a.cyl(x,s*1.268,z,.085,.024,D,12,Y)
        a.rail((x,s*1.308,1.125),(x,s*1.308,2.34),.094,(0,s,0))
    latch(a,.179,1.296,1.416,s)
    a.box(-1.544,s*1.297,1.179,.214,.006,.087,'Z20deck')
    labels(a,'应急出口',-1.543,1.302,1.179,s,.166,.037,'Z20serial')
    a.finish('ZSkin_SlidingDoor_'+side,root)
    # The forward window and flared pilot window sit in different door shells.
    aperture(q,.986,1.746,1.207,1.464,1.005,1.944,.97,.772,.082,s,1.263)
    aperture(q,2.801,1.748,1.408,1.467,2.808,1.967,1.235,.844,.107,s,1.255)
    q.box(1.846,s*1.204,1.744,.514,.135,1.499,P,.015)
    q.box(1.863,s*1.27,1.746,.323,.021,1.423,S,.008)
    q.box(1.863,s*1.282,1.75,.257,.014,1.337,P,.005)
    q.box(1.858,s*1.134,1.716,.418,.023,1.368,D,.008)
    q.box(1.858,s*1.12,1.716,.374,.014,1.261,H,.005)
    for z in (2.179,1.343):
        q.tube([(1.765,s*1.122,z-.093),(1.765,s*1.059,z-.075),(1.765,s*1.054,z+.075),(1.765,s*1.122,z+.093)],.012,D,10)
    for x in (1.635,2.046):
        q.rail((x,s*1.272,1.105),(x,s*1.272,2.413),.083,(0,s,0))
    q.box(2.613,s*1.238,1.962,.029,.046,.827,D,.005)
    q.box(2.623,s*1.258,1.959,.026,.018,.825,L,.003)
    q.box(2.806,s*1.248,1.544,1.114,.026,.021,S,.004)
    for x in (.37,2.097,3.489,-1.84):
        q.box(x,s*1.197,1.742,.068,.12,1.5,P,.009)
        q.box(x,s*1.139,1.742,.074,.022,1.451,D,.005)
    for x,w in [(2.809,1.254),(.989,1.021)]:
        q.box(x,s*1.197,1.278,w,.042,.401,H,.013)
        q.side(rect(x,1.27,w*.44,.143,.048),s*1.176,.016,'Z20metal')
        for dx in (-.286,.286):q.box(x+dx,s*1.161,1.269,.038,.019,.333,D,.007)
    for z in (1.18,1.456,2.373):
        q.box(3.454,s*1.264,z,.108,.026,.076,S,.007)
        q.cyl(3.483,s*1.281,z,.101,.014,L,10)
        q.cyl(3.483,s*1.281,z,.113,.009,B,8)
        for h in (-.019,.019):q.rivet((3.43,s*1.277,z+h),(0,s,0))
    latch(q,2.322,1.258,1.405,s)
    labels(q,'救援',2.559,1.259,1.41,s,.123,.051,'Z20serial')
    q.side([(2.44,1.409),(2.488,1.431),(2.488,1.388)],s*1.26,.003,'Z20serial')
    for z in (.994,2.499):
        q.box(-1.705,s*1.26,z,4.168,.067,.049,S,.009)
        q.box(-1.705,s*1.293,z+.005,4.18,.024,.021,L,.004)
        for x in (-3.702,-3.31,-2.939,-2.525,-2.067,-1.824,.326):
            yy=.447 if x<-3.5 else .655 if x<-3 else .87 if x<-2.65 else 1.09
            q.box(x,s*1.241,z,.098,.112,.061,P,.009)
            q.cyl(x,s*1.29,z,.023,.015,B,10,Y)
            q.rod((x,s*yy,z+(.321 if z<1.4 else -.21)),(x,s*1.263,z),.018,S)
    q.box(-2.094,s*1.187,1.742,.481,.162,1.505,P,.012)
    q.box(-1.808,s*1.187,1.743,.138,.095,1.481,S,.009)
    q.box(-2.103,s*1.268,1.741,.4,.018,1.38,'Z20chine',.006)
    q.box(-2.104,s*1.28,1.744,.366,.013,1.33,P,.004)
    q.box(-2.123,s*1.12,1.73,.39,.021,1.38,H,.006)
    for j in range(5):
        q.box(-2.115,s*1.294,2.183-.057*j,.289,.026,.032,'Z20deck',.005,rx(-s*.33))
    q.cyl(-2.1,s*1.293,1.362,.032,.107,S,20,Y)
    q.cyl(-2.1,s*1.313,1.362,.017,.081,'Z20metal',20,Y)
    q.cyl(-2.1,s*1.324,1.362,.012,.066,P,18,Y)
    q.box(-2.1,s*1.337,1.361,.09,.019,.021,B,.004)
    for t in span(0,tau,9)[:-1]:
        q.rivet((-2.1+.091*cos(t),s*1.311,1.362+.091*sin(t)),(0,s,0),.007,B)

def cockpit(q):
    # Multi-station chined bow, swept front windscreen and separate chin lights.
    specs=[(.566,3.876,.852),(.634,4.207,1.022),(.767,4.565,1.173),(.886,4.785,1.239),(1.025,4.917,1.252),(1.165,4.95,1.256),(1.31,4.893,1.256),(1.423,4.747,1.257),(1.572,4.472,1.257),(1.671,4.263,1.257),(1.873,4.113,1.25),(2.154,3.889,1.247),(2.412,3.62,1.236),(2.494,3.523,1.196),(2.57,3.486,1.084),(2.613,3.45,.923)]
    def pt(j,t,s):
        z,x,w=specs[j];u=t*pi/2
        p=.656 if j>=9 else .849
        return (3.493+(x-3.493)*cos(u)**p,s*w*sin(u),z)
    for s in (-1,1):
        def arc(j,a=0,b=1):return [pt(j,u,s) for u in sorted({a,b}|{v for v in [.293,.643,.811,*span(0,1,25)] if a<v<b})]
        def surf(i,j,a,b,m):q.patch([arc(k,a,b) for k in range(i,j+1)],m,True,s<0)
        surf(0,3,0,1,'Z20chine')
        surf(3,5,0,1,P)
        surf(5,8,0,.293,P)
        surf(5,8,.293,.811,W)
        surf(5,8,.811,1,P)
        surf(8,9,0,.643,'Z20deck');surf(8,9,.643,1,S)
        surf(9,13,0,1,W)
        surf(13,15,0,1,P)
        for j in (5,8):q.tube(arc(j,.293,.811),.019,S)
        for u in (.293,.811):q.tube([pt(j,u,s) for j in range(5,9)],.024,P)
        for j in (9,13):
            q.tube(arc(j),.037,D,10)
            q.tube([V(p)+V((.017,.011*s,.009 if j==13 else -.01)) for p in arc(j)],.031,P,12)
        for t in (1,.643):
            pts=[pt(j,t,s) for j in range(9,14)]
            q.tube(pts,.038,'Z20deck',10)
            q.tube([V(p)+V((.018,.018*s,0)) for p in pts],.025,P)
        q.tube([pt(k,1,s) for k in range(3,15)],.03,'Z20chine',10)
        q.tube(arc(3),.005,S)
        q.tube(arc(5,0,.293),.006,S)
        for u in span(.018,.285,9):
            q.rivet(pt(5,u,s),(.86,.42*s,.1),.007,H)
        q.slab([(3.414,0),(3.414,s*1.17),(3.806,s*1.139),(4.102,s*.914),(4.233,0)],.918,.086,H)
        q.box(3.797,s*.582,1.005,.545,.499,.017,D,.005)
        q.cyl(3.562,s*.273,2.508,.074,.040,'Z20deck',14,X)
        q.tube([(3.603,s*.274,2.51),(3.683,s*.255,2.419),(3.939,s*.182,2.155),(4.177,s*.14,1.874)],.011,D)
        q.rod((4.237,s*.122,1.79),(4.034,s*.193,2.038),.014,'Z20rubber')
        # Service lamp clusters, screw-retained access panels and probes.
        q.box(4.896,s*.245,1.046,.05,.171,.097,S,.011,rz(s*.176))
        for v in (-1,1):
            q.cyl(4.925-v*.006,s*(.246+v*.041),1.049,.034,.034,D,14,(.977,s*.189,0))
            q.cyl(4.943-v*.006,s*(.246+v*.041),1.049,.01,.025,'lamp',16,(.977,s*.189,0))
        q.tube([(3.467,s*1.194,2.335),(3.632,s*1.269,2.436),(3.847,s*1.272,2.456)],.019,S,10)
        q.cyl(3.997,s*1.272,2.456,.313,.009,M,10,X)
        for u in (.507,.622):q.tube([pt(k,u,s) for k in (1,2,3,4,5)],.004,S,6)
        q.cyl(4.209,s*.535,.679,.09,.085,D,18,(.39,0,-.921))
        q.cyl(4.233,s*.535,.631,.021,.069,'lamp',18,(.39,0,-.921))
    q.tube([pt(j,0,1) for j in range(9,14)],.051,'Z20deck',12)
    q.tube([V(pt(j,0,1))+V((.028,0,.026)) for j in range(9,14)],.036,P,10)
    for j in (0,15):
        ring=[pt(j,u,-1) for u in span(1,0,18)]+[pt(j,u,1) for u in span(0,1,18)[1:]]
        k=len(q.v);q.v.extend(ring);q.face(tuple(range(k,k+len(ring)))[::(-1 if not j else 1)],P)
    q.box(4.941,0,1.135,.039,.18,.168,'Z20chine',.015)
    q.cyl(4.959,0,1.135,.042,.052,S,16,X)
    q.cyl(4.985,0,1.135,.014,.039,'glass',18,X)
    q.box(4.69,0,1.461,.274,.241,.037,S,.006,ry(.483))
    q.side([(4.535,1.558),(4.729,1.453),(4.856,1.477),(4.978,1.562),(4.782,1.542)],0,.024,D)
    # Cabin crown, light wells, rails and underfloor chines.
    q.box(-.19,0,2.563,4.529,2.104,.166,P,.014)
    q.box(2.757,0,2.557,1.558,.567,.15,P,.012)
    for x,w in ((2.2,.337),(3.36,.268)):q.box(x,0,2.556,w,1.932,.143,P,.009)
    for s in (-1,1):
        q.loft([[(x,s*y,z) for y,z in [(.942,2.488),(.942,2.634),(1.036,2.649),(1.168,2.602),(1.247,2.516),(1.263,2.46),(1.167,2.456),(1.095,2.481)]][::-s] for x in (-2.42,3.516)],P,True)
        o=rounded(2.781,s*.611,.484,.37,.031)
        i=rounded(2.781,s*.611,.421,.293,.086)
        for a,b,j,m in ((o,i,2.628,P),(i,o,2.487,H)):
            q.patch([[(x,y,j) for x,y in p+p[:1]] for p in (a,b)],m)
        q.patch([[(x,y,j) for x,y in i+i[:1]] for j in (2.627,2.487)],D)
        q.slab(i,2.618,.003,'hud')
        for z in (2.493,2.623):loop(q,[(x,y,z) for x,y in i],.014,T)
        q.tube([(-2.447,s*1.068,2.643),(1.862,s*1.068,2.643),(2.516,s*1.05,2.644),(3.456,s*1.029,2.642)],.01,S)
        q.rail((-2.288,s*1.252,2.506),(3.433,s*1.252,2.506),.099,(0,s,0))
    pts=[(-1.25,1.007),(-1.251,.904),(-1.236,.782),(-1.177,.693),(-1.029,.603),(-.811,.558),(.811,.558),(1.029,.603),(1.177,.693),(1.236,.782),(1.251,.904),(1.25,1.007)]
    q.loft([[(x,y,z) for y,z in pts] for x in (-2.453,3.508)],'Z20chine',True)
    q.box(.52,0,.992,5.941,2.397,.023,H)
    for s in (-1,1):
        q.box(.52,s*1.249,1.007,5.926,.048,.039,P,.008)
        for x in (-2.219,-1.832,-.71,.386,1.603,2.101,3.036):
            q.tube([(x,s*y,z) for y,z in pts[6:]],.004,S,6)
        q.rail((-2.262,s*1.25,.926),(3.469,s*1.25,.926),.105,(0,s,0))
        for x in (-.663,2.81):
            q.tube([(x-.32,s*1.149,.715),(x-.26,s*1.398,.623),(x-.204,s*1.455,.593),(x+.246,s*1.455,.593),(x+.319,s*1.149,.715)],.022,D,10)
            q.box(x,s*1.434,.604,.491,.106,.022,S,.006)
            q.box(x,s*1.434,.618,.467,.089,.009,T,.002)
    q.box(-2.366,0,1.743,.045,2.393,1.493,H,.021)

AFT=[(-4.81,1.991,.561,.558,.89),(-4.362,1.936,.661,.596,.8),(-4.0,1.879,.778,.659,.685),(-3.64,1.801,.936,.755,.597),(-3.242,1.729,1.115,.886,.451),(-2.881,1.671,1.208,.975,.337),(-2.547,1.639,1.246,1.051,.253),(-2.328,1.609,1.258,1.052,.241)]
def taper(x):
    t=(x+8.97)/4.61
    return .212+.378*t,2.438-.502*t
def tailpt(x,a,pad=0):
    r,z=taper(x)
    return (x,(r+pad)*cos(a),z+(r+pad)*.964*sin(a))

def roundel(q,s):
    # Gold-edged PLA insignia with raised faceted red and gold paint strokes.
    ox=-5.571
    def on(u,v,lift):
        x=ox-s*u;r,z=taper(x)
        return (x,s*((r*r-(v/.964)**2)**.5+lift),z+v)
    def polygon(pts,m,lift):
        ctr=(sum(p[0] for p in pts)/len(pts),sum(p[1] for p in pts)/len(pts))
        def tri(a,b,c):
            u,v,w=max(((a,b,c),(b,c,a),(c,a,b)),key=lambda t:abs(t[0][1]-t[1][1]))
            if abs(u[1]-v[1])>.061:
                h=((u[0]+v[0])/2,(u[1]+v[1])/2)
                tri(u,h,w);tri(h,v,w)
            else:
                k=len(q.v);q.v.extend(on(*p,lift) for p in (a,b,c));q.face((k,k+1,k+2),m)
        for a,b in zip(pts,pts[1:]+pts[:1]):tri(ctr,a,b)
    gold='Z20serial'
    for m,l,w,t in [(gold,.009,.619,.073),(R,.012,.58,.059)]:
        polygon([(-w,-t),(w,-t),(w+.076,t),(-w-.076,t)],m,l)
    for m,l,r in [(gold,.016,.277),(R,.019,.249)]:
        polygon([(sin(i*tau/10)*r*(.429 if i%2 else 1),cos(i*tau/10)*r*(.429 if i%2 else 1)) for i in range(10)],m,l)
    for p in [[(-.064,-.031),(-.049,.029),(-.027,.033),(-.046,-.028),(-.077,-.061),(-.096,-.06)],[(-.008,.041),(.013,.043),(.025,-.007),(.045,-.033),(.028,-.058),(.004,-.013)],[(.042,-.017),(.11,-.017),(.11,.001),(.042,.001)]]:
        polygon(p,gold,.025)

def afterbody(q):
    q.loft([row(x,0,z,w,h,p) for x,z,w,h,p in AFT],P,True)
    for i,(x,z,w,h,p) in enumerate(AFT):
        if i in (1,3,4,6):loop(q,row(x,0,z,w+.002,h+.002,p),.005,S,6)
    xs=[-9.449,-9.174,-8.965,-8.483,-8.073,-7.651,-7.324,-6.954,-6.468,-5.954,-5.325,-4.78,-4.382]
    q.loft([[tailpt(x,a) for a in span(0,tau,41)[:-1]] for x in xs],P,True)
    for x in (xs[2],xs[4],xs[6],xs[8],xs[9],xs[11]):
        loop(q,[tailpt(x,a,.002) for a in span(0,tau,33)[:-1]],.006,S)
        for a in span(0,tau,17)[:-1]:
            q.rivet(tailpt(x+.023,a,.003),(0,cos(a),sin(a)),.006,L)
    for t in (pi*.31,pi*.691,-pi*.306,-pi*.694):
        edge(q,tailpt(-9.126,t,.002),tailpt(-4.651,t,.002),.006,S)
    for x1,x2 in zip(xs[1:-1],xs[2:]):
        q.rod(tailpt(x1+.006,pi/2),tailpt(x2-.006,pi/2),.067,S,12)
        q.rod(tailpt(x1,pi/2),tailpt(x1+.028,pi/2),.071,L,12)
    for s in (-1,1):
        roundel(q,s)
        def warp(x,v):
            r,z=taper(x)
            return x,s*((r*r-((v+.02)/.964)**2)**.5+.013),z+v+.02
        letters(q,'LH 96217',(-7.034,0,0),s,.149,1.051,'Z20serial',warp)
        # Recessed servicing panels on the rear shoulder.
        def aftpt(x,z,d=.003):
            a,b=next((l,r) for l,r in zip(AFT,AFT[1:]) if l[0]<=x<=r[0])
            t=(x-a[0])/(b[0]-a[0])
            def width(v):
                u,h,w,r,p=v
                return w*max(.01,1-abs((z-h)/r)**(2/p))**(p/2)
            return (x,s*(d+(1-t)*width(a)+t*width(b)),z)
        for pts in (rounded(-2.968,1.665,.478,.524,.084),rounded(-2.968,1.665,.451,.501,.081)):
            a=[]
            for (x,z),(u,v) in zip(pts,pts[1:]+pts[:1]):
                a.extend(aftpt(x+(u-x)*t,z+(v-z)*t) for t in span(0,1,2+int(((u-x)**2+(v-z)**2)**.5/.062))[:-1])
            loop(q,a,.004,S,6)
        for z in (1.192,2.133):
            for x in span(-3.29,-2.601,9):q.rivet(aftpt(x,z,.007),(0,s,0),.0065,L)
        for z in (1.597,1.657,1.717,1.777,1.837):
            q.rod(aftpt(-3.186,z,.012),aftpt(-2.791,z,.012),.012,'Z20deck',8)
        for x in (-4.395,-6.73,-8.081):
            a=V(tailpt(x,-pi*.5));q.rod(a,a+V((-.08,0,-.139)),.013,S)
        q.tube([V(tailpt(x,-pi*.5))+V((-.08,.018*s,-.136)) for x in (-4.395,-6.73,-8.081)],.004,D,6)
    q.tube([(-4.872,0,2.505),(-4.591,0,2.524),(-4.331,0,2.54),(-4.067,0,2.593),(-3.792,0,2.647),(-3.437,0,2.727)],.088,P,16)
    for x,z in ((-4.516,2.531),(-4.023,2.6),(-3.637,2.685)):
        q.cyl(x,0,z,.027,.093,S,14,(.98,0,.19))
    q.rod((-4.669,0,2.575),(-4.962,0,2.932),.012,D,9,.005)
    q.box(-4.683,0,2.542,.211,.122,.056,S,.009)
    # The rear skid and tailwheel bridge sit below the low-mounted stabilator.
    q.loft([row(x,0,z,w,h,.644) for x,z,w,h in [(-9.866,2.207,.112,.151),(-9.616,2.235,.174,.225),(-9.293,2.246,.202,.291),(-8.976,2.347,.205,.251),(-8.682,2.418,.18,.157)]],S,True)
    for s in (-1,1):
        def stab(y,x,w,z,h):
            return [(x+w*u,y*s,z+h*v+u*.057) for u,v in [(1,0),(.955,.365),(.771,.699),(.53,.83),(.31,.615),(.055,.112),(0,0),(.116,-.272),(.315,-.698),(.621,-1),(.875,-.776),(.948,-.526)]][::-s]
        sections=[(.008,-10.293,1.297,2.015,.073),(.308,-10.28,1.258,2.018,.07),(1.201,-10.294,1.105,2.027,.054),(1.916,-10.332,.863,2.026,.044),(2.024,-10.327,.816,2.027,.039)]
        q.loft([stab(*v) for v in sections],[S,P,P,S],True)
        for v in sections[1:4]:loop(q,stab(*v),.004,S,6)
        q.tube([(x+.279*w,y*s,z+.279*.057+h*.55) for y,x,w,z,h in sections],.007,S,6)
        q.cyl(-9.619,.187*s,2.078,.195,.089,H,16,Y)
        q.box(-9.931,s*2.023,2.05,.778,.024,.055,S,.006,ry(-.063))
        q.cyl(-10.245,s*2.038,2.038,.028,.027,'ledRed' if s>0 else 'ledGreen',12,Y)
    # Swept dorsal fin with port cant, rising from the tail gearbox fairing.
    def fin(z,b,a,t):
        y=(z-2.41)*.297
        return [(b+u*(a-b),y+v*t,z) for u,v in [(1,0),(.96,.63),(.821,.933),(.602,1),(.337,.78),(.105,.35),(0,.079),(0,-.079),(.105,-.35),(.337,-.78),(.602,-1),(.821,-.933),(.96,-.63)]]
    levels=[(2.241,-9.791,-8.642,.123),(2.445,-9.842,-8.436,.183),(2.694,-9.937,-8.601,.191),(3.047,-10.032,-8.893,.16),(3.697,-10.261,-9.462,.131),(4.003,-10.363,-9.649,.119),(4.215,-10.391,-9.8,.092)]
    q.loft([fin(*x) for x in levels],P,True)
    for level in (levels[2],levels[4],levels[5]):loop(q,fin(*level),.004,S,6)
    q.rod((-10.021,.528,4.183),(-10.021,.568,4.248),.061,S,12)
    q.cyl(-10.021,.57,4.265,.044,.047,'ledRed',16)
    for s in (-1,1):
        for j in range(3):
            z=3.453+j*.062
            q.box(-9.684-.042*j,(z-2.41)*.297+s*.145,z,.255,.015,.028,'Z20deck',.004,rx(-.288))
    q.tube([(-9.436,0,2.014),(-9.648,0,1.809),(-9.887,0,1.704),(-10.148,0,1.698)],.021,D,10)

def tyre(q,x,y,z,r,s):
    # Torus-like radial section with three longitudinal tread grooves.
    prof=[(-.34,.48),(-.377,.584),(-.393,.735),(-.371,.857),(-.302,.951),(-.224,.986),(-.176,.997),(-.148,.969),(-.127,.997),(-.026,1),(-.012,.967),(.012,.967),(.025,1),(.127,.997),(.148,.969),(.176,.997),(.224,.986),(.302,.951),(.371,.857),(.393,.735),(.377,.584),(.34,.48)]
    q.loft([[(x+v*r*cos(t),y+r*u,z-r*v*sin(t)) for t in span(0,tau,45)[:-1]] for u,v in prof],['Z20rubber']*4+[T]*13+['Z20rubber']*4,True)
    for j in (-1,1):
        for t,w,v,m in [(.282,.17,.538,S),(.36,.03,.533,'Z20metal'),(.387,.034,.462,D),(.401,.045,.327,P),(.427,.047,.153,'Z20metal'),(.458,.033,.106,B)]:
            q.cyl(x,y+r*j*t,z,r*w,r*v,m,28,Y)
        for i in range(10):
            t=i*tau/10;dx=r*cos(t);dz=r*sin(t)
            q.cyl(x+.395*dx,y+j*r*.409,z+.395*dz,r*.017,r*.044,K,10,Y)
            q.cyl(x+.234*dx,y+j*r*.434,z+.234*dz,r*.043,r*.035,M,6,Y)
        for v in (.595,.721):
            loop(q,[(x+r*v*cos(t),y+j*r*(.381 if v<.65 else .393),z+r*v*sin(t)) for t in span(0,tau,41)[:-1]],.0035,'Z20rubber',6)

def landinggear(q):
    for s in (-1,1):
        x=1.742
        tyre(q,x,s*1.81,.356,.356,s)
        q.cyl(x,s*1.623,.356,.324,.079,D,16,Y)
        q.cyl(x,s*1.571,.356,.135,.101,S,16,Y)
        q.cyl(x,s*1.517,.356,.117,.064,B,10,Y)
        q.rod((x,s*1.597,.352),(1.832,s*1.302,1.544),.058,C,16)
        q.rod((1.77,s*1.518,.678),(1.834,s*1.324,1.472),.087,P,18)
        q.rod((1.766,s*1.531,.632),(1.774,s*1.506,.719),.095,D,18)
        q.rod((1.809,s*1.378,1.228),(1.82,s*1.35,1.333),.104,H,16)
        q.cyl(1.836,s*1.319,1.487,.303,.107,H,16,X)
        q.cyl(1.836,s*1.319,1.487,.321,.049,B,8,X)
        for t in (-1,1):
            q.rod((x,s*1.567,.35),(1.77+t*.473,s*1.143,.798),.045,S,12)
            q.cyl(1.77+t*.473,s*1.169,.802,.15,.063,H,10,Y)
            q.rod((1.749,s*1.563,.455),(1.592,s*1.548,.573),.017,B,8)
            q.rod((1.592,s*1.548,.573),(1.782,s*1.49,.751),.017,B,8)
        q.cyl(1.592,s*1.541,.573,.116,.024,H,8,Y)
        q.tube([(1.746,s*1.49,.38),(1.808,s*1.54,.431),(1.889,s*1.573,.616),(1.914,s*1.507,.843),(1.948,s*1.399,1.239),(1.949,s*1.236,1.321)],.012,'Z20rubber',8)
        q.box(1.839,s*1.269,1.476,.39,.239,.255,S,.035)
        q.loft([[(x0,s*y,z) for x0,y in rect(1.822,1.284,w,d,.034)][::s] for z,w,d in [(1.488,.212,.164),(1.599,.202,.143),(1.884,.115,.074),(1.96,.103,.065)]],P)
        q.cyl(1.827,s*1.35,1.704,.162,.069,D,16,Y)
        q.cyl(1.827,s*1.436,1.704,.033,.051,'ledRed' if s>0 else 'ledGreen',16,Y)
        q.box(1.826,s*1.402,1.752,.191,.157,.019,S,.005)
        for x0 in (1.699,1.947):
            q.bolt((x0,s*1.388,1.462),(0,s,0),.016,M)
    # Tail wheel trailing arm, fork, hydraulic damper and steering pivot.
    tyre(q,-7.855,0,.239,.239,1)
    q.cyl(-7.855,0,.239,.354,.044,M,14,Y)
    q.cyl(-7.855,0,.239,.371,.031,B,8,Y)
    q.rod((-7.632,0,.557),(-7.244,0,1.862),.052,C,16)
    q.rod((-7.531,0,.87),(-7.229,0,1.932),.087,P,16)
    q.cyl(-7.319,0,1.596,.151,.099,D,16,(.278,0,.961))
    q.cyl(-7.238,0,1.91,.242,.135,S,18,Y)
    q.cyl(-7.238,0,1.91,.27,.069,M,12,Y)
    for s in (-1,1):
        q.side([(-7.891,.221),(-7.849,.181),(-7.555,.511),(-7.567,.612),(-7.657,.619),(-7.891,.269)],s*.132,.04,H)
        q.cyl(-7.633,s*.079,.581,.158,.07,S,14,Y)
        q.rod((-7.446,s*.064,1.207),(-7.988,s*.116,2.147),.032,S,12)
        q.rod((-7.464,s*.05,1.12),(-6.753,s*.114,1.912),.028,H,10)
    q.cyl(-7.611,0,.599,.33,.045,B,10,Y)
    for x,z in [(-7.988,2.139),(-6.753,1.89)]:q.cyl(x,0,z,.28,.068,S,14,Y)
    q.tube([(-7.685,.092,.639),(-7.829,.126,.69),(-7.819,.119,.775),(-7.588,.11,.977),(-7.318,.12,1.779),(-7.254,.114,1.908)],.012,'Z20rubber')

def structure(q):
    h='spar20'
    xs=[-2.332,-1.821,-1.234,-.716,-.177,.364,.975,1.632,2.093,2.786,3.465]
    for y in (-.948,-.51,-.173,.173,.51,.948):
        q.box(.57,y,.826,5.813,.036,.249,F,.006)
        for z in (.706,.954):q.box(.57,y,z,5.818,.069,.022,h,.005)
    for x in xs:
        q.box(x,0,.879,.043,2.263,.123,F,.008)
        q.box(x,0,.946,.082,2.311,.021,h,.004)
        for s in (-1,1):
            q.rod((x,.935*s,.713),(x,1.117*s,.916),.024,H,8)
            q.rivet((x,1.133*s,.866),(0,s,0),.014,M)
    for s in (-1,1):
        for x in (-2.293,-1.849,.373,1.665,2.086,3.489):
            q.box(x,s*1.188,1.728,.041,.054,1.542,F,.005)
            q.box(x,s*1.19,1.736,.069,.021,1.531,h,.004)
            q.rod((x,s*1.183,2.467),(x,s*.952,2.54),.026,F)
        q.box(.566,s*1.134,2.501,5.801,.077,.054,F,.009)
        q.box(.544,s*1.192,.984,5.775,.042,.028,H,.004)
        q.rod((-2.275,s*.776,.777),(3.393,s*.776,.777),.02,B,10)
        for x in (-1.572,-.987,-.39,.158,.666,1.268,1.895):
            q.box(x,s*.736,.821,.425,.338,.177,'Z20deck',.022)
            q.cyl(x,s*.736,.911,.021,.057,H,12)
            q.cyl(x,s*.736,.926,.023,.023,B,8)
        for x in (-2.729,-3.186):
            q.box(x,s*.41,1.607,.398,.673,1.151,'Z20deck',.048)
            for t in (-.135,.135):q.box(x+t,s*.41,1.606,.041,.691,1.184,B,.014)
            q.cyl(x,s*.42,2.207,.065,.072,H,16)
        q.tube([(-1.932,s*.608,.741),(-2.578,s*.586,.814),(-2.671,s*.56,1.028),(-2.841,s*.734,1.342),(-2.849,s*.715,2.051),(-2.713,s*.657,2.315),(-2.009,s*.596,2.554)],.022,H,10)
    for x in (-2.266,-1.782,-.77,.391,1.64,2.082,3.411):
        q.box(x,0,2.534,.062,2.139,.043,F,.006)
    # Frames match the superelliptic ring stations of the shell.
    def hoop(x,w,z,r,p=.848):
        a=row(x-.019,0,z,w,r,p);b=row(x+.019,0,z,w,r,p)
        c=row(x+.019,0,z,w-.04,r-.04,p);d=row(x-.019,0,z,w-.04,r-.04,p)
        for u,v,m in ((a,b,F),(b,c,h),(c,d,F),(d,a,h)):q.patch([u+u[:1],v+v[:1]],m)
    for x,z,w,r,p in AFT[1:]:hoop(x,w-.082,z,r-.076,p)
    for t in range(8):
        j=3+t*6
        q.tube([row(x,0,z,w-.092,r-.086,p)[j] for x,z,w,r,p in AFT[1:]],.019,H)
    for x in span(-9.217,-4.559,13):
        r,z=taper(x);hoop(x,r-.034,z,r*.964-.035,1)
    for t in span(.314,tau+.314,11)[:-1]:
        q.rod(tailpt(-9.246,t,-.053),tailpt(-4.322,t,-.055),.012,h,8)
    for s in (-1,1):q.rod((-4.642,s*.178,1.818),(-9.179,s*.067,2.419),.011,B)
    def f(x,z):return (x,(z-2.41)*.297,z)
    for z,x,y in ((2.429,-9.618,-8.758),(2.811,-9.786,-8.953),(3.214,-9.938,-9.252),(3.595,-10.033,-9.537),(3.941,-10.155,-9.733)):
        q.rod(f(x,z),f(y,z),.029,F,10)
    q.rod(f(-9.61,2.421),f(-10.172,4.091),.03,F)
    q.rod(f(-8.757,2.394),f(-9.847,4.072),.028,F)

def build(parent):
    palette()
    q=Surface();cockpit(q)
    for s in (-1,1):side_panel(q,parent,s)
    q.finish('ZSkin_Flightdeck_and_cabin',parent)
    q=Surface();afterbody(q);q.finish('ZSkin_Aft_fuselage_and_tail',parent)
    q=Surface();landinggear(q);q.finish('ZFrame_LandingGear',parent)
    q=Surface();structure(q);q.finish('ZFrame_Bulkheads_and_longerons',parent)
    return parent
