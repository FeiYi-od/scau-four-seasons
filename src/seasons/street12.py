# SPDX-License-Identifier: GPL-3.0-only
"""Wushan arch approach. Model-local X east, Y north. Call after plaza11, before weather11.install.
Dimensions are visual estimates, not survey controls. No font, image or file I/O.
"""
from math import cos,sin,sqrt,pi,tau,atan2,asin,hypot
from random import Random
from places import G,V,D,add,section,foliage
from street import Part,_finish
from weather11 import PAVEMENT,wet_layer

GROUND=.0455
def materials(old):
    m=list(old.data.materials)
    assert len(m)==6
    # The entrance asphalt was copied for wear in paving8. Keep that texture,
    # but separate the road designation from the prior working label.
    for mat in m[:3]:
        if mat.name.startswith('粤汉路 · '):
            mat.name=mat.name.replace('粤汉路 · ','茶山门前 · ')
    m.extend([
      _finish('立杆 · 氟碳白','e0e4df',.32,.40), # 6
      _finish('压铸铝 · 深色','262d2e',.42,.59), # 7
      _finish('灯盘 · 棱镜','c5d5cd',.19,.08), # 8
      _finish('铁艺 · 氧化','333931',.53,.57,(8,8,12)), # 9
      _finish('红砖栏柱','965144',.72,0,(6,8,4),.0018), # 10
      _finish('路界 · 芝麻灰','8f8c83',.72,0,(6,6,12),.0023), # 11
      _finish('近路缘 · 褪红','ad645b',.75,0,(5,5,8),.0014), # 12
      _finish('砖缝与灰槽','6a655b',.89,0,(9,9,8)), # 13
      _finish('步砖 · 灰白','c6bfb1',.78,0,(7,7,12),.0013), # 14
      _finish('步砖 · 窑差','aea899',.75,0,(7,7,12),.0015), # 15
      _finish('红色警戒带 · 旧砖','9b5045',.71,0,(5,5,9),.0015), # 16
      _finish('触感砖 · 黄麻','d4aa57',.59,0,(9,9,8)), # 17
      _finish('路障 · 黄膜','eccc39',.27,.17), # 18
      _finish('路障 · 黑膜','212421',.34,.13), # 19
      _finish('井盖 · 铸钢','514c42',.53,.46,(17,17,19),.0008), # 20
      _finish('缘石 · 泛碱','acaba0',.75,0,(6,7,7),.001), # 21
      _finish('涵洞 · 石色','b4afa2',.75,0,(9,11,7),.0023), # 22
      _finish('浅金反光','d8b04e',.37,.32), # 23
      _finish('烟灰 · 承口','272424',.72,.06,(23,21,16),.001), # 24
      _finish('花坛 · 培土','3d3628',.91,0,(12,12,18),.007), # 25
      foliage('小花坛 · 叶片','4e7434'),foliage('小花坛 · 新叶','81993b'),
      foliage('小花坛 · 暗红','932342'),foliage('小花坛 · 朱红','d35547'),
    ])
    for k in (0,1,2,11,12,13,14,15,16,17,21,22):
        if m[k].name not in PAVEMENT:wet_layer(m[k])
    return m

def mast(group,mats):
    p=Part()
    p.pipe([(0,0,h) for h in (0,.046,.061,.1,.22,1.91,5.34,8.77,10.96,11.016)],
            [.165,.165,.155,.131,.114,.096,.074,.054,.043,.012],14,6,True)
    for i in range(4):
        a=pi*(.25+i/2)
        p.line((.123*cos(a),.123*sin(a),.04),(.123*cos(a),.123*sin(a),.077),.015,7,6)
    p.cube(0,-.105,.528,.113,.014,.321,6)
    for h in (.41,.65):p.line((0,-.1,h),(0,-.118,h),.006,7,6)
    for h in (5.5,8.86,9.00):
        p.line((0,0,h-.062),(0,0,h+.062),.108,6,12)
    def curve(t):return 8.88+.127*(t+.1)**2
    for k in (-1,1):
        p.pipe([(t,k*.34,curve(t))for t in [-.83+i*.157 for i in range(24)]],.034,6,9)
        p.line((-.64,k*.34,curve(-.64)),(0,0,10.24),.0091,9,6)
        p.line((2.61,k*.34,curve(2.61)),(0,0,10.37),.0091,9,6)
    for j in [-.68,-.05,.235,1.025,1.81,2.595]:
        p.line((j,-.346,curve(j)),(j,.346,curve(j)),.031,6,8)
    for j in range(3):
        x=.62+.785*j;z=curve(x)
        p.line((x-.18,0,z-.029),(x+.19,0,z+.087),.061,7,8)
        for y in (-.307,.307):
            p.pipe([(x-.295,y,z-.295*.254*(x+.10)),(x+.295,y,z+.295*.254*(x+.1))],.018,6,5)
        u,v=.287,.297
        for dz,mi in ((-.025,8),(.021,7)):
            pts=[(x+dx,dy,z+dz+dx*.254*(x+.10))for dx,dy in [(-u,-v),(u,-v),(u,v),(-u,v)]]
            p.face(pts[::-1] if dz<0 else pts,mi)
        for sign in (-1,1):
            p.line((x+u*sign,-v,z+.254*(x+.1)*u*sign),(x+u*sign,v,z+.254*(x+.1)*u*sign),.032,7)
    for side in (-1,1):
        p.pipe([(0,0,5.54),(side*.26,0,5.67),(side*.7,0,6.03),(side*1.029,0,6.218)],.032,6,8)
        p.cube(side*1.067,0,6.224,.53,.263,.062,7)
        p.cube(side*1.067,0,6.187,.463,.222,.023,8)
    data=p.finish('弦月灯 · 双曲梁与三联灯盘',mats)
    for f in p.rounded:data.polygons[f].use_smooth=True
    for s in (-1,1):
        for y in (-9.821,13.89,36.61):
            x=s*14.96
            add('弦月灯 · 正向车道',data,group,G+V((x,y,.14)),pi if s==1 else 0)

