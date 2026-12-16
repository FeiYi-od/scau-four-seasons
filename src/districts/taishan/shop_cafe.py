# SPDX-License-Identifier: GPL-3.0-only
"""图 283 的冲压金属椅、十字桌屏、偏心伞。正面机位据图 280。"""
from math import cos, sin, pi, tau, hypot, atan2
import random


def corners(x, y, r, steps=7):
    for j,(u,v) in enumerate(((x-r,y-r),(r-x,y-r),(r-x,r-y),(x-r,r-y))):
        for i in range(steps+1):
            a=(j+i/steps)*pi/2
            yield u+r*cos(a),v+r*sin(a)


def chair(h, enamel):
    """薄钢板冲压座，外张折边腿、弯管和两面压筋靠背。"""
    g=h.G()
    # 座面中央略低，翻边和冲压阴影沿座面轮廓连续。
    rings=[]
    for x,y,r,z in ((.193,.189,.045,.398),(.199,.195,.052,.401),(.204,.201,.053,.416),
                    (.203,.201,.057,.442),(.199,.197,.059,.449),(.185,.186,.064,.453),
                    (.168,.164,.066,.447),(.151,.148,.073,.441),(.126,.121,.078,.438),
                    (.076,.073,.051,.436)):
        rings.append([(u,v,z) for u,v in corners(x,y,r)])
    g.loft(rings,enamel)
    for i in range(4):
        for j in range(3):
            x=(i-1.5)*.038
            y=(j-1)*.039
            g.spin((x,y,.4362),[(.0044,0),(.0049,.0007)],'13钛黑',12)
    for sx in (-1,1):
        for sy in (-1,1):
            # 斜脚截面两侧翻边，越近座底越宽。
            a=atan2(sy,sx)
            segments=[]
            for z,u,v,w,d in ((.009,.209,.204,.012,.014),(.031,.208,.203,.013,.015),
                              (.27,.185,.18,.022,.024),(.345,.18,.171,.028,.029),
                              (.386,.17,.164,.043,.038),(.418,.159,.153,.048,.044)):
                segments.append([(sx*u+x*cos(a)-y*sin(a),sy*v+x*sin(a)+y*cos(a),z)
                                 for x,y in corners(w,d,.007,3)])
            g.loft(segments,enamel)
            g.spin((sx*.209,sy*.204,0),[(.015,0),(.017,.002),(.017,.008),(.016,.013)],'13黑胶',14)
            g.line([(sx*.21,sy*.203,.034),(sx*.194,sy*.192,.275),(sx*.183,sy*.186,.364)],
                   .0029,enamel,8)
            if sx==1:
                g.rod((-.181,.161*sy,.374),(.181,.161*sy,.374),.007,enamel,10)
        g.line([(sx*.164,-.164,.392),(sx*.182,-.111,.403),(sx*.182,.097,.403),
                (sx*.165,.166,.392)],.012,enamel,10)
        g.rod((sx*.163,.142,.42),(sx*.163,.199,.486),.017,enamel,14)
        g.rod((sx*.162,.169,.448),(sx*.181,.169,.448),.005,'13喷砂',12)
        g.beam((sx*.175,-.161,.377),(-sx*.175,.161,.377),.017,.006,enamel)
    # 背管向座后倾，肩部弧线连续转到上横管。
    pts=[(-.163,.158,.43),(-.17,.183,.483),(-.196,.222,.578),
         (-.211,.256,.672),(-.211,.269,.711)]
    for i in range(1,11):
        t=i*pi/20
        pts.append((-.101-.110*cos(t),.269+.029*sin(t),.711+.111*sin(t)))
    pts.extend(((-.047,.3,.827),(.0,.301,.828)))
    pts.extend([(-x,y,z) for x,y,z in reversed(pts[:-1])])
    g.line(pts,.013,enamel,16)
    panels=[]
    for z,y,w in ((.429,.165,.044),(.479,.187,.041),(.572,.222,.046),
                  (.688,.258,.058),(.782,.283,.064),(.818,.296,.059)):
        panels.append([(x,y+v+.004*(x/w)**2,z) for x,v in corners(w,.005,.0038,5)])
    g.loft(panels,enamel)
    for sx in (-1,1):
        g.line([(sx*.041,.166,.435),(sx*.04,.189,.482),(sx*.057,.259,.694),
                (sx*.064,.286,.786),(sx*.058,.298,.813)],.0033,enamel,7)
    return g


