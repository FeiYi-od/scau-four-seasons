# SPDX-License-Identifier: GPL-3.0-only
"""M1 welded hull, early uncut side shields, deck and driver's station.
All lengths in metres. Local +X points forwards and +Y to port.
"""
import bpy
from math import sin, cos, tau, pi, atan2
from mathutils import Vector as V, Matrix as M
from forge import mat, node

P='paint'; L='light'; S='shade'; D='dark'; B='bolt'; K='black'; E='edge'
Z=(0,0,1); X=(1,0,0); Y=(0,1,0)
def ry(a):return M.Rotation(a,3,'Y')
def rx(a):return M.Rotation(a,3,'X')
def rz(a):return M.Rotation(a,3,'Z')
def span(a,b,n):return [a+(b-a)*i/(n-1) for i in range(n)]
def rect(x,y,a,b,r):
    return [(x+u,y+v) for u,v in ((-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r))]

class Surface:
    def __init__(self):
        self.v=[];self.f=[];self.ids=[];self.smooth=[];self.slot={}
    def face(self,idx,m,s=False):
        self.f.append(idx);self.ids.append(self.slot.setdefault(m,len(self.slot)));self.smooth.append(s)
    def finish(self,name,parent,offset=(0,0,0)):
        mesh=bpy.data.meshes.new(name)
        v=V(offset)
        mesh.from_pydata([V(c)-v for c in self.v],[],self.f)
        for m in self.slot:mesh.materials.append(mat(m))
        mesh.polygons.foreach_set('material_index',self.ids)
        mesh.polygons.foreach_set('use_smooth',self.smooth)
        mesh.update()
        return node(name,parent,mesh=mesh)
    def loft(self,rings,m=P,smooth=False,caps=True):
        i=len(self.v); n=len(rings[0])
        if isinstance(m,str):m=[m]*(len(rings)-1)
        if caps:self.face(tuple(reversed(range(i,i+n))),m[0])
        for j,ring in enumerate(rings):
            self.v.extend(ring)
            if not j:continue
            for k in range(n):
                a=i+k;b=i+(k+1)%n
                self.face((a,b,b+n,a+n),m[j-1],smooth)
            i+=n
        if caps:self.face(tuple(range(i,i+n)),m[-1])
    def slab(self,p,z,h,m=P):
        if sum(x*v-y*u for (x,y),(u,v) in zip(p,p[1:]+p[:1]))<0:p=p[::-1]
        self.loft([[(x,y,t) for x,y in p] for t in (z,z+h)],m)
    def side(self,p,y,w,m=P):
        if sum(x*v-z*u for (x,z),(u,v) in zip(p,p[1:]+p[:1]))<0:p=p[::-1]
        self.loft([[(x,t,z) for x,z in p] for t in (y+w*.5,y-w*.5)],m)
    def box(self,x,y,z,w,d,h,m=P,r=0,R=None):
        a=w/2;b=d/2;c=h/2
        r=min(r,a*.81,b*.81,c*.81)
        def band(t,e):
            p=rect(0,0,a-e,b-e,r-e*.56) if r else [(-a,-b),(a,-b),(a,b),(-a,b)]
            if R is None:return [(x+u,y+v,z+t) for u,v in p]
            return [V((x,y,z))+R@V((u,v,t)) for u,v in p]
        if r:self.loft([band(-c,r*.76),band(r-c,0),band(c-r,0),band(c,r*.76)],m)
        else:self.loft([band(-c,0),band(c,0)],m)
    def rod(self,a,b,r,m=P,n=12,r2=None):
        a=V(a);b=V(b);d=(b-a).normalized()
        u=d.cross(V(Z if abs(d.z)<.9 else X)).normalized();v=d.cross(u)
        q=[u*cos(tau*k/n)+v*sin(tau*k/n) for k in range(n)]
        self.loft([[a+t*r for t in q],[b+t*(r2 or r) for t in q]],m,n>7)
    def cyl(self,x,y,z,w,r,m=P,n=12,axis=Z):
        c=V((x,y,z));v=V(axis)*(.5*w)
        self.rod(c-v,c+v,r,m,n)
    def tube(self,path,r,m=P,n=8):
        p=[V(a) for a in path];rings=[]
        u=None
        for i,c in enumerate(p):
            d=(p[min(i+1,len(p)-1)]-p[max(0,i-1)]).normalized()
            if u is None:u=d.cross(V(Z if abs(d.z)<.9 else X)).normalized()
            u=(u-d*d.dot(u)).normalized()
            v=d.cross(u)
            rings.append([c+(u*cos(tau*k/n)+v*sin(tau*k/n))*r for k in range(n)])
        self.loft(rings,m,True)
    def bolt(self,p,d=Z,r=.012,m=B):
        a=V(p);v=V(d)
        self.rod(a-v*.001,a+v*(r*.24),r*1.26,S,10)
        self.rod(a+v*(r*.20),a+v*(r*.86),r,m,6)
    def eye(self,c,u,v,r,t,m=P):
        c,u,v=V(c),V(u),V(v)
        self.tube([c+u*(r*cos(tau*k/20))+v*(r*sin(tau*k/20)) for k in range(21)],t,m,9)
    def grip(self,x,y,z,w=.135,h=.042,along=False,r=.008,m=P):
        p=[(-w/2,0),(-w/2,h*.65),(-w/2+r,h-r*.28),(-w/2+2*r,h),(w/2-2*r,h),(w/2-r,h-r*.28),(w/2,h*.65),(w/2,0)]
        self.tube([(x+u if along else x,y if along else y+u,z+v) for u,v in p],r,m)