def paint(group,m):
    p=Part()
    def poly(coords,mat=1,z=.048):
        area=sum(x*y1-y*x1 for (x,y),(x1,y1) in zip(coords,coords[1:]+coords[:1]))
        p.face([(x,y,z)for x,y in (coords if area>0 else coords[::-1])],mat)
    def bar(x,y,w,d,mat=1):
        poly([(x-w*.5,y-d*.5),(x+w*.5,y-d*.5),(x+w*.5,y+d*.5),(x-w*.5,y+d*.5)],mat)
    def arrow(x,y,sign,deflect):
        coords=[(-.106,-2.12),(.106,-2.12),(.106,-.26),(.106+deflect*.94,.84),(.461+deflect*.94,.72),(deflect*1.31,2.16),(-.454+deflect*.94,.72),(-.106+deflect*.94,.84),(-.106,-.22)]
        poly([(x+xx,y+sign*yy) for xx,yy in coords])
    for s in (-1,1):
        for x in (.119,):
            bar(x*s,-10.04,.124,12.68,2)
            bar(x*s,7.878,.124,1.15,2)
            bar(x*s,31.15,.124,13.5,2)
        for x in (3.49,9.04):
            bar(x*s,-10.09,.107,12.56)
            bar(x*s,6.12,.107,4.807)
            for y in (13.11,24.46,30.92,36.16):bar(x*s,y,.104,2.83)
        bar(14.216*s,13.33,.115,45.32,2)
        for j in range(3):bar((6.28 if s==1 else 12.01)*s,-4.06-j*.85,3.52,.236,2)
        for j in range(13):bar(s*(.58+j*1.065),9.93,.49,2.68)
        for x in (1.693,6.195,11.581):arrow(x*s,6.211,s,0)
        for x in (1.747,6.129):arrow(x*s,-12.419,s,-.756 if x<2 and s<0 else -.056*s)
        for j in range(3):bar(s*12.126,-13.04-j*1.261,3.4,.314,2)
    # Lateral island kerb paint and sparse lane marks clear the gate apron.
    for j in range(76):
        a=tau*j/76
        if .79<a<2.355:continue
        a2=a+.043
        poly([(-.72+r*cos(t),-37.8+r*sin(t)) for t,r in ((a,24.17),(a,24.30),(a2,24.30),(a2,24.17))])
    for j in range(116):
        a=tau*j/116
        a2=a+tau/116
        poly([(-.72+r*cos(t),-37.8+r*sin(t))for t,r in ((a,18.72),(a,18.825),(a2,18.825),(a2,18.72))],2)
    p.mount('热熔标线 · 环岛与门前',m,group,G)

def manholes(group,m):
    p=Part()
    for x,y,r in [(2.01,-7.9,.327),(5.092,-12.07,.342),(-7.28,-9.93,.306),(11.39,17.09,.311)]:
        p.line((x,y,.036),(x,y,.0493),r,24,40)
        p.line((x,y,.0492),(x,y,.0502),r*.927,20,40)
        for i in range(-7,8):
            xx=i*r/8.41
            half=sqrt((r*.884)**2-xx*xx)
            p.cube(x+xx,y,.0509,.0037,half*2,.0018,7)
        for j in (-1,1):
            p.line((x,y+j*r*.703,.0501),(x,y+j*r*.703,.0516),.017,24,8)
    p.mount('井盖 · 铸铁',m,group,G)

