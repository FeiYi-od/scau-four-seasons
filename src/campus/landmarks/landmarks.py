# SPDX-License-Identifier: GPL-3.0-only
"""华农五山 · 九处建筑 | public-source reconstruction
Call build(collection). Geometry uses SI units, +Y north, +X east, z=0 pavement.
No external asset imports. Plans, photographic evidence and precision in SOURCES.md.
"""
import bpy
from pathlib import Path
from math import sin,cos,pi,radians,sqrt
from mathutils import Vector,Matrix
import random

# Coordinates derived from vertex means, axes and perimeter fits in map.osm.
# Values are independent of the rendering origin, in campus metres.
SITES={
 'science':('四号楼 · 理学院旧址',371361763,-988.19072,-66.40570,3.43852),
 'pool':('狮头喷水池',371362290,-996.65806,-24.99012,3.43852),
 'geo':('五号楼 · 校史馆',614119155,-913.69472,-20.42507,-85.849352),
 'exhibit':('十六号楼 · 华南农业博物馆',205503560,-681.03628,-18.81989,-2.023029),
 'star':('十号楼 · 原天文台',360701428,-780.9024,313.1,5.50010),
 'aud':('红满堂',205489317,-680.24751,-116.87331,-2),
 'chime':('石坊钟亭',3749349564,-1014.92,-81.19,4.15),
 'chem':('二号楼 · 农林化学馆',614119153,-1184.2825,53.33,94.266),
 'agro':('三号楼 · 农学馆',614119152,-1113.755,59.705,-85.723)
}
REPLACE_IDS={v[1] for k,v in SITES.items() if k!='chime'}
# Surface values, in sRGB. Roughness and metalness for coatings and hardware.
LOOK={
 '梢叶':('507136',.49,0),'勒杜鹃':('ba212b',.52,0),'晴红':('e53b31',.52,0),
 '浅水':('50796c',.1,.25),'水花':('d3e7de',.13,.24),
 '砖':('b76e50',.8,0),'赤土':('994f34',.74,0),'浅砖':('c58e65',.76,0),
 '石英':('e0d8c8',.78,0),'麻石':('a89c8b',.8,0),'砂岩':('d9b686',.66,0),
 '釉铜':('9b7948',.4,.68),'廊柱':('ac4937',.47,.03),'粉砂':('c18574',.8,0),
 '茶褐':('5d392d',.5,.12),'钢窗':('313232',.35,.58),'灰钢':('6b746f',.42,.55),
 '粉刷':('ede6d6',.77,0),'窗蓝':('3c5154',.166,.41),'窗绿':('344847',.19,.32),
 '暗格':('20272b',.2,.39),'水泥':('b9b5a6',.81,0),'白釉':('ece3cf',.36,.11),
 '筒瓦':('376650',.365,.14),'苔釉':('41715b',.314,.13),'青釉':('386855',.34,.13),
 '滴水':('224e40',.26,.14),'彩绘':('427372',.51,.04),'鸦青':('27435a',.44,.08),
 '琉黄':('dfac51',.44,.18),'灯红':('ce4026',.43,.07),'屋面':('8d8b81',.8,0),
 '桦灰':('b5b6ae',.48,.31),'碳灰':('555957',.48,.26),'茜石':('995f52',.73,0),
 '灰砖':('8d8b80',.73,0),'合金':('989e97',.35,.71),'透光板':('81928e',.32,.24)
}
def shader(key):
    title='五山实景 ∙ '+key
    m=bpy.data.materials.get(title)
    if m is not None:return m
    m=bpy.data.materials.new(title);m.use_nodes=True
    col,r,metal=LOOK[key]
    rgba=tuple(((k/255+.055)/1.055)**2.4 for k in bytes.fromhex(col))+(1.,)
    m.diffuse_color=rgba;m.roughness=r;m.metallic=metal
    nt=m.node_tree;n=nt.nodes;connect=nt.links.new
    b=n.get('Principled BSDF');b.inputs['Base Color'].default_value=rgba
    b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=metal
    if key in ('窗蓝','暗格','窗绿','白釉','苔釉','筒瓦','青釉','滴水'):
        b.inputs['Coat Weight'].default_value=.33
        b.inputs['Coat Roughness'].default_value=.15
    if key in ('筒瓦','苔釉','青釉','滴水'):
        # Meter-space patina varies across a tile run and suppresses uniform striping.
        tc=n.new('ShaderNodeTexCoord');tc.location=(-870,0)
        noise=n.new('ShaderNodeTexNoise');noise.location=(-585,10);noise.inputs['Scale'].default_value=3.81
        noise.inputs['Detail'].default_value=4.1
        connect(tc.outputs['Object'],noise.inputs['Vector'])
        ramp=n.new('ShaderNodeValToRGB');ramp.location=(-342,233)
        for e,k,t in zip(ramp.color_ramp.elements,(.692,1.18),(.21,.746)):
            e.position=t;e.color=tuple(x*k for x in rgba[:3])+(1.,)
        connect(noise.outputs['Fac'],ramp.inputs[0]);connect(ramp.outputs[0],b.inputs['Base Color'])
        bump=n.new('ShaderNodeBump');bump.location=(-292,-155)
        bump.inputs['Distance'].default_value=.0089;bump.inputs['Strength'].default_value=.273
        connect(noise.outputs['Fac'],bump.inputs['Height']);connect(bump.outputs[0],b.inputs['Normal'])
    if r>.6:
        uv=n.new('ShaderNodeTexCoord');uv.location=(-920,0)
        noise=n.new('ShaderNodeTexNoise');noise.location=(-670,-220)
        noise.inputs['Scale'].default_value=2.1;noise.inputs['Detail'].default_value=4.3
        connect(uv.outputs['Object'],noise.inputs['Vector'])
        ramp=n.new('ShaderNodeValToRGB');ramp.location=(-400,220)
        for e,w,t in zip(ramp.color_ramp.elements,(.71,1.11),(.18,.79)):
            e.position=t;e.color=tuple(x*w for x in rgba[:3])+(1.,)
        connect(noise.outputs['Fac'],ramp.inputs[0])
        bump=n.new('ShaderNodeBump');bump.location=(-160,-250)
        bump.inputs['Distance'].default_value=.011;bump.inputs['Strength'].default_value=.35
        connect(bump.outputs[0],b.inputs['Normal'])
        if key in ('砖','赤土','浅砖'):
            sep=n.new('ShaderNodeSeparateXYZ');sep.location=(-715,550)
            combine=n.new('ShaderNodeCombineXYZ');combine.location=(-330,600)
            add=n.new('ShaderNodeMath');add.operation='ADD';add.location=(-501,600)
            connect(uv.outputs['Object'],sep.inputs[0]);connect(sep.outputs[0],add.inputs[0]);connect(sep.outputs[1],add.inputs[1])
            connect(add.outputs[0],combine.inputs[0]);connect(sep.outputs[2],combine.inputs[1])
            brick=n.new('ShaderNodeTexBrick');brick.location=(-110,680)
            connect(combine.outputs[0],brick.inputs[0]);connect(ramp.outputs[0],brick.inputs['Color1'])
            for field,val in [('Color2',tuple(x*.76 for x in rgba[:3])+(1.,)),('Mortar',(.39,.289,.195,1.)),
                              ('Scale',1.),('Mortar Size',.0048),('Mortar Smooth',.27),('Brick Width',.247),('Row Height',.08)]:
                brick.inputs[field].default_value=val
            connect(brick.outputs[0],b.inputs['Base Color']);connect(brick.outputs[1],bump.inputs['Height']);bump.invert=True
        else:
            connect(ramp.outputs[0],b.inputs['Base Color']);connect(noise.outputs['Fac'],bump.inputs['Height'])
    return m

def around(radius,height,n=32,start=0,xy=(0,0)):
    return [(xy[0]+radius*cos(start+2*i*pi/n),xy[1]+radius*sin(start+2*i*pi/n),height) for i in range(n)]