def top(x):return 1.425-max(x-1.36,0)*.092
def glacis(q):
    # Double-thickness stepped lower front bevel, welded hull and upper edge joint.
    q.side([(-3.755,.759),(-3.377,.445),(-3.258,.432),(2.639,.432),(2.754,.464),(3.879,1.132),(3.943,1.193),(3.852,1.20),(2.8,1.21),(-3.755,1.205)],0,2.104)
    q.side([(2.737,.466),(2.780,.458),(3.890,1.111),(3.944,1.179),(3.939,1.189),(3.86,1.135)],0,2.083,P)
    q.side([(-3.754,1.162),(-3.754,1.425),(1.36,1.425),(1.852,top(1.852)),(1.852,1.162)],0,2.109)
    q.side([(2.484,1.157),(2.484,top(2.484)),(3.939,top(3.939)),(3.950,1.177),(3.896,1.151)],0,2.109)
    # Open hatch coaming. The floor and internal cheeks are darkened.
    for s in (-1,1):
        q.side([(1.85,1.165),(1.85,top(1.85)),(2.486,top(2.486)),(2.486,1.165)],s*.69125,.7265)
        q.box(2.168,s*.326,1.290,.63,.008,.163,D)
        q.side([(-3.824,1.318),(-3.824,1.412),(-3.733,1.425),(1.36,1.425),(2.48,top(2.48)),(2.48,1.318)],s*1.419,.749)
        # Forward over-track armour follows a second, shallower rake.
        q.side([(2.425,1.319),(2.425,1.373),(3.510,1.316),(3.579,1.275),(3.538,1.246),(3.24,1.300)],s*1.423,.739,P)
        for a,b in [(-3.735,-2.86),(-2.845,-1.943),(-1.928,-.916),(-.902,.169),(.182,1.36),(1.36,2.447),(2.465,3.507)]:
            h1=top(a) if a<2.46 else 1.37
            h2=top(b) if b<2.46 else 1.317
            q.side([(a,h1-.012),(a,h1+.012),(b,h2+.012),(b,h2-.012)],s*1.75,.081,L)
            for x in (a+.052,b-.052):q.bolt((x,s*1.752,h1+.011+(h2-h1)*(x-a)/(b-a)),r=.009)
    q.box(2.165,0,1.218,.64,.662,.02,K)
    for x in (1.857,2.479):q.box(x,0,1.272,.014,.656,.118,D)
    q.box(2.05,0,1.237,.290,.346,.039,'leather',.014)
    q.box(2.341,0,1.254,.092,.372,.076,'olive',.009)
    for s in (-1,1):
        q.rod((2.312,s*.097,1.248),(2.279,s*.141,1.293),.011,'steel')
        q.cyl(2.273,s*.141,1.296,.078,.015,K,10,Y)
    q.rod((3.946,-1.052,1.177),(3.946,1.052,1.177),.011,S)
    q.rod((3.218,-1.063,top(3.218)+.0005),(3.218,1.063,top(3.218)+.0005),.0065,S,8)
    for s in (-1,1):
        q.rod((1.365,s*1.049,1.425),(3.931,s*1.049,top(3.931)),.006,S)
        q.rod((2.756,s*1.031,.466),(3.857,s*1.031,1.121),.0065,S)
    q.box(-.255,0,.435,5.730,1.955,.006,S)
    for x in [-2.75,-1.68,-.534,.49,1.651,2.24]:
        for y in (-.73,.73):q.cyl(x,y,.434,.004,.057,B,12)

