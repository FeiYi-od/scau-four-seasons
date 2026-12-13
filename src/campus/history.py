# SPDX-License-Identifier: GPL-3.0-only
"""Two SCAU buildings. Only the geolocated gatehouse enters the master scene."""
import bpy
import numpy as np
from math import cos, sin, pi, sqrt, atan2
from pathlib import Path
import archkit as k

HERE=Path(__file__).resolve().parent
XY=(-1216.051,60.148)
B='园门老红砖';W='园门红木';S='水刷石';T='水磨石';L='灰塑';G='门窗铜花';Q='基座花岗石';F='剁斧花岗石'
k.palette.update({B:('C5654A',.81,0,'brick'),W:('753832',.53,0,'plaster'),
    S:('C3B8A9',.78,0,'stone'),T:('ADA298',.46,0,'stone'),L:('D8CFC1',.64,0,'stone'),
    G:('BF924F',.32,.68,''),'门楼墨字':('2B2A27',.55,.13,'')})

def floor_level():
    a=np.load(HERE/'build'/'relief.npy',mmap_mode='r')
    u=(XY[0]+1780)/2-.5;v=(1270-XY[1])/2-.5
    i,j=int(u),int(v);u-=i;v-=j
    return float((1-v)*((1-u)*a[j,i]+u*a[j,i+1])+v*((1-u)*a[j+1,i]+u*a[j+1,i+1]))+.31

def place(b,col,pos,src):
    obs=b.finish()
    for o in obs:
        if o.name not in col.objects:col.objects.link(o)
        for c in list(o.users_collection):
            if c!=col:c.objects.unlink(o)
        o.location=pos;o['形制依据']=src
    return obs

