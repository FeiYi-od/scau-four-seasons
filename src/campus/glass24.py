# SPDX-License-Identifier: GPL-3.0-only
"""R24 inferred window fit-outs. Run apply() on R23, without saving.
All additions follow facade coordinates. Existing lights / cameras untouched.
"""
from math import cos,sin,tau,hypot,atan2
from pathlib import Path
from random import Random
import bpy,bmesh,sys
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent/'landmarks'))
from landmarks import Section
from arena import gym
D=bpy.data
TAG='五山 · 首层与窗内 R24'
C='窗内24 / '
def surface(name,hexval,r=.65,br=0):
    mat=D.materials.new(C+name)
    mat.use_nodes=True
    color=tuple(((v/255.+.055)/1.055)**2.4 for v in bytes.fromhex(hexval))+(1.,)
    mat.diffuse_color=color
    b=mat.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=color
    b.inputs['Roughness'].default_value=r
    if br:
        # Low radiance of the diffuser. The same surface is visible in reflections.
        b.inputs['Emission Strength'].default_value=br if name=='乳罩' else 0.
        b.inputs['Emission Color'].default_value=color
        mat.cycles.emission_sampling='NONE'
    return mat
def glass(name,tint,lo,r):
    mat=surface(name,'A9C4C2',r)
    t=mat.node_tree;link=t.links.new
    def node(kind,x,y):
        n=t.nodes.new('ShaderNode'+kind);n.location=(x,y);return n
    spec=t.nodes.get('Principled BSDF')
    spec.inputs['Metallic'].default_value=1.
    spec.inputs['Base Color'].default_value=(.87,.94,.95,1.)
    n=node('TexNoise',-1010,-160);n.inputs['Scale'].default_value=.64;n.inputs['Detail'].default_value=2.
    link(node('NewGeometry',-1220,-150).outputs['Position'],n.inputs[0])
    bp=node('Bump',-640,-100);bp.inputs['Distance'].default_value=.006;bp.inputs['Strength'].default_value=.4
    link(n.outputs[0],bp.inputs['Height']);link(bp.outputs[0],spec.inputs['Normal'])
    fr=node('Fresnel',-345,520);fr.inputs[0].default_value=1.51
    link(bp.outputs[0],fr.inputs['Normal'])
    a=node('MapRange',-93,520);a.inputs[3].default_value=lo;a.inputs[4].default_value=1.
    link(fr.outputs[0],a.inputs[0])
    tr=node('BsdfTransparent',-48,238);tr.inputs[0].default_value=(*tint,1.)
    mx=node('MixShader',361,225)
    for k,nd in enumerate([a,tr,spec]):link(nd.outputs[0],mx.inputs[k])
    out=t.nodes.get('Material Output');out.location=(585,214)
    link(mx.outputs[0],out.inputs[0])
    return mat
def mesh(s,owner,label):
    me=D.meshes.new(C+label);me.from_pydata(s.verts,[],s.faces)
    for n in s.used:me.materials.append(D.materials.get(C+n) or D.materials['五山实景 ∙ '+n])
    me.polygons.foreach_set('material_index',s.slots);me.update()
    ob=D.objects.new(me.name,me);s.collection.objects.link(ob);ob.parent=owner
    ob['依据']='依幕墙与窗框推定内廊、陈设、遮光及风机细节，非实测。'
    return len(me.polygons)
def sheet(p,x,y,w,z,h,key):
    p.polygon([(x+u*w,y,z+v*h) for u,v in ((-.5,0),(.5,0),(.5,1),(-.5,1))],key)
