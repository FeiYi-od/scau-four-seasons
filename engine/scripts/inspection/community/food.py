# SPDX-License-Identifier: MIT
"""Food Science, ground-floor community space. Keys and date ranges in the field register.
The frontage uses the street views of Nov 2025 and Mar 2026. The interior combines several
open days. The photographed merchandise is reduced to shapes, with no product/A4 reproductions.
"""
from locations_local import *
from street import apron, header
from graphics import lettering
from cabinet import event_chair,trophy
import life

HALF=3.482
PILASTER=.955
DROP=.148
BASE=(life.ORIGIN[0]+life.BAY+PILASTER+HALF,life.ORIGIN[1]-DROP,life.ORIGIN[2])
DOOR=-1.791
END=8.92
GLASS='b3c1c1'
INKBLUE='19336c'
LAPIS='2460ad'
ALU='776f5e'
BIRCH='e5cca3'
PEARL='eeeae1'

def connection(q):
    # One shared fluted pier. All level change occurs in the paving, never in the facade.
    s=q.at(HALF+PILASTER*.5,0,room='生科与食品之间')
    w=PILASTER*.5
    u=s.part('分户墙 · 竖格栅与金属压条','column')
    u.wall(0,4.373,1.963,PILASTER-.004,9.055,5.704,'d7dad4','stone')
    u.wall(0,-.235,2.128,PILASTER-.014,.172,4.499,'5a6367','metal')
    slats(u,0,-.417,2.199,PILASTER,4.365,.101,.046,.16,'ebede5','paint',-.065)
    for z in (.047,.65,1.794,3.01+DROP,4.249+DROP):
        u.box(0,-.36,z,PILASTER-.006,.049,.028,'b9bfbb','metal')
    u.box(0,-.457,-.075,PILASTER,.278,.184,'b6b2a8','stone')
    start=-230.2-BASE[2]
    b=s.part('过渡铺面 · 浅槛与街沿','floor')
    # At the kerb: east = -7.002, west = -6.950; step tapers across the pier.
    def bridge(x,y):
        a=x/PILASTER+.5
        r=(y-start)/(-1.615-start)
        return np.array([x,y,(-.19+DROP*a)*r+(-.089+.052*a)*(1-r)+.009*sin(pi*r)])
    for k in range(17):
        y0=start+k*(-1.615-start)/17
        y1=start+(k+1)*(-1.615-start)/17
        p=[bridge(-w,y0),bridge(w,y0),bridge(w,y1),bridge(-w,y1)]
        b.quad(p,'80584e','stone','floor')
        for j in range(4):
            x0=-w+.002+j*PILASTER/4;x1=x0+PILASTER/4-.004
            b.quad(np.array([bridge(x0,y0+.002),bridge(x1,y0+.002),bridge(x1,y1-.002),bridge(x0,y1-.002)])+[0,0,.003],
                   ('bf7865','ca826d','b67165','c4806a')[(j*3+k*7+j*k)%4],'stone')
    for a,d,lo,hi in [(-1.615,-1.456,-.19,-.125),(-1.456,-.734,-.125,-.125),(-.734,-.518,-.125,0)]:
        b.quad([[-w,a,lo],[w,a,lo+DROP],[w,d,hi+DROP],[-w,d,hi]],None,hit='floor')
    for y0,y1,z in [(-1.615,-.628,-.125),(-.628,.034,0)]:
        top=np.array([[-w,y0,z],[w,y0,z+DROP],[w,y1,z+DROP],[-w,y1,z]])
        b.quad(top,'c7bfb2','stone')
        b.quad([top[0],top[1],top[1]-[0,0,.46],top[0]-[0,0,.46]],'b7a999','stone')
    # Continuation of a narrow strip leading up to the adjacent pier visible at left.
    p=q.part('东侧黄色条砖 · 横缝','floor')
    for j in range(7):
        x=-HALF+.16;y=start+.156+j*.306
        def dot(dxy):
            xx=x+dxy[0];yy=y+dxy[1];r=(yy-start)/(-1.615-start)
            return [xx,yy,(-.333+.244*(.5+xx/(2*HALF)))*(1-r)-.19*r+.009*sin(pi*r)+.005]
        p.quad([dot([i*.144,k*.15])for i,k in [(-1,-1),(1,-1),(1,1),(-1,1)]],'d2b568','stone')
        for k in (-1,0,1):
            p.bar(dot([k*.069,-.112]),dot([k*.069,.112]),.021,.011,'e2c888','stone')