def build(parent_collection):
    b=k.Build('1935 标本园传达室');box=b.box
    b.g('花岗岩勒脚与踏步',.009)
    box(0,0,-.343,3.62,3.12,.686,Q)
    box(0,0,.04,3.66,3.16,.08,F)
    for i in range(3):box(.72,-1.735-.306*i,-.383-.119*i,1.54,.31,.71,Q)
    for side in (-1,1):
        box(0,side*1.525,.126,3.55,.08,.092,Q)
    b.g('清水墙与山花',.004)
    # South elevation, opening on the right, service window on the left.
    for a,d,z,h in [(-1.75,-1.24,.08,2.66),(-.32,.21,.08,2.66),(1.23,1.75,.08,2.66),
                    (-1.24,-.32,.08,.99),(-1.24,-.32,2.18,2.66),(.21,1.23,2.25,2.66)]:
        box((a+d)/2,-1.376,(z+h)/2,d-a,.248,h-z,B)
    for x in (-1.107,1.107):box(x,1.376,1.37,1.286,.248,2.58,B)
    for z,h in [(.08,.99),(2.18,2.66)]:box(0,1.376,(z+h)/2,.928,.248,h-z,B)
    def roof(y):return 2.77+1.08*(1-(1.0+y*y/.145)**.5/(1.0+1.95**2/.145)**.5)**1.3
    ys=[1.95*i/22 for i in range(-22,23)]
    for s in [-1,1]:
        box(s*1.63,0,1.37,.24,2.504,2.58,B)
        b.skin([[(x,y,2.65) for y in ys]+[(x,y,roof(y)-.082) for y in ys[::-1]]
                for x in [s*1.63-.12,s*1.63+.12]],B,False,True,True)
    b.g('花岗石门框与木格',.003)
    for x in (.163,1.277):box(x,-1.407,1.135,.146,.31,2.11,F)
    box(.72,-1.407,2.271,1.31,.324,.169,F)
    box(.72,-1.339,1.137,1.021,.078,2.114,W)
    for x in (.307,.72,1.133):box(x,-1.393,1.121,.078,.058,2.093,W)
    for z in (.17,.956,2.105):box(.72,-1.394,z,.914,.059,.105,W)
    for x in (.516,.924):
        box(x,-1.402,.56,.29,.038,.575,W)
        box(x,-1.388,1.528,.326,.023,1.045,'玻璃')
        for z in (1.267,1.529,1.79):box(x,-1.409,z,.336,.033,.032,W)
    b.rod((1.092,-1.44,.91),(1.092,-1.44,1.121),.016,G)
    for x,s in [(-.78,-1),(0,1)]:
        box(x,1.351*s,1.576,.934,.049,1.194,'内衬阴影')
        box(x,1.402*s,1.576,.931,.025,1.18,'玻璃')
        box(x,1.418*s,.981,1.1,.344,.096,F)
        box(x,1.403*s,2.219,1.076,.26,.094,F)
        for i in range(5):box(x+(i-2)*.219,1.438*s,1.58,.036 if i%2 else .065,.063,1.16,W)
        for i in range(4):box(x,1.444*s,1.04+.369*i,.936,.067,.061 if i in (0,3) else .036,W)
    b.g('烟囱与檐椽',.004)
    box(1.016,-.45,3.634,.365,.404,1.361,B)
    for x in (.88,1.152):
        for y in (-.599,-.301):box(x,y,4.374,.098,.113,.134,B)
    box(1.016,-.45,4.47,.466,.518,.073,Q)
    box(1.016,-.45,4.521,.393,.442,.036,F)
    for s in [-1,1]:
        box(0,1.508*s,2.615,3.652,.155,.142,W)
        for i in range(-10,11):box(i*.182,1.683*s,2.622,.062,.434,.078,W)
    b.g('卷棚与釉瓦')
    b.skin([[(x,y,roof(y)+d) for y in ys]+[(x,y,roof(y)-.143) for y in ys[::-1]] for x,d in [(-1.99,0),(1.99,0)]],'瓦底阴影',False,True,True)
    for i in range(-11,12):
        x=i*.178
        b.stroke([(x,y,roof(y)+.031) for y in ys],.067 if abs(i)==11 else .047,'绿釉筒瓦',10)
        if i<11:
            b.skin([[(x+q,y,roof(y)+h) for q,h in [(0,.028),(.089,.002),(.178,.028)]] for y in ys],'老化瓦' if i%5==1 else '绿釉板瓦',True)
            for j in range(2,43,3):
                b.rod((x+.036,ys[j],roof(ys[j])+.014),(x+.142,ys[j],roof(ys[j])+.014),.007,'压脊瓦',5)
        for s in [-1,1]:
            b.rod((x,s*1.923,2.783),(x,s*1.979,2.783),.063,'压脊瓦',14)
            b.rod((x,s*1.976,2.783),(x,s*1.987,2.783),.039,'绿釉筒瓦',12)
            if i<11:b.panel([(x+.01,2.772),(x+.168,2.772),(x+.089,2.674)],1.945*s,.03,'绿釉板瓦')
    obs=place(b,parent_collection,(*XY,floor_level()),'https://scau.edu.cn/2025/0220/c18772a399728/page.htm')
    for o in obs:o['定位资料']='OSM node 8148205724';o['地上层数']=1
    return obs

def lettering(b):
    paths=[Path('/System/Library/Fonts/Supplemental/Songti.ttc'),Path('/System/Library/Fonts/STHeiti Medium.ttc'),Path('/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc')]
    paths=sorted(Path('/System/Library/AssetsV2/com_apple_MobileAsset_Font8').glob('*/AssetData/Kaiti.ttc'))+paths
    path=next((p for p in paths if p.is_file()),None)
    if not path:return
    font=bpy.data.fonts.load(str(path),check_existing=True)
    b.g('右起门额')
    for i,ch in enumerate('所習講林農'):
        c=bpy.data.curves.new('字形','FONT');c.font=font;c.body=ch;c.extrude=.018;c.resolution_u=3
        ob=bpy.data.objects.new('拓字',c);bpy.context.collection.objects.link(ob)
        ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get());m=ev.to_mesh()
        a=np.asarray([tuple(v.co) for v in m.vertices]);a-=(a.max(0)+a.min(0))/2
        x=(i-2)*.756;r=-.276*x
        a=a*.719/max(np.ptp(a[:,0]),np.ptp(a[:,1]));start=len(b.verts)
        b.verts.extend((x+u*cos(r)-v*sin(r),-.346-w,5.056-.136*x*x+v*cos(r)+u*sin(r)) for u,v,w in a)
        for p in m.polygons:b.face(tuple(start+j for j in p.vertices),'门楼墨字')
        ev.to_mesh_clear();bpy.data.objects.remove(ob,do_unlink=True);bpy.data.curves.remove(c)
    if not font.users:bpy.data.fonts.remove(font)

