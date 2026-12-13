# SPDX-License-Identifier: GPL-3.0-only
"""Outdoor sports facilities for Wushan. Entrypoint build(parent_collection).
Units in metres. Requires only Blender Python and the adjacent geo/base.json.
Additional survey notes and assumptions are in geo/FIELDS.md.
"""
from pathlib import Path
from math import pi, sin, cos, atan2, hypot, sqrt, acos, ceil
import json, random
import bpy
from mathutils import Vector

DATA=Path(__file__).resolve().parent/'geo'/'base.json'
TOP=.12
PAINT=.137
# sRGB pigment targets. Welt-scale procedural wear is shared between batches.
COLORS={
 '跑道':'A44F3A','跑道深':'934432','跑道浅':'B55D45','跑道端部':'915043',
 '内场':'4C8158','草浅':'629547','草深':'5A8C42','草中':'5E9148',
 '线漆':'ECE9D9','标黄':'E4C04C','棕红':'AD5943','海蓝':'43738B','淡绿':'538575',
 '暗绿':'326C61','蓝绿':'35797A','水泥':'ABA799','深水泥':'797B72','旧墙':'C6C3AF',
 '看台绿':'528274','看台蓝':'426EA0','浅蓝':'709FB4','立柱':'4C5558','金属':'B6C0BE',
 '钢索':'778583','棚面':'D0D5D2','背光':'364047','栅绿':'23574F','砖沙':'C4A071',
 '篮筐':'C64226','泳池':'389BB1','浅池':'59B1BF','泳道':'1A596C','浮橙':'E3733D',
 '泳道浅':'83C4C2','网绳':'E0E1D5','遮棚蓝':'6896AE','玻璃':'8CABA9','地垫':'356C89',
 '灯板':'EBE9DE','水磨石':'B7B5A6','踏道':'928E80','暗红':'934D42'}
def create_materials():
    items={}
    for key,hexcode in COLORS.items():
        mid='五山运动 · '+key
        m=bpy.data.materials.get(mid)
        if m:items[key]=m;continue
        m=bpy.data.materials.new(mid)
        rgb=[int(hexcode[n:n+2],16)/255 for n in (0,2,4)]
        base=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
        m.diffuse_color=(*base,1)
        m.use_nodes=True
        nodes=m.node_tree.nodes; cable=m.node_tree.links.new
        bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value=(*base,1)
        bs.inputs['Roughness'].default_value=.74
        if key in ('金属','钢索','立柱','棚面','栅绿','看台蓝','篮筐'):
            bs.inputs['Metallic'].default_value=.42
            bs.inputs['Roughness'].default_value=.4
        if key in ('泳池','浅池','玻璃','泳道','泳道浅'):
            bs.inputs['Roughness'].default_value=.16
            bs.inputs['IOR'].default_value=1.333
        if key in ('金属','钢索','标黄','线漆','网绳','灯板','玻璃','立柱','栅绿','浮橙'):
            items[key]=m;continue
        # Use metres so neighbouring stripes share continuous discoloration.
        p=nodes.new('ShaderNodeNewGeometry');p.location=(-840,35)
        noise=nodes.new('ShaderNodeTexNoise');noise.location=(-635,90)
        noise.inputs['Scale'].default_value=.32 if key.startswith('草') else .6
        noise.inputs['Detail'].default_value=4.0
        noise.inputs['Roughness'].default_value=.68
        cable(p.outputs['Position'],noise.inputs['Vector'])
        ramp=nodes.new('ShaderNodeValToRGB');ramp.location=(-385,110)
        a,b=ramp.color_ramp.elements
        spread=.32 if key.startswith('草') else .15
        a.position=.18;b.position=.85
        a.color=(*[v*(1-spread) for v in base],1)
        b.color=(*[min(v*(1+spread),1) for v in base],1)
        cable(noise.outputs['Fac'],ramp.inputs['Fac'])
        cable(ramp.outputs['Color'],bs.inputs['Base Color'])
        if key in ('泳池','浅池','泳道','泳道浅'):
            noise.inputs['Scale'].default_value=4.5
            bump=nodes.new('ShaderNodeBump');bump.location=(-390,-145)
            bump.inputs['Strength'].default_value=.20;bump.inputs['Distance'].default_value=.036
            cable(noise.outputs['Fac'],bump.inputs['Height']);cable(bump.outputs['Normal'],bs.inputs['Normal'])
        items[key]=m
    return items

