# SPDX-License-Identifier: GPL-3.0-only
"""门厅实拍中的低展板、立牌、包柱、临街花箱和停车提示。"""
from math import sin, cos, pi, tau, sqrt
import random


def disk(g,x,y,z,rx,rz,color,n=28):
    g.piece([(x+rx*cos(q*tau/n),y,z+rz*sin(q*tau/n)) for q in range(n)],
            [tuple(range(n))],color)


def ribbon(g,x,y,z,w,rise,tint,phase):
    pts=[]
    for i in range(33):
        u=i/32
        xx=x+w*(u-.5)
        yy=z+rise*(.71+.209*cos(u*6.4+phase)+.073*sin(u*12+phase))
        pts.extend(((xx,y,z),(xx,y,yy)))
    g.piece(pts,[(k,k+2,k+3,k+1)for k in range(0,64,2)],tint)


def lemon(h,g,x,y,z,r):
    disk(g,x,y,z,r,r,'13麦黄')
    disk(g,x,y-.00042,z,r*.91,r*.91,'13奶白')
    for j in range(9):
        t=j*tau/9
        pts=[(x+.05*r*cos(t+.31),y-.0009,z+.05*r*sin(t+.31))]
        pts.extend((x+.842*r*cos(t+.05+q*.099),y-.0009,z+.842*r*sin(t+.05+q*.099)) for q in range(7))
        g.piece(pts,[tuple(range(len(pts)))],'13麦黄' if j%3 else '13黄叶')


def leaves(g,x,y,z,w,phase,color):
    for k in range(3):
        a=phase+k*.376
        pts=[]
        for j in range(16):
            t=tau*j/16
            u=w*(1+cos(t))*.496
            v=w*.132*sin(t)
            pts.append((x+u*cos(a)-v*sin(a),y-k*.00035,z+u*sin(a)+v*cos(a)))
        g.piece(pts,[tuple(range(len(pts)))],color if k%2 else '13草青')
        g.line([(x,y-.00018-k*.00035,z),
                (x+w*.84*cos(a),y-.00018-k*.00035,z+w*.84*sin(a))],.00072,'13叶缘',5)


def beverage(h,g,x,y,z,height,c0,c1):
    # 根据印刷版的轮廓画商品剪影，不覆照片，不仿造广告语。
    shape=((.074,0),(.097,.019),(.104,.078),(.099,.617),(.089,.683),
           (.051,.756),(.047,.876),(.054,.906))
    pts=[]
    for s in (1,-1):
        pts.extend((x+s*u*height,y,z+v*height) for u,v in (shape if s==1 else reversed(shape)))
    g.piece(pts,[(i,i+1,len(pts)-2-i,len(pts)-1-i) for i in range(len(shape)-1)],c0)
    g.pane(x,y-.0004,z+.949*height,.116*height,.091*height,c1)
    g.pane(x,y-.0007,z+.389*height,.201*height,.39*height,c1)
    disk(g,x,y-.001,z+.399*height,.066*height,.071*height,'13奶白')
    g.pane(x-.069*height,y-.00134,z+.523*height,.012*height,.368*height,'13亚克力')
    g.pane(x,y-.00128,z+.269*height,.131*height,.011*height,'13奶白')


