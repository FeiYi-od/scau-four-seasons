# SPDX-License-Identifier: MIT
"""Three SCAU architectural studies. Local XY in metres, front faces south.
Footprints adapted from OpenStreetMap contributors (ODbL 1.0).
See refs/modern/notes.md for photographic and planning references.
"""
from math import atan2, cos, sin, pi, hypot

BRICK = '#b7654d'
RUST = '#aa523f'
TERRA = '#c27a5d'
EAVE = '#f2e6ce'
WHITE = '#f8f2e3'
DECK = '#c8c0ad'
GREY = '#a9aba2'
GLASS = '#385864'
DARK = '#29424c'
BLUE = '#577a82'
PALE = '#87a5a3'
TILE = '#2c7963'
VALLEY = '#246955'
RIDGE = '#549779'
GILT = '#d9b579'


class Study:
    """Geometry adapter keeps all plan measurements in local survey coordinates."""
    def __init__(self, m, sx, sy):
        self.m, self.sx, self.sy = m, sx, sy

    def box(self, x, y, z, w, d, h, col, a=0):
        self.m.box(x*self.sx, y*self.sy, z, w*self.sx, d*self.sy, h, col, a)

    def cyl(self, x, y, z, r, h, col, n=10):
        self.m.cylinder(x*self.sx, y*self.sy, z, r, h, col, n)

    def slab(self, p, z, top, c):
        self.m.poly([(x*self.sx, y*self.sy) for x,y in p], z, top, c)

    def face(self, p, c):
        self.m.face([(x*self.sx, y*self.sy, z) for x,y,z in p], c)

    def rail(self, a, b, z, w, h, c):
        x,y=a; u,v=b
        self.box((x+u)/2, (y+v)/2, z, hypot(u-x,v-y), w, h, c, atan2(v-y,u-x))

    def front(self, x, y, z, w, h, col, side=-1):
        p=[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)]
        self.face(p if side<0 else p[::-1],col)

    def side(self, x, y, z, d, h, col, side=1):
        p=[(x,y-d/2,z-h/2),(x,y+d/2,z-h/2),(x,y+d/2,z+h/2),(x,y-d/2,z+h/2)]
        self.face(p if side>0 else p[::-1], col)

    def steps(self, x, y0, top, w, run, n):
        for i in range(n):
            h=top*(i+1)/n
            self.box(x,y0+run*(i+.5)/n,h/2,w,run/n,h,DECK if i%2 else '#d6cebb')

    def hip(self, x, y, z, width, depth, rise, ridge, n):
        """Upturned compound hip, curved eaves, ridge caps, two slopes of green tiles."""
        def corners(t):
            a=((1-t)*width+t*ridge)*.5
            b=(1-t)*depth*.5
            return [(-a,-b),(a,-b),(a,b),(-a,b)]
        def point(side,u,t):
            ring=corners(t)
            a,b=ring[side],ring[(side+1)%4]
            c=abs(2*u-1)**7
            f=1+(.023*c if t<.01 else 0)
            return (x+(a[0]*(1-u)+b[0]*u)*f, y+(a[1]*(1-u)+b[1]*u)*f,
                    z+rise*(t*(.64+.36*t) + .134*c*(1-t)**3))
        def dz(p,d):
            return p[0],p[1],p[2]+d
        def quad(a,b,c,d,col):
            self.face([a,b,c],col)
            if sum((u-v)**2 for u,v in zip(d,c))>1e-8:self.face([a,c,d],col)
        for s in range(4):
            count=n if s%2==0 else max(10,n//2)
            for j in range(count):
                u,v=j/count,(j+1)/count
                a,b=point(s,u,0),point(s,v,0)
                quad(dz(a,-.38),dz(b,-.38),b,a,EAVE)
                self.face([dz(b,-.38),dz(a,-.38),(x,y,z-.5)],VALLEY)
                for k,(lo,hi) in enumerate([(0,.19),(.19,.57),(.57,1)]):
                    c=VALLEY if k==0 else (TILE if j%3 else '#338066')
                    if j==0 or j==count-1: c=RIDGE
                    aa,bb,cc,dd=point(s,u,lo),point(s,v,lo),point(s,v,hi),point(s,u,hi)
                    quad(aa,bb,cc,dd,c)
                    if s%2==0 and k>0 and hi>0:
                        p,q=dz(aa,.046),dz(dd,.046)
                        quad(p,(p[0]+.07*(1-s),p[1],p[2]),(q[0]+.07*(1-s),q[1],q[2]),q,RIDGE)
        self.box(x,y,z+rise,ridge+.5,.46,.37,RIDGE)
        for side in (-1,1):
            self.box(x+side*ridge/2,y,z+rise+.19,.45,.52,.48,GILT)
            for back in (-1,1):
                self.cyl(x+side*width*.511,y+back*depth*.511,z+rise*.134+.12,.16,.45,GILT,7)


def admin(m):
    b=m.box
    # Tiered office block, recessed central glazing, open gallery under the crown.
    b(0,10.7,16.8,66,21,33.6,RUST)
    b(0,10.7,33.7,66.6,21.6,.55,EAVE)
    b(0,10.7,34,64,19,.46,DECK)
    b(0,7,35.3,56,21.5,3.25,BRICK)
    b(0,7.3,37,57,22,.4,EAVE)
    b(0,7,38.6,49,18,3.1,GLASS)
    b(0,6.8,40.25,54,19.8,.5,WHITE)
    for j in range(8):
        z=2.55+4*j
        for x in range(-30,31,4):
            m.front(x,21.26,z,2.6,2.15,GLASS if j%3 else BLUE,1)
            m.front(x,21.30,z-.96,2.8,.22,EAVE,1)
        for s in [-1,1]:
            for yy in (2.8,6.6,10.4,14.2,18.0):
                m.side(33.06*s,yy,z,2.75,2.1,GLASS,s)
            m.side(33.1*s,10.9,z-1.32,20.6,.18,EAVE,s)
    # Upper colonnade.
    for s in [-1,1]:
        for x in [9,11,15,19,23]:
            b(s*x,-2.38,38.55,.64,.7,3.5,EAVE if x<13 else BRICK)
            b(s*x,16.25,38.55,.65,.6,3.5,EAVE)
        for yy in (1.8,6.0,10.2,14.4):
            b(s*24.9,yy,38.5,.7,.8,3.34,BRICK)
        b(20.75*s,-3.95,35.1,14.8,.48,1.9,GLASS)
        for j in range(5):
            b(s*(13.65+j*3.55),-4.2,35.15,.87,.63,2.68,BRICK)
    m.hip(0,6.1,40.55,59,26.8,7.8,26.4,36)
    # Main glass lightwell.
    b(0,-3.1,18,14.5,7,36,DARK)
    for j in range(8):
        z=3.15+j*4.18
        m.front(0,-6.67,z,14,3.84,BLUE if j in (2,3,6) else GLASS)
        m.front(0,-6.73,z,14,.13,DARK)
        b(0,-6.81,z+1.96,14.4,.52,.54,DECK if j>=4 else DARK)
    for i in range(-6,7):
        m.front(i*1.08,-6.92,18.2,.115,35.1,DARK)
    m.front(0,-3.84,37.35,17.7,5.5,GLASS)
    for i in range(-6,7):
        m.front(i*1.32,-3.91,37.35,.16,5.5,DARK)
    for j in range(4):
        m.front(0,-3.98,35.15+1.31*j,17.7,.14,DARK)
    # Twin stepped office wings and corner towers.
    for s in [-1,1]:
        for x,y,w,d,h,count in [(18.9,-1.6,23.8,11.4,32.8,6),(31.85,-4.52,15.15,15.8,26.7,4)]:
            tower=count==4
            b(s*x,y,h/2,w,d,h,BRICK if tower else TERRA)
            b(s*x,y,h+.13,w+.66,d+.66,.41,WHITE)
            b(s*x,y,h+.39,w-.57,d-.85,.16,DECK)
            front=y-d/2
            step=w/count
            b(s*x,front-.085,(h+5)/2,w-1.38,.25,h-6.5,RUST)
            for i in range(count):
                xx=s*(x-w/2+(i+.5)*step)
                b(xx,front-.23,(h+4.5)/2,step*.66,.3,h-9.7,'#a69f94')
                for j in range(5 if tower else 7):
                    z=h-2.4-j*(3.3 if tower else 3.78)
                    m.front(xx,front-.42,z,step*.63,1.84,GLASS if (i+j)%5 else BLUE)
                    m.front(xx,front-.46,z,step*.63,.1,PALE)
                    m.front(xx,front-.5,z,.1,1.84,PALE)
                    m.front(xx,front-.42,z-.99,step*.65,.14,EAVE)
                    if i==count-1:
                        for k in range(3):m.side(s*(x+w/2+.05),y+(k-1)*3.52,z,2.48,1.95,GLASS,s)
            for i in range(count+1):
                xx=s*(x-w/2+i*step)
                b(xx,front-.4,(h+4.6)/2,.93,.84,h-5.1,BRICK)
            if tower:
                b(s*x,y,27.8,w-2,d-1,1.82,GLASS)
                for k in range(4):
                    b(s*(x-6.2+k*4.1),front+.32,28,.54,.62,2.26,EAVE)
                m.hip(s*x,-6.71,29.2,18.4,12,3.21,10.3,16)
        # Low arcades and the two square end pavilions.
        b(29*s,-6.8,4.6,42,9.1,9.2,RUST)
        b(30*s,-11.71,4.3,42,1.45,.52,EAVE)
        b(30*s,-11.9,8.45,42,1.76,.66,TILE)
        for j in range(10):
            xx=(11.3+j*4.1)*s
            m.front(xx,-11.44,2.3,3.2,3.26,DARK)
            m.front(xx,-11.44,6.3,3.2,2.8,GLASS)
            b(xx+1.96*s,-12.2,4.25,.68,1,8.45,BRICK)
            b(xx+1.96*s,-12.2,6.35,.47,1.09,3.42,EAVE)
        x=s*55.45
        b(x,-10.6,5.8,15.45,18,11.6,BRICK)
        b(x,-10.6,1.02,15.7,18.2,2.04,GREY)
        b(x,-10.6,11.67,15.97,18.5,.49,WHITE)
        b(x,-10.6,12.84,14,16,2.1,GLASS)
        b(x,-19.65,6.7,8.72,.32,6.74,DARK)
        b(x,-19.91,6.7,7.05,.45,6.21,'#e5cfac')
        for a in [-1,1]:
            b(x+a*5.93,-19.66,6.5,1.16,.3,6.96,GLASS)
            for j in range(5):
                b(x+a*5.93,-19.84,3.8+j*1.42,1.18,.23,.13,PALE)
            for j in range(4):
                m.side(x+a*7.78,-16.5+j*4,6.25,2.54,6,GLASS,a)
                b(x+a*6.95,-18+j*4.92,12.8,.54,.65,2.3,EAVE)
            b(x+a*4,-18.73,12.8,.52,.58,2.3,EAVE)
        m.hip(x,-10.3,14,17.4,20.7,4.35,1.05,16)
    # Portico on four brick piers, front terrace and broad steps.
    b(0,-14.2,.9,24.4,14.6,1.8,DECK)
    for x in (-32.1,32.1):
        for j in range(4):
            b(x-5.49+j*3.66,-13.06,2.33,2.57,.16,3.61,DARK)
            b(x-5.49+j*3.66,-13.15,2.33,.12,.1,3.61,PALE)
    for x in (-10,10):
        b(x,-10,5.35,1.1,1.1,7.26,BRICK)
    for j in range(9):
        b(-5.84+j*1.46,-6.98,3.44,.16,.23,3.17,EAVE)
    m.steps(0,-30.4,1.8,24.4,9,11)
    for x in [-10.1,-4.12,4.12,10.1]:
        b(x,-20.4,5.3,1.52,1.67,7.2,BRICK)
        b(x,-20.4,2,1.71,1.91,.86,EAVE)
    b(0,-14.8,8.91,22.5,13.8,.52,EAVE)
    b(0,-14.8,10.49,22.25,13.5,2.84,BRICK)
    b(0,-14.8,11.88,22.86,13.88,.42,EAVE)
    for x in [-8,-7,-6,-2,-1,0,1,2,6,7,8]:
        m.front(x,-21.59,10.49,.48,1.39,PALE)
    m.hip(0,-14.5,12.25,25.7,16.2,4.78,12.6,20)


def library(m):
    b=m.box
    def block(x,y,w,d,levels,per_floor=4.4,vertical=False,step=7.15):
        h=levels*per_floor
        b(x,y,h/2,w,d,h,BRICK)
        b(x,y,h+.09,w+.17,d+.17,.28,EAVE)
        b(x,y,h+.23,w-.82,d-.82,.21,DECK)
        nx=max(2,round(w/step))
        ny=max(2,round(d/step))
        dx,dy=w/nx,d/ny
        for s in [-1,1]:
            front=y+s*d/2
            edge=x+s*w/2
            for k in range(levels):
                z=per_floor*(k+.49)
                for j in range(nx):
                    xx=x+(j+.5-nx/2)*dx
                    m.front(xx,front+.05*s,z,dx-.88,per_floor*.62,
                            BLUE if (k+j)%3 else GLASS,s)
                    m.front(xx,front+.105*s,z,.16,per_floor*.64,PALE,s)
                for j in range(ny):
                    yy=y+(j+.5-ny/2)*dy
                    m.side(edge+.05*s,yy,z,dy-.91,per_floor*.62,BLUE if (j+k)%3 else GLASS,s)
                    m.side(edge+.1*s,yy,z,.13,per_floor*.63,PALE,s)
                m.front(x,front+.09*s,z+per_floor*.17,w-.33,.12,PALE,s)
                m.side(edge+.09*s,y,z+per_floor*.17,d-.33,.12,PALE,s)
                if vertical:
                    b(x,front+s*.24,z+per_floor*.34,w+.24,.55,.34,EAVE)
                    b(edge+s*.24,y,z+per_floor*.34,.55,d+.24,.34,EAVE)
            if vertical:
                for j in range(nx+1):
                    b(x+(j-nx/2)*dx,front+s*.35,h/2+.24,.65,.8,h+.48,BRICK)
            for sign in [-1,1]:
                b(x+sign*(w/2-.14),front+.22*s,h/2+.38,.48,.67,h+.76,EAVE)

    # Eastern reading rooms, archive, and multi-storey connections.
    block(45,-39.44,42.1,50.5,4,4.66,True)
    block(49,18.42,33.7,23,4,4.66,True)
    block(49.95,63,35.5,23.0,4,4.48,True)
    block(35.9,-3.72,23.34,21.28,4)
    b(26,-39.5,8.9,10.3,21.9,17.8,TERRA)
    b(22.1,-39.5,9.1,3.8,13,18.2,WHITE)
    m.side(20.14,-39.5,8.7,7.3,14.8,DARK,-1)
    for yy in [-56.9,-20.2,11.19,25.04,56,70]:
        for xx in [27 if yy<0 else 34.89,62.74 if yy<32 else 64.45]:
            b(xx,yy,10.28,6.28,9.91,20.56,BRICK)
            b(xx,yy,20.62,6.5,10.1,.2,WHITE)
            for k in range(4):
                z=2.35+4.41*k
                m.front(xx,yy-5,z,5,2.84,GLASS)
                m.front(xx,yy-5.06,z-.9,5,.18,EAVE)
                m.front(xx,yy-5.06,z,.16,2.8,DECK)
                m.side(xx+3.2,yy,z,7,2.35,GLASS)
                m.side(xx-3.2,yy,z,7,2.35,GLASS,-1)
    b(45,-67.64,2.1,42.8,17.4,4.2,BRICK)
    b(45,-67.64,4.25,43,17.4,.22,DECK)
    for s in [-1,1]:
        b(45+s*21.12,-67.64,4.84,.41,17.4,1.26,EAVE)
    for j in range(13):
        b(24+j*3.5,-76,4.95,.33,.42,1.53,BRICK)
    b(45,-76,5.53,42.36,.4,.32,EAVE)
    for yy in [-40.37,18.41]:
        b(46,yy,18.94,18.3,8,.66,EAVE)
        b(46,yy,19.33,17,6.9,.23,PALE)
        for i in range(5): b(39+3.5*i,yy,19.51,.33,6.94,.18,WHITE)

    # Main stacks and rear offices. The central courtyard is open to the sky.
    block(-38.83,7.41,38.3,18.1,4,4.48)
    block(-42.73,42.73,38.27,16.26,4,4.48)
    block(-33.11,25.3,19.31,18.13,4,4.48)
    block(-12.48,55.94,39.48,10.39,5,3.85)
    block(22.07,9.83,20.3,38.18,4,4.48)
    b(-19.58,36.96,8.61,7.81,27.35,17.22,TERRA)
    b(-19.58,36.96,17.32,8.03,27.8,.33,EAVE)
    b(-24.54,53.4,11.4,7.51,13.2,22.8,BRICK)
    b(-24.54,53.4,22.92,8,13.48,.34,WHITE)
    m.cyl(-25.5,53.7,23.43,.42,1.26,GREY)
    m.cyl(-25.5,53.7,25.86,.107,4.1,GREY)
    # Podium, flanking courtyards, ceremonial staircase.
    b(-5.96,1.91,10.1,34.18,42.1,20.2,BRICK)
    b(-6,-24.2,2.21,34.16,10.8,4.42,TERRA)
    b(-6,-24.2,4.51,34.4,10.95,.22,DECK)
    b(-31.6,-19.5,2.2,17.13,28.14,4.4,RUST)
    b(-31.6,-19.5,4.48,17.19,28.29,.24,DECK)
    b(16.14,-14.69,2.21,10.41,16.08,4.42,BRICK)
    m.steps(-6,-39.88,4.6,19.8,10.3,25)
    for s in [-1,1]:
        for j in range(9):
            zz=4.6*(j+.5)/9
            b(-6+10.2*s,-39.88+10.3*(j+.5)/9,zz/2+.44,.57,10.4/9,zz+.88,DECK)
    # Glass lantern, brick piers and white square lattice over the main doorway.
    b(-6,.7,21.05,33.85,40.73,3.18,PALE)
    b(-6,-19.19,12.41,31.71,.63,15.36,GLASS)
    b(-6,-19.63,13.41,29.95,.27,10.32,'#895948')
    for i in range(51):
        m.front(-20.82+i*.593,-19.85,13.43,.116,10.38,WHITE)
    for i in range(19):
        m.front(-6,-19.92,8.27+i*.573,29.81,.12,WHITE)
    for i in range(13):
        m.front(-19.5+i*2.25,-19.56,6.31,.17,3.21,EAVE)
        m.front(-19.5+i*2.25,-19.79,20.5,.18,3.52,WHITE)
    for s in [-1,1]:
        for dx in [4.66,8.77,11.99,15.31]:
            main=dx in [8.77,15.31]
            b(-6+s*dx,-20.19,13.48 if main else 13.15,1 if main else .54,1.27 if main else .73,
              18.2 if main else 11.73,BRICK)
        for k in range(8):
            b(-6+16.32*s,-18+5*k,21.24,.72,.73,3.3,BRICK)
        m.side(-6+17.15*s,-10.19,12.51,14.9,11.2,BLUE,s)
        for k in range(7):m.side(-6+17.24*s,-16.88+2.22*k,12.51,.34,11.46,EAVE,s)
    b(-6,-21.64,8.01,20.81,5.2,.65,WHITE)
    b(-6,-21.64,8.42,20.94,5.3,.2,DARK)
    b(-6,0,22.88,38.3,45.9,1.19,WHITE)
    b(-6,0,23.52,34.35,41.34,.22,'#cbd9d3')
    for j in range(10):b(-21.47+3.44*j,0,23.69,.18,41.6,.15,EAVE)

    # Terrace balustrades on the stair landing and eastern sunken patio.
    for a,p in [((-22.9,-29.53),(-16.55,-29.53)),((4.48,-29.53),(10.98,-29.53)),
                ((-31.9,-33.25),(-23.18,-33.25)),((11.39,-22.43),(21.01,-22.43))]:
        for z in (4.87,5.46):m.rail(a,p,z,.1,.095,GLASS)
        for j in range(5):m.cyl(a[0]+(p[0]-a[0])*j/4,p[1],5.02,.067,.96,GLASS,6)
    for j in range(12):
        x=26.14+j*3.38
        m.front(x,-76.43,2.53,2.28,.77,GLASS)
    # Information hall with curved lecture theatre and roof lantern.
    block(-55.62,-51.41,30.69,19.78,3,4.42)
    block(-51.28,-37.15,20.29,8.29,3,4.42)
    block(-50.2,-66.19,15.4,11.31,3,4.42)
    arc=[(-40,-72),(-34.4,-71.3),(-30.3,-69.9),(-24.8,-67.5),
         (-20.2,-64.6),(-17.5,-61.3),(-14.1,-56.4),(-12.6,-53.1)]
    plan=arc+[(-12.6,-41.3),(-42,-41.3),(-42,-72)]
    m.slab(plan,0,13.2,TERRA)
    m.slab(plan,13.2,13.62,DECK)
    for a,c in zip(arc,arc[1:]):
        for j in range(3):
            m.rail(a,c,2.35+4.3*j,.25,2.64,GLASS)
            m.rail(a,c,3.72+4.3*j,.64,.24,EAVE)
        b(a[0],a[1],6.84,.84,.87,13.67,BRICK)
    b(-50.12,-50.1,13.84,13.11,16.01,1.1,WHITE)
    b(-50.12,-50.1,14.51,11.89,14.86,.25,PALE)


def arena(m):
    b=m.box
    stone='#d6cdbc'
    silver='#d6dad4'
    frame='#949e9e'
    def folded(a,end,lo,hi,count):
        """The three tones of folded aluminium form the ears of wheat on the cladding."""
        ax,ay=a; ex,ey=end
        dx,dy=(ex-ax)/count,(ey-ay)/count
        length=hypot(dx,dy)
        nx,ny=dy/length,-dx/length
        def pt(u,t,offset):
            return ax+dx*u+nx*offset,ay+dy*u+ny*offset,lo+(hi-lo)*t
        tones=['#efdfc0','#dac7a6','#c5b294']
        for j in range(count):
            band=.015*(j%3)
            for k in range(2):
                u,v=j+.5*k,j+.5*(k+1)
                profile=[0,.075+band,.13+band,.2+band,.25+band,.34+band,.82-band,.91-band,1]
                left=[pt(u,t,k*.75+.22) if i in (0,8) else pt(u,t-.034*k,k*.75+.22)
                      for i,t in enumerate(profile)]
                right=[pt(v,t,(1-k)*.75+.22) if i in (0,8) else pt(v,t-.034*(1-k),(1-k)*.75+.22)
                       for i,t in enumerate(profile)]
                colors=[1,2,0,1,0,1,0,1] if j%2 else [2,1,2,1,0,0,1,0]
                for l,tint in enumerate(colors):
                    m.face([left[l],right[l],right[l+1],left[l+1]],tones[tint])
                m.face([left[-1],right[-1],pt(v,1,-.05),pt(u,1,-.05)],silver)
        m.rail(a,end,hi+.11,1.99,.28,frame)
        m.rail(a,end,lo-.09,1.68,.26,frame)

    def hall(poly,top,base):
        m.slab(poly,.1,base,GLASS)
        m.slab(poly,base-.05,top-.62,stone)
        m.slab(poly,top-.62,top-.41,silver)
        for a,p in zip(poly,poly[1:]+poly[:1]):
            lng=hypot(a[0]-p[0],a[1]-p[1])
            folded(a,p,base,top,max(3,round(lng/4.56)))
            for j in range(round(lng/3.2)):
                t=(j+.5)/round(lng/3.2)
                x,y=a[0]*(1-t)+p[0]*t,a[1]*(1-t)+p[1]*t
                m.cyl(x,y,base/2,.46 if j%3==0 else .14,base,WHITE if j%3==0 else frame,8)
            m.rail(a,p,base*.47,.54,.22,frame)

    # Competition arena, clerestory and perimeter concourse.
    hall([(-17.1,-34.2),(92.7,-34.2),(92.7,41.3),(-15.6,41.3)],32.7,8)
    for y in (-30.2,37.1):
        b(38.6,y,32.5,103.6,5,.48,GREY)
        b(38.6,y,32.91,103.6,.45,.39,frame)
    for y in (-13.1,20.4):
        b(38.1,y,32.56,105.5,32.9,.37,'#e5e5de')
        for i in range(11):
            b(-10+9.62*i,y,32.78,.21,32.92,.18,'#bdc7c7')
    b(38.1,3.66,32.94,106,.76,.42,WHITE)
    for s in [-1,1]:
        y=-37.78 if s<0 else 43.4
        length=98 if s<0 else 79
        x=34 if s<0 else 50
        b(x,y,5.34,length,8.09,.83,silver)
        b(x,y+s*3.85,6.1,length,.32,1.12,GREY)
        for j in range(10):m.cyl(x+length*((j+.5)/10-.5),y,2.76,.38,5.52,WHITE,8)
    b(64,-35.52,14.5,19.5,5.3,17,BLUE)
    for k in range(6):b(55.67+k*3.31,-38.3,14.4,.54,.6,17,EAVE)
    b(64,-37.53,20.7,25,9.32,1.1,WHITE)
    for k in (-1,1):b(64+k*10,-40.16,13.1,.76,.76,15.2,WHITE)
    # Training hall and its lower connector.
    hall([(102.2,-1),(172.65,-1),(186.7,40.56),(102.2,40.56)],22.5,6.15)
    b(134.91,20.18,22.24,63.12,36.1,.22,'#e3e4dd')
    for i in range(9):b(104.8+i*7.54,20.18,22.39,.21,36.27,.16,'#c5ccca')
    b(97.12,16.32,7.9,9.32,42.92,15.78,GLASS)
    b(97.12,16.32,15.94,9.54,43.09,.5,frame)
    for x,y,w,d,h in [(106,-12,26.44,25.1,11.2),(114,-23.97,42.14,9.9,5.62)]:
        b(x,y,h/2,w,d,h,stone)
        b(x,y,h,w+.7,d+.7,.7,WHITE)
        m.front(x,y-d*.5-.08,h*.55,w-2.11,2.5,GLASS)
    # Pool, offset parallelogram plan and five northlight roof monitors.
    pool=[(-157.94,-10.0),(-73.8,-10.23),(-103.5,41.5),(-186.22,41.5)]
    hall(pool,15.5,5.8)
    for i in range(5):
        x=-155.92+i*10.18
        m.face([(x,-6,15.14),(x+10.13,-6,17.43),(x+10.13,37.5,17.43),(x,37.5,15.14)],silver)
        m.face([(x+10.13,-6,15.11),(x+10.13,37.5,15.11),(x+10.13,37.5,17.43),(x+10.13,-6,17.43)],BLUE)
        m.face([(x,-6,15.14),(x+10.13,-6,15.14),(x+10.13,-6,17.43)],frame)
        m.face([(x,37.5,15.14),(x+10.13,37.5,17.43),(x+10.13,37.5,15.14)],frame)
        b(x+10.05,15.78,17.5,.33,43.64,.2,WHITE)
    for i in range(4):
        for j in range(4-i):
            x,y=-100+i*4.7,-4+6.38*j
            b(x,y,15.66,3.81,4.92,1.43,frame)
            for k in [-1,1]:m.cyl(x,y+k,16.46,.87,.17,DARK)
    # The elevated link and branching hexagonal sun shades.
    b(-62,-18.21,5.42,127.88,8.5,1.08,silver)
    for y in (-22.32,-14.1):
        b(-62,y,6.31,127.92,.3,1.04,frame)
    for x in [-115,-97,-79,-32,-14]:
        m.cyl(x,-18.4,2.71,.58,5.42,WHITE)
    b(-20.64,-1.1,5.42,8.12,42.86,1.06,silver)
    b(-24.53,-.7,6.25,.29,42.37,1.12,frame)
    b(-129,-12.35,5.39,57.62,6.3,1.08,silver)
    for k in range(20):
        b(-125.6-1.06*k,-18.2,(6.1-.291*k)/2,1.07,8.49,6.1-.291*k,DECK)
    # Western access deck and the curved return landing outside the swim hall.
    m.slab([(-177,-14),(-110,-14),(-119,-8),(-156,-8),(-185,41),(-190,39),(-192,29),(-177,0)],4.84,5.82,silver)
    for j in range(15):
        b(-174.3-j*.67,-18.4-j*.22,(5.72-.37*j)/2,1.02,9.25,5.72-.37*j,DECK,.29)
    for x,y in [(-160,-11),(-171,-7),(-174,12),(-189,31)]:
        m.cyl(x,y,2.52,.53,5.04,WHITE)
    for row,cols in enumerate([[1,2,3,4],[1,4],[1,2,3,4],[0,1,2,3,4],[0,1,2,3]]):
        for col in cols:
            cx=-86+col*14.6+7.3*(row%2)
            cy=-18.1+12.68*row
            h=15.13
            rr=8.45
            rim=[(cx+rr*cos((i+.5)*pi/3),cy+rr*sin((i+.5)*pi/3)) for i in range(6)]
            if row==0 or cx < -61.5 or cx > -36:
                z=5.92 if row==0 else 0
                m.cyl(cx,cy,(z+h)/2,.32,h-z,WHITE,8)
            if col>min(cols) and col-1 in cols:
                m.rail((cx-14.6,cy),(cx,cy),h-.51,.27,.37,silver)
            for i,(a,p) in enumerate(zip(rim,rim[1:]+rim[:1])):
                m.face([(cx,cy,h-.37),(*a,h+.35),(*p,h+.35)],WHITE if i%2 else silver)
                m.face([(*p,h+.29),(*a,h+.29),(cx,cy,h-.43)],DECK)
                m.rail(a,p,h+.31,.29,.32,WHITE)


def six(m):
    """No. 6 Teaching Building. The lecture hall and arc face Dingying South Road."""
    b=m.box
    buff='#d9b18c'
    def polar(r,i):
        a=-pi*.25 + .684*i/16
        return -48+r*cos(a),32+r*sin(a)
    def sweep(a,c):
        return [polar(c,j) for j in range(17)]+[polar(a,j) for j in range(16,-1,-1)]
    # Curving classroom bays and ribbon windows overlooking the avenue.
    for inside,outside,h in [(76.6,96,21.27),(56.7,76.2,25.45)]:
        m.slab(sweep(inside,outside),4.5,h,BRICK)
        m.slab(sweep(inside+.58,outside-.59),h,h+.2,DECK)
        m.slab(sweep(outside-.42,outside+.11),h,h+.75,TERRA)
        m.slab(sweep(inside+.9,outside-4),0,4.52,DARK)
        for j in range(0,17,2):
            x,y=polar(outside-.66,j)
            m.cyl(x,y,2.32,.63,4.64,RUST,8)
        for k in range(4 if outside>90 else 5):
            z=6.72+k*4.16
            m.slab(sweep(inside-.07,outside+.14),z-2.14,z-1.76,buff)
            for r in (inside-.1,outside+.15):
                for j in range(16):
                    p,q=polar(r,j+.07),polar(r,j+.93)
                    m.rail(p,q,z,.29,2.28,GLASS if j%4 else BLUE)
                    m.rail(p,q,z-1.15,.58,.16,EAVE)
                    m.rail(p,q,z+.34,.36,.084,PALE)
                    x,y=polar(r,j+.5)
                    b(x,y,z,.34,.34,2.38,EAVE)
    m.slab(sweep(76,77),0,21.27,BRICK)
    # Round off the upper wing into the drum. The exterior has a narrow continuous clerestory.
    inner=[(-10,-11.4),(-5,-14.63),(.5,-18.42),(5.86,-21.94),(12.5,-13.14),(18.5,3.2),(-7,6.6)]
    m.slab(inner,13.62,25.42,BRICK)
    m.slab(inner,25.42,25.68,DECK)
    for a,p in zip(inner[:4],inner[1:5]):
        m.rail(a,p,22.89,.34,2.56,GLASS)
        m.rail(a,p,24.21,.47,.21,EAVE)
        m.rail(a,p,21.54,.53,.17,buff)
        for j in range(7):
            b(a[0]+(p[0]-a[0])*j/7,a[1]+(p[1]-a[1])*j/7,22.95,.29,.31,2.66,DECK)
    # Straight rear wing and smaller entrance on the north side.
    b(2.63,32.61,10.38,62.87,19.72,20.76,BRICK)
    b(2.63,32.61,20.87,63.15,20.05,.35,EAVE)
    b(2.63,32.61,21.18,61.79,18.45,.38,DECK)
    b(-21.2,35.62,22.74,10.82,9.24,3.24,RUST)
    b(-21.2,35.62,24.52,11.36,9.68,.39,EAVE)
    for k in range(5):
        z=2.07+4.12*k
        for i in range(13):
            x=-25.72+4.71*i
            m.front(x,42.55,z,3.63,2.08,GLASS,1)
            m.front(x,42.6,z,.13,2.09,EAVE,1)
        for side in (-1,1):
            for i in range(4):
                m.side(2.63+31.5*side,26.01+4.37*i,z,2.91,2.12,GLASS,side)
        b(2.63,42.66,z+1.58,63.09,.63,.36,buff)
    m.slab([(-47,32),(-33,16),(-24,16),(-24,32)],0,5.3,GLASS)
    m.slab([(-47,32),(-33,16),(-24,16),(-24,32)],5.3,5.91,EAVE)
    # Connecting roof and two rows of vent boxes.
    m.slab([(-28,5),(-15,-11),(14.7,-19),(28,24),(-25,24)],0,20.46,BRICK)
    m.slab([(-28,5),(-15,-11),(14.7,-19),(28,24),(-25,24)],20.46,20.76,GREY)
    b(4.25,14.2,20.84,10,13.31,.63,PALE)
    for j in range(7):b(4.25,8.4+1.98*j,21.25,10.4,.19,.18,WHITE)
    for j in range(5):
        x,y=polar(65,5+j)
        b(x,y,26.12,2.25,2.88,1.19,GREY)
        m.cyl(x,y,26.78,.83,.2,DARK)
    # The round Ding Ying Hall and its faceted shallow dome.
    cx,cy,r=-19,5.72,19.39
    m.cyl(cx,cy,2.36,r-.45,4.72,GLASS,56)
    m.cyl(cx,cy,15.24,r,21.03,BRICK,56)
    for j in range(6):m.cyl(cx,cy,4.73+4.07*j,r+.13,.42,buff,56)
    for i in range(56):
        a=2*pi*i/56
        x,y=cx+(r-.39)*cos(a),cy+(r-.39)*sin(a)
        b(x,y,2.46,.19,.27,4.55,DECK,a)
        if i%2==0 and i>19:
            for j in range(5):
                z=6.66+j*4.03
                x,y=cx+(r+.02)*cos(a),cy+(r+.02)*sin(a)
                b(x,y,z,.23,2.13,1.64,EAVE,a)
                b(x,y,z,.34,1.83,1.36,GLASS,a)
                b(x,y,z,.36,.11,1.35,PALE,a)
        def rim(t,d,h):
            return cx+d*cos(t),cy+d*sin(t),h
        t=2*pi*(i+1)/56
        m.face([rim(a,r-.63,25.77),rim(t,r-.63,25.77),rim(t,5,27.04),rim(a,5,27.04)],
               '#e7e5d9' if i%3 else '#d7d8cf')
        m.face([rim(a,r-.63,25.79),rim(a+.006,r-.63,25.79),rim(a+.006,5,27.1),rim(a,5,27.1)],WHITE)
    m.cyl(cx,cy,26.45,5.06,1.25,'#e2e6e1',36)
    # Southwest front elevations are in a local frame rotated 45° clockwise.
    def sw(u,v):return ((u+v)*.70710678,(v-u)*.70710678)
    def bx(u,v,z,w,d,h,c):b(*sw(u,v),z,w,d,h,c,-pi*.25)
    bx(6.15,-7.25,8.54,48.62,12.1,17.08,BRICK)
    bx(6.15,-7.25,17.29,48.84,12.42,.45,GREY)
    for z in (4.59,8.71,12.9,16.88):bx(8,-13.31,z,45,.33,.34,buff)
    bx(13.7,-13.59,10.5,30.1,.35,2.97,DARK)
    for j in range(21):bx(-1.25+j*1.5,-13.84,10.5,.1,.23,3.08,PALE)
    bx(13.7,-13.97,10.95,30.11,.18,.1,PALE)
    bx(10,-13.59,6.33,10,.77,3.92,GLASS)
    for j in range(8):bx(5.24+j*1.38,-14,6.3,.13,.18,3.86,DECK)
    bx(6.4,-21.4,14.61,47,16.85,1.44,DECK)
    bx(6.4,-21.4,15.41,46.12,16.22,.23,'#afb2ab')
    for j in range(19):bx(-15.62+j*2.35,-21.34,15.55,.094,16.02,.14,DECK)
    for j in range(7):bx(6.4,-28.47+j*2.35,15.57,46.3,.1,.14,DECK)
    for i in range(5):
        bx(18.3+i*3.02,-19.1,17.94,1.45,1.35,1.48,GREY)
        bx(18.3+i*3.02,-19.82,17.96,1.16,.25,.85,GLASS)
    bx(23.3,-17.71,16.59,13,5.75,1.77,BRICK)
    for z in (4.73,8.87,13.03,17.19,21.03):
        bx(32.83,-11.47,z,12.66,.49,.38,buff)
    for j in range(5):
        x,y=polar(83.7,4+j*1.7)
        b(x,y,21.87,1.75,2.29,.86,GREY)
        m.cyl(x,y,22.34,.62,.13,DARK,8)
    bx(6.4,-29.84,14.55,47.35,.46,2.02,'#e9dfc8')
    bx(27.85,-28.66,7.18,2.46,2.42,14.36,BRICK)
    for z in (1.31,5.11,9.18,13.22):bx(27.85,-28.65,z,2.49,2.49,.41,buff)
    for j in range(19):bx(-15.62+j*2.35,-21.34,13.66,.34,16.02,.63,DARK)
    # Reflecting basin with triple staircase, two landings and planted borders.
    bx(-.4,-26.34,.22,73.21,17.87,.44,DECK)
    bx(-.4,-26.34,.47,72.1,16.81,.17,'#428584')
    bx(9.8,-17.54,2.48,22.38,8.31,4.96,RUST)
    bx(9.8,-17.54,4.96,22.56,8.44,.39,DECK)
    for j in range(23):
        h=.28+4.86*(j+1)/23
        v=-35.24+j*.606
        bx(9.8,v,h/2,22.39,.62,h,'#d1c8b9' if j%2 else '#bcb7a8')
        for u in (-1.3,5.92,13.68,20.9):
            bx(u,v,h+.24,.91,.67,.82,DECK)
            bx(u,v,h+.71,.65,.68,.28,'#5a8956')
            if not j%3:
                bx(u+.44,v,h+.74,.12,.14,1.46,DARK)
                bx(u+.44,v+.54,h+1.43,.14,1.84,.13,DARK)


def econ(m):
    """College of Economics and Management, open triangular court, high trellis."""
    b=m.box
    # Rear and western wings with external galleries.
    b(-6.72,31.12,14.16,73.59,14.19,28.32,BRICK)
    b(-6.72,31.12,28.42,74,14.72,.41,EAVE)
    b(-6.72,31.12,28.72,72.42,13.54,.26,DECK)
    b(-35.27,4.17,13.34,16.2,47.35,26.68,RUST)
    b(-35.27,4.17,26.75,16.91,47.75,.44,EAVE)
    b(-35.27,4.17,27.02,15.91,46.19,.26,GREY)
    for k in range(7):
        z=2.1+3.98*k
        for j in range(17):
            x=-40.67+4.21*j
            m.front(x,38.28,z,3.17,2.14,BLUE if j%3 else GLASS,1)
            m.front(x,38.34,z,.16,2.14,DECK,1)
            m.front(x,23.94,z,3.34,2.55,GLASS)
        b(-6.55,22.9,z-1.74,73.71,2.29,.42,EAVE)
        b(-6.55,21.88,z-1.16,73.71,.41,.87,BRICK)
        b(-6.55,21.88,z-.66,73.75,.46,.16,EAVE)
        for j in range(9):
            y=-15.69+j*4.52
            for s in (-1,1):
                m.side(-35.27+s*8.15,y,1.86+3.76*k,3.64,2.35,BLUE,s)
                m.side(-35.27+s*8.21,y,1.86+3.76*k,.15,2.37,EAVE,s)
            b(-43.52,y,1.91+k*3.76,.77,.63,3.76,WHITE)
        b(-43.65,3.36,3.52+k*3.76,.73,43.8,.35,EAVE)
    for x in (-33,14.87):
        b(x,32,30.18,7.5,9.34,3.39,TERRA)
        b(x,32,31.95,8,9.69,.29,WHITE)
    b(-35.27,6.23,28.39,8.13,10.3,2.63,EAVE)
    for i in range(3):
        x=-31.79-3.04*i
        b(x,-10.54,27.88,2.71,4.22,1.64,DECK)
        for j in [-1,1]:m.cyl(x,-10.54+j*.98,28.78,.75,.19,GLASS,8)
    # Curved south elevation, recessed colonnade and louvred sun screen.
    def curve(t,dep=0):
        sag=5.78*4*t*(1-t)-dep
        return -41.74+77*t+sag*.498,-37.11+45*t-sag*.867
    n=20
    def ribbon(near,far):
        return [curve(i/n,near) for i in range(n+1)]+[curve(i/n,far) for i in range(n,-1,-1)]
    m.slab(ribbon(1.2,12.62),0,24.3,BRICK)
    m.slab(ribbon(.19,13.0),24.29,24.79,EAVE)
    m.slab(ribbon(.76,12.1),24.79,24.99,GREY)
    for i in range(n):
        for k in range(6):
            z=2.05+k*4.02
            p,q=curve((i+.09)/n,1.16),curve((i+.91)/n,1.16)
            m.rail(p,q,z,.28,2.23,GLASS if i%3 else BLUE)
            m.rail(p,q,z+.14,.36,.13,PALE)
            b(*curve((i+.5)/n,1.16),z,.36,.36,2.27,EAVE)
            if i%2==0:m.rail(curve(i/n,12.7),curve((i+2)/n,12.7),z,.63,2.48,BLUE)
        for k in range(1,7):
            m.rail(curve(i/n,.8),curve((i+1)/n,.8),k*4.02-.1,1.86,.33,EAVE)
            m.rail(curve(i/n,0),curve((i+1)/n,0),k*4.02+.55,.29,.72,BRICK)
        if i%2==0:
            b(*curve(i/n,.62),12.3,.63,.79,24.6,EAVE,.49)
    # Trellis linking both end blades in a straight line.
    p,q=(-43.33,-38.02),(39.11,25.51)
    length=hypot(q[0]-p[0],q[1]-p[1])
    a=atan2(q[1]-p[1],q[0]-p[0])
    def line(t,depth=0):
        return p[0]+t*(q[0]-p[0])-depth*sin(a),p[1]+t*(q[1]-p[1])+depth*cos(a)
    for d in [-4,-1.32,1.32,4]:m.rail(line(0,d),line(1,d),31.26,.26,.44,WHITE)
    for i in range(97):
        b(*line(i/96),31.58,.24,8.4,.29,WHITE,a)
        if not i%8:
            for d in (-3.66,3.66):
                b(*line(i/96,d),27.48,.5,.58,7.48,WHITE,a)
    for side in [0,1]:
        b(*line(side),15.64,1.93,8.63,31.28,EAVE,a)
        for d in [-3,-1,1,3]:b(*line(side,d),16.21,2.16,.4,29.9,DECK,a)
    # East stairwell and the projecting landings link the crescent and rear wing.
    b(27.01,17.28,13.23,11.6,18.74,26.46,RUST)
    b(27.01,17.28,26.73,12.01,19.19,.59,WHITE)
    for i in range(6):
        z=2.24+i*4.06
        m.side(32.87,17.02,z,12.78,2.56,BLUE)
        m.side(32.94,17.02,z,12.78,.17,EAVE)
        for y in [11.5,13.75,16,18.25,20.5,22.75]:
            m.side(33.02,y,z,.17,2.64,EAVE)
        b(37.01,22.26,z-1.84,8.47,7.48,.52,DECK)
        b(37.01,18.58,z-1.21,8.47,.32,.93,BRICK)
    b(-35.21,-21.72,11.71,16.12,10.65,23.42,BRICK)
    for i in range(6):
        z=1.96+i*3.87
        m.side(-43.33,-21.7,z,7.52,2.42,BLUE,-1)
        m.side(-43.39,-21.7,z,7.59,.17,PALE,-1)
    for i in range(8):
        x=-28+i*7.11
        b(x,31,29.36,3.56,1.58,1.12,GREY)
    # Clock blade above the east end.
    b(41.43,27.1,17.21,1.54,9.87,34.42,RUST)
    b(41.43,27.1,34.51,1.95,10.32,.3,WHITE)
    for i in range(24):
        a,t=i*pi/12,(i+1)*pi/12
        m.face([(42.35,27.1,30.9),(42.35,27.1+2.51*cos(a),30.9+2.51*sin(a)),
                (42.35,27.1+2.51*cos(t),30.9+2.51*sin(t))],EAVE)
        if not i%2:b(42.43,27.1+2.1*cos(a),30.9+2.1*sin(a),.22,.25,.25,GLASS)
    m.side(42.55,27.1,31.74,.22,1.76,DARK)
    m.side(42.55,27.66,30.9,1.21,.21,DARK)


def build(kind, m, w, d):
    specs={'admin':(admin,126.5,42.4),'library':(library,142,153),
           'arena':(arena,374,85),'six':(six,95,86),'econ':(econ,87,78)}
    fn,width,depth=specs[kind]
    fn(Study(m,w/width,d/depth))
