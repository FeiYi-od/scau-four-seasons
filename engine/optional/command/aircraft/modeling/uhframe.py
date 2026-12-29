# SPDX-License-Identifier: GPL-3.0-only
"""UH-1H cutaway structure. Aft drive layout from TM 55-1520-210-10.
Visual approximation of section frames and routing. All coordinates in metres.
"""
from math import sin,cos,tau,pi
from mathutils import Vector as V
from huey import Surface, palette, span, X,Y,Z,ry,rz
from forge import custom
F='frame';H='spar';S='steel';D='gun';C='case';P='pipe';K='tire';B='bolt';A='yellow'

def flange(q,x,z,r,w=.036,thickness=.032,ratio=1.,material=F):
    """Four annular faces, leaving an open centre for the pitch control runs."""
    def row(d,e):
        return [(x+d,(r-e)*cos(i*tau/32),z+ratio*(r-e)*sin(i*tau/32)) for i in range(33)]
    a,b,c,d=row(-w*.5,0),row(w*.5,0),row(w*.5,thickness),row(-w*.5,thickness)
    q.patch([a,b],material)
    q.patch([b,c],material,False)
    q.patch([c,d],H)
    q.patch([d,a],material,False)

def drive(q):
    # The six sections terminate at four bearing hangers plus the
    # intermediate and tail rotor gearboxes. Routed below the engine deck.
    loc=[(-.21,0,2.552),(-3.626,0,1.836),(-4.649,0,1.88),(-5.658,0,1.924),(-6.674,0,1.968),(-7.59,0,2.008),(-8.743,0,3.17)]
    q.cyl(-.214,0,2.511,.143,.1,C,18,Y)
    q.cyl(-.244,0,2.541,.12,.082,D,14,X)
    for i,(p,v) in enumerate(zip(loc,loc[1:])):
        p=V(p);v=V(v);n=(v-p).normalized()
        q.rod(p,v,.035 if i<5 else .031,P,16)
        for end,t in ((p,n),(v,-n)):
            for u,r,w,m in [(.061,.042,.044,S),(.083,.047,.016,B),(.103,.041,.024,D),(.127,.038,.023,S)]:
                q.cyl(*(end+t*u),w,r,m,14,t)
            q.cyl(*(end+t*.187),.022,.036,A,12,t)
        if i in (0,5):
            for k in (.31,.68):
                q.cyl(*p.lerp(v,k),.019,.036,D,12,n)
        if i<4:
            q.cyl(*v,.093,.056,D,18,X)
            q.cyl(*v,.049,.062,H,20,X)
            q.cyl(*v,.038,.063,B,20,X)
            q.box(v.x,0,v.z-.062,.076,.138,.04,H,.008)
            q.box(v.x,0,v.z-.091,.094,.169,.019,F,.005)
            for s in (-1,1):
                q.bolt((v.x,s*.063,v.z-.081),r=.008,m=S)
    for i,(x,y,z) in enumerate((loc[-2],loc[-1])):
        r=.102 if i else .092
        q.cyl(x,y,z,.117,r,C,24,Y)
        for s in (-1,1):
            q.cyl(x,s*.057,z,.02,r*1.057,S,24,Y)
            q.cyl(x,s*.071,z,.019,r*.866,D,22,Y)
            q.cyl(x,s*.081,z,.015,r*.61,C,18,Y)
            for k in range(8):
                a=k*tau/8
                q.cyl(x+r*.945*cos(a),s*.072,z+r*.945*sin(a),.013,.009,B,6,Y)
        q.cyl(x,0,z+r,.022,.017,A,8)
    q.cyl(-8.743,.169,3.17,.174,.048,S,18,Y)
    q.cyl(-8.743,.242,3.17,.059,.061,D,16,Y)
    q.cyl(-8.743,.324,3.17,.178,.032,P,12,Y)
    q.cyl(-8.743,.378,3.17,.034,.041,B,10,Y)

def boom(q):
    def dim(x):
        t=(x+8.235)/4.828
        return .174+.359*t,1.976-.568*t
    def point(x,a,ofs=.041):
        r,z=dim(x)
        return (x,(r-ofs)*cos(a),z+(r-ofs)*sin(a))
    frames=[-8.082,-7.618,-7.153,-6.674,-6.171,-5.658,-5.161,-4.649,-4.105,-3.626]
    for i,x in enumerate(frames):
        r,z=dim(x)
        flange(q,x,z,r-.032,.041 if i%2 else .025,.026)
        flange(q,x+.017,z,r-.035,.009,.032,material=H)
        if i in (3,5,7,9):
            high=z+r-.2
            q.box(x,0,high,.053,((r-.044)**2-(high-z)**2)**.5*2,.028,H,.004)
            q.box(x,0,high+.007,.043,.178,.038,F,.006)
        for j in range(8):
            t=(j+.5)*tau/8
            q.cyl(*point(x+.024,t,.048),.014,.0065,S,6,X)
    for j in range(8):
        t=(j+.5)*tau/8
        q.rod(point(frames[0],t),point(frames[-1],t),.013,H,8)
    for s in (-1,1):
        # Control runs to the stabilizer and tail pitch mechanism.
        q.tube([(-2.136,s*.171,1.124),(-3.51,s*.113,1.301),(-5.663,s*.087,1.609),(-6.681,s*.069,1.773),(-7.812,s*.042,1.955),(-8.34,s*.034,2.577),(-8.727,s*.059,3.146)],.009,'copper',8)
        q.rod((-7.887,s*.049,1.943),(-8.593,s*.04,3.122),.017,H)
        q.rod((-8.421,s*.027,1.958),(-8.815,s*.019,3.158),.017,F)
    q.cyl(-6.671,0,1.822,.651,.032,D,14,Y)
    q.cyl(-6.671,0,1.822,.415,.044,S,12,Y)
    for z,a,b in [(2.092,-8.386,-7.764),(2.215,-8.524,-7.702),(2.507,-8.65,-7.889),(2.801,-8.735,-8.071),(3.141,-8.83,-8.369)]:
        q.box((a+b)/2,0,z,b-a,.048,.032,H,.005)
        for x in span(a+.056,b-.052,4):q.cyl(x,0,z,.054,.008,S,8,Y)
    q.rod((-8.432,0,2.085),(-8.826,0,3.263),.024,F)
    q.rod((-8.432,0,2.085),(-8.076,0,1.968),.024,F)
    q.rod((-8.432,0,2.085),(-8.112,0,2.092),.021,H)
    q.rod((-7.657,0,2.045),(-8.411,0,3.251),.023,F)

