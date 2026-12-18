# SPDX-License-Identifier: GPL-3.0-only
H = 3.93
NL = 6
ROOF = 6 * H
G_STR, G_FAC, G_INT, G_GLASS, G_PROP = '01_结构', '02_立面', '03_室内', '04_玻璃', '05_陈设'

coll = bpy.data.collections.new('教三')
scene.collection.children.link(coll)


def at(ax, ay, ang, u, v):
    return ax + u * cos(ang) - v * sin(ang), ay + u * sin(ang) + v * cos(ang)


def LN(a, b):
    return hypot(b[0] - a[0], b[1] - a[1]), atan2(b[1] - a[1], b[0] - a[0])


def FB(grp, ax, ay, ang, u, v, z, du, dv, h, mat):
    """沿线局部坐标放盒子：u 沿线方向，v 向线的左侧（法线方向）"""
    x, y = at(ax, ay, ang, u, v)
    K.box(grp, x, y, z, du, dv, h, mat, ang)


# ----------------------------------------------------------------------------

B=K.box
P='white_plaster'
M='white_mosaic'
R='red_brick'
S='steel_rail'
D='floor_border'
A='aluminium'
F=G_FAC
I=G_INT
E=G_PROP
T=G_STR
MAT_SPEC['pool']=dict(kind='brick',c1='BFD4CB',c2='AEC5BA',bw=.22,rh=.22,mortar='738C85',rough=.49,bump=.32,mortar_sz=.003,ao=.25)
MAT_SPEC['ashlar']=dict(kind='brick',c1='9D9A90',c2='ABA99F',bw=.6,rh=.28,mortar='777165',rough=.7,bump=.3)
MAT_SPEC['soil']=dict(kind='plain',c='503D2F',rough=.95,bump=.7,dirt=True)
for _n,_c in [('win','门窗'),('door_unit','门窗'),('scooter','场地设施'),('downpipe','管线')]:
    globals()[_n]=ktag(_c,globals()[_n])

def rect(a,b,c,d,z,h,m,g=T):
    B(g,(a+b)/2,(c+d)/2,z,b-a,d-c,h,m)
def slab(a,b,c,d,z,m='floor_tile'):
    rect(a,b,c,d,z-.21,.21,P)
    if z==0:rect(a,b,c,d,-.506,.296,'ashlar')
    rect(a,b,c,d,z,.014,m)
def pipe(a,b,r=.022,m=S,g=F,n=8):
    K.tube(g,a,b,r,m,n)
def run(a,b,z,w,h,m,g=F):
    l,t=LN(a,b)
    B(g,(a[0]+b[0])/2,(a[1]+b[1])/2,z,l,w,h,m,t)

def rail(a,b,z,h=1.04):
    l,t=LN(a,b)
    n=max(2,round(l/.123))
    with K.tag('栏杆'):
        for i in range(n+1):
            w=.038 if i%10==0 or i==n else .016
            B(F,*at(*a,t,l*i/n,0),z,w,w,h,S,t)
        for dh,r in [(h,.028),(h-.18,.014),(.08,.014)]:
            pipe((*a,z+dh),(*b,z+dh),r)
def fascia(a,b,z,guard=True):
    run(a,b,z-.55,.34,.39,M)
    run(a,b,z-.16,.31,.09,D)
    run(a,b,z-.07,.42,.28,M)
    if guard: rail(a,b,z+.21,.91)
def light(x,y,z):
    with K.tag('灯具'):
        K.cyl(E,x,y,z-.042,.166,.045,'metal_white',20)
        K.cyl(E,x,y,z-.066,.147,.026,'emit_warm',20)

