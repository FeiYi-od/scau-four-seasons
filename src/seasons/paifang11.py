# SPDX-License-Identifier: GPL-3.0-only
"""Measured eave rhythms and rebuilt lintels for the Wushan ceremonial arch.
Call apply(common) once after wear.apply and gate_finesse.finesse in assembly.
See the construction notes for photographic references and assumptions.
"""
from math import sin,cos,tau,pi,hypot
from random import Random
import bpy
from architecture import Build, palette
from places import shift,section
from gate_finesse import finesse
from wear import apply as weather

A,B,C,E='剁斧花岗石','浮雕石','带锈石','乳白石漆'
T,U,J,H='绿釉筒瓦','绿釉板瓦','老化瓦','压脊瓦'
AXES=(-13.87,-9.77,-4.25,4.25,9.77,13.87)

def roof(m,x,w,sy,z,tier,r):
    """The squared teeth, darker fittings and tile pitches differ on this building."""
    a=(w-.772)*.5
    count=(29,16,14)[tier]
    teeth=(21,11,10)[tier]
    fits=(6,3,2)[tier]
    z=(11.06,9.64,8.27)[tier]
    def pos(s,t=0):
        return z+(2.015,1.60,1.49)[tier]*(.62*t+.38*t*t)+.055*(abs(s/a)*(1-t))**6
    pitch=(a*2-.209)/(count-1)
    m.g('连檐与方椽',.004)
    b=m.box
    # Fascia, set back from the drip. The plain rounded beam below sits behind
    # a band of daylight clearly visible on the south oblique photograph.
    b(x,2.889*sy,z-.133,2*a-.065,.402,.168,E)
    if sy>0:b(x,0,z-.071,2*a-.21,5.478,.157,E)
    for k in range(teeth):
        dx=(2*a-.087)/teeth;u=(k-(teeth-1)*.5)*dx
        b(x+u,2.89*sy,z-.242+r.uniform(-.002,.002),dx*.481,.408,.105,E)
    m.g('檐下深色矩形件',.004)
    for k in range(fits):
        u=(k-(fits-1)*.5)*(2*a-.129)/(fits+1)
        b(x+u,2.78*sy,z-.268,.218,.326,.185,'黑色龙骨')
        b(x+u,2.798*sy,z-.396,.226,.298,.098,'瓦底阴影')
        b(x+u,2.933*sy,z-.413,.241,.041,.051,'黑色龙骨')
        for d in (-.097,.097):
            m.rod((x+u+d,sy*2.952,z-.401),(x+u+d,sy*2.964,z-.401),.007,'不锈钢',6)
    for d in (-1,1):
        b(x+d*(a-.034),2.58*sy,z-.257,.133,.955,.472,E)
    m.g('青瓦 · 筒瓦与瓦当')
    for k in range(count):
        s=(k-(count-1)/2)*pitch
        xo=x+s
        rad=.051*r.uniform(.97,1.034)
        q=r.uniform(-.009,.003)
        color=r.choice([T,T,T,U,J,T])
        pts=[]
        for j in range(9):
            for dt,scale in [(0,1.06),(.047,1.06),(.075,.975),(.999,.942)]:
                f=(j+dt)/9
                pts.append([(xo+rad*scale*cos(i*pi/8),sy*(3.099*(1-f)+.049*(1-f)+q),pos(s,f)+.021+rad*scale*sin(i*pi/8)) for i in range(9)])
        m.skin(pts,color,True,rev=sy<0)
        zp=pos(s)+.018
        def P(y): return (xo,(y+q)*sy,zp)
        m.rod(P(3.075),P(3.166),rad*1.046,color,14)
        m.rod(P(3.166),P(3.181),rad*1.054,U,14,rad*.904)
        m.rod(P(3.179),P(3.185),rad*.742,color,12)
        # Raised annulus and glaze embossing. Shape of the internal stamp is approximate.
        for j in range(6):
            an=j*tau/6;xx=xo+rad*.47*cos(an);zz=zp+rad*.47*sin(an)
            m.rod((xx,(3.182+q)*sy,zz),(xx,(3.19+q)*sy,zz),.0067,color,5,.004)
        if k==count-1:continue
        # Concave, overlapping pans. Water is guided out by the ceramic pendant.
        xo+=pitch*.5
        s+=pitch*.5
        n=21
        for j in range(n):
            rows=[]
            for dt,dz in [(-.013,.023),(.022,.026),(.091,.021),(1.006,.001)]:
                f=(j+dt)/n
                rows.append([(xo+l*pitch*.373,sy*(3.099*(1-f)+.04*(1-f)+q),pos(s,f)+dz+.026*l*l) for l in (-1,-.58,-.32,0,.32,.58,1)])
            m.skin(rows,r.choice([U,T,T,U,J]),True,rev=sy>0)
        m.g('青瓦 · 如意滴水')
        width=pitch*.415
        shell=[]
        for y,scale,height in ((3.097,.92,-.004),(3.142,1.,-.0005),(3.159,.959,.001),(3.166,.814,.0),(3.172,.68,.0)):
            lobe=[(-1,.025),(-.51,.006),(0,.002),(.51,.006),(1,.025),(.96,-.011),(.70,-.052),(.40,-.071),(.19,-.083),(0,-.105),(-.19,-.083),(-.4,-.071),(-.7,-.052),(-.96,-.011)]
            loop=[(xo+xx*width*scale,(y+q)*sy,pos(s)+.004+(zz+.035)*scale+height-.035) for xx,zz in lobe]
            shell.append(loop if sy>0 else loop[::-1])
        m.skin(shell,r.choice([T,U,T,J]),False,True,True)
        m.stroke([(xo+u*width*.835,sy*(3.166+q),pos(s)+.002-.080*(1-u*u)**.8) for u in [-1,-.93,-.75,-.45,-.15,0,.15,.45,.75,.93,1]],.0065,T,5)
        m.g('青瓦 · 筒瓦与瓦当')
    Z=z+(2.015,1.60,1.49)[tier]
    m.g('琉璃脊 · 边线与分段',.0034)
    n=round(2*a/.352)
    for k in range(n):
        dx=2*a/n;xx=x+(k-(n-1)*.5)*dx
        b(xx,.132*sy,Z+.121,dx-.003,.084,.191,U)
        b(xx,.138*sy,Z+.024,dx-.003,.136,.063,H)
        b(xx,.138*sy,Z+.224,dx-.003,.121,.042,T)
        # Joined relief band along both ridges, at its observed scale.
        m.g('琉璃脊 · 花带')
        for dy in (-1,1):
            m.stroke([(xx+dx*(.5-j/12),.178*sy,Z+.123+.036*sin(dy*pi+j*pi/6)*dy) for j in range(13)],.014,T,5)
        m.g('琉璃脊 · 边线与分段',.0034)

