# SPDX-License-Identifier: MIT
"""South China Agricultural University · nine landmarks, in metres.
Coordinates in the design drawings of building 5 are relative to finished
ground-floor level. Ground in this mesh is 1.20 m below that datum.
"""
from math import sin, cos, pi, hypot

JADE, VERDE, EDGE, TILE = '#367463', '#336959', '#245448', '#579581'
WOOD, RED, TAN, BRICK = '#733f31', '#a7533c', '#d7af73', '#c67f61'
CREAM, IVORY, STONE, CUT = '#eee4cc', '#f6efdf', '#d6c9ae', '#b8ac97'
IRON, GLASS = '#394545', '#567073'


class _Frame:
    def __init__(self,m, x=0,y=0,a=0,sx=1,sy=1):
        self.m, self.x, self.y, self.a, self.sx,self.sy = m,x,y,a,sx,sy
        self.c,self.s=cos(a),sin(a)
    def p(self,x,y,z):
        x,y=x*self.sx,y*self.sy
        return self.x+self.c*x-self.s*y, self.y+self.s*x+self.c*y,z
    def box(self,x,y,z,w,d,h,col,a=0):
        self.m.box(*self.p(x,y,z),w*self.sx,d*self.sy,h,col,self.a+a)
    def cylinder(self,x,y,z,r,h,col,n=12):
        self.m.cylinder(*self.p(x,y,z),r*self.sx,h,col,n)
    def face(self,pts,col):
        self.m.face([self.p(*p) for p in pts],col)


def _skin(m,vertices,color):
    # Split non-planar four-sided roof panels across a consistent diagonal.
    a,b,c,d=vertices
    if b!=c:m.face([a,b,c],color)
    if c!=d and d!=a:m.face([a,c,d],color)


def _strip(m,p,q,w,color):
    x,y,z=p
    a,b,c=q
    u,v=a-x,b-y
    f=w/(2*hypot(u,v))
    dx,dy=-v*f,u*f
    m.face([(x-dx,y-dy,z),(a-dx,b-dy,c),(a+dx,b+dy,c),(x+dx,y+dy,z)],color)


def _inscription(m,word,y,z,em,col):
    import mapbox_earcut as ear
    import numpy as np
    for i,glyph in enumerate(_PANELS[word]):
        x=em*(i-(len(word)-1)/2)*(1.09 if len(word)==7 else 1.16)
        for rings in glyph:
            pts=np.asarray([p for r in rings for p in r],dtype='f8')
            ids=ear.triangulate_float64(pts,np.cumsum([len(r) for r in rings],dtype='u4'))
            if word=='所習講林農':
                a=-x*.248
                vertices=[(x+(u*cos(a)-v*sin(a))*em*.001,y,z-.123*x*x+(u*sin(a)+v*cos(a))*em*.001) for u,v in pts]
            else:
                vertices=[(x+u*em*.001,y,z+v*em*.001) for u,v in pts]
            for tri in ids.reshape(-1,3):
                m.face([vertices[k] for k in tri],col)
            if word=='华南农业大学':
                for loop in rings:
                    for (u,v),(a,b) in zip(loop,loop[1:]+loop[:1]):
                        p=x+u*em*.001,y,z+v*em*.001
                        q=x+a*em*.001,y,z+b*em*.001
                        m.face([q,p,(p[0],y+.052,p[2]),(q[0],y+.052,q[2])],'#875527')


def _roof(m,x,y,w,d,eave,top,*,angle=0,gable=False,small=False):
    """Glazed-tile hip or half-hip. The ridge runs along local X."""
    m=_Frame(m,x,y,angle)
    a,b=w/2,d/2
    h=top-eave
    lift=.70 if not small else .35
    k=.32 if gable else 1
    def point(t,sx,sy,u=1):
        # t=0 at the eave, 1 at the ridge. u controls lift at the corners.
        return ((a-b*min(k,t))*sx,b*(1-t)*sy,
                eave + h*(.49*t+.51*t*t) + lift*max(0,1-t*3)*max(0,(u-.69)/.31)**2)
    corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
    steps=[0,.16,.32,.62,1.]
    def edge(i,t,u):
        (ax,ay),(bx,by)=corners[i],corners[(i+1)%4]
        return point(t,ax+(bx-ax)*u,ay+(by-ay)*u,abs(u*2-1))
    for i in range(4):
        N=max(6,round((d if i%2 else w)/(.80 if small else 1.05)))
        for j in range(N):
            u,v=j/N,(j+1)/N
            p,q=edge(i,0,u),edge(i,0,v)
            m.face([(*p[:2],p[2]-.33),(*q[:2],q[2]-.33),(*q[:2],q[2]-.13),(*p[:2],p[2]-.13)],WOOD)
            m.face([(*p[:2],p[2]-.13),(*q[:2],q[2]-.13),q,p],EDGE)
            # Underside of the eave, shaded up to the outer wall.
            m.face([(p[0]*.7,p[1]*.7,eave-.4),(q[0]*.7,q[1]*.7,eave-.4),
                    (*q[:2],q[2]-.33),(*p[:2],p[2]-.33)],WOOD)
            for t,t2 in zip(steps,steps[1:]):
                if gable and i%2 and t>=k:break
                p,q,r,s=edge(i,t,u),edge(i,t,v),edge(i,t2,v),edge(i,t2,u)
                _skin(m,[p,q,r,s],(JADE if i%2==0 else VERDE))
                if p[:2]!=s[:2]:
                    _strip(m,(*p[:2],p[2]+.045),(*s[:2],s[2]+.045),
                           .12 if not small else .08,TILE)
        for t,t2 in zip(steps,steps[1:]):
            p,q=edge(i,t,0),edge(i,t2,0)
            _strip(m,(*p[:2],p[2]+.095),(*q[:2],q[2]+.095),.4 if not small else .21,EDGE)
        if gable and i%2:
            p,q,r=edge(i,k,0),edge(i,k,1),edge(i,1,.5)
            m.face([p,q,r],TAN)
            for scale,col,add in [(.85,CREAM,.025),(.36,WOOD,.055)]:
                mid=[(p[j]+q[j]+r[j])/3 for j in range(3)]
                m.face([tuple(mid[j]+scale*(pt[j]-mid[j])+(add*(2-i) if j==0 else 0)
                              for j in range(3)) for pt in [p,q,r]],col)
    ridge=a-k*b
    m.box(0,0,top,2*ridge+.2,.5,.44,EDGE)
    m.box(0,0,top+.22,2*ridge+.15,.34,.15,TILE)
    for sign in (-1,1):
        xx=sign*ridge
        m.box(xx,0,top+.23,.52,.64,.7,JADE)
        m.box(xx+.2*sign,0,top+.6,.39,.43,.48,EDGE)
        m.cylinder(xx+.3*sign,0,top+.87,.105,.38,TILE,6)


def _window(m,x,y,z,w,h,door=False):
    # Reveal, inner sash and muntins. Local front always faces -Y.
    m.box(x,y-.035,z,w+.2,.12,h+.18,IRON)
    m.face([(x-w*.5,y-.102,z-h*.5),(x+w*.5,y-.102,z-h*.5),
            (x+w*.5,y-.102,z+h*.5),(x-w*.5,y-.102,z+h*.5)],'#384748' if door else GLASS)
    m.box(x,y-.14,z-h*.5-.09,w+.37,.29,.15,'#ceaa8e')
    if not door:
        m.box(x,y-.13,z+h*.19,w,.05,.09,IRON)
    for dx in ([0] if door else [-.22,.22]):
        m.box(x+w*dx,y-.13,z,.08,.05,h,IRON)


def _steps(m,x,y,w,num=8,step=.31,rise=.15):
    for i in range(num):
        h=(num-i)*rise
        m.box(x,y-step*(i+.5),h/2,w,step,h,CREAM if i%2 else STONE)


def _plinth(m,x,y,w,d,h):
    m.box(x,y,h/2+.57,w,d,h-1.14,BRICK)
    for hz,dz,ex,col in [(.19,.38,.56,CUT),(.66,.56,.34,STONE),(1.07,.26,.52,CREAM),
                           (h-.24,.35,.28,RED),(h-.065,.13,.62,WOOD)]:
        m.box(x,y,hz,w+ex,d+ex,dz,col)


def _five(m):
    # Main and auxiliary wings from drawings 5-22 through 5-27.
    y0,y1=-1.56,18.055
    cy=(y0+y1)*.5
    _plinth(m,0,cy,42.8,y1-y0,13.66)
    _roof(m,0,cy,48.4,23.7,13.66,23.15)
    for side in (-1,1):
        for z in (3.35,7.76,11.72):
            for pos in (3.3,7.3,11.5,15.6,19.3):
                _window(m,side*pos,y0,z,2.48,2.25)
                _window(_Frame(m,0,y1,pi),side*pos,0,z,2.47,2.25)
        # Balconies on either side of the portico.
        x=side*15.9
        m.box(x,y0-.85,5.22,10.6,1.7,.28,TAN)
        m.box(x,y0-1.6,6.14,10.7,.24,.2,TAN)
        m.box(x,y0-1.6,5.61,10.5,.23,.42,'#ae8554')
        for j in range(8):
            m.box(x+(j-3.5)*1.455,y0-1.6,5.72,.26,.29,.96,TAN)
        # Two-storey covered passage, with a narrow pitched roof.
        x=side*25.07
        _plinth(m,x,cy,7.56,11.2,9.14)
        _roof(m,x,cy,18.3,14.4,9.14,13.74)
        for dx in (-1.9,1.9):
            for z in (3.29,7.36):
                _window(m,x+dx,cy-5.6,z,2.12,2.31)
                _window(_Frame(m,x,cy+5.6,pi),dx,0,z,2.12,2.31)
        # Double-gabled end wings are lower than the central hip.
        x=side*36.7
        _plinth(m,x,0,15.9,36.11,9.36)
        _roof(m,x,0,41.5,20.65,9.36,19.05,angle=pi/2,gable=True)
        for dx in (-4.85,-1.61,1.61,4.85):
            m.box(x+dx,-18.16,5.19,.47,.35,8.0,RED)
        for z in (3.29,7.25):
            for dx in (-3.23,0,3.23):
                _window(m,x+dx,-18.055,z,2.17,2.61)
                _window(_Frame(m,x,18.055,pi),dx,0,z,2.12,2.61)
        for sign in (-1,1):
            wall=_Frame(m,x+7.95*sign,0,sign*pi/2)
            for j in range(-4,5):
                if side!=sign and j*sign>=1:continue
                for z in (3.31,7.25):
                    if j==0 and z<5 and sign==side:continue
                    _window(wall,j*4.01,0,z,2.3,2.39)
            if sign==side:
                _window(wall,0,0,2.83,2.20,3.16,True)
                _steps(wall,0,-.27,3.45)
    _steps(_Frame(m,0,18.36,pi),0,0,8.9)
    _window(_Frame(m,0,18.055,pi),0,0,2.87,2.75,3.2,True)
    # Main entrance. Six red columns, raised central lintel, five openings.
    m.box(0,-3.83,.5,19.3,4.68,1,CUT)
    m.box(0,-3.83,1.1,19.6,4.86,.2,CREAM)
    _steps(m,0,-6.26,13.45,8,.4)
    for x in (-9.31,-6.54,-2.31,2.31,6.54,9.31):
        m.cylinder(x,-5.72,4.7,.385,7.0,RED)
        for z,r,h,col in [(1.35,.56,.3,STONE),(1.59,.5,.18,TAN),(7.48,.47,.22,TAN)]:
            m.cylinder(x,-5.72,z,r,h,col)
        m.box(x,-5.72,7.9,.98,.96,.52,TAN)
    for sx in (-1,1):
        x=6.02*sx
        m.box(x,-5.7,7.07,7.25,.59,.77,TAN)
        m.box(x,-6.04,7.03,6.8,.15,.36,'#617773')
        x=8.04*sx
        m.box(x,-6,1.79,2.3,.27,.18,TAN)
        for dx in (-1.,0,1.):
            m.box(x+dx,-6,1.51,.17,.23,.65,TAN)
    m.box(0,-5.72,8.05,19.82,.83,1.03,WOOD)
    m.box(0,-6.16,7.92,19.33,.15,.65,'#617773')
    for i in range(-8,9):
        m.box(i*1.13,-6.26,7.93,.31,.09,.34,TAN,pi/4)
    m.box(0,-3.72,8.71,19.9,5.2,.37,RED)
    _roof(m,0,-3.44,22.45,7.68,8.86,12.2,gable=True,small=True)
    m.box(0,y0-.16,3.22,2.91,.35,4.18,STONE)
    _window(m,0,y0-.35,2.73,2.34,3.1,True)
    _inscription(m,'华南农学院',y0-.365,4.81,.46,IRON)