def ac(x,y,z,t,double=False):
    def p(u,v,d):return (*at(x,y,t,u,v),z+d)
    with K.tag('空调'):
        h=1.36 if double else .64
        B(E,x,y,z,.88,.39,h,'metal_white',t)
        for i in range(1+int(double)):
            dz=.32+i*.682
            pipe(p(-.055,-.195,dz),p(-.055,-.218,dz),.26,'rail_dark',E,28)
            pipe(p(-.055,-.218,dz),p(-.055,-.232,dz),.065,'galvanized',E,14)
            for j in range(-4,5):
                w=(.26**2-(j*.055)**2)**.5
                B(E,*p(-.055,-.236,dz+j*.055),2*w,.009,.009,'galvanized',t)
            for j in range(7):
                B(E,*p(.443,0,dz-.21+j*.06),.009,.28,.026,'rail_dark',t)
        for u in (-.35,.35):
            B(E,*p(u,.05,-.06),.04,.63,.06,'pole_dark',t)
            pipe(p(u,-.16,-.06),p(u,.3,-.33),.019,'pole_dark')
        tube_pipe(E,[p(.43,.02,.16),p(.53,.03,.12),p(.58,.06,-.24),p(.56,.16,-.45),p(.46,.34,-.57)],.018,'pvc_white')

def front(a,b,z,n,mode='brick'):
    L,t=LN(a,b); md=L/n
    def f(u,v,d,w,dep,h,m): FB(F,*a,t,u,v,z+d,w,dep,h,m)
    fin=mode=='fin'
    west_windows=a[1]==NORTH and a[0]<=15.8
    room206=a[1]==NORTH and z==H and abs(b[0]-29.4)<.01
    pw=.39 if fin else .61
    for i in range(n+1):
        w=pw if 0<i<n else pw/2
        u=i*md+(pw/4 if i==0 else -pw/4 if i==n else 0)
        f(u,.135,-.21,w,.27,H,M if fin else R)
        if fin:f(u,-.126,-.21,w,.255,H,M)
    for i in range(n):
        u=(i+.5)*md; w=md-pw
        sill=(.23 if z==0 else .92) if west_windows else (.48 if z==0 else .82 if room206 else 1.04)
        top=3.29
        f(u,.135,-.21,w,.27,sill+.21,R)
        f(u,.135,top,w,.27,H-.21-top,R)
        f(u,.278,0,w,.018,sill,P)
        f(u,-.094,top-.03,w,.31,.13,M)
        f(u,-.028,top-.085,w,.15,.055,D)
        if west_windows or room206:
            win(F,I,*at(*a,t,u,.102),z+sill,w,top-sill,t,A,'clear_day' if room206 else 'frosted_window' if z==0 else 'glass_room',.091,4,1,None,False,False)
            f(u,.048,2.81,w,.095,.061,A)
            f(u,-.02,sill-.055,w+.085,.21,.052,'granite_white')
            for off in (-.25,.25):f(u+w*off,.038,sill+.06,.026,.057,2.74-sill,A)
            if west_windows and z==H:
                for off in ((-.64,.39) if i in (2,3) else (.43,)):ac(*at(*a,t,u+off,-.32),z+.101,t)
        else:win(F,I,*at(*a,t,u,.102),z+sill,w,top-sill,t,A,'glass_blue',.09,4,2,None,False,False)
        if not room206 and (i+int(z*3))%4 and not (z==2*H and (a[1]==0 or a[1]>40)):
            f(u+.08,.38,sill,w*.82,.024,top-sill,'curtain_grey')
        if not west_windows and not room206 and ((fin and z>0 and i%3!=1) or (not fin and z==H and i%3!=1)):
            ac(*at(*a,t,u-w*.255,-.32),z-.32 if fin else z+.17,t,fin)
        if fin and z==0 and i%2==0:
            ac(*at(*a,t,u+.6,-.32),z+2.56,t)

def pier(x,y,z,perforated=False):
    if not perforated:
        B(T,x,y,z,.5,.5,H,P)
        if z>0:B(F,x,y,z,.518,.518,1.11,R)
        else:
            for k in range(5): B(F,x,y,z+.65*k,.515,.515,.643,'plaster_old')
            B(F,x,y,z+2.52,.525,.525,.073,D)
        return
    for dx,w in [(-.7475,.685),(0,.17),(.7475,.685)]:
        B(F,x+dx,y,z,w,.47,H,R)
    for dx in (-.245,.245):
        for v,h in [(0,1.44),(1.76,.16),(2.24,H-2.24)]:
            B(F,x+dx,y,z+v,.32,.47,h,R)