def shields(parent,s):
    side='L' if s>0 else 'R'
    root=node('Skirt_'+side,parent)
    q=Surface()
    # Composite inserts stop short of the last doors. The original rear door
    # continues across the sprocket, without the later semicircular relief.
    breaks=[3.494,2.296,1.112,.004,-1.172,-2.392,-3.746]
    for i,(b,a) in enumerate(zip(breaks,breaks[1:])):
        a+=.006;b-=.006
        thick=.064 if i<2 or (i<3 and s<0) else .028
        ya=1.824-thick*.5
        za=1.367 if i else 1.33
        zb=1.306 if i==0 else 1.33 if i==1 else 1.367
        if i==1:za=1.367
        z0=.893+(i%2)*.0025
        poly=[(a+.012,z0),(b-.012,z0),(b,z0+.017),(b,zb-.011),(b-.011,zb),(a+.011,za),(a,za-.011),(a,z0+.017)]
        if i==0:poly=[(a+.01,z0),(b-.21,z0),(b-.015,z0+.065),(b,1.289),(b-.01,zb),(a+.01,za),(a,za-.012),(a,z0+.012)]
        if i==5:poly=[(a+.053,z0),(b-.012,z0),(b,z0+.01),(b,zb-.012),(b-.012,zb),(a+.07,za),(a,za-.08),(a,.973)]
        q.side(poly,s*ya,thick,P)
        # Inner retaining bars and a returned bottom lip.
        q.side([(a+.03,za-.012),(b-.03,zb-.012),(b-.03,zb-.053),(a+.03,za-.053)],s*(1.817-thick),.027,S)
        q.box((a+b)*.5-(.076 if i==0 else 0),s*(1.812-thick),.914,b-a-(.247 if i==0 else .10),.024,.041,S,.004)
        q.rod((a+.064,s*1.823,z0+.005),(b-(.21 if i==0 else .015),s*1.823,z0+.005),.0024,L,6)
        # Knuckles alternate between the door and the upper hinge leaf.
        for x in (a+.176,b-.176):
            z=za+(zb-za)*(x-a)/(b-a)
            q.box(x,s*1.805,z-.019,.131,.046,.083,S,.004)
            for k in range(3):
                q.cyl(x+(k-1)*.045,s*1.806,z+.010,.042,.0205,L if k==1 else P,12,X)
            q.cyl(x,s*1.806,z+.01,.152,.010,B,10,X)
            for u in (-.038,.038):q.bolt((x+u,s*1.828,z-.042),(0,s,0),.0085,P)
        for x in (b-.05,a+.05):
            z=za+(zb-za)*(x-a)/(b-a)
            for v in ((z-.079,.979) if i==5 else (z-.079,.933)):
                q.bolt((x,s*1.824,v),(0,s,0),.0087,B)
        if i in (0,1,4,5):
            for x in span(a+.211,b-.244,3):
                q.bolt((x,s*1.824,.922),(0,s,0),.0085,P)
        # Skirt foothold with a rolled sill and black rubber insert.
        if i==1:
            x=a+.43
            q.side(rect(x,1.092,.126,.057,.023),s*1.825,.003,S)
            q.side(rect(x,1.092,.116,.048,.019),s*1.827,.003,K)
            q.box(x,s*1.831,1.063,.221,.013,.016,B,.002)
            q.box(x,s*1.832,1.042,.248,.012,.012,L,.002)
            if s>0:
                q.side(rect(x+.027,1.259,.101,.031,.016),s*1.825,.003,S)
                q.side(rect(x+.027,1.259,.091,.023,.014),s*1.827,.003,D)
                q.cyl(x+.027,s*1.830,1.280,.18,.007,P,8,X)
        if i==5:
            q.box(a+.103,s*1.828,1.176,.077,.009,.075,S,.003)
            q.cyl(a+.103,s*1.835,1.176,.009,.025,'red',16,Y)
    q.finish('Ballistic_panels_'+side,root)
    return root

