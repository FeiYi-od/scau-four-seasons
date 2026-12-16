# SPDX-License-Identifier: GPL-3.0-only
"""启林南 33、34 栋南面。仅附加公寓共用几何，禁止引入他栋门牌、标志或店面。"""
from pathlib import Path
from math import sin, cos, pi, atan2, hypot
from importlib.util import module_from_spec, spec_from_file_location
import os
import random
import bpy

HERE=Path(__file__).resolve().parent
SOURCE='泰九 / '
AC='分体式空调外机'
WINDOW='305 · 阳台门'
DOOR='305 · 宿舍门'
DRY='通风晾晒 · '
RACK='01 · 螺接钢制床'
DESK='01 · 实木贴面组合柜'
CHAIR='01 · 座椅'
PLANT='阳台 · 瓦盆绿萝'
BED=[f'{i:02d} · 床单与枕被' for i in range(1,5)]
CURTAINS=[f'{i:02d} · 抽褶床帘与蚊帐'for i in range(1,5)]
SHARED=[RACK,DESK,CHAIR,*BED,*CURTAINS]
VARIANTS=[AC,AC+'.001',AC+'.002',AC+'.003']
FABRICS=[DRY+str(k)+suffix for k,count in enumerate((0,7,6,5,4))
         for suffix in (['']+[f'.{j:03d}' for j in range(1,count)] if count else [])]


def host():
    spec=spec_from_file_location('qilin_south_78_shell',HERE/'model.py')
    module=module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def source_file():
    env=os.environ.get('SCAU_DORM60')
    roots=([Path(env).expanduser()] if env else [])+[
        HERE/'dorm60',HERE.parents[3]/'scau_studio/newcampus/day60/dorm',
        HERE.parents[2]/'campus/day60/dorm']
    for candidate in roots:
        p=candidate if candidate.suffix=='.blend' else candidate/'dorm.blend'
        if p.is_file():return p
    raise FileNotFoundError('缺少 R60 宿舍可复用网格。请指定 SCAU_DORM60，或与本模块相邻放置 dorm60/dorm.blend。')


def load(keys):
    meshes={k:bpy.data.meshes.get(SOURCE+k) for k in keys}
    missing=[k for k,mesh in meshes.items() if mesh is None]
    if missing:
        with bpy.data.libraries.load(str(source_file()),link=False) as (old,new):
            required=[SOURCE+k for k in missing]
            absent=set(required)-set(old.meshes)
            if absent:raise ValueError(('R60 资产版本不符',sorted(absent)))
            new.meshes=required
        meshes.update(zip(missing,new.meshes))
    for k,mesh in meshes.items():
        if not mesh or mesh.name!=SOURCE+k:
            raise ValueError(('unexpected source',k))
        for mat in mesh.materials:
            if any(n.type=='TEX_IMAGE' for n in mat.node_tree.nodes):
                raise ValueError(('带图像的资产不得用于此立面',mesh.name,mat.name))
    return meshes


def shade(name,hexval,rough=.56,metal=.0):
    key='启林南 · '+name
    known=bpy.data.materials.get(key)
    if known:return known
    mat=bpy.data.materials.new(key)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    tone=tuple((v/255.)**2.2 for v in bytes.fromhex(hexval))+(1.,)
    mat.diffuse_color=tone
    shader.inputs['Base Color'].default_value=tone
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    if name.startswith('纱'):
        shader.inputs['Sheen Weight'].default_value=.31
    return mat


