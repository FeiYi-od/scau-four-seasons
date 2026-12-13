# SPDX-License-Identifier: GPL-3.0-only
"""W83 and W75 local weathering, applied after history.build and landmarks.build.
Small added details are interpretations, no alteration to the documented openings.
All material changes use local copies. All scatter is deterministic and metric.
"""
import bpy
from pathlib import Path
from math import sin,cos,tau,pi,floor
from random import Random
import numpy as np
import archkit as k
from aging import Nodes
TAG='老园 · 窗与釉瓦'
HERE=Path(__file__).resolve().parent
W='老园漆边';G='铜件旧色';D='釉面暗沿';F='草绿瓦釉';C='窑变青釉';Y='日晒褪釉'
LEAVES={'园叶茶':'6C4728','园叶锈':'A25A28','园叶黄':'BD883C','园叶樟':'62602F','园叶灰':'82684E','园叶暗':'483727'}

def patina(src,key,small):
    m=src.copy();m.name=('老园 ∙ ' if small else '校史馆 ∙ ')+key
    T=m.node_tree;n=Nodes(T)
    b=next(t for t in T.nodes if t.type=='BSDF_PRINCIPLED')
    def plug(sock,v):
        a=b.inputs[sock]
        for e in list(a.links):T.links.remove(e)
        n.link(v,a)
    def old(sock):
        a=b.inputs[sock]
        return a.links[0].from_socket if a.is_linked else tuple(a.default_value)
    p=n.add('TexCoord',-2260,-1040).outputs['Object']
    sep=n.add('SeparateXYZ',-2010,-1040);n.link(p,sep.inputs[0]);z=sep.outputs[2]
    mul=n.add('VectorMath',-2020,-1310);mul.operation='MULTIPLY'
    n.link(p,mul.inputs[0]);mul.inputs[1].default_value=(6.6,6.6,.72) if small else (3.16,3.16,.37)
    streak=n.noise(-1780,-1310,mul.outputs[0],1.32,4.2,'粒状流痕')
    if key in ('玻璃','窗蓝','窗绿','暗格'):
        # Retain actual reflected trees and skies over a subdued, variable interior.
        v=n.noise(-1770,-1660,p,2.64 if small else .69,2.3,'窗内层次')
        f=n.remap(-1470,-1410,v,.26,.74,0,1)
        base=n.tint(-1120,-1200,k.rgb('364644'),k.rgb('94ADAA' if key!='窗蓝' else '96ABBA'),f,'旧玻璃底色','MIX')
        dust=n.remap(-1530,-1110,streak,.43,.81,0,.28)
        base=n.tint(-840,-1200,base,k.rgb('B7AC93'),dust,'浮尘','MIX')
        plug('Base Color',base);plug('Metallic',.16);plug('Roughness',n.remap(-980,-1530,streak,.34,.74,.048,.159))
        plug('IOR',1.51);plug('Coat Weight',.39);plug('Coat Roughness',.067)
        plug('Transmission Weight',.44 if small else .16)
        plug('Emission Color',base);plug('Emission Strength',.062 if small else .104)
        wave=n.add('Bump',-569,-1510,'旧玻璃的面差')
        wave.inputs['Strength'].default_value=.32;wave.inputs['Distance'].default_value=.031 if small else .086
        n.link(v,wave.inputs['Height']);plug('Normal',wave.outputs[0])
        return m
    brick=key=='园门老红砖'
    if brick:
        for t in T.nodes:
            if t.type=='TEX_BRICK':
                for a,v in [('Mortar',k.rgb('A77D63')),('Mortar Size',.0047),('Color2',k.rgb('9D4933')),('Mortar Smooth',.42)]:t.inputs[a].default_value=v
    fine=n.noise(-1760,-1710,p,20 if small else 7,4.2,'风化细斑')
    mask=n.remap(-1480,-1250,streak,.27,.76,.025,.56)
    low=n.remap(-1450,-890,z,-.18 if small else .06,.61 if small else 1.68,.85,0)
    wet=n.math(-1160,-1120,'MULTIPLY',low,n.remap(-1440,-1610,fine,.2,.79,.21,1))
    stain=n.math(-916,-1250,'MAXIMUM',wet,mask)
    shade=n.tint(-663,-1230,old('Base Color'),k.rgb('675C3F' if brick else '847860'),stain,'墙脚与流痕')
    chip=n.remap(-1180,-1630,fine,.595,.755,0,.36 if key in ('廊柱','彩绘','鸦青','琉黄','园门红木') else .125)
    plug('Base Color',n.tint(-380,-1250,shade,k.rgb('BF9A6D'),chip,'褪色露底','MIX'))
    return m