def coffers(a,b,c,d,z,diag=False):
    # Two grids clipped to the ceiling perimeter
    w=b-a; h=d-c; cx=(a+b)/2;cy=(c+d)/2
    for t in ([pi/4,-pi/4] if diag else [0,pi/2]):
        for k in range(-15,16):
            u=k*1.65
            lo,hi=-100,100
            for delta,base,lim in [(cos(t),-sin(t)*u,w/2),(sin(t),cos(t)*u,h/2)]:
                if abs(delta)<.001:
                    if abs(base)>lim:hi=-101
                else:
                    q=sorted(((-lim-base)/delta,(lim-base)/delta))
                    lo,hi=max(lo,q[0]),min(hi,q[1])
            if hi>lo+.25:
                B(I,*at(cx,cy,t,(hi+lo)/2,u),z+H-.51,hi-lo,.195,.30,P,t)
    for i in range(round(w/3)):
        light(a+(i+.5)*w/round(w/3),cy+(.82 if not diag else 0),z+H-.21)

def stair(x,y,z,w=3.1,l=3.52,ang=0,out=False):
    # y is the front of the first tread
    def pt(u,v,d):return (*at(x,y,ang,u,v),z+d)
    def box(u,v,d,w,b,h,m):B(I,*pt(u,v,d),w,b,h,m,ang)
    rise=H/22;run0=l/11
    west_tower=abs(x-43.45)<.01
    stone='step_taupe' if west_tower else 'terrazzo'
    with K.tag('楼梯'):
        box(0,l+.74,H/2-.19,w,1.48,.19,stone)
        for k in range(2):
            sg=1 if k==0 else -1
            cx=(-1 if abs(x-43.45)<.01 else 1)*-sg*(w/4+.025)
            def pos(u,s,h):return pt(u,(k*11+sg*s)*run0,k*H/2+s*rise+h)
            # inclined concrete waist slab under both flights
            for a0,b0 in [(-.366,-.148)]:
                pts=[pos(cx+dx,ds,h) for h in (a0,b0) for dx,ds in [(-w/4+.025,0),(w/4-.025,0),(w/4-.025,11),(-w/4+.025,11)]]
                for indices in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
                    K.face(I,[pts[j] for j in (indices if sg>0 else indices[::-1])],P)
            for j in range(11):
                v=(k*11+sg*(j+.5))*run0
                d=k*H/2+(j+1)*rise
                if x==66.05 and not z and k==0:
                    d+=.14*(10-j)/11
                box(cx,v,d-rise-.16,w/2-.05,run0,rise+.16,stone)
                if west_tower:
                    for u in (-.398,0,.398):
                        box(cx+u,v,d,.0035,run0,.001,'step_nose')
                        box(cx+u,v-sg*(run0/2),d-rise,.0035,.002,rise,'step_nose')
                    box(cx,v-sg*(run0/2-.008),d-.012,w/2-.19,.017,.016,A)
                for side in (-1,1):
                    box(cx+side*(w/4-.072),v,d-rise-.003,.099,run0,rise+.009,D)
                    if west_tower and side==sg:
                        box(cx+side*(w/4-.018),v,d-.014,.061,run0,.117,D)
                if not west_tower:box(cx,v-sg*(run0/2-.022),d-.002,w/2-.07,.036,.006,D)
            for side in (-1,1):
                xx=cx+side*(w/4-.082)
                if x==97.2 and side==-sg:
                    for k0 in range(1,28):pipe(pos(xx,k0*11/28,.13),pos(xx,k0*11/28,1.06),.013,S)
                if not out and (side==(-sg if abs(x-43.45)>.01 else sg)):continue
                xx=cx+side*(w/4-.082)
                for j in range(0,11,2):
                    pipe(pos(xx,j+.3,.02),pos(xx,j+.3,1.06),.019)
                for r in (.36,.59,.81,1.06):
                    pipe(pos(xx,0,r),pos(xx,11,r),.027 if r>1 else .012,S)
            if out and x!=97.2:
                # diagonal white face of the open staircase
                u=-sg*w/2
                pts=[pos(u+dw,i,h) for h in (-.425,.21) for dw,i in [(-.095,0),(.095,0),(.095,11),(-.095,11)]]
                for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
                    K.face(I,[pts[j] for j in (f if sg>0 else f[::-1])],M)
                for j in range(24):
                    s0=(j+.5)*11/24
                    pipe(pos(u,s0,.19),pos(u,s0,1.19),.013,S)
                for h in (.32,1,1.2):pipe(pos(u,0,h),pos(u,11,h),.025 if h>1 else .014,S)
        if out:
            for u in (-w/2,w/2):
                fascia(pt(u,l,0)[:2],pt(u,l+1.48,0)[:2],z+H/2)
            fascia(pt(-w/2,l+1.48,0)[:2],pt(w/2,l+1.48,0)[:2],z+H/2)


