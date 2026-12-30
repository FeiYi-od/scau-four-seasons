# SPDX-License-Identifier: GPL-3.0-only
"""Bell UH-1H / utility airframe, early tail rotor and skid landing gear.
Procedural original surfaces. Dimensions in metres, +X nose and +Y port.
"""
import bpy
from math import sin, cos, tau, pi, atan2
from mathutils import Vector as V, Matrix as M
from forge import mat, node, custom

P='olive'; L='ODlight'; S='ODshade'; D='dark'; B='bolt'; K='black'; E='steel'
G='window'; T='tire'; F='frame'; W='white'; A='yellow'; R='red'
def palette():
    custom(L,'69704c',.20,.55);custom(S,'3e452f',.17,.64)
    custom('antiglare','232922',.08,.78);custom('rubberseal','202421',.05,.78)
    custom('copper','976338',.61,.36);custom('gun','414747',.72,.38)
    custom('pipe','abadad',.69,.27);custom('burn','574b43',.75,.48)
    custom('case','596562',.54,.51);custom('service','cbc7a7',.15,.63)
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


    def patch(self,rows,m=P,smooth=True,reverse=False):
        i=len(self.v);n=len(rows[0])
        for j,row in enumerate(rows):
            self.v.extend(row)
            if not j:continue
            for k in range(i,i+n-1):
                f=(k,k+1,k+n+1,k+n)
                self.face(f[::-1] if reverse else f,m,smooth)
            i+=n
    def lathe(self,x,y,z,profile,m,n=28):
        circ=[(cos(tau*k/n),sin(tau*k/n)) for k in range(n)]
        self.loft([[(x+u,y+r*c,z+r*s) for c,s in circ] for u,r in profile],m,True)
    def rivet(self,p,n,r=.0068,m=L):
        p=V(p);n=V(n)
        self.rod(p-n*.0009,p+n*.003,r,m,7,r*.77)
    def rail(self,a,b,r,n=(0,0,1),m=L):
        u=V(a);v=V(b)
        for t in span(0,1,max(2,round((u-v).length/r)+1)):
            self.rivet(u+(v-u)*t,n,.0062,m)

def rounded(cx,cy,a,b,r,n=5):
    return [(cx+u+(r*cos((i+t)*pi*.5)),cy+v+(r*sin((i+t)*pi*.5)))
        for i,(u,v) in enumerate(((a-r,b-r),(-a+r,b-r),(-a+r,-b+r),(a-r,-b+r)))
        for t in span(0,1,n)]

def doorframe(q,x,z,w,h,ox,oz,ow,oh,r,y,d,s,glass=G):
    # Closed perimeter extrusions around a genuinely open aperture.
    a=rounded(x,z,w/2,h/2,.014)
    b=rounded(ox,oz,ow/2,oh/2,r)
    outer=[(u,s*y,v) for u,v in a]
    inner=[(u,s*y,v) for u,v in b]
    rear=[(u,s*(y-d),v) for u,v in a]
    sill=[(u,s*(y-d),v) for u,v in b]
    for m,p,t in [(P,inner,outer),(S,outer,rear),('case',rear,sill),('rubberseal',sill,inner)]:
        q.patch([p+p[:1],t+t[:1]],m,False,s<0)
    q.tube(inner+inner[:1],.015,T,10)
    q.tube(sill+sill[:1],.017,'gun',10)
    q.tube(outer+outer[:1],.0045,S,6)
    strip=[(u,s*(y-.009),v) for u,v in rounded(ox,oz,ow/2-.006,oh/2-.006,r-.005)]
    q.tube(strip+strip[:1],.009,L)
    i=len(q.v);q.v.extend(strip)
    q.face(tuple(range(i,i+len(strip)))[::(-s)],glass)
    for z0 in (z+h*.5-.035,z-h*.5+.035):
        q.rail((x-w*.5+.041,y*s,z0),(x+w*.5-.041,y*s,z0),.082,(0,s,0))

def handle(q,x,y,z,s):
    q.cyl(x,y*s,z,.022,.036,S,18,Y)
    q.cyl(x,(y+.017)*s,z,.031,.019,E,12,Y)
    q.box(x-.046,(y+.033)*s,z+.01,.131,.023,.023,D,.008,ry(.16))
    q.box(x-.047,(y-.081)*s,z+.012,.137,.024,.027,T,.008,ry(-.22))
    q.cyl(x,(y-.057)*s,z,.045,.025,B,14,Y)
    q.cyl(x,(y-.093)*s,z,.014,.012,R,10,Y)