def group(parent,label):
    coll=bpy.data.collections.new(label)
    parent.children.link(coll)
    return coll

def frame(record):
    """Long local axis Y, short axis X. Fit parallel sides of OSM quadrilateral."""
    vs=record['xy'][:-1]
    x=sum(v[0] for v in vs)/len(vs);y=sum(v[1] for v in vs)/len(vs)
    edges=[(b[0]-a[0],b[1]-a[1]) for a,b in zip(vs,vs[1:]+vs[:1])]
    sizes=[hypot(dx,dy) for dx,dy in edges]
    k=sizes.index(max(sizes));t=(k+2)%len(vs)
    dx=edges[k][0]-edges[t][0];dy=edges[k][1]-edges[t][1]
    angle=atan2(-dx,dy)%pi
    if angle>pi*.5:angle-=pi
    return (x,y,angle),(sizes[k]+sizes[t])/2,(sizes[k-1]+sizes[(k+1)%4])/2

def arc(px,py,r,start=0,end=2*pi,n=36):
    return [(px+r*cos(start+(end-start)*i/n),py+r*sin(start+(end-start)*i/n)) for i in range(n+1)]

def stadium(r,a=42.195):
    return arc(0,a,r,0,pi,48)+arc(0,-a,r,pi,2*pi,48)+[(r,a)]

class Mesh:
    def __init__(self,collection,name,pose,materials,refs):
        self.coll=collection;self.label=name;self.pose=pose;self.materials=materials
        self.v=[];self.f=[];self.shade=[];self.refs=refs
    def face(self,c,*vertices):
        start=len(self.v)
        self.v.extend(vertices);self.f.append(tuple(range(start,len(self.v))));self.shade.append(c)
    def quad(self,c,p,z=TOP):
        self.face(c,*[(x,y,z) for x,y in p])
    def deck(self,c,x,y,w,d,z=TOP):
        u=w*.5;v=d*.5
        self.quad(c,[(x-u,y-v),(x+u,y-v),(x+u,y+v),(x-u,y+v)],z)
    def prism(self,c,contour,z1,z2):
        n=len(contour);idx=len(self.v)
        self.v.extend((x,y,z) for z in (z1,z2) for x,y in contour)
        self.f.extend([tuple(range(idx+n-1,idx-1,-1)),tuple(range(idx+n,idx+n*2))])
        self.f.extend((idx+k,idx+(k+1)%n,idx+n+(k+1)%n,idx+n+k) for k in range(n))
        self.shade.extend([c]*(n+2))
    def box(self,c,x,y,z,w,d,h):
        a=w*.5;b=d*.5
        self.prism(c,[(x-a,y-b),(x+a,y-b),(x+a,y+b),(x-a,y+b)],z-h*.5,z+h*.5)
    def rod(self,c,p,q,r=.042,sides=6):
        A,B=Vector(p),Vector(q)
        seg=(B-A)
        if seg.length<.00001:return
        axis=seg.normalized()
        u=axis.orthogonal().normalized();v=axis.cross(u)
        start=len(self.v)
        offsets=[r*(u*cos(i*2*pi/sides)+v*sin(i*2*pi/sides)) for i in range(sides)]
        self.v.extend(tuple(o+dv) for o in (A,B) for dv in offsets)
        for i in range(sides):
            j=(i+1)%sides
            self.f.append((start+i,start+j,start+sides+j,start+sides+i))
            self.shade.append(c)
    def path(self,seq,w=.095,color='线漆',z=PAINT):
        for (x,y),(u,v) in zip(seq,seq[1:]):
            dx=u-x;dy=v-y;L=hypot(dx,dy)
            if L<1e-5:continue
            b=.5*w/L
            self.quad(color,[(x+b*dy,y-b*dx),(u+b*dy,v-b*dx),(u-b*dy,v+b*dx),(x-b*dy,y+b*dx)],z)
    def rect(self,w,d,z=PAINT,color='线漆',line=.08):
        x=w*.5;y=d*.5
        self.path([(-x,-y),(x,-y),(x,y),(-x,y),(-x,-y)],line,color,z)
    def ring(self,c,u,v,z=TOP):
        a,b=stadium(u),stadium(v)
        for i in range(len(a)-1):
            self.quad(c,[a[i],b[i],b[i+1],a[i+1]],z)
    def finish(self):
        g=bpy.data.meshes.new(self.label)
        g.from_pydata(self.v,[],self.f)
        order={key:i for i,key in enumerate(dict.fromkeys(self.shade))}
        for key in order:g.materials.append(self.materials[key])
        g.polygons.foreach_set('material_index',[order[c] for c in self.shade])
        if g.validate(verbose=False):raise RuntimeError('Invalid sports mesh '+self.label)
        g.update()
        ob=bpy.data.objects.new(self.label,g)
        self.coll.objects.link(ob)
        x,y,a=self.pose
        ob.location=(x,y,0);ob.rotation_euler[2]=a
        ob['osm_ids']=','.join(map(str,self.refs))
        ob['source']='© OpenStreetMap contributors | ODbL 1.0'
        return ob