def teaching(a,b,y,sg,back,z,num):
    # door wall, local v points into the classroom
    t=0 if sg==1 else pi
    x=a if sg==1 else b
    l=b-a
    def f(u,v,d,w,dep,h,m):FB(I,x,y,t,u,v,z+d,w,dep,h,m)
    for u in (.065,l-.065):
        edge=round(x+u*sg,1)
        if sg<0 and a==30.6 and u<1:continue
        if sg<0 and a==42.75 and 0<z<5*H and u>2:continue
        if edge<.2 or edge>97.8 or (sg<0 and abs(edge-EAST_END)<.2):continue
        f(u,back/2,0,.13,back,H-.21,'plaster')
    def wall(lo,hi,d=0,top=H-.21):
        u=(lo+hi)/2
        f(u,.11,d,hi-lo,.22,top-d,P)
        if d<1.17:
            f(u,-.008,d,hi-lo,.016,min(top,1.17)-d,R if sg==-1 or z>0 else 'bath_tile')
            f(u,-.021,d,hi-lo,.027,.12,D)
    bay=sg<0 and a==42.75 and 0<z<5*H
    paired=sg<0 and a in (42.75,55) and 0<z<5*H
    jump=.32 if paired else 0
    wall(0,.82-jump)
    if not bay:wall(l-.82+jump,l)
    for u in (1.35,l-1.35):
        if bay and u>2:continue
        if sg<0 and a==30.6 and u<2:
            wall(u-.53,u+.53)
            continue
        if paired and ((a==55 and u>2) or (a==42.75 and u<2)):
            # Adjacent inward-opening paired entrances on a shallow projection.
            for sign in (-1,1):
                f(u+sign*.94,-.38,0,.18,1.20,H-.21,P)
            f(u,-.9,2.4,1.77,.20,H-2.61,P)
            for side in (-1,1):
                door_unit(E,*at(x,y,t,u+.42*side,-.9),z,t if side<0 else 0,'door_grey',.84,2.32,88 if side<0 else (-93 if a==55 else 0),True)
            f(u,-.89,.014,1.72,.37,.007,D)
            f(u,-.46,2.56,1.69,1.04,1.16,P)
            if a==55:
                f(u+.0,-.817,2.372,1.76,.19,.04,'granite_white')
            f(u,-1.016,2.54,.48,.05,.18,'sign_blue')
            add_text(str(num),.12,(*at(x,y,t,u,-1.053),z+2.63),pi/2,'sign_white')
            continue
        if sg<0 and a==67.75 and not z and u>2:continue
        if sg>0 and a==29.4 and 0<z<5*H and u>2:
            # Split leaf by the near edge of the gallery, opening into the room.
            wall(u-.53,u+.53,2.36)
            door_unit(E,x+u-.307,y+.102,z,0,'steel_rail',.446,2.29,0,True)
            door_unit(E,x+u+.223,y+.102,z,pi,'steel_rail',.614,2.29,-94,True)
            for zz in (.91,1.23):
                pipe((x+u-.156,y+.074,z+zz),(x+u-.156,y-.009,z+zz),.013,S)
            pipe((x+u-.156,y-.009,z+.91),(x+u-.156,y-.009,z+1.23),.016,S)
            f(u,0,2.54,.49,.04,.167,'sign_blue')
            add_text(str(num),.111,(*at(x,y,t,u,-.027),z+2.625),-pi/2,'sign_white')
            continue
        if sg<0 and a==0 and not z and u>2:
            wall(u-.53,u+.53)
            continue
        if paired:
            wall(u-.85,u+.85,2.36)
            for side in (-1,1):
                door_unit(E,*at(x,y,t,u+.418*side,.11),z,t if side<0 else 0,'door_grey',.835,2.28,94 if side<0 else (0 if a==55 and u<2 else -92),True)
            f(u,0,2.57,.54,.053,.184,'sign_blue')
            add_text(str(num),.127,(*at(x,y,t,u,-.034),z+2.66),pi/2,'sign_white')
            continue
        # A stepped approach changes only the sill, not the door plane.
        if a==0 and z>0 and abs(x+sg*u-1.35)<.001:
            wall(u-.53,u+.53,0,WEST_RISE)
            wall(u-.53,u+.53,WEST_RISE+2.58)
            door_unit(E,*at(x,y,t,u,.1),z+WEST_RISE,t,'door_grey',1.06,2.18,93)
            win(F,I,*at(x,y,t,u,.1),z+WEST_RISE+2.25,1.06,.33,t,A,'glass_room',.07,1,1,None)
            f(u,0,WEST_RISE+2.65,.54,.046,.19,'sign_blue')
            if num:add_text(str(num),.142,(*at(x,y,t,u,-.028),z+WEST_RISE+2.743),t-pi/2,'sign_white',extrude=.002)
            continue
        wall(u-.53,u+.53,2.65)
        door_unit(E,*at(x,y,t,u,.1),z,t,'door_grey',1.06,2.18,93 if u<2 or (a==29.4 and z in (0,H)) or (sg<0 and a>=42) else 0)
        win(F,I,*at(x,y,t,u,.1),z+2.24,1.06,.41,t,A,'glass_room',.07,1,1,None)
        f(u,0,2.77,.54,.046,.19,'sign_blue')
        if num:add_text(str(num),.142,(*at(x,y,t,u,-.028),z+2.863),t-pi/2,'sign_white',extrude=.002)
    n=3 if sg>0 and a==29.4 and 0<z<5*H else max(1,round((l-3.76)/3.6))
    for k in range(n):
        w=(l-3.76-2*jump)/n;u=1.88+jump+w*k
        if sg>0 and a==29.4 and 0<z<5*H and k==1:
            umbrella_niche(x+u+w/2,y,z,w)
            continue
        if paired and a==55 and k==1:
            wall(u,u+.71)
            wall(u+2.405,u+w)
            mid=u+1.5575
            wall(mid-.8475,mid+.8475,2.36)
            for side in (-1,1):
                door_unit(E,*at(x,y,t,mid+.417*side,.11),z,t if side<0 else 0,'door_grey',.834,2.28,85 if side<0 else 0,True)
            f(mid,0,2.57,.54,.053,.184,'sign_blue')
            add_text(str(num),.127,(*at(x,y,t,mid,-.034),z+2.66),pi/2,'sign_white')
            continue
        if bay and k==n-1:
            wall(u,l-3.67)
            continue
        wall(u,u+.51);wall(u+w-.51,u+w)
        wall(u+.51,u+w-.51,0,1.63);wall(u+.51,u+w-.51,2.76)
        win(F,I,*at(x,y,t,u+w/2,.11),z+1.63,w-1.02,1.13,t,A,'glass_room',.07,3,1,None)
    if y==32.30:
        # The two classroom frontages share a single length of dark floor trim.
        if a==19.4:
            with K.tag('地面嵌条'):
                rect(19.4,41.65,32.12,32.27,z+.013,.004,D)
    else:
        if a==0 and z>0:
            B(T,(l+WEST_START)/2,y-sg*.24,z+.015,l-WEST_START,.15,.005,D)
            for i in range(1,6):
                hi=WEST_START-WEST_RUN*(i-1)
                lo=hi-.28 if i<5 else .25
                B(T,(lo+hi)/2,y-sg*.24,z+.015+WEST_STEP*i,hi-lo,.15,.005,D)
                # Follow the five treads with the skirting, leaving the opening unobstructed.
                for xa,xb in ([(lo,hi)] if i<5 else [(lo,.747),(1.953,hi)]):
                    B(I,(xa+xb)/2,y-sg*.021,z+.014+WEST_STEP*i,xb-xa,.027,.116,D)
            lo,hi=sorted((y,y+sg*1.46))
            west_flight(lo,hi,z,True)
            if z>=5*H:
                # Top floor has shorter teaching bays. Continue the entry aisle to the room.
                lo,hi=sorted((y+sg*1.46,y+sg*2.62))
                west_flight(lo,hi,z,True)
        else:f(l/2,-.24,.015,l,.15,.005,D)
    with K.tag('管线'):
        if a==0 and z>0:
            # Keep the raised door head and sign clear. End the tray at the main aisle.
            for h,w,dep,mat in [(3.19,.24,.17,'galvanized'),(3.15,.27,.04,'metal_white')]:
                B(I,(WEST_START+l)/2,y-.83*sg,z+h,l-WEST_START,w,dep,mat)
            for v,d,m in [(-.33,3.10,'pipe_red'),(-.47,3.19,'pipe_blue'),(-.58,3.24,'pvc_white')]:
                tube_pipe(F,[(xx,y+sg*v,z+d+delta) for xx,delta in ((l,0),(WEST_START,0),(WEST_APRON,.394),(.23,.394))]+[(.23,y+sg*.045,z+d+.394)],.042,m)
            for xx in [.82,2.02,3.47,4.26]+[4.94+1.85*j for j in range(8) if 4.94+1.85*j<l]:
                dz=.394*west_offset(xx)/WEST_RISE
                B(I,xx,y-.42*sg,z+3.026+dz,.05,.56,.035,'pole_dark')
                for v in (.16,.68):
                    B(I,xx,y-v*sg,z+3.026+dz,.021,.021,.703-dz+(west_offset(xx) if z<5*H else 0),'galvanized')
            return
        f(l/2,-.83,3.19,l,.24,.17,'galvanized')
        f(l/2,-.83,3.15,l,.27,.04,'metal_white')
        for v,d,m in [(-.33,3.10,'pipe_red'),(-.47,3.19,'pipe_blue'),(-.58,3.24,'pvc_white')]:
            pipe((*at(x,y,t,0,v),z+d),(*at(x,y,t,l,v),z+d),.042,m)
        for k in range(round(l/1.9)):
            u=(k+.5)*l/round(l/1.9)
            f(u,-.42,3.02,.05,.56,.035,'pole_dark')
            for v in (-.16,-.68): f(u,v,3.02,.021,.021,.71,'galvanized')

