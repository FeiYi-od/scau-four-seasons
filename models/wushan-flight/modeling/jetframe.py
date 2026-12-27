# SPDX-License-Identifier: GPL-3.0-only
"""Extra F-16C display internals. These are schematic cutaway details, not system drawings.
Authoring axes and the fuselage contour are shared with the outer loft.
"""
from math import cos,sin,pi,tau
from mathutils import Vector as V
from forge import node
import falcon as f
from falcon import Parts, zinc, wall, gear, brass, blade, ti, mid, gun, ink, seal, pale

def inset(x,t,s,offset=.048):
    p=V(f.skin(x,t,s))
    y,b,z,h,k,c=f.lerp(f.samples,x)
    v=V((0,p.y,p.z-(b+c)*.5))
    return p-v.normalized()*offset

def rib(B,x,s,t0,t1,width,web):
    # Open C-section frame with the short leg facing forward.
    n=max(7,int((t1-t0)*9))
    steps=f.ranged(t0,t1,n)
    def lip(gap,dx):
        return [inset(x,t,s,gap)+V((dx,0,0)) for t in steps]
    rings=[lip(.031,-width*.5),lip(.031,width*.5),lip(.04,width*.5),lip(.04,-width*.16),
           lip(.031+web,-width*.16),lip(.031+web,width*.36),lip(.04+web,width*.36),
           lip(.04+web,-width*.5),lip(.031,-width*.5)]
    f.patch(B,rings,zinc,False,s<0)
    for j in range(1,n,4):
        p=inset(x,steps[j],s,.035+web*.5)
        B.tx(*p,width*.92,.006,'steel',7)

def fuselage(root):
    B=Parts(); A=Parts()
    xs=[-3.316,-2.966,-2.645,-2.281,-1.951,-1.686,-1.33,-.982,-.585,-.214,
        .125,.485,.781,1.044,1.343,1.478,1.882,2.261,2.641,3.036,3.427,3.761,
        4.234,4.575,4.893,5.219,5.553,5.94,6.252,6.508]
    for s in (-1,1):
        for x in xs:
            upper=1.48 if 3.31<x<4.22 else 1.153 if 1.5<x<4.22 else 0
            lower=2.136 if -1.78<x<.06 else 2.451 if .06<x<1.5 else 2.535 if 1.5<x<4.22 else 3
            w=.038 if x<1.48 else .021
            web=.045 if x<1.4 else .009 if x<4.1 else .021
            rib(B,x,s,upper,lower,w,web)
        # Stringers along upper spine and lower longerons near the main gear.
        for start,end,t,r in [(-6.051,1.471,.353,.015),(-6.05,1.47,.838,.012),
                              (-3.36,1.448,1.401,.016),(-3.342,1.471,1.795,.013),
                              (-6.021,-1.962,2.415,.014),(-6.004,-1.851,2.756,.013),
                              (-3.332,4.769,2.064,.012),(-3.313,-1.785,2.285,.014),
                              (1.512,4.156,1.51,.009),(1.513,4.153,1.828,.01),
                              (4.244,6.475,.696,.009),(4.223,6.462,1.613,.011),
                              (4.21,6.469,2.408,.011),(4.21,6.464,2.823,.01)]:
            pts=[inset(x,t,s,.045) for x in f.ranged(start,end,24)]
            B.path(pts,r,'frame',7)
        for a,b in zip(xs[:14],xs[1:15]):
            if a<-.1:
                B.beam(inset(a,1.33,s,.086),inset(b,1.93,s,.092),.025,.025,zinc)
        # Wing carry-through fittings and load paths under the spine.
        for x in (-2.646,-1.95,-.98,-.213,.455):
            y=f.lerp(f.samples,x)[0]
            p=inset(x,1.856,s,.08)
            B.box(x,p.y,2.083,.091,.135,.148,zinc,.016)
            B.ty(x,p.y,2.088,.131,.039,blade,12)
            B.ty(x,p.y+s*.059,2.088,.021,.024,'steel',8)
            B.beam((x,s*(y-.136),2.108),(x,s*.204,2.542),.036,.042,zinc)
        # Long hydraulic/electrical runs with individual clamps.
        for j,t in enumerate((1.498,1.553,1.608,1.669)):
            pts=[inset(x,t,s,.108) for x in f.ranged(-3.263,1.385,36)]
            A.path(pts,.0085 if j%2 else .011,[brass,'steel',seal,'blue'][j],7)
            for k in range(2,36,5):
                A.rod(pts[k],pts[k].lerp(pts[k+1],.21),.015,blade,8)
        for j in (-1,1):
            A.path([inset(x,2.385+j*.045,s,.036) for x in f.ranged(1.538,3.92,24)],.006,
                   'steel' if j>0 else brass,7)
    for s in (-1,1):
        B.path([inset(x,2.411,s,.06) for x in f.ranged(.125,1.478,13)],.017,zinc,8)
    for x in (-3.288,-2.642,-1.957,-1.313,-.571,.124,.781,1.361):
        y=abs(inset(x,1.311,1,.093).y)
        B.box(x,0,2.507,.051,2*y,.053,zinc,.006)
        B.box(x,0,2.534,.079,2*y,.013,'frame',.004)
        for s in (-1,1):B.tz(x,s*(y-.057),2.55,.023,.016,blade,6)
    # Removable aft engine rings are complemented by the lower cradle.
    for s in (-1,1):
        for x in (-5.731,-5.067,-4.352,-3.669):
            rib(B,x,s,2.009,3,.039,.035)
    B.finish('JetFrame_Ring frames and stringers',root)
    A.finish('JetFrame_Control runs',root)

