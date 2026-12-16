# SPDX-License-Identifier: MIT
"""Zhiyuan, west entry and external stair returns, R74.4 Wushan campus.
The original R60 glass hall, seating, columns, beams and stair flights
remain native. Run with the corresponding three component cuts in the JSON.
"""
from math import cos, sin, pi, tau, dist
from random import Random

ID='205495147'
SITE='ts-zhiyuan'
TITLE='芷园食堂 · 西门接地与外梯北窗'
ANCHOR=(749.,-430.32)
FLOOR=.535689680099487   # R60 local floor +3.98569, parcel pad +3.45000
STONE,STEP,GRIT,CHINA='#C4C6C1','#825F55','#95958F','#D7D9D4'
SS,BRIGHT,STEEL,IRON='#C9C9C3','#E1E2DE','#AEAFA9','#646A69'
GLASS,GLASS2,ALU,COBALT='#D6E4E5','#F5FAF8','#C5C7BF','#416067'
TILE,TRIM,SEAL,GREY='#A09C91','#333839','#232927','#C5C5BA'
SOIL='#564232'
LEAVES=('#3F633A','#667A35','#627F43','#4F7339','#38552F','#789348')


class West:
    """Work in the coordinates of the dining-hall source."""
    def __init__(self,m):
        self.m=m

    @staticmethod
    def point(x,y,z):
        return x+ANCHOR[0],y+ANCHOR[1],z+FLOOR

    def box(self,g,x,y,z,w,d,h,c):
        self.m.box(g,self.point(x,y,z),(w,d,h),c)

    def rect(self,g,x0,x1,y0,y1,z0,z1,c):
        self.box(g,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0,c)

    def beam(self,g,p,q,w,d,c):
        self.m.beam(g,self.point(*p),self.point(*q),w,d,c)

    def rod(self,g,p,q,r,c,n=10):
        self.m.cylinder(g,self.point(*p),self.point(*q),r,c,sides=n)

    def path(self,g,path,r,c,n=10):
        for p,q in zip(path,path[1:]):
            # A small lap covers each change in tangent of a welded section.
            d=dist(p,q)
            delta=[(b-a)*r*.38/d for a,b in zip(p,q)]
            self.rod(g,tuple(a-b for a,b in zip(p,delta)),
                     tuple(a+b for a,b in zip(q,delta)),r,c,n)

    def panel(self,g,ps,delta,c):
        """A solid with a CCW top seen from above and a parallel second skin."""
        n=len(ps)
        faces=[tuple(range(n)),tuple(reversed(range(n,n+n)))]
        for i in range(n):
            j=(i+1)%n
            faces.append((j,i,i+n,j+n))
        self.m.mesh(g,[self.point(*p) for p in ps]+[
            self.point(*(a+b for a,b in zip(p,delta))) for p in ps],faces,c)


    def strip(self,name,rows,depth,colour):
        """Continuous sloping walk. Every row is a west/east edge pair.
        One closed skin per material, with a true vertex at each kerb joint."""
        pts=[p for row in rows for p in row]
        n=len(pts)
        faces=[]
        for k in range(0,n-2,2):
            for a,b,c in ((k,k+1,k+3),(k,k+3,k+2)):
                faces.extend(((a,b,c),(c+n,b+n,a+n)))
        ring=[*range(1,n,2),*range(n-2,-1,-2)]
        faces.extend((b,a,a+n,b+n) for a,b in zip(ring,ring[1:]+ring[:1]))
        verts=[self.point(x,y,z-d) for d in (0.,depth) for x,y,z in pts]
        self.m.mesh(name,verts,faces,colour)


def levels(a,b):
    rows=[a]+[y for y,_ in CURB if a<y<b]+[b]
    # Refinement keeps twisted cross falls within millimetres of a plane.
    for left,right in zip(rows,rows[1:]):
        n=int((right-left)/.271)+1
        for k in range(n):
            yield left+(right-left)*k/n
    yield b


CURB=((-21.421,.37203),(-19.214,.26935),(-17.007,.17010),(-14.799,.07553),
      (-12.592,-.01363),(-10.385,-.09730),(-8.178,-.17545),(-5.971,-.24811),
      (-3.764,-.31579),(-1.557,-.37927),(.65,-.43930),(2.858,-.49651))