def spline(points,n=6):
    pts=[points[0]]+points+[points[-1]]
    for i in range(1,len(pts)-2):
        a,b,c,d=pts[i-1:i+3]
        for j in range(n):
            t=j/n
            yield tuple(v+.5*t*((w-u)+t*(2*u-5*v+4*w-z+t*(3*(v-w)+z-u))) for u,v,w,z in zip(a,b,c,d))
    yield points[-1]

def mould(m,points,sx,sy,R=.02,mat=B,steps=4):
    """The carved profile tapers into the slab at both ends. Broad base and round crest."""
    p=list(spline(points,steps));rows=[]
    for i,(x,y,z) in enumerate(p):
        h=p[min(len(p)-1,i+1)];g=p[max(0,i-1)]
        dx=h[0]-g[0];dz=h[2]-g[2];L=max(.00001,hypot(dx,dz))
        width=R*(.16+.84*sin(pi*i/(len(p)-1))**.52)
        rows.append([(x-dz/L*width*l,y+sy*width*q,z+dx/L*width*l) for l,q in [(-1.15,-.16),(-.84,.45),(-.36,.74),(.07,.79),(.61,.61),(1.16,-.16)]])
    m.skin(rows,mat,True,rev=sy<0)

def bracket(m,x,y,z,sx,sy,sc):
    # Independent coordinates for each side and course.
    def p(u,v,d=.0):return (x+sx*u*sc,y+sy*d,z-v*sc)
    # Exterior silhouette from 2009 head-on and 2011 oblique photographs.
    corner=[(1.795,.557),(1.739,.485),(1.655,.463),(1.581,.487),(1.472,.595),(1.369,.684),(1.287,.693),(1.197,.767),(1.075,.768),(.991,.758),(.937,.814),(.905,.899),(.828,.953),(.745,.973),(.743,1.046),(.708,1.115),(.611,1.145),(.404,1.145)]
    shape=[(-.055,-.012),(2.122,-.012)]+list(spline(corner,3))+[(-.055,1.145)]
    m.g('雀替与卷云纹',.004)
    m.panel([(p(u,v)[0],p(u,v)[2]) for u,v in shape],y,.804,A)
    m.g('雀替 · 浅浮雕边框')
    def cut(line,w,dep=.403,mat=B):
        mould(m,[p(a,b,dep) for a,b in line],sx,sy,w*sc,mat)
    # Border follows the stepped reveal, with the innermost quarter round turning into the fret.
    m.stroke([p(u,v,.402) for u,v in [(0,.027),(2.054,.027),(1.795,.49),(1.738,.433),(1.636,.415),(1.546,.452),(1.404,.601),(1.306,.639),(1.198,.706),(1.037,.699),(.97,.699),(.884,.812),(.829,.87),(.751,.917),(.724,.935),(.71,1.023),(.655,1.078),(.03,1.08),(.03,.03)]],.022*sc,B,6)
    m.stroke([p(u,v,.402) for u,v in [(.51,.99),(.48,.823),(.724,.813),(.721,.98),(.523,.984),(.518,.851),(.682,.853),(.682,.944),(.568,.944),(.568,.902),(.648,.896)]],.021*sc,B,6)
    m.g('雀替 · 瑞兽与流云')
    # Curled central form, stylised plumage and small surrounding clouds.
    strokes=[
        ( .041,[(.55,.487),(.435,.416),(.442,.275),(.557,.186),(.762,.154),(.906,.229),(.923,.408),(.857,.547),(.676,.602),(.539,.567),(.46,.522)]),
        ( .026,[(.542,.381),(.613,.424),(.695,.43),(.786,.382),(.76,.301),(.654,.276),(.56,.3),(.527,.348)]),
        ( .024,[(.497,.372),(.544,.476),(.676,.462),(.775,.53),(.856,.516),(.934,.564),(1.058,.607),(1.012,.527),(.99,.432)]),
        ( .017,[(.768,.529),(.814,.448),(.852,.351),(.858,.222),(.782,.188)]),
        ( .03,[(.23,.117),(.329,.183),(.495,.104),(.771,.105),(.954,.191),(1.062,.317),(1.156,.379),(1.124,.456),(1.035,.427)]),
        ( .033,[(.322,.161),(.257,.279),(.319,.442),(.474,.526),(.576,.627),(.716,.636),(.861,.584)]),
        ( .028,[(.149,.194),(.222,.165),(.198,.259),(.222,.422),(.312,.511),(.42,.568),(.47,.659),(.58,.688),(.79,.68)]),
        ( .021,[(.149,.243),(.13,.377),(.202,.515),(.388,.62),(.514,.718),(.603,.756)]),
        ( .026,[(.092,.427),(.116,.526),(.201,.591),(.274,.646),(.337,.717),(.409,.761),(.517,.78)]),
        ( .027,[(.098,.697),(.124,.768),(.267,.8),(.357,.869),(.361,.971),(.423,1.01),(.421,.889),(.389,.817),(.294,.752),(.182,.737)]),
        ( .023,[(1.022,.108),(1.09,.17),(1.117,.271),(1.213,.294),(1.278,.323),(1.343,.437),(1.248,.486),(1.138,.573),(1.063,.536)]),
        ( .019,[(1.122,.1),(1.177,.238),(1.264,.247),(1.388,.304),(1.469,.389),(1.503,.357),(1.44,.293)]),
        ( .023,[(1.344,.102),(1.423,.148),(1.47,.224),(1.603,.313),(1.7,.317),(1.732,.244),(1.639,.207),(1.596,.25)]),
        ( .019,[(1.834,.177),(1.78,.145),(1.598,.14),(1.508,.184),(1.59,.243)]),
        ( .017,[(.233,.094),(.148,.081),(.111,.127),(.174,.159),(.227,.136)]),
        ( .017,[(.522,.238),(.431,.266),(.386,.25),(.407,.217),(.454,.212)])]
    for w,l in strokes:cut(l,w)
    for j in range(6):
        t=j*.46-1.53
        cut([(.693+.042*cos(t),.349+.038*sin(t)),(.698+.106*cos(t-.2),.34+.095*sin(t-.2)),(.69+.128*cos(t-.29),.33+.102*sin(t-.29))],.012,.418)
    for a,b,r in [(.171,.658,.059),(.262,.695,.042),(.391,.707,.052),(.726,.27,.067),(1.202,.407,.062),(1.3,.159,.062),(1.851,.145,.045),(.17,.908,.081)]:
        cut([(a+r*(1-.027*j)*cos(.453*j),b+r*.84*(1-.027*j)*sin(.453*j)) for j in range(22)],.019,.402)