def _finial(m,x,y,h):
    # Stylised stone lotus finial on a square abacus.
    m.box(x,y,h-1.35,1.45,1.45,.6,STONE)
    m.box(x,y,h-1.01,1.31,1.31,.11,CREAM)
    rings=[(.31,-.96),(.5,-.75),(.45,-.46),(.18,-.15),(.045,0)]
    def p(r,z,j):
        a=j*pi/6
        return x+r*cos(a),y+r*sin(a),h+z
    for (r,z),(rr,zz) in zip(rings,rings[1:]):
        for j in range(12):
            m.face([p(r,z,j),p(r,z,j+1),p(rr,zz,j+1),p(rr,zz,j)],IVORY if j%2 else CREAM)
    m.cylinder(x,y,h,.05,.015,CREAM,6)


def _gate(m):
    # Two ranks of six pillars. The outer two roofs each step down.
    positions=[-13.6,-9.37,-4.2,4.2,9.37,13.6]
    heights=[11.63,13.28,15.,15.,13.28,11.63]
    for x,h in zip(positions,heights):
        m.box(x,0,.16,1.75,5.72,.32,CUT)
        m.box(x,0,.59,1.5,4.78,.64,STONE)
        m.box(x,0,h-3.55,.89,4.54,.43,STONE)
        for sign in (-1,1):
            y=sign*1.78
            m.box(x,y,h*.5-.4,1.17,1.18,h-1.72,CREAM)
            for z,wid,high,col in [(.42,1.62,.51,STONE),(.89,1.38,.55,CREAM),
                                   (1.2,1.51,.13,CUT),(h-1.73,1.31,.16,CUT)]:
                m.box(x,y,z,wid,wid,high,col)
            _finial(m,x,y,h)
            m.box(x,y+.75*sign,.83,.55,1.13,1.12,STONE)
            m.box(x,y+.6*sign,1.65,.49,.7,.66,STONE)
            m.box(x,y+.64*sign,2.03,.5,.5,.16,CREAM)
            m.box(x,y+sign*.64,h-2.35,.27,.38,.31,CUT)
    for i,(x1,x2) in enumerate(zip(positions,positions[1:])):
        f=_Frame(m,(x1+x2)*.5,0)
        w=x2-x1
        order=abs(i-2)
        z=[11.31,10.14,8.96][order]
        for sign in (-1,1):
            b=_Frame(f,0,sign*1.78,pi if sign>0 else 0)
            for hh,dep,dh,col in [(-.38,.82,.54,CREAM),(-.04,.89,.18,STONE),(.16,1.07,.24,WOOD)]:
                b.box(0,0,z+hh,w,dep,dh,col)
            if not order:
                b.box(0,0,z-1.68,w,.74,2.10,STONE)
                b.box(0,0,z-1.68,w-1.6,.78,1.54,CREAM)
                if sign<0:
                    _inscription(b,'华南农业大学',-.436,z-1.67,.97,'#be811e')
                b.box(0,0,z-3.05,w,.96,.76,CREAM)
                low=z-3.43
            else:
                b.box(0,0,z-1.74,w,.94,.79,CREAM)
                low=z-2.135
                for j in (-1,0,1):
                    b.box(j*w*.235,0,z-1.01,.37,.52,.78,STONE)
            for j in (-1,1):
                for k in range(4):
                    wid=w*(.258-.042*k)
                    b.box(j*(w*.5-.34-wid/2),0,low+.4-k*.19,wid,1.01,.205,STONE)
            for j in range(-6,7):
                b.box(j*(w/13),-.55,z+.14,.15,.43,.19,WOOD)
        # Tiled roof with two sloping faces and upturned stone verge wings.
        half=w*.5+.8
        def tile(t,side,u):
            return half*u,side*2.94*(1-t),z+.34+1.17*(.43*t+.57*t*t)+.95*max(0,abs(u)-.71)**2*10
        N=round(w/.24)
        for side in (-1,1):
            for j in range(N):
                u,v=2*j/N-1,2*(j+1)/N-1
                for a,b in [(0,.32),(.32,.68),(.68,1)]:
                    p,q=tile(a,side,u),tile(a,side,v)
                    r,s=tile(b,side,v),tile(b,side,u)
                    _skin(f, [p,q,r,s] if side<0 else [q,p,s,r], JADE if j%2 else VERDE)
                    _strip(f,(*p[:2],p[2]+.03),(*s[:2],s[2]+.03),.07,TILE)
                p,q=tile(0,side,u),tile(0,side,v)
                if side>0:p,q=q,p
                f.face([(*p[:2],p[2]-.14),(*q[:2],q[2]-.14),q,p],EDGE)
            # Slender edge flares visible beyond the supporting columns.
            xx=side*half
            f.box(xx,0,z+1,.16,5.8,.38,STONE)
            for sy in (-1,1):
                p=[(xx,0,z+1.08),(xx,sy*2.95,z+1.08),(xx,0,z+2.32)]
                f.face(p if side*sy>0 else p[::-1],CREAM)
        f.box(0,0,z+1.54,w,.32,.27,EDGE)
        f.box(0,0,z+.25,w,5.76,.12,WOOD)


def _hong(m):
    # Twenty radiating barrel shells, a glazed drum and a low segmental dome.
    n=20
    da=2*pi/n
    R=14.85
    er=R*cos(da/2)
    for z,r,h,c in [(.27,15.6,.54,CUT),(.79,15.8,.5,STONE),
                    (1.06,15.98,.14,CREAM),(3.04,14.,3.84,'#909488'),
                    (5.23,11.35,1.08,STONE),(6.53,11.44,1.86,'#334c50'),
                    (5.82,11.56,.24,IVORY),(7.51,11.82,.27,IVORY),
                    (7.73,12.23,.18,STONE)]:
        m.cylinder(0,0,z,r,h,c,80)
    def polar(r,a,z):return r*sin(a),-r*cos(a),z
    for j in range(n):
        s=_Frame(m,0,0,j*da)
        entrance=j in (0,1,n-1)
        w=2*R*sin(da*.5)
        s.box(0,-er+.48,3.1,w-.19,.48,3.95,CREAM)
        s.box(w*.5,-er+.19,3.13,.46,.66,4.04,STONE,da*.5)
        s.box(-w*.5,-er-.12,3.13,.41,.45,4.04,CREAM,-da*.5)
        wy=-er+.15
        if entrance:
            s.box(0,wy,2.96,w-.4,.17,3.65,'#304443')
            for k in (-1,0,1):
                s.box(k*.98,wy-.1,2.9,.07,.06,3.55,IRON)
            s.box(0,-er-.21,4.85,w+.19,1.26,.32,IVORY)
        else:
            ww=w*.765
            s.box(0,wy,3.31,ww,.21,2.25,GLASS)
            for k in range(-2,3):
                s.box(k*ww/5,wy-.14,3.31,.093,.13,2.27,IVORY)
            for z in (2.17,3.23,3.91,4.48):
                s.box(0,wy-.14,z,ww+.09,.14,.087,CREAM)
            s.box(0,wy-.13,2.12,ww+.35,.34,.15,STONE)
        s.box(0,-er+.2,4.95,w-.12,.44,.27,IVORY)
        # Exterior lunette, barrel vault surface and thick rim.
        def arch(t,r,dh=0):
            return t*r*sin(da/2),-r*cos(da/2),5.01+(1-t*t)*1.04+dh
        for k in range(10):
            a,b=k/5-1,(k+1)/5-1
            p,q=arch(a,15.34),arch(b,15.34)
            u,v=arch(a,11.4),arch(b,11.4)
            _skin(s,[p,q,v,u],IVORY if j%2 else CREAM)
            pa,pb=arch(a,15.34,-.21),arch(b,15.34,-.21)
            s.face([pa,pb,q,p],STONE)
            u,v=arch(a,14.55,-.21),arch(b,14.55,-.21)
            s.face([(*u[:2],4.64),(*v[:2],4.64),v,u],GLASS)
            _skin(s,[pb,pa,u,v],STONE)
        # Uprights of the circular clerestory.
        cc=11.52
        for u in (-.5,-.19,.19):
            a=u*da
            s.box(*polar(cc,a,6.66),.31 if u==-.5 else .15,.33,1.52,IVORY,a)
        s.box(0,-11.41,6.62,3.65,.29,.105,IVORY)
    capr=12.24
    def dome(t,j):
        return polar(t*capr,j*2*pi/80,10.45-2.63*t*t)
    for j in range(80):
        for a,b in zip((.125,.25,.40,.55,.7,.85),(.25,.4,.55,.7,.85,1)):
            p,q,r,s=dome(b,j),dome(b,j+1),dome(a,j+1),dome(a,j)
            m.face([p,q,r,s],'#f6eedb' if j%8<4 else '#f3e9d5')
            if j%8==0:_strip(m,(*p[:2],p[2]+.035),(*s[:2],s[2]+.035),.09,CUT)
    m.cylinder(0,0,10.51,1.79,.35,IRON,32)
    for j in range(16):
        p,q=polar(2.08,j*pi/8,10.66),polar(2.08,(j+1)*pi/8,10.66)
        m.face([p,q,(0,0,11.22)],IVORY if j%2 else CREAM)
        m.cylinder(*polar(1.81,j*pi/8,10.53),.087,.38,IVORY,6)
    m.cylinder(0,0,12.26,.043,2.23,CUT,6)
    # Raised forecourt with symmetric sloped access ramps and guardrails.
    N=54
    def ramp(i,r,add=0):
        t=i/N*2-1
        return polar(r,1.51*t, .07+1.06*min(1,(1-abs(t))/.67)+add)
    for i in range(N):
        p,q,r,s=ramp(i,18.39),ramp(i+1,18.39),ramp(i+1,15.43),ramp(i,15.43)
        _skin(m,[p,q,r,s],STONE)
        m.face([(*p[:2],0),(*q[:2],0),q,p],CUT)
        if i%2==0:m.cylinder(*ramp(i,18.32,.46),.06,.94,'#7a847e',6)
        for h in (.34,.61,.92):
            p,q=ramp(i,18.34,h),ramp(i+1,18.34,h)
            m.face([p,q,(*q[:2],q[2]+.056),(*p[:2],p[2]+.056)],'#7a847e')
            _strip(m,(*p[:2],p[2]+.056),(*q[:2],q[2]+.056),.062,'#7a847e')