def goals(m,y,sgn):
    behind=y+sgn*1.75
    for end in (-3.66,3.66):
        m.rod('线漆',(end,y,.12),(end,y,2.56),.065,8)
        m.rod('网绳',(end,behind,.12),(end,behind,2.3),.036)
        m.rod('网绳',(end,y,2.56),(end,behind,2.3),.04)
        for j in range(1,6):
            m.rod('网绳',(end,y,.12+.4*j),(end,behind,.12+.355*j),.009,3)
    m.rod('线漆',(-3.66,y,2.56),(3.66,y,2.56),.066,8)
    for j in range(21):
        x=3.66*(j/10-1)
        m.rod('网绳',(x,behind,.12),(x,behind,2.3),.009,3)
        m.rod('网绳',(x,behind,2.3),(x,y,2.56),.009,3)
    for j in range(8):
        m.rod('网绳',(-3.66,behind,.13+.31*j),(3.66,behind,.13+.31*j),.009,3)

def field(m,w,l):
    # Offset repeated swaths slightly in value, leaving full geometry viewable at oblique angles.
    W=w*.5;L=l*.5
    for j in range(16):
        m.deck(('草深','草浅','草中','草浅')[j%4],0,(j-7.5)*l/16,w,l/16)
    m.rect(w,l,line=.13)
    m.path([(-W,0),(W,0)],.12)
    m.path(arc(0,0,9.15,n=64),.12)
    m.quad('线漆',arc(0,0,.17)[:-1],PAINT)
    for s in (-1,1):
        y=s*L
        goals(m,y,s)
        for a,b in [(20.16,16.5),(9.16,5.5)]:
            m.path([(-a,y),(-a,y-s*b),(a,y-s*b),(a,y)],.12)
        m.quad('线漆',arc(0,y-11*s,.16)[:-1],PAINT)
        beta=acos(5.5/9.15)
        m.path(arc(0,y-11*s,9.15,-s*pi/2-beta,-s*pi/2+beta,28),.12)
        for t in (-1,1):
            a=atan2(-s,-t)
            m.path(arc(W*t,y,1,a-pi/4,a+pi/4,8),.11)
            m.rod('线漆',(W*t,y,.12),(W*t,y,1.55),.025)
            m.face('标黄',(W*t,y,1.55),(W*t+.48,y+.13,1.43),(W*t,y,1.26))

