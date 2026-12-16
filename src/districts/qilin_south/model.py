# SPDX-License-Identifier: MIT
"""启林南 33、34 幢。仅在替换对应的通用网格后装配，见 evidence.md。"""

import math
import json
from pathlib import Path


GRADES=json.loads(Path(__file__).with_name('grades.json').read_text(encoding='utf-8'))


# 米。来自本项目的五山局部坐标，依次为西南、东南、西北角。
B33 = ((891.085, 146.079), (984.115, 146.079), (891.085, 158.472))
B34 = ((876.401, 190.700), (924.549, 190.867), (876.370, 202.052))
# 迎新资料与照片共同支持两幢首层上方各有八层。层高是估计值。
UPPER = tuple(3.42 + k * 3.04 for k in range(8))
ROOF = 3.42 + 8 * 3.04

WALL = '#a5b4c5'
PALE = '#d1d8dd'
SKY = '#bdc9d5'
BAND = '#889cb1'
SLAB = '#ced1cd'
EDGE = '#eeeae0'
GRAY = '#707e89'
SILL = '#afbfca'
WATER = '#6c90ae'
SHADOW = '#465261'
DEEP = '#36424b'
RAIL = '#c3ccd2'
PLINTH = '#716e6b'
BRICK = '#995e53'
FAN = '#556169'
INVERTER = '#d5d5cc'


class Local:
    """立面坐标 x 沿南墙向东，y 向楼内，z 高于地坪。"""

    def __init__(self, m, corners):
        self.m = m
        sw, se, nw = corners
        self.x, self.y = sw
        self.length, self.depth = math.dist(sw, se), math.dist(sw, nw)
        self.yaw = math.atan2(se[1] - sw[1], se[0] - sw[0])
        self.c, self.s = math.cos(self.yaw), math.sin(self.yaw)

    def pt(self, x, y, z):
        return self.x + x * self.c - y * self.s, self.y + x * self.s + y * self.c, z

    def box(self, name, x, y, z, width, depth, height, color):
        self.m.box(name, self.pt(x, y, z), (width, depth, height), color, yaw=self.yaw)

    def beam(self, name, a, b, width, depth, color):
        self.m.beam(name, self.pt(*a), self.pt(*b), width, depth, color)

    def tube(self, name, a, b, r, color, n=8):
        self.m.cylinder(name, self.pt(*a), self.pt(*b), r, color, sides=n)


# 截取 R74.4 原地形的两个米制小窗，不修改全校网格。这张表保存在同一模块目录。
def grade(f,x,y):
    u,v,_=f.pt(x,y,0)
    data=GRADES['34' if f.length<50 else '33']
    x0,y0=data['origin']
    u=(u-x0)*.5
    v=(v-y0)*.5
    i,j=math.floor(u),math.floor(v)
    h=data['relative01mm']
    if i<0 or j<0 or j+1>=len(h) or i+1>=len(h[0]):
        raise IndexError(('坡脚网格范围外',x,y))
    a,b=u-i,v-j
    sw,se=h[j][i],h[j][i+1]
    nw,ne=h[j+1][i],h[j+1][i+1]
    return ((1-a)*sw+(a-b)*se+b*ne if a>b else (1-b)*sw+(b-a)*nw+a*ne)*.0001


def cut_slab(f,name,quad,top,depth,material):
    """在局部平面上留出实厚石板，四角沿地形采样，斜面分成两三角。"""
    upper=[(x,y,top(x,y)) for x,y in quad]
    lower=[(x,y,z-depth) for x,y,z in upper]
    points=[f.pt(*p) for p in lower+upper]
    f.m.mesh(name,points,[(2,1,0),(3,2,0),(4,5,6),(4,6,7),
                (0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],material)


def patch(f,name,x0,x1,y0,y1,top,depth,material):
    cut_slab(f,name,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],top,depth,material)


def slab_grid(f,name,p0,p1,p2,p3,nu,nv,profile,palette,seed=0):
    """带细缝与下卧层的顺坡铺装。轮廓按航拍识别，分格为构造推定。"""
    def xy(u,v):
        return tuple((1-u)*(1-v)*a+u*(1-v)*b+u*v*c+(1-u)*v*d
                     for a,b,c,d in zip(p0,p1,p2,p3))
    def bed(x,y):return profile(x,y)-.015
    for i in range(nu):
        for j in range(nv):
            def corners(gap):
                return [xy((i+u)/nu,(j+v)/nv)for u,v in (
                    (gap,gap),(1-gap,gap),(1-gap,1-gap),(gap,1-gap))]
            cut_slab(f,name+'灰缝及垫层',corners(0),bed,.144,'#807c73')
            color=palette[(i*47+11*j+j*i*37+seed+(i+j*j)%7)%len(palette)]
            cut_slab(f,name,corners(.0042),profile,.021,color)


def stonefield(f,name,x0,x1,y0,y1,nx,ny,profile,palette,seed=0):
    slab_grid(f,name,(x0,y0),(x1,y0),(x1,y1),(x0,y1),nx,ny,profile,palette,seed)


def band(f,name,a,b,width,top,block,color):
    x0,y0=a;x1,y1=b
    dist=math.hypot(x1-x0,y1-y0)
    n=math.ceil(dist/block)
    dx,dy=(x1-x0)/dist,(y1-y0)/dist
    def pt(d,s):return x0+d*dx-s*width*dy,y0+d*dy+s*width*dx
    for i in range(n):
        l=dist*i/n+.0018
        r=dist*(i+1)/n-.0018
        cut_slab(f,name,[pt(l,-.5),pt(r,-.5),pt(r,.5),pt(l,.5)],top,.128,color)


def drain(f,x0,x1,y,h):
    """沟盖在前缘檐槽下。短向格片落在两侧钢边与中肋。"""
    length=x1-x0
    count=math.ceil(length/.534)
    for i in range(count):
        a=x0+length*i/count+.002
        b=x0+length*(i+1)/count-.002
        patch(f,'排沟暗槽',a+.001,b-.001,y-.091,y+.091,lambda x,v:h(x,v)+.003,.109,'#434546')
        for dy in (-.113,.113):
            patch(f,'滴水沟石边',a,b,y+dy-.023,y+dy+.023,lambda x,v:h(x,v)+.020,.125,'#9e9c95')
        for dy in (-.087,.087):
            patch(f,'雨箅承座',a+.003,b-.003,y+dy-.005,y+dy+.005,lambda x,v:h(x,v)+.017,.028,'#777974')
        for j in range(9):
            u=a+(b-a)*(j+.5)/9
            patch(f,'雨箅格片',u-.013,u+.013,y-.089,y+.089,lambda x,v:h(x,v)+.019,.022,'#7b7d74')


SLATE=('#a9a9a1','#b6b2a9','#b4b0a6','#aca89f','#b3aca0','#b1ada6')
BUFF=('#b9ae99','#b2ac9c','#beb5a3','#b5ac98','#b2a895','#b6af9f')
PAVERS=('#a39b8d','#a29c92','#a79e91','#a59f93','#a29a8c','#aaa599')


