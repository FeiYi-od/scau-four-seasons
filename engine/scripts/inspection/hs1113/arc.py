# SPDX-License-Identifier: MIT
"""Western arc of the 12/13 court, in the original registered site frame.

390 locates the inner windows, open ground level and laundry. 381/382
and 388 constrain the end columns, rail gaps and open upper storeys.
The opposite side of the existing tower is outside this operation.
"""
import math
import numpy as np

# At the springing the open ends meet straight, level return galleries.
CU = 38.24
OUTER, INNER = 7.48, 5.60
XA, XB = 33.04, 35.08
GATE = 34.57
LEVELS = np.array([6.595,10.395,13.895,17.395,20.895])


def bolt_move(u):
    # Four uprights move towards the fifth without scaling steel sections.
    old = np.rint((u-32.726)/1.01125)
    if np.any(abs(u-(32.726+old*1.01125))>.055):
        raise ValueError("Unexpected No.13 stair guard post")
    return (GATE+.05-32.726)*(1.-old/4.)


def mount(dorm,node,q,faces):
    """Keep every original material, post, bolt and source address."""
    name = node["name"]
    expected = {"hs17-part-4-strip":72,"hs17-part-7-brick":24,
                "hs17-part-11-fittings":893,"hs17-part-12-paint":64}
    if name not in expected:
        return
    north = name in ("hs17-part-11-fittings","hs17-part-12-paint")
    u,v,h = q.T
    runs = 0
    for a,n,key in node["extras"]["sourceSpans"]:
        title = dorm.parts[key]["name"]
        if not title.startswith("HS_13栋_" if north else "HS_12栋_"):
            continue
        level = title.split("_")[2]
        if not title.endswith("_02_立面") or level not in ("1F","2F","3F","4F","5F"):
            continue
        y = LEVELS[int(level[0])-1]
        ids = np.unique(faces[a:a+n])
        sel = (h[ids]>y-.02)&(h[ids]<y+1.13)
        if north:
            sel &= (u[ids]>32.649)&(u[ids]<36.7)&(v[ids]>7.395)&(v[ids]<7.566)
        else:
            sel &= (u[ids]>32.808)&(u[ids]<35.48)&(v[ids]<-7.35)&(v[ids]>-7.63)
        ix = ids[sel]
        if len(ix)!=expected[name]:
            raise ValueError("Unexpected native balcony endpoint "+name+" "+title+" "+str(len(ix)))
        if north:
            u[ix] += bolt_move(u[ix])
        else:
            # Narrow the intact brick panel, including its cap and skirting.
            target = 35.42078947
            u[ix] = target+(u[ix]-target)*((target-GATE)/(target-32.882))
        runs += 1
    if runs!=5:
        raise ValueError("Expected one portal on each of five gallery levels")


def fasteners(u,v,h,tr):
    take = (u>32.65)&(u<36.82)&(abs(v-7.48)<.025)&(abs(h[:,None]-LEVELS).min(1)<.01)
    if take.sum()!=25:
        raise ValueError("Missing native anchor bolts at No.13")
    tr[take,0] += bolt_move(u[take])


def openings(src,dst,indices,local,world,clip):
    """Retain both sides of each guard with its source index for old saves.

    The test is applied before the lifts, to the original 1.14/1.16 m
    barrier pairs. No floor or original stair support is cut by this rule.
    """
    lo,hi = src.min(1),src.max(1)
    take = ((hi[:,0]>XA)&(lo[:,0]<GATE)&
            (abs(abs(src[:,:,1])-7.48).max(1)<.10)&
            (abs((hi[:,2]-lo[:,2])-1.15)<.035)&
            (abs(lo[:,2,None]+.055-LEVELS).min(1)<.026))
    if not take.any():
        return dst,indices
    q = local(dst)
    split = take[indices]&(q[:,:,0].max(1)>XA)&(q[:,:,0].min(1)<GATE)
    if not split.any():
        return dst,indices
    retained = []
    parents = []
    for j in np.flatnonzero(split):
        for x,left in ((XA,True),(GATE,False)):
            for face in clip(q[j],q[j,:,0]-x,left):
                retained.append(face)
                parents.append(indices[j])
    dst = np.concatenate((dst[~split],world(np.asarray(retained))))
    ids = np.r_[indices[~split],parents]
    order = ids.argsort(kind="stable")
    return dst[order],ids[order]

WHITE = "e9e6df"
IVORY = "dedcd3"
GREEN = "8ea9a3"
POST = "a7a39c"
BRICK = "a6685e"
METAL = "bab6ad"


def lift(a,y):
    from gallery import xyz
    return xyz(a[0],a[1],y)