def veil(index):
    # 缩聚的帘布用横向褶与不均匀的垂向松弛生成。窗后退开玻璃和门把手。
    name=f'启林南 / 窗帘{index+1:02d}'
    existing=bpy.data.meshes.get(name)
    if existing:return existing
    width=(.211,.273,.458,.551,.827,.899)[index%6]
    nx=49;nz=11
    verts=[];faces=[]
    for j in range(nz+1):
        s=j/nz
        for i in range(nx+1):
            t=i/nx
            loft=.002*sin(17*t+.21*j)+.002*cos(51*t-.15*j)
            ang=2*pi*(6+index%3)*t+.139*sin(pi*s)
            x=(t-.5)*width*(1-.097*s)
            y=(.024+.003*index)*cos(ang)+.009*cos(2*ang)+.026*sin(s*pi)*sin(3*t+index)+loft
            z=1.589*s+.011*sin(11*t+index)*(1-s)+.008*cos(ang)*(1-s)**2
            verts.append((x,y,z))
            if i and j:
                q=j*(nx+1)+i
                faces.append((q-nx-2,q-nx-1,q,q-1))
    # 吊轨固定到顶板，布幅按收拢程度取不同宽度。每道褶的滑扣接到顶沿。
    ncloth=len(faces)
    def clip(x,y,z,a,b,c):
        n=len(verts)
        verts.extend((x+i*a/2,y+j*b/2,z+k*c/2) for k in (-1,1)
                     for i,j in ((-1,-1),(1,-1),(1,1),(-1,1)))
        faces.extend(tuple(n+t for t in q) for q in (
            (3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)))
    mid=width/2-.455
    for dx in (-.398,.398):
        clip(mid+dx,0,2.022,.052,.048,.025)
        clip(mid+dx,0,1.838,.014,.016,.353)
    clip(mid,0,1.655,.934,.028,.014)
    for side in (-1,1):
        clip(mid,side*.01,1.639,.932,.008,.018)
        clip(mid+side*.469,0,1.645,.008,.036,.036)
    for i in range(7+index%3):
        u,v,_=verts[nz*(nx+1)+round(nx*i/(6+index%3))]
        clip(u,0,1.642,.012,.01,.013)
        clip(u,v/2,1.629,.007,abs(v)+.008,.014)
        clip(u,v,1.602,.009,.009,.043)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    colors=('A2AFB7','BEBBB3','BDC5B6','99AAAE','C2BDB7','90A6AE')
    mesh.materials.append(shade('纱'+str(index),colors[index%6],.76))
    mesh.materials.append(shade('纱帘压边','CBCAC3',.73))
    mesh.materials.append(shade('吊轨灰铝','A7ABA9',.37,.58))
    for i,p in enumerate(mesh.polygons):
        if i>=ncloth:
            p.material_index=2
            continue
        p.use_smooth=True
        if i%nx in (0,nx-1) or i//nx in (0,nz-1):
            p.material_index=1
    mesh.update()
    if mesh.validate():raise ValueError(mesh.name)
    return mesh


def array34(fine):
    """复用 R60 风罩、换热器、挑托与管线。增加两侧散热槽、卷边和角钉。"""
    name='启林南 / 室外机附装'+('密' if fine else '普通')
    if name in bpy.data.meshes:return bpy.data.meshes[name]
    verts=[];faces=[];indices=[]
    def sheet(p,d,k):
        x,y,z=p
        a,b,c=[u*.5 for u in d]
        n=len(verts)
        verts.extend([(x+u,y+v,z+t) for t in (-c,c) for u,v in ((-a,-b),(a,-b),(a,b),(-a,b))])
        faces.extend(tuple(n+i for i in q) for q in ((3,2,1,0),(4,5,6,7),
                     (0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)))
        indices.extend([k]*6)
    for s in (-1,1):
        sheet((s*.397,0,.278),(.021,.342,.012),1)
        sheet((s*.402,-.127,.011),(.015,.015,.497),0)
        for j in range(0 if fine and s<0 else 23):
            z=-.208+j*.019
            sheet((s*.406,.006,z),(.009,.227,.006),2)
            sheet((s*.41,.006,z+.004),(.013,.231,.003),1)
        for v in (-.134,.13):
            sheet((s*.415,v,.217),(.007,.018,.017),2)
            sheet((s*.415,v,-.218),(.007,.018,.017),2)
        sheet((s*.329,.004,-.282),(.079,.274,.011),2)
        for z in (.245,-.247):
            sheet((s*.355,-.177,z),(.012,.012,.012),2)
    # 前盖压缝，电箱侧有散热短孔。铭牌侧保留既有设备色条，不写厂商。
    for j in range(6):
        sheet((.251,-.192,-.094-j*.014),(.096,.007,.005),2)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in (shade('包边漆','C7CBBD',.45,.24),shade('铝片','B1B8B5',.36,.51),
                shade('进风孔','4B5354',.39,.22)):
        mesh.materials.append(mat)
    for p,k in zip(mesh.polygons,indices):p.material_index=k
    mesh.update()
    if mesh.validate():raise ValueError(name)
    return mesh