def cargo(q,parent,s):
    side='L' if s>0 else 'R'
    root=node('CargoDoor_'+side,parent)
    a=Surface()
    for x in (-.946,.006):
        doorframe(a,x,1.485,.953,1.420,x,1.701,.828,.798,.105,1.186,.041,s)
        a.box(x,s*1.134,1.044,.865,.019,.405,'case',.007)
        for u in (-.2,.2):
            a.side(rect(x+u,1.048,.179,.142,.051),s*1.123,.006,'gun')
            a.side(rect(x+u,1.048,.165,.127,.049),s*1.118,.006,'case')
        a.rail((x-.41,s*1.187,1.247),(x+.41,s*1.187,1.247),.063,(0,s,0))
    a.box(-.47,s*1.188,1.492,.021,.008,1.36,P,.002)
    for x in (-1.371,.432):
        a.box(x,s*1.189,1.48,.037,.014,1.394,P,.004)
        a.rail((x,s*1.196,.85),(x,s*1.196,2.109),.084,(0,s,0))
        for z in (.801,2.171):
            a.box(x,s*1.174,z,.107,.072,.049,S,.005)
            a.cyl(x,s*1.149,z,.065,.023,D,10,Y)
    handle(a,.313,1.189,1.196,s)
    a.box(-1.237,s*1.188,.935,.165,.004,.068,K)
    for i in range(3):a.box(-1.25,s*1.191,.955-i*.018,.112+.012*(i%2),.003,.005,'service')
    a.finish('Cabin_sliding_panel_'+side,root)
    # Hinged forward utility leaf and aircraft commander's split side window.
    doorframe(q,.861,1.495,.735,1.411,.858,1.697,.577,.798,.086,1.16,.043,s)
    doorframe(q,1.903,1.493,1.269,1.405,1.902,1.682,1.136,.865,.096,1.16,.047,s)
    q.box(1.907,s*1.15,1.685,.032,.04,.858,P,.003)
    q.box(1.929,s*1.134,1.684,.012,.021,.848,'gun',.004)
    q.box(1.961,s*1.115,1.412,.099,.023,.031,D,.004)
    for x in (.497,1.246,2.535):
        q.box(x,s*1.122,1.496,.043,.068,1.477,P,.006)
        q.box(x,s*1.091,1.496,.053,.013,1.433,'gun',.004)
    for x in (1.202,2.504):
        for z in (.885,1.155,2.122):
            q.box(x,s*1.166,z,.087,.015,.062,S,.005)
            q.cyl(x+.034,s*1.176,z,.088,.015,L,10)
            q.cyl(x+.034,s*1.176,z,.104,.006,E,8)
            for v in (-.018,.018):q.rivet((x-.025,s*1.173,z+v),(0,s,0))
    for x in (.601,1.459):handle(q,x,1.16,1.154,s)
    letters(q,'UH-1H',(.85,1.163,1.058),s,.076,.293,K)
    letters(q,'U.S. ARMY',(.85,1.163,.961),s,.041,.308,K)
    letters(q,'RESCUE',(1.657,1.164,1.075),s,.033,.18,A)
    q.side([(1.421,1.076),(1.484,1.04),(1.484,1.063),(1.545,1.063),(1.545,1.088),(1.484,1.088),(1.484,1.107)],1.164*s,.003,A)
    for z in (.893,.928,.963):
        q.box(1.67,1.163*s,z,.241 if z==.928 else .22,.003,.011,S)
    # Hinge pads, window tracks and crew access labels.
    for x in (1.304,1.876,2.445):
        q.rail((x,s*1.161,.835),(x,s*1.161,1.136),.052,(0,s,0))
    q.box(1.903,s*1.148,1.249,1.092,.032,.022,'gun',.005)
    q.box(1.898,s*1.131,2.101,1.091,.03,.023,'gun',.005)
    q.cyl(1.916,s*1.114,1.42,.013,.018,E,10,Y)
    q.cyl(1.916,s*1.106,1.42,.013,.009,B,8,Y)
    for x,w in [(.861,.621),(1.906,1.127)]:
        q.box(x,s*1.104,.994,w,.025,.333,'gun',.009)
        q.box(x,s*1.088,.996,w-.067,.009,.268,'case',.004)
        q.rail((x-w*.48,s*1.16,1.176),(x+w*.48,s*1.16,1.176),.071,(0,s,0))
        for v in (-1,1):
            q.box(x+v*w*.406,s*1.074,.992,.033,.026,.29,'gun',.007)
    for z in (.75,2.229):
        q.box(-1.254,s*1.158,z,3.526,.075,.047,S,.007)
        q.box(-1.254,s*1.194,z+.01,3.534,.023,.018,L,.004)
        for x in (-2.917,-2.41,-1.866,-1.472,.414):
            if x < -1.8:
                a=.41 if x<-2.5 else .727 if x<-2 else .935
                q.rod((x,s*a,z+(.137 if z<1 else -.183)),(x,s*1.154,z),.022,P,10)
            q.box(x,s*1.124,z,.088,.117,.067,P,.008)
            q.rivet((x,s*1.182,z),(0,s,0),.014,B)
    for x in (1.243,-1.436):
        q.tube([(x,s*y,z) for y,z in [(1.104,1.11),(1.073,1.131),(1.059,1.151),(1.059,1.375),(1.073,1.398),(1.104,1.411)]],.012,T,10)

def hull(q):
    # Aft fairing and transmission support. Stations arrive from the boom
    # with elliptic sections, becoming square with generous chines at the cabin.
    stations=[(-3.65,1.43,.513,.494,.89),(-3.38,1.414,.601,.573,.84),(-3.08,1.415,.72,.703,.78),(-2.81,1.41,.863,.78,.72),(-2.388,1.402,1.037,.904,.57),(-2.05,1.398,1.119,.956,.42),(-1.756,1.396,1.151,.99,.326),(-1.492,1.395,1.154,1.002,.255)]
    def ring(x,z,w,h,p):
        fn=lambda f:(-1 if f<0 else 1)*abs(f)**p
        return [(x,w*fn(cos(a)),z+h*fn(sin(a))) for a in [tau*j/48 for j in range(48)]]
    q.loft([ring(*sec) for sec in stations],P,True)
    for sec in stations[1:-1:2]:
        pts=ring(*sec);q.tube(pts+pts[:1],.005,S,6)
    # Underfloor tank bay, rounded bottom chines, flat cabin floor.
    sec=[(-1.48,.776),(-1.48,.651),(-1.422,.534),(-1.281,.448),(-1.092,.408),(-.776,.393),(.776,.393),(1.092,.408),(1.281,.448),(1.422,.534),(1.48,.651),(1.48,.776)]
    sec=[(y*.783,z) for y,z in sec]
    q.loft([[(x,y,z) for y,z in sec] for x in (-1.523,2.54)],P,True)
    q.box(.516,0,.761,4.057,2.274,.028,'case')
    for s in (-1,1):
        q.box(.517,s*1.146,.763,4.054,.053,.047,P,.008)
        q.rail((-1.421,s*1.154,.704),(2.489,s*1.154,.704),.086,(0,s,0))
        for x in (-1.29,-.54,.174,1.12,1.391,2.31):
            q.tube([(x,s*y,z) for y,z in sec[6:]],.0035,S,6)
        # Cockpit roof rails and curved shoulders. The central console does
        # not obstruct either of the two glazed overhead panels.
        q.loft([[(x,s*y,z) for y,z in [(.875,2.22),(.875,2.366),(.973,2.364),(1.065,2.341),(1.124,2.299),(1.16,2.236),(1.162,2.186),(1.08,2.186),(1.055,2.204),(.977,2.22)]][::-s] for x in (-1.535,2.553)],P,True)
        a=rounded(1.942,s*.578,.412,.304,.074)
        b=rounded(1.942,s*.578,.51,.334,.025)
        q.patch([[(x,y,2.365) for x,y in p+p[:1]] for p in (b,a)],P)
        q.patch([[(x,y,z) for x,y in a+a[:1]] for z in (2.365,2.222)],'gun')
        q.patch([[(x,y,2.222) for x,y in p+p[:1]] for p in (a,b)],'case')
        q.slab(a,2.35,.004,'hud')
        for z in (2.353,2.226):q.tube([(x,y,z) for x,y in a+a[:1]],.017,T)
    q.box(-.046,0,2.301,3.022,1.811,.162,P,.015)
    q.box(1.979,0,2.292,1.09,.51,.144,P,.009)
    q.box(2.488,0,2.291,.143,1.799,.145,P,.012)
    q.box(-1.501,0,1.446,.036,2.274,1.552,'case',.018)
    for s in (-1,1):
        q.box(-1.454,s*1.112,1.491,.114,.078,1.495,P,.012)
        q.box(-1.418,s*1.102,1.492,.034,.103,1.445,'rubberseal',.006)
        q.rail((-1.455,s*1.151,.811),(-1.455,s*1.151,2.169),.076,(0,s,0))
        # Aft electrical service bay skin follows the curved fuselage.
        def point(x,z,o=.002):
            left,right=next((a,b) for a,b in zip(stations,stations[1:]) if a[0]<=x<=b[0])
            k=(x-left[0])/(right[0]-left[0])
            def width(st):
                u,h,w,r,p=st
                return w*max(.01,1-abs((z-h)/r)**(2/p))**(p*.5)
            return (x,s*(width(left)*(1-k)+width(right)*k+o),z)
        for pts in (rounded(-2.067,1.494,.453,.499,.058),rounded(-2.064,1.501,.417,.465,.048)):
            path=[]
            for (x,z),(u,v) in zip(pts,pts[1:]+pts[:1]):
                path+= [point(x+(u-x)*k,z+(v-z)*k) for k in span(0,1,1+int(1+((x-u)**2+(z-v)**2)**.5/.061))[:-1]]
            q.tube(path+path[:1],.0045,S,6)
        for x in (-1.637,-2.495):
            for z in span(1.082,1.899,10):
                q.rivet(point(x,z,.004),(0,s,0),.007,L)
        for z in (1.017,1.975):
            for x in span(-2.418,-1.718,9):
                q.rivet(point(x,z,.004),(0,s,0),.007,L)
        x,y,z=point(-1.832,1.315)
        for t,r,d,m in [(0,.111,.026,S),(.012,.094,.009,B),(.02,.078,.009,D),(.027,.062,.009,P)]:
            q.cyl(x,y+t*s,z,d,r,m,24,(-.093,s,0))
        q.box(x,y+.034*s,z,.078,.021,.016,B,.003,rz(.091*s))
        for i in range(6):
            t=tau*i/6
            q.rivet(point(x+.099*cos(t),z+.099*sin(t),.013),(0,s,0),.007,E)
        q.box(-1.771,s*1.146,1.607,.248,.018,.101,S,.004,rz(.104*s))
        for z in (1.571,1.607,1.643):
            q.box(-1.771,s*1.155,z,.203,.028,.009,D,0,rz(.104*s))
        # An HT lead fairing joins the main housing and tail shaft.
    q.tube([(-3.764,0,1.949),(-3.492,0,1.969),(-3.162,0,2.087),(-2.91,0,2.219),(-2.721,0,2.277)],.067,P,14)
    q.cyl(-3.502,0,1.971,.033,.073,S,14,(.968,0,.251))

