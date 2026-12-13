# SPDX-License-Identifier: GPL-3.0-only
"""R26. Plant connections and roof runoff in local metres, independent of cameras."""
from pathlib import Path
from random import Random
from collections import Counter
from math import tau,cos,sin
from mathutils import Vector,Matrix
import sys,bpy,numpy as np
ROOT=Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:sys.path.insert(0,str(ROOT))
from arena.gym import Fabric, FINISH
D=bpy.data
LABEL='五山 · 启林与竹园屋面 26'
NOTE='管线、风帽修补和排水痕按已建机位推定，未经现场测绘。'
ZINC,BLACK,IVORY,RUST,SEAL,PAD,FIN=['26'+s for s in ('锌皮','护套','保温','旧箍','防水','石墩','翅片')]
PALETTE={ZINC:('888f8a',.49,.38),BLACK:('383d3b',.69,.1),IVORY:('b8b3a1',.67,.13),
         RUST:('835e43',.74,.2),SEAL:('524d46',.8,.04),PAD:('908778',.84,0),FIN:('505859',.52,.29)}

def verts(o):
    v=np.empty(len(o.data.vertices)*3,np.float32)
    o.data.vertices.foreach_get('co',v)
    return v.reshape(-1,3).astype(float)

def hose(m,points,r,key):
    # Continuous parallel-transport tube, with filleted elbows.
    path=[Vector(p) for p in points];q=[path[0]]
    for a,b,c in zip(path,path[1:],path[2:]):
        d=min(.42*(b-a).length,.42*(c-b).length,2.8*r)
        p=b+(a-b).normalized()*d;s=b+(c-b).normalized()*d
        q.extend(p*(1-t)**2+b*(2*t*(1-t))+s*t*t for t in (0,.33,.67,1))
    q.append(path[-1]);u=None
    for i,p in enumerate(q):
        t=(q[min(i+1,len(q)-1)]-q[max(0,i-1)]).normalized()
        if u is None:u=t.orthogonal()
        u=(u-t*t.dot(u)).normalized();v=t.cross(u);k=len(m.v)
        m.v.extend(tuple(p+r*(u*cos(j*tau/8)+v*sin(j*tau/8))) for j in range(8))
        if i:
            for j in range(8):
                a=k+j;b=k+(j+1)%8;m.smooth.append(len(m.f))
                m.f.append((a-8,b-8,b,a));m.colors.append(key)
        else:
            m.f.append(tuple(range(k+7,k-1,-1)));m.colors.append(key)
    m.f.append(tuple(range(k,k+8)));m.colors.append(key)

