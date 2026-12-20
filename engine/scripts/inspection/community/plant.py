# SPDX-License-Identifier: MIT
"""Plant Protection, 33. PROVISIONAL FIT ONLY.

The host number, uses and visible details have separate sources. The open-air corridor across
the court suggests a south-facing return. Neither the bay nor the adjacency of the interview
nook and study room can be read off the photographs. Do not promote this fit implicitly.
"""
from locations_local import *
from graphics import lettering
from survey_cut import walled_bay
from life import pot

# Between two *existing* pairs of WSP columns, clear of the host's broad entry. No extra staircase.
CENTRE=(954.345,-8.324,-147.94)
WIDTH=7.09
CUT=[[CENTRE[0]-WIDTH*.5,-9.72,-157.315],[CENTRE[0]+WIDTH*.5,-5.316,-145.08]]
BLUE='75bccb'
JADE='207358'
LEMON='f0bb55'
SOFFIT='dfcda4'
RIM='a7aaa6'
TILE='e6e4da'
EDGE='636664'

def leaves(q):
    q.pole(0,0,0,.153,.239,'a45338','stone',n=14,top=.211)
    q.pole(0,0,.227,.215,.044,'ab5f43','stone',n=14)
    q.pole(0,0,.265,.186,.012,'523824','soil',n=14)
    # Glossy broad leaves with raised ribs and a slightly rolled edge.
    for j in range(19):
        a=q.at(0,0,.275,j*2.399)
        height=.873-.024*j+.038*sin(2.6*j)
        length=.266+.051*cos(9*j)
        base=.082+j*.004
        a.bar([.006,0,0],[.004,base,height],.008,.009,'43662c','paint')
        def at(t,s):
            return [s*.067*sin(t*pi)**.72+.034*t*t*sin(3*j),base+length*t,
                    height+.128*sin(t*pi*.872)-.13*t*t-.029*abs(s)*sin(t*pi)]
        for k in range(6):
            for side in (-1,1):
                pts=[at((k+i)/6,side*f)for i,f in [(0,0),(0,1),(1,1),(1,0)]]
                if side<0:pts=pts[::-1]
                c=['476b33','58813c','79a336','35552c','588d4a'][(j*2+k//4+side)%5]
                a.quad(pts,c)
            a.bar(at(k/6,0),at((k+1)/6,0),.002,.002,'91a755','paint')

def sign_wall(s):
    # Zi Bao 2024 gallery, shots 33–36. These are five separately mounted signs,
    # a two-column title and a hexagonal motif on a wall perpendicular to the courtyard.
    b=s.part('社区服务中心 · 五级标识','sign')
    b.wall(0,0,1.279,2.477,.083,2.537,'f6f5ed')
    b.box(-.588,-.049,1.27,1.161,.035,2.487,'f3f5ef')
    b.plaque(-.598,-.071,2.335,.995,.173,'华南农业大学   |   植物保护学院','f3f5ef','165e49')
    for i,(bg,text,small)in enumerate([
        ('1975aa','植物保护学院','学生社区服务中心'),
        ('278c96','植物保护学院社区党建工作站',''),
        ('2d7859','植物保护学院学业互助中心',''),
        ('719e41','共青团华南农业大学','植物保护学院委员会'),
        ('236e68','植物保护学院学生会','')]):
        pos=1.984-i*.389
        u=b.at(-.59,-.076,pos,name='学院分牌 · '+text+small)
        u.box(0,0,0,1.039,.021,.354,bg)
        if small:
            u.plaque(0,-.012,.063,.947,.139,text,bg,'f4f8ee')
            u.plaque(0,-.012,-.067,.947,.142,small,bg,'f4f8ee')
        else:
            u.plaque(0,-.012,0,.972,.129,text,bg,'f6f8f4')
    a=s.part('植物保护学院思创空间 · 蓝绿色双列立体字','sign')
    for i,caption in enumerate(('植物保护学院','思创空间')):
        for j,ch in enumerate(caption):
            lettering(a,.158+.307*i,-.078,2.024-j*.314,.279,.264,ch,BLUE,.029,'4498a4')
    a.box(.711,-.054,1.982,.134,.022,.352,'60b8c5')
    a.plaque(.71,-.068,1.986,.093,.302,'简介','60b8c5','ffffff',kind='vertical')
    a.pipe([.814,-.065,1.814],[.814,-.047,1.814],.045,'eece61',n=14)
    for i in range(2):
        x=.976+i*.114;z=2.046-i*.095
        if i==1:a.pipe([x,-.063,z],[x,-.047,z],.096,'5bb6ca',n=6)
        else:
            p=[[x+.09*cos(j*tau/6),-.06,z+.09*sin(j*tau/6)]for j in range(7)]
            for p0,p1 in zip(p,p[1:]):a.bar(p0,p1,.009,.006,'6eafc1','paint')
    a.box(.906,-.053,2.164,.302,.009,.006,BLUE)
    # Short, verified terms rather than a made-up transcription of the obscured small print.
    for i,caption in enumerate(['党建团建','师生交流','文化活动','学业互助','生活服务']):
        a.plaque(1.038-i*.079,-.054,1.607,.051,.278,caption,'f6f5ed','689eae',kind='vertical')

def clear_leaf(s,length,hardware=False):
    s.wall(0,0,1.232,length,.021,2.434,'adbec0','pane')
    s.box(0,0,.033,length,.033,.038,'969b99','metal')
    if hardware:
        x=.372*length
        for i in (-1,1):
            s.pipe([x,.078*i,.715],[x,.078*i,1.548],.012,'bdbdb6',n=12)
            for z in (.755,1.509):s.bar([x,0,z],[x,.078*i,z],.022,.021,'aaa79f')
        for z in [.067,2.392]:
            s.box(-length*.5+.087,0,z,.169,.041,.067,'959698','metal')
    else:
        s.box(0,0,2.433,length,.043,.046,'a2a5a4','metal')

def study_decal(s):
    # The name reads back-to-front through the fixed glazing in the orientation album.
    # Layered vinyl, a curved seedling and a white rim. Full door width stays clear.
    a=s.at(-.645,-.012,0,room='真格自习室',name='玻璃门贴 · 真格自习室',role='sign')
    for x,z,r in [(-.095,1.779,.108),(.074,1.668,.133),(-.074,1.629,.109)]:
        a.pipe([x,-.006,z],[x,0,z],r,'f6f3eb','paint',n=23)
    for i,ch in enumerate('真格'):
        lettering(a,-.091+i*.17,-.011,1.795-i*.127,.163,.17,ch,'65a9b8',.004,'669491')
    a.plaque(-.096,-.01,1.619,.163,.072,'自习室','76aeb4','fffdf4')
    a.box(-.064,-.004,1.171,.234,.005,.361,'f3f2ed')
    a.pipe([-.064,-.006,1.351],[-.064,-.002,1.351],.117,'f3f2ed','paint',n=23)
    for side,z in [(1,1.041),(-1,1.143),(1,1.239)]:
        u=np.array([-.071,-.011,z])
        t=u+[.083*side,0,.132]
        a.quad([u,u+[.016*side,0,.073],t,t+[-.019*side,0,-.073]],'81ae65')
        a.quad([u,u+[.0,0,.049],t,u+[.016*side,0,.073]],'b1cd76')
    a.box(-.064,-.016,1.02,.268,.008,.071,'d8d9b8')
    a.box(-.064,-.016,1.049,.295,.011,.017,'dae6c7')

def entrance(s):
    v=s.part('一层外廊 · 浅木吊顶','wall')
    v.box(0,-.981,2.775,WIDTH,2.216,.454,'cfbf9d','wood',grid={1:.23})
    for i in range(28):
        v.box(0,-1.96+i*.074,2.527,WIDTH-.004,.063,.042,'e3d0aa'if i%3 else 'ebd7ae','wood')
    for i in range(4):
        v.box(0,-2.108,2.574+i*.104,WIDTH-.003,.068,.063,'debf86','wood')
        v.box(0,-2.065,2.549+i*.104,WIDTH-.025,.033,.024,'7e6a53','metal')
    for j in range(2):
        for x in [-2.187,-.878,.951,2.237]:
            v.box(x,-1.512+j*.997,2.493,1.129,.123,.035,'f2f3e4','light')
    # Retain the actual centre column position, with tile joints and a dark skirting.
    b=s.part('外廊方砖柱与勒脚','column')
    for x,w in [(0,.34),(-WIDTH*.5+.053,.097),(WIDTH*.5-.053,.097)]:
        b.wall(x,-1.686,1.266,w,.367,2.537,'e3e1d8','stone')
        b.box(x,-1.687,.086,w+.033,.393,.172,'767979','stone')
        for i in range(20):
            b.box(x,-1.871,.187+i*.118,w,.006,.004,'c1bcb3')
    b=s.part('禁停圆牌 · 白砖墙','sign')
    b.box(3.043,-.136,1.499,.353,.029,.484,'f2f1ea')
    b.pipe([3.043,-.165,1.55],[3.043,-.15,1.55],.139,'b12a29',n=32)
    b.pipe([3.043,-.169,1.55],[3.043,-.166,1.55],.116,'eeefe9',n=32)
    b.plaque(3.043,-.173,1.551,.142,.147,'停','eeefe9','242828')
    b.bar([2.952,-.183,1.65],[3.133,-.183,1.448],.026,.016,'b32c29','paint')
    b.plaque(3.043,-.162,1.361,.305,.066,'门前禁止停车','f2f1ea','353738')
    linked(s.at(3.08,-2.209,name='阔叶盆栽',role='plant'),'plant-foyer',leaves,32)
    b.box(3.08,-2.209,.205,.374,.371,.41,None,hit='shell')
    # The side of the next bay has the reception sign, not a new coloured shopfront.
    sign_wall(s.at(3.387,-1.284,0,-pi/2,room='服务中心外廊'))
    a=s.part('地弹簧玻璃入口 · 外开双扇','entry')
    study_decal(s)
    for k in (-1,1):
        c=k*1.609
        a.box(c,0,.018,2.385,.091,.036,'a6a7a1','metal')
        a.wall(c,0,2.503,2.409,.191,.101,'d4c6ac')
        a.box(c,-.091,2.452,2.409,.046,.028,'8c8c84','metal')
        for j in (-1,1):
            clear_leaf(a.at(c+j*.965,0,name='入口边玻',role='window'),.447)
            leaf=a.at(c+j*.739,0,0,-j*pi/2).at(-.365*j,0,0,pi if j==1 else 0)
            clear_leaf(leaf,.733,True)
            if k>0:
                leaf.box(0,0,.557,.731,.023,.96,'aab4ad','pane')
                leaf.box(0,.013,1.043,.731,.002,.017,'d0d2cc')
    for c,w in [(-3.178,.723),(0,.818),(3.178,.723)]:
        a.wall(c,0,1.274,w,.259,2.555,'e9e8df')
        a.box(c,-.136,.062,w,.025,.124,'7d8385','stone')
        for i in range(21):a.box(c,-.132,.15+i*.114,w,.007,.004,'c8c9bf')
        for i in range(5):a.box(c+(i-2)*.117,-.132,1.298,.004,.007,2.353,'c5c7bd')
    a=s.at(.025,-.177,.099,name='山形展示板 · 深绿底与资料槽',role='furniture')
    a.box(0,0,.796,.729,.086,1.592,'285040')
    a.box(0,-.062,.742,.692,.042,1.454,'385343')
    a.put([[[-.366,-.061,1.589],[.366,-.061,1.589],[0,-.061,1.985]]],'294935')
    for k in (-1,1):
        a.bar([.372*k,-.078,1.546],[0,-.078,1.994],.029,.033,'ebe7d5')
        a.box(.359*k,-.079,.783,.025,.027,1.581,'ebe7d5')
    for i in range(8):a.box(0,-.109,.205+i*.141,.685,.077,.014,'c4c9c5','metal')
    a.box(0,-.109,1.408,.46,.045,.049,'c4c9c5','metal')
    for j in (0,2,5):
        for i in (0,1,2):
            c=['d0c5a6','c0ccb7','d4ddd8'][(j+i)%3]
            p=a.at((i-1)*.218,-.109,.207+j*.141,0,name='资料架折页')
            p.box(0,0,.051,.189,.011,.097,c)
            p.box(.0,-.009,.076,.162,.009,.016,'356557')
    a.box(0,-.064,.787,.743,.161,1.653,None,hit='shell')

def hall(s):
    # Draw floor and joints apart from the single walkable contact.
    a=s.part('浅色通体砖 · 外廊与室内同标高','floor')
    a.slab(0,3.663,0,WIDTH,11.402,1.411,TILE,pitch=.161)
    tile_lines(a,0,3.67,0,6.885,11.359,.602,'bcbab2')
    # Short apron across the court-side drain in the group photo. No canal, kerb or hidden step.
    b=s.part('沟盖板与院内混凝土地坪','entry')
    x0=-WIDTH/2;x1=WIDTH/2
    def level(x,y):
        t=(y+3.19)/1.159
        z0=-.055-.052*max(0.,x/3.545)
        if y< -3.19:
            a=max(0.,x/3.545)
            z0=float(np.interp(-y,[3.19,4.69,5.94,7.44],[z0,-.013-.048*a,.025-.055*a,.048-.044*a]))
            t=0
        return np.array([x,y,z0*(1-t)])
    for k in range(12):
        lo=x0+WIDTH*k/12;hi=x0+WIDTH*(k+1)/12
        for n,(y,r) in enumerate([(-7.44,-5.94),(-5.94,-4.69),(-4.69,-3.19)]):
            p=[level(lo,y),level(hi,y),level(hi,r),level(lo,r)]
            b.quad(p,'c4bcae' if (n+k//4)%2==0 else 'c2baae','stone','floor')
            if k%4==0:b.bar(level(lo,y),level(lo,r),.014,.005,'9f958b','stone')
            if not n:
                b.quad([p[0],p[1],p[1]-[0,0,.108],p[0]-[0,0,.108]],'a79f90','stone')
        if k in (0,11):
            x=lo if k==0 else hi
            ys=[-7.44,-5.94,-4.69,-3.19,-2.031]
            for y,r in zip(ys,ys[1:]):
                u=level(x,y);v=level(x,r)
                b.quad([u,v,v-[0,0,.421],u-[0,0,.421]],'b0a89e','stone')
        for y,r in [(-3.19,-2.48),(-2.48,-2.303),(-2.303,-2.031)]:
            p=[level(lo,y),level(hi,y),level(hi,r),level(lo,r)]
            b.quad(p,'bcb6ab'if y!=-2.48 else '72716b','stone','floor')
            if y==-2.48:
                for j in range(7):
                    x=lo+(j+.5)*(hi-lo)/7
                    b.bar(level(x,y)-[0,0,.005],level(x,r)-[0,0,.005],.046,.021,'aaa798','stone')
    a=s.part('架空层 · 侧墙与顶板','wall')
    a.box(0,4.516,2.839,WIDTH,9.697,.334,'eeece6',hit='shell',grid={1:.331})
    for k in (-1,1):
        a.box(3.439*k,4.646,1.321,.209,9.418,2.698,'eeece5',hit='shell',grid={3 if k<0 else 5:.25})
        a.box(k*3.326,4.63,.067,.016,9.114,.134,'8a8884','stone')
    a.box(0,9.246,1.335,WIDTH,.226,2.688,'e7e6db',hit='shell',grid={2:.249})
    a.wall(.012,4.226,1.328,.117,8.347,2.659,'e6e7e1')
    a.box(.04,4.337,2.527,.39,8.653,.278,'e2e3de')
    a=s.part('长条日光灯 · 双吊杆','lighting')
    for i in (-1,1):
        for j in range(5):
            y=1.071+j*1.789
            x=1.65*i+.585*(1 if j%2 else -1) if i<0 else 1.612
            for k in (-1,1):a.pole(x+.435*k,y,2.482,.006,.185,'797e7a',n=6)
            a.box(x,y,2.455,1.021,.188,.06,'8d9597' if i<0 else 'dadad5','metal')
            a.box(x,y,2.421,.993,.163,.019,'f4fbf3','light')
    a=s.at(-3.321,4.871,0,pi/2,room='真格自习室',name='白板 · 窄铝边与笔槽',role='furniture')
    a.box(0,-.015,1.421,2.412,.047,1.224,'a2a6a5','metal')
    a.box(0,-.044,1.422,2.36,.02,1.173,'f6f6f3')
    a.box(0,-.071,.816,2.321,.073,.016,'909598','metal')
    for i,c in enumerate(['1e3140','313738','46829d']):a.box(.694+.16*i,-.069,.835,.119,.013,.015,c)
    b=a.at(1.753,-.062,1.631,name='真格自习室管理规定',role='sign')
    b.box(0,0,0,.563,.03,.839,'e7eae4')
    b.plaque(0,-.017,0,.553,.827,'真格自习室管理规定','efede9','5b8b84',kind='ill/study')
    for i in (-1,1):
        for j in (-1,1):b.pipe([.259*i,-.03,.394*j],[.259*i,0,.394*j],.009,'9b9e96',n=7)
    b=a.at(0,-.012,2.449,name='沿墙管槽',role='detail')
    b.box(0,0,0,7.652,.061,.072,'ddded4')
    c=s.at(-.954,9.101,1.594,room='真格自习室',name='软木留言板与便签',role='sign')
    c.box(0,0,0,1.304,.079,.913,'bba380','wood')
    c.box(0,-.044,0,1.249,.012,.857,'b78959','wood')
    for j in range(48):
        x=(j%9-4)*.132+.021*cos(21.7*j)
        z=(j//9-2.5)*.142+.016*sin(1.7*j)
        ang=.22*sin(j*4.13)
        d=c.at(x,-.055,z)
        points=[[.047*u*cos(ang)-.035*v*sin(ang),0,.047*u*sin(ang)+.035*v*cos(ang)]for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        d.quad(points,['f4efb5','d2e3c2','e4dabd','edc5bd','cee1e0'][j%5])
        d.box(0,-.005,.024,.008,.009,.009,'b38559')
    b=s.at(-.959,9.049,2.388,room='真格自习室',name='白色分体空调与外壳管线',role='appliance')
    b.box(0,0,0,1.079,.246,.276,'eeefe8')
    b.box(0,-.123,-.081,1.037,.025,.073,'6b7273')
    b.box(0,-.153,-.079,1.027,.057,.014,'e8e8dc')
    b.bar([.522,0,.009],[.891,0,-.111],.037,.037,'dddbce')
    b=s.at(-2.426,8.888,room='真格自习室',name='靠墙灰色文件柜',role='furniture')
    b.wall(0,0,.83,1.536,.469,1.66,'c9cccc','metal')
    for x in (-.56,-.187,.187,.56):
        b.box(x,-.239,.848,.362,.029,1.58,'dde1df')
        b.box(x,-.261,.76,.016,.042,.213,'575e60')
        b.box(x,-.261,1.275,.297,.018,.551,'8d9b9b')
    for x in (-.61,-.25):linked(b.at(x,-.079,1.661,name='小盆栽',role='plant'),'desk-pot',pot,19)
    # Only the first two characters are legible above the cabinet.
    lettering(b,-.223,-.097,2.039,.439,.219,'真格','bd3438',.032,'7c3933',track=132)
    b.box(-.223,.027,2.039,1.191,.163,.395,'ebeae3')
    # Only a book motif in the space hidden in the photo, no invented name.
    for side in (-1,1):
        page=[[.184,-.074,1.968],[.184,-.074,2.074],[.184+.128*side,-.074,2.096],[.184+.128*side,-.074,1.99]]
        b.quad(page if side<0 else page[::-1],'d37f6c')
        b.bar([.184,-.075,1.932],[.184+.138*side,-.075,1.959],.011,.014,'a73c30','paint')
    # Pale frosted glass with tiny butterfly silhouettes, visible at the edge of photo 23.
    a=s.at(-3.327,7.745,0,pi/2,room='真格自习室',name='磨砂玻璃 · 蝶形标贴',role='window')
    for j in (-1,1):
        a.box(j*.485,-.01,1.325,.964,.026,2.598,'cecfca')
        a.box(j*.485,-.026,.809,.964,.007,1.531,'b5bdbb')
        a.box(j*.485,-.035,1.583,.964,.007,.017,'e6e8e4')
        a.box(j*.057,-.064,.954,.016,.094,.214,'5e6868','metal')
        for k in (-1,1):
            x=j*.455;z=1.762+j*.081
            a.quad([[x,-.045,z],[x+.07*k,-.045,z+.045],[x+.052*k,-.045,z-.013],[x+.03*k,-.045,z-.049]],'555b5a')
    for x in (-.984,0,.984):a.box(x,-.021,1.306,.025,.046,2.611,'868b8b','metal')
    a=s.at(1.719,9.087,1.542,room='接待空间',name='后窗 · 高横档与大格栅',role='window')
    a.box(0,0,0,2.081,.069,1.927,'949c93','metal')
    a.box(0,-.038,0,1.991,.021,1.854,'c9d6c8')
    for i in range(9):a.box((i-4)*.216,-.081,.0,.022,.044,1.899,'838680','metal')
    for z in (-.713,.182,.63):a.box(0,-.108,z,2.023,.051,.027,'868984','metal')
    a=s.at(3.319,4.613,0,-pi/2,room='接待空间',name='白砖缝与铝框窄扇',role='wall')
    for i in range(16):a.box(0,0,.193+i*.148,8.98,.01,.003,'dedcd5')
    for i in range(30):a.box(-4.332+.298*i,0,1.281,.003,.01,2.297,'dedcd5')
    for i in range(4):
        x=-1.959+1.035*i
        a.box(x,-.024,1.335,1.031,.056,2.646,'d9dbd2')
        a.box(x,-.057,1.755,.986,.018,1.503,'b9c2b3','pane')
        a.box(x,-.079,.99,1.031,.025,.033,'90948a','metal')
        a.box(x+.511,-.079,1.331,.027,.024,2.648,'939889','metal')
        a.box(x+.468*(-1)**i,-.116,.994,.017,.084,.284,'8f9086','metal')
        a.box(x,-.061,.469,1.031,.007,.898,'bfc9c3')
    a=s.at(.369,7.706,0,pi/2,room='接待空间',name='浅木资料柜',role='furniture')
    a.wall(0,0,.888,2.336,.48,1.776,'b48e66','wood')
    for i in range(6):
        x=(i-2.5)*.376
        a.box(x,-.242,.89,.367,.046,1.685,'cfa97a','wood')
        a.box(x+.116*(-1)**i,-.281,.795,.019,.056,.234,'626861','metal')

def stool(s):
    s.pole(0,0,.418,.193,.039,'dda66a','wood',n=20,top=.196)
    s.pole(0,0,.401,.18,.021,'968670','metal',n=16)
    for i in range(4):
        a=s.at(0,0,0,tau*i/4+.785)
        a.pipe([0,.171,.021],[0,.132,.416],.01,'b6babb',n=7)
    for j in range(16):
        s.pipe([.167*cos(tau*j/16),.167*sin(tau*j/16),.024],
               [.167*cos(tau*(j+1)/16),.167*sin(tau*(j+1)/16),.024],.009,'8e918d',n=6,caps=False)

def tables(q):
    v=q.site
    # Freestanding tables in the glassed hall, with the same type of small metal stool
    # as the one visible through the reception frame. Seat count is a game layout.
    for i in range(3):
        d=q.at(-2.682,2.565+i*1.512,room='真格自习室',name='黄面自习桌 '+str(i+1),role='furniture')
        d.wall(0,0,.751,.702,1.489,.047,'edbe52','wood')
        d.box(0,0,.709,.691,1.486,.041,'42372e','metal')
        d.box(0,0,.349,.613,1.388,.696,None,hit='shell')
        for x in (-.291,.291):
            for y in (-.682,.682):
                d.box(x,y,.357,.032,.034,.714,'383432','metal')
            d.box(x,0,.323,.022,1.385,.028,'41382d','metal')
        d.box(-.283,.0,.944,.015,1.423,.342,'e3e4db')
        for y in (-.674,.66):d.box(-.283,y,.81,.067,.03,.066,'adb1ad','metal')
        for x in [-.157,.039]:
            d.box(x,-.458,.779,.169,.249,.008,'e9e6d9',rot=x*.324)
        d.pipe([-.066,.099,.781],[-.103,.226,.781],.005,'373c41',n=7)
        p=d.at(1.116,.0,0,-pi*.227,name='原木圆凳 '+str(i+1),role='seat')
        linked(p,'study-stool',stool,34)
        v.bench(p,'study'+str(i+1),.361,.359,.457)
    for j,y in enumerate([2.376,4.113,5.73]):
        d=q.at(.704,y,0,pi/2,room='接待空间',name='木面圆凳 '+str(j+1),role='seat')
        linked(d,'study-stool',stool,34)
        v.bench(d,'guest'+str(j+1),.361,.359,.457)
    a=q.at(2.787,2.466,room='接待空间',name='管脚小桌',role='furniture')
    a.wall(0,0,.669,.651,.595,.029,'dfdcd2')
    for k in (-1,1):
        for t in (-1,1):a.pole(.289*k,t*.234,.012,.014,.641,'b2b6b2',n=8)
    a.box(0,0,.343,.602,.583,.661,None,hit='shell')
    a.box(0,-.16,.683,.224,.164,.014,'eeeade')
    a.pole(.196,.072,.685,.032,.166,'b7d3cd','paint',n=10)
    a.pole(.196,.072,.85,.017,.02,'93ad60','paint',n=10)

def studio(reg):
    v=Venue(reg,'sichuangplant','启林南 33 栋 · 植保思创空间（试位）','qilin_south','1159609641',['QN-009'],
        '预审，勿据此标注门牌。学院通知确认楼号，2024官微确认场景。朝向依据对侧开放外廊推测。具体柱跨、房深、两区次序和凳位待核。','plant.py')
    print('33 provisional cut',walled_bay(v,'qilin-south-33',CUT),flush=True)
    s=v.frame(*CENTRE,0,room='植保南院试位')
    entrance(s);hall(s);tables(s)
    a=s.anchor('front','启林南 33 栋 · 植保门前试位',[1.609,-5.989,-.005],[1.609,-.485,1.424])
    b=s.anchor('hall','植保思创空间 · 接待区试位',[1.644,1.543,.044],[1.59,7.832,1.401])
    c=s.anchor('study','真格自习室 · 试位',[-1.644,1.319,.044],[-1.489,6.535,1.403])
    camera(s,'hall','facade',[.271,-7.891,1.577],[.272,-.61,1.504],42)
    camera(s,'front','plantgate',[-2.182,-5.843,1.545],[.051,-.38,1.379],60)
    camera(s,'front','porch',[-1.49,-5.538,1.56],[1.373,-.241,1.258],58)
    camera(s,'study','sign',[.868,-1.303,1.437],[3.339,-1.303,1.412],58)
    camera(s,'study','interview',[1.252,-.854,1.435],[3.339,-1.281,1.433],50)
    camera(s,'front','reception',[1.572,-2.866,1.434],[1.656,1.148,1.355],56)
    camera(s,'front','plantdesk',[-1.484,.79,1.498],[-1.784,5.126,1.371],65)
    camera(s,'front','board',[-.667,4.671,1.327],[-3.146,5.573,1.414],65)
    camera(s,'front','cork',[-1.259,5.989,1.444],[-1.838,8.998,1.468],65)
    camera(s,'front','return',[-1.294,4.233,1.33],[-1.877,0,1.373],67)
    camera(s,'hall','court',[.959,-2.157,1.492],[.568,-11.918,2.541],59)
    def go(name,origin,*points):
        start(v.routes,s,name,origin,['sichuangplant-floor'])
        via(v.routes[name],s,*points)
    right=[(1.609,-1.171),(1.609,.911)]
    left=[(-1.609,-1.171),(-1.609,1.126)]
    go('plant-in','front',*right,b,(1.719,7.81))
    go('plant-out','hall',*reversed(right),a)
    go('plant-court','hall',*reversed(right),(1.608,-2.986),(-1.609,-2.933),*left,c,(-.682,1.443),(-.682,7.039))
    go('plant-study','front',(1.615,-3.04),(-1.609,-3.016),*left,c)
    for j,y in enumerate([2.376,4.113,5.73]):
        name='plant-guest'+str(j+1)
        go(name,'hall',(1.428,y))
        v.routes[name]['seat']=v.host+'.seat.guest'+str(j+1)+'.s1'
    for j in range(3):
        name='plant-stool'+str(j+1)
        go(name,'study',(-.684,1.297),(-.684,1.861+j*1.512),(-1.978,1.911+j*1.512))
        v.routes[name]['seat']=v.host+'.seat.study'+str(j+1)+'.s1'
    v.install('partial')
    return v