def apronheight(f,x,y):
    return grade(f,x,y)+.042


def yard34(f):
    """247 号照片能辨出的棚前浅色带、平行缓坡路和向南弯折的小径。"""
    walk_lamp(f)
    def h(x,y):return apronheight(f,x,y)
    def edge(x,y):return h(x,y)+.021
    def soil(x,y):return grade(f,x,y)+.017
    def well(x,y):return grade(f,x,y)+.024
    # 棚下坡地，门前仅对齐旧三步级。支撑与落水弯管抬到各自面层。
    stonefield(f,'棚前浅色混凝土',6.63,30.63,-5.56,-4.403,30,2,h,BUFF)
    stonefield(f,'棚下石板',6.63,30.63,-4.131,-2.176,40,3,h,SLATE)
    drain(f,6.63,30.63,-4.267,well)
    stonefield(f,'棚下东段石板',21.843,30.63,-2.175,-.027,15,4,h,SLATE,3)
    stonefield(f,'棚下西端镶边',6.63,6.849,-2.175,-.027,1,4,h,SLATE)
    # 从铺地进入中间绿带，石边与土缘止于支路两端。
    for a,b in ((6.63,22.68),(25.03,30.63)):
        band(f,'棚前芝麻灰道牙',(a,-5.624),(b,-5.624),.127,edge,.744,'#968f86')
        band(f,'棚前泥土收边',(a,-5.759),(b,-5.759),.14,soil,.532,'#75604a')
    stonefield(f,'棚前接路',22.68,25.03,-8.196,-5.56,4,4,h,BUFF,9)
    for x in (22.619,25.091):
        band(f,'支路石边',(x,-8.196),(x,-5.687),.119,edge,.729,'#9d9483')
    # 图中慢行路在树下消失，仅做可见段，止于绿带。
    stonefield(f,'院内慢行路',7.064,26.421,-10.878,-8.196,17,3,h,PAVERS,4)
    for a,b in ((7.064,22.68),(25.03,26.421)):
        band(f,'绿带临路矮牙',(a,-8.133),(b,-8.133),.123,edge,.859,'#a19889')
        band(f,'慢行路土缘',(a,-8.013),(b,-8.013),.114,soil,.581,'#766855')
    for a,b in ((7.064,20.03),(23.222,26.421)):
        band(f,'慢行路南缘',(a,-10.939),(b,-10.939),.119,edge,.859,'#a79b87')
    # 向南斜接的缓弯支路，弯折在两侧带状石边上连续。
    south=[(16.353,-15.137),(18.651,-15.137),(21.287,-13.112),
           (23.087,-10.878),(20.297,-10.878),(18.684,-12.632)]
    slab_grid(f,'树下斜路',south[0],south[1],south[2],south[5],3,4,h,PAVERS,5)
    slab_grid(f,'树下斜路',south[5],south[2],south[3],south[4],3,4,h,PAVERS,5)
    for i,j in ((1,2),(2,3),(4,5),(5,0)):
        a,b=south[i],south[j]
        u,v=b[0]-a[0],b[1]-a[1]
        d=.054/math.hypot(u,v)
        band(f,'树下斜路镶边',(a[0]+v*d,a[1]-u*d),(b[0]+v*d,b[1]-u*d),.101,edge,.762,'#a49b8e')


def yard33(f):
    """横廊雨棚与西翼墙脚。树后不延展无依据的路。"""
    def h(x,y):
        return max(grade(f,x,y)+.036,.111-.14*(19.036-x))
    def rim(x,y):return h(x,y)+.017
    def soil(x,y):return grade(f,x,y)+.019
    stonefield(f,'西棚顺坡硬地',14.512,19.035,-10.898,-.721,8,17,h,SLATE)
    stonefield(f,'横廊墙脚收边',14.512,19.035,-.719,-.033,8,1,h,SLATE)
    band(f,'西棚护坡牙',(14.453,-10.898),(14.453,-.721),.114,rim,.728,'#918f86')
    band(f,'西棚土壤界',(14.327,-10.898),(14.327,-.721),.137,soil,.564,'#75624f')
    band(f,'西棚末端石边',(14.398,-10.956),(19.035,-10.956),.11,rim,.786,'#97948a')
    # 铺装高度在北端移交外廊墙脚。只保留山墙内侧窄散水。
    def skirt(x,y):return grade(f,x,y)+.042
    stonefield(f,'廊外散水',.324,14.511,-.824,-.032,23,2,skirt,SLATE)
    band(f,'散水挡边',(.324,-.876),(14.397,-.876),.10,skirt,.689,'#959187')
    band(f,'散水土边',(.324,-.978),(14.261,-.978),.099,soil,.574,'#685949')
    for y in (-.81,-4.12,-7.43,-10.74):
        x=17.2
        finish=h(x,y)
        f.box('廊棚柱脚水泥台',x,y,finish-.076,.319,.317,.249,'#999590')
        f.box('廊棚柱脚法兰',x,y,finish+.063,.248,.244,.031,'#858787')
        for dx in (-.101,.101):
            for dy in (-.096,.096):
                f.tube('廊棚柱脚紧固件',(x+dx,y+dy,finish+.077),
                       (x+dx,y+dy,finish+.105),.014,'#a8a89e',6)


def walk_lamp(f):
    """247 图绿带南侧的细杆、折臂和浅色小灯头。外形按投影拟合。"""
    x,y=13.605,-11.298
    z=grade(f,x,y)
    f.box('慢行灯座',x,y,z-.101,.383,.374,.377,'#95958a')
    f.box('灯杆锚板',x,y,z+.106,.257,.253,.035,'#878a84')
    for a in (-.101,.101):
        for b in (-.099,.099):
            f.tube('灯杆锚栓',(x+a,y+b,z+.123),(x+a,y+b,z+.16),.013,'#7f817d',6)
    f.tube('灯杆圆套',(x,y,z+.121),(x,y,z+.306),.094,'#a3aaab',16)
    for h in (.245,.311):
        f.tube('灯杆基环',(x,y,z+h),(x,y,z+h+.022),.099,'#a1a9ab',16)
    n=16
    points=[f.pt(x+r*math.cos(math.tau*j/n),y+r*math.sin(math.tau*j/n),z+h)
            for h,r in ((.289,.078),(5.535,.044))for j in range(n)]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,n+(i+1)%n,n+i)for i in range(n))
    f.m.mesh('慢行灯杆',points,faces,'#b0b7b7')
    f.box('灯杆检修口',x,y-.069,z+.71,.073,.017,.276,'#838c8b')
    for h in (.583,.839):
        f.tube('灯杆螺丝',(x,y-.078,z+h),(x,y-.081,z+h),.005,'#c5c7bc',8)
    # 以小圆角分段连接折臂和灯头，杆端向北悬于步道上方。
    path=((0,5.522),(.011,5.58),(.036,5.634),(.119,5.701),
          (.859,6.078),(.924,6.103),(.995,6.109))
    for (a,h0),(b,h1) in zip(path,path[1:]):
        f.tube('支路灯臂',(x,y+a,z+h0-.005),(x,y+b,z+h1+.005),.043,'#a7afb1',14)
    f.tube('灯臂收口',(x,y+.939,z+6.109),(x,y+1.091,z+6.109),.05,'#9ba6a3',16)
    for name,dy,dz,a,b,c,col in (
            ('灯头外壳',1.297,6.112,.273,.533,.099,'#bac3c1'),
            ('灯头下包边',1.297,6.062,.258,.516,.027,'#717c7d'),
            ('支路灯罩',1.323,6.042,.218,.395,.026,'#e9e5d2')):
        rim=min(a*.266,.051)
        poly=[(x+u*(a*.5-rim*(1-math.cos(t))),y+dy+v*(b*.5-rim*(1-math.sin(t))))
              for u,v,d in ((1,1,1),(-1,1,-1),(-1,-1,1),(1,-1,-1))
              for t in ((0,.5236,1.047,math.pi*.5)if d>0 else(math.pi*.5,1.047,.5236,0))]
        pts=[f.pt(xx,yy,z+dz+q*c*.5)for q in (-1,1)for xx,yy in poly]
        faces=[tuple(reversed(range(16))),tuple(range(16,32))]
        faces.extend((i,(i+1)%16,16+(i+1)%16,16+i)for i in range(16))
        f.m.mesh(name,pts,faces,col)