def table(h):
    g=h.G()
    g.round((0,0,.741),(1.318,.764,.034),.019,'13台灰',6,ch=.004)
    g.round((0,0,.719),(1.294,.746,.016),.013,'13钛银',5,ch=.003)
    for sx in (-1,1):
        for sy in (-1,1):
            rings=[]
            for z,x,y,w,d in ((.014,.618,.361,.016,.017),(.512,.555,.295,.02,.024),
                              (.699,.532,.267,.025,.031),(.719,.531,.264,.026,.035)):
                rings.append([(sx*x+u,sy*y+v,z) for u,v in corners(w,d,.004,3)])
            g.loft(rings,'13喷砂',True,False)
            g.round((sx*.618,sy*.361,.009),(.039,.039,.018),.006,'13黑胶',4,ch=.002)
            g.rod((sx*.547,sy*.29,.630),(sx*.453,sy*.22,.721),.009,'13钛黑',8)
        g.box((sx*.531,0,.681),(.027,.551,.05),'13喷砂')
        g.box((0,sx*.27,.677),(1.055,.022,.047),'13喷砂')
    # 实拍里四座之间设透明十字屏，两片分别有包边、圆角和台脚。
    for yaw,w in ((0,1.238),(pi/2,.688)):
        border=h.G()
        h2=.561
        profile=list(corners(w/2,h2/2,.036,8))
        path=[(x,0,z+.783+h2/2) for x,z in profile]
        border.piece(path,[tuple(range(len(path)))],'13亚克力')
        border.line(path+[path[0]],.0017,'13亚克力',7)
        for s in (-1,1):
            x=s*w*.34
            border.round((x,0,.764),(.073,.057,.012),.006,'13钛银',4,ch=.002)
            for q in (-1,1):
                border.box((x,q*.005,.79),(.046,.006,.052),'13钛银')
                border.rod((x,.007,.791),(x,.011,.791),.004,'13钛黑',10)
        g.add(border,r=yaw)
    return g


def seating(h):
    grp='41 · 黄白金属桌椅'
    baseZ=-.020
    for side in (-1,1):
        for j,(u,y,yaw) in enumerate(((5.487,-.331,pi/2),(8.71,-.513,pi/2),
                                     (5.923,2.484,0),(8.893,2.403,0))):
            anchor=h.put(grp,'外摆桌组',None,(u*side,y,baseZ),yaw)
            key='ts13-rain-table'
            h.put(grp,'灰面桌、钢脚及透明挡片',None if key in h.site.cache else table(h),
                  parent=anchor,key=key)
            for x in (-1,1):
                for s in (-1,1):
                    white=(x+s+j+side)%3==0 or (x*s+side*j)%4==3
                    color='13漆白' if white else '13漆黄'
                    angle=(0 if s==1 else pi)+h.rng.uniform(-.184,.13)
                    key=('ts13-stamp',color)
                    h.put(grp,'白色钢椅' if white else '黄色钢椅',
                          None if key in h.site.cache else chair(h,color),
                          (x*.328+h.rng.uniform(-.026,.026),s*(.577+h.rng.uniform(0,.135)),0),
                          angle,key=key,parent=anchor)
            # 检查范围保留拉椅时的后移量。
            dx,dy=(1.019,.703) if yaw else (.703,1.028)
            h.zone('外摆桌组',u*side-dx,u*side+dx,y-dy,y+dy,1.355)


def fabric(h,g,radius,r0,z0,z1,sides,phase,amp):
    """沿伞骨分片放样。布面略松，八角下缘有缝线与短卷边。"""
    for k in range(sides):
        a=k*tau/sides+phase; b=(k+1)*tau/sides+phase
        pts=[]; faces=[]
        for j in range(8):
            t=j/7
            r=radius*(1-t)+r0*t
            z=z0+(z1-z0)*t
            for l in range(10):
                u=l/9
                dr=.023*sin(pi*u)*(1-t)**2
                dx=(r-dr)*((1-u)*cos(a)+u*cos(b))
                dy=(r-dr)*((1-u)*sin(a)+u*sin(b))
                dz=z-amp*(1-.78*t)*sin(u*pi)-.019*sin(t*pi)
                pts.append((dx,dy,dz))
                if l and j:
                    idx=len(pts)-1
                    faces.append((idx-11,idx-10,idx,idx-1))
        g.piece(pts,faces,'13伞米' if k%4==0 else '13伞灰',True)
        outer=pts[0:10]
        g.line(outer,.0042,'13棚边',8)
        g.line(pts[::10],.0038,'13棚面',7)
        pole=[(x,y,z-.014) for x,y,z in pts[::10]]
        g.line(pole,.009,'13钛黑',10)
        if radius>1:
            g.rod((0.,0.,2.086),pole[4],.0078,'13喷砂',10)
            g.oval(pole[4],(.017,.017,.021),'13黑胶',12,6)