def lintels(m,x,w,sy,z,k,r):
    y=2.15*sy
    m.g('梁与额枋 · 分段',.005)
    b=m.box
    # Beam thickness and daylight strip. Outer soffit starts beyond the forward
    # course. Keep the roof carried by the pillars, not by a fictitious broad slab.
    top=z-.665
    b(x,y,top-.299,w-.24,.976,.598,A)
    b(x,y,top-.569,w-.27,1.006,.066,B)
    if not k:
        bottom=z-3.12
        b(x,y,9.469,w-.39,.794,1.177,A)
        # Dressed stone frame over the flush slab. South sign has a scalloped
        # reveal, the north side is plain and unlettered.
        if sy<0:
            rr=.103
            pts=[]
            for sx,sz,ang in [(1,1,pi),(-1,1,1.5*pi),(-1,-1,0),(1,-1,.5*pi)]:
                # traversing the four internal corners
                for a in range(9):
                    th=ang+(8-a)*pi/16
                    pts.append((sx*3.172+rr*cos(th),9.47+sz*.551+rr*sin(th)))
            m.panel(pts,-2.556,.034,A)
        else:b(0,y+.407,9.47,w-.98,.031,1.16,A)
        for d in (-1,1):
            b(3.475*d,y+sy*.409,9.47,.596,.044,1.17,A)
        # Panel joints in the weathered lintel are very subtle except for the
        # brown stain where water concentrates below each vertical seam.
        n=7
        span=7.49
        for j in range(n):
            xx=x+(j-(n-1)/2)*(span/n)
            b(xx,y,bottom+.391,span/n-.002,.954+r.uniform(-.009,.008),.784,A)
    else:
        bottom=z-2.366
        b(x,y,bottom+.29,w-.306,.913,.578,A)
        for j in (-1,0,1):
            xx=x+j*(w-.1)*.246;ww=.379 if j else .813
            # Freestanding supports with a carved face, not a solid opaque bar.
            b(xx,y,z-1.52,ww,.762,.527,A)
            b(xx,y+sy*.382,z-1.512,ww-.072,.022,.454,B)
            for n in range(2 if j else 5):
                xc=xx+(n-(.5 if j else 2))*.129
                points=[(xc+.103*cos(.363*l)*(1-l*.043),y+sy*.393,z-1.510+.139*sin(.363*l)*(1-l*.043)) for l in range(22)]
                mould(m,points,1,sy,.025,A)
    for side in (-1,1):
        xx=x+side*(w*.5-(.549 if not k else .51))
        bracket(m,xx,y,bottom,-side,sy,(1.,.641,.575)[k])