def hatches(q,parent):
    # Opening, cam ring, roof seal and lifting spindle.
    x,y=2.168,0
    slope=atan2(.092,1.0)
    R=ry(slope)
    origin=(2.,-.395,1.397)
    hatch=node('DriverHatch',parent,origin)
    b=Surface()
    for s in (-1,1):
        q.box(x,s*.347,top(x)+.007,.694,.050,.018,S,.004,R)
        a=x+s*.33
        q.box(a,0,top(a)+.010,.045,.674,.023,S,.004,R)
        q.box(x,s*.335,top(x)+.016,.646,.015,.009,'rubber',.003,R)
        q.box(a,0,top(a)+.018,.018,.651,.012,'rubber',.004,R)
    # Chamfered cover is planar with the glacis. Marked uprights remain
    # vertical so the three vision blocks present a continuous horizon.
    for a,d,t,h,r,m in [(.358,.382,.028,.026,.055,P),(.345,.369,.047,.016,.06,L),(.319,.341,.058,.010,.064,P)]:
        polygon=rect(x,0,a,d,r)
        b.loft([[(u,v,top(u)+t+dz) for u,v in polygon] for dz in (-h/2,h/2)],m)
    for j in (-1,0,1):
        angle=j*.503
        ox=2.355-(.054 if j else 0);oy=j*.199
        width=.201 if j else .220
        def box(dx,dz,a,d,h,m,r=.003):
            b.box(ox+dx*cos(angle),oy+dx*sin(angle),dz,a,d,h,m,r,rz(angle))
        box(0,1.408,.166,width+.018,.057,S,.009)
        box(.001,1.456,.163,width,.086,P,.009)
        box(.075,1.456,.024,width-.024,.071,K)
        box(.089,1.459,.009,width-.035,.047,'glass')
        box(-.002,1.501,.203,width+.015,.018,L,.005)
        box(.002,1.512,.157,width-.032,.008,P)
        box(.095,1.484,.018,width-.021,.008,D)
        for t in (-1,1):
            b.bolt((ox-t*.070*sin(angle),oy+t*.070*cos(angle),1.516),r=.007)
        def at(u,v,z):return (ox+u*cos(angle)-v*sin(angle),oy+u*sin(angle)+v*cos(angle),z)
        b.rod(at(.101,-.067,1.438),at(.101,.061,1.467),.003,D,6)
        b.rod(at(.102,-.063,1.436),at(.102,-.054,1.497),.0045,B,6)
    b.grip(1.964,.101,1.438,.154,.041)
    for i in (-1,1):
        b.box(2.011,i*.292,1.436,.174,.042,.019,L,.006,R)
        for dx in (-.056,.056):b.bolt((2.011+dx,i*.292,1.446-.092*dx),r=.008)
    q.cyl(2.,-.395,1.395,.058,.073,S,24)
    b.cyl(2.,-.395,1.415,.165,.042,B,20)
    b.box(2.,-.331,1.458,.117,.177,.048,P,.013)
    b.cyl(2.,-.395,1.483,.038,.063,P,24)
    b.cyl(2.,-.395,1.507,.016,.045,L,24)
    b.cyl(2.,-.395,1.519,.015,.023,B,6)
    b.finish('Driver_cover_and_vision_blocks',hatch,origin)
    for s in (-1,1):
        # Flush fuel-filler surrounds with recessed locks, each on a sloped plane.
        x=1.717;y=.838*s;z=top(x)
        axis=R@V(Z)
        for r,h,t,m in [(.135,.012,.003,S),(.122,.014,.011,P),(.100,.007,.021,D),(.093,.008,.026,L),(.082,.009,.034,P)]:
            q.cyl(*(V((x,y,z))+axis*t),h,r,m,32,axis)
        for a in [k*tau/8 for k in range(8)]:
            q.bolt(V((x,y,z))+R@V((.112*cos(a),.112*sin(a),.019)),axis,.006)
        q.box(x+.004,y,z+.046,.159,.036,.018,B,.006,R)
        q.cyl(x-.086,y,z+.055,.087,.014,P,10,Y)
        q.box(x+.078,y,z+.049,.032,.052,.036,P,.006)
    return hatch