def normals(path,side):
    segments = np.diff(path,axis=0)
    n = np.column_stack((segments[:,1],-segments[:,0]))
    n *= side/np.linalg.norm(n,axis=1)[:,None]
    m = (n[1:]+n[:-1])/(1+(n[1:]*n[:-1]).sum(1))[:,None]
    return np.vstack((n[0],m,n[-1]))


def chord(r,end):
    limit = math.acos((CU-end)/r)
    # Align two chord joints with the ground-floor piers.
    knot = math.atan2(3.66,CU-31.94)
    half = np.r_[np.linspace(0.,knot,7),np.linspace(knot,limit,4)[1:]]
    angles = np.r_[-half[:0:-1],half]
    arc = np.column_stack((CU-r*np.cos(angles),r*np.sin(angles)))
    return np.vstack(([end,-7.48],arc,[end,7.48]))


class Run:
    """Mitered wall section. Positive depth points into the walking band."""

    def __init__(self,s,path,d,i):
        self.s = s
        self.a,self.b = path[i:i+2]
        self.da,self.db = d[i:i+2]
        self.length = np.linalg.norm(self.b-self.a)

    def p(self,t,d=0.):
        return (1.-t)*(self.a+self.da*d)+t*(self.b+self.db*d)

    def sheet(self,x,z,d,y,h,colour):
        a,b = self.p(x,d),self.p(z,d)
        self.s.quad(lift(a,y),lift(b,y),lift(b,h),lift(a,h),colour)

    def box(self,x,z,v,w,y,h,colour,ends=True):
        a,b,c,d = self.p(x,v),self.p(z,v),self.p(z,w),self.p(x,w)
        r = [lift(p,Y) for Y in (y,h) for p in (a,b,c,d)]
        for face in ((0,1,5,4),(2,3,7,6),(4,5,6,7),(3,2,1,0),(0,4,7,3),(1,2,6,5)):
            if not ends and face in ((0,4,7,3),(1,2,6,5)):
                continue
            self.s.quad(*(r[j] for j in face),colour)

    def rod(self,d,y,r):
        # Continuous hexagonal stainless sections, joined at the mitres.
        t = np.arange(7)*(math.pi/3)
        v,h = d+r*np.cos(t),y+r*np.sin(t)
        rings = [[lift(self.p(i,x),z) for x,z in zip(v,h)] for i in (0.,1.)]
        a,b = rings
        for i in range(6):
            self.s.quad(a[i],a[i+1],b[i+1],b[i],METAL if i!=4 else "837e76")

    def joints(self,depth,y,h,pitch):
        count = int(round(self.length/pitch))
        half = .0023/self.length
        for i in range(count):
            t = (i+.5)/count
            self.sheet(t-half,t+half,depth,y,h,"b9b8b1")

    def wall(self,d,y,h):
        a,b = self.p(0.,d),self.p(1.,d)
        self.s.wall(lift(a,y),lift(b,y),lift(b,h),lift(a,h))

    def edge(self,y,front):
        self.box(0,1,-.04,.115,y-.47,y+.003,WHITE,False)
        self.sheet(0,1,-.044,y-.295,y-.199,GREEN)
        if front:
            self.joints(-.042,y-.47,y,.098)
            for Y in (y-.396,y-.102):
                self.sheet(0,1,-.043,Y-.002,Y+.002,"c0bfb6")

    def rail(self,y,solid,front):
        self.wall(.095,y-.035,y+1.055)
        self.box(0,1,.014,.175,y+.002,y+.103,IVORY,False)
        if solid:
            self.box(0,1,.027,.161,y+.102,y+.934,BRICK)
            self.box(0,1,.003,.184,y+.929,y+1.062,WHITE)
            if front:
                self.joints(.001,y+.934,y+1.06,.097)
                for seam in (.235,.375,.515,.655,.795):
                    self.sheet(0,1,.025,y+seam-.002,y+seam+.002,"965e53")
        else:
            for rise in (.255,.448,.641,.834,1.027):
                self.rod(.094,y+rise,.021 if rise>=1 else .014)
            self.box(0,.033/self.length,.074,.114,y+.089,y+1.035,POST)

    def backing(self,y,idx,level):
        # The inner facade is a closed service wall with a real sill and
        # inset opening. Keep the existing east tower behind the light well.
        self.wall(.045,y-.03,y+3.28)
        self.box(0,1,-.105,.008,y,y+3.15,"aa7267",False)
        if idx in (0,19):
            return
        odd = (idx-1)%2
        x,z = (.016,.79) if odd else (.21,.984)
        door = idx in (1,2,17,18)
        h = .045 if door else .924
        self.box(x,z,.010,.046,y+h,y+2.46,IVORY)
        self.sheet(x+.048,z-.048,.048,y+h+.049,y+2.415,"4a5151" if level==1 else "555f5e")
        self.sheet(x+.05,z-.05,.05,y+2.07,y+2.119,IVORY)
        if door:
            self.sheet(x+.054,z-.054,.052,y+.10,y+1.985,"bfb6a3")
        else:
            self.sheet(.483,.533,.052,y+.976,y+2.073,"c3c0b9")
            self.box(x-.04,z+.04,.013,.115,y+.89,y+.935,"bab6aa")
            self.sheet(x+.059,z-.056,.051,y+1.38,y+1.407,"a4a5a0")


