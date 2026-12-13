# SPDX-License-Identifier: GPL-3.0-only
"""Wushan R25. Fit low service runs to the actual flat roof triangles only.
One shared object per affected building, in building-local metres.
No dependence on camera, render settings, external assets or active season.
"""
from pathlib import Path
import sys,bpy,math,random,collections
import numpy as np
P=Path(__file__).resolve().parents[1]
if str(P) not in sys.path:sys.path.insert(0,str(P))
from arena.gym import Fabric,FINISH

D=bpy.data
LABEL='五山 · 平屋面检修及排水 25'
NOTE='校内平屋面局部按结构净空及机组位置布置。检修走向、支座、补缝和积水痕迹未经实测。'
SLABS=['五山 / '+x for x in ('tin','ash','dust','tar')]
COLOURS={
 '25隔热砖':('b2ab9f',.81,0), '25素砼':('8f8a80',.82,.02),'25补缝':('615e56',.83,.04),
 '25压脚':('514f46',.75,.05),'25管皮':('a8aaa5',.46,.44),'25卡箍':('666b68',.52,.48),
 '25背阴管':('748080',.6,.24),'25检修盖':('6b7374',.59,.35),'25铝板':('bfc1b9',.49,.35)}
def _mat(src,variant):
    name='五山25 / '+src.name.split()[-1]+' / '+str(variant)
    if name in D.materials:return D.materials[name]
    m=src.copy();m.name=name
    t=m.node_tree;join=t.links.new
    bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    def node(kind,x,y,label):
        n=t.nodes.new('ShaderNode'+kind);n.label=label;n.location=(x,y);return n
    xyz=node('NewGeometry',-1580,-2200,'实际米制坐标')
    q=node('TexNoise',-1340,-2200,'旧防水层 · 大面积水迹')
    join(xyz.outputs['Position'],q.inputs['Vector'])
    q.inputs['Scale'].default_value=[.132,.18,.098,.148][variant]
    q.inputs['Detail'].default_value=5.35;q.inputs['Roughness'].default_value=.635
    ramp=node('ValToRGB',-1060,-2160,'雨蚀褪色与沉积')
    join(q.outputs['Fac'],ramp.inputs[0])
    pale=[.90,.99,.84,1.02][variant]
    for step,pt,col in [(0,.335,(.34,.33,.297)),(1,.62,(1.22,1.198,1.17))]:
        e=ramp.color_ramp.elements[step];e.position=pt;e.color=(*(c*pale for c in col),1)
    mid=ramp.color_ramp.elements.new(.457);mid.color=(.707*pale,.705*pale,.677*pale,1)
    mix=node('MixRGB',-660,-2080,'局部补漏和泥斑');mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=.85
    if bs.inputs[0].is_linked:join(bs.inputs[0].links[0].from_socket,mix.inputs[1])
    else:mix.inputs[1].default_value=bs.inputs[0].default_value
    join(ramp.outputs[0],mix.inputs[2]);join(mix.outputs[0],bs.inputs[0])
    rough=node('MapRange',-672,-2390,'积水与干燥板面')
    join(q.outputs['Fac'],rough.inputs[0])
    for i,v in enumerate((.29,.60,.41,.86),1):rough.inputs[i].default_value=v
    join(rough.outputs[0],bs.inputs['Roughness'])
    return m

def _xyz(o):
    v=np.empty(len(o.data.vertices)*3,np.float32)
    o.data.vertices.foreach_get('co',v)
    return v.reshape(-1,3).astype(float)
def _slab(o,slot,v):
    # Reconstruct both outer and internal boundaries from each exposed cap.
    mesh=o.data;ids=np.empty(len(mesh.polygons),np.int32);mesh.polygons.foreach_get('material_index',ids)
    edges={};z=None;area=0
    for j in np.flatnonzero(ids==slot):
        f=mesh.polygons[int(j)]
        if f.normal.z<.99:continue
        vs=list(f.vertices);zz=v[vs,2]
        if np.ptp(zz)>.001:return
        if z is None:z=zz[0]
        elif abs(z-zz[0])>.002:return
        area+=f.area
        for a,b in zip(vs,vs[1:]+vs[:1]):
            if (b,a) in edges:del edges[b,a]
            else:edges[a,b]=1
    if z is None or area<136 or len(edges)<3:return
    return z,area,v[np.asarray(list(edges)),:2]