def headlights(q,s):
    # Dual service and blackout lights in a common welded brush guard.
    y=s*1.316;x=3.339
    q.box(x-.024,y,1.332,.318,.405,.031,S,.011,ry(.05))
    q.box(x-.019,y,1.351,.278,.368,.025,L,.005,ry(.05))
    for i in (-1,1):
        a=y+s*i*.087
        q.cyl(x-.017,a,1.442,.161,.082,P,24,X)
        q.rod((x-.135,a,1.442),(x-.094,a,1.442),.049,S,20,.079)
        q.cyl(x+.066,a,1.442,.019,.084,L,24,X)
        q.cyl(x+.079,a,1.442,.017,.071,D,24,X)
        if i<0:
            q.cyl(x+.091,a,1.442,.011,.062,'steel',28,X)
            q.rod((x+.096,a,1.442),(x+.107,a,1.442),.057,'lamp',24,.049)
            for dy in (-.035,-.021,-.007,.007,.021,.035):
                dz=(.049**2-dy**2)**.5
                q.rod((x+.107,a+dy,1.442-dz),(x+.107,a+dy,1.442+dz),.00095,'white',5)
        else:
            q.cyl(x+.09,a,1.442,.013,.061,'rubber',24,X)
            q.box(x+.103,a,1.447,.027,.116,.049,P,.008)
            q.box(x+.117,a,1.444,.008,.097,.018,K)
            q.box(x+.122,a,1.443,.004,.068,.007,'amber')
        for u in range(6):
            v=u*tau/6
            q.cyl(x+.080,a+.076*cos(v),1.442+.076*sin(v),.009,.0045,B,6,X)
        q.box(x+.003,a,1.368,.147,.115,.042,P,.007)
    for dx in (-.121,.135):
        q.tube([(x+dx,y+s*v,z) for v,z in [(-.207,1.33),(-.207,1.495),(-.199,1.53),(-.164,1.554),(.156,1.554),(.198,1.534),(.208,1.499),(.208,1.327)]],.014,P,10)
        for j in (-1,1):
            q.box(x+dx,y+j*.205,1.348,.048,.071,.032,S,.007)
    for u in (-.172,.172):
        q.rod((x-.124,y+u,1.547),(x+.135,y+u,1.547),.011,P)
    q.tube([(x-.116,y,1.432),(x-.201,y,1.374),(x-.23,y,1.36),(x-.36,y-.061*s,1.353),(x-.38,y-.061*s,1.333)],.012,'rubber')
    q.box(x-.349,y-.053*s,1.353,.035,.053,.025,P,.004)
    # Signal housing and drop-down cover above the first shoe.
    q.box(3.387,s*1.627,1.366,.152,.121,.087,P,.018)
    q.box(3.459,s*1.627,1.369,.022,.103,.054,D,.008)
    q.box(3.472,s*1.627,1.37,.01,.088,.031,'amber',.004)
    q.cyl(3.514,s*1.423,1.308,.716,.025,S,10,Y)
    for t in range(6):
        q.cyl(3.514,s*(1.119+.122*t),1.308,.087,.03,L,12,Y)
    q.side([(3.51,1.301),(3.569,1.304),(3.782,1.204),(3.851,.914),(3.833,.896),(3.746,1.178)],s*1.423,.697,S)
    q.side([(3.558,1.304),(3.781,1.206),(3.792,1.18),(3.76,1.181),(3.542,1.282)],s*1.42,.680,P)
    q.side([(3.785,1.2),(3.863,.889),(3.849,.881),(3.778,1.17)],s*1.416,.650,'rubber')
    q.box(3.797,s*1.419,1.154,.032,.668,.058,P,.004,ry(-.223))
    for t in (1.128,1.251,1.431,1.592,1.712):
        q.bolt((3.814,s*t,1.153),X,.009)
    for t in (1.135,1.711):
        q.rod((3.566,s*t,1.302),(3.764,s*t,1.218),.011,L)
    q.box(3.18,s*1.591,1.353,.100,.138,.034,P,.005)
    for t in (-1,1):
        q.bolt((3.182,s*1.591+t*.044,1.369),r=.009)