def fixture(active):
    name='启林南 / 室内管灯'+('开' if active else '关')
    if name in bpy.data.meshes:return bpy.data.meshes[name]
    mesh=bpy.data.meshes.new(name)
    vs=[];fs=[];k=[]
    def box(x,y,z,a,b,c,slot):
        n=len(vs)
        vs.extend([(x+i*a/2,y+j*b/2,z+l*c/2) for l in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))])
        fs.extend(tuple(n+i for i in q) for q in ((3,2,1,0),(4,5,6,7),(0,1,5,4),
                  (1,2,6,5),(2,3,7,6),(3,0,4,7)))
        k.extend([slot]*6)
    box(0,0,.033,.192,1.021,.069,0)
    for s in (-1,1):
        box(s*.049,0,-.014,.041,.921,.031,1)
        box(0,s*.478,-.019,.174,.036,.044,0)
    mesh.from_pydata(vs,[],fs)
    mesh.materials.append(shade('灯具底座','A8AEAC',.37,.22))
    glow=shade('室内日光管' if active else '未开日光管','EEEBD5' if active else 'D3D4CA',.42)
    if active:
        b=glow.node_tree.nodes.get('Principled BSDF')
        b.inputs['Emission Color'].default_value=(.966,.938,.816,1.)
        b.inputs['Emission Strength'].default_value=2.75
    mesh.materials.append(glow)
    for i,q in enumerate(mesh.polygons):q.material_index=k[i]
    mesh.update()
    if mesh.validate():raise ValueError(name)
    return mesh


def glass(pack,mesh):
    # S60 清玻的菲涅耳透光节点在两片推拉扇交叠处也透光，避免黑色遮蔽层。
    mat=next(q for q in mesh.materials if q.name.startswith(SOURCE+'清玻'))
    for o in pack.objects:
        if o.get('part','') not in ('高侧玻璃','推拉玻璃','微开气窗','背窗玻璃'):continue
        if len(o.data.materials):
            o.data.materials[0]=mat
        else:o.data.materials.append(mat)