def capital(m,x,sy,h,w):
    # Twisted lobes are visible even on the wide shot. The flame-shaped shaft
    # ornaments alternate long and short, rather than repeating a sawtooth.
    y=sy*2.15
    q=w/1.12
    m.g('柱冠 · 束腰与覆莲',.005)
    for dz,span,t in [(-2.35,1.222,.065),(-2.301,1.305,.06),(-1.53,1.346,.058),(-1.466,1.31,.064),(-1.408,1.256,.053),(-1.34,1.196,.107)]:
        m.box(x,y,h+dz*q,span*q,span*q,t*q,B)
    m.box(x,y,h-1.918*q,1.248*q,1.248*q,.747*q,A)
    m.g('柱冠 · 长短莲瓣')
    for c,d in [(1,0),(0,1),(-1,0),(0,-1)]:
        def point(u,v,z):return(x+q*(c*u+d*v),y+q*(-d*u+c*v),h+z*q)
        for l in range(9):
            u=(l-4)*.141
            dz=.124*(l%2)
            path=[]
            for j in range(33):
                f=j/32
                path.append(point(u+.014*cos(f*12+l*.4)+.029*sin(f*7.4+l*.62),.623,-2.284+(.67-dz)*f))
            m.stroke(path,.029*q,B,6)
            m.stroke([point(u+a,.641,b) for a,b in [(-.068,-2.206),(-.058,-2.245),(.003,-2.283),(.045,-2.248),(.077,-2.204)]],.018*q,B,6)
            m.stroke([point(u+a,.619,b) for a,b in [(-.046,-2.197),(-.034,-1.89),(-.037,-1.72-dz),(-.018,-1.657-dz),(.012,-1.632-dz),(.045,-1.688-dz),(.039,-2.032),(.047,-2.19)]],.017*q,B,6)
            if l%2==0:
                m.stroke([point(u+a,.6,b) for a,b in [(-.079,-1.32),(-.064,-1.396),(.05,-1.392),(.086,-1.32)]],.013*q,B,5)
    m.g('柱冠 · 旋瓣望顶')
    for l in range(27):
        u=tau*l/27
        m.rod((x+.426*cos(u)*q,y+.426*sin(u)*q,h-1.27*q),(x+.467*cos(u)*q,y+.467*sin(u)*q,h-1.27*q),.021*q,B,6)
    rows=[]
    profile=[(-1.342,.442),(-1.29,.461),(-1.246,.46),(-1.196,.453),(-1.112,.507),(-.944,.544),(-.801,.541),(-.623,.484),(-.497,.371),(-.31,.263),(-.172,.229),(-.098,.188),(-.047,.124),(-.01,.041),(0,.001)]
    for dz,rad in profile:
        sweep=.247*sin((dz+1.16)*4.68)+.165*dz
        row=[]
        for j in range(96):
            a=tau*j/96
            wool=min(1,max(0,(dz+1.24)*8))
            r=rad*q*(1-.11*(.5+.5*cos(a*6))**9*wool)
            row.append((x+r*cos(a+sweep),y+r*sin(a+sweep),h+q*dz))
        rows.append(row)
    m.skin(rows,B,True,True,True)
    m.rod((x,y,h-.04),(x,y,h+.199),.008,'不锈钢',6)