def _museum(m):
    """Three brick storeys around two open courts. Main entrance on the south."""
    brick, pier, roof = '#bd7553', '#a96046', '#b3aea0'
    # Use one set of slabs per bar so the roof remains open over both courts.
    for x,y,w,d in [(0,-16.5,54.,9.),(0,16.5,54.,9.),(-23,0,8.,24.),(23,0,8.,24.),(0,0,8.6,24.)]:
        m.box(x,y,.34,w+.15,d+.15,.68,STONE)
        m.box(x,y,6.82,w,d,12.32,brick)
        m.box(x,y,12.98,w+.04,d+.04,.18,roof)
    # Parapets around the outside and both wells.
    def parapet(f,w):
        f.box(0,0,13.34,w,.34,.69,pier)
        f.box(0,0,13.72,w+.1,.43,.12,STONE)
    for s in (-1,1):
        courtyard=13.35*s
        m.box(courtyard,0,.10,14.64,24.,.20,'#bfac91')
        for j in (-1,1):
            m.box(courtyard+j*4.28,0,.19,2.9,20.7,.20,'#78955b')
        for i in (-1,1):
            f=_Frame(m,courtyard,12*i,pi if i<0 else 0)
            parapet(f,14.65)
            ff=_Frame(m,courtyard+i*7.35,0,-i*pi/2)
            parapet(ff,24)
            for z in (2.72,6.79,10.86):
                for x in (-5.4,-1.8,1.8,5.4):_window(f,x,0,z,1.5,2.25)
                for k in range(-3,4):_window(ff,k*3.17,0,z,1.37,2.21)
        f=_Frame(m,27*s,0,s*pi/2)
        parapet(f,42)
        for k in range(-5,6):
            for z in (2.72,6.79,10.86):_window(f,k*3.65,0,z,1.45,2.3)
        f=_Frame(m,0,21*s,0 if s==-1 else pi)
        parapet(f,54)
        for k in range(-8,9):
            if -2<k<2 and s<0:continue
            x=k*3.05+(1.0 if k>0 else -1.0 if k<0 else 0)
            for z in (2.73,6.81,10.89):_window(f,x,0,z,1.27,2.23)
        f.box(0,-.1,12.54,54,.19,.42,'#d3a078')
        f.box(0,-.19,12.77,54,.22,.12,STONE)
        for i in range(-40,41):
            f.box(i*.653,-.23,12.55,.43,.11,.23,'#ad704d' if i%2 else TAN)
    # Stair enclosures towards the rear.
    for s in (-1,1):
        x=s*22.8
        m.box(x,15.6,13.8,5.9,5.8,2.05,pier)
        m.box(x,15.6,14.89,6.45,6.3,.19,STONE)
        for dx in (-1.3,1.3):_window(m,x+dx,12.7,13.93,1.07,.67)
    # The three bays at the entrance carry projecting balconies on floors 2 and 3.
    for x in (-6.22,-2.12,2.12,6.22):
        m.box(x,-21.16,7.36,1.12,.48,13.72,pier)
        m.box(x,-21.18,14.24,1.31,.55,.18,STONE)
        for z in (4.47,8.55):
            for j in range(3):
                m.box(x,-21.65-.13*j,z-.62+.22*j,.38,.87+.34*j,.23,TAN)
    for x in (-4.04,0,4.04):
        for z in (2.31,6.39,10.47):
            door=x==0 and z<3
            w=2.7 if x==0 else 1.74
            _window(m,x,-21,z,w,3.08,door)
            m.box(x,-21.16,z-1.04,w,.1,.94,'#643e33' if not door else '#48433d')
            if door:
                for i in range(-5,6):m.box(.237*i,-21.26,z,.044,.064,3.03,'#352e29')
                m.box(0,-21.23,3.27,2.69,.1,.09,'#352e29')
        m.box(x,-21.18,13.01,2.95,.32,1.43,TAN)
        m.box(x,-21.36,13.01,2.64,.07,1.07,'#789087')
        for j in range(-2,3):
            m.box(x+.5*j,-21.41,13.01,.34,.066,.41,TAN)
            m.box(x+.5*j,-21.45,13.01,.17,.022,.22,'#637571')
    for z in (4.68,8.76):
        m.box(0,-21.96,z,13.81,2.05,.21,CREAM)
        for h in (.29,.97):m.box(0,-22.9,z+h,13.69,.079,.073,WOOD)
        for i in range(-20,21):
            m.box(i*.336,-22.9,z+.55,.047,.068,.85,WOOD)
        for s in (-1,1):
            m.box(s*6.74,-22,z+.95,.066,1.93,.08,WOOD)
            m.box(s*6.74,-22,z+.54,.067,.07,.92,WOOD)
    m.box(0,-21.32,4.17,3.46,.18,.72,'#754532')
    m.box(0,-21.43,4.17,3.3,.057,.60,'#c08751')
    _inscription(m,'華南農業博物館',-21.475,4.17,.41,'#352e29')
    for sign in (-1,1):
        x=1.93*sign
        m.cylinder(x,-22.45,4.02,.31,.38,'#dc5633')
        m.cylinder(x,-22.45,4.02,.34,.23,'#e87142')
        m.cylinder(x,-22.45,4.08,.085,.55,TAN)
        m.cylinder(x,-22.45,4.46,.03,.30,WOOD,6)
        m.box(3.05*sign,-21.12,1.89,.94,.13,.88,'#468297' if sign<0 else TAN)
    _steps(m,0,-21.19,4.4,5,.34,.135)


def _bell(m):
    """Hexagonal pavilion. Column axes are two metres apart."""
    rose, sun, patina = '#bc7760','#dcac51','#416448'
    # A regular hexagon is inscribed about the 2 m column-radius circle.
    m.cylinder(0,0,.37,2.27,.74,'#96725f',6)
    m.cylinder(0,0,.78,2.34,.18,STONE,6)
    _steps(m,0,-2.02,2.04,6,.27,.145)
    for j in range(6):
        b=_Frame(m,0,0,j*pi/3)
        x,y=1,-3**.5
        for z,r,h,c in [(1,.25,.27,CUT),(1.16,.23,.08,CREAM),(1.25,.19,.10,WOOD),
                        (2.67,.163,2.79,rose),(4.09,.18,.095,TAN),(4.24,.207,.26,patina),
                        (4.43,.248,.16,JADE),(4.55,.29,.13,TAN)]:
            b.cylinder(x,y,z,r,h,c)
        for i in range(8):
            a=pi*i*.25
            b.cylinder(x+.19*sin(a),y+.19*cos(a),4.36,.049,.29,patina,5)
        b.box(0,y,4.72,2.36,.29,.30,sun)
        b.box(0,y-.15,4.72,1.61,.04,.2,patina)
        b.box(0,y-.17,4.72,1.21,.03,.072,'#284f6a')
        if j!=0:
            for z in (1.07,1.61):b.box(0,y,z,2.03,.12,.086,WOOD)
            for k in (-.69,-.36,0,.36,.69):
                b.box(k,y,1.35,.062,.092,.55,WOOD)
            if j==3:
                b.box(0,y,1.32,1.44,.16,.49,STONE)
                for k in range(-4,5):b.box(k*.134,y+.093,1.32,.025,.026,.28,CUT)
        # Concave roof panels with a raised raking ridge and a projecting eave.
        def point(t,u):
            r=2.84*(1-t)
            return r*u*.5,-r*.8660254,4.90+1.78*(.36*t+.64*t*t)+.38*(1-t)**3*abs(u)**3
        profile=(0,.16,.36,.62,.85,1.)
        for i in range(14):
            u=i/7-1
            v=(i+1)/7-1
            for t,t2 in zip(profile,profile[1:]):
                p,q,r,s=point(t,u),point(t,v),point(t2,v),point(t2,u)
                _skin(b,[p,q,r,s],JADE if i%2 else VERDE)
                h=.07 if i==0 else .025
                _strip(b,(*p[:2],p[2]+h),(*s[:2],s[2]+h),.124 if i==0 else .04,sun if i==0 else TILE)
            p,q=point(0,u),point(0,v)
            b.face([(*p[:2],p[2]-.18),(*q[:2],q[2]-.18),q,p],WOOD)
            b.face([(u,y,4.85),(v,y,4.85),(*q[:2],q[2]-.18),(*p[:2],p[2]-.18)],RED)
            b.cylinder(*point(0,(u+v)/2),.069,.082,TILE,8)
        b.cylinder(1.42,-2.46,5.37,.078,.3,sun,8)
    m.cylinder(0,0,4.86,2.02,.105,CREAM,6)
    m.cylinder(0,0,6.64,.20,.19,sun)
    m.cylinder(0,0,6.83,.138,.34,'#b5843b')


def _basrelief(m,polyline,y,d,w,col):
    """A narrow ribbon swept across a frontal panel."""
    for (x,z),(xx,zz) in zip(polyline,polyline[1:]):
        dx,dz=xx-x,zz-z
        a=w/(2*hypot(dx,dz))
        p=x+dz*a,y,z-dx*a
        q=xx+dz*a,y,zz-dx*a
        r=xx-dz*a,y,zz+dx*a
        s=x-dz*a,y,z+dx*a
        m.face([p,q,r,s],col)
        if d:
            for src,end in [(q,p),(s,r)]:
                m.face([src,end,(end[0],y+d,end[2]),(src[0],y+d,src[2])],col)


def _pediment(m,x,y,d,x0,x1,bottom,top,col):
    """Extrude a narrow section of a pediment in the XZ plane."""
    u,v=x0+x,x1+x
    p,q,r,s=(u,y,bottom[0]),(v,y,bottom[1]),(v,y,top[1]),(u,y,top[0])
    P,Q,R,S=[(a,b+d,c) for a,b,c in (p,q,r,s)]
    m.face([p,q,r,s],col)
    m.face([Q,P,S,R],col)
    m.face([p,P,Q,q],col)
    m.face([s,r,R,S],col)


def _arch(m,w,h,spring,tall,depth,wall):
    """Smooth plaster archivolt, front and back faces, and deep reveal."""
    curve=[]
    for j in range(27):
        a=pi*(1-j/26)
        x=w*.5*cos(a)
        z=spring+h*sin(a)
        curve.append((x,z))
    for (x,z),(xx,zz) in zip(curve,curve[1:]):
        _pediment(m,0,-depth*.5,depth,x,xx,(z,zz),(tall,tall),wall)
    _basrelief(m,[(x,z+.05) for x,z in curve],-depth*.5-.083,.086,.125,STONE)
    _basrelief(m,[(x,z+.163) for x,z in curve],-depth*.5-.034,.037,.055,IVORY)