def emit(b,col,anchor):
    obs=b.finish()
    for o in obs:
        for c in list(o.users_collection):
            if c!=col:c.objects.unlink(o)
        if o.name not in col.objects:col.objects.link(o)
        o.location=anchor.location;o.rotation_euler=anchor.rotation_euler;o[TAG]=True
        o['细节依据']='按照片与已有几何补充外观，磨耗分布和小五金属推定'
    return obs

def joinery(b,rng):
    b.g('玻璃压条与搭扣',.0012)
    for a in [-.78,0]:
        sign=-1 if a else 1
        for i in range(4):
            x=a+(i-1.5)*.219
            for j in range(3):
                z=1.2245+.369*j
                for t in (-1,1):
                    b.box(x+.081*t,1.433*sign,z,.009,.021,.326,W)
                    b.box(x,1.435*sign,z+t*.155,.168,.023,.01,W)
        for z in (1.156,1.879):
            b.box(a-.446,1.477*sign,z,.041,.022,.117,G)
            b.rod((a-.473,1.477*sign,z-.055),(a-.473,1.477*sign,z+.055),.013,G,9)
        b.box(a,1.477*sign,1.44,.096,.018,.042,G)
        b.rod((a-.032,1.498*sign,1.453),(a+.031,1.498*sign,1.426),.009,G,8)
    for x in (.516,.924):
        for t in (-1,1):
            b.box(x+t*.151,-1.414,1.531,.013,.017,1.046,W)
            b.box(x+t*.144,-1.425,.563,.015,.023,.584,W)
            b.box(x,-1.426,.563+t*.279,.29,.023,.015,W)
    for z in (.923,1.108):
        b.rod((1.092,-1.41,z),(1.092,-1.452,z),.026,G,10)
    for z in (.348,1.127,1.922):
        b.box(.291,-1.428,z,.084,.013,.154,G)
        b.rod((.265,-1.433,z-.08),(.265,-1.433,z+.08),.012,G,9)
    for i in range(14):
        x=-1.301+.08*i
        b.box(x,-1.507,2.342,.074,.023,.143,rng.choice(['老檐砖','深檐砖','老檐砖']))
    for i in range(16):
        b.box(.118+.08*i,-1.503,2.425,.074,.017,.131,rng.choice(['老檐砖','深檐砖','老檐砖']))

def eaves(b,rng):
    def profile(y):return 2.77+1.08*(1-(1+y*y/.145)**.5/(1+1.95**2/.145)**.5)**1.3
    b.g('筒瓦压口与莲瓣瓦当')
    r=rng.uniform
    for s in (-1,1):
        b.box(0,1.879*s,2.627,3.943,.052,.109,W)
        b.box(0,1.914*s,2.599,3.972,.018,.022,'深檐砖')
        for i in range(-11,12):
            x=.178*i
            # Raised laps interrupt the continuous channels, darker under each lip.
            for j in range(6):
                y=s*(1.889-j*.317+r(-.023,.023))
                dz=profile(y+.02*s)-profile(y-.02*s)
                u=.010*s;h=dz*.25
                radius=.07 if abs(i)==11 else r(.05,.055)
                z=profile(y)+.031
                b.rod((x,y+u,z+h),(x,y+u*1.61,z+h*1.61),radius,D,10)
                b.rod((x,y-u*2.4,z-h*2.4),(x,y+u,z+h),radius,rng.choice([F,F,C,Y]),10,radius+.003)
            col=rng.choice([F,F,C,Y]);z=2.783+r(-.002,.002)
            face=1.995+r(-.003,.004)
            b.rod((x,s*1.977,z),(x,s*face,z),.057,col,16,.054)
            b.rod((x,s*face,z),(x,s*(face+.002),z),.043,D,16)
            pts=[(x+.047*cos(tau*j/18),s*(face+.003),z+.047*sin(tau*j/18)) for j in range(19)]
            b.stroke(pts,.0046,col,5)
            pts=[(x+(.026+.009*cos(tau*j/6))*cos(tau*j/36),s*(face+.004),z+(.026+.009*cos(tau*j/6))*sin(tau*j/36)) for j in range(37)]
            b.stroke(pts,.0037,col,5)
            b.rod((x,s*face,z),(x,s*(face+.009),z),.0095,Y,8)
            if i<11:
                b.stroke([(x+.032,1.962*s,2.754),(x+.089,1.962*s,2.69),(x+.146,1.962*s,2.754)],.006,col,6)