def towing(q,s):
    # Lower-front shackle sockets and separate thick bow, including the cross pin.
    y=s*.861
    q.box(3.522,y,.914,.303,.216,.033,S,.008,ry(-.537))
    for j in (-1,1):
        v=y+.061*j
        q.side([(3.423,.826),(3.554,.912),(3.704,1.005),(3.717,.907),(3.683,.857),(3.59,.826)],v,.043,P)
        q.cyl(3.649,v,.899,.049,.049,L,18,Y)
    q.cyl(3.649,y,.899,.213,.027,B,16,Y)
    q.cyl(3.649,y+s*.103,.899,.023,.039,P,8,Y)
    q.tube([(3.649,y-.039,.894),(3.680,y-.066,.805),(3.696,y-.067,.764),(3.709,y-.042,.728),(3.712,y,.717),(3.709,y+.042,.728),(3.696,y+.067,.764),(3.68,y+.066,.805),(3.649,y+.039,.894)],.022,B,12)
    q.eye((3.673,s*.945,top(3.673)+.046),X,Z,.049,.018,P)
    q.box(3.665,s*.945,top(3.665)+.013,.183,.071,.051,P,.009,ry(.092))
    # Two smaller mine-plough attachment pads.
    x=3.317
    q.box(x,s*.512,.786,.193,.127,.03,S,.006,ry(-.533))
    q.box(x+.01,s*.512,.771,.157,.105,.027,P,.004,ry(-.533))
    for u in (-.046,.046):q.bolt((x+.019+u,s*.512,.754+u*.589),(.51,0,-.861),.013)
    # Aft recovery lug.
    y=s*.827
    q.box(-3.643,y,.65,.263,.208,.064,P,.008,ry(.668))
    for u in (-.064,.064):
        q.side([(-3.756,.801),(-3.871,.726),(-3.874,.663),(-3.838,.615),(-3.69,.622),(-3.584,.677)],y+u,.047,P)
        q.cyl(-3.81,y+u,.689,.053,.052,L,16,Y)
    q.cyl(-3.81,y,.689,.217,.029,B,14,Y)
    q.cyl(-3.81,y+s*.106,.689,.03,.042,B,6,Y)
    q.tube([(-3.81,y+v,z) for v,z in [(-.037,.695),(-.079,.571),(-.067,.523),(-.033,.503),(.033,.503),(.067,.523),(.079,.571),(.037,.695)]],.022,B,10)