def structure(f, recess):
    """南侧留出实体阳台/外廊。背面不推演开间和窗列。"""
    b = f.box
    w, d = f.length, f.depth
    b('深灰勒脚', w / 2, d / 2, -.49, w + .05, d + .05, 1.30, PLINTH)
    first=3.247 if w<50 else recess
    b('首层承重体',w/2,(d+first)/2,1.69,w-.003,d-first,3.10,BRICK)
    recess=5.365 if w>50 else 5.074
    # 近窗可见的一张床位后收口，内表面用灰泥，不延续室外砖缝。
    width=18.531 if w>50 else 40.69
    center=10.204 if w>50 else w/2
    for z in UPPER:
        b('室内浅灰泥收口',center,recess-.012,z+1.423,width,.024,2.862,'#c3c1b5')
        b('内墙深色踢脚',center,recess-.029,z+.059,width-.001,.012,.119,'#71675c')
    b('浅蓝灰墙身', w / 2, (d + recess) / 2, (ROOF + 3.24) / 2,
      w, d - recess, ROOF - 3.24, WALL)
    b('压顶挑板', w / 2, d / 2, ROOF - .105, w + .26, d + .26, .25, SLAB)
    # 屋顶为敞口框架，底侧防水翻边与上层长檐之间能透光。
    for y in (.10, d - .10):
        b('女儿墙脚', w / 2, y, ROOF + .335, w + .06, .23, .65, SKY)
        b('长檐', w / 2, y, ROOF + 2.16, w + .88, .81, .21, EDGE)
        b('檐口滴水边', w / 2, y, ROOF + 2.02, w + .58, .54, .10, GRAY)
        n = round(w / 3.48)
        for j in range(1, n):
            b('架空短柱', w * j / n, y, ROOF + 1.35, .17, .17, 1.48, PALE)
    for x in (.12, w - .12):
        b('架空端梁', x, d / 2, ROOF + 2.155, .89, d - .91, .19, EDGE)
        b('屋顶端栏', x, d / 2, ROOF + .35, .24, d - .38, .655, SKY)
        for y in (.14, d / 2, d - .14):
            b('端部短柱', x, y, ROOF + 1.34, .19, .19, 1.50, PALE)
    # 航拍能见到两列斜板、横向检修带与间歇出现的银色罐体。
    nr = 2
    step = 4.41 if w < 55 else 4.83
    n_groups = int((w - 1.25) // step)
    for j in range(nr):
        y0 = .48 if not j else d - 4.37
        y1 = y0 + 3.92
        for y, z in ((y0 + .1, ROOF + 1.66), (y1 - .1, ROOF + 2.17)):
            b('集热架通梁', w / 2, y, z, w - .82, .115, .15, GRAY)
            for k in range(n_groups + 1):
                x = .87 + k * (w - 1.74) / n_groups
                b('集热架脚', x, y, (z + ROOF) / 2, .115, .12, z - ROOF, RAIL)
        for i in range(n_groups):
            pitch = (w - 1.26) / n_groups
            x = .63 + pitch * (i + .5)
            lo, hi = ROOF + 1.76, ROOF + 2.30
            f.beam('屋顶斜集热板', (x, y0, lo), (x, y1, hi), pitch - .10,
                   .10, ('#637181', '#687787', '#75808d')[(i + j) % 3])
            for u in (-.484, -.16, .16):
                xx = x + pitch * u
                f.beam('集热板压条', (xx, y0, lo + .053), (xx, y1, hi + .053),
                       .042, .041, RAIL)
    mid = d / 2
    b('屋面水管', w / 2, mid - .83, ROOF + .41, w - 1.08, .145, .14, GRAY)
    nt = 3 if w < 55 else 6
    for i in range(nt):
        x = (i + .52) * w / nt
        b('罐座', x, mid, ROOF + .26, 1.57, 1.66, .53, GRAY)
        f.tube('银色罐身', (x, mid, ROOF + .50), (x, mid, ROOF + 2.70), .78, SLAB, 12)
        for dz in (.64, 1.67, 2.63):
            f.tube('罐体箍带', (x, mid, ROOF + dz), (x, mid, ROOF + dz + .085), .798, RAIL, 12)


def glazed(f,x0,x1,y,z0,z1,seed,k='推拉玻璃',move=True):
    """双层槽口、密封胶条、内外两轨。只在槽内移动活动扇。"""
    b=f.box
    cx,cz=(x0+x1)/2,(z0+z1)/2
    w,h=x1-x0,z1-z0
    rim=.035 if h>.48 else .025
    for s in (-1,1):
        b('窗洞铝合金侧框',cx+s*(w-rim)/2,y,cz,rim,.114,h,'#d7dcd9')
        b('窗洞铝合金横框',cx,y,cz+s*(h-rim)/2,w-2*rim,.115,rim,RAIL)
        b('铝轨胶条',cx,y-.047,cz+s*(h*.5-rim),w-2*rim-.004,.012,.008,'#434f54')
    if not move:
        b(k,cx,y+.006,cz,w-2*rim,.007,h-2*rim,'#adc0bf')
        return
    tw=w*.5-rim+.015
    th=h-2*rim-.006
    for i in (0,1):
        # 内扇按照片中的推拉差异留缝。滑到右侧时保留 43 毫米把手。
        gap=(0.,.36,0.,.211,.077,.266,.022,0.,.545,.739,0.,.133,.623)[seed%13]
        u=x0+rim+tw*.5+min(gap*tw,tw-.071) if i==0 else x1-rim-tw*.5
        v=y+.022 if i==0 else y-.023
        for sign in (-1,1):
            b('推扇铝侧框',u+sign*(tw/2-.013),v,cz,.026,.032,th,'#a9b4b6')
            b('推扇铝横框',u,v,cz+sign*(th/2-.012),tw-.052,.031,.024,'#adb8b9')
        b(k,u,v+.002,cz,tw-.052,.006,th-.048,'#bfcfd0')
        b('推窗执手',u+(.5-i)*(tw-.023),v-.023,cz-.07,.017,.013,.104,'#515e60')


def opening33(f,door,z,seed):
    b=f.box
    for s in (-1,1):
        b('宿舍门套',door+s*.505,2.151,z+1.084,.071,.216,2.168,'#9babb2')
        b('门套止口',door+s*.475,2.117,z+1.064,.022,.038,2.123,'#748182')
    b('门套铝横框',door,2.151,z+2.156,1.086,.217,.053,RAIL)
    b('门下石坎',door,2.151,z+.009,.936,.238,.014,GRAY)
    glazed(f,door-.541,door+.541,2.137,z+2.182,z+2.534,seed,'高侧玻璃',False)
    for k in (-1,0,1):
        b('高窗护条',door+k*.239,2.076,z+2.353,.017,.018,.299,GRAY)
    wx=door+1.207
    glazed(f,wx-.579,wx+.579,2.146,z+1.444,z+2.534,seed,'推拉玻璃')
    b('外廊窗台压石',wx,2.091,z+1.417,1.239,.309,.054,PALE)
    b('外廊窗下滴水边',wx,1.947,z+1.388,1.189,.015,.013,GRAY)
    # 爆闪反光来自小面积金属件，铰链由精装层沿门轴附着。
    b('门廊铝槽',door-.688,1.998,z+2.334,.045,.101,1.024,RAIL)
    b('门侧线盒',door-.688,1.981,z+1.714,.202,.108,.231,'#d3d9d6')
    b('线盒翻边',door-.688,1.921,z+1.726,.173,.02,.173,'#a5b0b2')
    for i in range(3):
        b('线盒进风槽',door-.688,1.909,z+1.69+i*.029,.099,.009,.009,'#4e5659')


def volume33(f):
    b=f.box
    for k,z in enumerate(UPPER):
        b('西段室内楼板',10.202,3.709,z-.094,20.42,3.328,.188,'#c7c7bd')
        for j in range(6):
            u=.964+j*3.696
            b('西段分隔墙',u,3.806,z+1.428,.137,3.158,2.871,'#c5cac4')
            b('西段墙脚',u+.072,3.821,z+.061,.021,3.137,.12,PLINTH)
        x0=.0
        for j in range(5):
            x=2.812+j*3.696
            left=x-.541;right=x+1.786
            for start,end,z0,z1 in ((x0,left,0,2.856),(x+.541,x+.628,0,2.856),
                                    (x+.628,right,0,1.39),(left,x+.541,2.534,2.856),
                                    (x+.628,right,2.534,2.856)):
                b('西段外廊墙',(start+end)/2,2.15,z+(z0+z1)/2,end-start,.204,z1-z0,SKY)
                if z0==0:
                    b('外廊踢脚',(start+end)/2,2.034,z+.068,end-start-.004,.029,.133,PLINTH)
            x0=right
            opening33(f,x,z,(j*47+k*53)%17)
        b('西段外廊墙',(20.377+x0)/2,2.15,z+1.426,20.377-x0,.204,2.852,SKY)
        for side in (-1,1):
            b('走廊侧收边',10.514,.998+side*.845,z+.003,20.338,.082,.009,'#9b9c92')
        for i in range(34):
            b('外廊石缝',.532+.598*i,1.021,z+.0005,.004,1.615,.0026,'#878a81')
        for u in (.717,1.315):
            b('廊道分缝',10.533,u,z+.0009,20.197,.004,.0025,'#8e948f')
        for i in range(5):
            x=1.589+3.704*i
            b('廊灯灯座',x,.952,z+2.806,.723,.153,.051,'#909b9c')
            b('廊灯罩',x,.956,z+2.774,.659,.106,.024,'#e9ebe5')
    b('西山内墙',.485,3.800,(ROOF+3.235)/2,.974,3.099,ROOF-3.239,WALL)
    b('外廊东段素墙',(f.length+20.377)/2,3.711,(ROOF+3.247)/2,
      f.length-20.377,3.307,ROOF-3.255,WALL)


def opening34(f,x,z,i,k):
    b=f.box
    left=x-.981
    right=x+.957
    # 进深保留到室内首个床位后，不用单一深色封板。
    for u in (left-.027,x-.022):
        b('阳台门铝框',u,1.719,z+1.113,.061,.187,2.226,'#d6dcd7')
    b('铝门套横框',x-.502,1.721,z+2.226,1.014,.188,.052,'#c4d0d0')
    b('阳台门下石坎',x-.504,1.723,z+.009,.934,.221,.012,GRAY)
    glazed(f,left-.057,x+.008,1.722,z+2.252,z+2.561,0,'高侧玻璃',False)
    b('阳台下窗墙',x+.483,1.73,z+.412,.942,.188,.824,'#d7dad1')
    b('阳台窗台压石',x+.476,1.617,z+.851,.992,.437,.054,PALE)
    b('阳台中窗铝梃',x+.469,1.727,z+2.204,.942,.116,.026,RAIL)
    seed=47*k+39*i+13*i*k+7*i
    glazed(f,x+.012,x+.954,1.724,z+.878,z+2.191,seed)
    glazed(f,x+.012,x+.954,1.724,z+2.217,z+2.561,0,'高侧玻璃',False)
    b('阳台门头墙',x-.039,1.73,z+2.711,1.994,.191,.30,'#c8d0cd')
    for s in (-1,1):
        u=x+(-1.297 if s<0 else 1.258)
        b('背墙侧肢',u,1.73,z+1.427,.517 if s<0 else .606,.188,2.854,SKY)
    # 34 的阳台内侧有通长晾杆和悬挂衣物，杆端入横托。
    for s in (-1,1):
        u=x+s*.863
        b('晾杆托片',u,.646,z+2.823,.122,.079,.032,'#939ea1')
        f.tube('晾杆吊管',(u,.646,z+2.345),(u,.646,z+2.83),.011,'#a0aaaa',10)
        f.tube('晾杆钢套',(u,.646,z+2.321),(u,.646,z+2.373),.019,'#647377',10)
    f.tube('铝合金晾杆',(x-.973,.646,z+2.347),(x+.973,.646,z+2.347),.017,'#a5b2b2',12)
    b('阳台照明底座',x,1.246,z+2.802,.248,.136,.048,'#acb7b7')
    b('防潮灯罩',x,1.245,z+2.767,.192,.098,.029,'#e4e5d8')
    # 小块地砖按面层分隔，雨水口在栏板内沿。
    b('阳台防滑面',x,.877,z+.004,2.111,1.474,.008,'#a1a29b')
    for q in (-2,-1,0,1,2):
        b('阳台地缝',x+q*.347,.887,z+.008, .004,1.465,.0012,'#74746f')
    for q in range(4):
        b('阳台砖横缝',x,.326+q*.346,z+.0082,2.095,.004,.0009,'#737574')
    sign=1 if i%2==0 else -1
    b('雨水口钢板',x+.783*sign,.251,z+.009,.119,.122,.004,RAIL)
    for q in range(5):
        b('雨水口细槽',x+.783*sign+.017*(q-2),.251,z+.011,.007,.084,.0019,DEEP)


def ground34(f,left,pitch):
    """首层的红褐砖、窄窗与金属压边，局限于照片可辨的五组。"""
    b=f.box
    edge=0.
    for i in (0,1,3,4,6):
        x=left+pitch*(i+.5)
        x0,x1=x-.403,x+.403
        b('首层褐砖外贴层',(edge+x0)*.5,2.445,1.69,x0-edge,1.61,3.102,BRICK)
        b('首层窄窗窗裙',x,1.746,.424,.806,.212,.564,BRICK)
        b('首层窄窗上楣',x,1.746,3.021,.806,.212,.438,BRICK)
        b('首层窄窗横梃',x,1.729,1.547,.806,.121,.059,RAIL)
        glazed(f,x0,x1,1.733,.707,1.517,i,'背窗玻璃',False)
        glazed(f,x0,x1,1.733,1.577,2.801,i+2,'微开气窗')
        b('首层窗台石',x,1.669,.681,.845,.321,.053,PALE)
        b('首层窗内衬',x,3.22,1.646,.808,.048,2.739,('#98978d','#9c9686','#787d78')[i%3])
        edge=x1
    b('首层褐砖外贴层',(edge+f.length)/2,2.445,1.69,f.length-edge,1.61,3.102,BRICK)
    for i in range(14):
        x=left+pitch*i
        b('柱身压顶',x,.799,3.079,.423,1.692,.086,'#8f5e53')
        b('柱脚钢压边',x,.797,.532,.43,1.759,.032,'#797f7d')


def stairs33(f):
    """用错层栏板后的短梯替换实心暗块。上层沿东边留过道。"""
    b=f.box
    x=20.85
    for k,z in enumerate((.352,)+UPPER[:-1]):
        rise=(UPPER[k]-z)/18
        for run in (0,1):
            sign=(-1 if not run else 1)
            u=x+.926+run*1.293
            start=-2.361 if run==0 else -5.568
            z0=z+9*run*rise
            for j in range(9):
                y=start+sign*(j+.5)*.356
                top=z0+(j+1)*rise
                z1,z2=top-rise-.148,top-.148
                if sign<0:z1,z2=z2,z1
                # 踏面、立面和连续斜向底面为同一截面的实心网格。
                pts=[f.pt(u+dx,y+dy,zz) for zzs in ((z1,z2),(top,top))
                     for dx,dy,zz in ((-.612,-.178,zzs[0]),(.612,-.178,zzs[0]),
                                      (.612,.178,zzs[1]),(-.612,.178,zzs[1]))]
                f.m.mesh('横廊楼梯踏板',pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),
                          (1,2,6,5),(2,3,7,6),(3,0,4,7)],'#c1c5bd')
                b('踏步防滑带',u,y-sign*.117,top+.001,1.149,.031,.004,GRAY)

            for j in range(5):
                y=start+sign*(j*2+.42)*.356
                h=z0+(j*2+1)*rise
                xx=u-.571*sign
                f.tube('楼梯钢立杆',(xx,y,h-.016),(xx,y,h+.853),.014,RAIL,10)
                f.tube('钢立杆底座',(xx,y,h-.002),(xx,y,h+.034),.027,GRAY,10)
            for level in (.522,.95):
                f.tube('楼梯钢扶手',(u-.571*sign,start,z0+level),
                       (u-.571*sign,start+sign*3.204,z0+9*rise+level),.022,RAIL,12)
        for y0,sgn,h in ((-5.566,-1,z+9*rise),(-2.363,1,z+18*rise)):
            for dh in (.522,.95):
                turn=[(x+1.5725-.0755*math.cos(j*math.pi/10),y0+sgn*.0755*math.sin(j*math.pi/10),h+dh)
                      for j in range(11)]
                for a,c in zip(turn,turn[1:]):
                    f.tube('钢扶手圆角',a,c,.022,RAIL,10)
        b('错层平台',x+1.512,-6.315,z+9*rise-.085,2.834,1.508,.168,SLAB)
        b('错层后护栏',x+1.49,-7.005,z+9*rise+.446,2.781,.097,.902,PALE)
        b('错层栏杆压顶',x+1.492,-7.008,z+9*rise+.912,2.806,.137,.041,RAIL)
        if k>0:
            b('横廊平台',x+1.534,-1.163,z-.0885,3.263,2.411,.174,SLAB)
    b('横廊上端平台',x+1.534,-1.163,UPPER[-1]-.0885,3.263,2.411,.174,SLAB)