def edge(y):
    # The legacy inside kerb face is slightly off axis. Follow it with a
    # 1.1 mm separation, including the grade break on each length of stone.
    for (a,z),(b,h) in zip(CURB,CURB[1:]):
        if a<=y<=b:
            return -5.01184+.000215*y,z+(h-z)*(y-a)/(b-a)+.0006
    raise ValueError(y)


def front(f):
    """Rebuild the terminal R60 flight over the new road grade.
    Side rail pads sit over the two horizontal returns or the steps."""
    top=-.234
    grade=-.461
    left,right=-2.05,2.05
    # Outer corners meet ground at different levels. Land at the same
    # last nosing without creating a ridge in the old tiled plaza.
    def foot(x,y):
        x0,z0=edge(y)
        k=(x-x0)/(-1.11-x0)
        return z0*(1-k)+grade*k
    rows=[((edge(y)[0],y,edge(y)[1]),(-1.11,y,grade))
          for y in levels(left,right)]
    f.strip('西门 · 坡道洗砂砖',rows,.311,TILE)
    for side in (-1,1):
        a,b=sorted((side*2.05,side*2.151))
        rows=[((edge(y)[0],y,edge(y)[1]+.009),(-1.11,y,grade+.009))
              for y in levels(a,b)]
        f.strip('西门 · 洗石收边',rows,.323,GRIT)
    f.rect('西门 · 转接基础',-1.111,.117,-2.069,2.069,-1.258,-.516,GREY)
    for j in range(2):
        x=-1.11+j*.615
        z=grade+(j+1)*(top-grade)/2
        f.box('西门 · 宽级台阶',x+.3075,0,z-.144,.615,4.104,.288,GRIT)
        f.box('西门 · 石踏步包边',x+.024,0,z-.019,.069,4.101,.046,STEP)
        for k in range(3):
            f.box('西门 · 防滑刻槽',x+.073+k*.018,0,z,.008,4.099,.004,TRIM)
        for k in range(-3,4):
            f.box('西门 · 分格',x+.343,k*.552,z+.0002,.534,.004,.003,IRON)
        for side in (-1,1):
            f.box('西门 · 翻边',x+.309,side*2.108,z-.124,.61,.121,.313,STONE)
    for side in (-1,1):
        y=side*2.08
        ss=[(-1.93,foot(-1.93,y)),(-1.254,foot(-1.254,y)),
            (-.831,-.3475),(-.39,-.234),(.553,-.234)]
        path=[(-2.047,y,.292),(-2.049,y,.412),(-2.021,y,.453),(-1.984,y,.472),
              (-1.264,y,.472),(-.381,y,.744),(.563,y,.744),(.608,y,.721),(.619,y,.664)]
        f.path('西门 · 扶手弯管',path,.032,SS,14)
        for x,z in ss:
            h=.472+.272*min(1,max(0,(x+1.264)/.883))
            f.rod('西门 · 立柱',(x,y,z-.068),(x,y,h),.023,SS,12)
            f.rod('西门 · 扶手底套',(x,y,z-.006),(x,y,z+.069),.057,IRON,14)
            f.rod('西门 · 扶手压盖',(x,y,z+.057),(x,y,z+.077),.053,BRIGHT,14)
            for a in (0,tau/3,tau*2/3):
                u=x+.04*cos(a);v=y+.04*sin(a)
                f.rod('西门 · 锚栓',(u,v,z+.074),(u,v,z+.085),.006,IRON,6)
        for off in (.318,.619):
            f.path('西门 · 横杆',[(x,y,z-off) for x,y,z in path[3:7]],.015,SS)
    # Original R60 tiled landing continues east to the two shallow steps
    # immediately beneath the glass entrance. Both of these remain untouched.
    for j in (-1,1):
        y=2.239*j
        f.box('西门 · 压顶转角',-.55,y,-.264,1.329,.143,.063,GRIT)
        f.box('西门 · 侧墙转角',-.55,y,-.572,1.319,.124,.564,GREY)


