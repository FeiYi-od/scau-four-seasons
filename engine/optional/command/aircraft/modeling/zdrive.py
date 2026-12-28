# SPDX-License-Identifier: GPL-3.0-only
"""Original Z-20 roof and drive assembly for the Wushan airfield scene.
All dimensions in metres. The cutaway is a visual interpretation of the mechanism.
"""
from math import sin,cos,tau,pi,radians,sqrt,copysign
from mathutils import Matrix as M, Vector as V
from forge import node,custom
from huey import Surface as S, span,rx,ry,rz,X,Y,Z

P='Z20skin'; D='Z20dark'; L='Z20light'
K='black'; H='steel'; F='frame'; A='amber';W='white'
C='Zcarbon'; G='Zcast'; T='Ztitanium'; N='Zbronze'; B='ZdriveMetal'; J='Zgraphite'
Q='Zceramic';U='ZdriveRed'; VENT='Zrecess'; ZN='Zprimer'
MAST=V((0,0,4.066))
BOX=V((-10,.48,4.027))
cant=radians(-18)
def palette():
    for key,rgb,m,r in [('ODshade','364339',.15,.64),(C,'252B2D',.18,.495),(G,'56615E',.63,.46),(T,'9F9283',.75,.35),
      (N,'A87243',.66,.41),(B,'384344',.61,.43),(J,'3D4244',.25,.38),
      (Q,'DFDFD6',.13,.54),(U,'B4322A',.2,.59),(VENT,'151A1B',.18,.723),(ZN,'868E57',.18,.5)]:
        custom(key,rgb,m,r)

def zrot(t):return V((cos(t),sin(t),0))
def beam(q,a,b,w,h,c):
    d=V(b)-V(a)
    q.box(*((V(a)+V(b))*.5),d.length,w,h,c,0,d.to_track_quat('X','Z').to_matrix())
def ring(q,z,r,n,c,h=.011):
    for j in range(n):q.bolt(zrot(tau*j/n)*r+V((0,0,z)),Z,h,c)
def shaft(q,x,y,p,c,n=32):
    q.loft([[(x+r*cos(j*tau/n),y+r*sin(j*tau/n),z) for j in range(n)] for z,r in p],c,True)
def cyl(q,x,y,z,w,r,c,a=Z,n=18):
    q.cyl(x,y,z,w,r,c,n,a)
def hinge(name,parent,loc,q,mesh):
    ctrl=node(name,parent,loc)
    q.finish(mesh,ctrl,loc)
    return ctrl
def span2(a,b,n):
    return span(a,b,n+1)
def section(q,rows,colors,axis=None):
    # Elliptical airfoil sections with a separate abrasion strip.
    parts=[(0,.067,7),(.067,.79,11),(.79,1,4)]
    for pos,(u,v,num) in enumerate(parts):
        ts=span2(u,v,num)
        if u==0:ts=[v*(k/num)**2 for k in range(num+1)]
        for s in (1,-1):
            bands=[]
            for r,offset,chord,t,z,ang in rows:
                curve=[]
                for a in ts:
                    camber=.023*chord*4*a*(1-a)
                    e=5*t*chord*(.2969*sqrt(a)-.126*a-.3516*a*a+.2843*a**3-.1015*a**4)
                    v=V((r,offset,z))+rx(radians(ang))@V((0,(.432-a)*chord,camber+s*e))
                    curve.append(axis@v if axis else v)
                bands.append(curve)
            for j in range(len(bands)-1):
                c=colors[j]
                if c==C:c=[G,C,J][pos]
                q.patch([bands[j],bands[j+1]],c,True,s<0)
            if pos==2:
                if s==1:upper=[a[-1] for a in bands]
                else:q.patch([upper,[a[-1] for a in bands]],J,False)
            if s==1:ends=[bands[0],bands[-1]]
            else:
                q.patch([ends[0],bands[0]],G,False)
                q.patch([bands[-1],ends[1]],C,False,True)

