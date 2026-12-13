# SPDX-License-Identifier: GPL-3.0-only
"""R24 校史馆. Uses local landmarks/references/plan-342.jpg and -343 (figs
5-26, 5-27); five4.jpg (roll ends), five6.jpg (door), five7.jpg (west).
Curtains, pane tilt, overlap, weathering are inferred, with no new text.
"""
from pathlib import Path
from math import atan2,cos,sin,tau
from random import Random
import sys,bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import glass24 as g
D=bpy.data
TAG='五号楼 · 旧窗与筒瓦'
def paint(name,colors,r,scale,grain=13,relief=.002):
    m=g.surface('馆史'+name,colors[1],r)
    m.name=TAG+' / '+name
    nt=m.node_tree;n=nt.nodes;link=nt.links.new
    b=n.get('Principled BSDF')
    def node(kind,x,y):
        v=n.new('ShaderNode'+kind);v.location=x,y;return v
    co=node('TexCoord',-1240,126)
    def noise(size,y):
        t=node('TexNoise',-943,y);t.inputs['Scale'].default_value=size;t.inputs['Detail'].default_value=4.2
        link(co.outputs['Object'],t.inputs[0])
        return t.outputs[0]
    broad=noise(scale,408);dust=noise(grain,-43)
    blend=node('Math',-647,300);blend.operation='MULTIPLY_ADD'
    link(broad,blend.inputs[0]);blend.inputs[1].default_value=.66
    small=node('Math',-658,41);small.operation='MULTIPLY';link(dust,small.inputs[0]);small.inputs[1].default_value=.34
    link(small.outputs[0],blend.inputs[2])
    ramp=node('ValToRGB',-418,480)
    link(blend.outputs[0],ramp.inputs[0])
    elements=ramp.color_ramp.elements
    a,b0=elements[0],elements[1]
    for e,c,v in zip((a,elements.new(.48),b0),colors,(.313,.503,.673)):
        e.color=tuple(((x/255+.055)/1.055)**2.4 for x in bytes.fromhex(c))+(1.,);e.position=v
    link(ramp.outputs[0],b.inputs['Base Color'])
    rr=node('MapRange',-403,-81);link(blend.outputs[0],rr.inputs[0])
    for j,v in enumerate((.35,.66,r-.11,r+.17)):rr.inputs[j+1].default_value=v
    link(rr.outputs[0],b.inputs['Roughness'])
    bump=node('Bump',-202,-430);link(dust,bump.inputs['Height'])
    bump.inputs['Distance'].default_value=relief;bump.inputs['Strength'].default_value=.29
    link(bump.outputs[0],b.inputs['Normal'])
    return m
def build(s,owner,name,material):
    me=D.meshes.new(TAG+' / '+name);me.from_pydata(s.verts,[],s.faces)
    for k in s.used:me.materials.append(material[k])
    me.polygons.foreach_set('material_index',s.slots);me.update()
    ob=D.objects.new(me.name,me);owner.users_collection[0].objects.link(ob)
    ob.parent=owner;ob['依据']='校方五号楼照片（399783）和项目建议书图 5-26、5-27。分片、帘幕、搭接和风化推定。'
    return len(me.polygons)
def windows(ob,m):
    s=g.Section('',None,None);me=ob.data;v=me.vertices
    r=Random(5171);groups=panes=0
    idx={i for i,k in enumerate(me.materials) if k.name.split(' ∙ ')[-1] in ('窗蓝','窗绿','暗格')}
    for k in idx:me.materials[k]=m['lining']
    for k,mat in enumerate(me.materials):
        if mat.name=='五山实景 ∙ 钢窗':me.materials[k]=m['steel']
    for f in me.polygons:
        if f.material_index not in idx or f.normal.z>-.99:continue
        # Section.slab has bottom face 3,2,1,0 then four sides and a cap.
        start=min(f.vertices)
        a,b,c=[v[start+i].co.copy() for i in (0,1,5)]
        width=(b-a).length;h=c.z-a.z
        assert width>1.9 and h>1.99
        center=(a+b)*.5
        q=s.local(center.x,center.y,atan2(b.y-a.y,b.x-a.x),a.z)
        # Shift sole opaque backing to just inside the original frame.
        for i in (0,1,4,5):
            p=v[start+i];p.co+=Vector((a.y-b.y,b.x-a.x,0))*(.031/width)
        groups+=1
        if h>3:
            if abs(a.y+1.786)<.015 and abs(center.x)<.1:
                # Original matte entrance, high transom, recessed dark paired leaves.
                for ff in me.polygons[f.index+6:f.index+42]:
                    if ff.material_index==6 and abs(ff.center.z-2.77)<.12 and ff.normal.z>.99:
                        # Shift the horizontal bar alone, never a stile.
                        if ff.area>.12:
                            for ii in range(min(ff.vertices)-4,min(ff.vertices)+4):v[ii].co.z+=.856
                for j in (-1,1):
                    x=j*width*.25
                    q.slab(x,-.016,width/2-.041,.038,.02,2.36,'oak')
                    for side in (-1,1):
                        q.slab(x+.514*side,-.052,.071,.057,.046,2.37,'oak')
                    for z in (.12,.63,2.263):
                        q.slab(x,-.047,1.09,.054,z,z+.077,'oak')
                    g.sheet(q,x,-.038,.954,.714,1.542,'dark')
                    g.sheet(q,x,-.046,.873,.204,.398,'steel')
                    for dx in (-.268,0,.268):q.slab(x+dx,-.056,.023,.019,.708,2.26,'oak')
                    for t in range(4):
                        xx=x+(t-1.5)*.281
                        g.sheet(q,xx,-.038,.268,2.436,.541,'clear')
                        q.slab(xx-.14,-.049,.028,.032,2.42,3.015,'oak')
                q.slab(0,-.033,width,.088,2.307,2.434,'oak')
            else:g.sheet(q,0,-.004,width,.001,h-.003,'clear')
            continue
        cols,rows=(7,6) if width>2.4 else (6,4) if width>2.30 else (4,5) if width>2.1 else (5,5)
        # Room-scale curtain coverage. Front and side groups borrow light differently.
        cover=r.choice((.0,.11,.22,.33,.58,.86,.94))
        split=r.uniform(.21,.79)
        for side,fraction in ((-1,split),(1,1-split)):
            w=width*cover*fraction
            if w<.073:continue
            x0=-width/2 if side<0 else width/2-w
            count=max(5,round(w/.048))
            q.sweep([[(x0+w*i/count,.018+.006*cos(i*1.52+z*.13),z) for i in range(count+1)]
                     for z in (.11,h-.057)],'linen' if a.z<10 else 'blind',False,False)
        key=r.choice(('dark','clear','clear'))
        for i in range(cols):
            for j in range(rows):
                x=-width/2+width*i/cols;z=h*j/rows
                dy=r.uniform(-.006,.006)
                q.polygon([(x+width*u/cols,-.002+dy*t,z+t*h/rows)
                           for u,t in ((0,0),(1,0),(1,1),(0,1))],
                          key if r.random()>.095 else 'aged')
                panes+=1
    me.update()
    return groups,panes,build(s,ob,'分片玻璃、帘与西门',m)