def forward(root):
    B=Parts(); R=Parts()
    # Avionics tray between the forward pressure bulkhead and the radome joint.
    B.box(4.761,0,1.94,.977,.691,.043,zinc,.027)
    B.box(4.752,0,1.969,.981,.638,.019,wall,.023)
    for s in (-1,1):
        B.box(4.741,.322*s,1.978,.961,.025,.111,zinc,.007)
        B.tx(4.727,.331*s,1.88,.898,.018,'steel')
        for i in range(4):
            x=4.343+i*.224
            z=2.144-.018*i
            B.box(x,s*.172,z,.185,.284,.313-.035*i,blade if i%2 else seal,.012)
            B.box(x,s*.318,z,.18,.023,.282-.035*i,gun,.009)
            B.box(x,s*.334,z+.047,.133,.007,.054,gear,.004)
            for j in range(3):
                B.box(x,s*.339,z+.031+j*.013,.108-.014*j,.009,.004,ink)
            for j in range(5):
                B.box(x-.065+j*.032,s*.341,z-.051,.011,.016,.066,seal)
            for j in (-1,1):
                B.ty(x+j*.063,s*.337,z+.093,.013,.008,'steel',7)
            for n in range(3):
                B.box(x-.048+n*.049,s*.169,z+.164-.0175*i,.026,.246,.013,ti,.005)
        for i in range(3):
            y=(.145+i*.044)*s
            B.path([(4.283,y,2.236),(4.325,y,2.329),(4.678,y,2.315),(5.024,y,2.263),
                    (5.134,y,2.185),(5.171,y,2.055)],.008,[brass,'blue',seal][i],7)
        B.path([(4.277,.239*s,1.873),(4.821,.234*s,1.853),(5.159,.213*s,1.868),
                (5.318,.174*s,1.928),(5.442,.134*s,2.004)],.015,brass,8)
    # A stylised survey instrument under the removable nose, intentionally schematic.
    z=2.024
    for x,r,h,c in [(5.217,.321,.043,zinc),(5.245,.298,.023,blade),
                    (5.308,.187,.123,ti),(5.389,.148,.049,seal),(5.461,.119,.113,brass),
                    (5.532,.199,.026,blade),(5.563,.261,.027,zinc),(5.587,.273,.027,ti),
                    (5.608,.252,.018,brass),(5.622,.235,.012,seal)]:
        R.tx(x,0,z,h,r,c,40)
    for i in range(18):
        a=tau*i/18
        R.tx(5.263,.273*cos(a),z+.273*sin(a),.033,.012,'steel',6)
        R.tx(5.606,.261*cos(a),z+.261*sin(a),.019,.0075,gear,6)
        if i%3==0:
            R.rod((5.26,.255*cos(a),z+.255*sin(a)),(5.53,.185*cos(a),z+.185*sin(a)),.014,blade,8)
    for i in range(-6,7):
        for j in range(-6,7):
            if i*i+j*j>=42:continue
            R.box(5.634,i*.035,z+j*.035,.009,.031,.031,brass if (i+j)%4 else ti,.003)
    R.tx(6.22,0,1.956,.732,.031,blade,16)
    for x,r in [(5.887,.155),(6.198,.117),(6.517,.074)]:
        R.tx(x,0,1.956,.024,r,zinc,24)
        R.tx(x+.019,0,1.956,.021,r*.66,'steel',20)
        for s in (-1,1):
            R.ty(x,.09*s,1.956,.201 if x<6.38 else .107,.01,zinc,8)
    R.rod((6.53,0,1.956),(6.869,0,1.89),.017,'steel',12,.01)
    B.finish('JetFrame_Avionics rack',root)
    R.finish('JetFrame_Nose equipment',root)