def entrance(group,m,old):
    # Replace the tiled-over roundabout overlap, keeping the same ring center and radii.
    p=Part()
    def arc(t,r,z):return (-.72+r*cos(t),-37.8+r*sin(t),z)
    for j in range(130):
        a,b=tau*j/130,tau*(j+1)/130
        p.face([arc(a,18.3,GROUND),arc(a,30.4,GROUND),arc(b,30.4,GROUND),arc(b,18.3,GROUND)],0)
        for r,h,r2,h2 in [(18.25,.153,18.56,.153),(18.56,.153,18.56,GROUND),(18.25,GROUND,18.25,.153)]:
            p.face([arc(a,r,h),arc(a,r2,h2),arc(b,r2,h2),arc(b,r,h)],11 if j%7 else 21)
    # Make the gate-side edge land exactly on the polygonal outside of the ring.
    xx=[-14.5]+sorted([arc(tau*j/130,30.4,0)[0]for j in range(65)if -14.5<arc(tau*j/130,30.4,0)[0]<14.5])+[14.5]
    def outer(x):
        a=asin((x+.72)/30.4);i=int((pi/2-a)*130/tau)
        v=arc(tau*i/130,30.4,0);w=arc(tau*(i+1)/130,30.4,0)
        return v[1]+(w[1]-v[1])*(x-v[0])/(w[0]-v[0])
    p.grid([[(x,outer(x),GROUND)for x in xx],[(x,38,GROUND)for x in xx],[(x*.63,48,GROUND)for x in xx]],0)
    p.face([(-14.5,-3.59,.0474),(14.5,-3.59,.0474),(14.5,3.52,.0474),(-14.5,3.52,.0474)],22)
    for j in range(-10,11):
        p.cube(j*1.339,-.035,.0476,.007,7.089,.00034,13)
    for s in (-1,1):
        # Shoulder returns meet the ring at the curb without a grass gap.
        for j in range(14):
            x=14.5+j*.24;x2=x+.24
            p.face([(s*x,outer(s*x),GROUND),(s*x2,outer(s*x2),GROUND),(s*x2,-9.41,GROUND),(s*x,-9.41,GROUND)][::s],0)
    mesh=p.finish('茶山 · 入口路面',m)
    old.data=mesh
    old['R12路面']='已置换'
    old.name='校门前路 · 环岛与导流线'

def kerbs(group,m):
    p=Part();t=Part();rr=Random(314812)
    for s in (-1,1):
        # Gray surface at south, red verge and tactile strip on the longer approach.
        p.cube(s*16.235,17.6,.053,3.34,59,.162,13)
        for j in range(147):
            y=-11.7+j*.4
            for k in range(6):
                x=14.70+k*.56
                mat=(rr.choice((14,14,15,14)) if y<3.7 or k not in (0,5) else rr.choice((12,16,12)))
                if k==2:mat=17
                t.face([(s*(x+dx),y+dy,.141)for dx,dy in [(-.277,-.197),(.277,-.197),(.277,.197),(-.277,.197)]][::s],mat)
                if k==2:
                    for n in range(5):p.cube(s*(x+(n-2)*.092),y,.143,.032,.324,.006,17)
        for j in range(60):
            y=-11.4+j*.98
            p.cube(s*14.511,y,.090,.171,.974,.128,rr.choice((11,21,11)))
            p.cube(s*17.856,y,.076,.143,.973,.142,11)
        # Quarter-circle curb returns at the outside of the ring.
        for j in range(16):
            a=j*pi/32;b=(j+1)*pi/32
            def pt(phi,rad,height):
                return (s*(17.094-rad*cos(phi)),-11.9-rad*sin(phi),height)
            p.face([(s*17.094,-11.9,.1408),pt(a,2.575,.1408),pt(b,2.575,.1408)][::s],12 if j<10 else 16)
            p.face([pt(a,2.558,.152),pt(a,2.698,.152),pt(b,2.698,.152),pt(b,2.558,.152)][::s],11)
            p.face([pt(a,2.698,.041),pt(b,2.698,.041),pt(b,2.698,.152),pt(a,2.698,.152)][::s],21)
            p.face([pt(a,1.047,.143),pt(a,1.343,.143),pt(b,1.343,.143),pt(b,1.047,.143)][::s],17)
        # A sloped fan of paving closes the shoulder where the generic base map resumes.
        p.face([(s*14.40,38,.135),(s*14.4,47.11,.135),(s*11.81,48,.052),(s*9.135,48,.052)][::s],15)
        p.face([(s*14.40,38,.035),(s*14.4,38,.135),(s*9.135,48,.052),(s*9.135,48,.019)][::s],11)
        for j in range(12):
            x=s*17.868;y=-11.49+j*4.13
            p.cube(x,y,.843,.337,.41,1.603,10)
            p.cube(x,y,.245,.405,.49,.27,10)
            for h,width in [(1.53,.385),(1.59,.454),(1.686,.399)]:p.cube(x,y,h,width,width+.012,.087,10)
            p.cube(x,y,1.746,.48,.527,.057,21)
            for h in (.49,.817,1.142,1.469):p.cube(x,y,h,.339,.412,.008,13)
            if j==11:break
            p.cube(x,y+2.065,.233,.215,4.13,.302,10)
            p.cube(x,y+2.065,.393,.236,4.13,.049,10)
            for h in (.48,1.285,1.477):p.cube(x,y+2.065,h,.051,4.13,.043,9)
            for l in range(25):p.cube(x,y+.32+l*.1456,.954,.026,.027,1.126,9)
        # Emergency-post gate-side divider frames visible beneath the front lintel.
        x=s*3.52;ya=-5.61;yb=-3.84
        for yy in (ya,yb):
            p.cube(x,yy,.065,.34,.18,.04,21)
            p.line((x,yy,.078),(x,yy,.932),.026,11)
        for h in (.221,.907):p.line((x,ya,h),(x,yb,h),.023,11)
        for j in range(11):
            yy=ya+(j+1)*(yb-ya)/12
            p.line((x,yy,.211),(x,yy,.918),.011,9,5)
    p.mount('路缘 · 围墙与铁艺',m,group,G,0,.0026)
    t.mount('步砖 · 界面与触感带',m,group,G)