def doors(q):
    a=q.part('钴蓝门套 · 亮白收边','entry')
    for k in (-1,1):
        a.wall(k*(HALF-.162),-.049,1.559,.324,1.022,3.125,LAPIS)
        a.box(k*(HALF-.315),-.573,1.426,.043,.032,2.873,IVORY)
        a.box(k*(HALF-.01),-.563,1.561,.027,.042,3.151,'d6dbd9','metal')
        a.box(k*(HALF-.328),-.152,1.293,.026,.364,2.601,'173869','metal')
        for z in (1.05,2.097):a.box(k*(HALF-.164),-.563,z,.273,.007,.008,'6483ab')
    a.wall(0,-.049,2.894,2*HALF-.65,1.022,.52,LAPIS)
    a.box(0,-.576,2.858,2*HALF-.59,.032,.042,IVORY)
    a.box(0,-.388,2.625,6.326,.373,.021,'143c75','metal')
    a.box(0,-.003,2.602,6.34,.154,.055,'766f63','metal')
    for x in (-1.578,0,1.578):a.box(x,-.563,3.004,.009,.007,.23,'6483ab')
    header(q,HALF,DROP)
    a=q.part('食品学院 · 门楣绿牌与立体字','sign')
    a.pipe([-2.859,-.551,3.784],[-2.859,-.484,3.784],.305,'b3b1a4',n=48)
    a.disc(-2.859,-.557,3.784,.299,'食品学院','f4f2ed','548f79')
    lettering(a,-1.673,-.559,3.839,1.357,.279,'食品学院',INKBLUE,.067,'0e2456',track=103)
    lettering(a,-1.248,-.555,3.531,2.273,.163,'College of Food Science',INKBLUE,.062,'0e214a',track=20)
    a=q.part('中柱 · 社区党团活动室','sign')
    a.wall(0,0,1.299,1.039,.225,2.61,ALU,'metal')
    # Legible red plaque. Descriptions in smaller lower blocks are visual lines only.
    for j,(c,t,v)in enumerate([('2b7748','华南农业大学食品学院','思创园'),('c93532','食 品 学 院','社区党团活动室'),
                              ('007e44','',''),('7a993f','',''),('4aa968','',''),('1874ad','','')]):
        a.box(0,-.119,2.357-j*.418,.946,.031,.415,c)
        a.plaque(0,-.138,2.357-j*.418,.924,.409,t,c,'ffefc4',v,'ill/foodplate/'+str(j))
    a=q.part('右窗 · 静玻与古铜压条','window')
    for x in (-3.145,-.528,.528,1.83,3.145):a.box(x,0,1.29,.044,.098,2.578,ALU,'metal')
    for x in (1.177,2.479):a.wall(x,0,1.287,1.264,.019,2.531,GLASS,'pane')
    a.box(1.824,0,.031,2.619,.102,.057,ALU,'metal')
    b=q.part('浅灰白帘 · 三幅褶皱','window')
    b.pipe([.59,.212,2.568],[3.157,.212,2.568],.018,'aaa899',n=12)
    for j,(lo,hi) in enumerate([(.886,1.817),(1.877,2.726),(2.741,3.183)]):
        def fabric(r,h):
            t=r*(6-j)*tau+.34*sin(4.7*h+j)
            edge=(1-h)*(.08*sin(pi*r)+.045*cos(pi*h))
            slack=.027*sin(9*r+3*j)*sin(pi*h)
            return [lo+(hi-lo)*r+slack,.222+.053*cos(t)+.021*sin(11*h)+edge,
                    .047+2.491*h+(.031*cos(t)+.064*sin(pi*r)**4)*(1-h)**3]
        res=42-9*j
        for i in range(res):
            col=['edece7','e6e5e1','e2e2de','eae9e2'][i%4]
            for k in range(7):
                b.quad([fabric((i+x)/res,(k+y)/7) for x,y in ((0,0),(1,0),(1,1),(0,1))],col)
    # Left-hand double swing door, in its open-day pose.
    for k in (-1,1):
        h=DOOR+k*.773
        l,r=sorted((h,-3.128 if k<0 else -.549))
        a=q.part('门侧静玻','window')
        a.wall((l+r)/2,0,1.288,r-l,.024,2.57,GLASS,'pane')
        a.box((l+r)/2,0,.032,r-l,.05,.049,ALU,'metal')
        s=q.at(h,0,0,-k*pi/2,name='玻璃门扇 · 拉手与上下门夹',role='entry')
        s.wall(-.381*k,0,1.293,.758,.019,2.54,'acc4c7','pane')
        for y in (-1,1):
            x=-.678*k
            s.pipe([x,.068*y,.792],[x,.068*y,1.579],.013,'b6b5ac',n=9)
            for z in (.821,1.563):s.pipe([x,0,z],[x,.068*y,z],.012,'7f817f',n=9)
        for z in (.058,2.523):s.box(-.096*k,0,z,.176,.059,.081,'74736f','metal')
    a.box(DOOR,0,.01,1.548,.112,.022,'a2a59e','metal')

