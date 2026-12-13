# SPDX-License-Identifier: GPL-3.0-only
"""Three Building 4 hall shells and the experimental centre south windows.
Inferred fittings, no survey of the interiors. All geometry stays behind the
existing glazing. No changes to shared shaders, frames or wall topology.
"""
import bpy
from math import pi,tau,cos,sin,hypot,atan2
from random import Random
import clocktower as ct

D=bpy.data
TITLE='教四庭院 ∙ 窗内与灯槽'
NOTE='据现有玻璃、腰线、楼板及洞口几何布置，帘、灯具与内装修推定。'
FIX={'米灰帘':('c4bb9f',.89,0),'青灰帘':('879991',.86,0),
     '亚麻纱':('ddd8c6',.85,0),'帘轨':('868682',.4,.3),
     '内墙砂':('b9ab95',.82,0),'木格扇':('856248',.61,.04),
     '内墙背衬':('485256',.75,0),'灯槽压条':('737774',.54,.32),
     '磨砂灯罩':('f7efdb',.45,.0),'熄灯面':('ccc9bf',.62,.03),
     '吸声条':('554b3f',.88,0),'厅门':('655548',.72,0)}
def glazing(shallow):
    # Thin, single-face model. Angle-dependent reflection without beam offset.
    key='教四 ∙ '+('实验中心隔热片' if shallow else '圆厅夹层片')
    if key in D.materials:return D.materials[key]
    mat=D.materials.new(key);mat.use_nodes=True
    mat.diffuse_color=(.11,.18,.19,.57)
    tree=mat.node_tree;n=tree.nodes;L=tree.links.new
    spec=n.get('Principled BSDF')
    spec.inputs['Base Color'].default_value=(.066,.114,.139,1)
    spec.inputs['Metallic'].default_value=.49
    spec.inputs['Roughness'].default_value=.096
    spec.inputs['Coat Weight'].default_value=.37
    spec.inputs['Coat Roughness'].default_value=.067
    def node(kind,x,y):
        b=n.new('ShaderNode'+kind);b.location=(x,y);return b
    trans=node('BsdfTransparent',0,210)
    trans.inputs[0].default_value=(.81,.921,.934,1)
    f=node('Fresnel',-410,475);f.inputs['IOR'].default_value=1.49
    fac=node('MapRange',-143,515)
    fac.inputs[3].default_value=.44 if shallow else .278;fac.inputs[4].default_value=.997
    L(f.outputs[0],fac.inputs[0])
    mix=node('MixShader',393,218)
    L(fac.outputs[0],mix.inputs[0]);L(trans.outputs[0],mix.inputs[1]);L(spec.outputs[0],mix.inputs[2])
    out=n.get('Material Output');out.location=(633,218);L(mix.outputs[0],out.inputs[0])
    return mat

def folds(p,x1,x2,y,depth,z0,z1,key,seed):
    """Open textile with flared hem and nonuniform pleating."""
    n=max(8,round((x2-x1)/(.033 if depth<.025 else .054)))
    rings=[]
    for t in [0,.018,.47,.98,1]:
        row=[]
        for i in range(n+1):
            u=i/n
            a=i*1.42+seed+.26*sin(9*u+seed)+.16*t
            x=x1+(x2-x1)*u
            z=z0+(z1-z0)*t+.017*(1-t)*sin(a*.53)
            row.append((x,y+depth*(1-.17*t)*cos(a),z))
        rings.append(row)
    p.sweep(rings,key,loop=False,lids=False)