def _cut(spans,lo,hi):
    r=[]
    for a,b in spans:
        if a>=hi or b<=lo:r.append((a,b));continue
        if lo>a:r.append((a,lo))
        if hi<b:r.append((hi,b))
    return r
def _lanes(edges,obstacles,rng,hotel):
    # A candidate is aligned with an exterior edge. Strip away every interval
    # crossed by ANY wall (including re-entrant corners and courtyard holes).
    # The main roofs overhang the wall by 0.38 m and have 0.245 m parapets.
    # Add a margin for the upstand on the inside as well.
    sep=.39 if hotel else .88
    out=[];low=edges[:,0];vec=edges[:,1]-low
    for j in np.argsort(-np.linalg.norm(vec,axis=1))[:22]:
        a,b=edges[j];w=np.linalg.norm(b-a)
        if w<11:break
        u=(b-a)/w;rot=np.array([[u[0],-u[1]],[u[1],u[0]]])
        # CCW cap boundary, left normal faces the slab.
        local=(edges-a)@rot
        y=sep+rng.uniform(1.33,2.8)
        crossed=(local[:,0,1]>y)!=(local[:,1,1]>y)
        s=local[crossed];x=s[:,0,0]+(y-s[:,0,1])*(s[:,1,0]-s[:,0,0])/(s[:,1,1]-s[:,0,1])
        if len(x)<2 or len(x)%2:continue
        inside=sorted(x);spans=[(max(lo,sep+.6),min(hi,w-sep-.6)) for lo,hi in zip(inside[::2],inside[1::2])]
        spans=[p for p in spans if p[1]-p[0]>7]
        for (x1,y1),(x2,y2) in local:
            if min(y1,y2)<y+sep+1.025 and max(y1,y2)>y-sep-1.025:
                spans=_cut(spans,min(x1,x2)-sep,max(x1,x2)+sep)
        for cloud,pad in obstacles:
            p=(cloud-a)@rot
            p=p[abs(p[:,1]-y)<pad+1.1,0]
            if len(p):
                for x1,x2 in sorted(set((math.floor(xi*2)*.5-pad,math.ceil(xi*2)*.5+pad) for xi in p)):
                    spans=_cut(spans,x1,x2)
                    if not spans:break
        for l,h in spans:
            if h-l<7.25:continue
            length=min(h-l,rng.uniform(15,44));l+=rng.uniform(0,h-l-length)
            p0=a+rot@np.array((l,y));p1=p0+u*length
            out.append((length,p0,p1,u))
    choose=[]
    for length,a,b,u in sorted(out,key=lambda item:-item[0]):
        # Separating-axis test on projected endpoints, including orthogonal runs.
        def overlap(c,d,v):
            for ax in (u,v,np.array((-u[1],u[0])),np.array((-v[1],v[0]))):
                if min(a@ax,b@ax)>max(c@ax,d@ax)+3.25 or min(c@ax,d@ax)>max(a@ax,b@ax)+3.25:return False
            return True
        if not any(overlap(c,d,v) for _,c,d,v in choose):choose.append((length,a,b,u))
        if len(choose)>=6:break
    return choose

def _run(m,n,style,r):
    # 940 mm clear walk. A slightly raised curb, precast pavers, lifting lids,
    # bolted steel saddles, insulated return pipes, flush service penetrations.
    box=m.box
    steps=round(n/r.uniform(.78,1.03));step=n/steps
    face=r.choice(('25素砼','25隔热砖','25隔热砖'))
    box(0,n,-.903,.048,-.003,.049,'25补缝')
    for k in range(steps):
        x=k*step;ink=face if r.random()>.095 else '25素砼'
        box(x+.014,x+step-.014,-.882,.028,.048,.106,ink)
    if style==0:
        for x in (n*.2,n*.78):
            box(x-.33,x+.33,.16,.848,-.002,.105,'25压脚')
            box(x-.26,x+.26,.224,.782,.104,.155,'25检修盖')
            for i in [-1,1]:box(x+i*.17-.027,x+i*.17+.027,.419,.59,.155,.188,'25管皮')
        return
    count=max(2,round((n-1.24)/2.79))
    for x in np.linspace(.62,n-.62,count+1):
        box(x-.14,x+.14,.197,.929,-.003,.197,'25素砼')
        box(x-.107,x+.107,.204,.91,.197,.24,'25压脚')
    if style==1:
        box(.34,n-.34,.322,.82,.24,.481,'25卡箍')
        for x in [.34,n-.61]:box(x,x+.27,.323,.819,.0,.245,'25卡箍')
        steps=math.ceil((n-.68)/1.77);span=(n-.68)/steps
        for j in range(steps):box(.34+j*span,.33+(j+1)*span,.305,.832,.481,.519,'25铝板')
        return
    for y,ink in [(.397,'25管皮'),(.708,'25背阴管')]:
        m.rod((.24,y,.339),(n-.24,y,.339),.099,ink)
        for x in (.24,n-.24):
            m.column(x,y,-.002,.339,.099,ink,8)
            m.column(x,y,0,.11,.142,'25压脚',8)
        for x in np.linspace(.62,n-.62,count+1):
            m.rod((x-.054,y,.339),(x+.054,y,.339),.117,'25卡箍',8)