class Section:
    """Independent component mesh. Every ring connects to the next along matching vertices."""
    def __init__(self,title,site,collection):
        self.title=title;self.site=site;self.collection=collection
        self.verts=[];self.faces=[];self.slots=[];self.used={};self.origin=Matrix.Identity(4)
    def local(self,dx=0,dy=0,yaw=0,dz=0):
        layer=object.__new__(Section);layer.__dict__.update(self.__dict__)
        layer.origin=self.origin@Matrix.Translation((dx,dy,dz))@Matrix.Rotation(yaw,4,'Z')
        return layer
    def polygon(self,pts,color):
        ids=range(len(self.verts),len(self.verts)+len(pts))
        self.verts.extend(tuple(self.origin@Vector(p)) for p in pts)
        self.add(ids,color)
    def add(self,ids,color):
        self.faces.append(tuple(ids));self.slots.append(self.used.setdefault(color,len(self.used)))
    def sweep(self,rings,color,loop=True,lids=True):
        count=len(rings[0]);start=len(self.verts)
        self.verts.extend(tuple(self.origin@Vector(p)) for row in rings for p in row)
        if lids:self.add(range(start+count-1,start-1,-1),color)
        for i in range(len(rings)-1):
            for j in range(count-1+int(loop)):
                a=start+i*count+j;b=start+i*count+(j+1)%count
                self.add((a,b,b+count,a+count),color)
        if lids:self.add(range(len(self.verts)-count,len(self.verts)),color)
    def slab(self,x,y,w,d,b,t,c):
        self.sweep([[(x+i*w*.5,y+j*d*.5,z) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))] for z in (b,t)],c)
    def body(self,center,profile,c,n=20,start=0):
        self.sweep([around(r,z,n,start,center) for z,r in profile],c)
    def wire(self,a,b,r,c,n=6):
        a,b=Vector(a),Vector(b);axis=(b-a).normalized()
        tangent=axis.orthogonal().normalized();normal=axis.cross(tangent)
        offsets=[(tangent*cos(2*pi*i/n)+normal*sin(2*pi*i/n))*r for i in range(n)]
        self.sweep([[v+offset for offset in offsets] for v in (a,b)],c)
    def link(self,points,r,c,n=6):
        for a,b in zip(points[:-1],points[1:]):self.wire(a,b,r,c,n)
    def push(self):
        if not self.verts:return
        name,osm,x,y,a=SITES[self.site]
        label=name.split(' · ')[-1]+' ∙ '+self.title
        data=bpy.data.meshes.new(label);data.from_pydata(self.verts,[],self.faces)
        for k in self.used:data.materials.append(shader(k))
        data.polygons.foreach_set('material_index',self.slots)
        curved={'筒瓦','苔釉','青釉','廊柱','白釉','碳灰','桦灰'}
        if curved.intersection(self.used):
            mk=[k in curved for k in self.used]
            data.polygons.foreach_set('use_smooth',[mk[i] for i in self.slots])
        data.update()
        ob=bpy.data.objects.new(label,data);ob.location=(x,y,0);ob.rotation_euler.z=radians(a)
        ob['OSM']=str(osm);ob['地标']=name;ob['构件']=self.title
        self.collection.objects.link(ob)

def letters(site,group,words,y,z,w,c):
    # Optional system CJK in the build process, baked into editable mesh for portability.
    files=['/System/Library/Fonts/STHeiti Medium.ttc','/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc','C:/Windows/Fonts/simhei.ttf']
    fontfile=next((file for file in files if Path(file).exists()),None)
    if not fontfile:return
    fnt=bpy.data.fonts.load(fontfile,check_existing=True)
    curve=bpy.data.curves.new('匾 ∙ '+words,'FONT')
    curve.font=fnt;curve.body=words;curve.align_x='CENTER';curve.align_y='CENTER'
    curve.extrude=.014;curve.resolution_u=2
    temp=bpy.data.objects.new('文字制版',curve);group.objects.link(temp)
    graph=bpy.context.evaluated_depsgraph_get()
    data=bpy.data.meshes.new_from_object(temp.evaluated_get(graph),depsgraph=graph)
    bpy.data.objects.remove(temp,do_unlink=True);bpy.data.curves.remove(curve)
    if len(data.vertices)<6:bpy.data.meshes.remove(data);return
    xs=[p.co.x for p in data.vertices];ys=[p.co.y for p in data.vertices];scale=w/(max(xs)-min(xs))
    x0=(min(xs)+max(xs))/2;y0=(min(ys)+max(ys))/2
    for p in data.vertices:
        a,b,h=p.co;p.co=((a-x0)*scale,y-h,z+(b-y0)*scale)
    data.materials.append(shader(c))
    title,num,dx,dy,rot=SITES[site]
    ob=bpy.data.objects.new('门楣 ∙ '+words,data);group.objects.link(ob)
    ob.location=(dx,dy,0);ob.rotation_euler.z=radians(rot);ob['OSM']=str(num);ob['地标']=title

def panes(s,x,b,w,h,n=4,k=4,frame='钢窗',depth=.015,trim=True):
    shade=('窗蓝','窗绿','暗格','窗蓝','窗绿')[round(7*abs(x)+b*5)%5]
    s.slab(x,-depth,w,.05,b,b+h,shade)
    for j in range(n+1):
        xx=x+w*(j/n-.5)
        s.slab(xx,-depth-.05,.065 if j==0 or j==n else .033,.08,b-.04,b+h+.04,frame)
    for j in range(k+1):
        zz=b+j*h/k;dz=.039 if j==0 or j==k-1 or j==k else .016
        s.slab(x,-depth-.07,w+.06,.07,zz-dz,zz+dz,frame)
    if trim:
        s.slab(x,-depth-.065,w+.33,.29,b-.126,b-.041,'麻石')
        s.slab(x,-depth-.021,w+.24,.16,b+h+.05,b+h+.14,'赤土')

def steps(s,span,h,total,count,rails=(),tone='石英',start=0.):
    run=total/count
    for j in range(count):
        z=start+(h-start)*(1-j/count);y=-(j+.5)*run
        s.slab(0,y,span,run,.012,z-.048,'麻石')
        s.slab(0,y-.011,span+.014,run+.022,z-.048,z,tone)
    for x in rails:
        for k in range(5):
            u=k/4;z=start+(h-start)*(1-u)+.11
            s.slab(x,-u*total,.22,.24,z-.16,z+.88,tone)
            s.body((x,-u*total),[(z+.86,.13),(z+.95,.16),(z+1.07,.091),(z+1.194,.042)],tone,8)
        for j in range(1,20):
            u=j/20;z=start+(h-start)*(1-u)
            s.slab(x,-u*total,.126,total/20,z,z+.53,tone)
        for h0,r in ((.51,.066),(.91,.09)):s.wire((x,0,h+h0),(x,-total,start+h0),r,tone,8)

def red_light(s,x,y,h):
    s.body((x,y),[(h-.25,.091),(h-.224,.19),(h-.1,.31),(h,.328),(h+.12,.29),(h+.215,.173)],'灯红',16)
    for z in (h-.257,h+.225):s.body((x,y),[(z-.021,.14),(z+.02,.14)],'琉黄',12)
    s.wire((x,y,h+.23),(x,y,h+.54),.011,'钢窗')
    s.wire((x,y,h-.23),(x,y,h-.43),.022,'灯红')

def column(s,x,y,b,t,tone='廊柱'):
    s.body((x,y),[(b,.52),(b+.17,.52),(b+.26,.435),(b+.37,.49),(b+.45,.38)],'砂岩',20)
    s.body((x,y),[(b+.45,.367),(b+.81,.375),(t-.42,.327)],tone,20)
    s.body((x,y),[(t-.46,.342),(t-.403,.382),(t-.30,.376),(t-.18,.466)],'琉黄',16)
    s.slab(x,y,.87,.89,t-.18,t+.204,'彩绘')
    for u in (-1,1):
        s.slab(x+u*.5,y,.34,.48,t-.24,t-.051,'砂岩')
        s.slab(x+u*.76,y,.25,.458,t-.113,t+.03,'砂岩')
        s.slab(x+u*.88,y,.18,.399,t-.018,t+.15,'砂岩')

def painted(s,width,z,sections):
    s.slab(0,0,width,.67,z,z+.69,'砂岩')
    s.slab(0,-.37,width,.1,z+.11,z+.59,'彩绘')
    s.slab(0,-.43,width,.083,z+.073,z+.12,'琉黄')
    for j in range(sections):
        x=width*((j+.5)/sections-.5)
        s.slab(x,-.433,width/sections*.68,.046,z+.206,z+.483,'鸦青')
        a=width/sections*.21
        s.link([(x-a,-.467,z+.35),(x,-.467,z+.466),(x+a,-.467,z+.35),(x,-.467,z+.218),(x-a,-.467,z+.35)],.023,'琉黄',5)