def sash(f,x,w,base,head,no):
    """Top-hung middle light with separate seat, stay arms and latch.
    The first and last panels at each end have fixed outer casings."""
    dz=head-base
    foot=base+.29*dz
    pivot=base+.613*dz
    gap=w-.054
    f.box('外梯 · 下亮玻璃',x,-10.747,(foot+base)/2,gap,.014,foot-base-.015,GLASS)
    f.box('外梯 · 上亮玻璃',x,-10.747,(head+pivot)/2,gap,.015,head-pivot-.013,GLASS2)
    for z in (foot,pivot):
        f.box('外梯 · 窗横梃',x,-10.77,z,w-.032,.125,.054,ALU)
    angle=(.019,.261,.139,.024,.34,.204,.237,.017,.314,.035,.011,.275)[no%12]
    d=(pivot-foot)-.063
    def p(u,v):
        return x+u,-10.842-v*sin(angle),pivot-.032-v*cos(angle)
    # Looking inward along +y, exterior points toward -y,+z.
    rect=[p(a,b) for a,b in ((-gap/2,d),(gap/2,d),(gap/2,0),(-gap/2,0))]
    f.panel('外梯 · 上悬青玻璃',rect,(0,.014*cos(angle),-.014*sin(angle)),GLASS)
    for y0 in (0,d):
        f.beam('外梯 · 开扇横档',p(-gap/2,y0),p(gap/2,y0),.052,.041,COBALT)
    for s in (-1,1):
        u=s*(gap/2-.017)
        f.beam('外梯 · 外开框',p(u,.006),p(u,d-.004),.042,.045,ALU)
        f.rod('外梯 · 窗铰',p(u-s*.084,.012),p(u,.012),.026,IRON)
        if angle>.112:
            f.rod('外梯 · 限位撑',p(u,.751*d),(x+u,-10.742,foot+.097),.008,SS,8)
    a,b,c=p(0,d-.04)
    f.box('外梯 · 窗扣',a,b+.027,c,.115,.036,.027,IRON)


def stair_windows(f):
    """Rear portion of the old blue block runs behind all the stair.
    Only that independent part goes. Retain the front core and blue riser."""
    lo,hi=3.613,11.416
    a,b=-10.896,-10.616
    f.rect('外梯 · 楼梯间贴砖墙',lo,hi,a,b,-.235,5.391,CHINA)
    for level,(sill,head,top) in enumerate(((5.372,7.981,9.827),(9.813,12.154,13.224))):
        f.rect('外梯 · 腰墙',lo,hi,a,b,head,top,CHINA)
        f.rect('外梯 · 挑窗台',lo-.011,hi-.012,a-.061,b+.008,sill-.043,sill+.039,STONE)
        f.rect('外梯 · 滴水收口',lo+.024,hi-.051,a-.044,a-.017,sill-.052,sill-.032,IRON)
        f.rect('外梯 · 楼层线脚',lo+.004,hi-.015,a-.037,b-.06,
               top-(.129 if level else 1.17),top-(.037 if level else 1.05),STONE)
        for i in (0,1,2):
            x=lo+(hi-lo)*i*.5
            f.box('外梯 · 瓷面窗间柱',x,-10.741,(head+sill)*.5,
                  .273 if i!=1 else .354,.347,head-sill+.087,CHINA)
        for j in (0,1):
            x0=lo+(hi-lo)*.5*j+.174
            wid=(hi-lo)*.5-.348
            for k in range(5):
                f.box('外梯 · 窗竖梃',x0+wid*k/4,-10.766,(head+sill)*.5,
                      .062,.161,head-sill-.043,ALU)
            for z in (head-.032,sill+.055):
                f.box('外梯 · 窗上下轨',x0+wid*.5,-10.768,z,wid+.062,.16,.072,ALU)
            for k in range(4):
                sash(f,x0+wid*(k+.5)/4,wid/4,sill+.054,head-.033,
                     k+4*j+7*level)
    # At the junction of the blue tower end and white wall the R60 drawing
    # already has the four handrail runs. Add the missing stanchions and feet.
    for j in (0,3,6,9,12,13,14,16,19,22,25,27):
        x=.92+.28*j+(.92 if j>=14 else 0.)
        z=-.234+(4.49+.234)*(j+1)/28
        h=(-.11+(x-.82)*2.239/3.76 if x<4.58 else
           (2.129 if x<5.5 else 2.129+(min(9.39,x)-5.5)*2.361/3.89))
        f.rod('外梯 · 内侧扶手支座',(x,-10.93,z-.031),(x,-10.93,h+1.016),.022,SS,12)
        f.rod('外梯 · 脚圈',(x,-10.93,z-.002),(x,-10.93,z+.028),.051,IRON,14)
        if j%3==0:
            f.rod('外梯 · 靠墙联结',(x,-10.949,h+.74),(x,-10.839,h+.74),.017,SS)
    # Shallow weather cover over the upper landing. No new commercial text.
    for i in (-1,1):
        y=-13.72+i*2.698
        f.beam('外梯 · 二楼雨棚肋板',(9.82,y,9.666),(11.02,y,9.666),.096,.121,COBALT)
        f.beam('外梯 · 二楼雨棚斜撑',(9.949,y,9.637),(10.966,y,9.139),.044,.046,IRON)
        f.box('外梯 · 雨棚固定板',10.929,y,9.169,.057,.187,.323,COBALT)
    for i in range(25):
        y=-16.497+i*.231
        f.box('外梯 · 二楼雨棚压肋',10.515,y,9.809,1.439,.026,.038,COBALT)
    f.box('外梯 · 雨棚前包边',9.803,-13.715,9.748,.037,5.942,.167,ALU)
    # The blue tile return and the high white pillars are retained R60 geometry.
    for x in (.521,3.204,5.887,8.57,11.253):
        f.rod('高廊 · 柱头收边',(x,-17.008,13.057),(x,-17.008,13.163),.34,STONE,32)
        f.rod('高廊 · 柱头线脚',(x,-17.008,13.018),(x,-17.008,13.062),.321,GRIT,32)