def mainrotor(root):
    q=S(); p=S()
    # The mast and lower swashplate are fixed to the roof gearbox.
    shaft(q,0,0,[(3.252,.319),(3.426,.32),(3.492,.297),(3.532,.327),
               (3.56,.318),(3.587,.253),(3.645,.208),(3.717,.222)], [G,D,P,B,T,G,B],48)
    for z,r,h,c in [(3.542,.334,.043,D),(3.592,.281,.033,H),(3.638,.29,.05,B),
                    (3.673,.293,.021,H),(3.711,.313,.048,G),(3.741,.321,.016,T)]:
        cyl(q,0,0,z,h,r,c,Z,44)
    ring(q,3.754,.269,16,H,.012)
    for a in (0,2*pi/3,4*pi/3):
        u=zrot(a)
        q.rod(.236*u+V((0,0,3.673)),.511*u+V((0,0,3.586)),.034,H)
        q.rod(.389*u+V((0,0,3.615)),.559*u+V((0,0,3.28)),.041,B)
    q.finish('ZDrive_Mast pedestal and lower swashplate',root)
    ctrl=node('MainRotor',root,MAST)
    shaft(p,0,0,[(-.334,.114),(-.278,.123),(-.243,.137),(-.131,.145),(-.109,.221),
         (-.075,.27),(-.032,.251),(.051,.244),(.083,.263),(.119,.213),(.147,.175),(.238,.127)],
         [T,H,B,G,H,B,G,T,G,H,B],48)
    for z,r,h,c in [(-.286,.318,.043,G),(-.251,.29,.03,T),(-.207,.179,.035,G),
                    (-.037,.287,.029,B),(.102,.257,.022,H),(.177,.174,.016,G),(.246,.158,.026,T)]:
        cyl(p,0,0,z,h,r,c,Z,40)
    ring(p,.12,.213,15,B,.014)
    ring(p,-.228,.258,15,H,.011)
    # Shallow upper vibration-damper fairing.
    shaft(p,0,0,[(.226,.295),(.24,.347),(.258,.347),(.301,.294),(.334,.163),(.344,.061)],
        [B,G,'haze',G,G],48)
    cyl(p,0,0,.348,.009,.044,T,Z,18)
    ring(p,.306,.238,10,T,.008)
    for j in range(5):
        a=(j+.131)*tau/5; R=rz(a);u=R@V(X);v=R@V(Y)
        def pt(x,y,z):return R@V((x,y,z))
        p.box(*pt(.363,0,.005),.358,.219,.143,G,.036,R)
        p.box(*pt(.353,0,.071),.299,.193,.043,T,.012,R)
        for x,h,r,c in [(.451,.156,.106,B),(.516,.047,.116,H),(.561,.055,.108,G),
               (.634,.119,.089,B),(.718,.069,.102,G),(.777,.069,.094,T),(.858,.156,.077,G)]:
            cyl(p,*pt(x,0,0),h,r,c,u,20)
        for i in range(5):
            cyl(p,*pt(.575+i*.026,0,0),.016,.095,J,u,16)
        for s in (-1,1):
            p.box(*pt(.847,0,.045*s),.308,.177,.052,G,.015,R)
            p.box(*pt(.958,0,.041*s),.222,.219,.029,B,.01,R)
            cyl(p,*pt(.367,.117*s,.004),.024,.041,T,v,12)
            for x in (.315,.402):p.bolt(pt(x,.06*s,.09),Z,.012,H)
            for x in (.862,.986):
                cyl(p,*pt(x,.064*s,0),.168,.021,T,Z,12)
                p.bolt(pt(x,.064*s,.084),Z,.016,B)
            p.rod(pt(.189,.126*s,.098),pt(.275,.117*s,.224),.013,T,9)
        # Damper, clevis and swashplate links.
        p.rod(pt(.26,.114,-.019),pt(.606,.131,-.046),.027,B)
        p.rod(pt(.325,.12,-.021),pt(.481,.13,-.039),.038,G)
        p.rod(pt(.551,0,0),pt(.507,-.218,-.012),.031,G)
        p.rod(pt(.507,-.218,-.012),pt(.251,-.166,-.268),.017,H)
        p.rod(pt(.481,-.214,-.037),pt(.305,-.177,-.214),.024,B)
        for point in ((.507,-.218,-.011),(.259,-.166,-.265)):
            cyl(p,*pt(*point),.053,.032,T,v,12)
            cyl(p,*pt(*point),.068,.017,B,v,8)
        p.tube([pt(.153,.131,.142),pt(.307,.108,.175),pt(.413,.07,.157),pt(.626,.042,.106),
               pt(.914,.03,.091),pt(1.092,.049,.032)],.011,J,8)
        p.box(*pt(.796,-.002,.069),.036,.173,.019,[U,'yellow','blue','white','green'][j],.005,R)
        rows=[(.914,0,.149,.298,0,11),(1.004,.004,.227,.211,.004,11),
              (1.159,.013,.368,.153,.011,11),(1.339,.012,.476,.118,.017,10),
              (1.447,.011,.493,.117,.021,10),(1.521,.01,.496,.116,.024,9.8),
              (2.13,.009,.493,.114,.034,9.3),(3.21,.008,.487,.113,.049,8.1),
              (4.332,.005,.478,.111,.051,7.1),(5.611,.001,.47,.108,.027,6.4),
              (6.69,-.004,.459,.101,-.007,5.4),(7.214,-.013,.45,.096,-.047,4.3),
              (7.452,-.041,.452,.093,-.074,3.7),(7.634,-.122,.438,.092,-.108,3.1),
              (7.952,-.286,.384,.086,-.161,2.5),(8.054,-.34,.365,.083,-.186,2.2),
              (8.128,-.399,.276,.078,-.21,1.9),(8.141,-.42,.239,.074,-.222,1.8)]
        section(p,rows,[G,G,J,C,'haze',C,C,C,C,C,C,C,C,C,J,'yellow','yellow'],R)
    p.finish('ZRotor_Main • five swept blades and head',ctrl)