class Silt:
    """Generate a packed scalar deposition field, evaluated on the original slab."""
    def __init__(self,o,pose,r):
        self.o=o;self.r=r;self.pose=np.asarray(pose)
        v=verts(o);p=v[abs(v[:,2]-pose.translation.z)<.002,:2]
        self.origin=p.min(0)-.5
        self.scale=16
        w,h=np.ceil((p.max(0)+.5-self.origin)*self.scale).astype(int)
        self.a=np.zeros((h,w),np.float32)
        self.slant=r.uniform(-.19,.19)
    def patch(self,x,y,w,d,level=.65,fall=0):
        # Low velocity spread at a curb, then one or more narrower runnels.
        r=self.r
        a,b=self.pose[:2,:2]@(x,y)+self.pose[:2,3]
        i,j=(np.array((a,b))-self.origin)*self.scale
        h,l=self.a.shape
        rad=(max(w,d)+abs(fall)+1.2)*self.scale
        yl=slice(max(0,int(j-rad)),min(h,int(j+rad+1)))
        xl=slice(max(0,int(i-rad)),min(l,int(i+rad+1)))
        dy,dx=np.ogrid[yl,xl];dx=(dx+.5-i)/self.scale;dy=(dy+.5-j)/self.scale
        u,v=self.pose[:2,:2].T
        xx=dx*u[0]+dy*u[1];yy=dx*v[0]+dy*v[1]
        width=r.uniform(.21,.61)
        g=np.exp(-((np.maximum(abs(xx)-w,0)/width)**2+(np.maximum(abs(yy)-d,0)/(width*.83))**2))
        if fall:
            t=np.maximum(yy/fall,0);s=xx-self.slant*yy-.041*np.sin(yy*4)
            for n in range(r.randint(2,4)):
                off=r.uniform(-w,w);b=r.uniform(.084,.28)
                trail=np.exp(-((s-off)/(b*(1+.63*t)))**2)*np.maximum(1-t,0)**.77
                g=np.maximum(g,np.where(yy*fall>0,trail*r.uniform(.55,.96),0))
        np.maximum(self.a[yl,xl],g*level,out=self.a[yl,xl])
    def install(self):
        o=self.o
        slot=next(s for s in o.material_slots if s.material and (s.material.name.startswith('五山25 / ') or s.material.name=='五山实景 ∙ 屋面'))
        m=slot.material.copy();m.name='雨痕26 ｜ '+o.name
        h,w=self.a.shape
        im=D.images.new('沉积26 ｜ '+o.name,width=int(w),height=int(h),alpha=False)
        im.colorspace_settings.name='Non-Color'
        pixels=np.ones((h,w,4),'f');pixels[:,:,:3]=self.a[:,:,None]
        im.pixels.foreach_set(pixels.ravel());im.update();im.pack()
        tree=m.node_tree;link=tree.links.new
        bs=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        def node(kind,x,y):
            n=tree.nodes.new('ShaderNode'+kind);n.location=(x,y-3500);return n
        uv=node('TexCoord',-1760,0).outputs['Object']
        move=node('VectorMath',-1540,0);move.operation='SUBTRACT'
        link(uv,move.inputs[0]);move.inputs[1].default_value=(*self.origin,0)
        sc=node('VectorMath',-1330,0);sc.operation='MULTIPLY';link(move.outputs[0],sc.inputs[0])
        sc.inputs[1].default_value=(self.scale/w,self.scale/h,0)
        img=node('TexImage',-1100,0);img.image=im;img.extension='CLIP';link(sc.outputs[0],img.inputs[0])
        grain=node('TexNoise',-1310,-330);link(uv,grain.inputs[0]);grain.inputs['Scale'].default_value=3.6
        grain.inputs['Detail'].default_value=4.8
        gain=node('MapRange',-1060,-350);link(grain.outputs['Fac'],gain.inputs[0])
        for i,n in enumerate((.32,.64,.31,1.18),1):gain.inputs[i].default_value=n
        strength=node('Math',-770,0);strength.operation='MULTIPLY';strength.use_clamp=True
        link(img.outputs[0],strength.inputs[0]);link(gain.outputs[0],strength.inputs[1])
        for y,name,tint in [(0,'Base Color',(.24,.213,.168,1)),(-300,'Roughness',(.69,.69,.69,1))]:
            mix=node('MixRGB',-540,y);mix.blend_type='MULTIPLY';socket=bs.inputs[name]
            link(strength.outputs[0],mix.inputs[0]);mix.inputs[2].default_value=tint
            if socket.is_linked:link(socket.links[0].from_socket,mix.inputs[1])
            elif name=='Base Color':mix.inputs[1].default_value=socket.default_value
            else:mix.inputs[1].default_value=(*(socket.default_value,)*3,1)
            link(mix.outputs[0],socket)
        slot.link='OBJECT';slot.material=m

def foot(m,s,x,y,w,d):
    m.box(x-w,x+w,y-d,y+d,0,.169,PAD)
    m.box(x-w*.88,x+w*.88,y-d,y+d,.169,.212,BLACK)
    s.patch(x,y,w,d,.8,s.r.uniform(.9,2.3)*(-1 if y<0 else 1))

def add_vent(m,s,x,y,z):
    r=s.r
    edge=r.uniform(.45,.56)
    m.box(x-edge,x+edge,y-edge,y+edge,0,.036,r.choice((SEAL,SEAL,PAD)))
    m.column(x,y,.157,.234,.288,r.choice((RUST,ZINC,SEAL)),12)
    s.patch(x,y,edge,edge,r.uniform(.62,.95),r.uniform(1.3,4)*(-1 if y<0 else 1))
    if r.random()<.62:
        a=r.choice([.41,.44,.465]);top=z+r.uniform(.07,.185)
        def ring(rad,h):return [(x+rad*cos(j*tau/16),y+rad*sin(j*tau/16),h) for j in range(16)]
        m.prism(ring(a,z-.033),ring(a,z+.009),BLACK)
        m.prism(ring(a,z+.009),ring(.095,top),r.choice((ZINC,FIN,IVORY)))
    else:
        m.column(x,y,z-.074,z-.021,.401,r.choice((IVORY,ZINC,RUST)),12)