def promenade(f):
    """Side approach outside the existing edge stone. DEM samples on the road
    side increase towards the south. Match the grade in short triangles."""
    # Measured against terrain74/final744.... Below, each west vertex
    # is about 55 mm above the old surface. No attempt at a false long stair.
    def surface(x,y):
        x0,h=edge(y)
        if x< -4.98:
            return x0,y,h
        t=(x-x0)/(-1.224-x0)
        return x,y,h*(1.-t)-.218*t+.041*sin(t*pi)
    # A common survey line joins the three strips, with no open cut running
    # across the old 0.76 m depression or from the kerb to the flight.
    for j,(x1,x2) in enumerate(((-4.989,-4.064),(-4.064,-1.394),(-1.394,-1.224))):
        rows=[(surface(x1,y),surface(x2,y)) for y in levels(-21.119,-6.11)]
        f.strip('外梯 · 斜坡铺地',rows,.416+.004*j,TILE if j==1 else STONE)
    # End return at the south white planter, west of the preserved hall.
    f.rect('外梯 · 条石盖板',-1.39,-1.212,-25.478,-21.127,-.581,-.211,STONE)
    # Shallow drainage grille between the planter and the covered flight.
    x,y=-1.106,-11.721
    f.box('外梯 · 檐下截水口',x,y,-.229,.217,.508,.031,TRIM)
    for j in range(11):
        f.box('外梯 · 排水篦',x,y-.229+j*.0458,-.211,.207,.016,.013,IRON)