def tunnel(root):
    B=Parts()
    # The forward section rises over the nose well. The aft section passes between the main bays.
    keys=[(-3.381,.557,1.95,.555),(-3.132,.554,1.95,.548),(-2.76,.552,1.956,.522),
          (-2.29,.477,1.991,.401),(-1.99,.254,2.034,.293),(-1.904,.225,2.051,.271),(-1.481,.228,2.057,.275),
          (-1.092,.299,2.038,.251),(-.628,.329,2.016,.216),(-.07,.395,1.942,.248),
          (.304,.45,1.864,.281),(.608,.506,1.741,.268),(.96,.514,1.56,.191),
          (1.282,.512,1.552,.158),(1.623,.519,1.509,.211),(1.988,.524,1.458,.226),
          (2.339,.533,1.406,.216),(2.634,.534,1.39,.21),(2.72,.535,1.383,.204)]
    def contour(x,w,z,h):
        pts=[]
        for j in range(40):
            a=j*tau/40; y=w*cos(a); q=z+h*sin(a)
            under=max(0,min(1,(x-.99)/.39,(2.72-x)/.083))
            fair=max(0,min(1,(.317-abs(y))/.19))
            q+=max(0,1.675+.105*max(0,min(1,(x-2.03)/.22))+.005*sin(a)-q)*fair*under
            pts.append((x,y,q))
        return pts
    B.loft([contour(*p) for p in f.spline(keys,3)],mid,False,True)
    for x,w,z,h in keys:
        pts=contour(x,w,z,h)
        B.path(pts+[pts[0]],.004 if x>2.2 else .014,blade if x<0 else 'steel',8)
        for s in (-1,1):
            B.box(x,w*s,z,.075,.039,.071,tape_color,.006)
            B.ty(x,(w+.019)*s,z,.019,.012,blade,6)
    for s in (-1,1):
        for i in (-1,1):
            B.path([(x,(w+.011)*s,z+i*h*.154) for x,w,z,h in f.spline(keys,3)],.008,'steel' if i<0 else brass,7)
    B.finish('JetFrame_S-inlet and support collars',root)

def center(root):
    B=Parts()
    for s in (-1,1):
        for i,(x,w) in enumerate([(-2.438,.62),(-1.752,.571),(-1.106,.541),(-.451,.512),(.169,.49),(.756,.412)]):
            y=(.58 if i<5 else .524)*s
            z=2.236 if i<5 else 2.188
            B.box(x,y,z,w,.267,.31,seal if i%2 else blade,.067)
            B.box(x,y,z+.16,w-.124,.204,.022,ti,.038)
            B.tz(x,y,z+.179,.028,.069,'steel',16)
            B.tz(x,y,z+.201,.021,.042,brass,10)
            for j in (-1,1):
                a=x+j*(w*.5-.108)
                B.path([(a,y-.101,2.019),(a,y-.141,z-.147),(a,y-.141,z+.112),
                        (a,y-.092,z+.169),(a,y+.094,z+.169),(a,y+.141,z+.115),
                        (a,y+.141,z-.127),(a,y+.101,2.016)],.013,'frame',7)
            B.ty(x,y+s*.148,z,.032,.049,'steel',10)
        for j in range(3):
            y=s*(.223+.054*j)
            B.tx(-.527,y,2.594,3.446,.012,[brass,blade,'steel'][j],9)
        for i in range(5):
            x=-2.03+i*.671
            B.box(x,s*.281,2.589,.041,.194,.047,zinc,.009)
            B.tz(x,s*.257,2.617,.015,.013,blade,6)
        # Spine access equipment beneath the dorsal skin.
        for i,x in enumerate((-.69,-.34,.017,.378,.747,1.097)):
            B.box(x,s*.099,2.594,.294,.169,.124,blade,.027)
            for j in range(6):
                B.box(x-.113+j*.045,s*.099,2.665,.02,.146,.029,ti,.006)
    B.finish('JetFrame_Dorsal trays and accessory packs',root)

tape_color=f.tape
def build(parent):
    f.colors()
    root=node('JetFrame',parent)
    for fn in (fuselage,forward,tunnel,center):fn(root)
    return root