def envelope(q):
    a=q.part('首层室内 · 结构与墙身','wall')
    a.box(0,END-.112,1.679,HALF*2-.009,.221,3.419,'e8e5db',hit='shell',grid={2:.207})
    for i in (-1,1):
        a.box(i*(HALF-.131),(END+.45)/2,1.929,.259,END-.447,5.23,'f0efe8',hit='shell',grid={3 if i<0 else 5:.226})
        a.box(i*(HALF-.277),4.61,.049,.03,8.316,.098,'8b8984','stone')
    a.wall(0,4.222,3.993,HALF*2-.004,8.999,1.562,'daddd6')
    a.box(0,4.352,3.189,6.474,8.812,.069,'edece5',grid={1:.352})
    f=q.part('米白地砖 · 食品社区通道','floor')
    f.slab(0,(END+.038)/2,0,2*HALF,END-.038,1.073,'e2e1d7',pitch=.124)
    tile_lines(f,0,4.369,0,6.379,8.654,.614,'b7b4ad')
    s=q.part('顶灯 · 前厅方灯与里间筒灯','lighting')
    for x in (-1.639,1.639):
        for y in (.993,2.303,3.872):
            s.box(x,y,3.126,.621,.621,.054,'d2d4ce','metal')
            s.box(x,y,3.094,.56,.56,.012,'fffdf8','light')
    for x in (-2.01,.083,2.006):
        for y in (5.634,7.611):
            s.pole(x,y,3.127,.102,.029,'a5a59e','metal',12)
            s.pole(x,y,3.116,.091,.02,'fffdfb','light',16)
    p=q.part('前后厅分梁 · 红色横匾','sign')
    p.wall(0,4.733,2.748,6.425,.353,.816,'f3f0e7')
    p.wall(0,2.203,2.824,.359,4.481,.667,'efeee8')
    p.wall(0,4.708,1.188,.453,.481,2.388,'efeee9')
    for x in (-1.701,1.718):
        u=p.at(x,4.534,2.758)
        u.box(0,0,0,2.496,.058,.612,'8f372b','wood')
        u.box(0,-.034,0,2.426,.014,.557,'b42e29')
        for i in (-1,1):
            u.box(0,-.044,.251*i,2.371,.008,.009,'d49b63','metal')
            u.box(1.18*i,-.044,0,.01,.008,.51,'d49b63','metal')
        # Reconstruct colour and border only where the lettering is too small to resolve.
        u.plaque(0,-.044,0,2.356,.48,'','a72822','edc794',kind='ill/redframe/'+('1' if x>0 else '0'))
    for i in (-1,1):
        u=q.at(i*2.892,4.728,name='过梁金属收口与帘束',role='wall')
        u.wall(0,0,1.173,.637,.342,2.346,'e3e1d9')
        u.box(-i*.337,0,1.172,.045,.381,2.345,'8d877c','metal')
    # Small highlight at the street return, as on the 2026 registration photo.
    f.box(-1.817,.573,.008,1.377,.861,.016,'9f3230')