def bollards(group,m):
    # Follow each actual footpoint, including the positional adjustment in paving8.
    count=0
    for ob in D.collections['15　牌坊︱花钵与路障球'].objects:
        if not ob.name.startswith('圆形路障'):continue
        p=Part();phase=.841*count
        for j in range(20):
            def ring(t,h):
                r=.265*sqrt(1-((h-.297)/.25)**2)
                a=phase+tau*(j+t)/20
                return (r*cos(a),r*sin(a),h)
            p.grid([[ring(t+shear,h)for t in (0,.5,1)] for shear,h in [(0,.252),(-.29,.273),(-.56,.295),(-.84,.317),(-1.13,.339)]],18 if j%2 else 19)
        b=p.mount('反光带 · 黄黑斜纹',m,group,(0,0,0))
        b.parent=ob;count+=1
    return count

def innerbed(group,m):
    # The camera-facing centre is low enough to leave an unobstructed view beneath the arch.
    p=Part();q=Part();rng=Random(22784);r=rng.random
    def pt(a,r,h):return (r*cos(a),r*sin(a),h)
    for j in range(44):
        a=j*tau/44;b=(j+.991)*tau/44
        p.grid([[pt(a,r,z),pt(b,r,z)]for r,z in ((2.787,.04),(2.787,.261),(2.756,.294),(2.46,.294),(2.46,.246))],22 if j%8 else 11)
    p.line((0,0,.066),(0,0,.264),2.49,25,64)
    for j in range(620):
        a=r()*tau;rad=2.412*sqrt(r());h=.299+.317*(1-rad**2/6.05)+.075*r();x=rad*cos(a);y=rad*sin(a)
        for k in range(6):
            w=r()*tau;u=cos(w);v=sin(w)
            q.face([(x,y,h-.076),(x+.066*u-.037*v,y+.066*v+.037*u,h),(x+.151*u,y+.151*v,h+.06*r()),(x+.066*u+.037*v,y+.066*v-.037*u,h)],26+int(r()>.46))
        if rad<1.85 and r()>.23:
            for k in range(4):
                w=k*1.571+a;u=cos(w);v=sin(w)
                q.face([(x,y,h+.02),(x+.046*u-.042*v,y+.046*v+.042*u,h+.069),(x+.077*u,y+.077*v,h+.043),(x+.046*u+.042*v,y+.046*v-.042*u,h+.066)],28+int(r()>.63))
    for p0,name in ((p,'门内 · 低矮花台'),(q,'门内 · 时花')):
        p0.mount(name,m,group,G+V((.21,17.88,0)))

def apply(common):
    old=D.objects['校门前路 · 环岛与导流线']
    if old.get('R12路面'):return
    group=section('茶山 · 门内外道路复校',common)
    m=materials(old)
    entrance(group,m,old)
    paint(group,m)
    mast(group,m)
    kerbs(group,m)
    manholes(group,m)
    innerbed(group,m)
    n=bollards(group,m)
    group['证据']='华农形象宣传片 20260618 约 16 与 17 秒。早期资料仅校验固定材质和尺度关系。'
    print('STREET12',len(group.objects),n,flush=True)