def nose(q):
    # Continuous wraparound half sections. The broad lower chin and the
    # slanted windshield are two different sets of transparent patches.
    specs=[(.4,2.77,.724),(.427,3.025,.889),(.493,3.271,1.01),(.619,3.482,1.128),(.744,3.585,1.157),(.897,3.671,1.16),(1.047,3.712,1.162),(1.174,3.694,1.162),(1.255,3.631,1.163),(1.351,3.437,1.162),(1.4,3.305,1.162),(1.601,3.17,1.162),(1.838,2.987,1.161),(2.061,2.757,1.158),(2.183,2.626,1.148),(2.251,2.589,1.103),(2.326,2.561,1.039),(2.364,2.543,.945)]
    def pt(j,t,s=1):
        z,x,w=specs[j]
        a=t*pi*.5
        return (2.538+(x-2.538)*cos(a)**.82,s*w*sin(a),z)
    for s in (-1,1):
        def arc(j,a=0,b=1):return [pt(j,t,s) for t in span(a,b,17)]
        def sector(a,b,u,v,m):
            ts=sorted({u,v}|{t for t in [0,.19,.807,.81,1,*span(0,1,31)] if u<t<v})
            q.patch([[pt(j,t,s) for t in ts] for j in range(a,b+1)],m,True,s<0)
        sector(0,4,0,1,P)
        sector(4,8,0,.19,P)
        sector(4,8,.19,.807,G)
        sector(4,8,.807,1,P)
        sector(8,10,0,.81,'antiglare')
        sector(8,10,.81,1,P)
        sector(10,14,0,1,G)
        sector(14,17,0,1,P)
        for j in (4,8):q.tube(arc(j,.19,.807),.023,S,10)
        for t in (.19,.807):q.tube([pt(j,t,s) for j in range(4,9)],.025,P,10)
        for j in (10,14):
            q.tube(arc(j),.034,T,12)
            q.tube([V(v)+V((.017,.014*s,.009 if j==14 else -.012)) for v in arc(j)],.029,P,10)
        # Lower tubular corner posts continue the pilot door frame.
        q.tube([pt(j,1,s) for j in range(3,16)],.033,P,10)
        pts=[pt(j,.563,s) for j in range(10,15)]
        q.tube(pts,.028,'gun',10)
        q.tube([V(p)+V((.013,s*.015,0)) for p in pts],.021,P,10)
        # Windscreen wipers, parked low along each screen.
        q.cyl(2.628,s*.233,2.217,.075,.033,D,14,X)
        q.tube([(2.667,s*.233,2.22),(2.714,s*.224,2.153),(3.081,s*.122,1.786),(3.221,s*.141,1.598)],.009,'gun')
        q.rod((3.246,s*.14,1.543),(3.072,s*.12,1.808),.012,T)
        q.rail(pt(2,.05,s),pt(2,.23,s),.059,(0,0,-1))
        q.tube(arc(3),.0035,S,6)
        # Forward footwell and side step.
        q.slab([(2.52,0),(2.52,s*1.149),(2.8,s*1.095),(3.19,s*.849),(3.255,0)],.702,.07,'case')
        q.box(2.801,s*.683,.779,.35,.424,.022,T,.006)
    q.tube([pt(j,0) for j in range(10,16)],.041,'gun',12)
    q.tube([V(pt(j,0))+V((.024,0,.018)) for j in range(10,16)],.033,P,12)
    for j in (0,17):
        a=[pt(j,t) for t in span(-1,1,37)]
        k=len(q.v);q.v.extend(a);q.face(tuple(range(k,k+len(a)))[::(-1 if j==0 else 1)],P)
    # Lap joints and fasteners trace the access cover and windscreen base.
    for s in (-1,1):
        for t in span(.035,.969,19):
            p=pt(8,t,s)
            q.rivet(p,(cos(pi*.5*t),s*sin(pi*.5*t),.43),.0065,B)
        q.tube([pt(j,.144,s) for j in range(3,9)],.0035,S,6)
        for j in (4,5,6,7):
            q.rivet(pt(j,.126,s),(1,.107*s,0),.008,B)
        q.tube([(2.566,s*.874,2.202),(2.513,s*.873,2.196),(2.406,s*.873,2.183),(2.31,s*.873,2.18)],.014,'gun',10)
    q.box(3.699,0,1.026,.036,.178,.092,S,.009)
    q.cyl(3.727,0,1.033,.035,.036,'gun',16,X)
    q.cyl(3.302,0,.481,.114,.097,'gun',22,(.47,0,-.883))
    q.cyl(3.334,0,.423,.016,.083,'lamp',22,(.47,0,-.883))