def roof(s,w,d,z,high,cut=None):
    # Ruled hip roof. Parallel clay caps climb to a diagonal intersection with the hips.
    # The curvature is integrated into both the cladding and the eave edges.
    A=w/2;B=d/2;hip=cut or B
    rng=random.Random(round(w*1549+d*359))
    def level(v):return z+(high-z)*(v*(.42+.58*v))
    def rise(dist):return (.68 if B>7 else .384)*max(0,1-dist/(.38*B))**2.1
    def pos(along,offset,end):
        if end:
            x=along;y=-A+offset;t=offset/B
            ht=level(t)+rise(B-abs(x))*max(0,1-t*3.25)
        else:
            x=along;y=-B+offset;t=offset/B
            ht=level(t)+rise(A-abs(x))*max(0,1-t*3.25)
        return x,y,ht
    for i in range(4):
        end=i%2;face=s.local(yaw=i*pi*.5)
        width=B if end else A;depth=A if end else B
        n=round(width*2/.244);step=2*width/n
        # One strip per round cover tile, each with a shallow channel between the rolls.
        for j in range(n):
            center=(j-(n-1)/2)*step
            grids=[]
            for m in range(10):
                row=[]
                for v,dh in ((.5,0),(.3,.012),(0,.078),(-.3,.012),(-.5,0)):
                    u=center+v*step;reach=width-abs(u)
                    if end:reach=min(hip,reach)
                    else:reach=B if reach>=hip else reach
                    x,y,h=pos(u,reach*m/9,end)
                    row.append((x,y,h+dh))
                grids.append(list(reversed(row)))
            # A consistent upward face orientation along the slope.
            face.sweep(grids,rng.choice(('青釉','青釉','青釉','筒瓦','青釉','筒瓦','苔釉','筒瓦')),False,False)
            x,y,h=pos(center,0,end)
            face.wire((x,y+.105,h-.007),(x,y-.093,h-.021),.093,'滴水',7)
            face.slab(x,y+.257,step,.575,h-.28,h-.079,'茶褐')
            if not j%2:face.wire((x,y-.04,h-.245),(x,y+1.64,z-.41),.074,'廊柱',6)
        # Eave soffit and rear return surface close the underside.
        q=[]
        for j in range(31):
            u=width*(2*j/30-1)
            x,y,h=pos(u,0,end);q.append([(x*.77,y*.71,z-.48),(x,y,h-.258)])
        face.sweep(q,'茶褐',False,False)
        if end and cut:
            y=-A+hip;u=B-hip
            for f,b,col in [(1.,0,'砂岩'),(.89,-.043,'石英'),(.73,-.079,'赤土')]:
                face.polygon([(-u*f,y+b,level(hip/B)+.028),(u*f,y+b,level(hip/B)+.028),
                              (0,y+b,level(hip/B)+(high-level(hip/B))*f)],col)
            face.slab(0,y-.094,2*u*.63,.104,level(hip/B)+.022,level(hip/B)+.16,'砂岩')
            for dx in (-.88,0,.88):
                face.slab(dx,y-.102,.55,.063,level(hip/B)+.12,level(hip/B)+1.55-abs(dx)*.25,'茶褐')
            # Cover the upper gable rakes with ceramic rolls.
            for side in (-1,1):
                vv=[(u*side*(1-q/10),y,level(1-u*(1-q/10)/B)+.086) for q in range(11)]
                face.link(vv,.144,'滴水',8)
        if end:continue
        for direction in (-1,1):
            q=[]
            for k in range(17):
                t=hip*k/16;x,y,h=pos(direction*(A-t),t,False)
                q.append((x,y,h+.085))
            face.link(q,.157,'滴水',8)
            for j in range(5):
                t=.21+j*.396
                if t>hip*.9:break
                x,y,h=pos(direction*(A-t),t,False)
                face.body((x,y),[(h+.207,.095),(h+.34,.137),(h+.415,.077)],'滴水',7)
                face.wire((x,y,h+.355),(x+.076*direction,y-.091,h+.511),.072,'滴水')
    s.slab(0,0,2*(A-hip)+.31,.53,high-.19,high+.205,'滴水')
    s.wire((-A+hip,0,high+.263),(A-hip,0,high+.263),.173,'苔釉',10)
    for d0 in (-1,1):
        x=(A-hip)*d0
        s.body((x,0),[(high-.035,.31),(high+.26,.41),(high+.68,.201),(high+.84,.229),(high+1.01,.067)],'滴水',8)
        s.link([(x,0,high+.14),(x+d0*.42,0,high+.55),(x+d0*.57,0,high+.98),
                (x+d0*.42,0,high+1.28)],.113,'青釉')

def mass(s,w,d,h,b=.76,masonry='砖'):
    s.slab(0,0,w,d,b,h,masonry)
    s.slab(0,0,w+.32,d+.32,-.24,b,'麻石')
    s.slab(0,0,w+.44,d+.44,b-.119,b+.035,'石英')
    s.slab(0,0,w+.29,d+.29,h-.37,h-.11,'赤土')
    s.slab(0,0,w+.47,d+.47,h-.124,h+.053,'茶褐')

def rail(s,x,y,length,z,c='砂岩',num=7):
    s.slab(x,y,length,.196,z,z+.462,c)
    s.slab(x,y,length,.226,z+.729,z+.85,c)
    for j in range(num+1):
        xx=x+length*(j/num-.5)
        s.slab(xx,y,.171,.24,z,z+.942,c)
        s.body((xx,y),[(z+.934,.091),(z+1.017,.111),(z+1.188,.037)],c,7)
        if j==num:continue
        s.slab(xx+length/(num*2),y-.099,length/num-.32,.048,z+.101,z+.367,'赤土')
        s.slab(xx+length/(num*2),y-.132,length/num-.397,.05,z+.132,z+.334,c)
        s.slab(xx+length/(num*2),y,.126,.166,z+.445,z+.74,c)

def five(g):
    site='geo'
    frame=Section('三层主楼、双翼和连座',site,g);tile=Section('五片屋顶、歇山与吻兽',site,g)
    trim=Section('石阶、廊柱与飞檐彩画',site,g);windows=Section('铁艺窗与门楣',site,g)
    # 5-23, 5-26, 5-27. Plan pixels 203..1043, 191..604 refer to 89.30 x 36.11 m.
    # Elevation datums are referenced to a floor 1.20 m above the exterior paving.
    full=89.30;depth=36.11;wing=15.76;middle=42.72;center=8.294
    mass(frame.local(0,center),middle,19.52,13.74,1.20)
    roof(tile.local(0,center),47.22,23.52,13.74,23.15)
    for u in (-1,1):
        x=(full-wing)*u/2
        mass(frame.local(x),wing,depth,9.43,1.2)
        roof(tile.local(x,0,pi/2),39.71,21.51,9.43,19.05,3.31)
        neck=(full-2*wing+middle)*.25*u;w=(full-2*wing-middle)/2
        mass(frame.local(neck,8.38),w,11.46,9.43,1.20)
        roof(tile.local(neck,8.38),18.9,15.12,9.43,13.74)
        for side in (-1,1):
            angle=0 if side==-1 else pi
            a=windows.local(0,center+9.76*side,angle)
            for j in range(5):
                for z in (2.23,6.54,10.882):
                    panes(a,(3.88+j*3.912)*u,z,2.45,2.37 if z<9 else 2.064,7,6)
            a=windows.local(neck,8.38+side*5.73,angle)
            for xx in (-1.725,1.725):
                for z in (2.24,6.43):panes(a,xx,z,2.04,2.41,5,5)
            a=windows.local(x,side*depth*.5,angle)
            for xx in (-3.26,0,3.26):
                for z in (2.34,6.62):panes(a,xx,z,2.15,2.59,4,5)
            for xx in (-4.871,-1.638,1.638,4.871):a.slab(xx,-.159,.584,.38,1.23,9.33,'赤土')
            a=windows.local(x+side*wing/2,0,side*pi/2)
            for k in range(-4,5):
                if u!=side and k*side>0:continue
                for z in (2.23,6.36):
                    if k==0 and u==side and z<3:panes(a,0,1.22,2.12,3.022,2,2,'茶褐')
                    else:panes(a,k*3.908,z,2.36,2.34,6,4)
            if u==side:steps(a.local(0,-.12),3.93,1.20,3.23,8,(-1.93,1.93))
        # Paired balconies with stone consoles.
        trim.slab(u*16.63,-2.192,12.912,1.876,5.37,5.749,'砂岩')
        rail(trim,u*16.63,-3.05,12.8,5.748,num=8)
        for i in range(4):
            xx=u*(10.85+3.88*i)
            trim.slab(xx,-1.932,.33,1.13,4.87,5.14,'砂岩')
            trim.slab(xx,-2.255,.38,1.72,5.14,5.36,'砂岩')
    # Five openings in the porch. Read from the dimension chain 2765/4225/4620/4225/2765.
    portico=trim.local(0,-5.517)
    trim.slab(0,-3.891,19.8,4.85,-.223,1.063,'麻石')
    trim.slab(0,-3.891,20.,5.04,1.058,1.2,'石英')
    for x in (-9.30,-6.535,-2.31,2.31,6.535,9.30):column(portico,x,0,1.2,7.22)
    painted(portico,19.65,7.20,9)
    portico.slab(0,1.82,19.78,5.21,7.89,8.84,'茶褐')
    for x in range(-30,31):portico.slab(x*.322,-.461,.132,.22,7.96,8.116,'砂岩')
    roof(tile.local(0,-3.836),22.77,7.683,8.86,11.772,1.17)
    # Wide lower terrace, distinct from the narrower stair between the columns.
    trim.slab(0,-6.391,36.72,9.87,-.13,.416,'麻石')
    trim.slab(0,-6.391,36.85,9.99,.414,.481,'石英')
    steps(trim.local(0,-6.41),13.46,1.20,3.044,7,(-6.68,6.68),'砂岩',.481)
    steps(trim.local(0,-11.389),36.82,.481,2.82,6,(),'石英')
    for j in range(-10,11):
        trim.slab(j*1.68,-10.217,.019,2.276,.481,.485,'灰砖')
    for side in (-1,1):
        rail(trim,side*16.63,-3.733,10.921,1.379,'砂岩',9)
        trim.slab(side*16.63,-3.046,11.035,3.084,.479,1.39,'砂岩')
    # Inner eave fascia, bracket ends and paired drop moulding.
    for x in (-9.30,-6.535,-2.31,2.31,6.535,9.30):
        portico.slab(x,-.349,1.132,.222,7.153,7.891,'砂岩')
        portico.slab(x,-.478,.715,.072,7.226,7.849,'鸦青')
        for xx in (-.224,0,.224):portico.slab(x+xx,-.521,.082,.047,7.285,7.796,'琉黄')
        portico.slab(x,0,1.051,1.771,8.211,8.426,'廊柱')
    portico.slab(0,-.811,19.657,.125,8.096,8.213,'赤土')
    for j in range(-29,30):
        portico.slab(j*.327,-.891,.139,.14,8.107,8.228,'砂岩')
    for x in (-8.31,8.31):rail(trim,x,-6.15,2.91,1.2,num=2)
    windows.slab(0,-1.536,3.13,.33,1.220,5.584,'砂岩')
    panes(windows.local(0,-1.706),0,1.235,2.61,3.07,2,2,'茶褐',.055,False)
    windows.slab(0,-1.779,2.753,.176,4.48,5.408,'石英')
    letters(site,g,'华南农学院',-1.887,4.93,2.38,'茶褐')
    panes(windows.local(0,18.055,pi),0,1.215,2.54,3.12,2,2,'茶褐')
    steps(trim.local(0,18.29,pi),8.44,1.2,2.67,8,(-4.16,4.16))
    for part in (frame,tile,trim,windows):part.push()