def rain_mouth(f,x,y,level):
    # 承口保留实际管壁厚度和内腔，喷口离开柱墩，正对泄水沟。
    length=math.hypot(.319,.053)
    cy,cz=-.319/length,-.053/length
    n=18
    section=((0,.042),(length-.041,.042),(length-.039,.046),
             (length,.046),(length,.036),(0,.036))
    verts=[]
    faces=[]
    for k,(t,r) in enumerate(section):
        for j in range(n):
            a=math.tau*j/n
            verts.append(f.pt(x+r*math.cos(a),y-.055+cy*t+cz*r*math.sin(a),
                              level+.143+cz*t-cy*r*math.sin(a)))
            i=k*n
            m=(k+1)%len(section)*n
            faces.append((i+j,i+(j+1)%n,m+(j+1)%n,m+j))
    f.m.mesh('雨水管承口与内壁',verts,faces,RAIL)


def awning(f, start, end, y0, out, z, n):
    """院内青灰透光棚。柱脚深度按各点地坪修正。"""
    b = f.box
    lower = z - .265
    span = (end - start) / n
    middle = (start + end) / 2
    for y, h in ((y0, z), (y0 - out, lower)):
        b('雨棚纵梁', middle, y, h - .091, end - start + .21, .13, .23, DEEP)
    for i in (1,2,3):
        b('雨棚次梁',middle,y0-out*i/4,z-.265*i/4-.038,end-start,.056,.085,'#526268')
    b('雨棚外缘槽',middle,y0-out-.095,lower-.026,end-start+.209,.101,.16,'#596469')
    b('雨棚排水槽压边',middle,y0-out-.136,lower+.042,end-start+.199,.031,.027,'#939d9a')
    for j in range(n + 1):
        x = start + span * j
        level=apronheight(f,x,y0-out)
        base=level-.296
        b('雨棚混凝土柱墩',x,y0-out,level-.077,.356,.357,.282,'#9d9c93')
        if j in (0,n):
            xx=x+(.119 if j==0 else -.119)
            f.tube('棚柱落水管',(xx,y0-out,base+.425),(xx,y0-out,lower-.118),.04,RAIL,14)
            for dz in (.509,1.573):
                f.tube('棚柱排水管卡',(xx,y0-out,dz),(xx,y0-out,dz+.033),.048,GRAY,14)
                b('棚柱排水连板',(xx+x)/2,y0-out,dz+.016,.071,.055,.025,GRAY)
            f.tube('雨管接箍',(xx,y0-out,level+.158),(xx,y0-out,level+.211),.049,GRAY,14)
            f.tube('雨水弯头',(xx,y0-out,level+.162),(xx,y0-out-.062,level+.141),.042,RAIL,14)
            rain_mouth(f,xx,y0-out,level)
        b('雨棚钢柱', x, y0 - out, (base + lower) / 2, .121, .137, lower - base, DEEP)
        # 钢柱下方围脚、锚板和四角螺帽。
        b('棚柱锚板',x,y0-out,base+.373,.269,.247,.03,'#8a918c')
        for ax in (-1,1):
            for ay in (-1,1):
                u=x+ax*.112;v=y0-out+ay*.102
                f.tube('棚柱螺栓',(u,v,base+.387),(u,v,base+.407),.012,GRAY,6)
        b('棚柱顶钢盖',x,y0-out,lower-.223,.224,.206,.028,'#656f76')
        b('柱脚套筒', x, y0 - out, base + .203, .176, .184, .424, GRAY)
        for s in (-1, 1):
            if 0 <= j + s <= n:
                f.beam('雨棚斜撑', (x + .026 * s, y0 - out, lower - .62),
                       (x + .62 * s, y0 - out, lower - .142), .075, .066, GRAY)
        f.beam('雨棚弦杆', (x, y0, z), (x, y0 - out, lower), .089, .13, DEEP)
        if j == n:
            continue
        u = x + span * .5
        f.beam('蓝绿棚板', (u, y0, z + .081), (u, y0 - out, lower + .081),
               span - .021, .052, '#466877' if j % 3 else '#416273')
        f.beam('棚板分缝', (u, y0, z + .107), (u, y0 - out, lower + .107), .038, .04, GRAY)