def floor(q):
    # Longitudinal fuselage keels and cross members inside the fuel cell bay.
    for s in (-1,1):
        for y,z,h in ((.252,.591,.287),(.684,.589,.262),(.948,.64,.152)):
            q.box(.449,s*y,z,3.976,.026,h,H,.006)
            for d in (-1,1):q.box(.449,s*y,z+d*(h-.02)/2,4.002,.057,.023,F,.004)
        for x in (-1.323,1.482):
            q.box(x,s*.74,.549,.203,.336,.074,C,.013)
            for a in (-.073,.073):
                for b in (-.107,.107):
                    q.bolt((x+a,s*.74+b,.587),r=.013,m=S)
        q.rod((-1.45,s*1.044,.657),(2.392,s*1.044,.657),.018,'copper',8)
        q.rod((-1.45,s*1.006,.599),(2.392,s*1.006,.599),.012,S)
    xs=[-1.462,-1.32,-.787,-.21,.378,.964,1.482,1.99,2.414]
    for x in xs:
        q.box(x,0,.675,.032,2.122,.088,H,.005)
        for z in (.633,.722):q.box(x,0,z,.061,2.141,.015,F,.003)
        for s in (-1,1):
            q.rod((x,s*.681,.481),(x,s*1.021,.65),.019,H,8)
            q.cyl(x,s*1.042,.657,.063,.029,C,10,X)
    for i,(a,b) in enumerate(zip(xs[1:6],xs[2:7])):
        for s in (-1,1):
            x=(a+b)/2
            q.box(x,s*.472,.586,b-a-.08,.353,.212,'fuelcell',.043)
            for u in (-.117,.117):q.box(x+u,s*.472,.586,.023,.36,.219,B,.007)
            q.cyl(x,s*.472,.699,.01,.059,D,14)
            q.cyl(x,s*.472,.711,.022,.026,S,10)
            if i<3:q.rod((x,s*.482,.711),(x+.11,s*.476,.713),.009,'copper')
    q.box(.035,0,.585,1.935,.409,.22,'fuelcell',.038)

def aft(q):
    # Aft cabin bulkheads, lift deck stringers and rear control linkages.
    xs=[(-3.53,.454,1.428,.44),(-3.055,.623,1.412,.636),(-2.575,.831,1.407,.77),(-2.136,.969,1.399,.843),(-1.653,1.049,1.395,.91)]
    for x,r,z,h in xs:
        flange(q,x,z,r,.046,.056,h/r)
        flange(q,x+.023,z,r,.014,.061,h/r,H)
        q.box(x,0,z,.051,r*1.942,.039,H,.008)
        for s in (-1,1):
            q.rod((x,s*r*.88,z),(x,s*r*.20,z+h*.932),.02,H,8)
            q.rod((x,s*r*.88,z),(x,s*r*.20,z-h*.932),.02,H,8)
    for t in [(k+.5)*tau/8 for k in range(8)]:
        q.tube([(x,(r-.017)*cos(t),z+(h-.017)*sin(t)) for x,r,z,h in xs],.018,H,8)
    for s in (-1,1):
        q.box(-1.876,s*.384,1.009,.425,.603,.522,'fuelcell',.058)
        q.box(-1.876,s*.384,1.371,.432,.561,.178,'case',.019)
        for y in (.188,.583):
            q.box(-1.876,s*y,1.009,.432,.026,.542,B,.01)
        for j in range(6):
            q.box(-1.88,s*.673,1.324+.019*j,.327,.015,.008,K)
        q.tube([(-1.019,s*.469,.711),(-1.692,s*.465,.694),(-1.763,s*.366,.747),(-2.128,s*.342,.894),(-2.258,s*.347,1.449),(-2.245,s*.322,2.087),(-2.062,s*.308,2.375)],.019,D,10)
        q.rod((-1.643,s*.69,.737),(-1.643,s*.62,2.248),.034,H)
        q.rod((-2.101,s*.68,.724),(-1.643,s*.62,2.248),.026,F)
        q.rod((-2.147,s*.528,2.07),(-1.719,s*.58,2.275),.029,H,10)
    q.box(-1.663,0,2.247,.082,1.27,.056,F,.01)
    for s in (-1,1):q.rod((-1.648,s*.688,.743),(-1.371,s*.688,.694),.027,H)

def build(parent):
    palette()
    custom('spar','727747',.26,.55)
    custom('fuelcell','363e39',.09,.75)
    for f,n in [(drive,'TailDrive'),(boom,'Boom'),(floor,'Floor'),(aft,'Aft')]:
        q=Surface();f(q);q.finish('UHFrame_'+n,parent)
    return parent