def college(g,site):
    chem=site=='chem'
    w,d=(36.4,18.5) if chem else (33.20,17.6)
    bays=(1.90,6.70,10.70) if chem else (2.10,6.30,11.60)
    outer=bays[-1];color='砂岩' if chem else '粉砂'
    base=3.01 if chem else 3.12;floor=4.15 if chem else 4.22;z=base+2*floor+.33
    frame=Section('台基与红砖主楼',site,g);front=Section('柱廊、灯笼、花栏与瓮柱',site,g)
    top=Section('翘角与绿琉璃瓦',site,g);ww=Section('钢窗、门与旧校名',site,g)
    frame.slab(0,0,w,d,-.3,base,'麻石')
    for k in range(7):
        h=.39*k+.17
        frame.slab(0,0,w+.039,d+.039,h,h+.034,'灰砖')
    frame.slab(0,0,w+.39,d+.39,base-.22,base,'石英')
    void=2.59 if chem else 2.08
    frame.slab(0,void*.5 if chem else 0,outer*2,d-void*(1 if chem else 2),base,z,'砖')
    for s in (-1,1):
        frame.slab((outer+w*.5)*s/2,0,w*.5-outer,d,base,z,'砖')
        end=ww.local(w*s/2,0,s*pi*.5)
        for j in range(-1,2):
            panes(end,j*d*.28,.811,2.45,1.375)
            for k in range(2):panes(end,j*d*.28,base+1.02+k*floor,2.46 if j else 1.23,2.45)
        for j in (-1,1):
            front.body((w*s/2,j*d*.365),[(base,.246),(z,.23)],'赤土',10)
    for side in (-1,1):
        f=front.local(0,side*d/2,pi if side>0 else 0)
        window=ww.local(0,side*d/2,pi if side>0 else 0)
        veranda=side<0 or not chem
        for direction in (-1,1):
            for dx in (outer/2+w*.25,(bays[0]+bays[1])/2,(bays[1]+outer)/2):
                x=dx*direction
                panes(window,x,.834,2.79,1.317)
                for j in range(2):
                    y=void if veranda and dx<outer else 0
                    panes(window.local(0,y),x,base+j*floor+.931,2.72,2.569,6,5)
        for j in range(2):
            panes(window.local(0,void if veranda else 0),0,base+floor*j+.03,2.61,2.984,2,2,'茶褐')
        if not veranda:continue
        f.slab(0,void*.5,2*outer,void+.08,base+floor-.32,base+floor,color)
        for dx in bays:
            for sign in (-1,1):
                column(f,sign*dx,.22,base,z-.85,'廊柱' if chem else '粉砂')
        painted(f.local(0,.22),outer*2+.62,z-.91,11)
        rail(f,0,.126,outer*2,base+floor,color,14)
        for side0 in (-1,1):
            margin=2.26 if chem else 3.58
            rail(f,side0*(outer+margin)*.5,.126,outer-margin,base,color,5)
            red_light(f,side0*1.486,1.021,base+floor-.809)
    ww.slab(0,-d/2+void-.106,2.834,.269,base+3.151,base+3.844,'砂岩')
    letters(site,g,'华南农学院',-d/2+void-.271,base+3.489,2.194,'赤土')
    steps(front.local(0,-d/2-.15),4.442 if chem else 7.24,base,5.37,19,(-2.21,2.21) if chem else (-3.52,-1.184,1.184,3.52),color)
    frame.slab(0,0,w+.463,d+.582,z-.283,z,'茶褐')
    roof(top,w+4.536,d+3.67,z,z+5.676 if chem else z+6.012)
    for part in (frame,front,ww,top):part.push()

