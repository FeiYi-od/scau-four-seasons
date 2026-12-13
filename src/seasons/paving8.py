# SPDX-License-Identifier: GPL-3.0-only
"""Ground study for the Wushan forecourt and Paifang. Use after wear.apply.
Transverse stone bands follow the south-facing administrative photo. Stone modules,
debris, flower pruning and additional visitors are illustrative, not surveyed.
"""
from places import A,G,section,add,D,Batch,random,tau,V,basic,foliage,cos,sin,np
from wear import Layer, plaza

def granite(name,base):
    m=basic(name,base,.61)
    s=Layer(m)
    plaza(s)
    # Each disconnected, bevelled slab has its own mineral tint and polish.
    seed=s.geo['Random Per Island']
    tint=s.ramp(seed,[(0,(.72,.77,.8)),(.15,(.89,.91,.935)),(.67,(1.05,1.02,1.0)),(1.,(1.22,1.18,1.16))],3,'块料色差')
    s.coat(tint,1.,10,'分片')
    spots=s.noise(4.76,4.2,3,'雨水干斑')
    grit=s.noise(148,2.3,3,'石英与黑云母')
    patch=s.ramp(spots,[(.24,'a49383'),(.39,'e2ded6'),(.55,'f5f3ee'),(.72,(1.07,1.08,1.09))],4,'浅水斑')
    s.coat(patch,.69,11,'石面旧渍')
    speck=s.ramp(grit,[(.22,'372f27'),(.402,'c0bab3'),(.55,(1.11,1.12,1.12)),(.77,(1.64,1.65,1.58))],4,'斑晶')
    s.coat(speck,.82,12,'火烧面')
    s.link(s.calc('MULTIPLY_ADD',6,seed,.106,s.remap(spots,.27,.69,.44,.689,5)),s.b.inputs['Roughness'])
    s.grit(grit,.38,.0016,7)
    s.finish()
    return m

def slabs(g,r):
    fg=D.objects['前庭 · 弧形车道与旗台']
    # Retain supporting concrete at 37.5 mm. Replace overlapping R3 seam meshes.
    for nm in ('广场 · 石材拼缝','广场 · 横向分色石条','铺地 · 杂色矿物与斑点'):
        o=D.objects.get(nm)
        if o:o.hide_render=o.hide_viewport=True
    old={v for p in fg.data.polygons if p.material_index==2 for v in p.vertices}
    for v in old:fg.data.vertices[v].co.z-=.023
    fg.data.materials.append(basic('铺地 · 嵌缝砂浆','675f55',.92))
    for p in fg.data.polygons:
        if p.material_index==0 and p.center.z>.03:p.material_index=len(fg.data.materials)-1
    # Old transverse garden footpath at -74 m shared a plane with the two
    # narrow 1.78 m paths. Give its crossing an independent 2.5 mm crown.
    for p in fg.data.polygons:
        if (p.material_index==0 and abs(p.center.y+74)<.01
                and abs(abs(p.center.x)-37)<.01 and p.center.z>.022):
            for k in p.vertices: fg.data.vertices[k].co.z+=.0025
    fg.data.update()
    tile=Batch()
    # Two bands span the width in seven dark courses each. Align short joints to
    # the alternating strips instead of crossing the stone with simulated lines.
    xx=[-11.35,-10.53,-10.37,-10.07,-9.91,-9.61,-9.45]+[i*.675 for i in range(-13,14)]+[9.45,9.61,9.91,10.07,10.37,10.53,11.38]
    rows=[]
    def span(top,bot,N):
        for j in range(N):rows.append((top+(bot-top)*j/N,top+(bot-top)*(j+1)/N,False))
    span(-19,-44,48)
    for y,low,nn in [(-44,-60,23),(-60,-101,69)]:
        for i in range(7):
            top=y-i*.594
            rows.append((top,top-.208,True))
            rows.append((top-.208,top-.594,False))
        span(y-7*.594,low,nn)
    for yn,ys,band in rows:
        for xl,xr in zip(xx,xx[1:]):
            gap=r.uniform(.0017,.0031);ch=r.uniform(.0012,.0025)
            z=.04145+r.uniform(-.00052,.00052)
            x0,x1,y0,y1=xl+gap,xr-gap,ys+gap,yn-gap
            mi=1 if band or xr-xl<.19 else 0
            i=len(tile.v)
            tile.grid([[(x0+k,y0+k,h),(x1-k,y0+k,h),(x1-k,y1-k,h),(x0+k,y1-k,h)]
                       for k,h in ((0,.0372),(0,z-.0015),(ch,z))],mi,True)
            tile.f.append(tuple(range(i+8,i+12)));tile.mi.append(mi)
    m=tile.finish('南广场 · 分块铺石',[granite('灰白花岗岩 · 火烧','b5afa6'),granite('横带 · 深色花岗岩','706d69')])
    o=add('南广场 · 倒角块石',m,g,A)
    o['依据']='南向航拍可见旗杆前后宽横带。条数、材质及石材规格估算。'
    for o in D.collections['排水与局部磨损'].objects:
        if o.name.startswith('雨水口 · 盖板'):o.location.z=.04065
        if o.name.startswith('铺面 · 细裂与砂石'):o.location.z=.04088