def dorm34(m):
    m.site('qilin-south-34', '启林南 34 栋 · 南院阳台与首层雨棚',
           (900.45666, 196.45905), pad='1159609639')
    f = Local(m, B34)
    b = f.box
    w, d = f.length, f.depth
    structure(f, 1.64)
    # 按斜视校正后的 12 条内分隔，实墙和百叶相间，两头各有一条深竖槽。
    n = 13
    pitch = 3.125
    left = (w - pitch * n) * .5
    for u in (.146,w-.146):
        b('侧向山墙',u,3.357,(ROOF+3.207)/2,.294,3.459,ROOF-3.213,WALL)
    for sign in (-1,1):
        b('端部接墙', w/2+sign*(w-left)/2,3.368,(ROOF+3.21)/2,left-.212,3.429,ROOF-3.219,SKY)
    for i in range(n+1):
        b('窗内分户墙',left+pitch*i,3.437,(ROOF+3.201)/2,.124,3.253,ROOF-3.231,'#c5c9bc')
    for x in (0, w):
        sign = 1 if x == 0 else -1
        b('山墙翻边', x + sign * .243, .795, (ROOF - .058) / 2, .492, 1.641, ROOF - .058, WALL)
        b('山墙阴槽', x + sign * 1.07, 1.60, (ROOF + .107) / 2, 1.24, .11,
          ROOF - .273, SHADOW)
        b('端部宽墙肢', x + sign * (left + 2.11) / 2, .796, (ROOF - .069) / 2,
          left - 1.204, 1.735, ROOF - .069, WALL)
        for z in UPPER:
            b('端部凹窗台', x + sign * 1.064, .75, z + .26, 1.164, 1.82, .20, BAND)
            b('端部格挡', x + sign * 1.064, .11, z + .73, 1.162, .132, .76, '#778693')
    for i in range(1, n):
        x = left + pitch * i
        if i % 2:
            b('阳台实体分墙', x, .787, (ROOF + 3.105) / 2, 1.073, 1.769, ROOF - 3.195, SKY)
        else:
            b('竖向通风井', x, .99, (ROOF + 3.087) / 2, .947, 1.364, ROOF - 3.193, GRAY)
            for u in (x - .46, x + .46):
                b('百叶边框', u, .11, (ROOF + 3.123) / 2, .068, .46, ROOF - 3.197, SILL)
            for z in UPPER:
                for j in range(20):
                    # 有厚度、带倾角的铝片，不把百叶画在墙上。
                    zz = z + .069 + j * .151
                    f.beam('灰铝百叶', (x, -.07, zz - .032), (x, .141, zz + .037),
                           .887, .026, '#a1afb0')
                    b('百叶铝折边',x,-.071,zz-.032,.891,.017,.023,'#b4c1c0')
                b('百叶中肋',x,.183,z+1.429,.023,.23,2.994,'#75838a')
                b('百叶格横框',x,.033,z-.019,.853,.143,.039,RAIL)
    for k, z in enumerate(UPPER):
        b('阳台后室内楼板',w/2,3.361,z-.0975,pitch*n+.088,3.459,.191,'#cacbc1')
        b('阳台板', w / 2, .790, z - .097, pitch * n + .38, 1.75, .194, SLAB)
        b('层间挑边', w / 2, -.089, z - .074, pitch * n + .34, .092, .132, EDGE)
        for i in range(n):
            x = left + pitch * (i + .5)
            side = 1 if i % 2 == 0 else -1
            opening34(f,x,z,i,k)
            b('阳台矮墙', x, .055, z + .273, 2.263, .17, .546, SKY)
            b('栏板压石', x, .043, z + .558, 2.267, .207, .063, EDGE)
            b('阳台扶手', x, .042, z + 1.092, 2.267, .064, .069, RAIL)
            b('阳台横档', x, .042, z + .819, 2.252, .037, .034, RAIL)
            for u in (-.815, -.405, 0, .405, .815):
                b('阳台栏杆', x + u, .046, z + .825, .032, .041, .526, RAIL)
            # R60 外机和支架在 furnish.build 里按此定位，托面压住真实悬挑件。
            xc=x+.537*side
            b('外机承托挑板',xc,-.283,z+.196,.937,.537,.063,'#9aa3a3')
            b('外机托板外沿',xc,-.552,z+.205,.938,.021,.052,RAIL)
            for q in (-1,1):
                b('空调支架垫片',xc+.325*q,-.051,z+.164,.089,.077,.312,'#929c9d')
            # 相邻开间在实体墙旁共用立管。百叶边是另一组竖向管井。
            if i%2==0 and i<12:
                u=x+1.158
                f.tube('外墙排水管',(u,-.181,z-.19),(u,-.181,z+2.85),.053,'#aeb3ab',14)
                for a in (.097,1.967):
                    f.tube('排水管箍',(u,-.181,z+a),(u,-.181,z+a+.051),.0615,RAIL,16)
                    b('排水管卡',u,-.117,z+a+.026,.033,.118,.038,GRAY)
            for j in (-1,1):
                b('扶手立脚',x+j*.813,.036,z+.593,.068,.069,.018,GRAY)
    # 门牌与商铺名称无法辨读。首层以看得见的窄窗、退进和深色基座收口。
    for i in range(n + 1):
        x = left + i * pitch
        b('底层砖面柱', x, .805, 1.704, .377, 1.654, 3.126, BRICK)
        b('底层柱座', x, .788, .33, .424, 1.766, .427, PLINTH)
    ground34(f,left,pitch)
    # 南院雨棚偏西，坡脚在西端更低。雨棚前保持开敞。
    yard34(f)
    awning(f,7.08,21.62,.006,3.91,2.952,6)
    # 247 号图在主棚东端有浅色缺口，再往东有一段被树遮挡的蓝顶。
    awning(f,25.614,30.427,.006,3.91,2.952,2)
    b('棚下台基', 14.35, -.55, -.36, 14.94, 1.115, 1.008, PLINTH)
    b('棚下平台', 14.35, -.57, .125, 14.99, 1.171, .108, SLAB)
    # 按坡面逐段找平，西侧较高，东侧下一级仍露出石鼻。
    def tread(x,j):
        return .179-(j+1)*(.143-.046*(x-6.91)/14.88)
    for j in range(3):
        y=-1.315-j*.344
        patch(f,'棚下级步',6.91,21.79,y-.172,y+.172,lambda x,v:tread(x,j),.629-j*.087,
              SLAB if j%2==0 else '#b9bcb9')
        patch(f,'踏步防滑石',6.918,21.782,y-.118,y-.085,
              lambda x,v:tread(x,j)+.003,.005,'#909792')
    for i in range(25):
        x=7.168+i*.601
        b('棚下石材分缝',x,-.579,.179,.004,1.135,.0026,GRAY)
        for j in range(3):
            y=-1.315-j*.344
            patch(f,'台阶拼缝',x-.002,x+.002,y-.1705,y+.1705,
                  lambda u,v:tread(u,j)+.001,.0023,GRAY)
    # 北侧保留 R74.4 既有地形接口，未认定为现状入口。
    landing(f, 22.37, d, 1, 3.36, 3, .133)