def trough(f):
    """Open stainless wash trough, tiled backing, three rounded taps and trap.
    The position along the wall is approximate, clear of the old corner post.
    The upper pane, guard rails and dining-hall furniture remain in place."""
    y=-19.178
    f.box('外梯 · 水槽背墙',.103,y,.302,.164,3.108,1.071,CHINA)
    f.box('外梯 · 背墙压顶',.088,y,.852,.181,3.144,.056,STONE)
    f.box('外梯 · 贴墙封边',-.008,y,.611,.072,2.846,.205,STEEL)
    # Tapered sides with folded rims. A long interior reveals the drains.
    f.box('洗手池 · 槽底',-.32,y,.392,.497,2.722,.032,STEEL)
    f.box('洗手池 · 槽外板',-.576,y,.483,.036,2.738,.205,STEEL)
    f.box('洗手池 · 背挡',-.085,y,.475,.046,2.719,.218,STEEL)
    for s in (-1,1):
        u=y+s*1.356
        f.box('洗手池 · 槽端',-.321,u,.483,.519,.027,.203,STEEL)
        f.box('洗手池 · 端部卷边',-.32,u,.589,.561,.048,.032,BRIGHT)
    for x in (-.574,-.1):
        f.box('洗手池 · 平沿',x,y,.583,.063,2.811,.037,SS)
        f.rod('洗手池 · 翻唇',(x-.017,y-1.392,.596),(x-.017,y+1.392,.596),.009,BRIGHT)
    for u in (y-1.065,y,y+1.065):
        f.box('洗手池 · 背挂板',-.032,u,.223,.042,.11,.346,IRON)
        f.box('洗手池 · 角钢',-.291,u,.348,.524,.052,.067,SS)
        f.beam('洗手池 · 斜托',(-.061,u,.077),(-.435,u,.338),.049,.043,IRON)
        for z in (.121,.318):
            f.rod('洗手池 · 螺栓',(-.04,u,z),(-.068,u,z),.016,BRIGHT,6)
    for s in (-1,0,1):
        v=y+s*.879
        f.rod('洗手池 · 水嘴底盘',(-.014,v,.715),(-.054,v,.715),.043,SS,16)
        f.rod('洗手池 · 阀身',(-.041,v,.715),(-.146,v,.715),.026,BRIGHT,12)
        f.path('洗手池 · 出水弯头',[(-.127,v,.715),(-.188,v,.753),(-.232,v,.763),
               (-.273,v,.757),(-.307,v,.739),(-.328,v,.711),(-.331,v,.672)],.015,SS,12)
        f.rod('洗手池 · 阀芯',(-.116,v,.714),(-.116,v,.779),.019,SS)
        f.rod('洗手池 · 龙头柄',(-.116,v-.021,.779),(-.116,v+.079,.779),.009,BRIGHT)
        f.rod('洗手池 · 排水孔',(-.303,v,.408),(-.303,v,.411),.046,TRIM,16)
        for j in range(5):
            f.box('洗手池 · 滤网',-.303,v+(j-2)*.015,.411,.069,.005,.004,SS)
        f.path('洗手池 · 存水弯',[(-.303,v,.394),(-.303,v,.15),(-.294,v,.116),
               (-.265,v,.091),(-.211,v,.09),(-.18,v,.109),(-.157,v,.179),(.037,v,.184)],
               .029,IRON)
    f.rod('洗手池 · 横管',(-.089,y-1.235,.153),(-.089,y+1.235,.153),.032,SS,12)
    f.rod('洗手池 · 落地排水',(-.09,y+.819,-.323),(-.09,y+.819,.161),.041,IRON,12)


def leaf(f,name,p,angle,length,half,up,bow,c,thickness=.002):
    """A curved, tapered leaflet with midrib and bent sections.
    Keep the underside closed, even on the smallest lance of the underplanting."""
    a,b=cos(angle),sin(angle)
    pts=[]
    for t,w in ((0.,.21),(.39,1.),(.736,.781),(1.,.056)):
        x=p[0]+a*length*t
        y=p[1]+b*length*t
        z=p[2]+up*t+bow*sin(t*pi)
        for q in (-1.,0.,1.):
            u=half*q*w
            pts.append((x-u*b,y+u*a,z-abs(u)*.34))
    cut=sin(angle)*.00016
    pts+=[(x,y,z-thickness+cut) for x,y,z in pts]
    faces=[]
    for i in range(3):
        for j in range(2):
            k=3*i+j
            faces.extend(((k,k+3,k+4,k+1),(k+13,k+16,k+15,k+12)))
    ring=[0,3,6,9,10,11,8,5,2,1]
    for i,j in zip(ring,ring[1:]+ring[:1]):
        faces.append((j,i,i+12,j+12))
    f.m.mesh(name,[f.point(*p) for p in pts],faces,c)