def poster(h,x,y,z,w,height,kind,title,image):
    grp='45 · 门厅展示与餐饮图形'
    g=h.G()
    a=w/2
    b=height/2
    h.panel(g,(0,.023,0),w,height,.042,'13漆黑',.012)
    h.panel(g,(0,.001,0),w-.023,height-.022,.013,'13钛银',.009)
    g.pane(0,-.0064,0,w-.044,height-.046,kind)
    for side in (-1,1):
        for q in (-1,1):
            g.rod((side*(a-.026),-.007,q*(b-.026)),(side*(a-.026),-.009,q*(b-.026)),.003,'13钢镜',10)
    if image==0:
        ribbon(g,0,-.007,-b+.024,w-.051,height*.332,'13青天',.46)
        ribbon(g,0,-.0076,-b+.024,w-.052,height*.233,'13湛蓝',2.31)
        for j in range(14):
            t=j*2.396
            r=.009+.014*cos(j)**2
            disk(g,.335*w*cos(t),-.008,.239*height*sin(t),r,r,'13亚克力',16)
        for j in (-1,0,1):
            beverage(h,g,j*w*.194,-.0092-.003*(j==0),-.289*height,
                     height*(.492-.10*abs(j)),'13奶白','13湛蓝')
    elif image==1:
        disk(g,.016,-.007,-.085*height,.374*w,.374*w,'13奶白')
        disk(g,.016,-.0076,-.085*height,.342*w,.342*w,'13麦黄')
        for j in range(6):
            t=j*tau/6
            u,v=.021+w*.211*cos(t),-.092*height+w*.213*sin(t)
            disk(g,u,-.0082,v,.094*w,.092*w,'13木口')
            for k in range(7):
                p=k*tau/7
                disk(g,u+.05*w*cos(p),-.0088,v+.05*w*sin(p),.006,.006,'13酒红',12)
        leaves(g,-.139*w,-.0098,-.322*height,.374*w,.078,'13蒲绿')
    elif image==2:
        ribbon(g,0,-.007,-b+.024,w-.057,height*.181,'13蒲绿',.1)
        disk(g,.007,-.0078,-.067*height,.354*w,.354*w,'13奶白')
        beverage(h,g,-.036*w,-.0086,-.292*height,.574*height,'13木口','13草青')
        lemon(h,g,-.216*w,-.012,-.219*height,.134*w)
        lemon(h,g,.195*w,-.012,-.268*height,.169*w)
        leaves(g,.171*w,-.014,-.249*height,.231*w,.402,'13青叶')
    else:
        ribbon(g,0,-.007,-b+.024,w-.053,height*.153,'13麦黄',.54)
        for j in range(3):
            k=j-1
            u=k*.164*w
            v=(-.163+.019*abs(k))*height
            disk(g,u,-.008-j*.001,v,.159*w,.126*w,'13木口')
            for s in (-1,0,1):
                g.line([(u+s*.052*w-.018,-.0083-j*.001,v-.037),
                        (u+s*.052*w-.013,-.0083-j*.001,v+.012),
                        (u+s*.052*w+.009,-.0083-j*.001,v+.038)],.0048,'13奶白',6)
        leaves(g,-.116*w,-.012,-.038*height,.32*w,.88,'13蒲绿')
    fg='13奶白' if kind in ('13湛蓝','13酒红','13钛黑') else '13门洞'
    h.text(g,title,(0,-.013,.319*height),.115*height,fg,w*.728)
    # 清晰窄边、真实压条与保护片。
    g.pane(0,-.016,0,w-.044,height-.046,'13透片')
    h.put(grp,'商品陈列牌 · '+title,g,(x,y,z))
    if z-b < .13:
        feet=h.G()
        for s in (-1,1):
            feet.box((s*(a-.077),.029,(z-b+.021)/2),(.022,.104,z-b+.021),'13喷砂')
        h.put(grp,'展板撑脚',feet,(x,y,-.021))