def letters(q,words,center,s,height,width,m,warp=None):
    # Local vector type projected onto the conical tail or a door.
    font=bpy.data.curves.new('Airframe stencil','FONT')
    font.body=words;font.align_x='CENTER';font.align_y='CENTER'
    font.space_character=1.1;font.resolution_u=3
    o=bpy.data.objects.new('Temp stencil',font)
    bpy.context.collection.objects.link(o)
    dg=bpy.context.evaluated_depsgraph_get()
    tmp=o.evaluated_get(dg);me=tmp.to_mesh()
    pts=[v.co for v in me.vertices]
    if pts:
        lo=min(p.x for p in pts);hi=max(p.x for p in pts)
        low=min(p.y for p in pts);high=max(p.y for p in pts)
        base=len(q.v)
        for p in pts:
            u=(p.x-(lo+hi)*.5)/(hi-lo)*width
            v=(p.y-(low+high)*.5)/(high-low)*height
            x=center[0]-s*u;z=center[2]+v
            q.v.append(warp(x,v) if warp else (x,s*center[1],z))
        if warp:
            # Short chords keep stencil strokes outside the tapered skin.
            mid={}
            def fa(i,j,k):
                (a,b,c)=max([(i,j,k),(j,k,i),(k,i,j)],key=lambda abc:abs(q.v[abc[0]][2]-q.v[abc[1]][2]))
                if abs(q.v[a][2]-q.v[b][2])<.063:
                    q.face((i,j,k),m);return
                pair=(min(a,b),max(a,b))
                if pair not in mid:
                    x=(q.v[a][0]+q.v[b][0])*.5
                    z=(q.v[a][2]+q.v[b][2])*.5
                    mid[pair]=len(q.v)
                    q.v.append(warp(x,z-warp(x,0)[2]))
                v=mid[pair]
                fa(a,v,c);fa(v,b,c)
            for tri in me.loop_triangles:fa(*(base+k for k in tri.vertices))
        else:
            for tri in me.loop_triangles:q.face(tuple(base+k for k in tri.vertices),m)
    tmp.to_mesh_clear();bpy.data.objects.remove(o,do_unlink=True);bpy.data.curves.remove(font)

def skid(q):
    for s in (-1,1):
        y=1.25*s
        path=[(-1.998,y,.129),(-1.949,y,.080),(-1.863,y,.055),(-1.711,y,.053),(1.986,y,.053),(2.222,y,.068),(2.413,y,.116),(2.553,y,.194),(2.672,y,.301),(2.731,y,.405)]
        q.tube(path,.053,'gun',18)
        q.rod(path[-2],path[-1],.055,P,18,.051)
        q.cyl(-1.981,y,.12,.018,.048,E,14,(.64,0,.768))
        for x in (-1.33,1.486):
            q.tube([(x,s*t,z) for t,z in [(.49,.504),(.773,.497),(.923,.472),(1.024,.433),(1.114,.369),(1.173,.282),(1.222,.179),(1.251,.079)]],.064,'gun',16)
            q.box(x,y,.074,.206,.141,.101,S,.018)
            for dx in (-.08,.08):
                q.cyl(x+dx,y,.063,.049,.066,P,14,X)
                q.bolt((x+dx,y,.124),r=.012,m=E)
            q.cyl(x,s*.843,.488,.137,.091,S,12,Y)
            for t in (-.093,.093):
                q.box(x+t,s*.759,.433,.032,.227,.06,D,.006)
        for x in (-1.799,-.91,.748,1.862):
            q.box(x,y,.008,.278,.069,.016,E,.004)
        for x in (-1.167,.264,1.931):
            q.tube([(x,s*t,z) for t,z in [(.955,.474),(1.106,.389),(1.242,.335),(1.345,.335)]],.017,P,10)
        q.box(.357,s*1.323,.350,3.348,.14,.042,S,.01)
        q.box(.357,s*1.323,.374,3.313,.13,.012,T,.005)
        for x in span(-1.219,1.921,18):q.box(x,s*1.323,.382,.014,.121,.006,D)
        q.rail((-1.245,s*1.393,.35),(1.97,s*1.393,.35),.154,(0,s,0))
        # Red port and green starboard position lights.
        q.box(.962,s*1.172,.663,.207,.061,.092,S,.021)
        q.rod((.962,s*1.198,.663),(.962,s*1.237,.663),.042,'ledRed' if s>0 else 'ledGreen',16,.031)
        q.box(.962,s*1.21,.708,.142,.087,.013,P,.004)
    q.cyl(-.089,0,.384,.054,.15,'gun',18)
    q.box(-.089,0,.345,.161,.096,.077,E,.013)
    q.tube([(.01,0,.37),(-.043,0,.293),(-.095,0,.268),(-.141,0,.286),(-.153,0,.331)],.022,B,10)
    for x in (1.733,-1.038):
        q.box(x,0,.387,.212,.199,.019,S,.008)
        q.side([(x-.078,.383),(x-.145,.212),(x-.108,.218),(x+.096,.383)],0,.028,T)