def tailrotor(root):
    q=S()
    # The upper tail rotor bearing axis is canted with the pylon. The animated
    # child is still a simple local Y rotation in that bearing frame.
    mount=node('ZDrive_TailBearing',root,BOX)
    mount.rotation_euler.x=cant
    rotor=node('TailRotor',mount,(0,-.505,0))
    for y,r,h,c in [(0,.174,.281,D),(-.163,.166,.129,P),(-.251,.142,.074,B),(-.299,.119,.055,H),
                   (-.35,.127,.045,G),(-.403,.082,.086,T),(.165,.141,.058,G),(.204,.088,.042,D)]:
        cyl(q,0,y,0,h,r,c,Y,28)
    for i in range(12):
        a=tau*i/12
        q.bolt((.148*cos(a),-.227,.148*sin(a)),(0,-1,0),.011,H)
    q.finish('ZDrive_Canted tail gearbox',mount)
    b=S()
    for y,r,h,c in [(0,.143,.091,G),(-.052,.12,.038,T),(-.078,.089,.047,B),(-.108,.054,.024,H),
                    (.05,.089,.058,T),(.078,.103,.022,B)]:
        cyl(b,0,y,0,h,r,c,Y,24)
    for j in range(4):
        a=tau*(j+.124)/4
        R=ry(a)@rx(-pi*.5)
        def pt(x,y,z):return R@V((x,y,z))
        u=R@V(X)
        for t,h,r,c in [(.159,.15,.052,B),(.21,.078,.057,G),(.259,.043,.05,H),(.297,.051,.042,B)]:
            cyl(b,*pt(t,0,0),h,r,c,u,14)
        for s in (-1,1):
            b.box(*pt(.322,0,s*.019),.188,.103,.022,G,.006,R)
            b.bolt(pt(.346,.027*s,-.032),(0,-1,0),.012,T)
        b.rod(pt(.099,.037,.069),pt(.273,.096,.051),.012,H)
        b.rod(pt(.273,.096,.051),pt(.292,.013,.006),.019,G)
        cyl(b,*pt(.273,.096,.051),.045,.022,T,Y,10)
        rows=[(.307,0,.077,.221,0,11),(.381,0,.132,.161,.001,11),
              (.427,.004,.194,.128,.003,10),(.492,.006,.203,.119,.004,9),
              (1.297,.005,.193,.108,.005,6),(1.364,.002,.192,.108,.005,5),
              (1.443,-.006,.187,.105,.004,4.8),(1.509,-.013,.185,.104,.002,4),
              (1.573,-.021,.182,.102,0,3.5),(1.643,-.034,.167,.096,-.004,3),
              (1.668,-.052,.129,.089,-.008,3)]
        section(b,rows,[G,J,C,C,Q,U,Q,U,Q,Q],R)
    b.finish('ZRotor_Tail • four blades',rotor)
    # Tail shaft, hangers and flexible couplings running underneath the boom spine.
    q=S()
    path=[V(p) for p in [(-.468,0,2.927),(-2.795,0,2.793),(-4.36,0,2.427),
                         (-8.97,0,2.569),(-10,.48,4.027)]]
    for k,(a,b) in enumerate(zip(path,path[1:])):
        d=(b-a).normalized()
        q.rod(a,b,.038,T,18)
        for t in span(.051,.949,[4,3,7,4][k]):
            p=a.lerp(b,t)
            cyl(q,*p,.101,.058,G,d,14)
            for s in (-1,1):
                cyl(q,*(p+d*(s*.046)),.022,.061,H,d,16)
            cyl(q,*p,.057,.071,ZN,d,12)
            if k<3:
                beneath=p-V((0,0,.093))
                q.rod(p,beneath,.02,G,8)
                q.box(*beneath,.105,.156,.024,ZN,.008)
                for s in (-1,1):q.bolt(beneath+V((0,s*.052,.012)),Z,.009,G)
        for s in (-1,1):
            q.rod(a+V((0,s*.078,-.039)),b+V((0,s*.078,-.039)),.008,N if s>0 else B,7)
    for x,y,z in path[1:-1]:
        cyl(q,x,y,z,.19,.107,G,Y,20)
        for s in (-1,1):
            cyl(q,x,y+.096*s,z,.023,.082,H,Y,16)
            cyl(q,x,y+.113*s,z,.012,.057,B,Y,14)
    q.finish('ZDrive_Long shaft, hangers and angle boxes',root)