def gallery(h):
    # 两张蓝底低牌、一张高挂黄牌，入口右边是酒红、浅黄色和一块窄立架。
    for x,y,z,w,d,col,subject,style in (
            (-3.424,4.994,.461,.677,.899,'13湛蓝','鲜牛奶',0),
            (-2.657,4.979,.457,.662,.908,'13青天','饮用水',0),
            (-2.693,5.066,1.884,.638,.873,'13麦黄','黄油面包',3),
            (3.126,4.963,.449,.654,.876,'13酒红','曲奇饼干',1),
            (3.908,4.983,.461,.706,.901,'13麦黄','柠檬茶',2),
            (2.417,5.051,1.055,.706,2.076,'13奶白','西亚兴安',2)):
        poster(h,x,y,z,w,d,col,subject,style)
    g=h.G()
    h.panel(g,(2.417,5.05,2.246),.705,.269,.083,'13酒红')
    h.text(g,'校园超市',(2.417,5.006,2.246),.076,'13奶白')
    h.put('45 · 门厅展示与餐饮图形','右侧深色窄横眉',g)
    for x in (-2.722,4.166):
        g=h.G()
        # 竖面为蓝底局部图案，黄色日轮、弯叶、饮品和底部的水波按图 280 概括。
        g.pane(0,0,1.481,.449,2.861,'13青天')
        ribbon(g,0,-.0009,.096,.448,.546,'13草青',.61)
        ribbon(g,0,-.0016,.093,.448,.282,'13湛蓝',2.412)
        disk(g,-.124,-.002,2.809,.082,.086,'13麦黄')
        for j in range(11):
            a=tau*j/11+.19
            g.line([(-.124+.088*cos(a),-.0025,2.809+.088*sin(a)),
                   (-.124+.104*cos(a),-.0025,2.809+.104*sin(a))],.0025,'13麦黄',7)
        for i in range(5):
            leaves(g,.207,-.0027,2.885-.061*i,.271,pi+.461+.147*i,'13蒲绿')
        for i in range(4):
            leaves(g,-.197,-.0032,.176+.069*i,.211,.258+.163*i,'13青叶')
        for z in (.526,1.427,2.297):
            for k in range(5):
                a=k*2.392
                disk(g,.165*cos(a),-.004,.172*sin(a)+z,.013,.014,'13奶白',18)
        lemon(h,g,.124,-.005,1.394,.077)
        lemon(h,g,-.137,-.005,.746,.063)
        for j,c in enumerate(('13洋红','13湛蓝','13麦黄')):
            beverage(h,g,(j-1)*.109,-.0067-.002*j,.329,.442-.079*abs(j-1),'13奶白',c)
        for k in range(3):
            disk(g,.018-.076*k,-.0074,1.785+.037*k,.111,.103,'13奶白')
        h.text(g,'西亚兴安',(0,-.0095,1.834),.092,'13门洞')
        for j in range(4):
            leaves(g,.177,-.0061,.27+.037*j,.154,1.31+.348*j,'13蒲绿')
        h.put('45 · 门厅展示与餐饮图形','门柱包画 · 日轮与饮品',g,(x,-.079,-.03))
    # 前沿黑黄提示锥。按照片保留四个可辨字，不补其余小字。
    for x in (-3.243,2.769):
        g=h.G()
        g.round((0,0,.023),(.283,.264,.046),.026,'13黑胶',5,ch=.004)
        g.round((0,0,.052),(.249,.235,.019),.018,'13喷砂',5,ch=.002)
        g.spin((0,0,.062),[(.107,0),(.108,.043),(.064,.492),(.057,.524),(.044,.538)],
               ('13黑胶','13漆黄','13漆黄','13黑胶'),26)
        g.spin((0,0,.594),[(.042,0),(.045,.023),(.038,.041),(.011,.047)],'13黑胶',24)
        for i in range(4):
            h.text(g,'请勿泊车'[i],(0,-.071-i*.008,.51-i*.081),.052,'13漆黑')
        for j in range(4):
            g.rod((0,0,.571+.007*j),(0,0,.574+.007*j),.056-.002*j,'13黑胶',20)
        h.put('46 · 前场提示','黄黑停车提示锥',g,(x,-2.49,-.176))