def track(m,loc,w,l):
    m.quad('跑道端部',stadium(36.5)[:-1],.102)
    m.ring('水泥',46.26,47.50,.095)
    m.ring('旧墙',36.32,36.5,.125)
    for j in range(8):
        r=36.5+1.22*j
        m.ring(('跑道','跑道','跑道浅','跑道','跑道','跑道','跑道','跑道深')[j],r,r+1.22)
        if j==0:m.ring('线漆',36.46,36.54,PAINT)
        m.ring('线漆',r+1.18,r+1.26,PAINT)
        s=2*pi*(r-36.5)/(r+.6)
        p=lambda x:(x*cos(s),42.195+x*sin(s))
        m.path([p(r),p(r+1.22)],.104,'线漆',.143)
        for end in (-1,1):
            m.deck('标黄',end*(r+.6),-34+j*1.5,.65,.18,.143)
    m.deck('线漆',-41.38,-37.25,9.76,.15,.144)
    for side in (-1,1):
        x=side*(w*.25+18.25)
        m.deck('内场',x,0,36.4-w*.5,83.7,.115)
    field(m,w,l)
    if loc in ('六一','泰山'):
        for s in (-1,1):
            m.quad('砖沙',[(s*3,-l/2-4),(s*24,-l/2-4),(s*14,-l/2-15)] if s>0 else [(s*3,-l/2-4),(s*14,-l/2-15),(s*24,-l/2-4)],.116)
            m.path(arc(s*3,-l/2-3,1.05),.095)
    else:
        m.deck('砖沙',0,-l/2-10,9,3.2,.121)
        m.deck('线漆',0,-l/2-7,8.4,.12,PAINT)
    for side in (-1,1):
        for end in (-1,1):
            x=side*46.5;y=end*59
            m.box('深水泥',x,y,.32,1.4,1.4,.64)
            m.rod('金属',(x,y,.6),(x,y,16.4),.165,10)
            for k in range(2):
                z=16.6+k*.84
                m.box('立柱',x,y,z,.21,4.8,.14)
                for j in range(-2,3):
                    m.box('立柱',x,y+j*.92,z,.35,.82,.72)
                    m.box('灯板',x-side*.18,y+j*.92,z,.058,.74,.65)