def classroom(a,b,c,d,z):
    ym=(c+d)/2
    with K.tag('教室'):
        B(E,a+.17,ym,z+.95,.08,6.4,1.56,'rail_dark')
        B(E,a+.224,ym,z+1,.04,6.28,1.45,'chalkboard')
        for u in (-1.4,-.4,.4,1.4):
            B(E,a+.245,ym+u,z+1,.014,.012,1.45,'rail_dark')
        for delta in (-.68,.68):
            B(E,a+.59,ym+delta,z+3.14,.048,.045,.59,S)
        B(E,a+4.38,ym,z+2.72,.38,.46,.142,'metal_white')
        B(E,a+4.38,ym,z+2.86,.051,.051,.84,A)
        pipe((a+4.18,ym+.095,z+2.79),(a+4.14,ym+.095,z+2.79),.05,'glass_dark')
        B(E,a+.25,ym,z+.94,.16,6.4,.06,A)
        B(E,a+.46,ym+1.38,z+1.18,.055,3.03,1.84,'black')
        B(E,a+.499,ym+1.38,z+1.24,.025,2.91,1.72,'screen_white')
        B(E,a+.48,ym+1.38,z+3.02,.17,3.24,.14,P)
        B(I,a+1.11,ym,z,1.87,6.7,.16,'terrazzo')
        B(E,a+1.4,ym-.45,z+.16,.65,1.46,.96,'door_grey')
        B(E,a+1.4,ym-.45,z+1.12,.76,1.59,.057,'wood_dark')
        B(E,a+1.067,ym-.45,z+.46,.035,.94,.55,D)
        B(E,a+1.36,ym-.32,z+1.18,.08,.51,.31,'rail_dark')
        for yy in (ym-3.61,ym+3.61):
            B(E,a+.29,yy,z+2.42,.3,.23,.54,'rail_dark')
        for i in range(1,5):
            xx=a+i*(b-a)/5
            B(I,xx,ym,z+H-.48,.23,d-c,.27,P)
        for yy in (ym-1.76,ym+1.76):
            B(I,(a+b)/2,yy,z+H-.48,b-a,.2,.27,P)
        for k in range(3):
            xx=a+(k+.5)*(b-a)/3
            B(E,xx,ym,z+2.93,.84,.84,.46,'pole_dark')
            for dx in (-.39,.39):
                for dy in (-.39,.39):pipe((xx+dx,ym+dy,z+3.31),(xx+dx,ym+dy,z+3.72),.012,A)
            B(E,xx,ym,z+3.39,.74,.74,.026,'galvanized')
            B(E,xx,ym,z+2.88,1.012,1.012,.08,'metal_white')
            B(E,xx,ym,z+2.847,.94,.94,.037,'rail_dark')
            B(E,xx,ym,z+2.83,.71,.71,.042,'metal_white')
            for sg in (-1,1):
                B(E,xx+sg*.486,ym,z+2.795,.066,1.028,.098,'metal_white')
                B(E,xx,ym+sg*.486,z+2.795,.916,.066,.098,'metal_white')
                for jj in range(3):
                    B(E,xx+sg*(.371+.033*jj),ym,z+2.798,.012,.732,.028,A)
                    B(E,xx,ym+sg*(.371+.033*jj),z+2.798,.732,.012,.028,A)
            B(E,xx,ym,z+2.813,.622,.622,.021,'door_grey')
            B(E,xx+.393,ym+.391,z+2.79,.054,.095,.022,'green_frame')
            pipe((xx,ym,z+3.24),(xx,d-.2,z+3.24),.046,'pvc_white')
        for yy in (ym-3,ym-1.15,ym+1.15,ym+3):
            for k in range(round((b-a)/2.7)):
                xx=a+(k+.5)*(b-a)/round((b-a)/2.7)
                B(E,xx,yy,z+2.81,1.31,.22,.07,'metal_white')
                for sg in (-1,1):
                    pipe((xx+.47*sg,yy,z+2.87),(xx+.47*sg,yy,z+3.72),.007,'rail_dark')
                    pipe((xx-.62,yy+sg*.059,z+2.786),(xx+.62,yy+sg*.059,z+2.786),.021,'emit_cool')
        # folded fabric
        for yy in (c+.48,d-.48):
            if a==29.4 and yy==c+.48:
                for x0,x1 in ((31.49,34.16),(36.92,39.57)):
                    B(I,(x0+x1)/2,yy,z+2.94,x1-x0,.17,.33,'fabric_dark')
                continue
            B(I,(a+b)/2,yy,z+2.94,b-a-.32,.17,.33,'fabric_dark')
            for k in range(round((b-a)/3.6)):
                x=a+.27+k*3.56
                width=1.32+.43*(k%3) if yy==c+.48 else .65+.14*(k%3)
                if yy==c+.48 and c>=33 or yy==d-.48 and d in (12,9.02):
                    if x<a+1.93 or x+width>b-1.93:continue
                if yy==d-.48 and c>=33:
                    width=min(1.29,b-x-.15)
                    if a==29.4:
                        x=a+.13+k*(b-a)/3
                        width=1.5
                        for side in (0,1):
                            B(I,x+1.88+side*.41,yy,z+2.74,.42,.16,.28,'fabric_dark')
                for j in range(int(width/.045)):
                    xx=x+.045*j
                    y0=yy+(-1)**j*.054
                    K.quad(I,(xx,y0,z+.56),(xx+.045,2*yy-y0,z+.56),(xx+.045,2*yy-y0,z+3.03),(xx,y0,z+3.03),'curtain_grey')
    class_rows(a,b,c,d,z)