def foliage(h,g,x,y,z,seed):
    """成丛变叶木，叶面按中脉弯曲，薄边、侧脉与根部枝条保留。"""
    rng=random.Random(seed)
    for k in range(19):
        a=k*2.39996+rng.uniform(-.36,.30)
        run=rng.uniform(.047,.115)
        stem=rng.uniform(.044,.152)
        u,v=x+run*.27*cos(a),y+run*.27*sin(a)
        reach=rng.uniform(.082,.252)*(.779 if k>14 else 1)
        rise=rng.uniform(.089,.252)+(.065 if k>14 else 0)
        width=rng.uniform(.027,.058)
        twist=rng.uniform(-.78,.78)
        sag=rng.uniform(.005,.101)
        col=rng.choice(('13青叶','13蒲绿','13朱叶','13叶缘','13黄叶','13深叶'))
        g.rod((x,y,z-.011),(u,v,z+stem),.0039,'13深叶',6,.0021)
        def pt(t,s):
            f=width*sin(t*pi)**.724
            along=reach*t
            side=f*s*cos(twist*t)+.015*sin(4.26*t)*sin(a)
            return (u+along*cos(a)-side*sin(a),v+along*sin(a)+side*cos(a),
                    z+stem+rise*sin(t*1.834)-sag*t*t-.267*f*abs(s)+f*s*sin(twist*t))
        pts=[]
        for i in range(11):
            for j in range(5):
                pts.append(pt(.003+.994*i/10,j*.5-1))
        for j in range(4):
            vtx=[pts[n*5+l] for n in range(11) for l in (j,j+1)]
            idx=[f for n in range(0,20,2) for f in ((n,n+2,n+3),(n,n+3,n+1))]
            g.piece(vtx,idx,col if j in (1,2) or k%3 else '13叶缘',True)
        if k%3==1 or k>14:
            g.line([pt(i*.092,0) for i in range(11)],.0012,'13叶缘',5)
            for t in (.2,.38,.56,.74):
                for s in (-1,1):
                    g.rod(pt(t,0),pt(t+.138,s*.883),.00055,'13叶缘',5)


def planters(h):
    for i,x in enumerate((-9.314,-4.201,4.881,9.163)):
        y=-1.902
        g=h.G()
        w=.866
        g.round((0,0,.475),(1.701,.414,.564),.02,'13奶白',4,ch=.006)
        g.round((0,0,.758),(1.651,.401,.023),.013,'13花泥',5,ch=.004)
        for sign in (-1,1):
            for d in (-1,1):
                g.box((sign*w,d*.223,.404),(.038,.039,.809),'13钛黑')
                g.round((sign*w,d*.223,.011),(.054,.051,.022),.006,'13黑胶',4)
            for z in (.177,.776):
                g.box((0,sign*.224,z),(1.755,.043,.032),'13钛黑')
                g.box((sign*w,0,z),(.037,.469,.028),'13喷砂')
        g.box((0,0,.169),(1.711,.421,.032),'13钛黑')
        h.text(g,'西亚兴安',(.009,-.209,.453),.087,'13漆黑')
        lemon(h,g,-.264,-.212,.459,.059)
        leaves(g,-.261,-.215,.51,.084,.539,'13蒲绿')
        beverage(h,g,-.678,-.212,.363,.311,'13麦黄','13钛黑')
        beverage(h,g,.623,-.212,.369,.331,'13麦黄','13钛黑')
        h.put('47 · 临街花箱','立脚、围边、栽植槽与门店字样',g,(x,y,-.02))
        g=h.G()
        for j in range(9):
            foliage(h,g,(j-4)*.181,.076*cos(j*4.17),.761,401*i+5*j+130)
        h.put('47 · 临街花箱','彩叶、边缘、主脉与带梗丛株',g,(x,y,-.02))
        h.zone('临街花箱',x-.898,x+.898,y-.252,y+.252,1.171)
    g=h.G()
    rng=random.Random(1305)
    for j in range(332):
        x=rng.uniform(3.193,3.876)
        y=rng.uniform(-1.914,-.679)
        if (x-3.526)**2+(y+1.225)**2<.249**2:
            continue
        for k in range(4):
            a=k*tau/4+1.114*j
            u,v=.005*sin(a),-.005*cos(a)
            z=.023
            g.piece([(x-u,y-v,z),(x+u,y+v,z),(x+.037*cos(a),y+.037*sin(a),z+rng.uniform(.052,.107))],
                    [(0,1,2)],('13青叶','13蒲绿','13叶缘','13深叶')[k])
    h.put('47 · 临街花箱','树池草株',g)


def build(h):
    gallery(h)
    planters(h)
