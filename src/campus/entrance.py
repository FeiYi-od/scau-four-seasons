# SPDX-License-Identifier: GPL-3.0-only
"""五山西南门与粤汉路五山站 A 出入口 · 全新外部建模
Set PYTHONPATH to this script's directory and call build(parent_collection).
Hand-measured proportions, no embedded photographic textures. See entrance.md.
"""
from pathlib import Path
from math import pi,sin,cos,atan2,radians,sqrt
import random
import bpy
from mathutils import Vector,Matrix
from arena.gym import Fabric, material, FINISH

STONE='西南门花岗石'
BRASS='铜牌'
SKIN='校名朱砂'
SHRUBS=('墨叶','青榄','嫩叶','蒲叶')
FINISH.update({
 '西南门花岗石':('dedbd4',.64,.02),'片石暖':('d7d2c9',.66,.02),'片石冷':('d3d2d2',.69,.01),
 '铜牌':('c59650',.37,.69),'校名朱砂':('922433',.31,.24),
 '蒲葵茎':('7c7259',.79,.01),'叶痕':('61523d',.75,.01),
 '墨叶':('30482c',.56,.0),'青榄':('516823',.57,.01),
 '嫩叶':('83903a',.53,.01),'蒲叶':('487031',.56,.0),
 '站台洋红':('962959',.37,.5),'竖牌交通红':('bc3129',.41,.28),
 '站名栗红':('792d23',.48,.24),'轨道橙':('d77628',.46,.25),
 '雨篷蓝':('192c51',.36,.31),'隧道黑':('141518',.66,.01),
 '地铁黄':('edb624',.45,.3),'行道铺石':('bebcb4',.8,.01),
 '花盆白':('ddd4c5',.69,.02),'杜鹃':('b43545',.52,.01),
})