def palm(f,x,y,z,h,tilt,seed):
    """Clustered short street palms with swept rachises and paired pinnae.
    The number of leaves and exact positions are interpretive."""
    rng=Random(seed)
    def pos(t):
        return (x+tilt*(t*t-.2*t),y+h*(.024+tilt*.11)*t,z+t*h)
    # Narrow annular leaf scars on a tapering, gently curved trunk. A single
    # continuous surface prevents doubled ring surfaces and hard colour steps.
    profile=[(-.027,.118)]
    for j in range(19):
        t=j/19
        radius=.095-.041*t+.015*(1-t)**5
        profile.extend(((t,radius+.003),(t+.005,radius+.006),(t+.012,radius),
                        (t+.018,radius-.002)))
    profile.append((1.023,.057))
    pts=[]
    faces=[]
    m=16
    for j,(t,r) in enumerate(profile):
        u,v,w=pos(t)
        for k in range(m):
            a=tau*k/m
            r0=r*(1.0+.021*sin(3*a+seed)+.014*sin(5*a-.31))
            pts.append(f.point(u+cos(a)*r0,v+sin(a)*r0,w+.005*cos(3*a+t*4.5)))
            if j:
                i=(j-1)*m+k
                l=(j-1)*m+(k+1)%m
                faces.append((i,l,l+m,i+m))
    faces.extend([tuple(reversed(range(m))),tuple(range(len(pts)-m,len(pts)))])
    f.m.mesh('花池 · 棕榈环纹干',pts,faces,'#827159')
    f.rod('花池 · 叶鞘',pos(.886),pos(1.043),.077,'#596735')
    for j in range(15):
        a=seed*.371+j*2.3999+rng.uniform(-.11,.11)
        p=pos(.961+j*.0047)
        r=rng.uniform(1.118,1.433)*(1.-.57*(j/15)**3)
        u,v=cos(a)*r,sin(a)*r
        offset=(j-5.)*.119+rng.uniform(-.075,.084)
        def mid(t):
            return (p[0]+u*t,p[1]+v*t,p[2]+.517*sin(.91*t*pi)+offset*t-.184*t*t)
        for i in range(6):
            f.rod('花池 · 羽轴',mid(i/6),mid((i+1)/6),.014-i*.0019,'#617139',6)
        for i in range(14):
            t=.121+.0616*i
            spread=.213+.099*sin(t*pi)
            for side in (-1,1):
                ang=a+side*(.969-.394*t+rng.uniform(-.071,.083))
                length=spread*rng.uniform(.763,1.031)
                leaf(f,'花池 · 羽状叶片',mid(t+.004*side),ang,length,.0195,
                     -.282-.109*t+offset*.184+rng.uniform(-.085,.042),
                     .065+rng.uniform(0,.039),LEAVES[(seed+j+rng.randrange(3))%6])


def palm_box(f,cy,z,width,seed):
    cx=-2.531
    x0,x1=cx-.823,cx+.823
    a,b=cy-width*.5,cy+width*.5
    f.rect('花池 · 池基',x0+.077,x1-.077,a+.074,b-.074,-.889,z-.269,GREY)
    f.rect('花池 · 种植土',x0+.141,x1-.141,a+.145,b-.145,z-.275,z,SOIL)
    for i in (-1,1):
        x=cx+i*.742
        y=cy+i*(width*.5-.078)
        f.box('花池 · 白釉池壁',x,cy,z-.472,.161,width,1.038,CHINA)
        f.box('花池 · 白釉池壁',cx,y,z-.481,1.336,.159,1.056,CHINA)
        f.box('花池 · 压顶',x,cy,z+.043,.197,width+.018,.058,STONE)
        f.box('花池 · 压顶',cx,y,z+.042,1.299,.19,.059,STONE)
        for j in range(3):
            v=cy+(j-1)*width/3
            f.box('花池 · 压顶勾缝',x,v,z+.073,.198,.009,.006,GRIT)
            f.box('花池 · 泄水孔',x+.081*i,v,z-.347,.012,.082,.057,IRON)
    rng=Random(seed)
    for j,(dx,dy,h,lean) in enumerate(((-.219,-.279,2.52,-.237),(.136,.003,3.319,.202),
                                         (-.184,.278,2.782,.138))):
        palm(f,cx+dx,cy+dy*width,z,h,lean,seed+j)
    for j in range(67):
        x=cx+rng.uniform(-.591,.591)
        y=cy+rng.uniform(.204-width*.5,width*.5-.204)
        for k in range(6):
            a=k*tau/6+j*2.3999
            leaf(f,'花池 · 池面剑叶',(x,y,z-.02),a,rng.uniform(.114,.293),
                 rng.uniform(.02,.049),rng.uniform(.078,.246),.141,LEAVES[(j+k)%6],.0028)