class Plan:
    def __init__(self,pack,sid):
        self.is34=sid=='qilin-south-34'
        self.code=sid[-2:]
        self.sid=sid
        self.data=host()
        self.front=self.data.Local(None,self.data.B34 if self.is34 else self.data.B33)
        self.meshes=load(SHARED+[WINDOW]+([*VARIANTS,*FABRICS,PLANT] if self.is34 else [DOOR]))
        glass(pack,self.meshes[WINDOW])
        root=next(ob for ob in pack.objects if ob.type=='EMPTY' and ob.get('site')==sid
                  and ob.get('parcel')==('1159609639' if self.is34 else '1159609641'))
        self.root=bpy.data.collections.new('启林南 '+self.code+' / 近景门窗与共享组件')
        pack.children.link(self.root)
        self.base=bpy.data.objects.new('启林南 '+self.code+' / 立面局部基准',None)
        self.root.objects.link(self.base)
        self.base.parent=root
        self.base.location=(self.front.x-root.location.x,self.front.y-root.location.y,0)
        self.base.rotation_euler.z=self.front.yaw
        self.base.empty_display_size=.19
        self.groups={}
        self.rng=random.Random(620+int(self.code))
        self.counts={}

    def put(self,group,label,mesh,xyz,yaw=0,parent=None):
        if group not in self.groups:
            c=bpy.data.collections.new('启林南 '+self.code+' / '+group)
            self.root.children.link(c)
            self.groups[group]=c
        if isinstance(mesh,str):
            mesh=self.meshes[mesh]
        o=bpy.data.objects.new(self.code+' / '+label,mesh)
        self.groups[group].objects.link(o)
        o.parent=self.base if parent is None else parent
        o.location=xyz
        o.rotation_euler.z=yaw
        o['site']=self.sid
        o['part']=label
        if mesh is None:
            o.empty_display_size=.065
            o.empty_display_type='PLAIN_AXES'
        self.counts[group]=self.counts.get(group,0)+1
        return o

    def room(self,x,z,i,k):
        rng=self.rng
        tag=f'{k+1} 排 {i+1} 跨'
        # 卷入方向朝内，铰链原点不随门扇开启移动。只标建筑开间，不填房号。
        if self.is34:
            angle=rng.choice((0.,.002,.068,.146,.36,.77,1.17,1.334))
            hinge=(x-.952,1.722,z)
            slab=WINDOW
        else:
            angle=rng.choice((0.,0.,0.,.003,.163,.372,.628))
            hinge=(x-.459,2.157,z)
            slab=DOOR
        ob=self.put('01 门扇与执手',tag+' 门扇',slab,hinge,angle)
        ob['设计开启角']=angle
        ob['铰链轴']='Local Z'
        suit=(.954,3.609) if self.is34 else (1.198,4.091)
        ref=self.put('02 窗内近段',tag+' 窗内第一段',None,(x+suit[0],suit[1],z+.001),-pi/2)
        for title,part in (('上铺与钢架',RACK),('组合柜',DESK),('床单与枕被',rng.choice(BED))):
            self.put('02 窗内近段',title,part,(0,0,0),parent=ref)
        self.put('02 窗内近段','木椅',CHAIR,(-.404,-.741,0),rng.uniform(-.1,.1),parent=ref)
        if rng.random()<.597:
            self.put('03 窗帘及床帘','床帘或蚊帐',rng.choice(CURTAINS),(0,0,0),parent=ref)
        if self.is34 and rng.random()<.61:
            index=rng.randrange(6)
            width=(.211,.273,.458,.551,.827,.899)[index]
            self.put('03 窗帘及床帘',tag+' 窗后软帘',veil(index),(x+.937-width/2,2.001,z+.817))
        active=((5*i+3*k)%11 in (0,2,5)) if self.is34 else ((i*3+k)%7 in (0,4))
        px=x-.312 if self.is34 else x-.167
        py=3.424 if self.is34 else 3.784
        group='06 室内灯具与日用灯光'
        self.put(group,tag+' 顶灯',fixture(active),(px,py,z+2.773))
        if active:
            lamp=bpy.data.lights.new(self.code+' / '+tag+' 顶灯','AREA')
            lamp.color=(.962,.932,.807)
            lamp.energy=12.8 if self.is34 else 11.4
            lamp.shape='RECTANGLE'
            lamp.size=.156
            lamp.size_y=.92
            ob=self.put(group,tag+' 室内照明',lamp,(px,py,z+2.732))
            ob.visible_glossy=False
        if self.is34:
            self.balcony(x,z,i,k,tag)

    def balcony(self,x,z,i,k,tag):
        rng=self.rng
        side=1 if i%2==0 else -1
        anchor=(x+.537*side,-.256,z+.556)
        # 近几层保留密环风罩，在上层穿插不同代际的外机。
        if k<3:
            model=VARIANTS[1] if (i+3*k+1)%5 else VARIANTS[(i+k)%4]
        else:
            model=rng.choices(VARIANTS,weights=(2,4,1,1))[0]
        self.put('04 空调与托架',tag+' 分体外机',model,anchor)
        self.put('04 空调与托架',tag+' 包边进风孔',array34(model==VARIANTS[1]),anchor)
        # 同区近照可见晾晒。数量与位置为场景推定，避开吊管和背墙。
        qty=rng.choice([0,0,0,1,1,1,2,2,2,3])
        order=rng.sample(FABRICS,qty)
        cloth=[DRY+'1',DRY+'1.002',DRY+'3',DRY+'3.002',DRY+'3.003',DRY+'4',DRY+'2.004']
        if qty>1 and not set(order)&set(cloth):
            order[0]=cloth[(i*9+k*5)%len(cloth)]
        for j,key in enumerate(order):
            u=(j-(qty-1)*.5)*.518+rng.uniform(-.039,.039)
            if qty==1:u+=rng.uniform(-.396,.396)
            yaw=rng.uniform(1.282,1.538) if qty>1 else rng.uniform(.253,1.324)
            self.put('05 晾晒和盆栽',tag+' 挂衣',key,(x+u,.646,z+2.347),yaw)
        if rng.random()<.166:
            pot=self.put('05 晾晒和盆栽',tag+' 窗台盆栽',PLANT,(x+.718,1.495,z+.8775),
                         rng.uniform(-.436,.436))
            pot.scale=(.711,.711,.711)

    def build(self):
        if self.is34:
            left=(self.front.length-13*3.125)*.5
            bay=[left+(i+.5)*3.125 for i in range(13)]
        else:bay=[2.812+i*3.696 for i in range(5)]
        for k,z in enumerate(self.data.UPPER):
            for i,x in enumerate(bay):self.room(x,z,i,k)
        self.root['site']=self.sid
        self.root['source']='R60 dorm.blend 共享单件，摆位按图 247 与南方+ 同区近照估算。'
        self.root['door_count']=len(bay)*len(self.data.UPPER)
        self.root['ac_count']=self.root['door_count'] if self.is34 else 0
        self.root['source_meshes']=len(self.meshes)
        print('QLN',self.sid,self.counts,flush=True)
        return self.root


