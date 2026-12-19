# SPDX-License-Identifier: MIT
"""Zhuyuan's south range. Local +Y faces Poyang Road, +Z starts at lobby FFL.
OSM provides the range, not its internal divisions. See evidence.md for scope."""
from math import cos, sin, pi, tau, atan2, hypot
from pathlib import Path
import random
import json

ANCHOR = (-212.79840347, -276.46221857)
ANGLE = pi - .005195
PAD_Z = 6.546529576857204  # facade78/fit.json, OSM 986109451
FLOOR = 2.684
# South entrance. Keep the two granite flights at full scale and shorten
# the forecourt so that the bottom tread clears the road and its kerb.
TREAD = .32
RISE = .138
STAIR_HEAD = 11.975
LANDING = STAIR_HEAD + 8*TREAD
LOWER_FLIGHT = LANDING + 1.4
STAIR_FOOT = LOWER_FLIGHT + 9*TREAD
VERGE_Y = 20.8
DOOR_WIDTH = 4.5
LEVEL = 3.17
HEIGHT = LEVEL*4
WALL = '#A34436'
EDGE = '#8B352E'
SUN = '#9D3E33'
TRIM = '#CABCA6'
SILL = '#D3CABA'
FLINT = '#76716C'
SHADOW = '#363837'
STAINLESS = '#A5A49E'
FROST = ('#809891', '#839B92', '#8E9E94', '#81968D')
GLASS = ('#375259', '#46595C', '#36484E', '#516865')
DARK = '#292E2F'
WOOD = '#653A28'
TERRAZZO = '#CFC2B2'

class Local:
    def __init__(self, m):
        self.m = m
        self.c = cos(ANGLE)
        self.s = sin(ANGLE)

    def point(self, x, y, z):
        return (ANCHOR[0]+x*self.c-y*self.s, ANCHOR[1]+x*self.s+y*self.c, z+FLOOR)

    def b(self, name, x, y, z, w, d, h, mat, yaw=0):
        self.m.box(name, self.point(x,y,z), (w,d,h), mat, ANGLE+yaw)

    def pole(self, name, x, y, start, stop, radius, mat, n=16):
        self.tube(name, (x,y,start), (x,y,stop), radius, mat, n)

    def tube(self, name, a, b, r, mat, n=12):
        self.m.cylinder(name, self.point(*a), self.point(*b), r, mat, n)

    def beam(self, name, a, b, w, d, mat):
        self.m.beam(name, self.point(*a), self.point(*b), w,d,mat)

    def surface(self, name, pts, faces, mat):
        self.m.mesh(name, [self.point(*p) for p in pts],faces,mat)

    def ridge(self, name,x,width,ys,tops,bottom,mat):
        # Cross-sections with vertical sides. Left, right, bottom and top.
        pts=[]
        for y,z in zip(ys,tops):
            pts.extend([(x+u*width/2,y,b) for u,b in ((-1,bottom),(1,bottom),(1,z),(-1,z))])
        faces=[(0,1,2,3)]
        for k in range(0,len(pts)-4,4):
            for i in range(4):
                j=(i+1)%4
                faces.append((k+i,k+4+i,k+4+j,k+j))
        h=len(pts)-4
        faces.append((h+3,h+2,h+1,h))
        self.surface(name,pts,faces,mat)


def pleat(g,name,x,y,z,w,h,tint,phase):
    # Each fabric strip has a top gather and opens out to the stitched hem.
    n=max(6,int(w/.027))
    pts=[];fs=[]
    for k in range(9):
        q=k/8
        for j in range(n+1):
            u=j/n
            a=phase+u*w*tau/.142+.071*cos(q*pi*2.4)+q*.123
            at_x=x+(u-.5)*w*(1-.062*q*q)
            f=sin(a)*.033+sin(a*2+.86)*.006
            pts.append((at_x,y+f*(1.12-q*.18)+.012*sin(pi*u)*sin(pi*q),
                        z+q*h+.007*sin(a+.43)*(1-q)**9))
            if k and j:
                i=len(pts)-1
                fs.append((i-n-2,i-1,i,i-n-1))
    g.surface(name,pts,fs,tint)


def hotel_window(g,rng,key,x,w,z,opening):
    b=g.b
    trim='#B0ABA1'
    tint=rng.choice(GLASS)
    # Two operable leaves sit on a transom. Leave the opened pocket empty.
    h0=z+.39;h1=z+.878;h2=z+2.222
    for t in (-1,0,1):
        b(key+' · 窗挺',x+t*(w/2-.021),5.968,z+1.299,.044,.082,1.90,trim)
    for t in (h0-.026,h1,h2+.023):
        b(key+' · 窗楣窗坎',x,5.971,t,w,.096,.051,trim)
    half=w/2-.051
    for side in (-1,1):
        cx=x+side*(w/4-.011)
        b(key+' · 窗下固定玻璃',cx,5.957,(h0+h1)/2-.011,half,.011,h1-h0-.034,tint)
        hinge=x+side*(w/2-.044)
        angle=-side*opening if side>0 else 0.
        c=cos(angle)
        s=sin(angle)
        y=6.006
        def leaf(label,r,q,d,l,depth,h,mat):
            b(key+' · '+label,hinge+r*c-q*s,y+r*s+q*c,d,l,depth,h,mat,angle)
        rz=(h2+h1)/2+.016
        wing=w/2-.065
        leaf('微开气窗' if angle else '深窗玻璃',-side*wing*.5,0,rz,wing-.034,.009,h2-h1-.082,tint)
        for k in (-1,1):
            offset=-side*wing*.5+k*(wing*.5-.01)
            leaf('气窗边框',offset,0,rz,.024,.044,h2-h1-.026,trim)
            leaf('气窗胶条',offset-k*.015,.001,rz,.005,.016,h2-h1-.046,'#474644')
            leaf('开扇上下框',-side*wing*.5,0,rz+k*(h2-h1-.046)*.5,wing,.044,.024,trim)
            g.pole(key+' · 窗扇铰链',hinge,6.034,rz+k*.467-.046,rz+k*.467+.046,.012,STAINLESS,8)
        leaf('平开窗执手',-side*(wing-.076),-.052,rz-.171,.106,.024,.018,'#837E72')
        if angle:
            a=hinge-side*wing*.802
            z1=h1+.052
            g.beam(key+' · 窗下限位撑',(a,5.972,z1),(hinge-side*wing*.586*c,y-side*wing*.586*s,z1),.017,.011,STAINLESS)
    b(key+' · 石窗台',x,6.093,z+.325,w+.04,.362,.044,SILL)
    b(key+' · 滴水条',x,6.267,z+.303,w+.04,.009,.015,'#807369')
    for side in (-1,1):
        b(key+' · 百叶边角',x+side*(w/2+.005),6.424,z+.87,.032,.092,.129,'#8A716A')
    b(key+' · 外窗防坠栏',x,6.328,z+.853,w+.058,.052,.045,'#958F86')
    b(key+' · 防坠短立柱',x,6.323,z+.592,.026,.053,.522,'#AAA399')
    b(key+' · 室内帘轨',x,5.716,z+2.245,w+.025,.061,.026,'#BBB1A3')
    if rng.random()<.9:
        ratio=rng.uniform(.09,.485)
        color=rng.choice(('#C1BAAA','#A4927C','#BAAC95','#ACB2AB','#998C7D'))
        for d in (-1,1):
            extent=ratio*w*rng.uniform(.74,1.)
            pleat(g,key+' · 室内帘',x+d*(w-extent)*.5,5.725,z+.341,extent,1.934 if ratio>.135 else 1.957,color,rng.random()*tau)


def inner_spine(g,side,key):
    b=g.b
    # Light stone facing at the join between the entrance and screened windows.
    x=side*5.648
    for y,length in [(-4.209,4.224),(3.127,6.749)]:
        b(key+' · 门庭红山墙',side*5.367,y,1.586,.248,length,3.172,WALL)
    b(key+' · 门庭红山墙',side*5.367,.082,(HEIGHT+3.17)/2,.248,12.839,HEIGHT-3.17,WALL)
    b(key+' · 靠门竖肋',x,6.123,HEIGHT/2,.642,.71,HEIGHT,WALL)
    for j in range(18):
        b(key+' · 浅石面板',x,6.49,.53+j*.678,.461,.049,.673,('#C6B6A2','#C1B6AA','#BCAD9C')[j%3])
        b(key+' · 细勾缝',x,6.5,.871+j*.678,.452,.013,.004,'#675744')
    b(key+' · 收水侧边',x-side*.33,6.235,HEIGHT/2,.04,.58,HEIGHT-.08,EDGE)
    x0=side*5.235
    g.pole(key+' · 山墙暗管',x0,6.481,.227,HEIGHT+.731,.022,'#934234')
    for i in range(8):
        g.pole(key+' · 立管扣件',x0,6.481,.786+i*1.63,.808+i*1.63,.028,STAINLESS,10)