def build(m):
    m.site(SITE,TITLE,ANCHOR,pad=ID)
    f=West(m)
    front(f)
    stair_windows(f)
    promenade(f)
    trough(f)
    palm_box(f,-8.354,.378,4.334,53)
    palm_box(f,-23.318,.593,4.426,74)


FINISH={
    CHINA:'西楼米白瓷粒',GREY:'旧白砂浆',STONE:'花岗石挑檐',IRON:'旧锌铁',ALU:'香槟铝',
    SS:'拉丝不锈钢',STEEL:'旧钢盆',BRIGHT:'铬亮边',SEAL:'密封条',TRIM:'踢脚线',
    COBALT:'钴灰铝',GLASS:'青灰玻璃',GLASS2:'清玻璃',STEP:'棕红花岗石',TILE:'门前洗砂砖',
    GRIT:'灰洗石'}


def dress(obj):
    """Use native R60 shaders when present. Never edit a shared datablock.
    In an isolated export retain the façade pipeline's own material."""
    import bpy
    if obj.type!='MESH' or obj.get('site')!=SITE:
        return
    if obj.get('part') in ('西门 · 坡道洗砂砖','外梯 · 斜坡铺地','西门 · 洗石收边'):
        for modifier in list(obj.modifiers):
            if modifier.type=='BEVEL':
                obj.modifiers.remove(modifier)
    key=obj.get('swatch','').upper()
    if key=='#827159' or key in LEAVES:
        # These are new, independent materials. Original finishes remain untouched.
        tip=key in LEAVES
        name='R78 · 芷园 · '+('羽叶 ' if tip else '叶痕 ')+key
        mat=bpy.data.materials.get(name)
        if not mat:
            mat=bpy.data.materials.new(name)
            mat.use_nodes=True
            t=mat.node_tree
            bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
            rgb=tuple((s/255)**2.2 for s in bytes.fromhex(key[1:]))
            mat.diffuse_color=rgb+(1.,)
            uv=t.nodes.new('ShaderNodeTexCoord')
            uv.location=(-1140,44)
            noise=t.nodes.new('ShaderNodeTexNoise')
            noise.location=(-913,44)
            noise.inputs['Scale'].default_value=36. if tip else 59.
            noise.inputs['Detail'].default_value=4.629
            t.links.new(uv.outputs['Object'],noise.inputs['Vector'])
            pal=t.nodes.new('ShaderNodeValToRGB')
            pal.location=(-604,331)
            for factor,el in zip((.405,1.458),pal.color_ramp.elements):
                el.color=tuple(v*factor for v in rgb)+(1.,)
            t.links.new(noise.outputs['Fac'],pal.inputs['Fac'])
            t.links.new(pal.outputs[0],bs.inputs['Base Color'])
            bs.inputs['Roughness'].default_value=.448 if tip else .774
            relief=t.nodes.new('ShaderNodeBump')
            relief.location=(-536,-138)
            relief.inputs['Distance'].default_value=.0006 if tip else .0034
            relief.inputs['Strength'].default_value=.347 if tip else .553
            t.links.new(noise.outputs['Fac'],relief.inputs['Height'])
            t.links.new(relief.outputs['Normal'],bs.inputs['Normal'])
            if tip:
                scatter=t.nodes.new('ShaderNodeBsdfTranslucent')
                scatter.location=(53,441)
                scatter.inputs['Color'].default_value=tuple(v*1.834 for v in rgb)+(1.,)
                mix=t.nodes.new('ShaderNodeMixShader')
                mix.location=(363,264)
                mix.inputs[0].default_value=.275
                t.links.new(bs.outputs[0],mix.inputs[1])
                t.links.new(scatter.outputs[0],mix.inputs[2])
                out=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL')
                out.location=(628,302)
                t.links.new(mix.outputs[0],out.inputs[0])
        if obj.data.materials:
            obj.data.materials[0]=mat
        else:
            obj.data.materials.append(mat)
        for modifier in list(obj.modifiers):
            if modifier.type=='BEVEL':
                obj.modifiers.remove(modifier)
        for face in obj.data.polygons:
            face.use_smooth=True
        return
    if key not in FINISH:
        return
    mat=bpy.data.materials.get('芷园 | '+FINISH[key])
    if not mat:
        return
    if len(obj.data.materials):
        obj.data.materials[0]=mat
    else:
        obj.data.materials.append(mat)