def dorm(m,s,ob):
    r=s.r;v=verts(ob);v[:,2]-=v[:,2].min()
    pads=[];vents=[]
    for i in np.flatnonzero(v[:,2]<.0001):
        p=v[i:i+8]
        if len(p)<8 or not .15<p[4,2]<.215 or abs(p[0,1]-p[1,1])>.001 or p[1,0]<p[0,0]:continue
        x,y=p[:4,:2].mean(0);w,d=np.ptp(p[:4,:2],axis=0)
        if abs(w-.78)<.001:vents.append((x,y,v[i:i+80,2].max()))
        elif abs(w-.226)<.001:pads.append((x,y))
    assert len(pads)==2*ob['机组'] and len(vents)==ob['风帽'],ob.name
    for x,y,z in vents:add_vent(m,s,x,y,z)
    for (a,y),(b,_) in zip(pads[::2],pads[1::2]):
        x=(a+b)/2;side=1 if y>0 else -1
        for u in (a,b):s.patch(u,y,.147,.68,r.uniform(.52,.91),side*r.uniform(1.16,3.26))
        # Feed from service panel on the blank side of the housing. The other
        # face retains R25's refrigerant return manifold and servicing aisle.
        # Find actual shared saddle, independent of object origin.
        near=v[(abs(v[:,2]-.204)<.001)&(abs(v[:,0]-x)<.11)&(abs(v[:,1]-y)<1.21),1]
        side=1 if len(near) and near.mean()<y else -1
        box_x=x+r.uniform(.503,.588);port=y+.52*side;end=y+side*r.uniform(.96,1.23)
        m.box(box_x-.113,box_x+.113,min(port,port+side*.084),max(port,port+side*.084),.34,.714,r.choice((ZINC,FIN,IVORY)))
        m.column(box_x,end,0,.087,.14,SEAL,8)
        m.column(box_x,end,.087,.184,.089,r.choice((ZINC,FIN)),8)
        hose(m,[(box_x,port+.081*side,.532),(box_x,port+.28*side,.532),
                (box_x+r.uniform(-.27,.065),end,.285),(box_x,end,.146)],.037,BLACK)
        if r.random()<.68:
            hose(m,[(box_x-.06,port+.081*side,.431),(box_x-.24,port+.26*side,.336),
                    (box_x-.18,end,.202),(box_x-.046,end,.133)],.026,r.choice((IVORY,ZINC)))
        s.patch(box_x,end,.14,.16,.8,side*r.uniform(.8,2.65))
    # Continuation from the last R25 headers to the nearest cable duct on J29.
    if ob.parent.get('地理编码')=='969710172':
        x,y=max(((a+.55,y) for a,y in pads[::2] if y>0))
        t=y-.95
        for u in [10.315,11.32]:foot(m,s,u,t if u<11 else 4.035,.128,.286)
        for d,key in [(-.086,FIN),(.086,IVORY)]:
            hose(m,[(x+.525,t+d,.317),(10.77-d,t+d,.317),(10.77-d,4.035+d,.317),(11.934,4.035+d,.317)],.071,key)
            for a,b in [(10.315,t),(11.32,4.035)]:m.rod((a-.048,b+d,.317),(a+.048,b+d,.317),.105,ZINC)
        # Galvanised straps at the original support spacing. Two reduced runs
        # feed sealed penetrations on the inside, leaving the walking strip clear.
        for u in np.linspace(12.170,32.587,8):
            s.patch(u,4.043,.156,.37,r.uniform(.52,.76),r.uniform(1.1,2.39))
            key=r.choice((FIN,ZINC,FIN,RUST))
            w=r.uniform(.045,.079)
            m.box(u-w,u+w,3.734,4.331,.519,.546,key)
            for a in (3.734,4.301):m.box(u-w,u+w,a,a+.030,.236,.519,key)
        for x,y in [(15.91,2.42),(27.25,1.92)]:
            m.box(x-.22,x+.22,3.603,3.8,.25,.481,FIN)
            m.box(x-.237,x+.237,3.593,3.779,.48,.517,ZINC)
            for dx,key in [(-.087,IVORY),(.087,BLACK)]:
                a=x+dx
                hose(m,[(a,3.619,.367),(a,y,.367),(a,y,.095)],.063,key)
                m.column(a,y,.018,.155,.082,ZINC)
            m.box(x-.267,x+.267,y-.213,y+.213,0,.081,SEAL)
            s.patch(x,y,.286,.24,.88,r.uniform(1.17,2.53))
    return len(pads)//2,len(vents)