def apply():
    master=D.collections['五山 · 全域共用']
    if LABEL in master.children:return dict(master.children[LABEL].items())
    col=D.collections.new(LABEL);master.children.link(col)
    FINISH.update(COLOURS)
    stats=collections.Counter();children=collections.defaultdict(list)
    for obj in D.objects:
        if obj.parent and obj.type=='MESH' and obj.name.startswith('检修层'):children[obj.parent].append(obj)
    for o in list(D.objects):
        if o.type!='MESH' or o.hide_render or o.data.users!=1:continue
        hotel=o.name.startswith('竹园宾馆 ∙ ') and o.name.endswith('屋顶机房')
        if not hotel:
            if not o.get('地理编码') or int(o.get('地上层数',0))<2:continue
            if not any(c.name.startswith(('宿舍 · ','教学 · ','餐饮 · ','配套 · ')) for c in o.users_collection):continue
            if o.name.startswith(('图书馆','第四教学','丁颖故居','原国立','原男生','原女生','行政楼','红满堂','旧址','原华南')):continue
        slots=[i for i,mat in enumerate(o.data.materials) if mat and mat.name in (['五山实景 ∙ 屋面'] if hotel else SLABS)]
        if len(slots)!=1:continue
        slot=slots[0];v=_xyz(o);slab=_slab(o,slot,v)
        if slab is None:continue
        z,area,edges=slab
        r=random.Random('25|'+str(o.get('地理编码',o.name)))
        o.data.materials[slot]=_mat(o.data.materials[slot],r.randrange(4));stats['风化楼栋']+=1
        if hotel:stats['竹园翼楼']+=1
        if area<245 or area<640 and not hotel and not children[o] and r.random()<.52:continue
        obstacles=[(v[v[:,2]>z+1.61,:2],3.33),(v[(v[:,2]>z+.57)&(v[:,2]<=z+1.61),:2],2.05 if hotel else 1.35)]
        for child in children[o]:
            q=_xyz(child)
            p=(q@np.array(child.matrix_basis)[:3,:3].T+np.array(child.matrix_basis)[:3,3])
            obstacles.append((p[p[:,2]>z+.042,:2],.9))
        spans=_lanes(edges,obstacles,r,hotel)
        limit=1 if hotel else min(6,1+int(area/r.uniform(680,1250)))
        if not spans:continue
        m=Fabric(col);m.part('屋面25 ｜ '+o.name)
        for n,a,b,u in spans[:limit]:
            k=len(m.v);style=r.choice((0,1,1,2,2) if not hotel else (1,2))
            _run(m,n,style,r)
            m.v[k:]=[(float(a[0]+x*u[0]-y*u[1]),float(a[1]+x*u[1]+y*u[0]),z+h) for x,y,h in m.v[k:]]
            stats['检修道分段']+=1;stats['检修道总长_dm']+=int(round(n*10))
            stats[['检修井段','线槽段','管架段'][style]]+=1
        m.flush();obj=m.parts[-1];obj.parent=o
        obj['依据']=NOTE;obj['检修道段数']=min(limit,len(spans));obj['母体']=o.name
        stats['增设检修道楼栋']+=1;stats['附加面']+=len(obj.data.polygons)
        if o.get('地理编码')=='957193796':stats['教五检修段']=obj['检修道段数']
    for k,n in stats.items():col[k]=int(n)
    col['依据']=NOTE
    print('ROOF25',dict(stats),flush=True)
    return dict(stats)