def wing(m,x,sy,z,w):
    y=sy*2.15;sx=1 if x>0 else -1
    m.g('柱端 · 云板',.006)
    edge=[(.48,-2.61),(.82,-2.556),(1.08,-2.426),(1.31,-2.386),(1.595,-2.178),(1.686,-2.188),(1.728,-2.376),(1.595,-2.689),(1.423,-2.903),(1.16,-3.078),(.824,-3.308),(.815,-3.727)]
    m.panel([(x+sx*u,z+v) for u,v in list(spline(edge,4))+[(.46,-3.73)]],y,.244,A)
    m.g('柱端 · 云气')
    for side in (-1,1):
        def strip(line,width=.022):
            mould(m,[(x+sx*u,y+side*.123,z-v) for u,v in line],sx,side,width,B)
        for k in range(3):
            strip([(1.631+.024*k,2.207),(1.546+.037*k,2.357+k*.034),(1.381+.045*k,2.451+.04*k),(1.195+.071*k,2.532+.044*k)])
            strip([(.583,3.18-.09*k),(.727,3.195-.071*k),(.88,3.125-.054*k),(.979,2.98-.041*k)])
        for u,v,rad in [(.78,2.834,.186),(1.105,2.718,.171),(1.376,2.659,.111),(1.06,2.949,.087),(.641,3.019,.071)]:
            strip([(u+rad*(1-j*.041)*cos(.479*j),v+rad*.821*(1-j*.041)*sin(.479*j)) for j in range(22)],.018)
    # Shallow stone mask at the beam end, without attributing a species.
    m.g('柱端 · 兽面')
    y+=sy*w*.5
    z-=3.098
    def lobe(a,b,c,wx,wy,wz):
        rings=[]
        for l in range(10):
            t=pi*(l+.008)/9.016
            rings.append([(x+a+wx*sin(t)*cos(tau*k/14),y+sy*b+wy*sin(t)*sin(tau*k/14),z+c-wz*cos(t)) for k in range(14)])
        m.skin(rings,B,True,True,True)
    lobe(0,.028,0,.181,.116,.192)
    lobe(0,.083,-.107,.083,.089,.164)
    lobe(0,.153,-.027,.074,.071,.065)
    lobe(0,.129,-.164,.063,.046,.091)
    for f in (-1,1):
        lobe(f*.133,.055,.071,.049,.066,.082)
        lobe(f*.087,.121,.031,.041,.038,.038)
        lobe(f*.055,.151,-.062,.057,.043,.052)
        for i in range(2):
            m.stroke([(x+f*u,y+sy*b,z+c+i*.018) for u,b,c in [(0,.149,.048),(.058,.149,.085),(.121,.127,.076),(.14,.105,.018)]],.016,B,6)
        m.stroke([(x+f*u,y+sy*b,z+c) for u,b,c in [(.099,.146,-.045),(.138,.094,-.069),(.083,.097,-.146),(.049,.105,-.218)]],.016,B,6)
        m.stroke([(x+f*u,y+sy*b,z+c) for u,b,c in [(.013,.137,.081),(.041,.117,.139),(.046,.062,.216)]],.019,B,6)