def sport(col,ob,plan,dep):
    me=ob.data
    # Pull only the solid core back. The existing ground-level skin is 20 mm outside it.
    old=gym.inset(plan,1.6);new=gym.inset(plan,1.6+dep)
    count=len(old)
    for j in range(count*2):
        v=me.vertices[j];a,b=old[j%count]
        assert hypot(v.co.x+ob.location.x-a,v.co.y+ob.location.y-b)<.004
        x,y=new[j%count];v.co.x=x-ob.location.x;v.co.y=y-ob.location.y
    s=Section('',None,col);s=s.local(-ob.location.x,-ob.location.y,dz=-ob.location.z)
    r=Random(ob.name)
    ids=[i for i,m in enumerate(me.materials) if '灰玻' in m.name]
    start=len(me.materials)
    for name in ('中空','清片','隔热'):me.materials.append(D.materials[C+name])
    panes=0
    for f in me.polygons:
        if f.material_index in ids:
            if panes==0 or r.random()<.22:state=r.choice((0,0,1,2))
            f.material_index=start+state;panes+=1
    me.update()
    for edge,((a,b),(x,y)) in enumerate(gym.loop(old)):
        length=hypot(x-a,y-b);p=s.local(a,b,atan2(y-b,x-a))
        if length<2:continue
        n=round(length/1.51);w=length/n
        p.slab(length*.5,dep*.5,length,dep+.025,.045,.105,'地砖')
        # Structural bands and continuous interior corridor behind glazing.
        p.slab(length*.5,dep*.5,length,dep+.02,2.87,3.08,'顶板')
        for j in range(1,n-1):
            u=(j+.5)*w
            if j%6==1:
                p.slab(u,dep*.48,.29,.35,.1,5.6,'柱面')
                p.slab(u,dep*.48,.308,.37,.1,.29,'铝')
            if j%3==2:
                p.slab(u,dep*.58,1.28,.195,2.762,2.87,'铝')
                p.slab(u,dep*.58,1.18,.142,2.741,2.763,'乳罩' if r.random()<.74 else '顶板')
            if j%9 in (3,4,5):
                p.slab(u,dep*.84,w,.14,.11,2.87,'内衬')
                sheet(p,u,dep*.84-.077,w-.074,.36,1.74,'蓝灰')
                for z in (.77,1.21,1.66,2.09):p.slab(u,dep*.84-.085,w,.023,z,z+.02,'铝')
            elif j%9 in (1,2):
                sheet(p,u,dep*.87,w-.04,.115,2.32,'木')
                sheet(p,u,dep*.87-.011,w*.68,.89,1.37,'借光')
                p.slab(u+w*.42,dep*.87-.062,.045,.071,.91,1.47,'铝')
            if j%10 in (1,2,3,4,5):
                sheet(p,u,.042,w-.038,1.01,.086,'磨砂')
                sheet(p,u,.042,w-.038,1.119,.02,'磨砂')
            if j%12 in (5,6,7):
                sheet(p,u,.18,w-.026,3.47,1.87,'帘布')
            if j in (4,5,18,19,28,29) and length>26:
                p.slab(u+w*.38,-.108,.038,.04,.87,1.6,'铝')
                if j in (4,18):
                    sheet(p,u,.028,.44,1.44,.59,'公告')
                    sheet(p,u,.026,.41,1.905,.092,'蓝灰')
    return panes,mesh(s,ob,ob.name.split(' / ')[0]+' · 内廊')
def fan(p,x,k,r):
    z=7.398
    p.slab(x,-.191,.558,.116,z-.274,z+.274,'机壳' if k%4 else '铝')
    if k in (4,6,16,19,33,37,44):
        for v in range(7):p.slab(x,-.258,.492,.067,z-.22+v*.071,z-.179+v*.071,'内衬')
        return
    R=r.uniform(.189,.228);a=r.random()*tau
    p.wire((x,-.246,z),(x,-.264,z),R,'机芯',20)
    for i in range(4 if k%3 else 5):
        t=a+i*tau/(4 if k%3 else 5)
        p.polygon([(x+R*d*cos(t+f),-.283,z+R*d*sin(t+f)) for f,d in ((0,.21),(-.12,.79),(.07,.95),(.51,.89),(.32,.25))],'铝' if k%5 else '机壳')
    p.wire((x,-.261,z),(x,-.302,z),.047,'内衬',10)
    if k%4==1:
        for i in range(-3,4):
            h=(R*R-(i*.052)**2)**.5
            p.wire((x-h,-.31,z+.052*i),(x+h,-.31,z+.052*i),.008,'灰钢',4)