def boom(q):
    def sz(x):
        t=(x+8.235)/4.828
        return .174+.359*t,1.976-.568*t
    def pos(x,t,extra=0):
        r,z=sz(x)
        return (x,(r+extra)*cos(t),z+(r+extra)*sin(t))
    xs=[-8.341,-8.162,-7.961,-7.905,-7.688,-7.636,-7.411,-6.972,-6.539,-6.162,-5.193,-4.121,-3.651,-3.396]
    q.loft([[pos(x,tau*k/44) for k in range(44)] for x in xs],[A if i in (3,5) else P for i in range(len(xs)-1)],True)
    for x in (-8.11,-7.411,-6.952,-6.124,-5.169,-4.202,-3.773,-3.522):
        r,z=sz(x)
        q.eye((x,0,z),Y,Z,r,.006,S)
        for j in range(14):
            a=j*tau/14
            q.rivet(pos(x+.02,a,.001),(0,cos(a),sin(a)),.005,L)
    for k in (-1,1):
        for j in (.33,2.813):
            q.rod(pos(-8.21,k*j),pos(-3.441,k*j),.0035,S,6)
    # Shaft fairings arch over the upper spine and terminate at the fin gearbox.
    for x0,x1 in zip(xs[::2],xs[2::2]):
        p=V(pos(x0,pi/2));t=V(pos(x1,pi/2));v=(t-p).normalized()
        q.rod(p+V((0,0,.009))+v*.004,t+V((0,0,.009))-v*.004,.07,P,14)
        q.rod(p+V((0,0,.009)),p+V((0,0,.009))+v*.031,.075,S,14)
    for s in (-1,1):
        def project(x,v):
            r,z=sz(x);dz=.024+v
            return (x,s*((r*r-dz*dz)**.5+.006),z+dz)
        letters(q,'UNITED STATES ARMY',(-5.041,0,0),s,.145,2.328,K,project)
        # Stabilizer, sweep and local airfoil thickness.
        def wing(y,w,x,k):
            return [(x+w*u,s*y,1.844+k*v-.053*u) for u,v in [(1,0),(.94,.46),(.77,.87),(.61,1),(.37,.82),(.18,.47),(.024,.152),(0,0),(.04,-.102),(.38,-.62),(.66,-.706),(.91,-.43)]][::(-s)]
        q.loft([wing(*a) for a in [(.151,.575,-6.974,.055),(.312,.565,-6.971,.052),(1.25,.474,-6.93,.044),(1.388,.47,-6.928,.043),(1.42,.454,-6.92,.038)]],[S,P,P,A],True)
        q.cyl(-6.674,s*.281,1.837,.202,.102,P,16,Y)
        q.rod((-6.854,s*.264,1.752),(-6.514,s*.726,1.798),.014,'gun')
        q.cyl(-6.664,s*1.416,1.84,.041,.027,'ledRed' if s>0 else 'ledGreen',12,Y)
    # Swept vertical stabilizer with a thicker leading fillet.
    sections=[(1.77,-8.465,-7.671,.077),(1.967,-8.631,-7.448,.141),(2.16,-8.699,-7.515,.143),(2.394,-8.792,-7.712,.126),(2.962,-8.967,-8.071,.101),(3.27,-9.045,-8.269,.084),(3.382,-9.042,-8.343,.068)]
    def fin(z,a,b,w):
        return [(a+u*(b-a),w*v,z) for u,v in [(1,0),(.958,.452),(.81,.828),(.621,1),(.375,.814),(.08,.28),(0,.115),(0,-.115),(.08,-.28),(.375,-.814),(.621,-1),(.81,-.828),(.958,-.452)]]
    q.loft([fin(*st) for st in sections],P,True)
    for s in (-1,1):
        q.side([(-8.812,2.93),(-8.238,2.93),(-8.131,2.76),(-8.721,2.76)],s*.106,.007,S)
        letters(q,'0-17652',(-8.479,.112,2.847),s,.103,.433,K)
        q.side([(-8.488,2.355),(-8.013,2.355),(-7.955,2.454),(-8.488,2.454),(-8.488,2.517),(-8.665,2.403),(-8.488,2.292)],s*.133,.006,R)
        letters(q,'DANGER',(-8.259,.139,2.403),s,.067,.374,W)
    q.cyl(-8.743,0,3.17,.477,.138,S,24,Y)
    q.cyl(-8.743,.238,3.17,.152,.099,'gun',18,Y)
    q.cyl(-8.743,.326,3.17,.151,.056,E,16,Y)
    q.cyl(-8.69,0,3.397,.047,.073,'gun',18)
    q.cyl(-8.69,0,3.453,.072,.048,'ledRed',18)
    q.tube([(-8.104,0,1.811),(-8.338,0,1.618),(-8.61,0,1.379),(-8.813,0,1.251),(-9.087,0,1.165),(-9.204,0,1.18)],.023,'gun',12)
    q.rod((-8.61,0,1.379),(-7.929,0,1.746),.013,P)
    q.cyl(-8.554,0,1.884,.127,.053,'lamp',16,X)
    # Aft VHF whip and HF wire stand-offs.
    q.rod((-4.011,0,1.936),(-4.306,0,2.417),.0125,D,8,.004)
    for x in (-4.19,-6.854,-7.941):q.rod(pos(x,-pi/2),V(pos(x,-pi/2))-V((0,0,.128)),.011,S)
    q.tube([V(pos(x,-pi/2))-V((0,0,.126)) for x in (-4.19,-6.854,-7.941)],.003,D,6)

def turbine(q):
    # T53 core, compressor cases, accessory drive and canted tailpipe.
    z=2.735
    profile=[(-2.72,.227),(-2.661,.247),(-2.53,.256),(-2.401,.274),(-2.374,.313),(-2.17,.316),(-2.052,.31),(-1.88,.309),(-1.851,.32),(-1.779,.319),(-1.688,.276),(-1.402,.253),(-1.381,.268),(-1.349,.266),(-1.201,.218),(-1.19,.161),(-1.149,.151),(-1.124,.11),(-1.109,.109)]
    q.lathe(0,0,z,profile,['burn','burn',D,E,'burn','burn','gun',E,'case',E,'case',D,E,'pipe','case',D,E,'pipe'],42)
    for x,r,w,m in [(-2.582,.267,.036,E),(-2.41,.305,.029,'burn'),(-2.333,.327,.017,'pipe'),(-2.169,.328,.019,E),(-1.97,.323,.027,E),(-1.801,.335,.014,'pipe'),(-1.661,.288,.021,E),(-1.524,.277,.014,B),(-1.344,.274,.028,E)]:
        q.cyl(x,0,z,w,r,m,36,X)
        if x in (-2.333,-1.801,-1.344):
            for k in range(16):
                a=k*tau/16
                q.cyl(x,(r-.011)*cos(a),z+(r-.011)*sin(a),w+.013,.009,B,6,X)
    # Individual igniters, cooling ducts and fuel manifold follow the core.
    for k in range(12):
        a=k*tau/12
        def at(x,r):return (x,r*cos(a),z+r*sin(a))
        q.rod(at(-2.027,.31),at(-2.027,.346),.029,B,8)
        q.rod(at(-2.027,.342),at(-2.027,.374),.02,'pipe',10)
        q.tube([at(x,r) for x,r in [(-2.027,.37),(-1.975,.389),(-1.886,.39),(-1.724,.368),(-1.678,.313),(-1.657,.286)]],.008,'copper')
        q.rod(at(-2.38,.304),at(-2.185,.317),.011,'pipe',8)
    for s in (-1,1):
        q.box(-1.526,s*.303,2.594,.283,.204,.204,'case',.03)
        q.cyl(-1.538,s*.405,2.591,.067,.081,'gun',18,Y)
        q.cyl(-1.538,s*.444,2.591,.038,.055,E,18,Y)
        q.cyl(-1.538,s*.468,2.591,.019,.031,B,6,Y)
        q.cyl(-2.172,s*.351,2.512,.29,.071,'case',20,X)
        q.cyl(-2.172,s*.351,2.512,.195,.073,E,20,X)
        for i in range(3):
            y=s*(.36+i*.029)
            q.tube([(-2.356,y,2.54),(-2.313,y,2.715),(-2.268,y,2.831+i*.031),(-2.183,y,2.853+i*.031),(-1.768,y,2.88+i*.026),(-1.69,y,2.827+i*.022),(-1.616,y,2.643)],.0095,('pipe','copper',K)[i])
        q.tube([(-1.503,s*.413,2.64),(-1.327,s*.434,2.67),(-1.24,s*.433,2.781),(-1.214,s*.407,2.875),(-1.193,s*.251,2.953),(-1.18,s*.161,2.868)],.021,T,12)
        q.tube([(-1.361,s*.341,2.555),(-1.246,s*.32,2.514),(-.919,s*.321,2.509),(-.776,s*.228,2.62),(-.655,s*.167,2.69)],.021,'pipe',10)
        for x in (-2.4,-1.79,-1.315):
            q.rod((x,s*.188,2.666),(x-.045,s*.482,2.383),.027,'gun')
            q.box(x-.045,s*.479,2.395,.118,.155,.047,E,.008)
            for u in (-.038,.038):q.bolt((x-.045+u,s*.507,2.417),r=.012,m=E)
    # Hollow rolled lip, heat-discoloured shell and dark annular recess.
    sections=[(-2.536,.26,2.735),(-2.739,.292,2.735),(-2.855,.303,2.735),(-3.053,.299,2.736),(-3.157,.296,2.754),(-3.168,.303,2.757),(-3.196,.305,2.76),(-3.198,.288,2.76),(-3.137,.281,2.751),(-2.945,.28,2.735),(-2.747,.262,2.735)]
    q.loft([[(x,r*cos(a),h+r*sin(a)) for a in span(0,-tau,45)[:-1]] for x,r,h in sections],['gun',E,'burn','burn',E,E,'pipe','burn',D,K],True,False)
    q.cyl(-2.756,0,z,.016,.269,K,36,X)
    q.rod((-2.873,0,z),(-2.76,0,z),.044,D,16,.095)
    for k in range(8):
        a=k*tau/8
        q.rod((-2.79,.072*cos(a),z+.072*sin(a)),(-2.759,.25*cos(a+.179),z+.25*sin(a+.179)),.012,D)