def divider(q):
    # Black grid with pale wood inserts, distributed on both sides of the walk-through.
    # The precise bay count is an estimate. Leave the photographed path to the workroom clear.
    for side in (-1,1):
        w=1.332
        s=q.at(.223*side+side*w/2,4.739,room='资料架与隔断',name='黑框方格隔断 · 浅木错格',role='furniture')
        s.box(0,0,1.162,w,.224,2.324,None,hit='shell')
        for x in np.linspace(-w/2,w/2,5):s.box(x,0,1.155,.029,.205,2.31,'272829','metal')
        for j in range(8):
            s.box(0,0,.027+j*.326,w+.032,.211,.027,'242529','metal')
        for j in range(7):
            for i in range(4):
                x=(i-1.5)*w/4
                if (j*5+i*3+(side+1)//2)%7 in [1,3,5]:
                    s.box(x,0,.19+j*.326,.301,.191,.308,'e3cfa8','wood')
                    s.box(x,-.102,.19+j*.326,.281,.026,.291,'edd6ac','wood')
                    s.box(x,.102,.19+j*.326,.281,.026,.291,'e8cea5','wood')
    s=q.at(0,4.131,name='四层浅木书报架',role='furniture')
    s.box(0,0,.665,2.374,.357,1.33,None,hit='shell')
    for x in (-1.158,0,1.158):s.box(x,0,.702,.032,.35,1.404,'e7d3b1','wood')
    for j in range(5):
        z=.094+j*.307
        s.box(0,0,z,2.336,.353,.026,'dec7a0','wood')
        if j==4:break
        for k in (-1,1):
            t=s.at(k*.578,.018,z+.013,name='书册与期刊 · 第'+str(j+1)+'层',role='detail')
            if j==0:
                for m in (-1,1):
                    for i in range(5):
                        t.box(.244*m+i*.004,0,.022+i*.044,.39,.275,.044,['e2c0a7','eddece','c5ba91'][i%3])
            else:
                for i in range(20):
                    h=.187+(.011*((i*9+j*13+k)%7))
                    tone=['dfd9c9','893d36','d5ab65','345577','ba3e2b','bcbec4','d3c797'][(j*5+i*13+k)%7]
                    t.box((i-9.5)*.052,0,h/2,.046,.243,h,tone)
                    t.box((i-9.5)*.052,-.125,.156,.038,.009,.039,'eee8db')

def package(q):
    q.pole(0,0,.0,.033,.171,'d8993d','paint',n=10)
    q.pole(0,0,.035,.034,.116,'f5ebd5','paint',n=10)
    q.pole(0,0,.077,.035,.043,'b65b30','paint',n=10)
    q.pole(0,0,.171,.033,.023,'e5b579','paint',n=10,top=.019)
    q.pole(0,0,.194,.02,.018,'963c28','paint',n=10)

def product_shelf(s):
    s.box(0,0,.635,2.641,.428,1.27,None,hit='shell')
    s.box(0,.192,.652,2.647,.038,1.3,'ccab86','wood')
    for x in (-1.306,0,1.306):
        s.box(x,0,.655,.036,.431,1.31,'dfc49b','wood')
        for j in range(19):
            s.box(x,-.217,.144+j*.059,.008,.006,.008,'ac8859')
    for i in range(4):
        a=s.at(0,0,.089+i*.353,name='产品展示 · 第'+str(i+1)+'层',role='detail')
        a.box(0,0,0,2.623,.422,.03,'ebd6af','wood')
        for j in range(2):
            for k in range(6):
                x=(j-.5)*1.31+(k-2.5)*.182
                u=a.at(x,-.052+.039*sin(k*11+j*3+i*2),.016,rot=.12*sin(k*2+j*3+i))
                if i==3 and j==1 and k in (2,3,4,5):
                    if k%2==0:
                        disk=a.at(x+.095,.001,.206,name='浅蓝圆形包装',role='detail',rot=-.434)
                        disk.pipe([0,-.05,0],[0,.046,0],.191,'68b8c6','paint',22)
                        disk.pipe([0,-.056,0],[0,-.052,0],.155,'b1d4dd','paint',22)
                        disk.pipe([0,-.06,0],[0,-.058,0],.08,'f2e5be','paint',16)
                    continue
                if (2*k+3*i+j)%6 in [1,4]:
                    for off in (-1,1):
                        linked(u.at(.04*off,0,name='琥珀色饮品样品'),'amber-juice',package,20)
                elif (k+j*3)%5!=0:
                    c=['e6dfcf','8dba94','b54a3d','e9c438','529880','df874c','645083'][(i*3+j*2+k*5)%7]
                    h=.183+.026*((k+i*3+j)%4)
                    u.box(0,0,h/2,.151,.207,h,c)
                    u.box(0,-.104,.665*h,.134,.009,.048,'f8ebdd')
                    u.box(0,-.109,.647*h,.084,.005,.014,'8d4e36')
                    u.box(0,-.106,.201*h,.087,.011,.031,'e6b771')

def posters(q):
    a=q.at(-3.219,2.475,0,pi/2,room='食品展区',name='黑色窄框 · 成果展板',role='sign')
    for i,label in enumerate(['包装工程','生物工程','食品质量与安全']):
        x=(i-1)*1.273
        a.box(x,-.045,1.412,1.267,.075,2.703,'27272a','metal')
        a.plaque(x,-.091,1.415,1.186,2.609,label,'f8f6f3','b62b31',kind='ill/achievements/'+str(i))
    product_shelf(a.at(.249,-.402,name='米色食品样品柜',role='furniture'))
    # The reverse view from the registration desk shows honours along the other wall.
    b=q.at(3.204,2.529,0,-pi/2,room='展台对面',name='靠墙奖杯架',role='furniture')
    b.wall(0,-.206,.344,3.511,.374,.688,'d1b791','wood')
    b.box(0,-.21,.7,3.546,.433,.038,'e9d2a8','wood')
    for k in range(6):
        x=(k-2.5)*.572
        b.box(x,-.411,.356,.559,.027,.603,'dfc7a2','wood')
        b.box(x,-.432,.603,.176,.021,.018,'827667','metal')
        linked(b.at(x,-.232,.719,name='陈列奖杯 '+str(k+1),role='detail'),'cup',trophy,23)
    for k in (-1,1):
        u=b.at(k*.807,-.049,1.922,name='墙面荣誉框',role='detail')
        u.box(0,0,0,1.409,.056,.707,'54524c','metal')
        for j in range(4):
            u.box((j-1.5)*.333,-.044,0,.305,.037,.589,'ede3ca')
            u.box((j-1.5)*.333,-.065,.152,.204,.011,.061,'af5840')
    for i,y in enumerate([1.473,2.287,3.071]):
        event_chair(q.at(2.314,y,0,-pi/2,room='前厅等候区',name='黑色金属椅 '+str(i+1),role='seat'),'front'+str(i+1))

def office(q):
    # East wall return and a short run of worktops; no invented locked rooms.
    b=q.at(0,8.681,0,room='后排办公区',name='易网情深 · 蓝字墙',role='sign')
    lettering(b,-.262,-.016,2.353,1.262,.243,'易网情深','2a3c83',.022,'1f2d72',track=212)
    b.plaque(-.236,-.019,1.861,3.534,.229,'华南农业大学食品学院','e8e5db','4a6b91')
    a=q.at(-3.174,6.724,2.681,pi/2,name='侧墙空调',role='appliance')
    a.box(0,-.091,0,1.104,.213,.312,'f4f4eb')
    a.box(0,-.198,-.08,1.074,.014,.101,'676866')
    a.box(0,-.215,-.079,1.018,.02,.021,'daddd8')
    a.box(.427,-.205,.025,.033,.014,.022,'88aeb3','light')
    for i in (1,-1):
        b=q.at(i*2.619,7.564,0,-i*pi/2,room='后排办公区',name='办公桌与活动柜',role='furniture')
        b.wall(0,0,.368,1.772,.716,.736,'dddeda')
        b.box(0,0,.746,1.802,.738,.037,'debe8c','wood')
        for j in (-1,1):
            for k in range(3):
                b.box(.604*j,-.368,.135+k*.226,.494,.027,.218,'e9ebe1')
                b.box(.604*j,-.392,.18+k*.226,.162,.035,.023,'807d73','metal')
        b.box(0,-.379,.357,.695,.024,.689,'98968c')
        b=b.at(.018,.181,.766,name='桌上文件盒',role='detail')
        for j in range(6):
            b.box(.286+.079*j,0,.15,.069,.261,.302,('225988','386e8c','8babae','53948e')[j%4])
            b.box(.286+.079*j,-.134,.178,.049,.012,.138,'f4f1e6')
        event_chair(q.at(1.155*i,7.662,0,i*pi*.182,room='后排办公区',name='黑色办公椅',role='seat'),'office'+str(2+i))
    # Seen through the left door in the 2026 registration photo.
    a=q.at(-2.503,6.061,0,room='后排办公区',name='木质靠背长椅',role='seat')
    for i in [-1,1]:
        for k in (-1,1):a.box(.514*i,.193*k,.217,.068,.068,.437,'936941','wood')
        a.box(.513*i,.19,.682,.059,.066,.507,'a77841','wood')
    for j in range(5):a.box(0,-.195+j*.096,.426,1.268,.092,.051,'be8d4c','wood')
    for j in range(3):a.box(0,.164,.593+.122*j,1.253,.048,.097,'c29352','wood')
    a.site.bench(a,'wood',1.249,.476,.451,2)
    for i in (-1,1):
        a=q.at(2.716,5.474+.623*i,0,-pi/2,room='后排办公区',name='白色窄格屏',role='wall')
        for j in range(-2,3):
            a.wall(j*.124,0,1.117,.081,.11,2.234,'e5e1d9')

def studio(reg):
    v=Venue(reg,'sichuangfood','启林南 36 栋 · 食品学院社区活动室','qilin_south','1159609640',['QN-012'],
       '食品学院公告定位36栋。2025年11月同框照片确认蓝门紧邻生科黄门左侧。两室相对位置可信，开间、进深和街面高程为试配。门头参考2026正照，室内综合2020至2026迎新照片。','food.py')
    q=v.frame(*BASE,pi,room='食品学院街面')
    apron(q,HALF,BASE[2],-.333,-.089,(-1,))
    connection(q);doors(q)
    a=q.at(room='食品学院前厅')
    envelope(a);divider(a);posters(a);office(a)
    front=q.anchor('front','启林南 36 栋 · 食品学院门前',[DOOR,-4.861,-.198],[DOOR,.34,1.504])
    inside=q.anchor('food','食品学院 · 社区活动室',[-.439,1.483,.051],[-.439,4.309,1.398])
    camera(q,'food','entryhood',[1.493,-9.314,1.434],[1.493,-.046,1.385],42)
    camera(q,'food','foodgate',[.015,-7.972,1.603],[.015,.61,1.969],45)
    camera(q,'food','pair',[3.784,-11.883,1.617],[3.784,-.174,1.915],45)
    camera(q,'food','both',[8.526,-8.219,1.57],[3.631,.141,1.962],53)
    camera(q,'front','foodinside',[DOOR,.364,1.546],[-1.039,4.556,1.271],75)
    camera(q,'front','counter',[.406,1.735,1.568],[-2.56,2.649,1.366],65)
    camera(q,'front','towork',[.042,2.108,1.495],[.042,5.245,1.285],72)
    camera(q,'front','insideout',[-.179,3.772,1.588],[-.594,.157,1.361],73)
    camera(q,'front','office',[1.83,4.988,1.526],[-.377,7.857,1.313],70)
    def route(name,suffix,*pts):
        start(v.routes,q,name,suffix,['sichuangfood-floor'])
        via(v.routes[name],q,*pts)
    path=[(DOOR,-.49),(DOOR,1.344)]
    route('food-in','front',*path,inside,(.07,3.068),(2.043,3.886),(2.043,5.249),(.187,5.783),(.013,7.556))
    route('food-out','food',*reversed(path),front)
    for i,y in enumerate([1.473,2.287,3.071]):
        name='food-seat'+str(i+1)
        route(name,'food',(1.547,1.49),(1.57,y))
        v.routes[name]['seat']=v.host+'.seat.front'+str(i+1)+'.s1'
    route('food-wood','front',*path,(-2.037,3.299),(-2.037,5.385),(-2.307,5.393))
    v.routes['food-wood']['seat']=v.host+'.seat.wood.s1'
    for k in (-1,1):
        ident='office'+str(2+k)
        name='food-'+ident
        route(name,'food',(.07,3.068),(2.043,3.886),(2.043,5.249),(.187,5.783),(.012,6.644),(k*1.54,7.03))
        v.routes[name]['seat']=v.host+'.seat.'+ident+'.s1'
    route('food-wood2','front',*path,(-2.037,3.299),(-2.037,5.385),(-2.779,5.393))
    v.routes['food-wood2']['seat']=v.host+'.seat.wood.s2'
    # Start in Life Sciences, leave by its glass door and walk the whole way into Food Science.
    name='door-to-door'
    r=v.routes[name]={'from':'district.sichuang36.life','via':[],'require':['sichuang36-floor','sichuangfood-floor']}
    via(r,v.frame(*life.ORIGIN,pi),(-.037,1.374),(-.677,1.006),(life.DOOR,.814),(life.DOOR,-2.236))
    via(r,q,(3.811,-2.319),(DOOR,-2.319),*path,inside)
    v.install(False)
    return v