def dining(col):
    stem='启林北 ∙ 稻香园 ∙ '
    hall=D.objects[stem+'弧面饭堂'];ob=D.objects[stem+'白砖蓝窗和风机']
    # 16 original body prisms. Recess front of each, keeping roof and plinth.
    for i in range(16):
        for j in (8,9,12,13):
            v=hall.data.vertices[24*i+j];assert v.co.y<-14 and .417<v.co.z<9.22
            v.co.y+=5.6
    hall.data.update()
    me=ob.data;bm=bmesh.new();bm.from_mesh(me)
    drop=[]
    for f in bm.faces:
        x,y,z=f.calc_center_median()
        if y>-13.9 or x<-21.5 or x>27.54:continue
        k=me.materials[f.material_index].name.split(' ∙ ')[-1]
        if (k=="蓝釉窗" and not (x<-19.9 and -18.9<y<-18.65)) or (7<z<7.85 and k in ('灰钢','暗格','合金')):drop.append(f)
    assert len(drop)==2700,len(drop)
    bmesh.ops.delete(bm,geom=drop,context='FACES')
    bm.to_mesh(me);bm.free();me.update()
    r=Random(567)
    s=Section('',None,col)
    def edge(u):return -19.212+6.09*u*u-1.58*u
    fans=0
    for i in range(16):
        y=edge(i/16);yy=edge((i+1)/16)
        w=hypot(48.95/16,yy-y)
        p=s.local(-21.31+(i+.5)*48.95/16,(y+yy)/2,atan2(yy-y,48.95/16))
        entry=i in (4,5,6)
        for z,t in ((.419,.444 if entry else .538),(4.136 if entry else 3.974,4.984),(7.774,9.211)):
            p.slab(0,.09,w+.012,.18,z,t,'象牙面砖')
        for z in (4.29,8.01):p.slab(0,2.90,w+.018,5.74,z,z+.21,'顶板')
        for level in (0,1):
            door=not level and entry
            lo,hi=(4.984,7.774) if level else (.444,4.136) if door else (.538,3.974)
            width=w-.053 if door else .643 if level else .663
            last=-w*.5-.004
            for j,x in enumerate((0,) if door else (-1.032,0,1.032)):
                left=x-width/2
                p.slab((last+left)/2,.085,left-last,.17,lo,hi,'象牙面砖')
                last=x+width*.5
                sheet(p,x,-.123,width,lo,hi-lo,'清片' if door else '水青' if level else '中空')
                k=i*3+j
                if level and (i<8 or i>11) and k not in (1,8,9,15,21,40,45):
                    fan(p,x,k,r);fans+=1
                if level and k in (2,3,10,11,12,20,26,27,34,35,39,40,41):
                    sheet(p,x,.086,width-.055,r.uniform(5.22,6.32),.71,'帘布')
                if door:
                    for z in (1.43,1.53):sheet(p,x,-.125,width-.05,z,.034,'磨砂')
                    if i in (4,6):
                        sheet(p,x-.7,-.13,.396,1.72,.485,'公告')
                        sheet(p,x-.7,-.132,.365,2.095,.096,'朱红')
                        for q in range(5):sheet(p,x-.724,-.132,.266,1.77+.06*q,.018,'内衬')
            p.slab((last+w*.5+.004)/2,.085,w*.5+.004-last,.17,lo,hi,'象牙面砖')
            z=.421 if not level else 4.5
            q=p.local(dz=z)
            if i%3==1:q.slab(-1.23,2.21,.375,.39,0,3.59,'柱面')
            if i%5 not in (0,4):
                q.slab(.085,4.93,w-.008,.16,.06,2.88,'木' if level else '内衬')
                sheet(q,0,4.84,w-.15,1.16,1.094,'借光' if i%5==2 else '蓝灰')
            if i not in (4,5,6) or level:
                q.slab(.12,1.49,1.68,.81,.69,.756,'公告')
                for u in (-.53,.77):
                    q.slab(u,1.49,.106,.69,.003,.69,'铝')
                    for v in (.79,2.24):
                        q.slab(u,v,.449,.411,.389,.46,'蓝灰')
                        q.slab(u,v-.21,.441,.046,.421,.808,'木')
            if i in (1,2,5,6,7,8,9,10,13):
                q.slab(0,2.66,1.53,.21,3.15,3.23,'内衬')
                q.slab(0,2.66,1.42,.171,3.113,3.15,'乳罩')
                for dx in (-.51,.51):q.wire((dx,2.66,3.23),(dx,2.66,3.54 if level else 3.88),.009,'灰钢')
            if not level and i in (3,5,6,7,10):
                q.slab(0,3.99,2.42,.17,2.24,2.728,'朱红' if i in (5,6) else '蓝灰')
                for j in range(7):sheet(q,-.9+.299*j,3.895,.17,2.431,.107,'公告')
    s.slab(27.55,-11.932,.18,5.67,.418,9.211,'象牙面砖')
    return fans,mesh(s,ob,'稻香园 · 风机、前厅与用餐区')
def apply():
    if TAG in D.collections:return dict(D.collections[TAG].items())
    col=D.collections.new(TAG);D.collections['五山 · 全域共用'].children.link(col)
    for k,h,r,e in [('铝','a5a9a5',.34,0),('蓝灰','426973',.53,.044),('内衬','898f87',.84,.046),
                    ('地砖','a3a296',.29,0),('柱面','c5c2b8',.75,.03),('顶板','c2c1b5',.86,.03),
                    ('乳罩','fff3d9',.41,1.57),('木','996f48',.68,.042),('借光','b3d6ce',.24,.189),
                    ('帘布','abac9c',.95,.022),('磨砂','a9bfb9',.62,.038),('公告','e4dec7',.86,.073),
                    ('机壳','626964',.57,0),('机芯','292e2b',.93,0),('朱红','9a3a21',.52,.12)]:
        surface(k,h,r,e)
    glass('中空',(.69,.854,.852),.053,.052)
    glass('清片',(.89,.945,.91),.022,.037)
    glass('隔热',(.56,.713,.756),.083,.076)
    glass('水青',(.44,.744,.82),.057,.065)
    for name,plan,dep in (('西馆 · 游泳',gym.POOL,4.36),('主馆 · 竞赛',gym.MAIN,2.63),('东馆 · 训练',gym.EAST,2.43)):
        col[name],col[name+'新增面数']=sport(col,D.objects[name+' / 内墙、通透首层'],plan,dep)
    col['饭堂风机及百叶'],col['饭堂新增面数']=dining(col)
    teaching(col)
    print(TAG,dict(col.items()),flush=True)
    return dict(col.items())