def gearbox(root):
    q=S()
    shaft(q,0,0,[(2.631,.387),(2.693,.462),(2.757,.461),(2.774,.491),(2.807,.486),
               (2.847,.434),(3.008,.416),(3.043,.359),(3.095,.396),(3.127,.382),
               (3.149,.323),(3.308,.228),(3.339,.261)],[B,G,T,H,G,G,B,B,T,G,G,T],40)
    ring(q,2.811,.458,22,B,.015)
    ring(q,3.131,.355,16,H,.014)
    for i in range(12):
        d=zrot(tau*i/12)
        beam(q,.432*d+V((0,0,2.805)),.392*d+V((0,0,3.04)),.033,.044,G)
        beam(q,.311*d+V((0,0,3.153)),.231*d+V((0,0,3.295)),.03,.021,H)
    for s in (-1,1):
        q.box(.061,.542*s,2.718,.751,.256,.139,ZN,.033)
        for dx in (-.27,.298):
            cyl(q,dx,.555*s,2.821,.106,.097,G,Z,16)
            q.rod((dx,s*.553,2.857),(dx*.61,s*.281,3.239),.041,T,12)
            q.bolt((dx,.553*s,2.867),Z,.021,H)
        a=V((-.303,s*.27,2.933));b=V((-.776,s*.816,3.056));d=(b-a).normalized()
        q.rod(a,b,.074,G,18)
        for t in (.14,.282,.589,.818):
            cyl(q,*a.lerp(b,t),.051,.087,T,d)
        for i in range(4):
            q.tube([(.434,.122*s,2.786+.055*i),(.547,(.16+.041*i)*s,2.81+.056*i),
                    (.779,(.277+.042*i)*s,2.771+.032*i),(.88,(.293+.039*i)*s,2.685)],
                   .014,[N,H,J,H][i])
    for i in range(4):
        x=.681+i*.182
        q.box(x,0,2.808,.15,.461,.273,B,.018)
        q.box(x,0,2.958,.146,.474,.027,G,.009)
        for j in range(6):q.box(x,-.172+j*.067,2.984,.127,.019,.03,T,.005)
    # Side bearers remain when the upper fuselage skin is hidden.
    for s in (-1,1):
        q.box(.88,s*.21,2.65,.946,.071,.056,ZN,.011)
        q.box(-1.431,s*.768,2.676,2.317,.062,.068,ZN,.009)
        q.box(-1.429,s*1.081,2.676,2.314,.062,.07,ZN,.009)
        for x in (-2.38,-1.738,-1.055,-.393):
            q.box(x,s*.85,2.648,.081,.548,.053,ZN,.01)
            for y in (.735,1.085):
                q.bolt((x,s*y,2.713),Z,.012,H)
        q.tube([(.427,.266*s,2.688),(.824,.312*s,2.693),(.92,.328*s,2.718),
                (1.201,.332*s,2.718)],.024,B)
        for i in range(3):
            y=(.635+.052*i)*s
            q.tube([(-2.492,y,2.76),(-2.156,y,2.765),(-1.74,y,2.787),(-.891,y,2.795),
                    (-.345,y,2.789),(-.267,s*.521,2.829),(-.208,s*.362,2.869)],.013,[B,H,N][i])
        q.box(-.751,s*.536,2.943,.266,.151,.2,G,.022)
        q.box(-.752,s*.548,3.039,.246,.148,.033,B,.01)
        q.rod((-.685,.518*s,2.981),(-.298,.213*s,3.014),.045,T,12)
        q.rod((-.706,.554*s,2.979),(-.771,.809*s,3.047),.049,T,12)
    for a in (0,2*pi/3,4*pi/3):
        u=zrot(a)
        q.rod(.553*u+V((0,0,3.302)),.421*u+V((0,0,2.92)),.031,T,12)
        q.rod(.552*u+V((0,0,3.298)),.314*u+V((0,0,3.203)),.027,G,10)
    q.finish('ZDrive_Main transmission and accessory units',root)