def service_bay(q):
    # Exposed air intake ducts, split firewall, oil reservoir and drive couplings.
    for s in (-1,1):
        q.box(-1.123,s*.327,2.768,.024,.379,.708,'case',.011)
        q.box(-1.123,s*.541,2.733,.032,.061,.638,'pipe',.005)
        for z in span(2.46,3.03,8):q.rivet((-1.123,s*.572,z),(0,s,0),.0085,E)
        q.box(-1.123,s*.11,3.006,.034,.224,.188,'case',.009)
        q.box(-1.123,s*.11,2.505,.034,.224,.145,'case',.009)
        for t in (.162,.479):
            q.box(-1.139,s*t,2.823,.026,.021,.482,F,.006)
        q.rod((-1.074,s*.179,2.885),(-.701,s*.435,2.821),.132,'case',22,.105)
        q.rod((-.791,s*.372,2.838),(-.744,s*.41,2.826),.131,E,24,.123)
        q.box(-.749,s*.448,2.801,.382,.168,.311,'gun',.026)
        q.box(-.749,s*.532,2.8,.318,.027,.245,K,.01)
        for i in range(6):
            for j in range(4):
                x=-.873+i*.049;z=2.719+.053*j
                q.cyl(x,s*.55,z,.048,.022,'case',10,Y)
                q.cyl(x,s*.575,z,.004,.017,K,10,Y)
                q.cyl(x,s*.579,z,.008,.008,E,8,Y)
        q.box(-.746,s*.445,2.621,.395,.179,.043,'case',.007)
        for j in range(2):
            y=.477+j*.035
            q.tube([(-1.454,s*y,2.596),(-1.418,s*y,2.524),(-1.379,s*y,2.492+j*.043),(-.421,s*y,2.492+j*.043),(-.365,s*y,2.573),(-.327,s*.433,2.671)],.011,('pipe','copper')[j],10)
        for x in (-.991,-.653,-.496):
            q.box(x,s*.495,2.512,.026,.078,.088,B,.007)
            q.bolt((x,s*.533,2.515),(0,s,0),.009,E)
        q.tube([(-2.575,s*.22,2.536),(-2.558,s*.371,2.486),(-2.502,s*.47,2.464),(-2.082,s*.441,2.464),(-1.836,s*.407,2.504),(-1.652,s*.331,2.585)],.016,T,10)
        q.box(-2.412,s*.424,2.461,.052,.145,.063,B,.006)
        q.rod((.346,s*.401,2.978),(.346,s*.401,2.523),.071,'gun',16)
        q.cyl(.346,s*.401,2.738,.354,.074,E,16)
        for z in (2.61,2.873):q.cyl(.346,s*.401,z,.033,.081,'gun',16)
        q.rod((.346,s*.401,2.977),(.346,s*.401,3.024),.066,B,12,.029)
        q.tube([(.346,s*.401,3.023),(.278,s*.366,3.072),(.164,s*.247,3.071),(.087,s*.168,3.03)],.011,B,8)
    # The accessory side includes a small extinguisher cylinder with straps.
    q.lathe(0,.498,2.69,[(-2.472,.022),(-2.436,.048),(-2.401,.063),(-2.367,.069),(-2.103,.07),(-2.069,.063),(-2.032,.037),(-2.016,.025)],R,18)
    for x in (-2.351,-2.135):
        q.cyl(x,.498,2.69,.033,.075,E,18,X)
        q.box(x,.443,2.678,.054,.122,.082,'gun',.009)
    q.cyl(-2.001,.498,2.69,.041,.026,B,8,X)
    q.tube([(-1.984,.496,2.69),(-1.95,.495,2.727),(-1.939,.445,2.79),(-1.938,.292,2.814)],.009,'pipe',8)
    q.box(-2.243,.568,2.69,.109,.005,.056,'service')
    for j in range(3):q.box(-2.246,.573,2.68+j*.012,.081-j*.006,.004,.004,D)
    q.cyl(-2.285,-.467,2.657,.271,.088,'case',18)
    q.cyl(-2.285,-.467,2.782,.021,.094,E,18)
    q.cyl(-2.285,-.467,2.807,.037,.041,A,8)
    q.tube([(-2.285,-.467,2.52),(-2.165,-.467,2.491),(-2.04,-.434,2.52),(-2.026,-.34,2.59)],.012,T,10)

def transmission(q):
    # Gearbox, lift links and hydraulic controls below the mast.
    q.box(-.251,0,2.404,1.242,1.12,.073,'gun',.021)
    q.cyl(-.789,0,2.732,.888,.062,'pipe',18,X)
    for x in (-1.029,-.942,-.716,-.48):
        q.cyl(x,0,2.732,.054,.094,'gun',16,X)
        q.cyl(x,0,2.732,.021,.1,B,14,X)
    for z,h,r,m in [(2.491,.104,.32,'case'),(2.551,.034,.364,E),(2.661,.183,.357,'case'),(2.763,.043,.39,'gun'),(2.832,.094,.36,'case'),(2.887,.023,.373,E),(2.947,.1,.28,'case'),(3.009,.034,.246,'gun'),(3.051,.083,.18,E),(3.113,.048,.187,'gun'),(3.169,.093,.132,'case')]:
        q.cyl(0,0,z,h,r,m,32)
    for k in range(18):
        a=tau*k/18
        q.bolt((.347*cos(a),.347*sin(a),2.899),r=.014,m=E)
        q.cyl(.351*cos(a),.351*sin(a),2.694,.218,.014,E,8)
    for s in (-1,1):
        for i in (-1,1):
            q.rod((i*.21,s*.251,2.814),(i*.476,s*.542,2.429),.032,'pipe')
            q.box(i*.48,s*.52,2.462,.106,.087,.099,'case',.01)
            q.cyl(i*.48,s*.52,2.47,.154,.026,B,10,Y)
        for j in (0,1):
            x=.229-j*.481
            q.cyl(x,s*.378,2.709,.274,.06,'pipe',16)
            q.cyl(x,s*.378,2.841,.067,.071,'gun',16)
            q.rod((x,s*.378,2.837),(x*.509,s*.12,3.352),.018,E)
            q.tube([(x,s*.383,2.579),(x-.06,s*.461,2.521),(x-.132,s*.483,2.549),(x-.173,s*.475,2.722),(x-.184,s*.411,2.792)],.012,T,8)
        q.box(.519,s*.243,2.609,.138,.283,.315,F,.014)
        for j in range(4):q.box(.519,s*.243,2.504+j*.056,.148,.294,.013,'gun')
    q.cyl(0,0,3.273,.453,.098,'pipe',22)
    for z,h,r,m in [(3.206,.027,.203,'gun'),(3.239,.037,.187,S),(3.27,.035,.167,'gun'),(3.292,.029,.153,E),(3.319,.026,.164,D),(3.357,.042,.218,'case'),(3.388,.024,.214,E)]:
        q.cyl(0,0,z,h,r,m,28)
    for t in span(0,tau,13)[:-1]:q.bolt((.187*cos(t),.187*sin(t),3.399),r=.011,m=B)