def umbrellas(h):
    grp='42 · 偏心撑伞'
    for side in (-1,1):
        x=7.377 if side>0 else -6.893
        y=.056 if side>0 else -.55
        g=h.G()
        mast=(side*.388,2.393)
        u,v=mast
        g.round((u,v,.034),(.541,.526,.068),.035,'13喷砂',5,ch=.004)
        g.round((u,v,.074),(.333,.29,.026),.018,'13钛银',4,ch=.002)
        for i in (-1,1):
            for j in (-1,1):
                g.rod((u+i*.121,v+j*.103,.087),(u+i*.121,v+j*.103,.103),.013,'13钛黑',6)
        g.round((u,v,1.393),(.086,.097,2.659),.012,'13钛银',5,ch=.003)
        for z in (.197,1.183,1.95,2.722):
            g.round((u,v,z),(.098,.106,.041),.013,'13钛黑',4,ch=.002)
        g.round((u+.055,v,1.153),(.058,.098,.167),.011,'13钛黑',4,ch=.002)
        g.rod((u+.082,v,1.166),(u+.113,v,1.166),.014,'13钢镜',12)
        g.rod((u+.113,v,1.166),(u+.113,v-.089,1.032),.009,'13喷砂',12)
        g.rod((u+.107,v-.089,1.032),(u+.201,v-.089,1.032),.013,'13黑胶',12)
        g.beam((u,v,1.985),(0.,0.,2.433),.062,.062,'13钛银')
        g.rod((u,v,2.716),(.003*side,.059,2.542),.016,'13钛银',12)
        g.rod((0,0,2.028),(0,0,2.545),.022,'13钛黑',14)
        g.spin((0,0,2.021),[(.034,0),(.049,.018),(.052,.065),(.036,.079)],'13黑胶',16)
        # 伞骨末端与两侧折棚不相切，顶部透气口在伞骨之上。
        fabric(h,g,1.806,.321,2.044,2.366,8,.177,.039)
        fabric(h,g,.564,.053,2.361,2.514,8,.177,.021)
        g.spin((0.,0.,2.497),[(.065,0),(.069,.014),(.044,.033),(.027,.041)],'13钛黑',22)
        if side>0:
            g.v=[(a,b,c+.115*min(1.,max(0.,(c-1.732)/.27))) for a,b,c in g.v]
        h.put(grp,'外摆伞、摇柄、张紧杆与透气顶',g,(x,y,-.020))
        h.zone('伞座',x+u-.271,x+u+.271,y+v-.263,y+v+.263,2.861 if side>0 else 2.746)


def awnings(h):
    grp='43 · 米白折棚'
    for lo,hi in ((-10.558,-2.961),(4.396,10.556)):
        g=h.G()
        n=7
        dx=(hi-lo)/n
        for j in range(n):
            x0=lo+j*dx
            end=x0+dx
            pts=[]
            for k in range(6):
                t=k/5
                for q in range(9):
                    u=q/8
                    pts.append((x0+dx*u,-.027-1.298*t,2.965-.402*t-.021*sin(pi*t)*sin(pi*u)))
            faces=[]
            for k in range(5):
                for q in range(8):
                    i=k*9+q
                    faces.append((i,i+9,i+10,i+1))
            g.piece(pts,faces,'13棚面',True)
            g.line(pts[::9],.0046,'13棚边',8)
            for k in range(17):
                u=x0+(k+.5)*dx/17
                g.box((u,-1.327,2.454),(.066,.013,.205),'13棚边')
                g.rod((u-.024,-1.337,2.353),(u-.024,-1.337,2.552),.0028,'13棚面',6)
            for x in ([x0,end] if j==n-1 else [x0]):
                g.beam((x,-.038,2.93),(x,-1.311,2.516),.029,.033,'13钛黑')
                g.box((x,-.031,2.755),(.042,.073,.477),'13喷砂')
                g.beam((x,-.022,2.53),(x,-.705,2.62),.024,.024,'13钛银')
                g.beam((x,-.706,2.62),(x,-1.307,2.516),.024,.024,'13钛银')
                g.rod((x-.018,-.708,2.62),(x+.018,-.708,2.62),.025,'13钛黑',10)
        for y,z,r in ((-.039,2.945,.055),(-1.307,2.522,.033),(-1.332,2.353,.007)):
            g.rod((lo,y,z),(hi,y,z),r,'13棚边',16)
        for x in (lo,hi):
            g.piece([(x,-.03,2.963),(x,-1.322,2.557),(x,-1.322,2.353),(x,-.029,2.517)],
                    [(0,1,2,3)],'13棚面')
        h.put(grp,'帆布、压线、卷轴和铝合金折臂',g)


def build(h):
    awnings(h)
    umbrellas(h)
    seating(h)