def deck(s,a,b,y):
    p = [a.a,b.a,b.b,a.b]
    s.floor(*(lift(v,y) for v in p))
    for h,colour in ((y+.001,"d6d2c8"),(y-.167,"c9c3b3")):
        s.quad(*(lift(v,h) for v in p),colour)
    # The exposed walking face has radial panel joints.
    def q(x,t):
        return lift(x.p(t),y+.003)
    s.quad(q(a,.002),q(a,.009),q(b,.009),q(b,.002),"a4a297")


def pier(g,x,v,width,y,h,solid):
    w = .5*width
    g.box(x-w,x+w,v-w,v+w,y,h,"e1ded5")
    for z in np.arange(y+.21,h-.02,.205):
        for d in (-1.,1.):
            g.band(x-w,x+w,v+d*(w+.0015),z-.002,z+.002,"bab7af")
            p = [lift((x+d*(w+.0015),z0),h0) for z0,h0 in
                 ((v-w,z-.002),(v+w,z-.002),(v+w,z+.002),(v-w,z+.002))]
            g.s.quad(*p,"bab7af")
    if solid:
        g.box(x-.218,x+.218,v-.218,v+.218,.639,.795,"b8b3a7")
    d = .218 if solid else w
    corners = [(x-d,v-d),(x-d,v+d),(x+d,v+d),(x+d,v-d)]
    for a,b in zip(corners,corners[1:]+corners[:1]):
        g.wall(a,b,y,h)


def drying(g,y):
    # Low rack behind the first visible rail, clear of the centre of the bend.
    x = 32.24
    for v in (-.91,.91):
        g.box(x-.017,x+.017,v-.016,v+.016,y,y+1.71,"807f79")
        g.box(x-.08,x+.21,v-.024,v+.024,y,y+.04,"6b6862")
    g.box(x-.018,x+.018,-.97,.97,y+1.675,y+1.709,METAL)
    g.wall((x-.063,-.97),(x-.063,.97),y,y+1.72)
    for j,(ink,h) in enumerate((("41464c",.83),("646871",.60),("424046",.72),("b2a6a1",.76),("6e4744",1.0))):
        v = -.73+.362*j
        g.pipe((x,v,y+1.69),(x,v-.118,y+1.59),.008,POST,4)
        g.pipe((x,v,y+1.69),(x,v+.118,y+1.59),.008,POST,4)
        g.box(x-.045,x+.065,v-.135,v+.135,y+h,y+1.58,ink)
        for d in (-1,1):
            g.box(x-.043,x+.063,v+.136*d-.037,v+.136*d+.037,y+1.30,y+1.51,ink)


def build(g):
    from relevel import NEW
    s = g.s
    outer,inner = chord(OUTER,XA),chord(INNER,XB)
    da,db = normals(outer,1.),normals(inner,-1.)
    for sign in (-1.,1.):
        pier(g,31.94,sign*3.66,.38,.64,3.981,True)
        pier(g,34.35,sign*5.35,.38,.64,3.981,True)
        v = sign*5.35
        g.box(32.99,34.59,v-.193,v+.193,3.565,3.993,IVORY)
    for level,y in enumerate(NEW[1:],1):
        roof = level==6
        for i in range(len(outer)-1):
            front,back = Run(s,outer,da,i),Run(s,inner,db,i)
            deck(s,front,back,y)
            front.edge(y,True)
            back.edge(y,False)
            panel = i in (2,3,6,7,9,10,12,13,16,17)
            front.rail(y,roof or panel,True)
            if level<=3:
                back.backing(y,i,level)
            else:
                back.rail(y,roof or i in (0,19),False)
        for sign in (-1,1):
            # Finish the old guard up to the return, including the outer
            # pillar at the stair. The service roof has no open passage.
            v = sign*7.48
            start = 32.878 if sign<0 else 32.718
            g.box(start,XA+.12,v-.084,v+.084,y,y+1.06,IVORY)
            if not roof:
                pier(g,31.94,sign*3.66,.365,y,y+3.15,False)
                pier(g,33.16,sign*5.52,.29,y,y+3.15,False)
        if level==1:
            drying(g,y)