def grandstand(m):
    # Shape follows the surveyed trapezoidal ground plan, front width ~129 m, back ~41 m.
    def x(j):return -50.8-.91*j
    def length(j):return 126-j*3.3
    m.prism('旧墙',[(x(24),-20),(x(0),-64),(x(0),64),(x(24),20)],0,1.2)
    for i in range(22):
        a=length(i)/2;b=length(i+1)/2;h=1.20+i*.38
        m.prism('水泥',[(x(i+1),-b),(x(i),-a),(x(i),a),(x(i+1),b)],1,h+.14)
        n=int(b/5)
        for j in range(-n,n):
            y=(j+.5)*5
            if abs(y)<3 or (i>15 and abs(y)<13):continue
            color=('看台蓝','浅蓝','旧墙')[(j//2+int(i>10))%3]
            m.box(color,x(i)-.45,y,h+.28,.56,4.38,.23)
            m.box(color,x(i)-.70,y,h+.48,.09,4.38,.37)
    m.box('旧墙',-69,0,10.8,6.5,24,3.45)
    m.box('背光',-65.7,0,11.1,.1,23,1.75)
    for j in range(-6,7):
        m.box('金属',-65.58,1.88*j,11.1,.17,.10,1.82)
    for j in range(-6,7):
        y=9.*j;half=abs(y)
        tail=-72.8+max(0,half-19)*.54
        z=15.3-.03*half
        m.rod('金属',(tail+1,y,.35),(tail+1,y,z),.22,8)
        m.rod('金属',(tail+1,y,z-3),(-48.5,y,z+1.6),.16,8)
        m.rod('金属',(tail,y,z),(-48.5,y,z+1.6),.17)
        for k in range(1,8):
            i=k/8
            xi=tail+(-48.5-tail)*i
            m.rod('金属',(xi,y,z+1.6*i),(xi,y,z-3+4.6*i),.06)
        if j==6:continue
        y2=y+9;tail2=-72.8+max(0,abs(y2)-19)*.54
        z2=15.3-.03*abs(y2)
        m.face('棚面',(tail,y,z+.15),(-48.,y,z+1.75),(-48.,y2,z2+1.75),(tail2,y2,z2+.15))
        m.face('金属',(-48.,y,z+1.75),(-48.,y,z+.95),(-48.,y2,z2+.95),(-48.,y2,z2+1.75))
        for k in range(6):
            t=k/6;xt=tail*(1-t)+tail2*t;zt=z*(1-t)+z2*t
            m.rod('金属',(xt,y+9*t,zt+.18),(-48.,y+9*t,zt+1.78),.049,5)

def bleachers(m,zone):
    if zone=='泰山':grandstand(m);return
    side=-1 if zone in ('华山','六一') else 1
    rows=7 if zone=='华山' else 8 if zone=='六一' else 9
    for i in range(rows):
        x=side*(47.9+i*.75);z=.34+.34*i
        m.box('看台绿' if zone=='启林南' else '深水泥',x,0,z*.5,.75,84,z)
        for j in range(-5,5):
            y=(j+.5)*8.4
            if zone=='华山':
                col='看台蓝' if (j//2+i//4)%2 else '旧墙'
                m.box(col,x,y,z+.11,.48,7.48,.21)
                m.box(col,x+side*.22,y,z+.25,.08,7.48,.24)
            else:m.box('浅蓝' if zone=='启林南' else '水泥',x,y,z+.026,.68,7.5,.05)
    x=side*(47.9+rows*.75)
    for j in range(-10,11):
        m.box('栅绿',x,j*4.2,z+.55,.08,.08,1.3)
    m.box('栅绿',x,0,z+1.15,.08,84,.08)
    if zone=='六一':
        for y in (-5,5):m.box('金属',x,y,z+2.3,.22,.22,4.6)
        m.box('旧墙',x,0,z+4.7,.32,13.6,3.9)
        m.box('背光',x+.18,0,z+4.7,.05,12.9,3.3)

def net(m,w,height,depth):
    half=w*.5+.36
    low=height-depth
    for side in (-1,1):
        m.rod('立柱',(side*half,0,TOP),(side*half,0,height+.11),.045)
    for j in range(5):
        z=low+depth*j/4
        sag=.08 if depth<.9 else .12
        for k in range(5):
            x=half*(k*.4-1);u=x+half*.4
            z0=z-sag*(1-(x/half)**2);z1=z-sag*(1-(u/half)**2)
            m.rod('网绳' if j==4 else '立柱',(x,0,z0),(u,0,z1),.025 if j==4 else .01,4)
    for k in range(1,16):
        x=half*(k/8-1)
        m.rod('立柱',(x,0,low-.085),(x,0,height-.085),.009,3)
def court(m,sport,W,L,index):
    W=min(W,15.0 if sport=='basketball' else 10.97 if sport=='tennis' else 9 if sport=='volleyball' else 6.1)
    L=min(L,28 if sport=='basketball' else 23.77 if sport=='tennis' else 18 if sport=='volleyball' else 13.4)
    w=W*.5;l=L*.5
    apron=.83 if sport!='badminton' else .55
    m.box('深水泥',0,0,.029,W+apron*2+.23,L+apron*2+.23,.078)
    m.deck('暗绿',0,0,W+apron*2,L+apron*2,.098)
    pigment={'basketball':'淡绿' if index%3 else '棕红','tennis':'海蓝','badminton':'淡绿','volleyball':'棕红'}[sport]
    m.deck(pigment,0,0,W,L)
    m.rect(W,L,line=.075)
    if sport=='basketball':
        half=index==922693994
        if not half:
            m.path([(-w,0),(w,0)])
            m.path(arc(0,0,1.8))
        for side in ((-1,) if half else (-1,1)):
            y=l*side;rim=y-1.58*side
            m.deck('淡绿' if pigment=='棕红' else '暗红',0,y-side*2.9,4.85,5.78,.129)
            m.path([(-2.42,y),(-2.42,y-side*5.8),(2.42,y-side*5.8),(2.42,y)])
            m.path(arc(0,y-side*5.8,1.79,n=24))
            r=min(6.75,w-.51)
            m.path(arc(0,rim,r,-side*pi/2-pi/2,-side*pi/2+pi/2,n=32))
            for t in (-1,1):m.path([(r*t,y),(r*t,rim)])
            m.box('栅绿',0,y+side*.49,1.8,.145,.16,3.36)
            m.box('地垫',0,y+side*.49,.96,.31,.32,1.65)
            m.rod('金属',(0,y+side*.49,2.1),(0,y-side*1.2,3.49),.076)
            m.box('金属',0,y-side*.34,3.48,.15,1.7,.15)
            m.box('玻璃',0,y-side*1.20,3.61,1.8,.08,1.05)
            m.box('线漆',0,y-side*1.20,3.08,1.84,.105,.069)
            pts=arc(0,rim,.225,n=12)
            for k,((x1,y1),(x2,y2)) in enumerate(zip(pts,pts[1:])):
                m.rod('篮筐',(x1,y1,3.17),(x2,y2,3.17),.024,4)
                if k%2==0:m.rod('网绳',(x1,y1,3.17),(x1*.58,rim+.58*(y1-rim),2.79),.011,3)
    else:
        serve=min(l*.83,6.4 if sport=='tennis' else 1.98 if sport=='badminton' else 3.0)
        sideMargin=1.37 if sport=='tennis' else .46
        m.path([(-w,0),(w,0)],.07)
        for s in (-1,1):
            inner=w if sport!='tennis' else (w-sideMargin)
            m.path([(-inner,s*serve),(inner,s*serve)],.067)
            if sport!='volleyball':
                xx=s*(w-sideMargin)
                m.path([(xx,-l),(xx,l)],.067)
                if sport=='badminton':
                    m.path([(0,s*serve),(0,s*l)],.067)
                    m.path([(-w,s*(l-.76)),(w,s*(l-.76))],.067)
                else:m.path([(0,s*serve),(0,0)],.067)
        net(m,W,1.18 if sport=='tennis' else 1.67 if sport=='badminton' else 2.55,.95 if sport!='badminton' else .76)
        if sport=='tennis':
            for s in (-1,1):
                for j in range(-2,3):m.box('栅绿',j*(w+.6)/2,s*(l+1.12),1.70,.081,.081,3.16)
                for z in (1.24,2.19,3.27):m.box('栅绿',0,s*(l+1.12),z,W+1.30,.08,.08)
def pool(m,W,L,covered):
    count=8 if L>40 else 4
    spacing=W/count
    m.deck('泳池' if L>40 else '浅池',0,0,W,L)
    m.rect(W+.4,L+.4,z=.159,line=.46)
    for j in range(count):
        x=spacing*(j+.5)-W/2
        m.deck('泳道',x,0,.2,L-3,.127)
        for s in (-1,1):
            m.deck('泳道',x,s*(L/2-1.48),1,.22,.128)
            y=s*(L/2+.6)
            if L>40:
                m.box('金属',x,y,.46,.28,.33,.6)
                m.box('地垫',x,y,.78,.63,.68,.14)
        if j:
            x-=spacing*.5
            for k in range(ceil(L)):
                y=-L*.5+k+.5
                m.rod('浮橙' if k<5 or k>L-6 else '线漆' if k%2 else '地垫',(x,y-.50,.18),(x,y+.48,.18),.063,5)
    for s in (-1,1):
        for t in (-1,1):
            for k in (-.27,.27):
                x=s*W/2;y=t*(L/2-2.4)+k
                m.rod('金属',(x+s*.55,y,.15),(x+s*.55,y,.98),.035)
                m.rod('金属',(x+s*.55,y,.98),(x-s*.24,y,.98),.035)
                m.rod('金属',(x-s*.24,y,.98),(x-s*.24,y,.15),.035)
    if covered:
        # OSM marks only the Taishan 50 m pool as covered. Retain opening strips.
        for j in range(7):
            y=L*(j/6-.5)
            for side in (-1,1):
                x=side*(W/2+1)
                m.box('金属',x,y,2.64,.16,.16,5.28)
                m.rod('金属',(x,y,5.28),(0,y,7.95),.102)
                if j<6:
                    a=y+.17;b=y+L/6-.17
                    coords=[(x,a,5.25),(0,a,7.90),(0,b,7.90),(x,b,5.25)]
                    m.face('遮棚蓝' if j%2==0 else '棚面',*(coords if side<0 else coords[::-1]))
def build(parent_collection):
    src=json.loads(DATA.read_text())
    sport={r['id']:r for r in src['sport']}
    mats=create_materials()
    outdoor=group(parent_collection,'室外运动场地')
    groups={zone:group(outdoor,zone+' · 运动场地') for zone in ('华山','六一','泰山','启林南','启林北','嵩山','校本部')}
    built=[]
    inventory=[
        ('华山',922693988,922693989,316797587),
        ('六一',362332929,969710160,969710161),
        ('启林南',875393855,875393856,875393857),
        ('泰山',865195423,865195424,205495157)]
    for zone,land,oval,pitch in inventory:
        parent=groups[zone]
        pl=sport[oval]
        pose,L,W=frame(sport[pitch])
        x,y=pl['center']; angle=pose[2]
        pose=(x,y,angle)
        m=Mesh(parent,zone+' · 八道田径场与足球场',pose,mats,[oval,pitch,land])
        track(m,zone,min(W,68),min(L,105))
        built.append(m.finish())
        refs=[205495150] if zone=='泰山' else [land]
        m=Mesh(parent,zone+' · 西看台' if zone!='启林南' else zone+' · 东看台',pose,mats,refs)
        bleachers(m,zone);built.append(m.finish())
    for rid,r in sport.items():
        tag=r['tags'];kind=tag.get('sport');facility=tag.get('leisure')
        if facility=='sports_centre' and kind=='swimming':
            zone='华山' if r['center'][0]<0 else '泰山'
            m=Mesh(groups[zone],zone+' · 泳池铺装',(0,0,0),mats,[rid])
            p=r['xy'][:-1]
            if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(p,p[1:]+p[:1]))<0:p=p[::-1]
            m.quad('水磨石',p,.087);built.append(m.finish())
        if facility!='swimming_pool' and (facility!='pitch' or kind not in ('basketball','tennis','badminton','volleyball')):continue
        pose,L,W=frame(r)
        x,y,a=pose
        zone='华山' if x<-900 else '启林北' if x>900 and y>310 else '启林南' if x>900 else '泰山' if x>400 else '六一' if y>550 else '嵩山' if -160<x<120 and 140<y<380 else '校本部'
        label='泳池' if facility=='swimming_pool' else {'tennis':'网球','basketball':'篮球','badminton':'羽毛球','volleyball':'排球'}[kind]
        if rid==969710162:
            # Fit the court inside the northern semicircle without crossing an active running lane.
            pose=(-284.8,686.52,-pi/2);W=13.2;L=27.0
        m=Mesh(groups[zone],zone+' · '+label+' '+str(rid),pose,mats,[rid])
        if facility=='swimming_pool':pool(m,W,L,tag.get('covered')=='yes')
        else:court(m,kind,W,L,rid)
        built.append(m.finish())
    return built