def _schoolgate(m):
    # 2024 reconstruction on the west shore of Hongze Lake.
    wall='#e6dcd0'
    trim='#cdbfae'
    brass='#bc9657'
    m.box(0,0,.083,20.2,9.3,.166,'#d9c3ae')
    for j in range(9):
        m.box(0,j-4,.177,20.1,.024,.012,STONE)
    m.box(0,4.46,.46,19.74,.34,.62,STONE)
    m.box(0,4.46,1.04,19.85,.31,.14,CREAM)
    for j in range(-6,7):
        m.box(j*1.62,4.46,.74,.23,.35,1.17,CREAM)
        m.box(j*1.62,4.46,1.35,.31,.4,.12,IVORY)
    # Five right-to-left characters follow the rounded central arch.
    front=_Frame(m,0,1.78)
    _arch(front,4.61,1.10,3.11,6.88,.56,wall)
    front.box(0,0,6.81,5.21,.91,.24,STONE)
    front.box(0,0,6.97,5.21,1,.12,CREAM)
    front.box(0,-.35,4.18,.41,.19,.29,trim)
    _inscription(front,'所習講林農',-.329,5.15,.747,IRON)
    crown=[(-2.04,7.07),(-1.65,7.58),(-1.49,7.61),(-1.25,7.32),(-1.06,7.54),
           (-.84,7.45),(0,8.03),(.84,7.45),(1.06,7.54),(1.25,7.32),
           (1.49,7.61),(1.65,7.58),(2.04,7.07)]
    for (x,z),(xx,zz) in zip(crown,crown[1:]):
        _pediment(front,0,-.29,.58,x,xx,(6.9,6.9),(z,zz),wall)
    _basrelief(front,crown,-.37,.74,.115,STONE)
    for z,r in [(7.35,.198),(7.35,.318)]:
        _basrelief(front,[(r*sin(i*pi/10),z+r*cos(i*pi/10)) for i in range(21)],-.37,.095,.065,IVORY)
    for j in range(12):
        a=j*pi/6
        front.box(.41*sin(a),-.32,7.35+.28*cos(a),.109,.111,.104,CREAM)
    for s in (-1,1):
        x=s*2.68
        front.box(x,0,3.52,.763,.87,6.99,wall)
        for z,w,d,h,c in [(.39,1.09,1.05,.46,trim),(.71,.97,1,.18,CREAM),
                           (.92,.99,1.04,.13,trim),(1.06,.92,1,.13,STONE),
                           (2.88,.82,.96,.17,STONE),(3,.97,1.13,.1,CREAM),
                           (6.47,.93,.98,.15,STONE),(6.61,1.06,1.06,.15,CREAM),
                           (6.77,1.18,1.2,.16,STONE),(6.93,1.26,1.28,.15,IVORY),
                           (7.33,.59,.82,.71,wall)]:
            front.box(x,0,z,w,d,h,c)
        for j in (-1,1):
            u=x+.44*j
            _pediment(front,0,-.45,.9,min(u,x),max(u,x),
                       (7.49,7.8) if j<0 else (7.8,7.49),(7.67,8) if j<0 else (8,7.67),STONE)
        # Relief scrolls beneath the pediment.
        _basrelief(front,[(s*(.32+j*.073),6.32-.012*j+.104*sin(.47*j)) for j in range(25)],-.365,.096,.10,IVORY)
        _basrelief(front,[(s*(j*.09),5.81-.00093*j*j) for j in range(27)],-.324,.047,.053,STONE)
        # Twin lattice windows. The openwork is modelled as individual strips.
        cx=s*4.46
        front.box(cx,0,.81,2.91,.55,1.3,wall)
        front.box(cx,0,4.01,2.91,.55,.67,wall)
        front.box(cx,0,4.55,2.98,.71,.41,STONE)
        front.box(cx,0,4.78,3.04,.86,.13,IVORY)
        for sign in (-1,1):
            front.box(cx+sign*1.28,0,2.6,.30,.55,2.48,wall)
            front.box(cx,0,2.58+sign*1.12,2.35,.62,.083,CREAM)
            for j in range(3):
                dr=1.055-.158*j
                front.box(cx+sign*dr,0,2.58,.028,.045,dr*2,brass)
                front.box(cx,0,2.58+sign*dr,dr*2,.045,.028,brass)
        for j in range(8):
            a=j*pi/4
            _basrelief(front,[(cx+.38*sin(a)+.245*sin(k*pi/8),2.58+.38*cos(a)+.245*cos(k*pi/8)) for k in range(17)],-.05,.042,.042,brass)
        _basrelief(front,[(cx+.289*sin(k*pi/12),2.58+.289*cos(k*pi/12)) for k in range(25)],-.085,.055,.058,brass)
        for j in (-1,1):
            for k in (-1,1):
                front.box(cx+j*.502,-.025,2.58+k*.676,.55,.056,.053,brass)
                front.box(cx+j*.676,-.025,2.58+k*.502,.053,.056,.55,brass)
        # Articulated side pediments.
        side=[(3.00,6.28),(3.27,6.26),(3.57,6.16),(3.74,5.96),(3.82,5.69),
              (4.11,5.67),(4.34,5.58),(4.59,5.31),(4.64,5.07),(4.83,4.91),(5.84,4.88)]
        for (u,a),(v,b) in zip(side,side[1:]):
            if s==-1:u,v,a,b=-v,-u,b,a
            _pediment(front,0,-.25,.5,u,v,(4.76,4.76),(a,b),wall)
        _basrelief(front,[(s*u,a) for u,a in side],-.311,.57,.086,STONE)
        front.box(s*6.04,0,2.34,.65,.84,4.51,wall)
        front.box(s*6.04,0,4.76,.97,.99,.37,STONE)
        front.box(s*6.04,0,5.05,.68,.71,.26,wall)
        front.box(s*6.04,0,5.22,.88,.9,.13,CREAM)
        front.cylinder(s*6.04,0,5.42,.115,.25,trim,8)
        # Two oblique return walls framing the front court.
        f=_Frame(m,s*7.73,.08,-s*pi/4)
        _arch(f,2.38,.86,2.49,3.66,.47,wall)
        for j in (-1,1):
            f.box(j*1.76,0,1.96,1.15,.47,3.71,wall)
            f.box(j*1.76,0,3.96,1.15,.51,.61,wall)
        f.box(0,0,4.32,4.97,.68,.30,STONE)
        f.box(0,0,4.54,5.01,.81,.15,IVORY)
        f.box(0,0,3.66,4.99,.57,.14,CREAM)
        for u in (-.76,0,.76):
            _basrelief(f,[(u-.38,3.945),(u,4.17),(u+.38,3.945),(u,3.72),(u-.38,3.945)],-.048,.07,.067,brass)
        f.box(s*2.42,0,2.36,.55,.91,4.52,wall)
        f.box(s*2.42,0,.31,.71,1.06,.38,STONE)


def _observatory(m):
    """Former astronomical observatory on the hill, with two cylindrical towers."""
    ash, flint, line = '#d8d1be','#aaa79b','#bdb5a2'
    zinc='#78827f'
    def block(x,y,w,d,h,m=m):
        m.box(x,y,h/2,w,d,h,ash)
        m.box(x,y,.39,w+.19,d+.17,.78,flint)
        m.box(x,y,h+.05,w+.12,d+.16,.22,STONE)
        m.box(x,y,h+.18,w-.19,d-.19,.09,flint)
    # Back additions follow the two short end-bars in the footprint.
    for s in (-1,1):
        x=21.16*s
        y=1.7 if s<0 else -1.61
        d=8.2 if s<0 else 13.65
        block(x,y,15.2,d,7.86)
        for z in (2.26,5.91):
            for j in range(-2,3):
                _window(m,x+2.93*j,y-d/2,z,1.62,1.99)
                _window(_Frame(m,x,y+d/2,pi),j*2.93,0,z,1.53,2.08)
            for j in (-1,0,1):_window(_Frame(m,x+s*7.6,y,s*pi/2),j*2.65,0,z,1.37,1.98)
    f=_Frame(m,-1.79,1.2,.053)
    block(0,1.56,19.92,11.68,9.12,f)
    block(11.46,2.84,6.02,3.92,6.82)
    for z in (1.81,4.95):
        _window(m,12.71,.88,z,.91,1.89)
    for x in (-9.87,9.87):
        f.box(x,-4.23,4.53,.34,.36,9.06,ash)
    for s in (-1,1):
        x=9.91*s
        # Narrow slots alternate with smooth bands on the two drums.
        f.cylinder(x,-.58,4.53,3.18,9.06,ash,48)
        for i in range(1,17):f.cylinder(x,-.58,.508*i,3.193,.028,line,48)
        for z,r,h,c in [(.46,3.23,.87,flint),(8.55,4.21,.19,flint),(9.03,4.18,.83,ash),
                        (9.48,4.21,.11,STONE),(10.14,2.81,1.25,IVORY),
                        (10.73,3.11,.18,flint),(10.88,2.88,.16,zinc)]:
            f.cylinder(x,-.58,z,r,h,c,48)
        for j in range(8):
            p=_Frame(f,x,-.58,j*pi/4)
            for z in (3.11,7.07):
                p.box(0,-3.194,z,.47,.07,2.44,IRON)
                p.box(0,-3.237,z,.35,.07,2.35,GLASS)
            p.box(0,-2.833,9.97,.39,.089,.51,IRON)
        def dome(i,j):
            theta=i*pi/24
            a=j*pi/20
            return x+2.74*cos(theta)*cos(a),-.58+2.74*cos(theta)*sin(a),10.96+2.21*sin(theta)
        for i in range(11):
            for j in range(40):
                p,q,r,t=dome(i,j),dome(i,j+1),dome(i+1,j+1),dome(i+1,j)
                f.face([p,q,r,t],('#babcb3' if j%10 else '#a1a8a2') if s<0 else ('#e1dac6' if j%10 else '#cecab7'))
        f.cylinder(x,-.58,13.16,.39,.13,zinc,20)
    for x in range(-8,9,2):
        for z in (3.1,7.22):_window(_Frame(f,0,7.4,pi),x,0,z,1.19,2.18)
    # Recessed entrance behind deep stone side piers.
    for s in (-1,1):
        x=s*6.0
        block0=_Frame(f,x,0)
        block0.box(0,-4.62,4.71,4.03,4.24,9.42,ash)
        for i in range(1,19):
            block0.box(0,-6.75,i*.497,4.03,.043,.027,line)
        block0.box(.21*s,-6.79,4.97,1.15,.1,5.99,IRON)
        block0.box(.21*s,-6.87,4.97,1.22,.1,1.41,STONE)
        for z in (3.28,6.71):
            _window(f,s*9.05,-4.28,z,.54,2.12)
            _window(f,s*2.78,-4.28,z,.98,2.17)
    f.box(0,-5.36,.57,8.23,3.14,1.14,STONE)
    f.box(0,-5.36,4.89,8.23,3.14,.29,flint)
    f.box(0,-6.69,5.46,8.12,.32,.91,ash)
    f.box(0,-5.32,8.92,8.54,3.16,1.7,ash)
    f.box(0,-6.78,8.11,8.32,.36,.19,STONE)
    f.box(0,-6.87,9.26,3.75,.21,1.13,flint)
    f.box(0,-7.01,9.26,3.56,.14,.95,CREAM)
    _inscription(f,'臺文天',-7.096,9.29,.83,IRON)
    for z in (2.73,6.55):_window(f,0,-4.28,z,1.99,3.13,True)
    _steps(f,0,-6.95,10.16,8,.32,.143)
    for x in (-5.15,0,5.15):
        for i in range(8):
            h=1.47-.143*i
            f.box(x,-7.11-i*.32,h/2,.48,.34,h,STONE)