def litter(b,anchor,rng):
    rel=np.load(HERE/'build'/'relief.npy',mmap_mode='r')
    X,Y,Z=anchor.location
    def terrain(x,y):
        u=(X+x+1780)*.5-.5;v=(1270-Y-y)*.5-.5
        i,j=floor(u),floor(v);u-=i;v-=j
        a,c=rel[j,i:i+2];d,e=rel[j+1,i:i+2]
        z=a+u*(c-a)+v*(d-a) if u+v<1 else e+(1-u)*(d-e)+(1-v)*(c-e)
        return float(z)-Z-.064
    b.g('树荫下的卷叶与草茎')
    r=rng.uniform
    def leaf(x,y,z=None):
        a=r(0,tau);u=cos(a);v=sin(a);size=r(.057,.159)
        mat=rng.choice(tuple(LEAVES));w=r(.124,.267);curl=r(.045,.173)
        def pt(t,h,up):
            dx=x+size*(t*u-h*v);dy=y+size*(t*v+h*u)
            return (dx,dy,(terrain(dx,dy) if z is None else z)+size*up+.003)
        b.skin([[pt(t,q*g*w,curl*((t-.5)**2*3+abs(q)*.43)) for q in [-1,0,1]]
                for t,g in [(0,.024),(.28,.84),(.54,1),(.78,.641),(1,.02)]],mat)
        if rng.random()<.32:b.rod(pt(-.16,0,curl),pt(.49,0,.018),.0013,'园叶茶',4)
    for x0,y0,n in [(-2.38,-2.14,71),(-1.23,-1.964,41),(1.948,-2.271,58),(2.203,-.102,52),(-2.34,-3.615,50),(2.75,-3.19,64),(-.151,-3.14,29)]:
        for j in range(n):
            x=x0+rng.gauss(0,.54);y=y0+rng.gauss(0,.36)
            if abs(x)<1.86 and abs(y)<1.63 or -.11<x<1.6 and -2.58<y<0:continue
            leaf(x,y)
    for j in range(3):
        for side in (-1,1):
            for _ in range(rng.randrange(2,6)):
                leaf(.72+side*r(.53,.628),-1.735-.306*j+r(-.043,.052),-.028-.119*j)
    for x,z in [(-.78,1.029),(.72,.08)]:
        for _ in range(3):leaf(x+r(-.38,.24),-1.522,z)

def build(parent_collection):
    if parent_collection.get(TAG):return []
    for key,c in LEAVES.items():k.palette[key]=(c,.79,0,'')
    for key,c in [(W,'844737'),(G,'927340'),('老檐砖','B66244'),('深檐砖','994833'),(C,'356449'),(D,'274432'),(F,'497558'),(Y,'65875C')]:
        k.palette[key]=(c,.46 if key in (W,G) else .57 if '砖' in key else .31,.46 if key==G else .024,'plaster' if key==W or '砖' in key else '' if key==G else 'tile')
    rng=Random(193507);cache={};house=hall=None;output=[]
    for ob in list(bpy.data.objects):
        if ob.type!='MESH':continue
        small=ob.name.startswith('1935 标本园传达室｜')
        if small:house=ob
        elif ob.name.startswith('校史馆 ∙ '):hall=ob
        else:continue
        if ob.data.users>1:ob.data=ob.data.copy()
        for slot in ob.material_slots:
            m=slot.material
            if not m or not m.node_tree:continue
            key=m.name.split(' | ')[-1] if small else m.name.split(' ∙ ')[-1]
            if key not in ('玻璃','窗蓝','窗绿','暗格','园门红木','园门老红砖','廊柱','彩绘','鸦青','琉黄','砂岩','麻石','石英','基座花岗石','剁斧花岗石','绿釉筒瓦','绿釉板瓦','压脊瓦'):continue
            if (small,key) not in cache:cache[small,key]=patina(m,key,small)
            slot.material=cache[small,key]
    if house:
        b=k.Build('园门近景');joinery(b,rng);eaves(b,rng);litter(b,house,rng)
        output.extend(emit(b,parent_collection,house))
    if hall:
        b=k.Build('校史馆西廊');b.g('门扇铜拉手与窗扣',.002)
        for side in (-1,1):
            x=side*.122
            for z in (2.206,2.715):b.rod((x,-1.792,z),(x,-1.922,z),.031,G,10)
            b.rod((x,-1.922,2.174),(x,-1.922,2.749),.023,G,10)
            for i in range(5):
                x=(3.88+i*3.912)*side
                for z in (3.416,7.726,11.913):
                    b.box(x,-1.601,z,.179,.032,.052,G)
        output.extend(emit(b,parent_collection,hall))
    if output:parent_collection[TAG]=True
    print('KIOSK',len(output),len(cache),sum(len(o.data.polygons) for o in output),flush=True)
    return output