def hall(g):
    site='aud'
    roofcap=Section('壳顶、压筋与圆天窗',site,g)
    ext=Section('连续筒壳和环形高窗',site,g)
    foyer=Section('南面三开间廊道与门扇',site,g)
    ramp=Section('弧形勒脚、平台与双侧坡道',site,g)
    # From OSM median eave radius 16.2 m and frontal + aerial photographs.
    module=2*pi/22;theta=module*.5;rc=15.83;ap=rc*cos(theta);half=rc*sin(theta)
    skirt=1.374;spring=5.47;arc=1.23;top=8.17
    def ringpoint(r,a,z):return (r*sin(a),-r*cos(a),z)
    ramp.body((0,0),[(-.07,16.05),(1.194,16.05),(1.248,16.22),(skirt,16.22)],'水泥',110)
    ext.body((0,0),[(skirt,13.61),(spring-.372,13.61)],'窗绿',110)
    ext.body((0,0),[(spring-1.153,11.759),(spring+.55,11.804),(6.68,11.789),(6.73,11.83)],'石英',110)
    ext.body((0,0),[(6.67,11.827),(top,11.827)],'暗格',110)
    for z0 in (6.728,7.37,7.946):
        ext.body((0,0),[(z0,11.99),(z0+.097,11.99)],'粉刷',110)
    for j in range(22):
        a=j*module
        p=ext.local(yaw=a);gate=(j in (0,1,21))
        # Fanlight, curved fascia and shell soffit have the same parabolic profile.
        def vault(v,r,h=0):
            return (v*half*r/rc,-r*cos(theta),spring+arc*(1-v*v)+h)
        for k in range(16):
            v0=k/8-1;v1=(k+1)/8-1
            front=[vault(v0,rc),vault(v1,rc),vault(v1,11.70),vault(v0,11.70)]
            p.polygon(front,'粉刷')
            p.polygon([vault(v0,rc,-.257),vault(v1,rc,-.257),front[1],front[0]],'石英')
            p.polygon([vault(v0,11.70,-.257),vault(v1,11.70,-.257),vault(v1,rc,-.257),vault(v0,rc,-.257)],'麻石')
            p.wire(front[0],front[1],.047,'白釉')
            p0,p1=[vault(v,15.19,-.24) for v in (v0,v1)]
            p.polygon([(*p0[:2],5.12),(*p1[:2],5.12),p1,p0],'窗绿')
            if k%2==1:
                p.slab(p0[0],p0[1]-.059,.05,.071,5.175,p0[2],'石英')
        for k in (-.5,-.22,.22):
            q=p.local(yaw=k*module)
            q.slab(0,-11.90,.396 if k==-.5 else .122,.281,6.70,8.104,'粉刷')
        p.slab(half,-ap+.363,.418,.672,skirt,spring,'石英')
        p.slab(0,-ap+.417,half*2,.31,4.992,5.24,'石英')
        if gate:
            front=foyer.local(yaw=a)
            front.slab(0,-ap-.233,half*2+.244,2.03,4.899,5.262,'石英')
            front.slab(0,-ap-1.147,half*2+.341,.17,5.192,5.301,'粉刷')
            front.slab(half,-ap-1.045,.456,.48,skirt,5.047,'粉刷')
            if j==21:front.slab(-half,-ap-1.045,.456,.48,skirt,5.047,'粉刷')
            panes(front.local(0,-13.778),0,skirt+.075,3.91,3.461,6,2,'钢窗',.06,False)
            for d in (-1,1):
                for k in (-1,0,1):
                    x=k*1.32+.093*d
                    front.wire((x,-13.966,2.14),(x,-13.966,2.77),.023,'釉铜')
        else:
            p.slab(0,-ap+.914,half*2,.738,skirt,2.479,'石英')
            p.slab(0,-ap+.717,half*2,.959,2.414,2.598,'粉刷')
            for d in (-1,1):p.slab(half*d*.889,-ap+.857,.524,.811,2.414,5.158,'石英')
            panes(p.local(0,-ap+.491),0,2.621,3.611,2.32,6,4,'石英',.045,False)
            p.slab(0,-ap+.142,3.966,.689,4.979,5.128,'粉刷')
    # Main upper shell is a surface of revolution, with seams as separate geometry.
    profile=[(8.072,12.334),(8.196,12.704),(8.26,12.722)]
    def capz(r):return 8.262+2.76*(1-(r/12.72)**1.79)
    for j in range(1,21):
        r=12.72-10.89*j/20
        profile.append((capz(r),r))
    roofcap.body((0,0),profile,'粉刷',132)
    for i in range(22):
        a=module*(i+.5)
        roofcap.link([ringpoint(r,a,z+.017) for z,r in profile[2:]],.032,'石英',5)
    roofcap.body((0,0),[(10.826,1.991),(11.289,1.991)],'暗格',44)
    for i in range(22):
        p=roofcap.local(yaw=module*i)
        p.slab(0,-1.981,.116,.18,10.834,11.295,'粉刷')
    roofcap.body((0,0),[(11.25,2.186),(11.351,2.252),(11.752,.096)],'粉刷',44)
    roofcap.wire((0,0,11.68),(0,0,13.497),.029,'灰钢',8)
    # No rail across the level entrance. Handrails start where the paths descend.
    def height(a):return max(.041,skirt*(1-max(0,abs(a)-.435)/.86))
    for i in range(-36,36):
        a=i*1.29/36;b=(i+1)*1.29/36
        p0=ringpoint(19.054,a,height(a));p1=ringpoint(19.054,b,height(b))
        ramp.polygon([p0,p1,ringpoint(15.94,b,height(b)),ringpoint(15.94,a,height(a))],'石英')
        ramp.polygon([(*p0[:2],-.106),(*p1[:2],-.106),p1,p0],'麻石')
        for dz in (.101,.428,.752,1.076):
            if height(a)>dz and height(b)>dz:
                ramp.wire(ringpoint(19.059,a,height(a)-dz),ringpoint(19.059,b,height(b)-dz),.015,'灰砖',4)
        if abs(i+.5)>12:
            if i%2==0:ramp.wire(p0,ringpoint(19.054,a,height(a)+.929),.041,'合金',8)
            for dz in (.27,.526,.791,.929):
                ramp.wire(ringpoint(19.054,a,height(a)+dz),ringpoint(19.054,b,height(b)+dz),.031,'合金')
        else:
            ramp.wire(p0,p1,.072,'石英')
            ramp.wire(p0,(*p0[:2],.025),.012,'灰砖')
    for sign in (-1,1):
        a=sign*1.29
        p=ramp.local(yaw=a)
        p.slab(0,-17.554,.29,3.06,-.076,.041,'麻石')
        p.wire((0,-19.06,.018),(0,-19.06,.984),.045,'合金',8)
    for part in (ramp,ext,foyer,roofcap):part.push()