def landing(f, x, y, sign, w, steps, rise):
    f.box('坡脚接台', x, y + sign * .611, -.355, w, 1.233, 1.016, PLINTH)
    f.box('坡脚压板', x, y + sign * .609, .120, w + .032, 1.256, .087, SLAB)
    for j in range(steps):
        z = .166 - rise * (j + 1)
        f.box('顺坡踏步', x, y + sign * (1.406 + j * .347), (z - .88) / 2,
              w, .347, z + .88, '#bbbcb9' if j % 2 else SLAB)


def cross_gallery(f):
    """西端转角跨廊。南端收在独立支承墙，不与旧版 32 栋相接。"""
    b = f.box
    x, length, w = 20.85, 12.18, 4.37
    center = x + w / 2
    b('横廊基座', center, -length / 2, -.263, w + .06, length, 1.223, PLINTH)
    b('横廊东侧墙',x+4.283,-length/2,(ROOF+.34)/2,.172,length-.091,ROOF-.34,SKY)
    for a,c in ((-11.807,-7.416),(-2.858,-.09)):
        b('横廊底层砖墙',x+.391,(a+c)/2,1.814,.182,c-a,3.012,BRICK)
        b('横廊砖基石',x+.385,(a+c)/2,.43,.218,c-a+.003,.247,PLINTH)

    for y in (-2.938,-7.351):
        b('首层入口收边',x+.377,y,1.726,.275,.158,2.805,PALE)
    b('首层入口上楣',x+.377,-5.139,3.141,.291,4.572,.302,SKY)
    stairs33(f)
    b('跨廊南端支座', center, -length + .102, (ROOF + .246) / 2, w, .26, ROOF - .354, WALL)
    b('转角顶板', center, -length / 2, ROOF - .08, w + .59, length + .13, .24, PALE)
    b('横廊长檐', center, -length / 2 + .17, ROOF + 2.15, w + .42, length - .23, .22, EDGE)
    for y in (-.24, -2.43, -7.08, -9.79, -11.92):
        b('横廊柱', x + .11, y, (ROOF + 2.28) / 2, .236, .246, ROOF + 1.73, SKY)
    for z in UPPER:
        b('折返楼板',x+3.593,-length/2+.12,z-.108,1.302,length+.239,.219,SLAB)
        b('横廊南面过道',x+1.441,-9.524,z-.103,3.084,4.774,.204,SLAB)
        b('错层内侧横梁',x+2.954,-4.773,z-.129,.174,4.836,.271,GRAY)
        b('错层实心栏板', x - .022, -4.755, z + .948, .221, 4.491, 1.60, PALE)
        b('栏板折边', x - .03, -4.755, z + 1.748, .244, 4.556, .093, EDGE)
        for y0, y1 in ((-.195, -2.32), (-7.22, -11.831)):
            mid = (y0 + y1) / 2
            span = y0 - y1
            b('横廊蓝裙墙', x, mid, z + .208, .123, span, .437, WATER)
            for dz in (.697, 1.071):
                b('横廊扶手', x - .016, mid, z + dz, .065, span, .059, RAIL)
            for j in range(round(span)):
                b('横廊立杆', x, y1 + (j + .5) * span / round(span),
                  z + .735, .047, .061, .682, RAIL)
    # 只做照片可辨的屋顶立管和承托，不臆测机房内部。
    for u, y in ((x + .65, -1.09), (x + 1.55, -2.01), (x + .81, -10.79)):
        b('屋顶立管座', u, y, ROOF + 2.33, .706, .71, .17, SLAB)
        f.tube('横廊屋面立管', (u, y, ROOF + 2.4), (u, y, ROOF + 5.66), .302, PALE, 10)
        f.tube('立管压箍', (u, y, ROOF + 5.38), (u, y, ROOF + 5.48), .321, RAIL, 10)
    # 西向坡口与短棚，投影不跨到 32 栋底图。
    b('西向基台', x - .673, -5.75, -.073, 1.46, 9.94, .844, PLINTH)
    b('西向踏面', x - .706, -5.75, .33, 1.483, 9.985, .096, SLAB)
    b('西向级步', x - 1.625, -5.75, -.008, .379, 10.062, .566, SLAB)
    for y in (-.81, -4.12, -7.43, -10.74):
        b('廊棚立柱', x - 3.65, y, 1.306, .144, .142, 3.25, GRAY)
        f.beam('廊棚横梁', (x + .05, y, 3.11), (x - 3.67, y, 2.833), .116, .156, GRAY)
        f.beam('廊棚斜撑', (x - 3.65, y, 2.17), (x - 2.89, y, 2.872), .086, .087, GRAY)
    b('廊棚檐沟', x - 3.685, -5.76, 2.826, .15, 10.199, .178, DEEP)
    for i in range(9):
        y = -.81 - (i + .5) * (9.93 / 9)
        f.beam('青灰棚面', (x + .062, y, 3.188), (x - 3.74, y, 2.909), 1.091, .075,
               '#507176' if i % 3 else '#43606c')