def teaching(col):
    import numpy as np
    names={'五山 / '+k for k in ('glassA','glassB','glassC','shade','curtain')}
    names.add('教四 ∙ 实验中心隔热片')
    total=buildings=teach=0
    for hall in '东中西':
        obj=D.objects['教四 ∙ '+hall+'圆厅 ∙ 玻璃幕墙']
        idx=next(i for i,m in enumerate(obj.material_slots) if m.material and m.material.name=='教四 ∙ 圆厅夹层片')
        me=obj.data;start=len(me.materials)
        for name in ('中空','清片','隔热'):me.materials.append(D.materials[C+name])
        r=Random(hall);style=0
        for f in me.polygons:
            if f.material_index==idx and abs(f.normal.z)<.25:
                if f.index==1 or r.random()<.24:style=r.choice((0,0,1,1,2))
                f.material_index=start+style
        me.update()
    for ob in list(D.objects):
        gid=str(ob.get('地理编码',''))
        if ob.type!='MESH' or not gid or ob.data.users!=1:continue
        # Keep the four original C study areas and their buildings unchanged.
        main=gid in ('205495146','205381523')
        if not main and not (ob.location.x>465 and ob.get('地上层数',0)>=3 and
                any(k in ob.name for k in ('教学','学院','宿舍','饭堂','实验','中心','图书','科研','公寓'))):continue
        me=ob.data
        slots={k for k,m in enumerate(me.materials) if m and m.name in names}
        if not slots:continue
        existing=next((k for k in slots if '隔热片' in me.materials[k].name),-1)
        s=Section('',None,col)
        offset=len(me.materials)
        ids=np.empty(len(me.polygons),dtype=np.int32);me.polygons.foreach_get('material_index',ids)
        changed=0;polys=me.polygons;verts=me.vertices;r=Random(gid)
        rooms={}
        for j in np.flatnonzero(np.isin(ids,list(slots))):
            j=int(j)
            if j+1>=len(polys) or ids[j+1]!=ids[j] or polys[j].loop_total!=3:continue
            ia,ib,ic=polys[j].vertices
            if tuple(polys[j+1].vertices[:2])!=(ia,ic):continue
            a,b,c=(verts[i].co for i in (ia,ib,ic))
            w=(b-a).length;h=c.z-a.z
            if w<1.38 or not 1.65<h<2.64 or abs(a.z-b.z)>.001:continue
            dx=b.x-a.x;dy=b.y-a.y
            key=(round(atan2(dy,dx),2),round(a.z,1),int((a.x*dx+a.y*dy)/w//8.45))
            if key not in rooms:rooms[key]=(r.choice((0,0,1,1,2)),r.choice((0,0,.19,.38,.62,.91)),r.choice(('帘布','柱面','内衬')))
            style,fill,fabric=rooms[key]
            p=s.local((a.x+b.x)*.5,(a.y+b.y)*.5,atan2(dy,dx),a.z)
            if ids[j]!=existing:
                sheet(p,0,.057,w,0,h,'蓝灰' if style==2 else '机芯' if style==0 else '内衬')
                if style==1 and r.random()<.37:
                    sheet(p,-w*.19,.052,w*.25,.22,h*.74,'借光')
                    sheet(p,-w*.19,.051,w*.25,h*.536,.032,'铝')
            if fill:
                z=h*(1-fill)+r.uniform(-.046,.046)
                sheet(p,0,.006,w-.072,z,h-z-.018,fabric)
                sheet(p,0,.004,w-.074,z,.025,'铝')
                if main and fill>.26:
                    for i in range(1,int((h-z)/.092)):sheet(p,0,.003,w-.074,z+i*.092,.009,'内衬')
            ids[j:j+2]=offset+style;changed+=1
        if changed:
            for name in ('中空','清片','隔热'):me.materials.append(D.materials[C+name])
            me.polygons.foreach_set('material_index',ids);me.update()
            if s.faces:mesh(s,ob,'遮光与内衬 · '+ob.name)
            total+=changed;buildings+=1
            if main:teach+=changed
    col['普通楼及教四栋数']=buildings;col['普通楼及教四窗组']=total;col['教四及实验中心窗组']=teach