def rear(q):
    # Three hinged grille doors, staggered vanes with a dark exhaust core.
    q.box(-3.787,0,1.074,.1,2.128,.616,S,.017)
    q.box(-3.823,0,1.4,.102,2.16,.061,P,.011)
    for j in (-1,0,1):
        y=j*.721
        w=.609 if j else .807
        q.box(-3.849,y,1.073,.073,w,.587,P,.013)
        q.box(-3.887,y,1.075,.021,w-.053,.529,K,.005)
        for i in range(15 if j else 17):
            z=.836+(.476/(14 if j else 16))*i
            q.box(-3.897,y,z,.049,w-.064,.014,(B if i in (0,16) else D) if not j else S,0,ry(.499))
            if j:q.box(-3.916,y,z+.01,.012,w-.068,.007,P)
        for k in (-1,1):
            q.box(-3.919,y+k*(.113 if j else .149),1.076,.033,.023,.539,S if j else B,.005)
            q.box(-3.908,y+k*(w*.5-.015),1.08,.038,.033,.555,P,.005)
            for z in (.847,1.294):q.bolt((-3.929,y+k*(w*.5-.015),z),(-1,0,0),.009)
        for t in (.79,1.349):
            q.box(-3.917,y,t,.033,w-.018,.028,L,.005)
        if j:
            for z in (.879,1.265):
                q.box(-3.925,y+j*.246,z,.037,.133,.068,P,.006)
                q.cyl(-3.933,y+j*.298,z,.101,.023,S,12)
                q.cyl(-3.933,y+j*.298,z,.124,.012,B)
                q.bolt((-3.944,y+j*.208,z),(-1,0,0),.011)
            q.tube([(-3.926,y-j*.23,1.046),(-3.95,y-j*.23,1.062),(-3.95,y-j*.23,1.147),(-3.926,y-j*.23,1.163)],.008,L)
    for s in (-1,1):
        y=s*1.48
        q.box(-3.794,y,1.293,.093,.637,.2,P,.011)
        q.side([(-3.868,1.212),(-3.866,1.193),(-3.842,.932),(-3.822,.939),(-3.837,1.212)],y,.621,'rubber')
        q.box(-3.855,y,1.207,.037,.635,.063,S,.005)
        for u in (-.258,-.127,0,.127,.258):q.bolt((-3.874,y+u,1.209),(-1,0,0),.009)
        q.box(-3.862,y,1.322,.09,.34,.168,S,.015)
        q.box(-3.911,y,1.32,.037,.284,.136,D,.013)
        q.box(-3.933,y,1.349,.021,.182,.041,'red',.008)
        for u in (-.061,0,.061):
            q.box(-3.933,y+u,1.292,.019,.039,.033,'red' if u else 'amber',.005)
        q.tube([(-3.935,y+u,z) for u,z in [(-.158,1.26),(-.158,1.382),(-.135,1.406),(.135,1.406),(.158,1.382),(.158,1.26)]],.011,P)
        q.cyl(-3.857,y+s*.225,1.32,.033,.044,B,14,X)
        q.cyl(-3.878,y+s*.225,1.32,.018,.036,'red',18,X)
        q.box(-3.682,y,1.414,.251,.625,.028,P,.005)
        q.eye((-3.717,s*1.125,1.477),Y,Z,.043,.015,P)
        q.box(-3.701,s*1.125,1.43,.064,.163,.034,S,.004)
        q.rod((-3.73,s*1.02,.784),(-3.38,s*1.02,.467),.007,S)
    q.box(-3.677,0,.666,.162,.268,.104,S,.012,ry(.698))
    q.box(-3.777,0,.649,.218,.217,.071,P,.008)
    q.cyl(-3.838,0,.698,.194,.042,D,16)
    q.cyl(-3.838,0,.789,.049,.052,P,16)