def roof(ob,m):
    me=ob.data;s=g.Section('',None,None);r=Random(39836)
    for i,key in ((0,'jade'),(1,'rim'),(4,'green'),(5,'olive')):
        me.materials[i]=m[key]
    count=joins=0;polys=me.polygons;v=me.vertices
    offset=len(me.materials)
    for k in ('jade','green','olive','rim'):me.materials.append(m[k])
    j=0
    while j+36<len(polys):
        f=polys[j]
        if f.material_index not in (0,4,5) or len(f.vertices)!=4:
            j+=1;continue
        a=f.vertices[0]
        if tuple(f.vertices)!=(a,a+1,a+6,a+5) or polys[j+35].vertices[0]!=a+43:
            j+=1;continue
        count+=1
        # Replace continuous identical glazed courses by intermittent repair runs.
        for step in range(9):
            if r.random()<.22:
                k=offset+r.choice((0,1,1,2,3))
                for i in range(4):polys[j+4*step+i].material_index=k
        j+=36
        p0=v[a+2].co
        if p0.y>1 or abs(p0.x)>24 or v[a+47].co.y<p0.y+.3:continue
        # Short lap edges follow all four facets of the source tile profile.
        run=r.uniform(.274,.401)
        for t in range(9):
            start=a+t*5
            ds=(v[start+7].co-v[start+2].co).length
            if ds<.07:continue
            while run<ds-.024:
                rows=[]
                for delta,dz in ((0,-.003),(.008,.013),(.035,.001)):
                    row=[]
                    for ii in range(start,start+5):
                        pt=v[ii].co.lerp(v[ii+5].co,(run+delta)/ds)
                        row.append((pt.x,pt.y,pt.z+dz))
                    rows.append(row)
                s.sweep(rows,'rim' if r.random()<.7 else 'olive',False,False)
                run+=r.uniform(.39,.466);joins+=1
            run=max(.026,run-ds)
    me.update()
    return count,joins,build(s,ob,'筒瓦搭接',m)
def apply():
    win=D.objects['校史馆 ∙ 铁艺窗与门楣']
    if TAG in win:return win[TAG]
    tile=D.objects['校史馆 ∙ 五片屋顶、歇山与吻兽']
    port=D.objects['校史馆 ∙ 石阶、廊柱与飞檐彩画']
    assert all(str(ob['OSM'])=='614119155' and ob.data.users==1 for ob in (win,tile,port))
    m={}
    for key,name,colors,rough,scale in (
        ('steel','铁窗旧漆','19211f 303634 674930',.48,2.4),
        ('oak','木门','180f0c 48271e 764f3b',.49,3.1),
        ('column','廊柱','5a1d18 933425 b8764a',.56,1.35),
        ('jade','青绿','15342e 346148 7b8356',.31,.43),
        ('green','深绿','153b32 295548 667752',.33,.43),
        ('olive','苔绿','203c36 3e6449 87915a',.35,.43),
        ('rim','瓦头','102f2b 204c3b 547451',.29,.43)):
        m[key]=paint(name,colors.split(),rough,scale)
    for key,h in (('lining','252421'),('linen','a39b89'),('blind','777f73')):
        m[key]=g.surface('校史馆 · '+key,h,.85)
    for key,tint,r,lo in (('dark',(.58,.61,.58),.067,.017),('clear',(.78,.82,.81),.041,.027),('aged',(.63,.71,.68),.092,.042)):
        m[key]=g.glass('校史馆 · '+key,tint,lo,r)
    port.data.materials[4]=m['column']
    result=windows(win,m),roof(tile,m)
    win[TAG]=str(result)
    print(TAG,result,flush=True)
    return win[TAG]