def gate_asset(parent_collection):
    """Freestanding asset, local origin, no campus coordinates."""
    b=k.Build('2024 农林讲习所门楼');box=b.box
    def line(pts,y,r,mat):b.stroke([(x,y,z) for x,z in pts],r,mat,8)
    def arch(x,r,spring,rise,top,d):
        curve=[(x+r*cos(pi*i/48),spring+rise*sin(pi*i/48)) for i in range(49)]
        b.panel(curve+[(x-r,top),(x+r,top)],0,d,S)
        for h,w,mat in [(.042,.042,L),(.14,.026,T),(.222,.025,L)]:
            line([(a,z+h) for a,z in curve],-d/2,w,mat)
    def flower(x,y,z,r,mat,n):
        for radius in (.188,.31):
            line([(x+radius*r*cos(i*pi/16),z+radius*r*sin(i*pi/16)) for i in range(33)],y,.019,mat)
        for j in range(n):
            t=j*pi*2/n
            line([(x+r*(.631+.363*cos(a))*cos(t+.22*sin(a)),z+r*(.631+.363*cos(a))*sin(t+.22*sin(a))) for a in [i*pi/7 for i in range(15)]],y,.018,mat)
    b.g('拱券与柱座',.007)
    # circular segment across the main opening
    def crown(x):return 3.947-4.02+sqrt(4.02**2-x*x)
    xs=[i*2.225/32 for i in range(-32,33)]
    b.panel([(x,crown(x)) for x in xs]+[(2.225,6.46),(-2.225,6.46)],0,.664,S)
    for h,w,mat in [(.04,.052,L),(.137,.031,T),(.227,.028,L),(1.691,.027,T)]:
        line([(x,crown(x)+h) for x in xs],-.34,w,mat)
    b.panel([(-.19,3.88),(.19,3.88),(.294,4.356),(-.294,4.356)],0,.826,T)
    for s in [-1,1]:
        x=s*2.61
        box(x,0,3.39,.79,.837,6.78,S)
        for z,w,h in [(.147,1.163,.294),(.359,1.067,.13),(.481,.976,.092),(.644,.971,.109),(.77,.896,.074),(2.807,.918,.077),(2.917,1.032,.133),(6.246,.943,.096),(6.357,1.022,.128),(6.471,1.18,.11),(6.626,1.272,.203),(6.79,1.304,.092)]:
            box(x,0,z,w,w+.046,h,T if h<.14 else S)
        box(x,0,7.169,.527,.57,.763,S)
        b.panel([(x-.425,7.492),(x+.425,7.492),(x+.425,7.664),(x+.284,7.61),(x,7.866),(x-.284,7.61),(x-.425,7.664)],0,.793,T)
        box(s*4.365,0,.621,2.739,.542,1.242,S)
        box(s*4.365,0,1.252,2.791,.65,.089,L)
        box(s*4.365,0,3.736,2.741,.549,.518,S)
        for xx in (3.113,5.539):box(s*xx,0,2.37,.243,.559,2.257,S)
        for z,w,h in [(3.935,.625,.087),(4.098,.741,.227),(4.28,.871,.114),(4.415,.791,.127),(4.568,.9,.107)]:
            box(s*4.36,0,z,2.841,w,h,T if h<.121 else S)
        vol=[(s*a,z) for a,z in [(2.919,6.03),(3.267,6.018),(3.513,5.931),(3.658,5.74),(3.664,5.217),(3.675,5.548),(4.033,5.512),(4.25,5.371),(4.38,5.13),(4.44,4.889),(4.604,4.718),(4.76,4.684),(5.76,4.684)]]
        b.panel(vol[:3]+vol[3:4]+vol[5:]+[(s*5.76,4.454),(s*2.919,4.454)],0,.504,S)
        line(vol,-.288,.059,T)
        xx=s*5.889
        box(xx,0,2.265,.505,.732,4.53,S)
        for z,w,h in [(4.573,.78,.122),(4.751,.672,.247),(4.925,.934,.112),(5.041,.675,.14),(5.18,.446,.144)]:box(xx,0,z,w,w,h,T if h<.134 else S)
        b.rod((xx,0,5.231),(xx,0,5.422),.148,T,18,.04)
    b.g('灰塑山花')
    edge=[(0,8.044),(.748,7.413),(.883,7.496),(1.014,7.485),(1.2,7.277),(1.352,7.49),(1.53,7.51),(1.631,7.437),(1.918,7.018),(2.426,7.018)]
    top=[(-x,z) for x,z in edge[:0:-1]]+edge
    b.panel(top+[(2.424,6.32),(-2.424,6.32)],0,.689,S)
    line(top,-.356,.056,T)
    for z,d,h in [(6.289,.841,.129),(6.421,.934,.119),(6.565,1.079,.116),(6.695,1.132,.152)]:
        box(0,0,z,5.873,d,h,T if h<.128 else S)
    flower(0,-.389,7.118,.312,L,11)
    for s in [-1,1]:
        for i in range(5):
            x=s*(.434+i*.25)
            b.relief(x,-.381,7.104-i*.024,0,L,.14,1.3,i*.7)
        line([(s*(.294+1.666*i/44),5.965+.145*sin(i*pi/11)-.277*(i/44)**3) for i in range(45)],-.371,.069,L)
        for j in range(12):b.relief(s*(.422+.138*j),-.421,5.957+.14*sin(j*.3*pi)-.202*(j/11)**3,0,L,.081,1.16,j)
        flower(s*1.826,-.39,5.679,.203,L,7)
    flower(0,-.392,6.01,.141,L,7)
    b.g('铜花漏窗')
    for s in [-1,1]:
        x=s*4.337
        flower(x,0,2.389,.42,G,11)
        for i in range(12):
            u=i*pi/6;b.relief(x+.54*cos(u),0,2.389+.54*sin(u),0,G,.158,1.14,u)
        for i in range(4):
            r=1.072-i*.126
            line([(x+u,2.381+v) for u,v in [(-r,-r),(-r,r),(r,r),(r,-r),(-r,-r)]],0,.019,G)
        for j in range(-4,5):
            for sign in [-1,1]:
                for v in (True,False):
                    line([(x+(j*.235 if v else sign*q),2.38+(sign*q if v else j*.235)) for q in (.949,1.103)],0,.014,G)
        b.g('斜向侧门'+str(s),.005)
        # Each side is drawn in its own frame then turned towards the forecourt.
        arch(2.038,1.324,2.085,1.041,3.714,.519)
        for a in (.429,3.598):
            box(a,0,2.249,.595,.713,4.498,S)
            for z,w,h in [(.122,.751,.244),(.299,.66,.112),(3.566,.674,.086),(4.394,.751,.136)]:box(a,0,z,w,w,h,T)
        for z,w,h in [(3.695,.655,.114),(3.793,.715,.087),(4.346,.573,.104),(4.465,.706,.136)]:box(2.038,0,z,3.435,w,h,S)
        for j in range(16):
            a=.704+.175*j
            line([(a-.065,3.82),(a+.086,4.3)],0,.022,G)
            line([(a+.086,3.82),(a-.065,4.3)],0,.022,G)
        t=-s*.321
        b.verts[:]=[(s*5.96+s*x*cos(t)-y*sin(t),s*x*sin(t)+y*cos(t),z) for x,y,z in b.verts]
        if s<0:b.faces[:]=[f[::-1] for f in b.faces]
        b.g('铜花漏窗')
    lettering(b)
    obs=place(b,parent_collection,(0,0,0),'https://scau.edu.cn/2025/0220/c18772a399727/page.htm')
    for ob in obs:
        ob['定位资料']='独立资产，洪泽湖西侧，未定位'
        for p in ob.data.vertices:p.co.x*=9.85/(5.96+3.9735*cos(.321)+.3755*sin(.321))
    return obs
