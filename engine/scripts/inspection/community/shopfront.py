# SPDX-License-Identifier: MIT
"""Qilin South. Each object is a separate local-space facade study, never a row of inferred neighbours."""
from study import Survey
from joinery import *
from graphics import lettering

# per-door variations from BV14t411c7Er at 08:05, 08:07, 08:20, 08:24 and 08:29.
# Width and height are modelling parameters in metres, not measurements.
FRONTS={
 'scocean':('海洋学院','College of Marine Sciences','294791',6.49,2.69,.21,'marine'),
 'scforest':('林学与风景园林学院','College of Forestry and Landscape Architecture','ebc238',6.98,2.807,-1.427,'leaf'),
 'scelectronics':('电子工程学院','College of Electronic Engineering','26529e',7.15,2.926,-.21,'chip'),
 'scwater':('水利与土木工程学院','College of Water Conservancy and Civil Engineering','edbb32',6.89,2.784,-1.411,'arch'),
 'scengineering':('工程学院','College of Engineering','25418a',6.18,2.717,-1.336,'gear')
}
ENAMEL='eeece3'
TITLE='193477'
STEEL='9a9c96'
GLASS='9cbcbf'

def line(q,pts,c,w=.006,y=-.002):
    # Thin cut vinyl on a vertical glass surface. No extra occluder or large transparent plane.
    u=np.array(pts);d=np.diff(u,axis=0)
    edge=unit(np.vstack([d[0],d[1:]+d[:-1],d[-1]]))
    vectors=np.column_stack([-edge[:,1],edge[:,0]])*w*.5
    for a,b in zip(range(len(u)-1),range(1,len(u))):
        p=u[a]+vectors[a];r=u[b]+vectors[b]
        v=u[a]-vectors[a];t=u[b]-vectors[b]
        q.quad([[x,y,z]for x,z in [p,v,t,r]],c)

def badge(q,symbol):
    # Original subject pictograms. No traced or copied institutional seal.
    for i,(r,c)in enumerate([(.284,'8c8e8b'),(.271,'f8f6ee'),(.227,'314875'),(.213,'f4f4ed')]):
        q.pipe([0,-.012*i,0],[0,.010-.012*i,0],r,c,'paint',n=40)
    tone='205d47'if symbol=='leaf'else '264677'
    q=q.at(0,-.038)
    for j in range(18):
        a=tau*j/18
        q.pipe([.246*cos(a),-.002,.246*sin(a)],[.246*cos(a),0,.246*sin(a)],.006,tone,'paint',n=6)
    def stroke(pts,w=.016):line(q,pts,tone,w,-.006)
    if symbol=='marine':
        for y in (-.083,-.125):stroke([(x,y+.009*sin(79*x))for x in np.linspace(-.128,.128,32)],.012)
        for k in (0,1):
            stroke([(x,.11-.87*(x+.105)**2*4.7-.023*k) for x in np.linspace(-.136,.115,22)],.023)
        stroke([(-.138,.063),(-.103,.113),(-.139,.15)],.022)
    if symbol=='chip':
        for a in (-.58,.37):
            stroke([(.158*cos(t)*cos(a)-.068*sin(t)*sin(a),.158*cos(t)*sin(a)+.068*sin(t)*cos(a))for t in np.linspace(0,tau,36)])
        q.pipe([0,-.012,0],[0,-.004,0],.033,tone,'paint',n=20)
    if symbol=='arch':
        for j in range(4):
            w=.171-j*.036
            stroke([(-w,-.094),(0,.15-.043*j),(w,-.094)])
    if symbol=='gear':
        stroke([(.145*cos(a),.145*sin(a))for a in np.arange(7)*pi/3+.525],.018)
        for a in (.525,2.62,4.714):stroke([(0,0),(.145*cos(a),.145*sin(a))],.021)
    if symbol=='leaf':
        for k in range(3):
            a=k*.094
            stroke([(-.151+a,.004),(-.072+a,.139),(.007+a,.004)])
            stroke([(-.072+a,.093),(-.072+a,-.098)])
        stroke([(-.127,-.1),(-.011,-.143),(.142,-.092)])