def hall(col,index,data):
    tag='西中东'[index]+'圆厅'
    wall=D.objects.get('教四 ∙ '+tag+' ∙ 玻璃幕墙')
    if not wall:return
    slot=next((s for s in wall.material_slots if s.material and s.material.name=='五山实景 ∙ 窗蓝'),None)
    if not slot:return
    x,y,r,s,h=data
    base=(2.061,2.746,3.616)[index]
    # Guard geometry identity. The first two complete 72-point rings are
    # clocktower.room's single glazing shell, at offset -3.25 m.
    pts=wall.data.vertices
    if len(pts)<144:return
    def xy(j,d):
        t=tau*j/72
        return ((r-3.25-d)*cos(t),(s-3.25-d)*sin(t))
    for j in range(144):
        u,v=xy(j,0);a,b,c=pts[j].co
        if hypot(u-a,v-b)>.003 or abs(c-(base if j<72 else h-.636))>.003:return
    rng=Random(7461+index)
    # Closed caps of the original spandrel rings bound two clear zones.
    for level,(lo,hi) in enumerate(((base+.385,base+2.93),(base+3.381,h-1.161))):
        m=ct.part(col)
        for j in range(72):
            def local(d):
                a,b=xy(j,d);u,v=xy(j+1,d)
                return m.local(.5*(a+u),.5*(b+v),atan2(v-b,u-a)),hypot(v-b,u-a)
            # Positive local Y faces the centre. Partitions and the ceiling
            # are separate from the folded curtains; glazing remains outside.
            p,w=local(3.32)
            p.slab(0,0,w+.022,.095,lo,hi,'内墙砂' if j%9<6 else '木格扇')
            p.slab(0,-.064,w+.012,.042,lo,lo+.153,'吸声条')
            if j%9 in (6,7,8):
                for k in range(6):
                    p.slab((k-2.5)*w/6,-.056,.034,.032,lo+.16,hi-.12,'吸声条')
            if j%9 in (2,3):
                p.slab(0,-.07,w,.052,lo,lo+2.13,'厅门')
                p.slab(0,-.102,w*.64,.019,lo+1.15,lo+1.89,'内墙背衬')
                p.slab(w*(.35 if j%9==2 else -.35),-.124,.029,.05,lo+.86,lo+1.14,'帘轨')
            if j%3==1:
                q,l=local(1.55)
                q.slab(0,0,1.24,.196,hi-.085,hi,'灯槽压条')
                q.slab(0,0,1.171,.158,hi-.115,hi-.084,
                       '磨砂灯罩' if (j//6+level+index)%4 else '熄灯面')
            if j<4 or 11<=j<15 or 29<=j<34 or 50<=j<55:continue
            q,l=local(.252)
            q.slab(0,0,l+.007,.074,hi-.077,hi,'帘轨')
            # Side-drawn sets of three panes leave some completely open.
            f=(j+level*2+index)%4
            if f==1 or (j in (10,15) and level==0):continue
            width=l*(rng.uniform(.68,.972) if f==3 else rng.uniform(.13,.37))
            left=-l*.49 if f!=0 else l*.49-width
            fabric=('亚麻纱','米灰帘','青灰帘')[(j//12+index+level)%3]
            folds(q,left,left+width,0,.061,lo+.076,hi-.044,fabric,rng.random()*tau)
        ob=ct.commit(m,'窗内 ∙ '+tag+' ∙ '+('下层','上层')[level],0,0,0,NOTE)
        ob.parent=wall
    slot.link='OBJECT';slot.material=glazing(False)
    return 1

def south(col):
    # Only the south elevation of 205381523 is in W61. The existing opaque
    # backing stands 64 mm from its glazing. Fit the liner and fabric within it.
    obj=next((o for o in D.objects if o.type=='MESH' and str(o.get('地理编码'))=='205381523'),None)
    if not obj or obj.data.users!=1:return 0
    mesh=obj.data;slots={i for i,m in enumerate(mesh.materials) if m and
        m.name in ('五山 / glassA','五山 / glassB','五山 / glassC','五山 / curtain','五山 / shade')}
    if not slots:return 0
    m=ct.part(col);rng=Random(205381523)
    polys=mesh.polygons;v=mesh.vertices
    window=[]
    def south_dist(a):
        u,y,_=a+obj.location
        return (-547.061+(u-627.538)*1.052/176.947)-y
    for j,p in enumerate(polys):
        if p.material_index not in slots or len(p.vertices)!=3 or j+1>=len(polys):continue
        a,b,c=(v[i].co for i in p.vertices)
        if abs(c.z-a.z-3.83*.596)>.0004 or abs(a.z-b.z)>.0002 or b.x-a.x<2.9:continue
        if abs(south_dist(a)-.064)>.002 or abs(south_dist(b)-.064)>.002:continue
        q=polys[j+1]
        if q.material_index!=p.material_index or len(q.vertices)!=3 or set(q.vertices)&set(p.vertices)!={p.vertices[0],p.vertices[2]}:continue
        k=m.local(.5*(a.x+b.x),.5*(a.y+b.y),atan2(b.y-a.y,b.x-a.x))
        w=(b-a).length-.096;lo=a.z+.04;hi=c.z-.04
        k.slab(0,.056,w,.009,lo,hi,'内墙背衬')
        k.slab(0,.029,w,.028,hi-.03,hi,'帘轨')
        curtain=rng.choice(('亚麻纱','米灰帘','青灰帘'))
        coverage=rng.choice((.078,.16,.32,.61,.9))
        split=rng.uniform(.12,.88)
        for side,frac in ((-1,split),(1,1-split)):
            width=w*frac*coverage
            if width<.11:continue
            left=-w*.5 if side<0 else w*.5-width
            folds(k,left,left+width,.028,.014,lo+.061,hi-.018,curtain,rng.random()*tau)
        window.extend([j,j+1])
    if window:
        ob=ct.commit(m,'窗内 ∙ 实验中心南翼浅褶帘与衬层',0,0,0,NOTE);ob.parent=obj
        idx=len(mesh.materials);mesh.materials.append(glazing(True))
        for j in window:polys[j].material_index=idx
        mesh.update()
    return len(window)//2

def build(parent_collection):
    if TITLE in parent_collection.children:return parent_collection.children[TITLE]
    ct.lm.LOOK.update(FIX)
    lamp=ct.lm.shader('磨砂灯罩').node_tree.nodes.get('Principled BSDF')
    lamp.inputs['Emission Color'].default_value=(1.,.855,.668,1)
    lamp.inputs['Emission Strength'].default_value=3.15
    col=D.collections.new(TITLE);parent_collection.children.link(col);col['依据']=NOTE
    col['圆厅']=sum(hall(col,i,d) or 0 for i,d in enumerate(ct.HALLS.values()))
    col['南翼窗数']=south(col)
    print('Window fit-out',dict(col.items()),flush=True)
    return col