def letters(ob):
    # Preserve every contour of each of the six original glyphs. The historical
    # plaque has generous tracking, not uniformly stretched strokes.
    centers=(-1.94,-1.115,-.375,.42,1.225,1.994)
    targets=(-2.453,-1.501,-.515,.505,1.504,2.49)
    for v in ob.data.vertices:
        x,y,z=v.co
        i=sum(x>edge for edge in (-1.49,-.734,0,.85,1.61))
        v.co.x=targets[i]+(x-centers[i])*.958
        v.co.z=9.47+(z-9.47)*.958
        v.co.y=-2.572+(.79*(y+2.172))
    ob.data.update()

def apply(common):
    live={o.name.partition('｜')[2]:o for o in common.all_objects if o.name.startswith('牌坊门｜')}
    ob=live['华南农业大学 金漆题字']
    if ob.get('重排题额'):return
    m=Build('牌坊门')
    r=Random(338933)
    for i,(a,b) in enumerate(zip(AXES,AXES[1:])):
        x,w=(a+b)*.5,b-a
        k=abs(i-2);z=(11.22,9.705,8.37)[k]
        for sy in (-1,1):
            roof(m,x,w,sy,z,k,r)
            lintels(m,x,w,sy,z,k,r)
    for x,h,w in zip(AXES,(11.54,12.86,15,15,12.86,11.54),(.993,1.047,1.123,1.123,1.047,.993)):
        for sy in (-1,1):
            wing(m,x,sy,h,w)
            capital(m,x,sy,h,w)
    replaced=('柱冠莲瓣与望顶','云板与梁端','筒瓦与瓦当','椽头与连檐','方椽','雀替与卷云纹','梁与额枋')
    assert all(label in live for label in replaced)
    removed=[live[n] for n in replaced]
    for old in removed:bpy.data.objects.remove(old,do_unlink=True)
    new=section('茶山 · 额板与雀替复校',ob.users_collection[0])
    parts=m.finish()
    shift(parts,new,ob.location)
    finesse(new);weather(new)
    letters(ob)
    ob['重排题额']=True
    print('PAIFANG11',len(parts),sum(len(p.data.polygons) for p in parts),flush=True)