def hotel(m,s,x,y,end):
    s.patch(x,y,1.86,1.13,.87,-3.65)
    for a in (-.83,.83):
        for side in (-1,1):
            b=y+side*1.031
            m.box(x+a-.68,x+a+.68,b-.027,b+.027,.209,.972,FIN)
            for i in range(6):
                z=.27+i*.127
                m.box(x+a-.68,x+a+.68,b-.053,b+.053,z,z+.037,ZINC)
    # Twin supply lines run to sleeved risers or to an existing R25 tray.
    u=x-1.76;ex,ey=end
    for a in np.linspace(u-.41,ex+.23,max(2,int(abs(u-ex)/2)+1)):
        foot(m,s,a,y,.121,.34)
    if abs(ey-y)>.9:foot(m,s,ex,(y+ey)/2,.34,.125)
    sign=1 if ey>y else -1
    for d,k in [(-.165,FIN),(.165,IVORY)]:
        hose(m,[(u+.013,y+d,.333),(ex+d*sign,y+d,.333),(ex+d*sign,ey,.333)],.121,k)
        m.column(ex+d*sign,ey,0,.332,.123,k)
        m.column(ex+d*sign,ey,0,.124,.158,SEAL)
    hose(m,[(u+.01,y+.54,.753),(u-.51,y+.53,.719),(u-.77,y+.52,.39),(u-.77,y+.52,.081)],.044,BLACK)
    m.column(u-.77,y+.52,0,.128,.114,SEAL)
    s.patch(ex,ey,.45,.28,.76,-1.83)

def apply():
    master=D.collections['五山 · 全域共用']
    if LABEL in master.children:return dict(master.children[LABEL].items())
    col=D.collections.new(LABEL);master.children.link(col);FINISH.update(PALETTE)
    stat=Counter()
    for ob in list(D.objects):
        if ob.type!='MESH' or ob.hide_render:continue
        guest=ob.name.startswith('竹园宾馆 ∙ ') and ob.name.endswith(('屋顶机房','湖畔东翼'))
        if guest:
            o=ob
            east=o.name.endswith('湖畔东翼')
            z=6.574 if east else (4 if '湖畔' in o.name else 3)*3.257+.715
            pose=Matrix.Translation((0,0,z))
        elif ob.name.startswith('检修层 ｜ 9697101') and ob.parent and 1050<ob.parent.location.x<1490 and 266<ob.parent.location.y<610:
            o=ob.parent
            pose=ob.matrix_basis@Matrix.Translation((0,0,float(verts(ob)[:,2].min())))
        else:continue
        r=Random('26|'+o.name);s=Silt(o,pose,r);m=Fabric(col);m.part('接管26 ｜ '+o.name)
        if guest:
            if east:
                for x in (-10.11,10.11):hotel(m,s,x,-4.279,(x-3.92,-6.885))
            else:
                width=36.998 if '湖畔' in o.name else 40.937
                xx=width*.281
                end=(7.28,2.245) if '南排东' in o.name else ((8.21,-3.642) if '南排西' in o.name else (7.04,2.629))
                hotel(m,s,xx,-.772,end)
                s.patch(-width*.336,.818,2.60,2.39,.61,-4.65)
            stat['竹园屋面']+=1;stat['竹园机组']+=2 if east else 1
        else:
            n,v=dorm(m,s,ob);stat['启林北宿舍']+=1;stat['启林机组']+=n;stat['风帽']+=v
        s.install();m.flush();q=m.parts[-1];q.parent=o
        q.matrix_basis=pose@Matrix.Translation(q.location);q['依据']=NOTE
        stat['新增面']+=len(q.data.polygons)
    for k,v in stat.items():col[k]=int(v)
    print('PLUMBING26',dict(stat),flush=True)
    return dict(stat)