def covers(q,parent):
    # The forward mast fairing blends into the cabin roof. Side cowls hinge
    # along longitudinal roof seams, with the vents and inner stiffeners attached.
    q.box(-1.199,0,2.349,3.21,1.292,.095,P,.02)
    q.loft([[(x,w*sy,h) for sy,h in [(-1,1.95),(1,1.95),(.931,2.225),(.874,2.317),(-.874,2.317),(-.931,2.225)]] for x,w in [(-2.789,.51),(-2.521,.718),(-2.11,.786),(-1.619,.82)]],P,True)
    q.loft([[(x,y,z) for y,z in [(-.632,2.387),(.632,2.387),(.632,2.984),(.535,3.138),(.315,3.183),(-.315,3.183),(-.535,3.138),(-.632,2.984)]] for x in [-2.708,-2.679]],S)
    q.box(-2.687,0,3.119,.028,.797,.106,P,.01)
    for s in (-1,1):
        q.box(-1.103,s*.622,2.372,3.156,.133,.106,S,.014)
        q.rail((-2.652,s*.69,2.373),(.362,s*.69,2.373),.09,(0,s,0))
    def coverring(x,w,z,h):
        return [(x,w*u,z+h*v) for u,v in [(1,0),(1,.43),(.969,.64),(.9,.803),(.731,.939),(.493,.983),(.24,1),(-.24,1),(-.493,.983),(-.731,.939),(-.9,.803),(-.969,.64),(-1,.43),(-1,0)]]
    q.loft([coverring(*p) for p in [(.406,.644,2.382,.792),(.57,.634,2.379,.75),(.71,.594,2.376,.662),(.857,.533,2.373,.527),(.971,.492,2.366,.361),(1.121,.43,2.365,.189),(1.284,.288,2.36,.036)]],P,True)
    for k in range(13):
        y=(k-6)*.047
        q.tube([(1.129,y,2.558),(.979,y,2.738),(.881,y,2.884),(.84,y,2.918)],.012,D,9)
    q.box(-1.116,0,3.157,3.08,.608,.061,P,.021)
    q.box(-1.117,0,3.19,3.055,.459,.03,L,.014)
    for x in (-2.591,-2.21,-1.771,-1.126,-.668,-.32,.305):
        q.box(x,0,3.202,.021,.442,.017,P,.004)
    q.cyl(0,0,3.195,.057,.237,S,24)
    # Aft end cap around the annular exhaust, open at the center.
    for x,w,h in [(-2.697,.594,.397),(-2.902,.451,.358)]:
        outer=[(x,w*cos(t),2.748+h*sin(t)) for t in span(0,tau,37)]
        hole=[(x,.309*cos(t),2.743+.309*sin(t)) for t in span(0,tau,37)]
        if x==-2.697:first=outer
        else:q.patch([outer,first],S,True,True)
        q.patch([outer,hole],P,True,True)
    for s in (-1,1):
        side='L' if s>0 else 'R'
        pivot=(-1.818,.292*s,3.181)
        hinge=node('EngineDoor_'+side,parent,pivot)
        a=Surface()
        zj=[(.285,3.185),(.422,3.174),(.512,3.151),(.572,3.106),(.612,3.048),(.639,2.965),(.648,2.875),(.648,2.46),(.625,2.394)]
        for n,(x1,x2) in enumerate([(-2.696,-2.229),(-2.221,-1.055),(-1.047,-.495),(-.487,.411)]):
            def band(x):
                return [(x,s*y,z) for y,z in zj]+[(x,s*(y-.018),z-.014) for y,z in zj[::-1]]
            a.loft([band(x1)[::-s],band(x2)[::-s]],P,True)
            for x in (x1+.024,x2-.024):
                a.tube([(x,s*(y-.021),z-.018) for y,z in zj],.013,F,8)
                a.rail((x,s*.649,2.457),(x,s*.649,2.874),.071,(0,s,0))
            a.box((x1+x2)/2,s*.627,2.468,x2-x1-.024,.021,.054,'case',.005)
            for x in (x1+.074,x2-.074):
                a.cyl(x,s*.292,3.18,.129,.019,L,12,X)
                a.cyl(x,s*.292,3.18,.154,.009,E,8,X)
                a.box(x,s*.654,2.486,.052,.029,.074,S,.006)
                a.cyl(x,s*.675,2.499,.023,.012,B,8,Y)
            if n in (0,2,3):
                cx=(x1+x2)/2;w=x2-x1-.102
                a.side(rect(cx,2.718,w*.5,.163,.028),s*.653,.016,'gun')
                a.side(rect(cx,2.718,w*.5-.018,.146,.026),s*.663,.009,K)
                count=round(w/.032)
                for j in range(count):
                    x=cx-w*.5+.031+j*(w-.062)/(count-1)
                    a.box(x,s*.671,2.718,.01,.026,.275,S if n!=2 else D,0,rz(.52*s))
                for z in (2.653,2.784):a.box(cx,s*.674,z,w-.028,.012,.011,L)
            if n==1:
                a.box(-1.562,s*.621,2.687,.427,.013,.247,'case',.005)
                a.box(-1.562,s*.612,2.687,.376,.006,.2,'service')
                for z in range(9):
                    a.box(-1.562,s*.607,2.619+z*.016,.312-.007*(z%3),.004,.004,'gun')
                a.box(-1.562,s*.608,2.76,.372,.004,.025,R)
                a.side(rect(-1.683,2.691,.369,.173,.046),s*.65,.009,S)
                a.side(rect(-1.683,2.691,.36,.165,.041),s*.656,.008,P)
                for x in (-2.003,-1.37):
                    for z in (2.57,2.812):a.rivet((x,s*.66,z),(0,s,0),.01,B)
                a.cyl(-1.476,s*.665,2.692,.022,.073,S,20,Y)
                a.cyl(-1.476,s*.677,2.692,.011,.052,R,20,Y)
                a.cyl(-1.476,s*.689,2.692,.01,.036,P,16,Y)
                letters(a,'DANGER',(-1.796,.662,2.721),s,.047,.294,'service')
                letters(a,'HOT EXHAUST',(-1.796,.662,2.663),s,.028,.312,'service')
        a.finish('Service_cowling_'+side,hinge,pivot)
    q.box(-2.447,0,3.205,.17,.184,.061,S,.019)
    q.cyl(-2.447,0,3.264,.071,.057,'ledRed',18)
    q.cyl(-2.447,0,3.303,.016,.055,E,16)
    q.tube([(1.111,.011,2.431),(1.329,.011,2.501),(1.453,.011,2.541),(1.693,.011,2.542)],.014,P,10)
    q.cyl(1.726,.011,2.542,.171,.009,E,10,X)