def finishes(pack,sid):
    # 涂层、外墙马赛克和首层面砖采用各站点连续坐标，避免按网格生成不同尺度。
    brick_names={'首层褐砖外贴层','首层承重体','首层窄窗窗裙','首层窄窗上楣','底层砖面柱','横廊底层砖墙'}
    mosaic={'山墙翻边','外廊东段素墙','阳台实体分墙','端部宽墙肢','首层廊柱','浅蓝灰墙身',
            '西段外廊墙','阳台门头墙','阳台下窗墙','背墙侧肢','横廊东侧墙','错层实心栏板',
            '阳台矮墙','蓝色栏板','侧向山墙','横廊蓝裙墙','西山内墙','外廊端墙'}
    for ob in pack.objects:
        label=ob.get('part','')
        if ob.type!='MESH' or (label not in brick_names and label not in mosaic): continue
        if len(ob.data.materials)==0:continue
        old=ob.data.materials[0]
        brick=label in brick_names
        key='启林南 '+sid[-2:]+' / '+('褐砖 'if brick else '蓝灰砖 ')+ob.get('swatch','')
        if key in bpy.data.materials:
            ob.data.materials[0]=bpy.data.materials[key]
            continue
        mat=old.copy()
        mat.name=key
        ob.data.materials[0]=mat
        tree=mat.node_tree
        bs=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        def node(name,x,y):
            n=tree.nodes.new('ShaderNode'+name);n.location=(x,y)
            return n
        wire=tree.links.new
        source=node('TexCoord',-2125,1167)
        turn=node('VectorRotate',-1870,1167)
        turn.rotation_type='Z_AXIS'
        turn.inputs['Angle'].default_value=-atan2(.167,48.148) if sid.endswith('34') else 0
        wire(source.outputs['Object'],turn.inputs['Vector'])
        separate=node('SeparateXYZ',-1630,1167)
        wire(turn.outputs[0],separate.inputs[0])
        hor=node('Math',-1430,1282)
        hor.operation='ADD'
        wire(separate.outputs[0],hor.inputs[0])
        wire(separate.outputs[1],hor.inputs[1])
        coord=node('CombineXYZ',-1232,1167)
        wire(hor.outputs[0],coord.inputs[0])
        wire(separate.outputs[2],coord.inputs[1])
        tile=node('TexBrick',-1008,1167)
        tile.offset=0
        tile.offset_frequency=2
        values={'Color1':(.783,.753,.737,1) if brick else (.788,.833,.852,1),
                'Color2':(.988,.969,.951,1) if brick else (.937,.96,.98,1),
                'Mortar':(.378,.354,.334,1) if brick else (.609,.656,.694,1),
                'Scale':1.,'Mortar Size':.0027 if brick else .00104,
                'Mortar Smooth':.021,'Brick Width':.293 if brick else .113,
                'Row Height':.294 if brick else .052}
        for key,v in values.items():
            tile.inputs[key].default_value=v
        wire(coord.outputs[0],tile.inputs['Vector'])
        dirt=node('TexNoise',-984,718)
        dirt.inputs['Scale'].default_value=1.634
        dirt.inputs['Roughness'].default_value=.743
        dirt.inputs['Detail'].default_value=4.719
        wire(turn.outputs[0],dirt.inputs[0])
        stains=node('ValToRGB',-725,717)
        for el,position,color in zip(stains.color_ramp.elements,(.268,.59),
                                      ((.464,.439,.407,1.),(.982,.974,.948,1.))):
            el.position=position;el.color=color
        wire(dirt.outputs[0],stains.inputs[0])
        age=node('MixRGB',-428,826)
        age.blend_type='MULTIPLY'
        age.inputs[0].default_value=.383 if brick else .462
        wire(tile.outputs[0],age.inputs[1]);wire(stains.outputs[0],age.inputs[2])
        mix=node('MixRGB',-212,456)
        mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.825
        if bs.inputs['Base Color'].is_linked:
            wire(bs.inputs['Base Color'].links[0].from_socket,mix.inputs[1])
        else:
            mix.inputs[1].default_value=bs.inputs['Base Color'].default_value
        wire(age.outputs[0],mix.inputs[2])
        wire(mix.outputs[0],bs.inputs['Base Color'])
        bump=node('Bump',-449,-562)
        bump.invert=True
        bump.inputs['Distance'].default_value=.00117 if brick else .00059
        bump.inputs['Strength'].default_value=.43
        wire(tile.outputs['Fac'],bump.inputs['Height'])
        if bs.inputs['Normal'].is_linked:wire(bs.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
        wire(bump.outputs[0],bs.inputs['Normal'])


def paving(pack):
    # 共用校内表面节点。另加米制斑驳与粗糙集料，着色不依赖第三方贴图。
    labels=('棚前浅色混凝土','棚下石板','棚下东段石板','棚下西端镶边','棚前接路',
            '院内慢行路','树下斜路','西棚顺坡硬地','横廊墙脚收边','廊外散水',
            '廊下旧地砖','慢行路土缘','棚前泥土收边','西棚土壤界','散水土边')
    for ob in pack.objects:
        label=ob.get('part','')
        if label not in labels or ob.type!='MESH' or not ob.data.materials: continue
        soil='土' in label and '混凝土' not in label
        name='启林南 / '+('土缘 ' if soil else '旧地坪 ')+ob.get('swatch','')
        if name in bpy.data.materials:
            ob.data.materials[0]=bpy.data.materials[name]
            continue
        mat=ob.data.materials[0].copy()
        mat.name=name
        ob.data.materials[0]=mat
        tree=mat.node_tree
        add=tree.nodes.new
        wire=tree.links.new
        bs=next(v for v in tree.nodes if v.type=='BSDF_PRINCIPLED')
        tex=next(v for v in tree.nodes if v.type=='TEX_COORD')
        weather=add('ShaderNodeTexNoise')
        weather.location=(-1090,-535)
        weather.inputs['Scale'].default_value=13.6 if soil else 3.63
        weather.inputs['Roughness'].default_value=.756
        weather.inputs['Detail'].default_value=6.1
        wire(tex.outputs['Object'],weather.inputs['Vector'])
        tint=add('ShaderNodeValToRGB')
        tint.location=(-794,-514)
        for i,(pos,val) in enumerate(((.286,(.207,.184,.141,1)),(.647,(.948,.951,.976,1)))):
            elem=tint.color_ramp.elements[i]
            elem.position=pos
            elem.color=val
        wire(weather.outputs['Fac'],tint.inputs[0])
        mix=add('ShaderNodeMixRGB')
        mix.location=(-351,304)
        mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=.873 if soil else .626
        wire(bs.inputs['Base Color'].links[0].from_socket,mix.inputs[1])
        wire(tint.outputs['Color'],mix.inputs[2])
        wire(mix.outputs[0],bs.inputs['Base Color'])
        relief=add('ShaderNodeBump')
        relief.location=(-309,-336)
        relief.inputs['Distance'].default_value=.0098 if soil else .0037
        relief.inputs['Strength'].default_value=.438 if soil else .263
        wire(weather.outputs['Fac'],relief.inputs['Height'])
        if bs.inputs['Normal'].is_linked:
            wire(bs.inputs['Normal'].links[0].from_socket,relief.inputs['Normal'])
        wire(relief.outputs[0],bs.inputs['Normal'])


def build(pack,sid):
    if sid not in ('qilin-south-33','qilin-south-34'):
        raise ValueError(sid)
    finishes(pack,sid)
    paving(pack)
    return Plan(pack,sid).build()
