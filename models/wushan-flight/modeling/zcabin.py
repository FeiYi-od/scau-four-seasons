# SPDX-License-Identifier: GPL-3.0-only
"""Z-20 passenger compartment, front glass cockpit and separate navigation display.
Regenerate the instrument art with python zcabin.py --atlas (Pillow).
"""
from pathlib import Path
from math import sin,cos,tau,pi,radians
import sys
BASE=Path(__file__).parent
ART=BASE/'art'/'glass.png'


def draw():
    from PIL import Image, ImageDraw, ImageFont
    from functools import lru_cache
    sheet=Image.open(BASE/'art'/'panel.png').convert('RGB')
    @lru_cache(None)
    def font(n):
        for f in ('msyhbd.ttc','NotoSansCJK-Bold.ttc','DejaVuSans.ttf'):
            try:return ImageFont.truetype(f,n)
            except OSError:pass
        return ImageFont.load_default(n)
    white='#e3f4f4';grid='#386675';green='#78fbb1';blue='#69e8fb';gold='#f8cb4f';ink='#081820'
    def txt(x,y,s,n=21,k=white):
        d.text((x,y),str(s),k,font(n),anchor='mm')
    def rect(x,y,w,h,c=ink,b=grid):
        d.rectangle((x,y,x+w,y+h),c,b,2)
    def ln(pts,c=white,t=3):
        d.line(pts,fill=c,width=t)
    def write(i):
        sheet.paste(im,((i%8)*512,(i//8)*512))
    d=ImageDraw.Draw(sheet)
    rect(212,397,88,44,'#10181a','#10181a')
    for i in range(16,32):
        im=Image.new('RGB',(512,512),ink)
        d=ImageDraw.Draw(im)
        if i<21:
            for x,s in enumerate(['飞行','导航','系统','数据','设置']):
                rect(x*102+3,4,96,39,'#15465b' if x==i-16 else ink)
                txt(x*102+52,23,s,21,green if x==i-16 else white)
            ln([(12,465),(500,465)],grid)
            txt(62,486,'北斗',19,blue)
            txt(259,486,'华农 · 五山',20)
            txt(446,486,'自动',19,green)
        if i==16:
            rect(89,59,334,221,'#306897')
            rect(89,280,334,111,'#885b37','#885b37')
            for j in range(-6,4):
                y=280+j*29
                w=167 if j==0 else 58 if not j%2 else 29
                ln([(256-w,y),(256+w,y)],white,2)
                if j and not j%2:
                    for s in (-1,1):txt(256+s*81,y,abs(5*j),17)
            for s in (-1,1):
                p=[(256+s*x,y) for x,y in ((135,274),(65,274),(43,287),(12,274))]
                ln(p,ink,11);ln(p,gold,6)
            for j in range(-5,6):
                a=radians(j*10)
                ln([(256+r*sin(a),270-r*cos(a)) for r in (177,194)],white,4)
            d.polygon([(245,103),(267,103),(256,79)],gold)
            for x in (9,433):
                rect(x,58,70,337,'#102933')
                for j in range(-3,4):
                    y=228+51*j
                    txt(x+35,y,120-10*j if x<20 else 300-50*j,21)
                    ln([(x+3,y-25),(x+18,y-25)],white,2)
                rect(x-3,205,76,46,ink,green)
                txt(x+35,227,120 if x<20 else 300,25,green)
            for j in range(-5,6):
                x=256+44*j
                ln([(x,401),(x,414)],white,3)
                if j%2==0:txt(x,431,(360+10*j)%360,21)
            rect(218,409,76,45,ink,green);txt(256,432,'000',23,green)
        elif i==17:
            rect(9,55,494,395,'#172e2b')
            for j in range(13):
                x=29+j*37
                ln([(x,58),(x-13,219),(x+4,446)],'#304b43',3)
                ln([(13,x+36),(283,x+16),(498,x+42)],'#355449',3)
            d.polygon([(146,228),(214,196),(306,227),(323,294),(271,302),(211,252),(153,261)],'#145981')
            for r in (77,151,191):
                d.ellipse((256-r,256-r,256+r,256+r),outline='#468573',width=2)
            pts=[(34,414),(147,316),(256,277),(360,153),(469,124)]
            ln(pts,blue,5)
            for x,y in pts:d.ellipse((x-7,y-7,x+7,y+7),ink,green,3)
            d.polygon([(256,233),(239,281),(256,271),(273,281)],gold)
            txt(106,288,'五山',24);txt(370,340,'华农',25);txt(390,119,'泰山',23)
            txt(81,86,'北 ↑',23,green)
        elif i==18:
            for j,(s,v) in enumerate([('转速',83),('扭矩',58),('温度',66),('油压',75)]):
                y=86+96*j
                txt(256,y,s,22)
                for k in range(2):
                    x=26+k*267
                    p=v+k
                    rect(x,y+22,192,21,ink,grid)
                    rect(x,y+22,p*1.92,21,green,green)
                    txt(x+80,y,p,26,green)
                    ln([(x+171,y+17),(x+171,y+48)],gold,3)
            txt(93,434,'左发',23,blue);txt(424,434,'右发',23,blue)
        elif i in (19,20):
            for j,text in enumerate(['液压','电源','航电','燃油']):
                y=106+j*90
                txt(88,y,text,27,white)
                rect(159,y-21,222,42)
                rect(170,y-12,185-j*15,24,green,green)
                txt(447,y,'正常',23,green)
        elif i<25:
            txt(256,64,['通信','导航','主频','识别'][i-21],52)
            rect(22,124,468,234,'#070f13')
            txt(256,239,['121.500','108.300','125.000','1200'][i-21],85,green)
            txt(256,427,'音量      预置      选择',33)
        else:
            txt(256,62,['照明','航电','通信','导航','液压','电源','客舱'][i-25],59)
            ln([(24,140),(488,140)],white,5)
            for y in (212,435):txt(256,y,'关      自动      开',39)
        write(i)
    ART.parent.mkdir(exist_ok=True)
    sheet.save(ART)


if __name__=='__main__' and '--atlas' in sys.argv:
    draw()
    sys.exit(0)

import bpy
import numpy as np
from cabin import Mesh,Instruments,X,Y,Z,ry,rx,rz,K,G,S,H,W,R,palette,node,V
from cabin import _huey_seats,_panel,_dial,_web


def _screen(name,parent,source,image,emission=.62):
    m=bpy.data.materials.new('AV_ZMap' if name=='Z20_Map' else 'AV_ZGlass')
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    t=m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image=image
    t.location.x=-420
    p.inputs['Roughness'].default_value=.46
    m.node_tree.links.new(t.outputs[0],p.inputs['Base Color'])
    m.node_tree.links.new(t.outputs[0],p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value=emission
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(source.v,[],source.f)
    mesh.materials.append(m)
    uv=mesh.uv_layers.new(name='Displays')
    uv.data.foreach_set('uv',[t for u in source.uv for t in u])
    mesh.update()
    return node(name,parent,mesh=mesh)


def _glass(b,art,parent):
    # Five independently framed colour displays. The right-seat navigation display
    # has its own draw call and full-range UVs to accept an in-flight map.
    img=bpy.data.images.load(str(ART))
    img.pack()
    for k,(y,index) in enumerate([(.652,16),(.326,17),(0,18),(-.326,17),(-.652,16)]):
        b.box(3.473,y,1.596,.057,.316,.282,'tire',.009)
        b.box(3.445,y,1.596,.008,.287,.243,'gun',.003)
        if k==3:
            rgb=np.empty(4096*2048*4,dtype=np.float32)
            img.pixels.foreach_get(rgb)
            region=rgb.reshape(2048,4096,4)[512:1024,512:1024]
            nav=bpy.data.images.new('Z20_Nav',width=512,height=512,alpha=False)
            nav.pixels.foreach_set(region.ravel())
            nav.update()
            nav.pack()
            plane=Instruments()
            plane.face(17,(3.4403,y,1.596),.258,.218)
            plane.uv=[(0,0),(1,0),(1,1),(0,1)]
            _screen('Z20_Map',parent,plane,nav,.86)
        else:
            art.face(index,(3.4403,y,1.596),.258,.218)
        for s in (-1,1):
            for j in range(6):
                for u,v in [(s*.145,(j-2.5)*.035),((j-2.5)*.041,s*.124)]:
                    b.box(3.438,y+u,1.596+v,.015,.016,.014,'seat',.003)
                    b.box(3.429,y+u,1.596+v,.003,.010,.008,'slate')
                    b.box(3.427,y+u,1.596+v,.001,.005,.0018,'sky')
            for t in (-1,1):
                u=y+s*.141;v=1.596+t*.124
                b.cyl(3.437,u,v,.021,.011,'rubber',14,X)
                b.cyl(3.424,u,v,.007,.009,'gun',10,X)
                b.box(3.420,u,v+.004,.002,.0015,.007,'sky')
    # Banks below the displays.
    for s in (-1,1):
        for j in range(4):
            _panel(b,art,3.462,s*(.279+.15*j),1.395,.145,.107,25+(j+int(s>0))%7)
    for y,i,a,n in [(.13,4,20,None),(0,0,-25,'UH_Airspeed'),(-.13,1,44,'UH_Altimeter')]:
        _dial(b,art,parent,3.458,y,1.388,.045,i,a,n)
    for j in range(6):
        _panel(b,art,2.774+j*.118,0,1.315,.197,.113,21+j,pi/2,'radio' if j<4 else 'bank')
        for s in (-1,1):
            _panel(b,art,2.774+j*.118,s*.161,1.315,.117,.113,25+(j+int(s>0))%7,pi/2)
    for s in (-1,1):
        for j in range(6):
            _panel(b,art,2.366+j*.151,s*.135,2.354,.242,.137,25+(j+int(s>0))%7,-pi/2)
    _screen('Z20_InstrumentArt',parent,art,img)


def _pilot_deck(parent):
    b=Mesh();art=Instruments()
    # Side-by-side crashworthy seats, controls at the original grip height.
    prior=set(parent.children)
    _huey_seats(b,parent)
    b.v=[(x,y+(.02 if y>0 else -.02),z) for x,y,z in b.v]
    # Keep the starboard collective between armrest and centre console.
    b.v=[(x,y-.027 if -.32<y<-.18 else y,z) for x,y,z in b.v]
    b.finish('Z20_PilotStations',parent)
    for o in set(parent.children)-prior:
        o.location.x+=.897
        o.location.z+=.235
        if o.name.endswith('_R'):o.location.y-=.047 if 'Collective' in o.name else .020
        if o.name.endswith('_L'):o.location.y+=.020
    b=Mesh()
    # Dark energy-absorbing shield with raised canopy demisters.
    b.box(3.583,0,1.541,.236,1.674,.421,'gun',.031)
    b.box(3.504,0,1.515,.084,1.658,.356,'seat',.023)
    b.box(3.549,0,1.763,.351,1.685,.047,'tire',.016)
    b.box(3.694,0,1.721,.246,1.396,.100,K,.021)
    b.box(3.334,0,1.153,.423,.468,.256,'gun',.021)
    b.box(3.031,0,1.165,.796,.444,.269,'case',.019)
    b.box(3.055,0,1.291,.775,.468,.028,'tire',.008)
    b.box(2.751,0,2.406,1.026,.567,.089,'gun',.014)
    b.box(2.751,0,2.452,1.044,.513,.054,'case',.014)
    for s in (-1,1):
        b.box(3.524,s*.822,1.528,.237,.043,.418,'tire',.012)
        b.box(3.591,s*.448,1.789,.116,.482,.016,'gun',.005)
        for j in range(8):
            b.box(3.543+j*.013,s*.448,1.798,.007,.438,.003,K)
        for j in range(10):
            b.cyl(3.372,s*(.053+j*.079),1.762,.008,.004,'steel',8,X)
        b.box(2.507,s*.555,1.104,.263,.486,.117,'gun',.015)
        for j in (-1,1):
            m=s*.565+j*.206
            b.rod((2.393,m,1.054),(2.47,m,1.456),.022,'gun',14)
            b.cyl(2.463,m,1.372,.175,.014,'steel',14,ry(.196)@Z)
            b.cyl(2.391,m,1.061,.062,.032,'case',14,Y)
        b.tube([(2.302,s*.712,1.563),(2.278,s*.712,1.834),(2.316,s*.712,2.062),
                (2.319,s*.712,2.141)],.012,'tire')
        b.tube([(2.4,s*.259,2.377),(2.434,s*.259,2.309),(2.675,s*.259,2.309),
                (2.704,s*.259,2.377)],.010,'tire')
        b.box(2.165,s*.929,1.816,.063,.167,1.241,'case',.013)
        b.tube([(2.124,s*.929,t) for t in (1.57,1.855,2.081)],.016,'pipe')
        b.tube([(2.14,s*.929,1.57),(2.071,s*.929,1.622),(2.071,s*.929,1.874),
                (2.141,s*.929,1.929)],.014,'tire')
    _glass(b,art,parent)
    b.finish('Z20_Cockpit',parent)


def _crash_seat(b,x,y,s):
    # Independent tubular frame and four-point shoulder restraint.
    def p(u,v,w):return V((x+u*s,y+v,w))
    for k in (-1,1):
        b.rod(p(.032,k*.202,1.027),p(.018,k*.202,1.927),.014,'gun')
        b.rod(p(.037,k*.198,1.100),p(.374,k*.198,1.309),.017,'case')
        b.rod(p(.156,k*.198,1.046),p(.127,k*.198,1.285),.016,'pipe')
        b.cyl(*p(.128,k*.198,1.319),.041,.024,'gun',14,Y)
        b.box(*p(.078,k*.196,1.040),.218,.059,.031,'gun',.006)
        b.rod(p(.045,k*.204,1.35),p(.420,k*.204,1.35),.013,'gun')
    b.box(*p(.215,0,1.332),.442,.432,.036,'case',.007)
    b.box(*p(.220,0,1.381),.418,.406,.076,'fabric',.024)
    b.box(*p(.029,0,1.664),.057,.423,.539,'olive',.016)
    for j in range(4):
        b.box(*p(.074,0,1.483+j*.106),.069,.386,.109,'fabric',.017)
    b.box(*p(.043,0,1.973),.105,.314,.145,'seat',.028)
    for k in (-1,1):
        b.box(*p(.087,k*.109,1.900),.048,.089,.047,'gun',.008)
        _web(b,[p(.085,k*.119,1.899),p(.121,k*.122,1.829),p(.12,k*.079,1.606),
                p(.12,k*.058,1.467),p(.247,k*.026,1.435)],.043,'tire')
        _web(b,[p(.145,k*.214,1.332),p(.207,k*.189,1.419),p(.252,k*.033,1.432)],.045,'seat')
        b.box(*p(.125,k*.093,1.703),.012,.057,.046,'pipe',.003)
        b.box(*p(.132,k*.093,1.703),.007,.041,.026,'rubber',.002)
        b.cyl(*p(.141,k*.177,1.436),.017,.009,'steel',10)
    b.cyl(*p(.250,0,1.438),.022,.035,'steel',16)
    b.cyl(*p(.250,0,1.454),.011,.024,'seat',16)
    b.box(*p(.253,0,1.462),.014,.038,.006,'red',.002)
    # Rear pocket and strap.
    b.box(*p(-.019,0,1.613),.062,.325,.242,'olive',.014)
    b.box(*p(-.048,0,1.676),.026,.334,.112,'fabric',.008)
    b.box(*p(-.066,0,1.628),.011,.056,.032,'gun',.003)


def _trim(b):
    # Deck tracks, lashing eyes and non-slip strips.
    b.box(.586,0,1.011,5.785,2.239,.018,'case')
    b.slab([(3.453,-1.09),(3.80,-.95),(3.998,-.725),(3.998,.725),
            (3.80,.95),(3.453,1.09)],1.001,.019,'case')
    for i in range(8):
        y=(i-3.5)*.281
        b.box(.525,y,1.020,5.511,.031,.006,'gun')
        b.box(.525,y,1.022,5.5,.012,.004,'pipe')
        for j in range(10):
            x=-2.084+j*.522
            b.cyl(x,y,1.024,.008,.025,'gun',12)
            b.cyl(x,y,1.028,.007,.017,'tire',12)
            b.cyl(x,y,1.032,.025,.004,'pipe',8,Y)
    for j in range(3):
        for i in range(5):
            b.box(-.520+.36*j,.415*(i-2),1.025,.31,.228,.006,'pad',.002)
    # Aft utility lockers, sound insulation and ceiling rails.
    b.box(-2.302,0,1.739,.056,2.223,1.461,'case')
    b.box(-.086,0,2.475,4.419,2.206,.028,'case')
    for i in range(5):
        y=(i-2)*.390
        b.box(-2.083,y,1.601,.372,.362,1.101,'gun',.014)
        b.box(-1.884,y,1.628,.032,.326,.996,'slate',.012)
        for j in range(5):
            b.box(-1.864,y,1.949-j*.036,.019,.227,.015,K,.005)
        b.box(-1.865,y,1.494,.015,.206,.061,'tire',.004)
        b.cyl(-1.848,y,1.493,.177,.010,'pipe',10,Y)
        for j in range(7):
            x=-1.945+j*.595
            b.box(x,y,2.447,.563,.376,.034,'fabric',.014)
            for s in (-1,1):
                b.rod((x-.242,y-s*.164,2.429),(x+.242,y+s*.164,2.429),.003,'olive',6)
            b.cyl(x,y,2.424,.009,.009,'gun',8)
    for s in (-1,1):
        b.box(-.073,s*1.052,2.427,4.345,.114,.070,'gun',.013)
        b.box(-.091,s*.768,2.409,4.282,.042,.041,'gun',.005)
        b.box(-.670,s*1.086,1.024,2.156,.055,.007,'pipe')
        for j in range(13):b.box(-1.678+j*.16,s*1.086,1.030,.075,.052,.007,K)
        for j in range(4):
            x=-1.580+j*.994
            b.box(x,s*.908,2.403,.245,.070,.036,'case',.007)
            b.box(x,s*.908,2.380,.215,.047,.010,'ledPointer',.004)
            b.tube([(x+u,s*.767,z) for u,z in ((-.106,2.42),(-.104,2.323),(-.089,2.31),(.089,2.31),(.104,2.323),(.106,2.42))],.012,'tire')
        for x in (-2.006,-1.704,.484,1.586):
            b.box(x,s*1.087,1.732,.061,.045,1.374,'gun',.006)
        for i in range(4):
            _crash_seat(b,-1.356 if s>0 else 1.374,.49*(i-1.5),s)
    for j in range(8):
        x=-2.246+j*.596
        b.box(x,0,2.433,.034,2.072,.032,'gun',.007)
        for i in range(9): b.cyl(x,(i-4)*.227,2.411,.014,.006,'steel',8)
    b.box(2.174,0,2.452,.242,2.043,.041,'case',.008)


def build(root):
    palette()
    _pilot_deck(root)
    b=Mesh()
    _trim(b)
    b.finish('Z20_TransportCabin',root)