def leaf_drift(g,r):
    palette=[foliage('行道树 · 枯叶'+str(i),col,.1) for i,col in enumerate(('856234','936f39','b48b4d','6e662f','9c8332','4a3520','6d722c'))]
    def curl(t,x,y,z):
        a=r.uniform(0,tau)
        l=r.uniform(.047,.147)
        e=V((cos(a),sin(a),0))*l
        w=V((-sin(a),cos(a),0))*l*r.uniform(.12,.265)
        h=V((0,0,l*r.uniform(.05,.205)))
        p=V((x,y,z))
        j=r.randrange(len(palette))
        b=p+e*.48;u=b+w+h*.34;v=b-w+h*.76
        t.face([p+h*.2,v,b],j);t.face([p+h*.2,b,u],j)
        t.face([b,v,p+e+h],j);t.face([b,p+e+h,u],j)
    for gate in [False,True]:
        t=Batch()
        for s in (-1,1):
            for _ in range(21 if gate else 47):
                y=r.uniform(-12,22) if gate else r.uniform(-97,-36)
                x0=14.43 if gate else 11.31
                for j in range(r.randint(3,21)):
                    x=s*(x0-min(2.8,r.expovariate(3.4)))
                    curl(t,x,y+r.gauss(0,.38),.0467 if gate else .04225)
        if gate:
            for ob in D.collections['15　牌坊︱花钵与路障球'].objects:
                if ob.name.startswith(('圆形路障','翻沿花钵')):
                    p=ob.location-G
                    for j in range(r.randrange(2,11)):
                        a=r.uniform(-2.1,2.7);d=r.uniform(.32,.71)
                        curl(t,p.x+d*cos(a),p.y+d*sin(a),.0468)
        add('路边风积 · 卷叶',t.finish('单叶脊线',palette),g,G if gate else A)

def entrance(r):
    ob=D.objects['校门前路 · 环岛与导流线']
    for slot in (0,1,2):
        mat=ob.data.materials[slot].copy();ob.data.materials[slot]=mat
        mat.name='粤汉路 · '+mat.name
        s=Layer(mat)
        coarse=s.noise((1.18,.33,.14),3.6,2,'路面铺压')
        fine=s.noise(74,2.6,2,'粒料')
        if not slot:
            track=s.ramp(coarse,[(.2,(.49,.46,.43)),(.42,(.88,.87,.86)),(.7,(1.37,1.39,1.45))],3,'通行色差')
            s.coat(track,.72,5,'车辙明暗')
            s.link(s.remap(coarse,.26,.73,.49,.88,3),s.b.inputs['Roughness'])
        else:
            f=s.calc('MULTIPLY_ADD',3,fine,.74,s.calc('MULTIPLY',2,coarse,.26))
            s.coat('3b3934',s.remap(f,.519,.64,.025,.89,4,'标线磨耗'),5,'骨料露底',mode='MIX')
            s.grit(fine,.48,.002,4)
        s.finish()
    # Vary pruning, leaf direction, floral density and patina per planting.
    for o in D.collections['15　牌坊︱花钵与路障球'].objects:
        if o.name.startswith('红花与灌木'):
            angle=r.uniform(0,tau);sx=r.uniform(.88,1.06);sy=r.uniform(.86,1.04);h=r.uniform(.68,1.41)
            o.rotation_euler.z=angle
            q=np.empty((len(o.data.vertices),3),dtype=np.float32)
            o.data.vertices.foreach_get('co',q.ravel())
            x,y,z=q.T
            f=.055*np.sin(9*x+angle)+.045*np.cos(14*y+angle)+.026*np.sin(22*x+18*y)
            z[:]=.406+(z-.406)*h+f*np.clip((z-.417)*7,0,1)
            x*=sx;y*=sy
            o.data.vertices.foreach_set('co',q.ravel());o.data.update()
        elif o.name.startswith('圆形路障'):
            o.rotation_euler.z=r.uniform(0,tau)
            o.location.y+=r.uniform(-.049,.062)
            o.location.x+=r.uniform(-.038,.038)
            o.location.z-=.0017
    ma=D.objects['圆形路障'].data.materials[0]
    s=Layer(ma)
    f=s.node('ObjectInfo',0,'石材批次').outputs['Random']
    s.coat(s.ramp(f,[(.08,(.55,.51,.46)),(.92,(1.35,1.32,1.29))],1),.87,2,'石球色差')
    s.finish()

def visitors(r):
    group=D.collections.get('13　行人 · 可关闭')
    if not group:return
    lib=list({o.data.name:o.data for o in group.objects if o.name.startswith('访客')}.values())
    if not lib:return
    for i,(x,y,ang) in enumerate([(-6.61,-48.4,1.79),(-6.18,-49.18,2.49),(-5.40,-48.44,-1.43),
            (-2.72,-52.39,2.31),(5.3,-59.79,-.67),(6.08,-60.25,.45),(-8.12,-61.46,.43),
            (-7.54,-61.37,-.04),(8.85,-46.08,2.0),(-4.12,-66.03,-.82),(1.63,-41.84,2.16)]):
        o=add('访客 · 广场',lib[(i+6)%len(lib)],group,A+V((x,y,.042)),ang,r.uniform(.91,1.015))
        o.display_type='BOUNDS'

def apply(common):
    r=random.Random(88641)
    g=section('19　铺面与乔木落叶',common)
    slabs(g,r)
    leaf_drift(g,r)
    entrance(r)
    visitors(r)