def fairing(root):
    q=S()
    keys=[(-3.976,.273,2.363,2.534),(-3.702,.367,2.401,2.627),(-3.392,.438,2.423,2.781),
          (-3.113,.594,2.436,2.929),(-2.732,.702,2.506,3.063),(-2.403,.751,2.59,3.13),
          (-1.818,.774,2.601,3.236),(-1.289,.746,2.599,3.305),(-.814,.705,2.606,3.328),
          (-.449,.687,2.607,3.343),(-.123,.697,2.6,3.357),(.263,.726,2.607,3.336),
          (.711,.763,2.612,3.238),(1.072,.807,2.608,3.123),(1.466,.828,2.602,2.987),
          (1.749,.808,2.6,2.836),(1.989,.691,2.614,2.677)]
    def contour(x,w,b,h,s):
        return [(x,s*w*u,b+(h-b)*t) for u,t in [(1,0),(.995,.294),(.949,.563),(.856,.759),
                    (.777,.875),(.647,.948),(.513,.982),(.298,.997),(0,1)]]
    rows=[contour(*p,1)+contour(*p,-1)[-2::-1] for p in keys]
    q.loft(rows,P,True)
    for i in (1,3,5,7,9,11,13,15):
        q.tube(rows[i],.0045,D,6)
    for s in (-1,1):
        x0=1.111; y0=s*.689
        q.tube([contour(*p,s)[5] for p in keys[1:-1]],.004,L,6)
        # Louvered access slots at the front of the pylon.
        q.box(1.124,y0,2.898,.603,.093,.172,D,.023,ry(.302))
        for i in range(10):
            x=.889+.049*i
            q.box(x,s*.742,2.893-.334*(x-1.124),.017,.018,.122,L,.004,ry(.31))
        q.box(.479,s*.672,2.973,.305,.036,.191,D,.018)
        for j in range(4):
            q.box(.481,s*.692,2.919+j*.037,.246,.023,.014,L,.005)
        q.rod((.536,s*.674,3.077),(.636,s*.73,3.172),.025,G,12)
        cyl(q,.643,s*.74,3.169,.066,.049,P,Y,16)
        cyl(q,.643,s*.775,3.17,.022,.037,'ledRed' if s>0 else 'ledGreen',Y,16)
        q.box(-1.436,s*.926,2.668,2.401,.647,.096,D,.037)
        q.box(-1.398,s*1.195,2.719,2.19,.081,.114,P,.022)
        q.tube([(-2.655,s*1.073,2.734),(-2.439,s*1.185,2.668),(-.355,s*1.21,2.669),
                (.07,s*.935,2.661)],.021,D)
        q.box(-1.82,s*.649,3.186,1.318,.323,.178,P,.046,ry(-.052))
        q.box(-.689,s*.646,3.211,.954,.261,.182,P,.036)
        for x in (-1.859,-1.523,-.808):
            q.grip(x,.631*s,3.287,.133,.052,True,.011,G)
    # Square transition around the mast.
    q.box(-.071,0,3.349,1.096,1.071,.248,P,.101)
    q.box(-.075,0,3.462,1.067,1.042,.048,D,.021)
    q.box(-.079,0,3.484,1.046,1.022,.027,P,.012)
    for i in range(5):
        x=-.481+.184*i
        for s in (-1,1):q.bolt((x,.467*s,3.497),Z,.011,L)
    cyl(q,0,0,3.517,.047,.381,D,Z,36)
    q.finish('ZSkin_Mast fairing and engine shoulders',root)