def dorm33(m):
    m.site('qilin-south-33', '启林南 33 栋 · 西山墙、南外廊与转角楼梯',
           (937.59312, 152.27275), pad='1159609641')
    f = Local(m, B33)
    b = f.box
    w, d = f.length, f.depth
    structure(f, 2.048)
    volume33(f)
    for x in (.169, w - .169):
        b('外廊端墙', x, .997, (ROOF + .101) / 2, .338, 2.09, ROOF - .101, SKY)
    # 西山墙竖向落水管与每层抱箍。东端掩蔽区不照搬。
    for y in (.507, 1.227):
        f.tube('西端落水管', (-.177, y, .147), (-.177, y, ROOF + .327), .088, RAIL)
        for z in UPPER:
            b('管卡', -.137, y, z + .426, .31, .234, .091, GRAY)
    # 外廊标高连续。靠转角的落点与横廊连为一体。
    spans = ((.303, 20.93), (25.09, w - .303))
    for z in UPPER:
        b('通长外廊板', w / 2, .973, z - .106, w - .521, 2.211, .211, '#969b98')
        for a, end in spans:
            width = end - a
            x = (a + end) / 2
            b('蓝色栏板', x, .038, z + .127, width, .159, .502, WATER)
            b('蓝栏压檐', x, .018, z + .389, width + .020, .195, .068, SILL)
            b('挑边暗缝', x, -.097, z - .166, width, .09, .088, BAND)
            for dz in (.649, .846, 1.078):
                b('外廊横杆', x, .065, z + dz, width, .056, .059 if dz > 1 else .032, RAIL)
            n = math.ceil(width / 1.48)
            for j in range(n + 1):
                b('外廊钢脚套',a+j*width/n,.054,z+.446,.089,.087,.053,'#9fa8a9')
                b('外廊扶手柱', a + j * width / n, .054, z + .732, .055, .064, .719, RAIL)
    for j in range(1, 25):
        x = w * j / 25
        if 20.72 < x < 25.47:
            continue
        b('首层廊柱', x, .191, 1.676, .31, .36, 3.097, SKY)
        b('首层柱脚', x, .191, .364, .361, .401, .432, PLINTH)
    # 既有平台沿原有中部接地，标记为地形衔接，不悬挂牌匾。
    landing(f, w / 2, 0., -1., 3.1, 2, .109)
    landing(f, w / 2, d, 1., 3.1, 2, .109)
    cross_gallery(f)
    plinth33(f)
    yard33(f)