def rotors(parent):
    # Main rotor grips and pitch links rotate above the stationary swashplate.
    pivot=(0,0,3.93)
    head=node('MainRotor',parent,pivot)
    q=Surface()
    for h,w,r,m in [(-.518,.046,.199,'gun'),(-.481,.031,.172,E),(-.238,.463,.074,E),(-.347,.058,.096,D),(-.239,.039,.089,'gun'),(-.129,.077,.126,'case'),(-.054,.089,.141,'gun'),(.027,.079,.127,'case'),(.086,.054,.108,B),(.146,.111,.064,E),(.214,.045,.076,'gun')]:
        q.cyl(0,0,h,w,r,m,24)
    q.box(0,0,-.034,.486,.245,.124,'gun',.036)
    q.cyl(0,0,-.011,.316,.071,'pipe',18,Y)
    q.box(0,0,.162,.125,.281,.063,'case',.015)
    # Airfoil normalized from the leading edge around the trailing edge.
    section=[(.5,0),(.494,.016),(.47,.033),(.415,.050),(.32,.06),(.2,.065),(.04,.059),(-.14,.044),(-.333,.024),(-.5,.004),(-.5,-.004),(-.304,-.024),(-.097,-.043),(.112,-.056),(.249,-.06),(.391,-.046),(.461,-.031),(.492,-.013)]
    for s in (-1,1):
        for x,r,l,m in [(.308,.08,.229,'pipe'),(.265,.104,.056,D),(.415,.098,.059,'gun'),(.558,.082,.227,E),(.645,.098,.082,'case'),(.829,.068,.369,'gun')]:
            q.cyl(s*x,0,-.022,l,r,m,20,X)
        for j in (-1,1):
            q.cyl(0,s*.157,-.008,.051,.047,B,8,Y)
            q.box(.79*s,0,j*.034,.444,.24,.034,'gun',.012)
            q.rod((.499*s,.072*j,-.021),(.933*s,.091*j,-.017),.019,'case',10)
            q.cyl(.886*s,.073*j,0,.131,.028,E,8)
        q.box(.537*s,-.155*s,-.032,.091,.276,.052,'case',.012)
        q.rod((.529*s,-.277*s,-.049),(.126*s,-.125*s,-.505),.014,'pipe',12)
        q.rod((.486*s,-.261*s,-.1),(.174*s,-.142*s,-.452),.022,'gun',10)
        q.cyl(.529*s,-.267*s,-.045,.069,.031,E,10,X)
        q.rod((.117*s,.062*s,-.104),(.161*s,-.024*s,-.475),.017,D)
        q.cyl(.117*s,.062*s,-.104,.075,.027,E,8,Y)
        # Bell stabilizer bar and damper links.
        q.rod((0,.073*s,.162),(0,1.427*s,.162),.019,E,12)
        q.cyl(0,1.347*s,.162,.241,.041,'gun',18,Y)
        q.cyl(0,1.454*s,.162,.036,.043,A,16,Y)
        q.rod((.479*s,-.185*s,-.012),(0,-.454*s,.163),.012,E,8)
        q.cyl(0,.461*s,.162,.057,.036,B,12,Y)
        q.rod((0,.304*s,.162),(-.073*s,.052*s,-.088),.017,'case',8)
        def blade(x,w,h,twist):
            return [(s*x,s*w*v,h+w*(k+v*twist)) for v,k in section]
        stations=[(.836,.162,-.013,0),(.99,.202,-.01,0),(1.201,.43,.008,.022),(1.367,.533,.013,.042),(1.59,.533,.02,.049),(2.312,.533,.043,.045),(3.71,.533,.086,.035),(5.114,.533,.116,.02),(6.615,.533,.12,.01),(7.106,.533,.103,0),(7.29,.533,.096,0),(7.315,.492,.095,0)]
        q.loft([blade(*st) for st in stations],['gun',T,'rubberseal','gun','antiglare','antiglare','antiglare','antiglare','antiglare',A,A],True)
        q.tube([(x*s,s*w*.5,h+w*twist*.5) for x,w,h,twist in stations[2:-2]],.005,B,6)
        for x in (1.011,1.113):
            q.cyl(s*x,0,.005,.084,.022,E,8)
        q.box(1.503*s,.022*s,.053,.107,.178,.003,S)
    q.finish('Teetering_hub_stabilizer_and_blades',head)
    t=node('TailRotor',parent,(-8.743,.413,3.17))
    q=Surface()
    q.cyl(0,0,0,.167,.076,E,20,Y)
    q.cyl(0,.062,0,.061,.055,D,18,Y)
    q.cyl(0,.104,0,.037,.037,B,8,Y)
    q.box(0,0,0,.409,.065,.068,'case',.013)
    for s in (-1,1):
        # +Y rotation drives a +X blade towards -Z.
        def tail(x,w):
            return [(x*s,u*w+.126*w*v,-s*v*w) for v,u in section]
        q.cyl(s*.185,0,0,.196,.037,'pipe',14,X)
        q.cyl(s*.205,0,0,.04,.051,'gun',16,X)
        q.loft([tail(x,w) for x,w in [(.251,.039),(.337,.112),(.392,.218),(.51,.218),(.901,.218),(1.015,.218),(1.117,.218),(1.219,.218),(1.287,.218),(1.2955,.183)]],['gun','gun',T,'antiglare',R,W,R,W,W],True)
        q.cyl(s*.281,0,0,.085,.016,B,8,Y)
        q.rod((s*.212,0,0),(s*.191,.02,s*.108),.015,'case',8)
        q.rod((s*.191,.02,s*.108),(0,.094,s*.046),.012,E,10)
    q.finish('Tail_hub_and_blades',t)
    return head,t

def build(parent):
    palette()
    q=Surface()
    hull(q);nose(q);skid(q)
    for s in (-1,1):cargo(q,parent,s)
    q.finish('UH1_cabin_shell_and_skids',parent)
    q=Surface();boom(q);q.finish('UH1_tailboom_and_empennage',parent)
    q=Surface();turbine(q);transmission(q);service_bay(q);q.finish('T53_turboshaft_and_main_transmission',parent)
    q=Surface();covers(q,parent);q.finish('UH1_pylon_and_enginedeck',parent)
    rotors(parent)
    return parent