def engines(root):
    for s,side in ((1,'L'),(-1,'R')):
        q=S(); hood=S(); core=S()
        Y0=.917*s; z=3.084; r=.369
        front=-.442; back=-2.425
        def point(x,a,rad=r):
            return V((x,Y0+s*rad*cos(a),z+rad*sin(a)))
        def arc(x,a,b,rad=r,n=29):return [point(x,t,rad) for t in span(a,b,n)]
        # The port and starboard access panels have an actual opening all the way to the core.
        a0=-1.279; a1=pi/2
        def panel(B,a,b,c):
            rows=[arc(x,a,b) for x in (back,front)]
            inner=[arc(x,a,b,r-.015) for x in (back,front)]
            B.patch(rows,c,True,s<0)
            B.patch(inner,ZN,True,s>0)
            for i in (0,1):
                B.patch([rows[i],inner[i]],D,False,i==0)
                B.patch([[row[-i] for row in rows],[row[-i] for row in inner]],G,False,i==1)
        panel(hood,a0,a1,P);panel(q,a1,a0+tau,D)
        axis=V(((front+back)*.5,Y0,z+r))
        for x in (front,back):
            hood.tube(arc(x,a0,a1,r+.0005),.006,D,7)
            for a in span(-1.153,1.478,15):
                hood.rivet(point(x+(.032 if x==back else -.032),a),V((0,s*cos(a),sin(a))),.007,L)
        for a in (a0+.029,a1-.16):
            hood.tube([point(x,a,r+.002) for x in (back,front)],.005,D,7)
        for x in (-2.279,-1.545,-.676):
            cyl(q,x,Y0,z+r,.241,.019,D,X,14)
            cyl(hood,x,Y0,z+r,.149,.023,L,X,12)
            hood.box(x,Y0+.068*s,z+r-.007,.142,.117,.022,P,.01)
            hood.box(x,1.155*s,2.801,.12,.038,.073,D,.006,rx(-s*.778))
            hood.box(x,1.168*s,2.784,.088,.018,.048,L,.005,rx(-s*.778))
        # Inside the hood, hoops, insulation and latch fixtures.
        for x in (-2.319,-1.84,-1.28,-.723):
            hood.tube(arc(x,a0+.064,a1-.051,r-.023),.012,B,7)
        for a in (-.78,.417,1.256):
            hood.tube([point(x,a,r-.029) for x in (back+.044,front-.046)],.008,ZN)
        # Formed louver bank, grab and low-visibility servicing placards on the outside.
        x=-2.017
        hood.box(x,(.917+r-.005)*s,z,.394,.025,.211,D,.012)
        for j in range(8):
            hood.box(x-.154+.044*j,(.917+r+.009)*s,z,.017,.022,.173,L,.005,ry(.14))
        hood.box(-1.452,(.917+r)*s,z-.023,.161,.017,.089,D,.006)
        for j in range(3):
            hood.box(-1.468,(.917+r+.013)*s,z+.002-j*.021,.105-j*.013,.005,.007,Q)
        hood.box(-.721,(.917+r-.004)*s,z,.096,.019,.041,Q,.004)
        hood.tube([point(-1.38,.483,r),point(-1.342,.483,r+.041),
                   point(-1.181,.483,r+.041),point(-1.133,.483,r)],.009,G)
        hinge('EngineDoor_'+side,root,axis,hood,'ZSkin_Engine access '+side)
        # Rolled intake lip, internal screen and spinner.
        frontrows=[(front-.003,r),(-.348,.377),(-.185,.38),(-.136,.372),
                    (-.113,.352),(-.12,.324),(-.149,.307),(-.244,.298),(-.398,.293)]
        rings=[arc(x,0,tau,h,49)[:-1] for x,h in frontrows]
        q.loft([loop[::s] for loop in rings],[D,P,P,L,L,G,B,VENT],True,False)
        cyl(q,-.356,Y0,z,.009,.309,VENT,X,42)
        for k in range(30):
            a=tau*k/30
            q.rod(point(-.339,a,.091),point(-.325,a+.269,.294),.0115,B,7)
        q.lathe(0,Y0,z,[(-.359,.107),(-.249,.106),(-.199,.083),(-.172,.049),(-.164,.014)],[G,T,G,B],28)
        for k in range(6):
            a=(k+.5)*tau/6
            q.rod(point(-.223,a,.093),point(-.226,a,.305),.012,H,8)
            q.rivet(point(-.12,a,.348),X,.011,T)
        # Rear cowl tapers into a tilted, open exhaust iris.
        def outlet(x,y,w,h,Z,a):
            return [(x-.067*sin(t)*a,y+s*w*cos(t),Z+h*sin(t)) for t in span(0,tau,41)[:-1]][::s]
        q.loft([outlet(*p) for p in [
              (-2.173,.917*s,.226,.231,3.044,.046),
              (-2.729,.927*s,.243,.203,3.094,.151),
              (-3.081,.916*s,.27,.177,3.116,.325),
              (-3.142,.908*s,.279,.192,3.122,.548),
              (-3.145,.908*s,.301,.219,3.122,.561),
              (-3.052,.919*s,.332,.253,3.076,.362),
              (-2.893,.929*s,.354,.296,3.063,.154),
              (-2.713,.922*s,.375,.346,3.063,.071),
              (-2.424,Y0,.369,.369,z,0)]],[VENT,VENT,B,T,G,T,D,P],True,False)
        cyl(q,-2.493,Y0,3.08,.021,.271,VENT,X,30)
        for x,w in ((-2.85,.342),(-2.511,.367),(-.398,.372)):
            q.tube(arc(x,0,tau,w,41),.008,D,7)
        q.finish('ZSkin_Inlet and exhaust '+side,root)
        # Removable-display turboshaft core. Accessory casework and plumbing kept
        # under the actual cowl radius, so nothing floats with an open door.
        core.lathe(0,Y0,z,[(-2.577,.197),(-2.412,.232),(-2.289,.247),(-2.173,.215),
            (-1.962,.186),(-1.682,.166),(-1.522,.157),(-1.478,.21),(-1.198,.215),
            (-1.121,.235),(-.852,.257),(-.799,.284),(-.594,.294),(-.433,.282)],
            [B,T,B,T,G,B,T,G,T,B,G,G,B],36)
        for x,w in [(-2.387,.252),(-2.224,.242),(-2.011,.225),(-1.947,.214),
                    (-1.587,.216),(-1.48,.236),(-1.162,.247),(-.84,.281),(-.599,.312)]:
            cyl(core,x,Y0,z,.035,w,T,X,28)
            cyl(core,x+.018,Y0,z,.007,w+.008,B,X,28)
            for k in range(9):
                a=(k+.5)*pi/9-pi*.5
                core.bolt(point(x,a,w),V((0,s*cos(a),sin(a))),.009,H)
        for j in range(15):
            a=tau*j/15
            core.rod(point(-1.973,a,.203),point(-1.549,a,.192),.043,T if j%2 else N,12,.037)
            core.rod(point(-1.918,a,.205),point(-1.897,a,.205),.046,G,10)
            core.rod(point(-1.647,a,.196),point(-1.629,a,.196),.041,G,10)
        for x,h in [(-1.896,.252),(-1.763,.252),(-1.69,.248),(-1.578,.245)]:
            core.tube(arc(x,0,tau,h,31),.01,N,8)
        for k in range(7):
            a=-.836+k*.275
            core.tube([point(x,a+d,w) for x,w,d in [(-2.372,.256,-.093),(-2.236,.269,-.094),
                     (-2.171,.275,0),(-1.514,.284,0),(-1.406,.27,.093),(-1.146,.277,.084),
                     (-.941,.301,.134),(-.632,.312,.132)]],.009,[H,N,B,T,H,N,H][k])
            for x in (-2.191,-1.566,-1.216):
                core.rod(point(x,a,.282),point(x+.034,a,.282),.013,H,8)
        for x in (-1.374,-1.143):
            core.box(x,s*1.176,3.104,.197,.102,.187,G,.021)
            core.box(x,s*1.236,3.106,.167,.022,.141,T,.01)
            for i in (-1,1):
                for j in (-1,1):
                    cyl(core,x+.064*i,s*1.25,z+.022+.047*j,.013,.011,B,Y,6)
            cyl(core,x,s*1.255,z+.013,.04,.034,G,Y,14)
        for x in (-2.24,-.728):
            core.box(x,Y0,2.752,.158,.552,.061,ZN,.011)
            for j in (-1,1):
                core.rod((x,Y0+.217*j,2.771),(x,Y0+.178*j,2.962),.032,G,12)
        for a in (-.521,.565):
            core.tube([point(-.831,a,.266),point(-.869,a,.302),point(-1.154,a-.055,.304),
                       point(-1.36,a-.094,.291),point(-1.563,a-.077,.283)],.015,B)
            for x in (-1.041,-1.312):
                core.rod(point(x,a-.053,.302),point(x+.031,a-.053,.302),.019,T,8)
        for x in (-2.337,-1.437,-1.213,-.817):
            for j in range(4):
                a=-.593+.397*j
                core.bolt(point(x,a,.239 if x<-1 else .259),V((0,s*cos(a),sin(a))),.012,H)
        core.finish('ZDrive_Turboshaft and fuel lines '+side,root)

def build(root):
    palette()
    for fn in (gearbox,mainrotor,tailrotor,fairing,engines):fn(root)
    return root