def plinth33(f):
    """只细化西南廊下的砖面、排水、管线与承重边。首层用途和门位待核。"""
    b=f.box
    # 材料分缝沿既有柱网。让坡脚的抹面与首层灰色勒脚在同一条水平带上相接。
    b('西廊檐梁',10.399,.162,3.119,20.739,.357,.232,'#9aaebd')
    b('檐下滴水边',10.393,-.018,3.026,20.745,.031,.037,GRAY)
    b('廊下钢线槽',10.495,1.844,2.847,20.231,.176,.119,'#838c8c')
    for x in (.814,4.253,7.711,11.315,14.936,18.56):
        for u in (-.056,.056):
            f.tube('线槽吊杆',(x+u,1.845,2.852),(x+u,1.845,3.211),.0081,RAIL,10)
        b('线槽抱箍',x,1.852,2.846,.052,.209,.131,'#738184')
        b('首层廊灯底座',x,1.04,3.171,.795,.14,.065,'#899794')
        b('首层防潮灯罩',x,1.04,3.127,.717,.099,.036,'#d5d5c8')
    for i,x in enumerate((.604,9.672,18.946)):
        for y,r in ((1.924,.049),(1.661,.022)):
            u=x+(0 if r>.03 else -.049)
            f.tube('廊下管线',(u,y,.253),(u,y,3.227),r,'#a6acaa',14)
            for h in (.411,1.732,2.653):
                f.tube('廊下管箍',(u,y,h),(u,y,h+.036),r+.009,GRAY,14)
                b('廊下管卡',u,(y+2.049)*.5,h+.016,.045,2.05-y,.023,GRAY)
            f.tube('管根护套',(u,y,.157),(u,y,.316),r+.017,'#788082',14)
    for x in (2.392,13.198):
        b('暗装设备箱',x,1.958,1.561,.712,.182,.894,'#727e7f')
        b('设备门框',x,1.858,1.569,.733,.046,.913,'#929f9e')
        b('设备箱门',x,1.826,1.568,.677,.027,.859,'#869596')
        for j in range(5):
            b('设备箱通气孔',x,1.808,1.244+.037*j,.504,.014,.01,'#475150')
            b('通气孔翻唇',x,1.802,1.251+.037*j,.513,.022,.0055,'#9daaa9')
        for z in (1.267,1.857):
            f.tube('设备门铰链',(x-.34,1.817,z),(x-.34,1.817,z+.089),.011,'#899593',12)
        f.tube('设备箱锁舌',(x+.238,1.819,1.637),(x+.238,1.779,1.637),.022,'#677272',16)
        f.tube('设备箱锁柄',(x+.238,1.776,1.642),(x+.238,1.776,1.529),.014,'#abb5b3',16)
        for u in (-.171,.171):
            f.tube('设备箱进线管',(x+u,1.958,1.97),(x+u,1.958,2.827),.021,'#99a3a1',12)
    for i in range(5):
        x=(i+1)*f.length/25
        b('首层柱脚压石',x,.191,.601,.38,.412,.064,'#828988')
        b('首层柱顶',x,.188,2.983,.404,.439,.132,'#b0bdc3')
    # 首层过道与排水边沟，地坪没有实际门号。
    for j in range(34):
        x=.398+(j+.5)*.597
        for k in range(3):
            b('廊下旧地砖',x,.252+k*.583,.167,.591,.579,.014,
              ('#8b9392','#979b95','#8d918b','#8d928b')[(j+3*k)%4])
        b('廊下边沟',x,1.872,.169,.593,.185,.021,'#606669')
        for i in range(11):
            b('排水沟钢格',x+(i-5)*.052,1.863,.181,.029,.156,.011,'#919896')
    b('首层踢脚石',10.397,2.016,.299,20.085,.076,.264,'#686f70')
    for x in (17.196,20.828):
        for y in (-.815,-4.121,-7.431,-10.743):
            b('廊棚节点夹板',x,y,2.689 if x<20 else 3.005,.208,.203,.092,GRAY)
            for s in (-1,1):
                f.tube('廊棚连接螺栓',(x-.119,y+s*.055,2.689 if x<20 else 3.005),
                       (x-.088,y+s*.055,2.689 if x<20 else 3.005),.016,RAIL,6)
    for i in range(3):
        x=18.077+1.072*i
        b('廊棚侧向次梁',x,-5.761,2.921+.081*i,.063,10.014,.089,'#535f62')
    for i in range(18):
        y=-.818-(i+.5)*.55
        b('西廊石分缝',20.137,y,.3783,1.461,.005,.0018,'#888a82')
    b('西向级步防滑边',19.093,-5.75,.276,.035,9.988,.006,'#858887')


def build(m):
    dorm33(m)
    dorm34(m)