def observatory(g):
    site='star'
    stone=Section('水刷石墙、接缝与暗廊',site,g);dome=Section('双观测塔与金属穹顶',site,g)
    trim=Section('基座、台阶与附属楼',site,g);glass=Section('钢窗、青石碑和门厅',site,g)
    # Width ratios measured from the school frontal photograph. The high centre
    # block is divided in the proportions 106:201:101 with height 249 pixels.
    depth=10.89
    def block(s,x,y,w,d,t):
        s.slab(x,y,w,d,-.29,t-.086,'水泥')
        s.slab(x,y,w+.19,d+.19,-.15,.89,'麻石')
        s.slab(x,y,w+.32,d+.32,t-.19,t+.042,'石英')
        s.slab(x,y,w-.327,d-.334,t+.034,t+.077,'屋面')
        for sign in (-1,1):
            s.slab(x,y+sign*(d/2-.098),w,.191,t,t+.385,'水泥')
            s.slab(x+sign*(w/2-.099),y,.188,d-.382,t,t+.385,'水泥')
    block(stone,0,2.88,19.03,depth,9.225)
    for sign in (-1,1):
        x=6.367*sign
        block(stone,x,-3.414,4.227,3.61,10.023)
        for i in range(1,21):stone.slab(x,-3.414,4.256,3.648,.17+i*.481,.194+i*.481,'灰砖')
        stone.slab(x,-5.266,1.264,.11,1.787,8.212,'钢窗')
        for z in (1.861,5.811):panes(glass.local(0,-5.321),x,z,1.148,2.294,3,4,'钢窗',.037,False)
        stone.slab(x,-5.355,1.281,.256,4.173,5.755,'石英')
        stone.slab(9.419*sign,-2.946,1.848,2.31,.074,9.327,'水泥')
        for k in range(20):
            h=k*.47+.146
            stone.slab(9.419*sign,-2.946,1.872,2.341,h,h+.023,'灰砖')
        for z in (2.28,6.232):
            panes(glass.local(0,-4.108),sign*9.227,z,.511,2.09,1,3,'钢窗',.04,False)
            panes(glass.local(0,-2.589),sign*2.991,z,1.123,2.029)
        red_light(glass,1.655*sign,-4.733,7.936)
        glass.wire((sign*8.64,-4.22,.23),(sign*8.64,-4.22,8.983),.087,'合金',8)
        x=10.573*sign
        # Northwest tower has the dark, aged dome visible in the side photograph.
        d=dome.local(x,1.123)
        d.body((0,0),[(-.26,3.344),(.82,3.344),(.902,3.255),(8.834,3.255)],'水泥',64)
        for j in range(18):
            h=.66+j*.448
            d.body((0,0),[(h,3.267),(h+.024,3.267)],'灰砖',64)
        d.body((0,0),[(8.581,3.258),(8.626,4.507),(8.778,4.614),(9.61,4.612),(9.799,4.522)],'水泥',64)
        d.body((0,0),[(9.778,4.637),(9.872,4.64),(9.957,4.401)],'石英',64)
        d.body((0,0),[(9.819,3.257),(10.874,3.254)],'石英',64)
        for j in range(8):
            side=d.local(yaw=j*pi/4)
            for z in (1.915,5.91):panes(side.local(0,-3.254),0,z,.472,2.55,1,3,'钢窗',.035,False)
            side.slab(0,-3.259,.543,.124,10.131,10.716,'钢窗')
        d.body((0,0),[(10.794,3.391),(10.958,3.517),(11.058,3.474),(11.201,3.036)],'灰钢',56)
        def curve(j):
            u=j*pi/34
            return 11.184+2.478*sin(u),3.005*cos(u)
        d.body((0,0),[curve(j) for j in range(17)],'碳灰' if sign<0 else '白釉',56)
        for k in range(14):
            a=k*pi/7
            d.link([(r*cos(a),r*sin(a),h+.009) for h,r in (curve(j) for j in range(17))],.023,'合金',5)
        d.body((0,0),[(13.601,.382),(13.701,.342),(13.794,.157)],'灰钢',16)
        # Annexes inferred from footprint extents. Their level and sash pitch are provisional.
        wx,wy,sw,sd=(-19.436,4.615,13.114,8.559) if sign<0 else (22.181,-3.501,16.224,14.665)
        block(trim,wx,wy,sw,sd,7.216)
        for end in (-1,1):
            p=glass.local(wx,wy+end*sd*.5,0 if end<0 else pi)
            for j in range(5):
                for z in (1.366,4.754):panes(p,(j-2)*sw/5,z,1.721,1.931,3,3)
        q=glass.local(wx+sign*sw*.5,wy,sign*pi/2)
        for j in range(round(sd/2.834)):
            for z in (1.366,4.754):panes(q,(j+.5)*sd/round(sd/2.834)-sd/2,z,1.578,1.931,3,3)
        if sign>0:
            inset=glass.local(wx-sw*.5,wy,-pi/2)
            for yy in (3.377,5.853):
                for z in (1.366,4.754):panes(inset,yy,z,1.519,1.942,3,4)
        glass.wire((wx+sw*.47,wy-sd*.5-.146,.36),(wx+sw*.47,wy-sd*.5-.146,7.11),.063,'合金')
        block(trim,sign*11.74,5.476,5.651,6.366,7.216)
    # Bougainvillea-shaped planter silhouettes visible on the school façade plate.
    rng=random.Random(967)
    for sign in (-1,1):
        p=trim.local(sign*7.607,-6.883)
        p.body((0,0),[(.012,.337),(.086,.34),(.339,.467),(.564,.534)],'碳灰',16)
        p.body((0,0),[(.541,.541),(.611,.554)],'灰钢',16)
        for j in range(18):
            a=j*2.4;r=rng.uniform(.329,1.213);h=4.377-r*1.388+rng.uniform(-.54,.186)
            x,y=cos(a)*r,sin(a)*r
            p.link([(.058*cos(a),.058*sin(a),.57),(.316*x,.397*y,1.373),(.577*x,.671*y,h-.611),(x,y,h)],.025,'茶褐',5)
            for k in range(9):
                t=a+2.3*k
                u=x+.361*cos(t);v=y+.361*sin(t);b=h+rng.uniform(-.426,.478)
                p.wire((x,y,h),(u,v,b),.011,'茶褐',4)
                for i in range(5):
                    rad=i*1.24+t;dx=.212*cos(rad);dy=.212*sin(rad)
                    mid=(u+dx*.51,v+dy*.51,b+.076)
                    leaf=rng.choice(('梢叶','梢叶','勒杜鹃','勒杜鹃','晴红','勒杜鹃'))
                    p.polygon([(u,v,b),(u+.49*dx-.318*dy,v+.49*dy+.318*dx,b+.024),mid],leaf)
                    p.polygon([mid,(u+.49*dx-.318*dy,v+.49*dy+.318*dx,b+.024),(u+dx,v+dy,b+.123)],leaf)
                    p.polygon([(u,v,b),mid,(u+dx,v+dy,b+.123),(u+.53*dx+.317*dy,v+.53*dy-.317*dx,b-.011)],leaf)
    for z in (1.32,5.337):panes(glass.local(0,-2.607),0,z,2.164,3.113,2,2,'钢窗',.035,False)
    for x in range(-8,9,2):
        for z in (1.986,6.054):panes(glass.local(0,8.347,pi),x,z,1.294,2.407,3,3)
    for z,b,t in ((.0,1.31,3.055),(5.07,5.359,2.94),(8.405,10.244,2.986)):
        stone.slab(0,-3.885,8.613,t,z-.042,b,'水泥')
    stone.slab(0,-5.076,8.623,.53,5.31,6.202,'石英')
    stone.slab(0,-5.437,8.723,.141,5.084,5.256,'麻石')
    for k in (8.578,9.061,9.544,10.027):stone.slab(0,-5.393,8.657,.06,k,k+.034,'灰砖')
    stone.slab(0,-5.475,4.217,.123,9.283,10.375,'麻石')
    stone.slab(0,-5.583,4.019,.168,9.382,10.319,'水泥')
    letters(site,g,'臺文天',-5.682,9.878,3.39,'钢窗')
    glass.slab(-1.744,-2.717,.699,.178,2.077,3.099,'灰钢')
    glass.slab(1.778,-2.719,1.086,.182,3.152,3.876,'釉铜')
    steps(trim.local(0,-5.437),11.837,1.31,2.87,9)
    for x0,w in ((-5.824,.554),(0,1.288),(5.824,.554)):
        trim.sweep([[(x0+dx,-5.405,.013),(x0+dx,-8.32,.013),(x0+dx,-8.32,.169),(x0+dx,-5.405,1.386)] for dx in (w/2,-w/2)],'麻石')
        if x0:trim.wire((x0,-5.41,1.838),(x0,-8.32,.502),.191,'石英',8)
    for part in (stone,dome,trim,glass):part.push()

def museum(g):
    site='exhibit'
    hall=Section('横日形三层展厅和双天井',site,g);ww=Section('立面、窗格与陶砖',site,g)
    porch=Section('入口、门牌、灯笼与挑台',site,g);court=Section('内院与屋顶',site,g)
    # OSM south edge 54.27 m. Two 15.1 by 26.2 m courts give about 1615 m² per floor.
    W=54.272;D=44.38;void=15.1;length=26.2;middle=7.68;outer=.5*(W-2*void-middle)
    offset=middle*.5+void*.5;h=12.723
    def parapet(s,width):
        s.slab(0,0,width,.282,h,h+.894,'赤土')
        s.slab(0,0,width+.034,.344,h+.886,h+1.022,'石英')
        s.slab(0,0,width+.075,.473,h-.043,h+.082,'砂岩')
    def volume(x,y,w,d):
        hall.slab(x,y,w,d,-.165,.685,'石英')
        hall.slab(x,y,w,d,.685,h,'浅砖')
        hall.slab(x,y,w,d,h,h+.023,'屋面')
    volume(0,0,middle,length)
    for s in (-1,1):
        volume((W-outer)*s/2,0,outer,length)
        volume(0,s*(D+length)/4,W,(D-length)/2)
        court.slab(s*offset,0,void,length,-.093,.162,'水泥')
        for side in (-1,1):
            wr=court.local(s*offset,side*length/2,pi if side==-1 else 0)
            parapet(wr,void)
            w2=court.local(s*offset+side*void/2,0,-side*pi/2)
            parapet(w2,length)
            for i in range(3):
                for k in range(4):panes(wr,(k-1.5)*3.455,1.494+i*3.982,1.605,2.212,3,4)
                for k in range(7):panes(w2,(k-3)*3.628,1.494+i*3.982,1.426,2.225,3,4)
            court.wire((s*offset+side*7.251,-12.813,.23),(s*offset+side*7.251,-12.813,12.999),.08,'灰钢')
        # Two less certain rear projections are represented separately at a lower height.
        add=court.local((-32.02 if s<0 else 31.47),16.184)
        width=9.71 if s<0 else 8.60
        add.slab(0,0,width,11.996,-.142,4.19,'砖')
        add.slab(0,0,width+.27,12.291,4.19,4.48,'水泥')
        add.slab(0,0,width,11.984,4.488,4.56,'屋面')
        for j in (-1,0,1):panes(add.local(0,-6.0),j*2.413,1.198,1.453,2.163)
        add=court.local(19.416*s,17.402)
        add.slab(0,0,6.571,5.49,h,15.044,'赤土')
        add.slab(0,0,6.96,5.888,15.044,15.263,'石英')
        for dx in (-1.317,1.317):panes(add.local(0,-2.745),dx,13.705,1.079,.861,2,2)
        outerwall=ww.local(s*W/2,0,s*pi/2)
        parapet(outerwall,D)
        for i in range(3):
            for j in range(-5,6):panes(outerwall,j*3.873,1.492+i*3.966,1.49,2.368,3,5)
        face=ww.local(0,s*D*.5,pi if s>0 else 0)
        parapet(face,W)
        for j in range(-8,9):
            if -2<j<2 and s==-1:continue
            x=j*3.039+(0 if not j else 1.13*(1 if j>0 else -1))
            for i in range(3):
                panes(face,x,1.485+i*3.978,1.514,2.322,3,5)
        face.slab(0,-.136,W,.302,12.284,12.43,'砂岩')
        for j in range(-43,44):
            face.slab(j*.619,-.084,.487,.223,12.43,12.658,'赤土' if j%2 else '砂岩')
        for x in (-26.658,-8.495,8.495,26.658):
            face.wire((x,-.167,.42),(x,-.167,12.526),.068,'灰钢',8)
    p=porch.local(0,-D/2)
    for x in (-6.072,-2.186,2.186,6.072):
        p.slab(x,-.168,1.068,.667,.519,14.321,'砖')
        p.slab(x,-.207,1.176,.778,14.321,14.508,'石英')
        for z in (4.612,8.588):
            for u in (-1,1):
                for j in range(5):
                    p.slab(x+u*.161,-.528-.131*j,.206,.636+j*.241,z-1.047+.181*j,z-.86+.181*j,'砂岩')
    for z in (4.612,8.588):
        p.slab(0,-1.19,13.578,2.42,z-.145,z+.043,'石英')
        for d in (.244,.808,1.058):
            p.slab(0,-2.268,13.451,.044,z+d,z+d+.042,'茶褐')
        for j in range(21):
            x=(j-10)*.663
            p.slab(x,-2.268,.037,.054,z+.042,z+1.11,'茶褐')
            if j==20:continue
            for d in (.309,.544,.767):
                p.wire((x,-2.269,z+d),(x+.649,-2.269,z+d-.24),.015,'茶褐',4)
        for s in (-1,1):
            p.slab(6.629*s,-1.18,.056,2.276,z+1.01,z+1.1,'茶褐')
            for j in range(7):p.slab(6.629*s,-.458-.29*j,.031,.041,z+.048,z+1.019,'茶褐')
    for x in (-3.95,0,3.95):
        for i in range(3):
            b=.701+3.972*i;w=2.398 if not x else 1.586
            panes(p,x,b,w,3.063,4 if not x else 3,6,'钢窗',.064,False)
            if x or i:
                p.slab(x,-.128,w,.137,b,b+.678,'茶褐')
            else:
                p.slab(x,-.139,w,.064,b,b+2.97,'暗格')
                for j in range(-6,7):p.slab(.186*j,-.191,.027,.039,b,b+3.073,'钢窗')
                for s in (-1,1):
                    p.link([(.855*s,-.263,2.771),(.855*s-.148,-.263,2.996),(.855*s,-.263,3.221),
                            (.855*s+.148,-.263,2.996),(.855*s,-.263,2.771),(.855*s,-.263,2.283)],.044,'灯红')
        p.slab(x,-.186,2.819,.409,12.29,13.669,'砂岩')
        p.slab(x,-.409,2.634,.121,12.379,13.571,'彩绘')
        for k in range(6):
            for j in range(2):
                cx=x+(k-2.5)*.422;cz=12.707+j*.543
                p.slab(cx,-.481,.283,.036,cz-.197,cz+.197,'琉黄' if (k+j)%2 else '石英')
                p.slab(cx,-.509,.184,.032,cz-.096,cz+.096,'鸦青')
    for s in (-1,1):
        red_light(p,s*1.797,-1.963,3.982)
        for j in range(2):p.slab(1.732*s,-.174,.62,.112,1.56+j*.756,2.04+j*.756,'彩绘' if s<0 else '釉铜')
    p.slab(0,-.268,3.138,.312,3.782,4.441,'茶褐')
    p.slab(0,-.443,2.993,.101,3.837,4.374,'砂岩')
    letters(site,g,'華南農業博物館',-D/2-.51,4.105,2.726,'钢窗')
    steps(p.local(0,-.196),4.344,.706,1.742,5)
    for part in (hall,ww,porch,court):part.push()