def weather():
    for key in (STONE,'片石暖','片石冷','行道铺石'):
        mat=material(key)
        if mat.get('roughcut'):continue
        tree=mat.node_tree;bs=tree.nodes.get('Principled BSDF');base=tuple(mat.diffuse_color)
        def node(kind,x,y):
            n=tree.nodes.new('ShaderNode'+kind);n.location=(x,y);return n
        link=tree.links.new
        uv=node('TexCoord',-1330,0)
        vm=node('VectorMath',-1100,180);vm.operation='MULTIPLY';vm.inputs[1].default_value=(8.,8.,.92)
        link(uv.outputs['Object'],vm.inputs[0])
        for i,(coord,scale) in enumerate([(vm.outputs[0],1.3),(uv.outputs['Object'],117.)]):
            noise=node('TexNoise',-880,230-i*380);noise.inputs['Scale'].default_value=scale
            noise.inputs['Detail'].default_value=4.
            link(coord,noise.inputs[0])
            ramp=node('ValToRGB',-670,250-i*380)
            ramp.color_ramp.elements[0].position=.205 if not i else .25
            ramp.color_ramp.elements[1].position=.567 if not i else .47
            ramp.color_ramp.elements[0].color=(.32,.31,.285,1)
            link(noise.outputs[0],ramp.inputs[0])
            mix=node('MixRGB',-334,330-i*260);mix.blend_type='MULTIPLY'
            mix.inputs[0].default_value=.33 if not i else .45
            if not i:mix.inputs[1].default_value=base
            else:link(prev,mix.inputs[1])
            link(ramp.outputs[0],mix.inputs[2]);prev=mix.outputs[0]
        link(prev,bs.inputs['Base Color'])
        bump=node('Bump',-298,-205);bump.inputs['Distance'].default_value=.0027;bump.inputs['Strength'].default_value=.41
        link(noise.outputs[0],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
        mat['roughcut']=True

def typeface(cursive):
    names=['Xingkai.ttc','Kaiti.ttc'] if cursive else ['SimSong.ttc']
    files=[]
    for name in names:
        files.extend(sorted(Path('/System/Library/AssetsV2/com_apple_MobileAsset_Font8').glob('*/AssetData/'+name)))
    files.extend(map(Path,['/System/Library/Fonts/Supplemental/Songti.ttc','C:/Windows/Fonts/simkai.ttf','C:/Windows/Fonts/msyh.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc']))
    for f in files:
        if f.is_file():
            try:return bpy.data.fonts.load(str(f),check_existing=True)
            except RuntimeError:pass
    return None

def raised_text(m,txt,point,angle,height,key,font,thickness=.012,maxw=None):
    if not font and not txt.isascii():return
    cu=bpy.data.curves.new('铭文基准','FONT')
    if font:cu.font=font
    cu.body=txt;cu.size=1;cu.extrude=.01;cu.resolution_u=4
    cu.align_x='CENTER';cu.align_y='CENTER'
    ob=bpy.data.objects.new('临摹基准',cu);m.col.objects.link(ob)
    dep=bpy.context.evaluated_depsgraph_get()
    tmp=bpy.data.meshes.new_from_object(ob.evaluated_get(dep))
    if tmp.vertices:
        verts=[v.co.copy() for v in tmp.vertices]
        left,right=min(v.x for v in verts),max(v.x for v in verts)
        lo,hi=min(v.y for v in verts),max(v.y for v in verts)
        scale=min(height/max(.01,hi-lo),(maxw or 1e4)/max(.01,right-left))
        x,y,z=point;u=cos(angle);v=sin(angle)
        def pt(a,b,d):
            s=(a-(left+right)/2)*scale;t=(b-(lo+hi)/2)*scale
            depth=thickness*d/.01
            return (x+s*u+depth*v,y+s*v-depth*u,z+t)
        points=[pt(a,b,d) for a,b,d in verts]
        for face in tmp.polygons:m.face([points[i] for i in face.vertices],key)

    bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.meshes.remove(tmp);bpy.data.curves.remove(cu)

def arc(x,y,t,rad=7.,bend=-1.):
    return x+rad*sin(t/rad),y+bend*rad*(1.-cos(t/rad))
def stone(m,x,y,w,nrows,back=False):
    h=.904*nrows;d=.591 if not back else .498
    columns=8 if not back else 7;sign=1 if back else -1
    def point(t,b):return arc(x,y+b,t,7.,sign)
    def cut(l,r,f,b):return [point(l,f),point(r,f),point(r,b),point(l,b)]
    for i in range(columns):
        a=-w*.5+i*w/columns;b=a+w/columns
        m.slab(cut(a,b,.039,d-.014),.047,h-.023,'封檐板')
        for j in range(nrows):
            z=.082+j*.904
            material_slot=(i*19+j*29)%17
            tone='片石暖' if material_slot in (1,12) else '片石冷' if material_slot in (3,13) else STONE
            m.slab(cut(a+.004,b-.004,0,d),z,z+.895,tone)
            if back:
                for k in range(6):
                    t=a+(b-a)*(k+.5)/6
                    m.slab(cut(t-.024,t+.024,-.024,.013),z,z+.893,'片石冷')
    m.slab([point(-w/2-.08,-.077),point(0,-.077),point(w/2+.08,-.077),
            point(w/2+.08,d+.064),point(0,d+.064),point(-w/2-.08,d+.064)],-.12,.198,'浅色混凝土')

def shield(m):
    # Simplified gilded version of the university medallion.
    x=8.66;y=-.074;z=4.48
    def p(u,v):return (x+u,y-u*u/14,z+v)
    for r,w in [(.738,.022),(.69,.009),(.544,.012)]:
        pts=[p(r*cos(i*pi/32),r*sin(i*pi/32)) for i in range(64)]
        for i in range(64):m.rod(pts[i-1],pts[i],w,BRASS,5)
    for n in range(3):
        for s in (-1,1):
            m.bar(p(s*(.465-.062*n),-.19-.049*n),p(0,.372-.087*n),.034,.033,BRASS)
    for n in (-1,0,1):
        q=p(n*.117,-.123+(.113 if n==0 else 0))
        m.rod(q,(q[0],q[1]-.04,q[2]),.066,BRASS,12)
    for i in range(29):
        a=i*2*pi/29
        m.rod(p(.59*cos(a),.59*sin(a)),p(.639*cos(a),.639*sin(a)),.008,BRASS,4)

def facade(m,cursive):
    m.part('西南门 · 校名石页')
    stone(m,-8.5,0,5.05,10)
    stone(m,-10.59,1.36,4.82,9,True)
    m.part('西南门 · 校名六字')
    for j,ch in enumerate('華南農業大學'):
        t=1.02
        x,y=arc(-8.5,-.024,t)
        raised_text(m,ch,(x,y,7.693-.91*j),-t/7,.703,SKIN,cursive,.024,.633)
    m.part('西南门 · 校徽石页')
    stone(m,8.63,0,5.37,7)
    stone(m,10.89,1.36,4.74,5,True)
    if (Path(__file__).resolve().parent/'prep/school_metal.json').exists():
        from arena_detail import badge
        badge(m,lambda u,v,z:(8.66+.745*u,-.071-u*u*.039-z,4.48+.745*v),BRASS)
    else:shield(m)
    m.part('西南门 · 校门内侧值班室')
    m.box(-10.24,-6.47,1.74,6.98,.148,2.98,STONE)
    m.box(-10.46,-6.09,1.54,7.22,2.93,3.21,'石英砂白')
    m.box(-10.36,-6.17,1.64,7.1,3.21,3.32,'封檐板')
    for i in range(5):
        y=2.17+i*.8
        m.box(-6.47,-6.4,y,y+.72,1.05,2.55,'灰玻 B')
        m.box(-6.42,-6.35,y+.34,y+.39,1.,2.59,'框架银')
    for x in [-9.85,-9.06,-8.27,-7.48]:m.box(x,x+.725,6.98,7.02,1.07,2.46,'灰玻 A')
    for y in [1.74,6.85]:m.box(-6.58,-6.33,y-.08,y+.09,.15,2.91,'浅色搪瓷')

def landscape(m):
    rng=random.Random(527)
    m.part('西南门 · 花坛及人行道')
    m.box(16.42,23.05,-7.85,.55,-.12,.127,'行道铺石')
    for j in range(7):
        x=16.77+j*.956
        m.box(x,x+.01,-7.86,.54,.126,.13,'地面分缝')
    for sign in [-1,1]:
        def orient(x1,x2):return (x1,x2) if sign==1 else (-x2,-x1)
        m.box(*orient(4.89,16.48),-8.17,17.64,-.31,.135,'行道铺石')
        m.box(*orient(7.67,15.81),-6.67,-4.36,.11,.39,'石英砂白')
        m.box(*orient(7.82,15.66),-6.53,-4.52,.38,.421,'青榄')
        for i in range(22):
            y=-7.91+i*1.14
            m.box(*orient(4.81,5.043),y,y+1.126,.065,.193,STONE)
            m.box(*orient(5.06,16.48),y,y+.014,.131,.138,'地面分缝')
        for i in range(12):
            x=5.24+i*.92
            m.box(*orient(x,x+.012),-8.16,17.63,.131,.138,'地面分缝')
        for x in [7.31,15.56]:
            for r,z,h in [(.34,.136,.124),(.29,.26,.178),(.41,.438,.118),(.521,.556,.122),(.57,.678,.083)]:
                m.column(x*sign,-3.91,z,z+h,r,'花盆白',18)
            for k in range(188):
                a=rng.random()*pi*2;r=.506*sqrt(rng.random())
                h=1.065-r*.448+rng.uniform(-.016,.044)
                px=x*sign+r*cos(a);py=-3.91+r*sin(a)
                for t in range(3):
                    w=a+2.0944*t
                    dx=cos(w);dy=sin(w)
                    m.face([(px,py,h-.064),(px+dx*.042+dy*.034,py+dy*.042-dx*.034,h-.012),
                            (px+dx*.093,py+dy*.093,h-.015),(px+dx*.042-dy*.034,py+dy*.042+dx*.034,h+.003)],
                           '杜鹃' if k%5 else '地铁黄')
                if k%3==0:
                    m.rod((px,py,.742),(px,py,h-.052),.0045,'青榄',3)
                m.face([(px,py,h-.147),(px+.095,py+.025,h-.101),(px+.057,py+.118,h-.073),
                        (px-.035,py+.082,h-.111)],'墨叶')
        m.part('西南门 · 前景灌丛 '+str(sign))
        # A curb and rooted, bifurcating woody stems under each leaf cluster.
        m.box(*orient(9.72,15.98),-4.25,-.61,.12,.33,STONE)
        m.box(*orient(9.86,15.84),-4.14,-.74,.331,.367,'地被')
        stems=[]
        for p in range(12):
            u=(10.14+(p%6)*1.044)*sign;v=(-3.26+1.67*(p//6))
            h=rng.uniform(.85,1.37)
            m.rod((u,v,.34),(u+.038,v-.036,h),.048,'叶痕',6)
            for k in range(3):
                a=2.094*k+.53*p
                tip=(u+.38*cos(a),v+.38*sin(a),h+rng.uniform(.31,.79))
                m.rod((u+.038,v-.036,h-.12),tip,.024,'叶痕',5)
                stems.append(tip)
        for i in range(1164):
            if i<215:
                x=sign*rng.uniform(7.85,15.63);y=rng.uniform(-6.37,-4.71);h=rng.uniform(.47,.77)
            else:
                stem=rng.choice(stems);a=rng.random()*pi*2
                r=.84*sqrt(rng.random())
                x=stem[0]+r*cos(a);y=stem[1]+r*sin(a);h=stem[2]+rng.uniform(-.38,.53)
                m.rod(stem,(x,y,h),.0065,'叶痕',3)
            for j in range(6):
                a=rng.uniform(0,pi*2);q=rng.choice(SHRUBS)
                t=rng.uniform(.13,.28);b=rng.uniform(.023,.091)
                lift=rng.uniform(-.14,.16)
                tip=(x+cos(a)*t,y+sin(a)*t,h+lift)
                center=(x+.58*cos(a)*t,y+.58*sin(a)*t,h+.58*lift+.06)
                m.face([(x,y,h),(center[0]+sin(a)*b,center[1]-cos(a)*b,center[2]),tip,(center[0]-sin(a)*b,center[1]+cos(a)*b,center[2])],q)
    m.part('粤汉路 · 棕榈及路灯')
    for i in range(6):
        x=(1 if i%2 else -1)*(6.44+rng.uniform(.04,.32))
        y=9.28+4.24*(i//2)
        h=rng.uniform(9.4,12.8)
        m.column(x,y,.09,h-.74,.232,'蒲葵茎',12)
        m.column(x,y,h-1,h+.18,.212,'青榄',10)
        for k in range(21):
            z=.32+k*(h-1.43)/21
            m.column(x,y,z,z+.025,.238,'叶痕',9)
        for j in range(17):
            a=2.4*j+rng.uniform(-.22,.22);r=rng.uniform(1.88,3.05)
            sag=j*.13;tall=1.38-j*.045
            def mid(t,w=0):return (x+r*t*cos(a)-w*sin(a),y+r*t*sin(a)+w*cos(a),h+4*t*(1-t)*.74+tall*t-sag*t*t*1.62)
            for k in range(9):m.rod(mid(k/9),mid((k+1)/9),.03-.018*k/9,'青榄',4)
            for k in range(21):
                t=.116+.04*k;span=sin(pi*t)**.55*rng.uniform(.38,.72)
                for side in [-1,1]:
                    tip=mid(t+.061,span*side)
                    tip=(tip[0],tip[1],tip[2]-.42*span)
                    q=mid(t+.031,span*side*.62)
                    p=mid(t+.052,span*side*.59)
                    c=rng.choice(SHRUBS)
                    m.face([mid(t-.019),q,tip,p,mid(t+.025)],c)
    for x in [-5.61,5.61]:
        m.column(x,12.27,.03,5.14,.088,'框架银')
        for side in [-1,1]:
            m.rod((x,12.27,5.02),(x+side*1.08,12.27,5.22),.036,'框架银')
            q=x+side*1.19
            m.box(q-.214,q+.214,12.18,12.36,5.14,5.26,'浅色搪瓷')

def metro(m,font):
    # Local x is across the stair, local +y leads underground.
    m.part('五山站 A 口 · 台阶、扶手和地基')
    m.box(-2.77,2.77,0,13.35,-.22,.94,'封檐板')
    m.box(-2.77,2.77,-.11,3.86,.94,1.17,'行道铺石')
    m.box(-2.78,-1.85,3.85,13.37,.94,1.17,'行道铺石')
    m.box(1.85,2.78,3.85,13.37,.94,1.17,'行道铺石')
    m.box(-1.85,1.85,3.85,13.35,.94,.98,'隧道黑')
    for i in range(8):
        y=-2.67+i*.331;z=.146*(i+1)
        m.box(-2.65,2.65,y,y+.338,-.063,z,'花岗岩')
        m.box(-2.65,2.65,y-.021,y+.116,z-.026,z+.002,STONE)
        m.box(-2.58,2.58,y+.116,y+.139,z,z+.006,'烟灰粉末钢')
    for side in [-1,1]:
        x=2.56*side
        for j in range(4):
            z=.21+j*.26
            m.rod((x,-2.3,z+.11),(x,.01,z+1.17),.031,'框架银')
            m.rod((x,.01,z+1.17),(x,.76,z+1.17),.031,'框架银')
        for y,z in [(-2.31,.153),(-.008,1.17),(.753,1.17)]:m.column(x,y,z,z+.98,.043,'框架银')
        m.bar((x,-2.63,.14),(x,0,1.28),.28,.21,'浅色混凝土')
        for k in range(6):
            y=3.67+k*1.83
            m.column(side*1.89,y,1.14,2.26,.051,'框架银')
        m.rod((side*1.89,3.67,2.26),(side*1.89,13.07,2.26),.045,'框架银')
    m.part('五山站 A 口 · 紫红门架与蓝色挑檐')
    m.box(-2.52,2.52,-1.58,13.72,4.04,4.23,'雨篷蓝')
    m.box(-2.61,2.61,-1.69,13.82,4.21,4.32,'雨篷蓝')
    for i in range(6):
        y=.35+i*2.47
        m.box(-2.74,2.74,y-.08,y+.08,4.38,4.56,'站台洋红')
        m.box(-2.24,2.24,y-.11,y+.11,3.95,4.09,'雨篷蓝')
        for side in [-1,1]:
            x=2.61*side
            m.box(x-.102,x+.102,y-.093,y+.093,1.16,4.47,'站台洋红')
            m.box(x-.165,x+.165,y-.15,y+.15,1.13,1.28,'站台洋红')
            m.bar((x,y,3.34),(side*2.02,y,4.17),.088,.155,'站台洋红')
            for j in range(13):m.rod((x,y-.111,1.4+j*.239),(x,y-.091,1.4+j*.239),.047,'碳灰窗框',9)
        m.box(-.78,.78,y-.061,y+.061,3.89,3.96,'浅色搪瓷')
    for side in [-1,1]:
        x=2.31*side
        m.box(x-.034,x+.034,.34,13.,1.32,1.51,'站台洋红')
        m.box(x-.034,x+.034,.34,13.,3.75,3.97,'站台洋红')
        for y in [.35,12.68]:m.column(x,y,1.16,4.11,.081,'站台洋红')
    m.box(-2.31,2.31,12.71,13.2,1.16,2.83,'碳灰窗框')
    # Recess the first steps within the raised base. A full underground
    # passage requires a cutout from the host terrain and is omitted.
    for j in range(6):
        m.box(-1.805,1.805,3.81+j*.327,4.143+j*.327,.963,1.142-j*.028,'机组深灰')
    m.part('五山站 A 口 · 导视牌')
    m.box(-2.17,2.17,.11,.26,3.19,3.8,'站名栗红')
    m.box(.44,.94,.093,.116,3.37,3.65,'轨道橙')
    raised_text(m,'广州地铁',(-1.496,.09,3.5),0,.188,'浅色搪瓷',font,.011,1.15)
    raised_text(m,'五山站',(-.325,.09,3.578),0,.188,'浅色搪瓷',font,.011,.81)
    raised_text(m,'Wushan',(-.325,.09,3.375),0,.11,'浅色搪瓷',None,.011,.81)
    raised_text(m,'3',(.69,.081,3.502),0,.19,'浅色搪瓷',None)
    raised_text(m,'A',(1.342,.09,3.5),0,.242,'浅色搪瓷',None)
    raised_text(m,'入口',(1.776,.09,3.5),0,.16,'浅色搪瓷',font)
    m.box(-3.46,-3.012,-.13,-.004,.046,4.22,'竖牌交通红')
    m.box(-3.53,-2.934,-.21,.12,-.08,.19,'框架银')
    m.face([(-3.43,-.14,2.59),(-2.49,-.14,2.94),(-3.43,-.14,3.31)],'地铁黄')
    for i,ch in enumerate('五山站'):raised_text(m,ch,(-3.236,-.134,3.956-.18*i),0,.157,'浅色搪瓷',font)
    raised_text(m,'A',(-3.236,-.134,2.19),0,.238,'浅色搪瓷',None)

def build(parent_collection):
    root=bpy.data.collections.new('粤汉路 · 西南校门与地铁 A 口')
    parent_collection.children.link(root)
    root['source']='© OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright'
    root['gate_osm']='10878464249';root['station_osm']=991905327
    weather()
    fonts=typeface(True),typeface(False)
    for label,location,angle in [
        ('西南门与棕榈道',(-683.794,-487.591,0),.14471),
        ('五山站 A 口',(-662.437,-488.992,0),-1.45123)]:
        col=bpy.data.collections.new(label);root.children.link(col)
        m=Fabric(col)
        if label.startswith('西南门'):
            facade(m,fonts[0]);landscape(m)
        else:metro(m,fonts[1])
        m.flush()
        tr=Matrix.Translation(location)@Matrix.Rotation(angle,4,'Z')
        for ob in m.parts:
            ob.matrix_world=tr@Matrix.Translation(ob.location)
    for font in set(fonts):
        if font and not font.users:bpy.data.fonts.remove(font)
    return root