def sea_life(s):
    # 08:29. Two pale jellyfish in contour, with dotted bells and drifting tentacles.
    for j in (-1,1):
        q=s.at(-1.497+j*.242,-.012,1.935+j*.036,name='玻璃丝印 · 水母 '+str(2+j),role='sign')
        def co(x,z):return x-.32*j*z,z+.29*j*x
        def mark(p,c='e2ede0',w=.007):line(q,[co(x,z)for x,z in p],c,w)
        for k in range(3):
            r=.193-k*.012
            mark([(r*cos(t),.112*(1-.125*k)*sin(t))for t in np.linspace(0,pi,27)])
        mark([(-.19+.38*t,.018*sin(5*pi*t)-.024*sin(pi*t))for t in np.linspace(0,1,28)])
        for i in range(9):
            x=-.164+i*.041
            z=.097*mathroot(1-(x/.179)**2)
            mark([(x-.002,.011),(x-.015,z*.489),(x+.005,z*.822)],w=.004)
            mark([(x+.022*sin(15*t+2*j+i)+.101*j*t,-.017-(.33+.167*cos(4*i))*t)
                  for t in np.linspace(0,1,19)],'ecf2e5',.008 if i%2 else .004)
    for j in range(12):
        a=(j%3)*.907-2.47
        c=s.at(a+.138*sin(j),-.011,.674+.3*(j//3)+.065*sin(8*j),name='玻璃丝印 · 小鱼',role='sign')
        c.quad([[-.041,0,.013],[.008,0,.024],[.062,0,0],[.006,0,-.024]],'c7d5ce')
        c.quad([[-.049,0,.004],[-.071,0,.02],[-.068,0,-.02],[-.042,0,-.006]],'c7d5ce')

def mathroot(x):return max(0,x)**.5

def robot(q):
    # A little printed automaton assembled from simple geometries.
    a=q.at(-.356,-.017,1.081,name='门贴 · 小小机器人',role='sign')
    c='67b2dc';b='22466f'
    a.box(0,0,.072,.213,.004,.17,c)
    a.box(0,-.003,.074,.164,.003,.106,b)
    a.box(.0,0,-.129,.221,.005,.206,c)
    a.box(.0,0,.193,.01,.004,.076,b)
    a.pipe([0,-.003,.234],[0,0,.234],.023,c,'paint',n=14)
    for i in (-1,1):
        a.pipe([i*.039,-.008,.094],[i*.039,-.005,.094],.018,'e3f1f0','paint',n=12)
        a.box(.07*i,0,-.273,.034,.004,.106,c)
        a.box(.076*i,0,-.335,.071,.004,.035,c)
        line(a,[(.102*i,-.082),(.172*i,-.132),(.223*i,-.119-i*.118)],c,.024)
        for k in (-1,1):line(a,[(.223*i,-.119-i*.118),(.223*i+k*.031,-.119-i*.159)],b,.012)
    for j in range(4):a.box(-.024,-.004,-.093-j*.025,.104,.003,.011,b)
    a.box(.001,-.002,-.383,.611,.007,.017,c)
    for j in range(6):line(a,[(.318+j*.037,-.385),(.332+j*.037,-.366),(.345+j*.037,-.385)],c,.009)

def rails(s,width,h,pigment):
    # Assembly of individual fins, backed by open reveals and darker cross rails.
    a=s.part('细白竖翼 · 反折横档','sign')
    a.box(0,.139,h+.753,width+.009,.217,.969,'686e69')
    for z in (.361,.646,1.004,1.224):a.box(0,.023,h+z,width,.046,.021,'b7b8ac','metal')
    slats(a,0,-.081,h+.748,width,.988,.112,.049,.163,ENAMEL,'paint')
    w=width-.913
    for k in (-1,1):
        x=k*(width-.436)/2
        a.wall(x,.243,(h+.271)*.5,.44,.497,h+.265,'626763','stone')
        slats(a,x,-.08,(h+.255)*.5,.439,h+.255,.112,.049,.164,ENAMEL,'paint')
        for j in range(6):a.box(x,.0,.167+j*.461,.439,.036,.028,'b2b4ab','metal')
    a=s.part('折边烤漆门框 · 压边及板缝','entry')
    for j,col in enumerate([ENAMEL,pigment,ENAMEL]):
        dx=[.034,.262,.027][j];own=[0,.034,.296][j]
        front=[-.157,-.138,-.161][j]
        z=h+.248-own-dx/2
        a.box(0,front,z,w-2*own,.098,dx,col)
        for k in (-1,1):a.box(k*(w/2-own-dx/2),front,(z-dx/2)*.5,dx,.098,z-dx/2,col)
    for k in (-1,1):
        u=k*(w/2-.152)
        for step in (1,2):a.box(u,-.188,(h-.025)*step/3,.253,.004,.008,'918e7a')
        a.box(k*(w/2-.322),.093,(h-.071)/2,.036,.549,h-.069,pigment)
        a.box(k*(w/2-.321),.093,.075,.038,.549,.143,'8f8b7b','metal')
    for x in (-w/4,0,w/4):a.box(x,-.188,h+.085,.006,.006,.246,'918e7a')
    a.box(0,.102,h-.091,w-.602,.512,.05,ENAMEL)
    return w-.67

def nameplate(q,label,english,emblem,width):
    x0=-width*.5+.798
    k=q.at(x0,-.209,3.404,name='学院标志 · 自绘图形',role='sign')
    badge(k,emblem)
    a=k.part('正面门额 · '+label,'sign')
    w=len(label)*.329
    lettering(a,.393+w/2,-.065,.089,w,.287,label,'183477',.06,'101f45',track=84)
    length=max(w,min(width-.992,len(english)*.0828))
    a.box(.393+length/2,-.017,-.169,length+.013,.018,.143,'ebece6')
    a.plaque(.393+length/2,-.031,-.167,length,.141,english,'ebece6','16306d')

def glass(s,w,h,c,kind):
    a=s.part('银色地弹门 · 铝合金门槛','entry')
    left=c-.839;right=c+.839
    leafH=h-.117
    for k in (-1,1):
        x=c+.4195*k
        door=a.at(x,0,0,name=('左' if k<0 else '右')+'扇与通高拉手')
        door.box(0,0,leafH*.5,.834,.017,leafH,'93b4bd','pane')
        door.box(0,0,.021,.835,.047,.042,'727a79','metal')
        for z in (.071,leafH-.055):
            door.box(k*.34,0,z,.14,.046,.076,'bebeb6','metal')
        for side in (-1,1):
            x=-.343*k
            door.pipe([x,.081*side,.699],[x,.081*side,1.628],.013,'c8c9c4','metal',n=12)
            for z in (.738,1.588):door.bar([x,0,z],[x,.081*side,z],.023,.019,'acada3')
    for v,u in [(-w/2,left),(right,w/2)]:
        if u<=v:raise ValueError((w,c))
        n=max(1,round((u-v)/1.303));step=(u-v)/n
        for j in range(n):
            x=v+step*(j+.5)
            a.wall(x,0,leafH/2,step-.004,.021,leafH,'bbcece','pane')
            a.box(x,0,.052,step-.005,.026,.1,'7b807d','metal')
    for x in [-w*.5,left,right,w*.5]:a.box(x,.0,leafH*.5,.032,.061,leafH,STEEL,'metal')
    a.box(0,0,leafH+.025,w+.017,.074,.05,STEEL,'metal')
    if kind=='chip':
        for x,width in [((left-w/2)*.5,left+w/2),((right+w/2)*.5,w/2-right)]:
            a.box(x,.031,leafH/2,width-.013,.013,leafH-.049,'d1cdb6')
        a.box(c,0,.968,1.674,.024,.111,'b7c6bd','pane')
        robot(s.at(c,0,0))
    if kind=='marine':sea_life(s)
    if kind=='leaf':
        # vertical left window rails and cup shelving are visible behind glass.
        a.box(w*.38,.037,1.279,w*.209,.029,2.403,'a6b8b0','pane')
    x=.226 if kind in ('arch','leaf','gear') else 1.337
    u=s.at(x,-.029,h-.131,name='玻璃侧窗 · 服务牌',role='sign')
    # Subordinate, tiny print is intentionally left blank on the scale model.
    for j,bg in enumerate(['24634a','62954c','ac4234']):
        u.box(0,-.006,-.142-j*.284,.679,.016,.28,bg)
        for i in range(2):
            for z in range(7+i):
                u.box((z-3-i*.5)*.058,-.0145,-.098-i*.071-j*.284,.039,.002,.022,'d5d6b7')
    if kind=='arch':
        u.box(0,0,-1.212,.679,.011,.698,'e9e9dd')
        for i in range(4):u.box(-.087+i*.055,-.008,-1.389,.036,.003,.243+.065*i,'294985')
    for x in np.linspace(-w*.455,w*.455,7):a.box(x,.71,leafH-.03,.241,.213,.019,'f9f5ed','light')
    return left,right

def approach(q,w,stepped):
    s=q.part('红砖步道与浅黄盲道','floor')
    if stepped:
        # Direct sweep photo of Electronic Engineering. Two spanning treads,
        # offset top blocks and a raised sill. Do not use at any other entrance.
        for k in range(2):
            z=-.278+k*.139
            y=-1.01+k*.384
            s.slab(0,y,z,w-.377,.392,.175,'cfcec2')
            s.box(0,y-.198,z-.078,w-.386,.004,.004,'a6a296')
            for x in np.arange(-(w-.46)*.5,(w-.46)*.5,.072):
                s.box(x,y-.199,z-.083,.003,.005,.155,'a4a7a0')
                s.box(x,y,z+.001,.003,.39,.003,'b0aea7')
            for dy in np.arange(-.147,.181,.077):s.box(0,y+dy,z+.001,w-.421,.003,.002,'b4b0a7')
        for x0,x1 in [(-w/2+.204,-.946),(.982,w/2-.203)]:
            s.slab((x0+x1)*.5,-.172,0,x1-x0,.52,.143,'cecabb')
        s.slab(.018,-.176,0,1.923,.515,.143,'d4d0c0')
        for i in range(3):
            s.box(0,-.395+.021*i,.001,1.914,.009,.002,'898e87')
        y0=-1.204;z=-.417
    else:
        y0=-.473;z=-.032
        s.slab(0,(y0-.04)*.5,-.007,w-.416,-y0+.142,.067,'c4bfb5')
    # staggered brick
    start=y0-1.128
    s.slab(0,start+.559,z-.008,w,1.13,.095,'81766a')
    size=w/26
    for k in range(9):
        for j in range(26+(k%2)):
            lo=max(0,j-.5*(k%2));hi=min(26,j+1-.5*(k%2))
            x0=-w/2+size*lo+.002;x1=-w/2+size*hi-.002
            y=start+(k+.5)*.125
            if stepped and k in (2,3):continue
            col=['bf7258','ac6950','b7755e','cd8867','c37e5e'][(k*7+j*3+j*k)%5]
            s.box((x0+x1)*.5,y,z-.003,x1-x0,.121,.016,col,'stone')
    if stepped:
        for j in range(26):
            x=(j-12.5)*size
            s.box(x,start+.375,z-.003,size-.004,.247,.016,'d7b76f','stone')
            for k in (-1,0,1):s.box(x,start+.375+.061*k,z+.009,size-.039,.029,.012,'e4bd6b')
    return start,z

def small_floor(q,w,h):
    s=q.part('门厅剖切 · 侧转与浅色砖','wall')
    s.slab(0,1.364,0,w,2.754,.195,'d5d1be',pitch=.22)
    tile_lines(s,0,1.362,0,w-.03,2.746,.56,'aaa999')
    s.box(0,1.398,h+.027,w,2.874,.166,'e3e3dc',grid={1:.22})
    for i in (-1,1):
        s.box(i*(w/2-.062),1.565,h/2,.125,2.359,h,'eae6db',hit='shell')
        s.box(.956*i,1.362,h-.091,1.157,.127,.066,'eef3f2','light')
    s.box(0,2.798,h/2,w,.136,h,'dedcd5' if w>6.4 else 'c5cdc8',grid={2:.332})
    s.box(0,2.727,.036,w-.023,.021,.074,'9e9a90','stone')
    for x in (-w/2+.34,w/2-.34):s.box(x,1.37,.048,.074,2.721,.096,'a4a39e','metal')

def front(ctx,key):
    name,english,col,width,h,door,form=FRONTS[key]
    era='2019 年门头'+(' · 2023 年门槛' if form=='chip'else'')
    summary={
        'marine':'水母为手绘轮廓。门内长缸按早期蓝紫光制作，近年的观察角另列。',
        'gear':'切取能辨认的蓝框和门楣。原影像中只露出的细节在此按比例延展，后墙仅作展示背景。',
        'chip':'蓝框与机器人贴花取自早期视频。门外单独按清扫正照作灰砖台阶和浅黄盲道。',
        'leaf':'中英院名、明黄框和侧窗色牌。门后的小型沙盘可拆出，位置仅用于观展。',
        'arch':'窄条百叶、桁架小样、黄框与玻璃分色。牌面小字无法逐行辨认。'
    }[form]
    m=Survey(ctx,key,'door',name+' · 街面',era,summary+' 圆牌图形为示意，门宽和门后纵深按画面估算。','shopfront.py')
    s=m.s
    a=s.at(0,-.321,0,room='门头')
    cw=rails(a,width,h,col)
    nameplate(a.at(0,0,h-2.697),name,english,form,cw)
    glass(s,cw,h,door,form)
    floor,level=approach(s,width,form=='chip')
    small_floor(s,width,h)
    if form=='marine':
        from marine import pool
        pool(s.at(0,2.143,name='蓝紫水族长缸',role='furniture'),4.861,False)
    if form=='arch':
        lattice(s.at(1.18,1.951,0,name='格构展示模型',role='furniture'))
    if form=='leaf': maquette(s.at(.967,1.824,0,name='园林设计沙盘',role='furniture'))
    if form=='chip':
        from rooms import track
        track(s.at(1.59,1.895,name='道路沙盘',role='furniture'),1.964)
    if form=='gear':
        for j in range(4):
            x=(j-1.5)*1.251
            s.box(x,2.71,1.575,.907,.043,1.518,'c5c4b6')
            s.box(x,2.683,1.57,.854,.028,1.47,'edece7')
            s.box(x,2.664,2.224,.811,.016,.11,'6f8896')
            for i in range(6):s.box(x-.024*(i%2),2.666,1.39-i*.061,.735-.049*(i%2),.004,.008,'a3a6a1')
    m.port('门中',door,0,0,1.67)
    m.camera('全景',[-2.952,-8.936,2.553],[0,-.137,1.841+level*.5],39)
    m.camera('看门楣',[-1.285,-4.269,2.088],[-.54,-.326,3.197+h-2.697],38)
    m.camera('看门槛',[door-.61,-3.16,1.295+level],[door,-.126,.582+level*.5],48)
    if form=='marine':m.camera('看水母',[-2.289,-1.772,1.745],[-1.479,-.011,1.774],42)
    if form=='arch':m.camera('看格构',[.317,.145,1.461],[1.21,1.952,1.123],41)
    if form=='leaf':m.camera('看沙盘',[-.117,.17,1.594],[.903,1.737,.802],42)
    if form=='chip':m.camera('看门贴',[-.115,-1.178,1.163],[door-.299,-.011,1.074],41)
    return m

def lattice(s):
    # Curved, porous timber tower model over an open podium, from 08:26/27.
    meal_table(s,2.061,.833,'b99879','624d43')
    a=s.at(0,0,.771)
    a.box(0,0,.028,1.797,.744,.059,'efeedf','wood')
    a.box(0,0,.079,.979,.379,.057,'cdb691','wood')
    w=1.329
    for i in range(39):
        x=(i-19)*w/38
        y=.197*cos(4*x)
        a.box(x,y,.697,.011,.017,.943,'dfcaa2','wood')
        if i%5==0:a.box(x,y,.158,.018,.019,.212,'ece0c6','wood')
        if not i:
            last=(x,y);continue
        for j in range(10):a.bar([last[0],last[1],.226+j*.104],[x,y,.226+j*.104],.006,.009,'bf9f72','wood')
        last=(x,y)
    for i in range(12):
        x=(i-5.5)*.14
        a.pole(x,-.241,.055,.006,.125,'f1eee4','paint',n=5)
        for j in (-1,1):a.bar([x,-.241,.096],[x+.038*j,-.241,.175],.005,.006,'ece4d4','paint')

def maquette(s):
    meal_table(s,2.541,1.271,'dec8aa','705a44')
    a=s.at(0,0,.774)
    a.box(0,0,.038,2.252,1.08,.076,'89a0a7')
    a.box(0,-.236,.097,2.252,.601,.051,'8d9d67')
    a.box(0,.297,.084,2.232,.469,.018,'e8e4dd')
    a.pole(-.799,.265,.097,.199,.029,'f8f7f4','paint',n=27)
    for j in range(2):
        x=-.579+.616*j
        for i in range(9):
            t=x+.036*i
            for k in (-1,1):a.box(t,.327+.112*k,.191,.009,.009,.237,'f0eee5')
            a.box(t,.327,.312,.013,.283,.014,'fffcfa')
    for i in range(3):
        x=-.158+.332*i
        a.box(x,-.263,.199,.248,.197,.151,'f0eee0')
        a.box(x,-.267,.277,.277,.222,.016,'fff8e9')
        for z in range(5):a.box(x+.104,-.408-z*.017,.129+.009*(4-z),.064,.021,.015,'f7eade')
    for i in range(6):
        x=.412+.112*i
        a.box(x,.327,.157,.105,.166,.128,'e7e7e2')
        a.pole(x,.325,.219,.099,.075,'f5f4ed','paint',n=4,top=.009)
    for j in range(17):
        x=.94*sin(9.1*j)
        y=-.248-.147*sin(j*1.78) if abs(x)>.58 else -.474
        a.pole(x,y,.11,.009,.083,'977351','wood',n=5)
        a.pole(x,y,.163,.043,.051,'98af69'if j%3 else 'edc974','paint',n=7,top=.037)
        a.pole(x,y,.214,.037,.035,'90a656'if j%3 else 'd59a53','paint',n=7,top=.009)

def motto(ctx):
    m=Survey(ctx,'scmotto','wall','丁颖精神 · 竖向题字','2018–2019','四列释文及落款依照正片与斜拍合读。字形为重新排印。','shopfront.py')
    q=m.s
    s=q.part('通高铝色竖格','wall')
    for z in np.arange(.212,4.19,.726):s.box(0,.14,z,7.111,.077,.022,'d0cfc9','metal')
    s.box(0,.322,2.131,7.11,.063,4.263,'666969',hit='shell')
    slats(s,0,.007,2.124,7.114,4.248,.128,.061,.187,'ece9e0','paint')
    for i,col in enumerate(['笃学明德','躬行践履','建业自强','求精图新','丁颖精神']):
        a=q.part('竖列 · '+col,'sign')
        for j,ch in enumerate(col):
            w=.452 if i<4 else .104
            x=(i-1.5)*1.189 if i<4 else 2.42
            z=(3.353-j*.754) if i<4 else (1.584-.181*j)
            lettering(a,x,-.192,z,w,w*1.02,ch,'dda636',.106,'8e5819')
    a=q.part('砖面与盲道','floor')
    a.slab(0,-1.084,-.012,7.104,2.474,.17,'a69b8d',pitch=.164)
    for j in range(25):a.box((j-12)*.279,-1.405,-.006,.275,.271,.018,'e2c179')
    for j in range(25):a.box((j-12)*.279,-1.941,-.006,.275,.771,.018,'b66c51','stone')
    m.camera('全景',[1.816,-8.975,2.454],[.039,-.047,2.042],40)
    m.camera('看题字',[-2.967,-3.644,2.007],[.127,-.112,2.182],43)
    return m

def entries():
    return {**{k+'-door':(lambda ctx,key=k:front(ctx,key))for k in FRONTS},'scmotto-wall':motto}