def _college(m,chem):
    # The paired, opposing Agriculture and Chemistry halls differ in both
    # plan and section. The lower stone storey is exposed at the forecourt.
    w,d=(36.4,18.5) if chem else (33.2,17.6)
    floor=3.30 if chem else 3.54
    depth=2.50 if chem else 2.20
    colx=(1.90,6.70,10.70) if chem else (2.10,6.30,11.60)
    span=colx[-1]
    rail=CREAM if chem else '#c48575'
    clay='#b56852' if chem else '#bc7657'
    stone='#c0b9a6' if chem else '#c9c1a9'
    sky='#3e6e72'
    eave=floor+9.08
    # Masonry base and stone courses.
    m.box(0,0,floor/2,w,d,floor,stone)
    m.box(0,0,.26,w+.27,d+.27,.52,CUT)
    m.box(0,0,floor-.16,w+.38,d+.38,.30,CREAM)
    for k in range(1,6):
        m.box(0,0,k*.45+.35,w+.026,d+.026,.031,'#a89e8f')
    dep=d-depth*(1 if chem else 2)
    m.box(0,depth*.5 if chem else 0,floor+4.54,span*2,dep,9.08,clay)
    for sign in (-1,1):
        right=(w*.5+span)*.5
        m.box(sign*right,0,floor+4.54,w*.5-span,d,9.08,clay)
        f=_Frame(m,sign*w*.5,0,sign*pi/2)
        for y in (-d*.26,0,d*.26):
            _window(f,y,0,1.46,1.48 if y==0 else 2.39,1.19)
            for z in (floor+2.17,floor+6.58):
                _window(f,y,0,z,1.12 if y==0 else 2.48,2.63)
        for y in (-6.5,-1.47,1.47,6.5):
            f.cylinder(y,0,floor+4.45,.213,8.89,RED)
    for side in (-1,1):
        f=_Frame(m,0,-side*d*.5,0 if side==1 else pi)
        balcony=side>0 or not chem
        for sign in (-1,1):
            for x in (right,(span+colx[1])*.5,(colx[1]+colx[0])*.5):
                _window(f,sign*x,0,1.45,2.49,1.29)
                for z in (floor+2.2,floor+6.59):
                    _window(f,sign*x,depth if x<span and balcony else 0,z,2.61,2.47)
        if not balcony:
            _window(f,0,0,1.56,2.13,2.77,True)
            _window(f,0,0,6.25,2.38,3.87)
            continue
        f.box(0,depth*.48,floor+4.39,2*span,depth+.31,.33,rail)
        f.box(0,depth*.48,eave-.19,2*span,depth+.32,.39,WOOD)
        for level in (floor,floor+4.56):
            _window(f,0,depth,level+1.56,2.03,3.10,True)
            for i in range(-5,6):
                if level==floor and side>0 and -1<=i<=1:continue
                x=i*span/5.5
                wid=span/5.5
                f.box(x,.20,level+.32,wid,.19,.61,rail)
                f.box(x,.20,level+.895,wid,.185,.11,rail)
                f.box(x,.20,level+.70,.11,.19,.39,TAN)
                for sig in (-1,1):
                    f.box(x+sig*(wid*.5-.034),.20,level+.56,.106,.25,1.12,rail)
                if not chem:f.cylinder(x+wid*.5-.034,.20,level+1.2,.10,.197,rail,8)
        for sign in (-1,1):
            for x in colx:
                xx=sign*x
                f.cylinder(xx,.23,floor+4.38,.38,8.74,'#a95047' if chem else '#b76557',12)
                for z,r,h,c in [(floor+.12,.48,.24,TAN),(floor+.31,.45,.145,STONE),
                                (eave-.88,.414,.23,TAN),(eave-.57,.47,.39,RED)]:
                    f.cylinder(xx,.23,z,r,h,c,12)
        for j in (0,1,2):
            for s in ([1] if j==0 else [-1,1]):
                x=0 if j==0 else s*(colx[j-1]+colx[j])*.5
                width=colx[0]*2 if j==0 else colx[j]-colx[j-1]
                f.box(x,.22,eave-.73,width,.47,.78,TAN)
                f.box(x,-.04,eave-.73,width*.69,.085,.58,sky)
                f.box(x,-.10,eave-.73,width*.53,.062,.37,WOOD)
                f.box(x,-.15,eave-.73,width*.31,.041,.128,TAN)
        if side==1:
            f.box(0,depth-.14,floor+3.59,2.47,.29,.79,STONE)
            _inscription(f,'华南农学院',depth-.305,floor+3.62,.392,RED)
            for x in (-3.45,-1.17,1.17,3.45):
                f.cylinder(x,1.4,floor+3.78,.24,.36,'#c9452e')
                f.cylinder(x,1.4,floor+3.93,.055,.57,TAN,6)
    # Building 3 has three narrow stair flights separated by stone railings.
    n=20 if chem else 22
    run=.32
    sw=4.91 if chem else 5.86
    _steps(m,0,-d*.5-.19,sw,n,run,floor/n)
    rails=[-sw/2,sw/2] if chem else [-sw/2,-1.24,1.24,sw/2]
    for x in rails:
        for i in range(n):
            h=floor*(1-i/n)
            y=-d*.5-.19-(i+.5)*run
            m.box(x,y,(h+.28)/2,.24,run+.017,h+.28,stone)
            m.box(x,y,h+.44,.23,run+.028,.36,rail)
            m.box(x,y,h+.89,.28,run+.04,.165,rail)
            if i%5==0 or i==n-1:
                m.box(x,y,h+.59,.32,.31,1.18,rail)
                m.cylinder(x,y,h+1.25,.138,.198,rail,8)
    # Curved tiled hip, heavy painted fascia and projecting rafter tails.
    m.box(0,0,eave-.26,w+.86,d+.82,.48,WOOD)
    for j in range(-21,22):
        for s in (-1,1):
            m.box(j*w/43,s*(d*.5+.66),eave-.195,.16,1.36,.12,TAN)
    _roof(m,0,0,w+4.24,d+4.27,eave,eave+(6.05 if chem else 6.46))


def build(kind,m,w,d):
    """Place an individual landmark with its principal elevation facing -Y."""
    if kind=='five':
        _five(_Frame(m,sx=w/89.3,sy=d/36.11))
    elif kind=='gate':
        _gate(_Frame(m,sx=w/30,sy=d/6))
    elif kind=='hong':
        _hong(_Frame(m,sx=w/30,sy=w/30))
    elif kind=='bell':
        _bell(_Frame(m,sx=w/4,sy=d/4))
    elif kind=='museum':
        _museum(_Frame(m,sx=w/54,sy=d/42))
    elif kind=='schoolgate':
        _schoolgate(_Frame(m,sx=w/19.7,sy=d/5))
    elif kind=='observatory':
        _observatory(_Frame(m,sx=w/57.8,sy=d/18))
    elif kind=='two':
        _college(_Frame(m,sx=w/36.4,sy=d/18.5),True)
    elif kind=='three':
        _college(_Frame(m,sx=w/33.2,sy=d/17.6),False)
    else:
        raise ValueError(f'Unknown heritage model {kind!r}')