def slats(g,key,x,w,z):
    b=g.b
    b(key+' · 百叶背腔',x,5.803,z+1.303,w,.058,1.906,'#514D46')
    for t in (-1,1):
        b(key+' · 百叶铝槽',x+t*(w-.027)/2,6.326,z+1.303,.027,.098,1.898,'#C0BDB4')
        b(key+' · 百叶封框',x,6.326,z+1.303+t*.94,w,.1,.025,'#C0BDB4')
    for j in range(22):
        h=z+.425+j*.0838
        # Rain-shedding Z profile, with an open dark seam under each bent lip.
        vs=[(x+t*(w-.054)/2,y,h+v) for t in (-1,1)for y,v in (
            (6.266,.042),(6.276,.044),(6.38,-.025),(6.38,-.041),
            (6.372,-.041),(6.372,-.029),(6.266,.033))]
        fs=[(0,1,2,3,4,5,6),(13,12,11,10,9,8,7)]
        for k in range(7):
            r=(k+1)%7
            fs.append((k,k+7,r+7,r))
        g.surface(key+' · 水平百叶',vs,fs,'#BDBEB6')


def rooms(g, side):
    """Recessed openings with deep terracotta brise-soleil, split screens and rails."""
    b=g.b
    key = '东翼' if side<0 else '西翼'
    rng = random.Random(2686+side)
    start, span, bays = 5.27, 36.76, 10
    step = span/bays
    mid = side*(start+span/2)
    end = side*(start+span)
    b(key+' · 石勒脚',mid,-.31,-1.86,span,12.32,3.72,'#655955')
    # Carry the outboard fins down to the apron. The wing base stops at
    # y=5.85, whereas the outside edge of the ribs is at y=6.482.
    b(key+' · 窗前石裙',mid-side*.08,6.19,-1.871,span+.16,.897,3.684,'#68584E')
    tile=(span+.16)/47
    for i in range(47):
        u=side*(start-.16+(i+.5)*tile)
        b(key+' · 窗前散水',u,6.205,-.029,tile-.005,.845,.046,
          ('#AD9F90','#B5A89A','#A89B8B')[(i*13+i//4)%3])
    b(key+' · 散水收口',mid-side*.08,6.574,-.0056,span+.159,.036,.008,'#776B5D')
    for y in (5.772,-6.397):
        b(key+' · 防潮线',mid,y,.131,span-.018,.182,.262,EDGE)
    joinery(g,side,key,start,span,bays)
    b(key+' · 端部封墙',end-side*.13,-.3,HEIGHT/2,.26,12.34,HEIGHT,WALL)
    inner_spine(g,side,key)
    pitch=(span-.718)/bays
    for i in range(bays+1):
        x=side*(start+i*step)
        if 0<i<bays:
            b(key+' · 隔墙',x,-4.384,(HEIGHT+LEVEL)*.5,.125,4.114,HEIGHT-LEVEL,'#BDAE9C')
            b(key+' · 上层近窗隔墙',side*(start+.718+pitch*i),2.57,(HEIGHT+LEVEL)*.5,.102,6.097,HEIGHT-LEVEL,'#BDAE9C')
        # The outer grid is continuous across the spandrel. Local reveal is 56 cm.
        fraction=.403 if not i%2 else .597
        for col in ([0,fraction] if i<bays else [0]):
            u=side*(start+.718+pitch*(i+col))
            thick=.113 if col else .135
            b(key+' · 陶红深竖肋',u,6.138,HEIGHT/2+.04,thick,.688,HEIGHT+.08,SUN)
        if i<bays:
            b(key+' · 背墙窗间墙',x+side*step*.105,-6.39,HEIGHT/2,step*.21,.22,HEIGHT,WALL)
    for k in range(4):
        z=LEVEL*k
        b(key+' · 结构楼板',mid,-.20,z+(.11 if k else -.098),span-.12,12.08,.20,'#BBAB95')
        b(key+' · 后墙窗下砖带',mid,-6.36,z+.414,span,.245,.828,WALL)
        b(key+' · 后墙过梁',mid,-6.362,z+2.929,span,.242,.482,WALL)
        for h in (.284,2.316):
            b(key+' · 陶红横肋',mid,6.13,z+h,span+.116,.696,.119,EDGE)
            b(key+' · 排水挑边',mid,6.447,z+h+.06,span+.128,.108,.018,'#B4513E')
        b(key+' · 上眉暗线',mid,5.733,z+2.746,span-.25,.20,.912,EDGE)
        b(key+' · 上眉背板',mid,5.868,z+2.744,span-.24,.043,.853,rng.choice(FROST))
        for j in range(bays):
            f=.403 if not j%2 else .597
            for pane,(a,t) in enumerate(((0,f),(f,1))):
                p=2*j+pane
                x=side*(start+.718+pitch*(j+(a+t)/2))
                w=(t-a)*pitch-.103
                # The narrow casement and the broader slatted bay alternate near the lobby.
                if p%4 in (1,2):
                    slats(g,key,x,w,z)
                    continue
                opening=rng.uniform(.215,.485) if (p+k*3+(side>0))%7 in (0,2) else 0
                hotel_window(g,rng,key,x,w,z,opening)
            x=side*(start+step*(j+.605))
            w=step*.79
            b(key+' · 背窗玻璃',x,-6.323,z+1.765,w+.019,.022,1.889,rng.choice(GLASS))
            for v in (-.493,-.169,.169,.493):
                b(key+' · 背窗银框',x+v*w,-6.379,z+1.757,.053,.089,1.89,'#D5CFC0')
            for h in (.852,2.217,2.668):
                b(key+' · 背窗横挺',x,-6.382,z+h,w,.071,.046,'#D5CFC0')
            b(key+' · 背窗石台',x,-6.498,z+.81,w+.072,.363,.057,TRIM)
            if j%3!=1:
                b(key+' · 背窗帘',x-w*.195,-6.246,z+1.733,w*.58,.021,1.83,'#978D80')
            if j%3==1:
                b(key+' · 空调承托',x,-6.723,z+.216,1.012,.57,.083,FLINT)
                b(key+' · 背墙冷凝机',x,-6.751,z+.539,.896,.38,.567,'#CDC6B5')
                g.tube(key+' · 回风口',(x,-6.94,z+.531),(x,-6.965,z+.531),.223,'#585E5B',20)
                for v in range(-3,4):
                    b(key+' · 风机护条',x,-6.972,z+.531+v*.056,.461,.016,.013,STAINLESS)
        # Thin horizontal joints on otherwise restrained end returns.
        b(key+' · 山墙分格',end,-.325,z+.236,.025,12.154,.034,EDGE)
        b(key+' · 背墙层间带',mid,-6.503,z+.062,span+.011,.046,.076,EDGE)
    for j in (1,4,7):
        x=side*(start+step*(j+.03))
        g.pole(key+' · 落水管',x,-6.601,-3.55,HEIGHT+.25,.061,'#A28071')
        for k in range(8):
            g.pole(key+' · 管箍',x,-6.601,k*1.57+.726,k*1.57+.761,.077,'#615951')
    b(key+' · 上檐带',mid,6.097,HEIGHT+.326,span+.147,.83,.955,WALL)
    b(key+' · 隔热层',mid,-.126,HEIGHT+.035,span,12.70,.185,'#716962')
    for s in (-1,1):
        b(key+' · 屋顶女儿墙',mid,s*6.393-.065,HEIGHT+.389,span,.176,.752,WALL)
        b(key+' · 压顶',mid,s*6.42-.051,HEIGHT+.801,span+.091,.302,.063,'#8A4437')
        b(key+' · 山墙封边',mid+s*(span/2-.1),-.182,HEIGHT+.397,.198,12.559,.815,WALL)
    # Off-centre rooftop service boxes retained as estimates, kept behind the roofline.
    hx=mid-side*4.8
    b(key+' · 屋面梯间',hx,-2.401,HEIGHT+1.23,4.32,4.61,2.304,WALL)
    b(key+' · 梯间出挑',hx,-2.401,HEIGHT+2.44,4.696,4.987,.152,EDGE)
    b(key+' · 钢门',hx+1,-.077,HEIGHT+1.126,1.028,.052,2.026,'#656D6D')
    for j in range(3):
        x=mid+side*(5.62+1.16*j)
        b(key+' · 屋顶机座',x,-2.112,HEIGHT+.267,.945,.863,.281,FLINT)
        b(key+' · 通风机',x,-2.112,HEIGHT+.82,.839,.733,.829,STAINLESS)
        g.pole(key+' · 风口',x,-2.112,HEIGHT+1.237,HEIGHT+1.283,.277,DARK,20)


def sign(g):
    letters=json.loads(Path(__file__).with_name('inscription.json').read_text('utf8'))
    for k,(ch,(pts,front,edges)) in enumerate(letters.items()):
        x=(1.5-k)*1.54
        n=len(pts)
        # Seen from +Y: +X is to the viewer's left. Front is CCW in screen space.
        xyz=[(x-u*1.16,y,5.79+v*1.16) for y in (10.832,10.747) for u,v in pts]
        faces=front+[[u+n for u in reversed(f)] for f in front]
        faces+=[[j,i,i+n,j+n] for i,j in edges]
        g.surface('独立字 · '+ch,xyz,faces,'#962329')
        g.b('立字钢座',x,10.698,5.175,.63,.38,.096,DARK)
        for s in (-1,1):
            g.pole('立字背撑',x+s*.126,10.718,5.204,5.94,.015,'#443D32',8)
        g.b('照字灯具',x,11.039,5.244,.321,.175,.155,'#27262B')
        g.b('照字灯上盖',x,11.036,5.327,.268,.142,.015,'#DBDDCA')


def lobby(g):
    b=g.b
    # 10.54 × 10.55 m, close to the recorded 111.24 m². A roofed canopy is extra.
    b('大堂 · 地台',0,.710,-1.871,10.54,10.55,3.688,'#87766A')
    b('大堂 · 石地',0,.704,-.014,10.526,10.539,.028,'#AF9374')
    # Fine stone inlay beyond the carpet; dark meander with one pale ceramic stem.
    for side in (-1,1):
        for length,x,y,along,n in [(4.846,side*3.036,1.415,pi*.5,25),
                                   (5.884,0,side*2.323+1.415,0,30)]:
            c0,s0=cos(along),sin(along)
            b('大堂 · 乌石嵌条',x,y,.0005,length,.184,.001,'#312922',along)
            for i in range(n):
                d=length/n
                def line(u1,v1,u2,v2):
                    u=((u1+u2)/2+i-n/2)*d
                    v=(v1+v2)*.5*d
                    b('大堂 · 米石回纹',x+u*c0-v*s0,y+v*c0+u*s0,.00145,
                      max(.012,abs(u2-u1)*d),max(.012,abs(v2-v1)*d),.0008,'#937953',along)
                last=(0,-.33)
                for tip in [(.85,-.33),(.85,.13),(.47,.13),(.47,-.07),(.628,-.07)]:
                    line(*last,*tip)
                    last=tip
                line(.16,-.163,.16,.327)
                line(.16,.327,1,.327)
    b('大堂 · 屋面',0,.704,4.425,10.542,10.56,.359,TRIM)
    b('大堂 · 隔热层',0,.693,4.656,10.301,10.342,.103,'#9D9284')
    b('大堂 · 背墙',0,-4.477,2.124,10.48,.23,4.288,TRIM)
    b('大堂 · 背棚收边',0,-4.515,4.714,10.512,.174,.547,WALL)
    for s in (-1,1):
        # Side portals remain open where the public photos show corridor openings.
        for y,length in [(-3.208,2.33),(2.8,6.34)]:
            b('大堂 · 侧墙',s*5.188,y,2.106,.141,length,4.252,TRIM)
        b('大堂 · 过梁',s*5.184,-1.208,3.259,.146,1.704,1.992,TRIM)
        b('大堂 · 石材门套',s*4.142,5.884,2.091,2.16,.383,4.202,TERRAZZO)
        for z in (.59,1.187,1.784,2.381,2.978,3.575):
            b('大堂 · 石材横缝',s*4.143,6.077,z,2.142,.006,.009,'#967F6F')
        b('大堂 · 侧玻固定扇',s*2.65,5.942,1.267,.792,.021,2.534,'#82A5A6')
        b('大堂 · 安全腰线',s*2.65,5.959,1.013,.775,.008,.063,'#208975')
        b('大堂 · 浅石门梃',s*(DOOR_WIDTH/2-.109),5.959,1.174,.218,.318,2.348,'#E1D8CB')
        b('大堂 · 推拉玻璃',s*1.927,5.757,1.166,2.062,.018,2.322,'#8FAAA7')
        b('大堂 · 门扇竖边',s*.896,5.756,1.166,.024,.036,2.326,STAINLESS)
        b('大堂 · 防撞条',s*1.927,5.775,1.012,2.04,.008,.066,'#288670')
        b('大堂 · 门扇下边',s*1.927,5.755,.048,2.08,.032,.068,STAINLESS)
        b('大堂 · 门扇导轨',s*1.017,5.783,.009,2.032,.021,.015,'#9F988F')
    b('大堂 · 石材横楣',0,5.961,2.432,DOOR_WIDTH,.316,.197,'#E1D8CB')
    b('大堂 · 门感应器',0,6.129,2.487,.14,.049,.051,DARK)
    for j in range(-2,3):
        b('大堂 · 高侧玻璃',j*1.22,5.922,3.388,1.211,.023,1.698,'#789698')
        if j!=2:
            b('大堂 · 玻璃细缝',(j+.5)*1.22,5.918,3.388,.011,.021,1.699,STAINLESS)
    # The lobby, information counter and first side passages can be inspected from within.
    b('大堂 · 接待台',0,-2.223,.509,7.668,.767,1.007,'#3D2822')
    b('大堂 · 前台石面',0,-2.222,1.046,7.819,.841,.081,TERRAZZO)
    b('大堂 · 深木背板',0,-4.254,2.044,7.403,.311,4.014,'#4B2D27')
    for i in range(8):
        x=(i-3.5)*.931
        b('大堂 · 柜面透光石',x,-1.829,.533,.819,.025,.619,'#D9B07C')
        for h in (.637,.717,.797):
            b('大堂 · 木隔条',x,-1.805,h,.828,.038,.023,'#352626')
        b('大堂 · 木竖隔条',x,-1.806,.727,.052,.041,.167,'#352626')
    for j in (-2,-1,0,1,2):
        x=j*.568
        g.tube('大堂 · 钟框',(x,-4.085,3.514),(x,-4.004,3.514),.179,'#937857',22)
        g.tube('大堂 · 钟面',(x,-4.008,3.514),(x,-3.995,3.514),.154,'#D9D5CB',22)
        g.beam('大堂 · 时针',(x,-3.989,3.514),(x+.102*sin(j),-3.989,3.514+.102*cos(j)),.013,.009,DARK)
    b('大堂 · 地毯',0,1.417,.006,5.697,4.166,.011,'#13154C')
    for s in (-1,1):
        b('大堂 · 毯边',s*2.761,1.417,.015,.065,4.102,.008,'#C0A379')
        b('大堂 · 毯边',0,1.417+s*2.037,.015,5.44,.055,.008,'#C0A379')
    g.pole('大堂 · 吊顶灯池',0,1.653,4.214,4.253,2.024,'#EAE1CF',96)
    # The circular cove is stepped plaster, with a recessed warm ring and spots.
    for i,(ri,ro,z,col) in enumerate([(1.744,1.834,4.171,'#F0E6D9'),(1.832,1.907,4.146,'#F2E6DB'),
            (1.907,2.04,4.122,'#EEE3D8'),(1.737,1.751,4.186,'#FFE1AA'),
            (1.142,1.156,4.193,'#D7CBB2'),(1.156,1.173,4.179,'#E9E3D8'),
            (.327,.343,4.192,'#E0CBAC')]):
        turned(g,'大堂 · '+('灯槽暖槽' if i==3 else '灯池线脚'),0,1.653,
               [(4.222,ri),(z,ri),(z,ro),(4.222,ro)],col,112,ring=True)
    for i in range(12):
        a=i*tau/12
        x=1.432*sin(a)
        y=1.653+1.432*cos(a)
        g.pole('大堂 · 小嵌灯环',x,y,4.191,4.215,.061,'#AA9781',16)
        g.pole('大堂 · 小嵌筒灯',x,y,4.189,4.192,.049,'#FFE2AB',16)
    chandelier(g)
    carpet(g)
    reception(g)
    for x in (-3,3):
        for y in (-.15,2.85,5.276):
            g.pole('大堂 · 筒灯',x,y,4.221,4.253,.084,'#FFE2AB')


def canopy(g):
    b=g.b
    for s in (-1,1):
        x=s*4.172
        b('门廊 · 柱墩',x,8.361,.164,1.368,4.664,.334,'#BB9B81')
        for y in (6.795,10.024):
            g.pole('门廊 · 花岗岩圆柱',x,y,.289,3.798,.4,'#713F34',36)
            g.pole('门廊 · 柱脚',x,y,.312,.424,.428,'#87604D',36)
            g.pole('门廊 · 不锈钢柱帽',x,y,3.749,4.214,.411,'#B7AA99',36)
            for k in range(1,5):
                g.pole('门廊 · 干挂接缝',x,y,.361+k*.683,.371+k*.683,.403,'#533931',36)
        b('门廊 · 纵梁',x,8.344,4.325,.927,4.82,.438,'#D7C7B4')
        b('门廊 · 高窗上缘',s*4.724,8.318,4.633,.087,4.883,.475,'#A5A296')
    b('门廊 · 底板',0,10.187,4.277,10.827,1.484,.286,'#D0C7B7')
    b('门廊 · 门楣',0,6.096,4.472,10.461,.471,.669,TERRAZZO)
    for j in range(-3,4):
        x=j*1.755
        b('雨棚 · 铝梁',x,8.679,4.894,.111,5.517,.246,'#989991')
        b('雨棚 · 封口',x,11.448,4.894,.118,.043,.26,'#C1C5BC')
        if j<3:
            b('雨棚 · 夹胶玻璃',x+.8775,8.625,5.037,1.744,5.212,.029,'#94B1AD')
            for y in (6.32,8.762,10.958):
                b('雨棚 · 横档',x+.8775,y,4.961,1.639,.065,.116,'#A0A096')
    b('门廊 · 电子屏外框',0,10.938,4.511,10.824,.317,.84,'#AAA9A2')
    b('门廊 · 电子屏待机',0,11.104,4.515,10.706,.025,.731,'#251F22')
    for k in range(-8,9):
        b('门廊 · 屏幕拼缝',k*.62,11.12,4.515,.009,.009,.692,'#18191A')
    for x in (-1.643,0,1.643):
        g.pole('雨棚 · 灯筒',x,9.77,3.98,4.146,.103,DARK,16)
        g.pole('雨棚 · 灯芯',x,9.77,3.972,3.983,.082,'#FFDCAB',16)
    sign(g)
    lettering(g)


def canopy_joints(g):
    """Seat the actual six glass bays. Keep the two outside half-widths equal."""
    for j in range(-3,4):
        x=1.755*j
        edge=(1 if j>0 else -1) if abs(j)==3 else 0
        g.b('雨棚 · 玻璃承垫',x-.0305*edge,8.625,5.01975,
            .05 if edge else .08,5.212,.0055,'#272623')
        # The outer sheets terminate on the last beam. There is no glass beyond it.
        g.b('雨棚 · 边缝硅酮',x+.0005*edge,8.625,5.0355,
            .010 if edge else .011,5.212,.026,'#596164')
        for dx in (-.04,.04):
            for dz in (-.10,.10):
                z=4.894+dz
                g.tube('雨棚 · 不锈钢垫圈',(x+dx,11.4695,z),(x+dx,11.471,z),.010,'#92989C',12)
                g.tube('雨棚 · 不锈钢螺钉',(x+dx,11.471,z),(x+dx,11.4745,z),.0055,'#C6C9CD',6)
        if j<3:
            centre=x+.8775
            g.b('雨棚 · 前缘封胶',centre,11.233,5.037,1.742,.004,.027,'#596164')
            g.b('雨棚 · 铝梁滴水条',centre,11.2365,5.03275,1.744,.003,.0315,'#A2A7AC')


def stairs(g):
    b=g.b
    # Six metres from the lobby threshold to the first step.
    b('前场 · 台基',0,8.975,-1.882,10.236,6.,3.652,'#655E57')
    b('前场 · 石板灰缝',0,8.975,-.054,10.221,6.,.042,'#8A817B')
    for i in range(12):
        for j in range(8):
            b('前场 · 铺地石',(i-5.5)*.852,5.975+(j+.5)*.75,-.021,.847,.745,.041,('#CBC2B9','#C3BAAE','#C7BCAF')[(i*j+2*j+i)%3])
    for s in (-1,1):
        b('前场 · 侧廊路面',s*18.31,7.866,-.12,26.38,2.489,.207,'#A39B8D')
        b('前场 · 侧廊挡土',s*18.31,7.856,-2.01,26.354,2.458,3.81,'#8A7A6E')
        b('前场 · 平缘石',s*18.31,9.131,-.073,26.377,.157,.202,FLINT)
    b('前场 · 短毯',0,6.731,.0044,3.742,1.231,.011,'#76281F')
    for first,n,y in [(0,8,STAIR_HEAD),(8,9,LOWER_FLIGHT)]:
        for j in range(n):
            k=first+j+1
            z=-k*RISE
            a=y+j*TREAD
            b('上下两跑 · 踏步',0,a+TREAD/2,(z-3.652)/2,6.923,TREAD,z+3.652,'#7D7773')
            # Visibly staggered joints on the rising edge as well as on the treads.
            # The bearing concrete below remains independent from the thin stone finish.
            marks=[-3.461]+[u+(k%2)*.484 for u in (-2.625,-1.606,-.637,.393,1.524,2.539)]+[3.461]
            for j0,(lo,hi) in enumerate(zip(marks,marks[1:])):
                center=(hi+lo)*.5
                shade=('#9A9894','#A39F99','#999491','#A2A098')[(k*5+j0*7)%4]
                b('上下两跑 · 石踏面',center,a+TREAD/2+.007,z+.021,hi-lo-.0045,TREAD+.01,.043,shade)
                for v in (TREAD-.041,TREAD-.022):
                    b('上下两跑 · 防滑槽',center,a+v,z+.04235,hi-lo-.011,.006,.0016,'#756F6D')
            seams=[-3.46]+[r*.848+(.436 if k%2==1 else -.179) for r in range(-3,4)]+[3.46]
            for r,(lo,hi) in enumerate(zip(seams,seams[1:])):
                b('上下两跑 · 立石板',(hi+lo)*.5,a+TREAD+.003,z-.047,hi-lo-.004,.014,.096,
                  ('#938B83','#938E87','#8D8985')[(r+k)%3])
                b('上下两跑 · 立缝压边',(hi+lo)*.5,a+TREAD+.009,z-.005,hi-lo-.006,.008,.004,'#77716A')
    for i in range(6):
        for j in (0,1):
            b('上下两跑 · 歇台面层',(i-2.5)*1.153,LANDING+.359+j*.691,-8*RISE+.0416,1.147,.685,.0032,
              ('#A4A09A','#A19C98','#A4A09D')[(i*2+j)%3])
    for s in (-1,1):
        x=s*3.824
        ys=[STAIR_HEAD-.57,STAIR_HEAD,LANDING,LOWER_FLIGHT,STAIR_FOOT,STAIR_FOOT+.381]
        zs=[.448,.448,.448-8*RISE,.448-8*RISE,.448-17*RISE,.448-17*RISE]
        g.ridge('两段扶墙 · 斜墙身',x,.751,ys,zs,-3.921,'#877F79')
        for i in range(len(ys)-1):
            p,q=ys[i:i+2]
            z0,z1=zs[i:i+2]
            count=max(1,round((q-p)/.886))
            for j in range(count):
                lo=j/count
                hi=(j+1)/count
                a=(x,p+(q-p)*lo+.002,z0+(z1-z0)*lo+.054)
                c=(x,p+(q-p)*hi-.002,z0+(z1-z0)*hi+.054)
                g.beam('两段扶墙 · 灰石压顶',a,c,.807,.117,'#AAA5A2')
        b('前场 · 落地挡墙',s*7.761,STAIR_FOOT+.036,-2.956,7.128,.357,2.027,'#655952')
        b('前场 · 落地墙压顶',s*7.759,STAIR_FOOT+.063,-1.901,7.142,.434,.085,'#897E72')
    z=-8*RISE
    b('上下两跑 · 歇脚平台',0,LANDING+.7,(z-3.671)/2,6.92,1.4,z+3.671,'#817F7A')
    b('上下两跑 · 平台压石',0,LANDING+.701,z+.02,6.92,1.393,.041,'#A39E9B')
    street_apron(g)
    # R74.4 terrain drops toward the west end of Poyang Road. Embed
    # the lawn's free edges below the bed, retaining the centre by the steps.
    for s in (-1,1):
        xsections=(4.18,5.129,6.62,9.22,11.5,15.77,22,29.4,32.8)
        ys=(6.59,9.04,10.5,STAIR_HEAD,LANDING,LOWER_FLIGHT,STAIR_FOOT-.125,19.5,20.55)
        # Bed samples at x=4.18, 15.77, 32.8, in world metres.
        earth=([(6.49,6.49,6.49),(6.62,6.63,6.61),(6.69,6.72,6.68),
                (6.76,6.81,6.77),(6.85,6.95,6.93),(6.86,7.01,7.02),
                (6.85,7.10,7.20),(6.84,7.13,7.25),(6.83,7.16,7.30)] if s<0 else
               [(6.49,6.48,6.48),(6.58,6.48,6.24),(6.63,6.48,6.07),
                (6.67,6.45,5.87),(6.68,6.33,5.45),(6.64,6.20,5.19),
                (6.51,5.91,4.65),(6.47,5.81,4.61),(6.42,5.70,4.57)])
        vs=[];fs=[]
        for j,(y,(inner,mid,outer)) in enumerate(zip(ys,earth)):
            h=(-.135,-.079,-.094,-.15,-.896,-1.021,-2.046,-2.8,-3.3)[j]
            for i,x in enumerate(xsections):
                # Keep bearing faces embedded in the adjacent granite, under surface.
                bed=(inner+(mid-inner)*(x-4.18)/11.59 if x<=15.77 else
                     mid+(outer-mid)*(x-15.77)/17.03)
                base=bed-PAD_Z-FLOOR-.16
                fall=min(1,max(0,(x-5.40)/(22 if j<4 else 10)))
                if y<9.1:fall=max(fall-.75,0.)
                if x>32 or j>6:fall=1
                z=h+(base-h)*fall
                if j==6 and x<11.5:z=h
                if i==0 and j<4:z-=.04
                vs.append((x*s,y,z))
                if i and j:
                    v=len(vs)-1;q=v-len(xsections)
                    for face in [(q-1,q,v),(q-1,v,v-1)]:
                        fs.append(face if s==1 else tuple(reversed(face)))
        g.surface('院前 · 起坡草地',vs,fs,'#627240')
        # A retaining return closes the narrow gap beside the stone terrace.
        b('前场 · 侧挡缘',s*5.036,10.56,-.84,.131,2.831,1.626,'#807667')


def street_apron(g):
    # Sampled on R74.4 verge.npz at local Y=20.80. A level first
    # section beneath the last tread twists onto the crossfall of the walk.
    xs=(-4.2,-2.1,0.,2.1,4.2)
    lip=(6.960,6.870,6.770,6.661,6.544)
    top=-17*RISE+.042
    pts=[]; faces=[]
    for j,(y,t) in enumerate(((STAIR_FOOT-.02,0.),(STAIR_FOOT+.20,0.),
                              (19.9,.5),(VERGE_Y,1.))):
        for i,(x,z) in enumerate(zip(xs,lip)):
            pts.append((x,y,top+(z+.005-PAD_Z-FLOOR-top)*t))
            if i and j:
                k=len(pts)-1
                faces.extend(((k-6,k-5,k),(k-6,k,k-1)))
    # Closed sides below the verge, split at the same grades as the top.
    ring=[0,1,2,3,4,9,14,19,18,17,16,15,10,5]
    base=len(pts)
    pts.extend((pts[i][0],pts[i][1],-3.7) for i in ring)
    centre=len(pts)
    pts.append((0.,19.8,-3.7))
    for i,k in enumerate(ring):
        j=(i+1)%len(ring)
        faces.extend(((k,base+i,base+j,ring[j]),(centre,base+j,base+i)))
    g.surface('前场 · 道路衔接',pts,faces,'#827B71')


def frond(g, origin, direction, scale, rng):
    """Bowed palm frond. The leaflets have a raised midrib and sag at the tip."""
    x,y,z=origin
    dx,dy=cos(direction),sin(direction)
    length=scale*rng.uniform(.84,1.13)
    tip=rng.uniform(-.84,1.85)
    arch=rng.uniform(.86,1.39)
    def at(t):
        return (x+dx*t*length,y+dy*t*length,z+tip*t+arch*4*t*(1-t))
    tones=('#435C2E','#304B28','#546834','#486733','#364A22')
    tint=rng.choice(tones)
    for j in range(6):
        g.tube('庭棕 · 叶轴',at(j/6),at((j+1)/6),.024*(1-.12*j),'#635F31',5)
    points=[];faces=[]
    for k in range(19):
        t=.106+k*.045
        for s in (-1,1):
            a=at(t+rng.uniform(-.009,.009))
            reach=length*(.07+.11*sin(t*pi))*rng.uniform(.88,1.13)
            wide=.056*(1-.41*t)
            j=len(points)
            for frac in (0,.43,1):
                f=reach*frac
                mid=[a[0]+f*(.62*dx-s*dy),a[1]+f*(.62*dy+s*dx),a[2]+.111*frac-(.25+.39*t)*frac**2]
                w=wide*(1-.968*frac)
                points.extend([(mid[0]-dx*w,mid[1]-dy*w,mid[2]-.45*w),tuple(mid),(mid[0]+dx*w,mid[1]+dy*w,mid[2]-.45*w)])
            for u in (0,1,3,4):
                q=j+u
                for face in ((q,q+1,q+4),(q,q+4,q+3)):
                    faces.append(face if s==1 else tuple(reversed(face)))
    g.surface('庭棕 · 复叶',points,faces,tint)


def garden(g):
    rng=random.Random(58189)
    for s in (-1,1):
        for i,(x,y,h) in enumerate(((6.67,11.7,8.5),(12.15,11.52,9.6))):
            x=s*x+rng.uniform(-.32,.32)
            y+=rng.uniform(-.22,.22)
            h+=rng.uniform(-.45,1.1)
            lean=rng.uniform(-.32,.32)
            def at(t):
                return (x+lean*t*t,y-.24*t,h*t)
            g.pole('庭棕 · 入土干',x,y,-3.25,.06,.202,'#77746A')
            for j in range(20):
                t=j/20
                g.tube('庭棕 · 干节',at(t),at(t+.05),.197-.052*t,('#D9D5C1' if j<2 else '#706653' if j<16 else '#69703F'),12)
                if 1<j<16:
                    g.tube('庭棕 · 叶痕',at(t),at(t+.0027),.207-.052*t,'#564F43')
            for k in range(13):
                frond(g,at(.951+k*.004),k*2.398+.27*i+s,3.46-.101*k,rng)
        # Triple globe lights, on either side of the stair.
        x=s*6.12
        g.pole('三球灯 · 灯杆',x,14.68,-1.55,2.61,.051,'#DCD8C2')
        for j in (-1,0,1):
            u=x+.305*j
            z=2.73 if not j else 2.24+.226*j
            if j:
                prev=(x,14.68,z-.467)
                for ii in range(1,10):
                    a=ii*pi/18
                    now=(x+.305*j*sin(a),14.68,z-.467+.288*(1-cos(a)))
                    g.tube('三球灯 · 弯支臂',prev,now,.027,'#CFCBAD',10)
                    prev=now
            g.pole('三球灯 · 瓷座',u,14.68,z-.191,z-.125,.068,'#C7C5B5',14)
            angles=[pi*(k/14-.5) for k in range(15)]
            turned(g,'三球灯 · 乳白球罩',u,14.68,[(z+.152*sin(a),max(.003,.152*cos(a)))for a in angles],'#F1ECD7',24)
        for j in range(4):
            x=s*(3.65+j*.406)
            y=10.979+.186*rng.random()
            g.pole('门下 · 陶盆',x,y,-.04,.286,.156,'#945341',16)
            g.pole('门下 · 盆边',x,y,.252,.31,.175,'#AE654A',16)
            g.pole('门下 · 陶盆内土',x,y,.302,.317,.142,'earth')


def turned(g,label,x,y,profile,paint,n=20,ring=False):
    vs=[]; fs=[]
    for z,r in profile:
        vs.extend((x+r*cos(i*tau/n),y+r*sin(i*tau/n),z)for i in range(n))
    for j in range(len(profile)-1):
        for i in range(n):
            a=j*n+i;c=j*n+(i+1)%n
            fs.append((a,c,c+n,a+n))
    if ring:
        base=len(vs)-n
        fs.extend((base+i,base+(i+1)%n,(i+1)%n,i)for i in range(n))
    else:
        fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    g.surface(label,vs,fs,paint)


def lettering(g):
    # Default copy on a separately switchable LED field. The photo depicts a
    # particular event, so no names, anniversaries or dates are copied onto the board.
    info=json.loads(Path(__file__).with_name('led.json').read_text('utf8'))
    size=.0163
    pitch=size*36
    for j,ch in enumerate(info['message']):
        vs=[];fs=[]
        for k,row in enumerate(info['matrix'][ch]):
            for i in range(32):
                if not (row>>i)&1: continue
                x=((len(info['message'])-1)*.5-j)*pitch-(i-15.5)*size
                z=4.517+(k-15.5)*size
                q=len(vs)
                for h in range(6):
                    vs.append((x-.0075*cos(h*tau/6),11.128,z+.0075*sin(h*tau/6)))
                fs.append(tuple(range(q,q+6)))
        g.surface('门楣点阵 · '+ch,vs,fs,'#EC331E')
    for s in (-1,1):
        g.b('雨棚 · 侧向铜皮',s*5.406,10.975,4.514,.038,.392,.852,'#74675B')
        for i in range(7):
            x=s*(.349+.765*i)
            g.b('雨棚 · 不锈钢包边',x,11.115,4.948,.759,.067,.043,STAINLESS)
            g.b('雨棚 · 板缝下口',x,11.114,4.073,.76,.071,.041,STAINLESS)
            for sign in (-1,1):
                g.tube('雨棚 · 圆头螺钉',(x+sign*.309,11.147,4.947),(x+sign*.309,11.156,4.947),.006,'#45433A',7)
        for x in (.88,2.644,4.387):
            for y in (6.527,8.637,10.867):
                for sign in (-1,1):
                    u=s*(x+sign*.778)
                    g.pole('雨棚 · 点支承压板',u,y,5.035,5.077,.038,STAINLESS,12)
                    g.pole('雨棚 · 点支承钉',u,y,5.072,5.095,.0185,FLINT,6)
        for y in (6.794,10.024):
            for j in range(10):
                a=tau*j/10+.237
                x=s*4.172+.4007*cos(a)
                v=y+.4007*sin(a)
                g.b('圆柱 · 竖缝',x,v,2.014,.0027,.0032,3.33,'#493734',a)
    for j in range(3):
        for s in (-1,1):
            u=s*(.891+j*1.736)
            for y in (7.36,9.896):
                g.b('雨棚 · 横向压缝',u,y,5.051,1.677,.012,.014,'#737471')


def chandelier(g):
    """Two brass crowns with recurved arms, wax-coloured lamps and faceted drops."""
    gold='#C09B5C'
    x0,y0=0,1.653
    turned(g,'灯池 · 细铜收口',0,y0,[(4.084,1.875),(4.091,1.941),(4.11,1.947),(4.129,1.938)],gold,72)
    turned(g,'吊灯 · 中央铜盅',0,y0,[(2.606,.023),(2.685,.083),(2.738,.095),(2.787,.182),
                        (2.824,.218),(2.86,.214),(2.869,.096),(2.891,.058),
                        (3.098,.085),(3.156,.171),(3.211,.179),(3.25,.08),(3.777,.058),(3.84,.083)],gold,28)
    g.pole('吊灯 · 顶盘',0,y0,4.056,4.14,.131,gold,24)
    for k in range(7):
        z=3.786+.041*k
        g.pole('吊灯 · 吊索节',0,y0,z,z+.018,.047,gold,14)
    def pendant(x,y,z,length):
        g.pole('吊灯 · 铜链',x,y,z-length*.412,z,.0029,gold,5)
        for i in range(4):
            h=z-i*.10*length
            g.pole('吊灯 · 珠链',x,y,h-.013,h+.003,.0106,'#F2D9B8',7)
        turned(g,'吊灯 · 水晶坠',x,y,[(z-length,.002),(z-length*.788,.0275),(z-length*.693,.023),(z-length*.401,.006)],'#C9BAAC',7)
    for j,(n,r,h)in enumerate([(12,.612,2.865),(8,.368,3.235)]):
        for i in range(n):
            a=tau*(i+.5*j)/n
            def point(u,v):
                return (r*u*cos(a),y0+r*u*sin(a),h+v)
            last=point(0,.156)
            for k in range(1,12):
                t=k/11
                now=point((1.157*t-.157*t**5),.156-.25*sin(pi*t)+.071*sin(2*pi*t))
                g.tube('吊灯 · 弯铜臂',last,now,.0119,gold,7)
                last=now
            x,y,z=last
            turned(g,'吊灯 · 蜡台',x,y,[(z-.014,.025),(z+.008,.068),(z+.023,.069),(z+.027,.029),
                                      (z+.118,.022)],gold,12)
            turned(g,'吊灯 · 烛光',x,y,[(z+.117,.012),(z+.144,.026),(z+.19,.021),(z+.24,.004)],'#FFE5AE',10)
            for q in (.56,.87):
                x1,y1,z1=point(q,.028 if q>.72 else -.066)
                pendant(x1,y1,z1,.169+.042*(i%3))
            prev=point(1.,.02)
            for k in range(1,10):
                t=k/9
                theta=a+t*tau/n
                p=(r*cos(theta),y0+r*sin(theta),h+.021-.156*4*t*(1-t))
                g.tube('吊灯 · 弧链',prev,p,.0023,gold,5)
                g.pole('吊灯 · 珠链',p[0],p[1],p[2]-.009,p[2]+.011,.0112,'#F2D9B8',6)
                prev=p
    pendant(0,y0,2.631,.264)


def carpet(g):
    # Curled acanthus from the two opposite photographic views of the carpet.
    # Each ribbon has its own seam; adjacent repeats fit inside the dark border.
    rng=random.Random(1615)
    for j in range(7):
        for i in range(10):
            x=(i-4.5)*.526
            y=1.417+(j-3)*.537
            phi=rng.uniform(-.016,.016)
            for tier,tint in enumerate(('#A47641','#E5BD77','#FFE5B9')):
                vs=[];fs=[]
                def ribbon(points,r,layer,vein=False):
                    a,b,c,d=points
                    n=11 if r>.008 else 7
                    for m in range(n+1):
                        t=m/n
                        u=1-t
                        qx,qy=(u**3*a[h]+3*t*u*u*b[h]+3*t*t*u*c[h]+t**3*d[h]for h in (0,1))
                        dx,dy=(u*u*(b[h]-a[h])+2*t*u*(c[h]-b[h])+t*t*(d[h]-c[h])for h in (0,1))
                        w=r*(.074+sin(t*pi)**.69*(1.22 if not vein else .78))/max(.0001,hypot(dx,dy))
                        if not vein:w*=1+.175*cos(t*6*pi)
                        v=len(vs)
                        for k in (-1,1):
                            a1,b1=qx+k*dy*w,qy-k*dx*w
                            vs.append((x+co*a1-si*b1,y+si*a1+co*b1,.01185+.00031*tier+.000032*layer))
                        if m:fs.append((v-2,v-1,v+1,v))
                for direction in range(4):
                    angle=direction*pi/2+phi
                    si,co=sin(angle),cos(angle)
                    if tier==0:
                        ribbon([(.007,.006),(.074,.084),(.142,.073),(.239,.222)],.0145,direction)
                        ribbon([(.025,.052),(.016,.143),(.047,.237),(.134,.221)],.01,4+direction)
                        ribbon([(.086,.057),(.13,.003),(.221,.067),(.195,.113)],.012,4+direction)
                    elif tier==1:
                        ribbon([(.007,.006),(.057,.095),(.111,.052),(.236,.22)],.007,direction,True)
                        for l in range(4):
                            u=.055+l*.031
                            v=.055+l*.022
                            r=.070-l*.003
                            ribbon([(u,v),(u-.018,v+.051),(u+.033,v+r),(u+.009,v+r+.031)],.014,l)
                            ribbon([(u,v),(u+.059,v-.006),(u+r-.003,v+.02),(u+r+.017,v-.003)],.013,l+4)
                        ribbon([(.024,.085),(.031,.222),(.072,.259),(.126,.216)],.011,8)
                        ribbon([(.126,.216),(.17,.169),(.066,.152),(.093,.209)],.012,9)
                        ribbon([(.102,.074),(.184,-.021),(.226,.116),(.171,.111)],.009,10)
                    else:
                        ribbon([(.022,.015),(.078,.091),(.135,.048),(.218,.19)],.0055,direction,True)
                        ribbon([(.078,.081),(.092,.133),(.122,.131),(.122,.164)],.0065,direction+4)
                        ribbon([(.036,.116),(.035,.202),(.082,.24),(.125,.211)],.0055,5)
                        ribbon([(.129,.067),(.187,.021),(.214,.086),(.195,.095)],.004,6)
                        ribbon([(.151,.129),(.205,.122),(.198,.107),(.228,.127)],.007,7)
                g.surface('大堂 · 毯面卷叶'+str(tier+1),vs,fs,tint)
    for s in (-1,1):
        for i in range(82):
            g.b('大堂 · 毯边回纹',(i-40.5)*.0653,1.417+s*1.921,.0129,.054,.01,.0013,'#B69963',.7 if i%2 else -.7)
        for i in range(59):
            g.b('大堂 · 毯边回纹',s*2.653,1.417+(i-29)*.0651,.0128,.056,.012,.0011,'#B69963',.847 if i%2 else -.847)


def reception(g):
    b=g.b
    gold='#BB9D5B'
    ebony='#322527'
    # Recessed ceiling and air return grilles. The chandelier is below the central cove.
    for s in (-1,1):
        b('大堂 · 暗槽边',s*3.404,1.193,4.114,.175,8.649,.235,'#DBCFBE')
        b('大堂 · 暖槽',s*3.32,1.136,4.169,.056,8.308,.017,'#FFE1AA')
        b('大堂 · 走廊吊板',s*4.296,.823,4.031,1.659,9.954,.217,'#EBE0CF')
        for y in (-2.604,1.538,4.212):
            b('大堂 · 风口黑腔',s*4.289,y,3.916,.37,1.16,.025,DARK)
            for k in range(19):
                b('大堂 · 吊顶回风百叶',s*4.288,y+(k-9)*.058,3.896,.38,.029,.031,'#D3C7B7')
        for i in range(5):
            y=-2.661+i*1.766
            g.pole('大堂 · 筒灯',s*3.763,y,3.887,3.929,.072,'#FFE2AB',16)
        for y in (-2.081,-.326):
            b('大堂 · 通道包边',s*5.069,y,1.116,.116,.135,2.286,ebony)
        b('大堂 · 通道压头',s*5.078,-1.187,2.24,.144,1.846,.132,ebony)
        # Reveals carry onto the side wall; avoids a lit dead end in the opening.
        b('大堂 · 门边金属牌',s*5.091,-.068,1.737,.048,.31,.178,gold)
        for y in (-3.305,1.018,2.162,3.306,4.45,5.597):
            for z in (.61,1.207,1.804):
                b('大堂 · 挂石分缝',s*5.112,y,z,.009,1.129,.005,'#AD9481')
        # Two steel stanchions and anti-slip mat stop short of the door track.
        b('大堂 · 侧幕墙收口',s*3.048,5.941,2.123,.029,.048,4.229,STAINLESS)
        b('大堂 · 自动门胶条',s*.908,5.735,1.173,.013,.009,2.203,'#231F1D')
        for k in range(3):
            b('大堂 · 红外光栅',s*2.026,5.896,.249+.35*k,.017,.044,.039,DARK)
        b('大堂 · 钢包柱',s*3.924,-4.059,2.003,.455,.576,4.003,ebony)
        b('大堂 · 柜台边墩',s*3.739,-2.22,.55,.427,.871,1.093,'#CDAF8E')
        b('大堂 · 柜脚铜线',s*3.733,-1.787,.086,.445,.019,.044,gold)
        for i in range(2):
            b('大堂 · 台面收口',s*3.731,-2.22,1.101+i*.047,.485,.918,.049,TERRAZZO)
    b('大堂 · 金边乌木檐',0,-3.728,3.936,8.204,1.20,.524,ebony)
    b('大堂 · 金线',0,-3.121,3.778,8.152,.013,.022,gold)
    b('大堂 · 钟面衬板',0,-4.081,3.463,7.32,.061,.531,'#C9AF8F')
    for x in (-2.233,-.87,.87,2.233):
        g.pole('大堂 · 筒灯',x,-3.506,3.651,3.684,.072,'#FFE2AB')
    for j in range(-2,3):
        x=j*.568
        for k in range(12):
            a=k*pi/6
            g.beam('大堂 · 钟刻度',(x+.119*sin(a),-3.99,3.514+.119*cos(a)),
                    (x+.137*sin(a),-3.99,3.514+.137*cos(a)),.006,.003,ebony)
        g.beam('大堂 · 分针',(x,-3.983,3.514),(x+.113,-3.983,3.548),.006,.005,DARK)
        g.tube('大堂 · 铜芯',(x,-3.983,3.514),(x,-3.968,3.514),.012,gold,9)
    desk_art(g)
    waiting(g)
    orchid(g,-3.748,-2.22,619)
    orchid(g,3.748,-2.22,513)
    for j,x in enumerate((-1.966,.618,2.016)):
        y=-2.244
        b('接待 · 电脑底座',x,y,1.099,.243,.217,.026,ebony)
        b('接待 · 显示器支架',x,y,1.217,.043,.054,.216,DARK)
        b('接待 · 显示器',x,y,1.333,.484,.051,.296,'#262728',(-1+j)*.069)
        b('接待 · 屏框后盖',x,y+.028,1.312,.367,.031,.211,'#414041',(-1+j)*.069)
        b('接待 · 桌面键盘',x,y-.247,1.101,.407,.127,.022,DARK)
        for i in range(7):
            b('接待 · 透气槽',x+(i-3)*.013,y+.045,1.37,.008,.004,.057,'#131418')
        g.tube('接待 · 电源线',(x+.067,y+.036,1.237),(x+.103,y+.116,1.084),.0051,DARK,6)
    for i in range(8):
        x=(i-3.5)*.931
        b('接待 · 台面细金线',x,-1.796,.953,.917,.011,.017,gold)


def lock_details(g,x,y,n):
    """The same escutcheon projects towards the aisle from both door faces."""
    def sleeve(name,dx,z,a,b,radius,colour):
        g.tube('内廊 · '+name,(x+dx,y+n*a,z),(x+dx,y+n*b,z),radius,colour,12)
    for part,a,b,r,c in [('金属压圈',.0265,.0345,.0225,'#7D858A'),
                         ('金属颈座',.0345,.046,.0155,'#B9BEC2'),
                         ('金属轴套',.046,.052,.0185,'#A7ADB1')]:
        sleeve(part,-.347,1.01,a,b,r,c)
    g.b('内廊 · 读卡片',x-.347,y+n*.0278,1.125,.052,.0026,.038,'#101820')
    sleeve('门镜金属压环',0,1.53,0,.0035,.016,'#7B8286')
    sleeve('门镜金属短筒',0,1.53,.0035,.0075,.013,'#AFB5B9')
    sleeve('门镜暗色镜片',0,1.53,.0075,.008,.009,'#07111A')


def joinery(g,side,key,start,span,bays):
    """Cross section through the two real door openings in the entrance photographs.
    Corridor width, returns and room doors beyond the threshold remain estimates."""
    b=g.b
    mid=side*(start+span/2)
    upper=HEIGHT-LEVEL
    b(key+' · 内廊上层分隔',mid,-.42,LEVEL+upper/2,span-.12,2.83,upper,WALL)
    b(key+' · 门廊侧墙上部',side*(start+.107),-.282,LEVEL+upper/2,.214,12.352,upper,WALL)
    def divide(x,w,d,k,front=None):
        b(k+' · 前间墙',x if front is None else front,2.709,1.586,w,5.813,3.168,d)
        b(k+' · 后间墙',x,-4.313,1.585,w,4.254,3.168,d)
        b(k+' · 跨廊过梁',x,-1.208,2.851,w,1.955,.637,d)
    divide(side*(start+.107),.214,TRIM,key+' · 门庭')
    for i in range(1,bays):
        divide(side*(start+i*(span/bays)),.125,'#BDAE9C',key+' · 房间',side*(start+.718+i*((span-.718)/bays)))
    b(key+' · 通道上皮',mid,-1.206,2.61,span-.127,2.043,.126,'#E8D9BE')
    b(key+' · 通道地面',mid,-1.206,.006,span-.008,2.049,.016,'#B4A18B')
    for j in range(bays):
        x=side*(start+span/bays*(j+.5))
        for sign in (-1,1):
            y=-1.208+.923*sign
            b(key+' · 楼道墙',x,y,1.308,span/bays-.01,.105,2.597,'#D7CBB7')
            b(key+' · 通廊踢脚',x,y-sign*.064,.098,span/bays-.013,.028,.166,'#45322A')
            threshold=x-.457*side
            b(key+' · 内廊木门',threshold,y-sign*.076,1.096,.962,.046,2.16,'#633D2A')
            for k in (-1,1):
                b(key+' · 木门竖边',threshold+k*.494,y-sign*.103,1.113,.059,.089,2.19,'#492F24')
            b(key+' · 木门上框',threshold,y-sign*.101,2.186,1.058,.089,.089,'#492F24')
            b(key+' · 门锁面板',threshold-.347,y-sign*.102,1.024,.076,.047,.271,STAINLESS)
            b(key+' · 门锁执手',threshold-.297,y-sign*.167,1.01,.159,.032,.033,STAINLESS)
            lock_details(g,threshold,y-sign*.099,-sign)
            b(key+' · 内廊石线',x+.91,y-sign*.058,1.336,.024,.009,2.41,'#AC9D8B')
        g.pole(key+' · 通廊筒灯',x,-1.208,2.505,2.551,.087,'#FFE2AB')
    for i in range(46):
        x=side*(start+(i+.5)*span/46)
        b(key+' · 通廊铺地缝',x,-1.208,.0147,.005,1.738,.002,'#94836E')
    b(key+' · 门口跨石',side*5.199,-1.192,.011,.384,1.672,.024,'#897461')


def desk_art(g):
    import gzip
    data=json.loads(gzip.decompress(Path(__file__).with_name('brass.json.gz').read_bytes()))
    rng=random.Random(111)
    # 28 dark boards, gilded letters. Right-to-left as viewed from the main door.
    # Original calligraphy is represented by separately cut, open-licensed glyphs.
    def glyph(name,ch,x,y,z,w,col,angle=0,squash=1):
        pts,faces=data['shapes'][ch]
        c,s=cos(angle),sin(angle)
        g.surface(name,[(x-u*w*c,y-u*w*s,z+v*w*squash) for u,v in pts],faces,col)
    for j,line in enumerate(data['columns']):
        x=(j-13.5)*.2515
        g.b('大堂 · 竖向乌木板',x,-4.069,1.947,.243,.047,2.437,
            ('#291E19','#231C1B','#28211F','#2C211C')[(j*5+3)%4])
        g.b('大堂 · 线脚',x-.117,-4.043,1.972,.005,.006,2.331,'#513C29')
        z=3.021
        for k,ch in enumerate(line):
            w=rng.uniform(.152,.19)
            glyph('大堂 · 兰亭金字 %02d'%(j+1),ch,x+rng.uniform(-.009,.009),-4.0437,z,w,
                  '#D7AA50',squash=rng.uniform(1.,1.08))
            z-=rng.uniform(.169,.182)
    for x,txt in ((-2.324,'收银'),(2.299,'接待')):
        for v in (-.155,.155):
            g.pole('接待 · 席位铜柱',x+v,-1.929,1.084,1.248,.009,'#AD884D',12)
        g.b('接待 · 席位卡座',x,-1.914,1.095,.363,.105,.014,'#9F773E')
        g.b('接待 · 黑底铭牌',x,-1.917,1.184,.289,.013,.113,'#30241D')
        for i,ch in enumerate(txt):
            glyph('接待 · 柜面铜字',ch,x+(.5-i)*.09,-1.908,1.187,.076,'#E6C07D')
    for s,chars in ((1,'B'),(-1,'C A')):
        g.b('大堂 · 侧廊铜牌',s*5.071,-1.141,2.389,.046,.546,.194,'#B58A44')
        for i,ch in enumerate(chars):
            if ch==' ':continue
            # Facing the middle aisle; S=+1 is to the left when entering.
            y=-1.149-s*(i-len(chars)/2)*.108
            x=s*5.046
            def stroke(a,c):
                g.beam('大堂 · 侧廊座号',(x,y-a[0]*s,2.39+a[1]),(x,y-c[0]*s,2.39+c[1]),.009,.005,DARK)
            if ch=='A':
                stroke((-.034,-.051),(0,.051))
                stroke((0,.051),(.034,-.051))
                stroke((-.018,-.009),(.019,-.009))
            elif ch=='B':
                stroke((-.028,-.052),(-.028,.052))
                for dz in (-.026,.026):
                    for j in range(8):
                        a0=j*pi/8-pi*.5
                        a1=a0+pi/8
                        stroke((-.028+.058*cos(a0),dz+.026*sin(a0)),(-.028+.058*cos(a1),dz+.026*sin(a1)))
            else:
                for j in range(10):
                    a0=.71+(tau-1.42)*j/10;a1=a0+(tau-1.42)/10
                    stroke((.033*cos(a0),.051*sin(a0)),(.033*cos(a1),.051*sin(a1)))
        glyph('大堂 · 侧廊铜字','座',s*5.045,-1.149-s*len(chars)*.054,2.39,.117,DARK,pi*.5*s)
    # In the reverse angle the frame runs from right to left over the settee.
    g.b('候客 · 画框',-5.099,2.898,2.375,.079,1.922,.927,'#472D22')
    g.b('候客 · 宣纸',-5.049,2.898,2.375,.024,1.821,.837,'#DCC69D')
    for i,ch in enumerate('大展鴻圖'):
        glyph('候客 · 四字横幅',ch,-5.034,2.898-(i-1.5)*.391,2.393,.364,'#40312A',-pi*.5)
    g.b('候客 · 落款朱印',-5.033,2.09,2.222,.004,.082,.096,'#963D2A')


def tea_joinery(g):
    """East waiting nook. Use the actual leg centres, offset from the top."""
    def wood(name,x,y,z,w,d,h,col='#66351F'):
        g.b('候客 · 木茶几'+name,-3.598+x,2.866+y,z,w,d,h,col)
    xs,ys=(-.246,.248),(-.571,.559)
    # The feet rest on the bare stone at z=0, outside the carpet and inlay.
    for x in xs:
        for y in ys:
            wood('脚垫',x,y,.00425,.073,.083,.0085,'#3A1F12')
    x0,x1=xs[0]+.0345,xs[1]-.0345
    y0,y1=ys[0]+.0395,ys[1]-.0395
    for i,x in zip((-1,1),xs):
        wood('低枨',x,-.006,.072,.030,y1-y0,.034,'#5A2F1B')
        wood('牙板',x+i*.0255,-.006,.2995,.018,y1-y0,.038)
        for j,y in ((1,y0),(-1,y1)):
            wood('角牙',x+i*.0255,y+j*.0225,.2655,.014,.045,.030,'#5A2F1B')
    for j,y in zip((-1,1),ys):
        wood('低枨',.001,y,.072,x1-x0,.034,.034,'#5A2F1B')
        wood('牙板',.001,y+j*.0305,.2995,x1-x0,.018,.038)
    for i in (-1,1):
        wood('收边',i*.317,0,.4445,.006,1.327,.020,'#7A4528')
        wood('收边',0,i*.6605,.4445,.628,.006,.020,'#7A4528')


def waiting(g):
    b=g.b
    timber='#66351F'
    lighter='#845036'
    for i in range(47):
        b('候客 · 细木格栅',-5.075,2.864+(i-23)*.051,.831,.047,.037,1.599,timber)
    b('候客 · 木压顶',-5.045,2.865,1.648,.079,2.469,.058,lighter)
    def chair(x,y,t,width,depth):
        c,s=cos(t),sin(t)
        def part(key,u,v,z,w,d,h,col):
            b('候客 · '+key,x+c*u-s*v,y+s*u+c*v,z,w,d,h,col,t)
        for i in (-1,1):
            for j in (-1,1):
                part('木扶椅脚',i*(width*.5-.061),j*(depth*.5-.069),.235,.081,.087,.468,timber)
                part('着地垫脚',i*(width*.5-.061),j*(depth*.5-.069),.032,.093,.097,.049,lighter)
            part('扶手',i*(width*.5-.038),0,.68,.108,depth,.07,timber)
            for j in range(6):
                part('扶手立片',i*(width*.5-.038),-.267+.104*j,.533,.04,.029,.235,lighter)
        part('座板',0,0,.376,width,depth,.115,timber)
        part('底垫',0,.036,.454,width-.17,depth-.136,.076,'#A86C35')
        part('靠背',0,-depth/2+.023,.729,width-.024,.085,.682,timber)
        part('搭脑',0,-depth/2+.006,1.098,width+.06,.11,.086,lighter)
        for i in (-1,1):
            part('嵌芯板',i*width*.208,-depth/2+.076,.792,width*.377,.048,.451,lighter)
    chair(-4.646,2.858,-pi/2,1.91,.747)
    chair(-4.066,4.403,pi,.729,.697)
    chair(-4.098,1.324,0,.735,.692)
    b('候客 · 茶桌面',-3.598,2.866,.416,.628,1.315,.079,lighter)
    b('候客 · 茶桌边条',-3.598,2.866,.373,.612,1.277,.109,timber)
    for i in (-1,1):
        for j in (-1,1):
            b('候客 · 茶桌腿',-3.597+i*.247,2.86+j*.565,.173,.069,.079,.329,timber)
    tea_joinery(g)
    b('候客 · 木茶盘',-3.544,2.841,.468,.319,.451,.025,'#392015')
    for x in (-.152,.152):
        b('候客 · 木盘围边',-3.544+x,2.841,.487,.015,.451,.013,'#53291A')
    for y in (-.218,.218):
        b('候客 · 木盘围边',-3.544,2.841+y,.487,.289,.015,.013,'#53291A')
    for i in range(15):
        b('候客 · 木盘沥条',-3.544,2.841+(i-7)*.026,.483,.279,.022,.005,'#61351E')
    # The foot ring bridges two adjacent tea tray slats. The mouth rolls
    # back into the interior instead of capping the cup at the brim.
    for i,(dx,dy) in enumerate(((.004,-.121),(-.036,-.007),(.011,.108))):
        turned(g,'候客 · 青瓷杯',-3.544+dx,2.841+dy,
               [(.4855,.017),(.486,.018),(.4895,.018),(.4905,.017),
                (.4925,.019),(.495,.022),(.500,.026),(.507,.0295),
                (.516,.032),(.526,.033),(.533,.034),(.536,.0355),
                (.537,.0353),(.5375,.0345),(.537,.0333),(.533,.0318),
                (.526,.0306),(.516,.0295),(.507,.0265),(.502,.0235),
                (.499,.020),(.497,.015),(.496,.011)],
               ('#ABC2B5','#B8C9BD','#B2C5B9')[i],48)


def orchid(g,x,y,seed):
    rng=random.Random(seed)
    turned(g,'接待 · 瓷瓶',x,y,[(1.142,.125),(1.163,.155),(1.179,.147),(1.38,.199),
                                (1.401,.22),(1.431,.22),(1.445,.181)],'#A37B49',24)
    g.pole('接待 · 兰盆泥',x,y,1.442,1.452,.177,'earth',20)
    for k in range(22):
        a=k*2.399
        u=cos(a);v=sin(a)
        dz=rng.uniform(.063,.225);r=rng.uniform(.126,.307)
        pts=[];faces=[]
        for i in range(8):
            t=i/7
            q=len(pts)
            w=.042*(.024+sin(pi*t))
            z=1.438+t*dz+.135*sin(t*pi)
            for s in (-1,0,1):
                pts.append((x+u*r*t+v*w*s,y+v*r*t-u*w*s,z+(.008 if s==0 else 0)))
            if i:
                faces.extend([(q-3,q-2,q+1,q),(q-2,q-1,q+2,q+1)])
        g.surface('接待 · 兰叶',pts,faces,rng.choice(('#19381A','#366632','#405C21')))
    for j in range(8):
        a=2.399*j
        h=rng.uniform(.419,.701)
        arm=rng.uniform(.13,.29)
        prev=(x,y,1.413)
        for k in range(1,13):
            t=k/12.
            at=(x+arm*t**3*cos(a),y+arm*t**3*sin(a),1.411+h*(1.35*t-.43*t**5))
            g.tube('接待 · 花梗',prev,at,.0031,'#53542D',5)
            prev=at
            if k<8:continue
            xx,yy,z=at
            radius=rng.uniform(.031,.057)
            for p in range(5):
                u,v=cos(p*tau/5+.38),sin(p*tau/5+.38)
                h1=(u*cos(a),u*sin(a),v)
                h2=(-v*cos(a),-v*sin(a),u)
                pts=[];faces=[]
                for i in range(5):
                    f=i*.25
                    q=len(pts)
                    for s in (-1,0,1):
                        w=(.03+sin(f*pi)**.55)*.58*s
                        pts.append((xx+radius*(h1[0]*f+h2[0]*w)-sin(a)*.019*f*f,
                                yy+radius*(h1[1]*f+h2[1]*w)+cos(a)*.019*f*f,z+radius*(h1[2]*f+h2[2]*w)-.009*s*s))
                    if i:faces.extend([(q-3,q-2,q+1,q),(q-2,q-1,q+2,q+1)])
                g.surface('接待 · 兰瓣',pts,faces,rng.choice(('#B72F7A','#DC5BA7','#D3509A','#F39CC9')))
            g.pole('接待 · 兰蕊',xx,yy,z-.007,z+.007,.009,'#E7B149',5)


def build(m):
    m.site('center-zhuyuan','竹园宾馆 · 接待厅和南排客房',ANCHOR,pad='986109451')
    g=Local(m)
    for side in (-1,1):
        rooms(g,side)
    lobby(g)
    canopy(g)
    canopy_joints(g)
    stairs(g)
    garden(g)