def bell(g):
    site='chime'
    base=Section('六角基座与钟形栏饰',site,g)
    stem=Section('粉石圆柱、卷叶柱头和藻井',site,g)
    crown=Section('黄脊绿瓦六角攒尖顶',site,g)
    # Side of regular hexagon = circumradius, 2 m in the school description.
    base.body((0,0),[(-.12,2.233),(.739,2.233),(.771,2.314),(.948,2.314)],'茜石',6)
    steps(base.local(0,-2.007),2.286,.948,1.875,6,(),'茜石')
    for sign in (-1,1):
        x=sign*1.157
        for j in (0,1,2):
            y=-2.007-.941*j;h=1.046-.474*j
            base.slab(x,y,.147,.164,h-.141,h+1.003,'灰钢')
        for z,r,c in ((1.302,.047,'茜石'),(1.791,.043,'茜石'),(2.004,.076,'灰钢')):
            base.wire((x,-2.007,z),(x,-3.882,z-.948),r,c,8)
        # Flat cast bell silhouette, with depth and a flared skirt.
        for j in range(10):
            y=-2.047-j*.191;h=1.013-.096*j
            if j not in (2,3,6,7):base.slab(x,y,.066,.056,h+.265,h+1,'茜石')
        for shift in (0,.941):
            p=base.local(x,-2.441-shift)
            z=1.177-.47*(shift>0)
            p.sweep([[(-.029,-v,z+d),(.029,-v,z+d),(.029,v,z+d),(-.029,v,z+d)] for d,v in ((-.103,.2),(.03,.131),(.31,.083),(.376,.027))],'釉铜')
    stem.body((0,0),[(4.736,2.187),(4.91,2.208)],'粉刷',6)
    for i in range(6):
        a=i*pi/3;p=stem.local(yaw=a);x=1;y=-sqrt(3)
        p.body((x,y),[(.946,.304),(1.036,.304),(1.086,.341),(1.146,.338),(1.212,.309),(1.259,.231),(1.306,.25),(1.342,.211)],'水泥',16)
        p.body((x,y),[(1.319,.206),(1.462,.191),(4.031,.159)],'粉砂',16)
        p.body((x,y),[(4.026,.192),(4.213,.233),(4.388,.297),(4.482,.309)],'筒瓦',12)
        for j in range(10):
            v=j*pi/5
            p.link([(x+.198*sin(v),y+.198*cos(v),4.136),(x+.238*sin(v),y+.238*cos(v),4.323),
                    (x+.302*sin(v),y+.302*cos(v),4.427)],.046,'苔釉')
        p.slab(x,y,.681,.627,4.473,4.553,'砂岩')
        p.slab(0,y,1.908,.304,4.518,4.778,'琉黄')
        p.slab(0,y-.162,1.186,.05,4.548,4.734,'滴水')
        p.slab(0,y-.195,.903,.04,4.574,4.673,'鸦青')
        p.wire((0,0,4.688),(x,y,4.688),.054,'鸦青')
        p.wire((0,0,4.692),(x-.067,y,4.692),.021,'琉黄')
        p.slab(0,y+.184,1.456,.07,4.541,4.739,'彩绘')
        p.slab(0,y+.226,1.341,.02,4.58,4.703,'鸦青')
        p.slab(0,y+.241,1.267,.02,4.602,4.686,'砂岩')
        for k in (-1,1):
            p.wire((k*.542,y,4.397),(k*.776,y,4.621),.081,'砂岩')
        if i:
            q=base.local(yaw=a)
            for z in (1.154,1.776):q.slab(0,y,1.874,.106,z,z+.074,'茜石')
            for k in range(-3,4):q.slab(k*.23,y,.066,.086,1.034,1.813,'茜石')
            if i==3:q.slab(0,y,.829,.153,1.226,1.787,'麻石')
        q=crown.local(yaw=a)
        def profile(u,v):
            r=2.917*(1-v);rise=.394*abs(u)**3*(1-v)**4
            return r*u*.5,-r*sqrt(.75),4.912+1.798*(.18*v+.82*v*v)+rise
        for k in range(13):
            l=2*k/13-1;r=2*(k+1)/13-1
            grid=[]
            for j in range(10):
                row=[]
                for u,dh in ((l,0),(.67*l+.33*r,.049),(.5*(l+r),.068),(.33*l+.67*r,.049),(r,0)):
                    x,y0,z=profile(u,j*.106);row.append((x,y0,z+dh*(1-j/10)))
                grid.append(row)
            q.sweep(grid,'筒瓦' if k%2 else '苔釉',False,False)
            x,y0,z=profile((l+r)*.5,0)
            q.wire((x,y0+.061,z),(x,y0-.061,z),.082,'滴水',9)
            q.wire((x,y0,z-.112),(x*.65,y,4.745),.079,'茶褐',7)
            q.wire((x,y0-.008,z-.11),(x*.746,y0*.746,4.697),.052,'茜石',7)
            q.wire((x,y0-.016,z-.137),(x,y0+.036,z-.14),.049,'砂岩',7)
        q.link([profile(1,k*.1) for k in range(11)],.083,'琉黄',8)
        x,y0,z=profile(1,0)
        q.link([(x,y0,z),(x+.118,y0-.173,z+.063),(x+.158,y0-.217,z+.234),(x+.091,y0-.158,z+.292)],.061,'琉黄')
    crown.body((0,0),[(6.599,.234),(6.709,.209),(6.741,.127),(6.849,.169),(6.979,.158),(7.072,.056)],'釉铜',12)
    for part in (base,stem,crown):part.push()