# Vector artwork for the five inscriptions, 1/1000 em. Separate outputs from
# Ma Shan Zheng (2018 The Ma Shan Zheng Project Authors) and LXGW WenKai TC
# (The LXGW WenKai Project Authors), SIL Open Font License 1.1.
_PANELS = {
    '华南农业大学': [
        [[[[-71,-90],[-254,-122],[-328,-145],[-343,-159],[-346,-196],[-296,-234],[-191,-192],[-67,-164],[-49,-411],[-39,-439],[-23,-452],[-8,-446],[4,-415],[34,-285],[45,-150],[93,-142],[161,-142],[313,-168],[333,-162],[346,-125],[346,-108],[336,-89],[296,-62],[213,-72],[35,-80],[32,-16],[24,13],[-6,39],[-45,58],[-63,13]]],[[[16,448],[6,422],[4,398],[9,264],[-78,160],[-66,157],[-17,178],[5,180],[19,120],[41,73],[96,36],[149,28],[225,26],[251,30],[284,45],[298,64],[303,86],[297,202],[289,199],[257,145],[220,128],[177,121],[142,124],[104,131],[86,144],[67,179],[60,214],[80,236],[186,320],[198,342],[198,371],[167,394],[146,397],[109,348],[56,301],[64,435],[47,450]]],[[[-305,167],[-297,166],[-278,179],[-179,267],[-191,216],[-200,60],[-186,5],[-164,-18],[-147,4],[-140,31],[-129,204],[-133,260],[-165,288],[-95,374],[-86,403],[-89,416],[-126,452]]]],
        [[[[-62,444],[-78,387],[-83,284],[-152,278],[-211,264],[-273,241],[-296,221],[-288,205],[-260,185],[-216,212],[-147,227],[-100,232],[-91,228],[-87,214],[-109,123],[-144,89],[-168,72],[-254,35],[-348,-18],[-333,-45],[-325,-84],[-311,-292],[-286,-341],[-273,-349],[-266,-346],[-252,-320],[-251,-298],[-270,-200],[-279,-57],[-272,-33],[-246,-8],[-218,5],[-199,6],[-159,-50],[-148,-58],[-129,-59],[-115,-47],[-111,7],[-115,30],[-12,33],[-86,-52],[-175,-83],[-185,-103],[-180,-116],[-156,-127],[-110,-106],[-98,-108],[-94,-151],[-156,-163],[-190,-184],[-197,-196],[-189,-206],[-164,-216],[-119,-206],[-99,-208],[-102,-239],[-88,-286],[-73,-320],[-59,-327],[-42,-320],[-26,-289],[-10,-198],[67,-212],[85,-205],[94,-187],[91,-157],[77,-130],[-7,-134],[-6,-106],[-23,-92],[55,-97],[65,-93],[69,-83],[66,-62],[53,-40],[13,-36],[10,-31],[74,35],[187,16],[220,-2],[224,-22],[207,-178],[187,-272],[164,-312],[139,-335],[122,-339],[73,-332],[60,-337],[84,-368],[126,-401],[148,-451],[171,-452],[196,-440],[229,-414],[284,-327],[297,-295],[314,-207],[325,-94],[348,-19],[347,4],[327,31],[311,41],[205,71],[128,83],[128,131],[94,146],[77,149],[61,141],[30,98],[-23,93],[-27,99],[16,173],[37,238],[166,230],[245,196],[273,193],[293,204],[297,215],[295,248],[284,276],[254,291],[227,296],[34,292],[34,404],[-18,449],[-50,452]]]],
        [[[[161,128],[158,114],[136,88],[62,29],[8,95],[-7,98],[-27,71],[-9,10],[58,-121],[130,-201],[260,-296],[377,-256],[414,-249],[424,-238],[420,-219],[369,-201],[310,-171],[298,-157],[194,-96],[142,-57],[98,-10],[106,1],[151,26],[213,49],[234,72],[235,105],[199,140],[188,144]]],[[[-30,454],[-39,438],[-49,351],[-66,313],[-144,292],[-184,270],[-206,327],[-212,329],[-223,315],[-280,187],[-283,134],[-266,108],[-241,96],[-224,101],[-208,117],[-185,248],[-97,271],[-74,271],[-99,180],[-154,64],[-224,-62],[-266,-115],[-352,-199],[-424,-281],[-415,-292],[-392,-291],[-286,-223],[-220,-157],[-123,-43],[-124,-203],[-136,-290],[-152,-343],[-153,-374],[-145,-424],[-136,-442],[-113,-458],[-90,-455],[-69,-437],[-45,-357],[0,-289],[35,-208],[36,-191],[28,-186],[-51,-270],[-75,-287],[-65,-28],[-72,54],[34,277],[49,280],[126,263],[143,254],[98,177],[97,165],[119,169],[175,199],[252,194],[275,213],[284,234],[282,257],[271,275],[208,308],[131,312],[55,327],[40,389],[18,438],[3,458]]]],
        [[[[-343,-3],[-319,-64],[-301,-81],[-244,-97],[-225,-71],[-214,-40],[-212,2],[-218,24],[-268,30],[-316,46],[-329,43]]],[[[-3,44],[-31,-127],[-28,-175],[-94,-177],[-86,-151],[-104,-103],[-113,0],[-120,197],[-110,243],[-114,253],[-137,270],[-181,280],[-188,273],[-193,235],[-176,44],[-179,-124],[-163,-192],[-310,-226],[-365,-255],[-375,-265],[-388,-300],[-382,-320],[-354,-340],[-322,-354],[-302,-355],[-234,-307],[-70,-272],[-27,-268],[185,-263],[262,-273],[330,-294],[359,-281],[382,-253],[388,-225],[372,-198],[350,-184],[288,-165],[57,-168],[74,-89],[127,-55],[149,-27],[281,84],[298,117],[248,170],[228,181],[213,177],[159,93],[82,-6],[82,50],[99,228],[115,296],[107,312],[89,328],[30,355],[15,351]]]],
        [[[[-102,414],[-110,403],[-114,381],[-120,149],[-292,114],[-333,95],[-309,55],[-272,38],[-261,42],[-246,62],[-221,72],[-128,94],[-139,-7],[-158,-75],[-198,-151],[-266,-243],[-317,-298],[-403,-370],[-416,-391],[-393,-390],[-304,-340],[-191,-262],[-121,-182],[-61,-67],[-17,-143],[81,-287],[147,-362],[201,-403],[234,-414],[290,-394],[416,-366],[403,-349],[383,-336],[186,-221],[123,-161],[39,-59],[-10,23],[-23,107],[71,100],[185,72],[210,83],[211,114],[169,151],[122,166],[77,158],[-25,154],[-6,351],[-54,397]]]],
        [[[[27,141],[-33,137],[-120,116],[-157,101],[-166,89],[-166,73],[-151,62],[-57,82],[5,88],[-31,14],[-60,-9],[-61,-59],[-35,-59],[-207,-96],[-270,-123],[-280,-136],[-272,-168],[-222,-185],[-121,-153],[-25,-134],[-31,-263],[-54,-313],[-84,-348],[-190,-323],[-201,-327],[-167,-378],[-88,-463],[-53,-455],[-22,-434],[44,-359],[55,-339],[81,-230],[72,-128],[170,-124],[265,-133],[276,-123],[283,-104],[281,-74],[258,-54],[57,-51],[42,-37],[27,-22],[87,47],[97,68],[99,98],[95,115],[79,130]]],[[[-244,389],[-253,382],[-252,365],[-229,305],[-197,273],[-168,271],[-155,298],[-162,335],[-205,375]]],[[[-102,434],[-102,399],[-84,353],[-53,318],[-27,315],[-17,334],[-20,383],[-45,412]]],[[[125,463],[113,457],[104,426],[83,395],[10,305],[-24,272],[-155,250],[-230,231],[-276,213],[-295,216],[-305,211],[-374,93],[-372,37],[-357,-4],[-340,-10],[-330,-7],[-309,15],[-293,96],[-275,142],[-205,178],[-98,203],[26,210],[178,200],[209,194],[235,180],[231,157],[212,122],[214,111],[332,115],[357,124],[370,145],[374,181],[364,208],[347,221],[172,259],[77,272],[140,335],[190,370],[190,415],[183,440],[164,454]]]],
    ],
    '华南农学院': [
        [[[[-71,-90],[-254,-122],[-328,-145],[-343,-159],[-346,-196],[-296,-234],[-191,-192],[-67,-164],[-49,-411],[-39,-439],[-23,-452],[-8,-446],[4,-415],[34,-285],[45,-150],[93,-142],[161,-142],[313,-168],[333,-162],[346,-125],[346,-108],[336,-89],[296,-62],[213,-72],[35,-80],[32,-16],[24,13],[-6,39],[-45,58],[-63,13]]],[[[16,448],[6,422],[4,398],[9,264],[-78,160],[-66,157],[-17,178],[5,180],[19,120],[41,73],[96,36],[149,28],[225,26],[251,30],[284,45],[298,64],[303,86],[297,202],[289,199],[257,145],[220,128],[177,121],[142,124],[104,131],[86,144],[67,179],[60,214],[80,236],[186,320],[198,342],[198,371],[167,394],[146,397],[109,348],[56,301],[64,435],[47,450]]],[[[-305,167],[-297,166],[-278,179],[-179,267],[-191,216],[-200,60],[-186,5],[-164,-18],[-147,4],[-140,31],[-129,204],[-133,260],[-165,288],[-95,374],[-86,403],[-89,416],[-126,452]]]],
        [[[[-62,444],[-78,387],[-83,284],[-152,278],[-211,264],[-273,241],[-296,221],[-288,205],[-260,185],[-216,212],[-147,227],[-100,232],[-91,228],[-87,214],[-109,123],[-144,89],[-168,72],[-254,35],[-348,-18],[-333,-45],[-325,-84],[-311,-292],[-286,-341],[-273,-349],[-266,-346],[-252,-320],[-251,-298],[-270,-200],[-279,-57],[-272,-33],[-246,-8],[-218,5],[-199,6],[-159,-50],[-148,-58],[-129,-59],[-115,-47],[-111,7],[-115,30],[-12,33],[-86,-52],[-175,-83],[-185,-103],[-180,-116],[-156,-127],[-110,-106],[-98,-108],[-94,-151],[-156,-163],[-190,-184],[-197,-196],[-189,-206],[-164,-216],[-119,-206],[-99,-208],[-102,-239],[-88,-286],[-73,-320],[-59,-327],[-42,-320],[-26,-289],[-10,-198],[67,-212],[85,-205],[94,-187],[91,-157],[77,-130],[-7,-134],[-6,-106],[-23,-92],[55,-97],[65,-93],[69,-83],[66,-62],[53,-40],[13,-36],[10,-31],[74,35],[187,16],[220,-2],[224,-22],[207,-178],[187,-272],[164,-312],[139,-335],[122,-339],[73,-332],[60,-337],[84,-368],[126,-401],[148,-451],[171,-452],[196,-440],[229,-414],[284,-327],[297,-295],[314,-207],[325,-94],[348,-19],[347,4],[327,31],[311,41],[205,71],[128,83],[128,131],[94,146],[77,149],[61,141],[30,98],[-23,93],[-27,99],[16,173],[37,238],[166,230],[245,196],[273,193],[293,204],[297,215],[295,248],[284,276],[254,291],[227,296],[34,292],[34,404],[-18,449],[-50,452]]]],
        [[[[161,128],[158,114],[136,88],[62,29],[8,95],[-7,98],[-27,71],[-9,10],[58,-121],[130,-201],[260,-296],[377,-256],[414,-249],[424,-238],[420,-219],[369,-201],[310,-171],[298,-157],[194,-96],[142,-57],[98,-10],[106,1],[151,26],[213,49],[234,72],[235,105],[199,140],[188,144]]],[[[-30,454],[-39,438],[-49,351],[-66,313],[-144,292],[-184,270],[-206,327],[-212,329],[-223,315],[-280,187],[-283,134],[-266,108],[-241,96],[-224,101],[-208,117],[-185,248],[-97,271],[-74,271],[-99,180],[-154,64],[-224,-62],[-266,-115],[-352,-199],[-424,-281],[-415,-292],[-392,-291],[-286,-223],[-220,-157],[-123,-43],[-124,-203],[-136,-290],[-152,-343],[-153,-374],[-145,-424],[-136,-442],[-113,-458],[-90,-455],[-69,-437],[-45,-357],[0,-289],[35,-208],[36,-191],[28,-186],[-51,-270],[-75,-287],[-65,-28],[-72,54],[34,277],[49,280],[126,263],[143,254],[98,177],[97,165],[119,169],[175,199],[252,194],[275,213],[284,234],[282,257],[271,275],[208,308],[131,312],[55,327],[40,389],[18,438],[3,458]]]],
        [[[[27,141],[-33,137],[-120,116],[-157,101],[-166,89],[-166,73],[-151,62],[-57,82],[5,88],[-31,14],[-60,-9],[-61,-59],[-35,-59],[-207,-96],[-270,-123],[-280,-136],[-272,-168],[-222,-185],[-121,-153],[-25,-134],[-31,-263],[-54,-313],[-84,-348],[-190,-323],[-201,-327],[-167,-378],[-88,-463],[-53,-455],[-22,-434],[44,-359],[55,-339],[81,-230],[72,-128],[170,-124],[265,-133],[276,-123],[283,-104],[281,-74],[258,-54],[57,-51],[42,-37],[27,-22],[87,47],[97,68],[99,98],[95,115],[79,130]]],[[[-244,389],[-253,382],[-252,365],[-229,305],[-197,273],[-168,271],[-155,298],[-162,335],[-205,375]]],[[[-102,434],[-102,399],[-84,353],[-53,318],[-27,315],[-17,334],[-20,383],[-45,412]]],[[[125,463],[113,457],[104,426],[83,395],[10,305],[-24,272],[-155,250],[-230,231],[-276,213],[-295,216],[-305,211],[-374,93],[-372,37],[-357,-4],[-340,-10],[-330,-7],[-309,15],[-293,96],[-275,142],[-205,178],[-98,203],[26,210],[178,200],[209,194],[235,180],[231,157],[212,122],[214,111],[332,115],[357,124],[370,145],[374,181],[364,208],[347,221],[172,259],[77,272],[140,335],[190,370],[190,415],[183,440],[164,454]]]],
        [[[[49,187],[-1,169],[-54,132],[-29,106],[3,94],[60,108],[121,102],[142,107],[152,148],[138,183],[108,191]]],[[[-191,404],[-352,347],[-416,316],[-430,301],[-425,278],[-404,264],[-338,319],[-203,369],[-241,294],[-296,211],[-304,189],[-299,145],[-268,111],[-241,48],[-247,17],[-264,-7],[-301,-14],[-329,-5],[-337,102],[-330,158],[-316,201],[-318,229],[-328,256],[-341,270],[-368,272],[-380,260],[-389,159],[-404,-175],[-424,-351],[-404,-421],[-368,-446],[-341,-411],[-345,-239],[-335,-73],[-305,-98],[-288,-142],[-252,-144],[-202,-111],[-187,-84],[-169,-27],[-131,-62],[-108,-73],[-87,-74],[-43,-50],[-41,-77],[-65,-171],[-91,-221],[-215,-370],[-168,-358],[-108,-328],[-67,-285],[7,-170],[36,-101],[37,-81],[13,-33],[76,-16],[69,-262],[113,-341],[131,-356],[176,-376],[278,-396],[358,-394],[421,-369],[428,-355],[430,-328],[418,-256],[418,-217],[394,-143],[365,-253],[346,-272],[293,-280],[192,-277],[158,-266],[130,-233],[119,-164],[119,-43],[109,-10],[145,-8],[241,-33],[271,-27],[293,-12],[301,3],[291,46],[275,64],[236,69],[197,59],[17,38],[-47,23],[-166,-21],[-176,98],[-216,169],[-220,192],[-160,279],[-93,346],[-92,360],[-95,385],[-111,404],[-152,432],[-163,435]]],[[[14,446],[1,419],[19,336],[-67,311],[-90,317],[-123,274],[-152,200],[-157,174],[-151,136],[-128,109],[-110,104],[-95,118],[-93,190],[-83,237],[-63,266],[-16,291],[32,294],[79,285],[110,298],[200,266],[206,257],[172,220],[160,195],[240,206],[285,194],[322,202],[343,221],[348,264],[325,294],[275,322],[124,338],[108,384],[92,409],[56,441]]]],
    ],
    '華南農業博物館': [
        [[[[-28,-461],[0,-469],[19,-462],[24,-452],[25,-296],[292,-283],[313,-280],[321,-270],[318,-257],[305,-240],[264,-217],[196,-226],[25,-233],[25,-161],[408,-145],[436,-142],[444,-131],[443,-118],[430,-101],[397,-76],[379,-71],[319,-82],[133,-90],[162,-62],[202,18],[358,27],[378,33],[384,45],[379,58],[338,94],[222,83],[229,112],[218,133],[182,152],[155,158],[143,154],[139,144],[146,119],[146,79],[24,72],[24,155],[288,169],[312,181],[312,195],[301,210],[260,237],[201,227],[94,221],[142,305],[381,319],[402,325],[409,337],[393,368],[362,387],[170,370],[184,409],[181,430],[152,453],[110,469],[94,467],[90,460],[101,423],[94,366],[-104,353],[-113,412],[-122,432],[-141,441],[-184,446],[-202,442],[-209,432],[-186,397],[-177,350],[-366,338],[-410,343],[-422,333],[-407,297],[-379,278],[-167,287],[-160,235],[-140,218],[-116,211],[-284,203],[-336,208],[-343,198],[-337,179],[-309,146],[-271,139],[-49,152],[-49,68],[-155,62],[-168,120],[-204,132],[-234,134],[-245,130],[-249,121],[-228,59],[-335,53],[-388,59],[-397,56],[-400,46],[-387,17],[-358,-8],[-337,-11],[-215,-4],[-210,-61],[-203,-75],[-157,-97],[-139,-91],[-133,-71],[-145,-1],[-50,5],[-50,-95],[-367,-106],[-430,-98],[-440,-102],[-444,-112],[-428,-149],[-416,-162],[-389,-170],[-50,-163],[-51,-235],[-257,-243],[-310,-237],[-319,-240],[-322,-249],[-305,-285],[-274,-304],[-51,-298],[-58,-428],[-48,-446]],[[116,-84],[126,-90],[24,-94],[24,8],[133,15],[113,-69]],[[65,220],[-102,212],[-90,220],[-86,235],[-94,291],[79,302],[62,244]]]],
        [[[[-33,-25],[-46,4],[-104,66],[-133,88],[-152,85],[-172,60],[-173,44],[-85,-56],[-165,-58],[-214,-54],[-226,-60],[-226,-72],[-204,-105],[-183,-117],[-48,-112],[-48,-174],[-200,-180],[-255,-174],[-266,-177],[-270,-188],[-250,-225],[-216,-244],[-48,-238],[-55,-364],[-32,-390],[8,-403],[20,-396],[25,-383],[23,-236],[241,-226],[263,-220],[270,-206],[250,-171],[218,-154],[152,-165],[22,-172],[21,-110],[199,-102],[218,-90],[207,-62],[180,-39],[73,-48],[122,9],[144,44],[139,68],[101,102],[280,112],[280,-364],[117,-305],[100,-308],[96,-318],[106,-340],[134,-366],[242,-436],[304,-460],[338,-445],[353,-425],[358,-394],[360,152],[342,170],[312,178],[25,162],[28,256],[372,278],[387,288],[389,296],[375,322],[351,343],[329,348],[270,337],[30,322],[30,431],[1,454],[-44,466],[-54,463],[-57,454],[-44,405],[-45,320],[-308,304],[-387,304],[-389,288],[-374,260],[-360,244],[-340,236],[-45,252],[-47,160],[-272,146],[-340,176],[-359,177],[-364,170],[-350,64],[-355,-322],[-362,-414],[-359,-432],[-342,-450],[-302,-466],[-284,-458],[-280,-448],[-275,82],[77,100],[51,32],[-8,-52],[-65,-54],[-42,-39]]]],
        [[[[-141,-108],[246,-89],[270,-83],[275,-72],[251,-38],[217,-23],[157,-34],[-139,-48],[-203,-44],[-202,-66],[-188,-90],[-170,-103]]],[[[-211,93],[315,120],[319,138],[301,166],[332,335],[329,350],[309,367],[290,373],[130,364],[128,442],[108,456],[67,468],[53,464],[49,454],[62,413],[62,361],[-53,354],[-61,426],[-92,444],[-121,450],[-136,447],[-140,437],[-124,399],[-120,351],[-242,344],[-289,358],[-318,357],[-322,345],[-303,296],[-282,131],[-282,86],[-272,71],[-233,59],[-216,65]],[[-218,148],[-222,193],[-113,199],[-111,154]],[[-44,156],[-47,201],[58,207],[57,162]],[[234,170],[122,164],[124,210],[240,216]],[[-118,296],[-115,256],[-229,249],[-233,289]],[[61,305],[59,264],[-49,258],[-51,299]],[[128,308],[253,315],[248,273],[126,267]]],[[[268,-191],[374,-184],[390,-176],[392,-165],[363,-129],[335,-119],[275,-130],[-248,-153],[-231,-11],[305,12],[329,19],[334,30],[327,46],[291,76],[273,80],[216,69],[-234,49],[-275,68],[-306,73],[-313,60],[-304,5],[-306,-68],[-324,-179],[-339,-232],[-385,-332],[-468,-442],[-473,-461],[-460,-468],[-429,-452],[-359,-389],[-298,-300],[-262,-213],[-180,-209],[-186,-382],[-265,-396],[-303,-397],[-311,-403],[-306,-428],[-266,-460],[-243,-465],[-152,-438],[-20,-388],[66,-346],[77,-335],[77,-324],[51,-318],[-115,-364],[-110,-206],[-38,-203],[56,-298],[157,-366],[305,-427],[418,-457],[439,-455],[469,-416],[473,-406],[467,-396],[296,-352],[186,-308],[295,-256],[294,-226]],[[207,-231],[123,-270],[43,-199],[245,-191]]]],
        [[[[-153,273],[-160,295],[-205,341],[-273,396],[-295,400],[-321,373],[-321,353],[-204,240],[-383,230],[-439,236],[-449,233],[-452,224],[-436,189],[-408,167],[-191,175],[-197,157],[-194,146],[-120,83],[-265,77],[-321,81],[-327,71],[-319,49],[-300,23],[-278,16],[-44,27],[-44,-13],[-199,-22],[-253,-17],[-263,-28],[-249,-62],[-225,-82],[-44,-77],[-44,-126],[-333,-140],[-396,-137],[-399,-146],[-390,-172],[-371,-197],[-360,-201],[-122,-193],[-276,-293],[-457,-382],[-468,-393],[-465,-409],[-451,-413],[-394,-398],[-255,-343],[-149,-287],[-45,-215],[-51,-424],[-29,-453],[-4,-463],[15,-463],[27,-449],[29,-438],[29,-208],[124,-272],[255,-340],[409,-397],[427,-399],[444,-390],[468,-357],[464,-338],[261,-267],[172,-227],[94,-183],[381,-168],[393,-159],[394,-146],[363,-111],[340,-104],[298,-111],[29,-124],[29,-74],[230,-63],[248,-56],[254,-43],[239,-17],[206,4],[29,-10],[29,30],[295,44],[318,56],[319,68],[311,83],[273,112],[104,97],[175,151],[174,169],[156,194],[430,210],[450,226],[436,255],[413,275],[395,280],[342,270],[143,259],[249,322],[304,369],[309,381],[302,401],[277,425],[250,438],[238,434],[225,395],[201,364],[116,285],[107,271],[107,257],[90,256],[104,430],[78,452],[37,463],[22,460],[18,449],[27,402],[17,252],[-41,249],[-57,423],[-69,434],[-111,444],[-136,441],[-141,430],[-123,391],[-111,245],[-180,241]],[[-135,179],[103,192],[72,145],[19,93],[-54,89],[-50,103],[-56,117]]]],
        [[[[286,-383],[284,-189],[457,-180],[471,-169],[472,-155],[463,-138],[440,-119],[418,-111],[374,-121],[284,-125],[283,-80],[276,-67],[247,-51],[216,-45],[204,-48],[200,-56],[210,-87],[212,-128],[-136,-142],[-191,-135],[-202,-143],[-196,-172],[-172,-199],[-140,-206],[-35,-202],[-48,-226],[-43,-244],[74,-336],[63,-340],[59,-348],[75,-373],[173,-434],[231,-458],[257,-453],[279,-426]],[[5,-202],[212,-192],[213,-375],[88,-337],[104,-327],[118,-306],[116,-281],[70,-242]]],[[[-328,112],[-328,-270],[-337,-420],[-331,-435],[-312,-451],[-284,-461],[-271,-460],[-259,-446],[-257,-434],[-256,116],[-142,125],[-124,132],[-118,146],[-131,171],[-170,194],[-256,183],[-256,417],[-265,433],[-297,451],[-331,455],[-340,444],[-328,390],[-328,178],[-412,173],[-461,179],[-472,172],[-469,148],[-445,114],[-425,105]]],[[[149,-89],[149,-11],[288,-3],[286,-83],[321,-104],[349,-101],[356,-80],[358,187],[365,210],[352,234],[327,248],[149,240],[149,278],[394,292],[413,298],[420,311],[408,337],[386,354],[363,357],[342,349],[304,346],[320,374],[312,401],[204,447],[181,439],[173,417],[176,402],[284,345],[149,337],[146,434],[118,455],[78,461],[69,449],[80,414],[81,334],[-115,323],[-156,327],[-165,325],[-168,314],[-149,279],[-120,264],[81,275],[81,237],[-49,229],[-105,247],[-121,247],[-128,240],[-112,165],[-110,-37],[-115,-85],[-108,-106],[-67,-127],[-46,-122],[-41,-103],[-43,-22],[80,-14],[74,-67],[82,-91],[107,-109],[127,-115],[143,-109]],[[81,42],[-43,34],[-44,75],[81,82]],[[289,54],[149,45],[149,85],[289,93]],[[81,178],[81,138],[-45,130],[-46,170]],[[290,190],[289,150],[149,141],[149,181]]]],
        [[[[-233,-147],[-241,-409],[-214,-438],[-179,-444],[-166,-429],[-164,-416],[-160,-110],[-41,-39],[-15,-17],[-10,-5],[-18,5],[-37,4],[-160,-48],[-157,139],[-39,148],[-23,168],[-37,192],[-67,213],[-156,205],[-156,411],[-172,429],[-217,443],[-236,440],[-240,431],[-229,383],[-230,201],[-274,198],[-249,284],[-253,301],[-286,327],[-328,337],[-333,329],[-331,290],[-348,197],[-416,-17],[-413,-29],[-404,-33],[-373,-8],[-327,65],[-297,131],[-230,135],[-232,-77],[-372,-124],[-436,-131],[-444,-142],[-421,-181],[-378,-202],[-346,-196]]],[[[306,83],[329,177],[368,180],[351,-136],[334,-266],[316,-346],[173,-282],[152,-280],[144,-292],[164,-323],[228,-379],[287,-418],[326,-432],[349,-426],[377,-400],[397,-338],[425,-120],[444,218],[430,237],[399,248],[95,228],[137,317],[161,391],[153,410],[133,427],[103,443],[84,444],[75,434],[75,400],[64,355],[19,234],[-39,117],[-105,15],[-106,-8],[-80,-4],[-42,30],[57,159],[118,163],[85,72],[43,-16],[-7,-99],[-81,-194],[-83,-217],[-63,-217],[-27,-194],[37,-135],[98,-54],[141,21],[199,168],[250,172],[210,22],[150,-115],[75,-237],[-26,-362],[-28,-385],[-14,-388],[2,-381],[71,-326],[168,-216],[246,-82]]]],
        [[[[111,-452],[116,-396],[353,-389],[385,-382],[385,-358],[363,-322],[383,-202],[394,-179],[385,-152],[347,-134],[117,-146],[117,-77],[318,-67],[349,-61],[350,-44],[328,-8],[347,92],[356,113],[376,115],[400,142],[472,259],[476,274],[460,301],[433,315],[244,305],[245,433],[228,447],[176,457],[160,454],[156,445],[170,403],[171,301],[76,294],[79,321],[70,335],[48,342],[20,339],[-14,220],[-54,120],[-44,95],[-19,83],[2,82],[17,102],[39,159],[49,87],[41,-421],[51,-438],[69,-450],[96,-457]],[[116,-210],[314,-201],[299,-320],[116,-327]],[[117,-14],[117,83],[275,92],[265,-6]],[[61,229],[388,248],[350,136],[332,148],[305,155],[110,145],[59,166],[41,164]]],[[[-295,-434],[-294,-354],[-56,-344],[-33,-339],[-25,-325],[-45,-294],[-76,-277],[-121,-285],[-293,-293],[-293,-243],[-84,-234],[-62,-229],[-54,-215],[-67,-191],[-98,-169],[-293,-183],[-292,-137],[-95,-128],[-64,-122],[-63,-107],[-83,-76],[-64,74],[-56,96],[-75,123],[-92,131],[-295,120],[-326,135],[-295,175],[-273,161],[-248,159],[-123,168],[-95,178],[-94,191],[-102,206],[-139,229],[-262,217],[-204,307],[-67,185],[-56,184],[-36,197],[-25,211],[-21,228],[-28,244],[-51,267],[-174,361],[-158,394],[-160,412],[-191,441],[-224,456],[-234,445],[-250,376],[-293,291],[-364,182],[-467,50],[-476,28],[-468,14],[-448,19],[-360,98],[-363,-349],[-369,-404],[-359,-427],[-333,-446],[-306,-448]],[[-142,-24],[-146,-73],[-292,-80],[-292,-32]],[[-133,73],[-137,32],[-291,24],[-291,63]]]],
    ],
    '所習講林農': [
        [[[[-308,-151],[-296,-69],[-68,-58],[-46,-55],[-36,-46],[-39,-28],[-58,2],[-42,138],[-36,156],[-49,186],[-82,200],[-286,189],[-288,260],[-143,293],[-33,340],[-29,359],[-36,380],[-55,409],[-70,421],[-86,418],[-109,393],[-153,367],[-256,328],[-298,316],[-349,337],[-366,338],[-374,330],[-362,278],[-360,190],[-362,7],[-371,-100],[-394,-218],[-421,-297],[-466,-393],[-468,-411],[-463,-417],[-454,-416],[-428,-397],[-378,-333],[-340,-255]],[[-288,123],[-118,133],[-128,6],[-292,-3]]],[[[96,54],[226,62],[223,-343],[217,-417],[223,-430],[241,-445],[267,-455],[286,-454],[297,-438],[298,-423],[300,66],[452,77],[467,87],[468,100],[442,134],[410,149],[356,139],[98,121],[100,239],[259,305],[364,367],[379,383],[378,403],[367,425],[343,449],[326,455],[315,452],[289,417],[242,380],[94,299],[30,319],[10,312],[24,250],[26,177],[23,50],[11,-58],[-22,-185],[-62,-278],[-130,-392],[-132,-411],[-126,-418],[-99,-408],[-53,-361],[-12,-305],[29,-230],[74,-107],[88,-35]]]],
        [[[[369,3],[398,404],[395,419],[380,433],[344,441],[82,424],[20,425],[17,412],[24,392],[44,366],[58,358],[268,370],[167,308],[36,245],[21,232],[24,214],[54,213],[168,249],[232,278],[318,329],[316,291],[178,194],[9,104],[2,87],[16,79],[-8,19],[8,377],[-2,402],[-26,416],[-44,418],[-310,398],[-358,402],[-370,394],[-358,356],[-340,338],[-321,332],[-118,345],[-220,285],[-353,219],[-372,197],[-361,186],[-311,194],[-239,218],[-141,262],[-68,303],[-70,265],[-123,225],[-222,162],[-380,84],[-398,63],[-393,54],[-374,52],[-279,79],[-181,120],[-72,181],[-81,35],[-46,8],[-18,4],[-54,-37],[-150,-41],[-213,-21],[-228,-21],[-235,-27],[-216,-110],[-204,-409],[-182,-434],[-139,-441],[-127,-429],[-126,-402],[273,-395],[296,-388],[295,-362],[276,-329],[300,-88],[307,-70],[303,-50],[282,-30],[254,-22],[36,-32],[79,8],[84,23],[73,49],[34,82],[80,92],[166,124],[312,203],[297,25],[312,8],[337,-7],[357,-8]],[[220,-92],[214,-175],[-138,-189],[-144,-110]],[[-136,-255],[208,-241],[202,-326],[-130,-334]]]],
        [[[[-345,-436],[-318,-430],[-313,-392],[-176,-387],[-145,-380],[-144,-363],[-166,-325],[-149,-200],[-143,-180],[-147,-166],[-169,-145],[-192,-137],[-332,-146],[-396,-126],[-413,-125],[-421,-131],[-398,-211],[-388,-338],[-389,-402],[-374,-424]],[[-235,-323],[-318,-326],[-327,-213],[-225,-206]]],[[[-156,-62],[-140,-53],[-136,-37],[-158,-6],[-181,8],[-232,-1],[-350,-8],[-410,-6],[-409,-31],[-392,-58],[-372,-72]]],[[[-156,58],[-140,67],[-136,85],[-160,115],[-186,128],[-232,119],[-350,111],[-410,113],[-411,92],[-389,58],[-371,47]]],[[[-109,189],[-86,196],[-82,215],[-106,244],[-143,261],[-195,249],[-429,236],[-481,238],[-484,230],[-477,210],[-459,184],[-439,171]]],[[[-218,262],[-201,264],[-185,282],[-175,307],[-181,326],[-331,408],[-352,412],[-373,403],[-383,378],[-378,357]]],[[[363,-261],[460,-257],[484,-245],[477,-217],[444,-191],[424,-188],[397,-199],[363,-200],[363,-142],[435,-137],[448,-128],[443,-106],[426,-85],[408,-75],[363,-82],[368,-8],[350,21],[324,30],[181,22],[182,69],[432,82],[451,88],[457,101],[451,117],[435,137],[417,146],[260,132],[262,186],[351,191],[370,197],[376,209],[360,236],[336,252],[264,244],[266,293],[402,303],[415,312],[414,328],[394,353],[372,364],[267,353],[269,434],[262,446],[235,459],[205,464],[192,459],[200,422],[200,349],[101,342],[101,398],[93,419],[62,433],[20,434],[17,423],[32,386],[34,338],[-70,332],[-119,339],[-130,329],[-117,300],[-90,276],[-60,273],[35,279],[36,231],[-23,228],[-65,235],[-74,232],[-77,224],[-65,198],[-44,176],[-16,171],[37,173],[38,122],[-65,116],[-126,121],[-132,116],[-132,103],[-114,72],[-100,62],[-72,57],[115,66],[115,19],[12,13],[-39,31],[-57,29],[-52,-100],[-124,-96],[-135,-102],[-134,-117],[-113,-149],[-89,-158],[-52,-159],[-53,-217],[-140,-212],[-151,-222],[-137,-253],[-115,-274],[-98,-279],[-53,-277],[-55,-433],[-42,-449],[-18,-462],[0,-464],[11,-454],[15,-275],[293,-263],[293,-374],[178,-333],[157,-335],[154,-348],[196,-392],[261,-438],[301,-459],[332,-459],[355,-439],[363,-419]],[[15,-214],[15,-156],[114,-152],[114,-210]],[[179,-208],[180,-149],[293,-144],[293,-203]],[[114,-93],[15,-98],[15,-47],[115,-41]],[[293,-85],[180,-91],[181,-38],[293,-31]],[[102,176],[196,182],[195,130],[103,124]],[[197,240],[102,234],[102,283],[199,289]]]],
        [[[[-220,-460],[-202,-453],[-196,-430],[-190,3],[-97,-102],[-79,-104],[-65,-97],[-46,-77],[-42,-62],[-68,-22],[-150,60],[-167,68],[-190,66],[-188,130],[-70,136],[-52,142],[-48,155],[-68,186],[-98,205],[-188,196],[-187,408],[-193,421],[-208,429],[-252,441],[-268,437],[-274,425],[-258,381],[-260,191],[-372,184],[-426,189],[-439,181],[-426,143],[-397,118],[-278,123],[-362,-62],[-471,-238],[-478,-259],[-471,-272],[-453,-268],[-400,-215],[-319,-105],[-260,0],[-266,-337],[-275,-420],[-258,-445]]],[[[111,-425],[122,-443],[161,-463],[185,-457],[190,-434],[192,96],[196,44],[244,-46],[308,-149],[384,-253],[407,-276],[425,-279],[462,-262],[478,-241],[468,-223],[394,-142],[330,-53],[212,154],[374,166],[395,181],[394,206],[373,226],[338,239],[192,221],[192,434],[168,454],[124,463],[107,459],[102,448],[117,403],[118,216],[12,208],[-48,214],[-61,206],[-48,171],[-20,145],[5,141],[82,147],[-2,-56],[-121,-274],[-126,-293],[-124,-303],[-114,-306],[-88,-290],[-4,-180],[58,-76],[114,34],[118,78]]],[[[114,34],[112,7],[116,27]]]],
        [[[[-141,-108],[246,-89],[270,-83],[275,-72],[251,-38],[217,-23],[157,-34],[-139,-48],[-203,-44],[-202,-66],[-188,-90],[-170,-103]]],[[[-211,93],[315,120],[319,138],[301,166],[332,335],[329,350],[309,367],[290,373],[130,364],[128,442],[108,456],[67,468],[53,464],[49,454],[62,413],[62,361],[-53,354],[-61,426],[-92,444],[-121,450],[-136,447],[-140,437],[-124,399],[-120,351],[-242,344],[-289,358],[-318,357],[-322,345],[-303,296],[-282,131],[-282,86],[-272,71],[-233,59],[-216,65]],[[-218,148],[-222,193],[-113,199],[-111,154]],[[-44,156],[-47,201],[58,207],[57,162]],[[234,170],[122,164],[124,210],[240,216]],[[-118,296],[-115,256],[-229,249],[-233,289]],[[61,305],[59,264],[-49,258],[-51,299]],[[128,308],[253,315],[248,273],[126,267]]],[[[268,-191],[374,-184],[390,-176],[392,-165],[363,-129],[335,-119],[275,-130],[-248,-153],[-231,-11],[305,12],[329,19],[334,30],[327,46],[291,76],[273,80],[216,69],[-234,49],[-275,68],[-306,73],[-313,60],[-304,5],[-306,-68],[-324,-179],[-339,-232],[-385,-332],[-468,-442],[-473,-461],[-460,-468],[-429,-452],[-359,-389],[-298,-300],[-262,-213],[-180,-209],[-186,-382],[-265,-396],[-303,-397],[-311,-403],[-306,-428],[-266,-460],[-243,-465],[-152,-438],[-20,-388],[66,-346],[77,-335],[77,-324],[51,-318],[-115,-364],[-110,-206],[-38,-203],[56,-298],[157,-366],[305,-427],[418,-457],[439,-455],[469,-416],[473,-406],[467,-396],[296,-352],[186,-308],[295,-256],[294,-226]],[[207,-231],[123,-270],[43,-199],[245,-191]]]],
    ],
    '臺文天': [
        [[[[-372,-439],[-329,-444],[374,-422],[392,-417],[397,-406],[376,-368],[353,-358],[316,-365],[25,-374],[26,-336],[217,-330],[237,-321],[232,-295],[205,-270],[27,-280],[26,-255],[19,-243],[-26,-228],[141,-208],[204,-250],[226,-247],[245,-212],[235,-194],[186,-162],[93,-116],[219,-105],[226,-94],[220,-78],[199,-55],[183,-50],[142,-58],[-249,-75],[-246,-98],[-220,-129],[-129,-130],[-198,-180],[-271,-176],[-272,-194],[-251,-228],[-233,-239],[-212,-242],[-48,-230],[-53,-240],[-41,-282],[-204,-288],[-256,-283],[-262,-292],[-253,-317],[-237,-334],[-214,-343],[-41,-338],[-42,-374],[-342,-384],[-403,-380],[-409,-390],[-400,-412]],[[-38,-124],[63,-118],[49,-148],[63,-166],[-103,-178]]],[[[-321,-54],[329,-22],[272,-106],[270,-124],[286,-131],[312,-116],[431,-14],[435,-2],[414,31],[379,42],[-300,6],[-294,32],[-298,49],[-334,64],[-349,58],[-361,38],[-401,-58],[-435,-122],[-431,-144],[-399,-166],[-375,-166]]],[[[-169,42],[219,60],[234,74],[219,106],[234,168],[221,185],[192,196],[-180,176],[-229,189],[-250,186],[-254,174],[-237,124],[-232,42],[-215,26],[-188,18],[-174,24]],[[-174,118],[161,138],[156,110],[-173,96]]],[[[-199,198],[248,224],[260,231],[260,247],[237,272],[216,284],[174,276],[23,268],[24,298],[316,314],[332,320],[336,335],[315,365],[291,378],[250,368],[25,354],[22,416],[-10,435],[-50,444],[-63,440],[-67,430],[-50,391],[-48,352],[-300,338],[-360,340],[-362,326],[-349,299],[-334,286],[-313,281],[-48,294],[-48,264],[-231,254],[-278,257],[-278,236],[-253,204]]]],
        [[[[229,204],[408,215],[426,222],[432,241],[397,279],[368,290],[309,281],[30,264],[29,418],[5,436],[-32,444],[-60,441],[-65,431],[-50,389],[-48,260],[-343,242],[-419,244],[-422,229],[-413,208],[-384,176],[-351,171],[-238,178],[-138,-3],[-53,-120],[-126,-192],[-221,-266],[-326,-337],[-444,-406],[-455,-418],[-452,-434],[-429,-436],[-378,-421],[-235,-353],[-98,-261],[-1,-174],[127,-286],[274,-386],[384,-444],[406,-442],[428,-428],[455,-397],[453,-379],[327,-319],[224,-257],[131,-188],[49,-116],[148,34]],[[-158,183],[135,199],[74,62],[-4,-62],[-87,53]]]],
        [[[[-455,-406],[-410,-396],[-342,-363],[-227,-291],[-134,-207],[-65,-111],[-18,-2],[56,-116],[148,-221],[258,-316],[392,-404],[420,-400],[454,-375],[466,-356],[460,-346],[317,-264],[208,-178],[115,-76],[38,40],[371,59],[387,69],[388,77],[376,101],[344,126],[326,132],[282,121],[8,105],[24,312],[302,332],[317,342],[318,350],[313,366],[296,385],[258,406],[202,395],[-158,371],[-284,363],[-344,366],[-346,354],[-331,321],[-314,301],[-298,295],[-58,308],[-68,147],[-74,101],[-342,85],[-398,88],[-401,73],[-389,48],[-357,22],[-336,19],[-88,33],[-131,-74],[-204,-176],[-308,-273],[-460,-378],[-466,-392]]]],
    ],
}