def build(parent_collection):
    built=[]
    for key,fn in [('geo',five),('exhibit',museum),('aud',hall),('star',observatory),('chime',bell),('pool',fountain),('science',science),
                   ('chem',lambda g:college(g,'chem')),('agro',lambda g:college(g,'agro'))]:
        col=bpy.data.collections.new(SITES[key][0]);parent_collection.children.link(col)
        fn(col);built.extend(col.objects)
    return built

def science(g):
    """南立面的砖砌柱间墙、粉色柱、低层入口按校方实照。"""
    site='science'
    body=Section('水刷石底层和三层砖墙',site,g)
    front=Section('粉柱、钢窗及岭南空调机组',site,g)
    cap=Section('绿色庑殿顶和釉脊',site,g)
    # 1897 m², three floors. Fit width times depth to the usable area and the mapped roofline.
    w,d=36.84,17.18;height=11.786;stone=3.162
    mass(body,w,d,height,stone)
    for j in range(1,6):body.slab(0,0,w+.035,d+.031,.083+.498*j,.111+.498*j,'水泥')
    body.slab(0,0,w+.612,d+.516,stone-.119,stone+.119,'石英')
    for sign in (-1,1):
        face=front.local(0,d*.5*sign,pi if sign>0 else 0)
        end=front.local(sign*w*.5,0,pi*.5*sign)
        for j in range(-4,5):
            x=j*4.08
            if not j:
                panes(face,0,.19,2.162,2.684,2,1,'茶褐',.198)
                steps(face.local(0,-.23),2.72,.215,.581,2)
                panes(face,0,4.224,2.122,.849,2,1)
                panes(face,0,6.094,3.307,2.307,4,4)
                face.body((0,-.378),[(5.31,.05),(5.544,.05)],'钢窗',8)
                face.wire((0,-.15,5.587),(0,-.226,5.587),.284,'鸦青',20)
                continue
            panes(face,x,.682,2.404,1.84,5,4,depth=.199)
            for z in (4.035,8.126):panes(face,x,z,2.531,2.369,4,4)
        for k in range(8):
            x=(k-3.5)*4.08
            face.body((x,0),[(stone+.073,.449),(height-.73,.419)],'粉砂',16)
            face.body((x,0),[(stone-.043,.544),(stone+.072,.552),(stone+.193,.442)],'砂岩',16)
            face.body((x,0),[(height-.923,.464),(height-.616,.479)],'琉黄',16)
        painted(face.local(0,.048),w,height-.754,13)
        if sign<0:
            for x,z in [(-11.203,7.935),(-5.472,4.218),(-3.781,7.905),(3.435,7.744),
                        (7.827,7.912),(11.442,4.113),(-5.874,2.511),(6.513,2.548),(9.847,2.558)]:
                unit=face.local(x,-.382)
                unit.slab(0,0,1.011,.507,z-.36,z+.382,'水泥')
                unit.wire((-.086,-.255,z),(-.086,-.281,z),.266,'碳灰',16)
                for dz in (-.17,-.086,0,.086,.17):
                    unit.slab(-.086,-.296,.494,.025,z+dz,z+dz+.019,'合金')
                unit.link([(.521,0,z),(.618,0,z),(.618,0,z-.427),(.618,.315,z-.479)],.027,'灰钢')
            for x in (-1.661,1.661):face.slab(x,-.109,.803,.155,1.532,2.309,'釉铜' if x<0 else '灯红')
        for j in (-1,0,1):
            for z in (.771,4.09,8.119):panes(end,j*5.146,z,2.669,1.746 if z<1 else 2.371,5,4,depth=.199 if z<1 else .016)
        for x in (-7.186,-2.061,2.061,7.186):
            end.body((x,0),[(stone,.276),(height,.276)],'粉砂',10)
    letters(site,g,'4',-d/2-.247,5.588,.19,'白釉')
    roof(cap,41.18,21.594,height,17.828)
    body.push();front.push();cap.push()

def fountain(g):
    site='pool'
    basin=Section('圆池、八座狮首与莲台',site,g)
    water=Section('池水与细水弧线',site,g)
    basin.body((0,0),[(-.23,3.138),(-.015,3.161),(.037,3.081),(.127,3.011),(.247,2.938),
                       (.508,2.913),(.57,3.018),(.655,2.985),(.657,2.822),(.588,2.799),(.139,2.758)],'砂岩',60)
    water.body((0,0),[(.247,2.788),(.496,2.79)],'浅水',60)
    lip=[(.541,3.026),(.583,3.052),(.624,3.037),(.658,2.998),
         (.683,2.899),(.661,2.824),(.62,2.785),(.541,2.796),(.524,2.816)]
    basin.sweep([around(r,z,80) for z,r in lip],'砂岩',True,False)
    for i in range(16):
        face=basin.local(yaw=i*pi/8)
        face.link([(0,-3.046,.573),(0,-3.038,.631),(0,-2.898,.684),(0,-2.821,.665)],.0039,'麻石',4)
    # Alternating heights and eight cast lion spouts.
    for j in range(8):
        p=basin.local(yaw=j*pi/4);w=water.local(yaw=j*pi/4)
        h=.956+.147*(j%2)
        p.body((0,-1.133),[(.153,.502),(h-.095,.473),(h-.042,.507),(h+.03,.534)],'砂岩',24)
        p.body((0,-1.133),[(h-.046,.525),(h+.016,.52)],'彩绘',24)
        p.body((0,-1.133),[(h+.016,.548),(h+.089,.554)],'石英',24)
        p.wire((0,-1.562,h-.213),(0,-1.669,h-.211),.143,'釉铜',13)
        for u in range(10):
            p.wire((.132*cos(u*pi/5),-1.592,h-.206+.137*sin(u*pi/5)),
                   (.089*cos(u*pi/5),-1.712,h-.211+.088*sin(u*pi/5)),.037,'釉铜')
        p.wire((0,-1.637,h-.241),(0,-1.756,h-.245),.059,'釉铜')
        p.wire((0,-1.732,h-.267),(0,-1.78,h-.267),.027,'茶褐')
        # Ballistic jets, z=z0-g*t*t/2, the last sample lands just below water.
        t=sqrt(2*(h-.267-.485)/9.81)
        jet=[]
        for k in range(13):
            tm=t*k/12;depth=-1.783-1.621*tm;ht=h-.267-4.905*tm**2
            jet.append([(x,depth,ht+y) for x,y,_ in around(.017-.008*k/12,0,7)])
        w.sweep(jet,'水花')
        for q0 in range(3):
            rings=[]
            for shift,dz in ((-.014,.0014),(-.002,.009),(0.017,.002)):
                rings.append(around(.085+.078*q0+shift,.496+dz,24,0,(0,-1.783-1.621*t)))
            w.sweep(list(reversed(rings)),'浅水',True,False)
    basin.body((0,0),[(.481,.847),(1.311,.849),(1.384,.89),(1.594,.89),(1.633,.937)],'砂岩',48)
    basin.body((0,0),[(1.417,.9),(1.566,.902)],'彩绘',48)
    for k in range(32):
        a=k*pi/16;p=basin.local(yaw=a)
        p.polygon([(-.082,-.904,1.447),(.084,-.904,1.447),(0,-.919,1.541)],'石英')
    basin.body((0,0),[(1.636,.27),(1.729,.152),(1.812,.178),(1.882,.248),(1.926,.218),
                       (2.01,.307),(2.215,.588),(2.275,.673),(2.331,.671),(2.373,.629)],'苔釉',40)
    for j in range(18):
        p=basin.local(yaw=j*pi/9)
        p.sweep([[(dx,-r-dy,z) for dx,dy,_ in around(radius,0,10)] for z,r,radius in (
            (1.948,.223,.029),(2.04,.396,.049),(2.149,.507,.077),(2.234,.587,.092),
            (2.283,.618,.098),(2.355,.598,.072),(2.372,.591,.041))],'苔釉')
    basin.body((0,0),[(2.38,.064),(2.521,.069),(2.674,.221),(2.757,.202),(2.774,.051),
                       (2.804,.056),(2.908,.133),(2.964,.126),(3,.023)],'滴水',16)
    basin.push();water.push()
