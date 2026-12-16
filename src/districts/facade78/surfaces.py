# SPDX-License-Identifier: GPL-3.0-only
"""Site-local metre coordinates keep weathering and grain continuous between components."""
from functools import lru_cache

import bpy
from scene import color


def linear(v):
    v/=255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4


def classify(label,key):
    def has(words):
        return any(w in label for w in words.split())
    if has('兰亭金字 柜面铜字 侧廊铜字'):
        return '金箔'
    if has('水晶坠 珠链'):
        return '水晶'
    if has('门楣点阵'):
        return '点阵灯'
    if has('暖槽 烛光 吊灯玻珠 灯芯 柜面透光石 筒灯'):
        return '暖灯'
    if has('反光条 磨砂 上眉背板'):
        return '釉面'
    if has('侧玻固定扇 推拉玻璃 高侧玻璃 夹胶玻璃 深窗玻璃 窗下固定玻璃 微开气窗 背窗玻璃'):
        return '透玻'
    if key=='glass' or (has('玻璃 玻窗 窗玻 幕墙透明') and not has('铝 框 挺 格栅 龙骨 护栏 五金')):
        return '反射窗'
    if has('起坡草地'):
        return '草甸'
    if has('兰叶 兰瓣 兰蕊 盆栽叶 复叶 草坡 绿篱 草地 乔灌 叶片') or key=='leaf':
        return '叶'
    if has('庭棕') and has('干节 叶痕 入土干 叶轴'):
        return '树干'
    if has('钢 铝 机架 扶手 水管 落水 管箍 格栅 百叶 灯杆 灯臂 窗框 铜 金属 独立字 立字 背撑 防坠 铁 栏杆 窗挺 棚架 风机 护条 立柱护盖') or key in ('steel','brass'):
        return '金属'
    if has('步级 梯级 踏面 踏步 铺地 平台石 石台 石窗台 平缘 路面 挡墙 侧墙 泄水 沟盖 斜墙身 饰面砖 灰石 石勒脚 防滑') or key in ('granite','stone'):
        return '石'
    if has('帘 短毯 地毯 毯面 毯边 雨布 遮伞'):
        return '织物'
    if has('大堂 · 石地'):
        return '磨光地面'
    if has('柱帽 圆柱 柜面 钟面 石材门套 玻化砖 瓷面 乳白球罩'):
        return '抛光石'
    if has('竖向乌木板'):
        return '乌木'
    if has('洞口 阴影 暗线 接缝 拼缝 发丝 缝隙 灯筒 电子屏待机'):
        return '暗部'
    if key=='wood' or has('木背 木隔 木饰'):
        return '木'
    return '灰浆'


@lru_cache(None)
def material(kind,key):
    mat=bpy.data.materials.new(f'四区 · {kind} {key}')
    base=tuple(map(linear,color(key)))
    mat.diffuse_color=(*base,1)
    mat.use_nodes=True
    tree=mat.node_tree
    def new(t,x,y):
        n=tree.nodes.new('ShaderNode'+t)
        n.location=(x,y)
        return n
    wire=tree.links.new
    bs=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    def setval(socket,value):
        bs.inputs[socket].default_value=value
    setval('Base Color',(*base,1))
    rough={'磨光地面':.167,'抛光石':.304,'釉面':.315,'金属':.338,'叶':.49,'透玻':.012,'瓶玻璃':.055,'反射窗':.181,
           '石':.697,'木':.386,'织物':.9,'暗部':.7,'树干':.81,'草甸':.91}.get(kind,.679)
    setval('Roughness',rough)
    if kind=='金箔':
        setval('Metallic',.52)
        setval('Roughness',.43)
        return mat
    if kind=='点阵灯':
        setval('Emission Color',(1.,.0045,.0006,1.))
        setval('Emission Strength',1.08)
        return mat
    if kind=='水晶':
        setval('Base Color',(.93,.892,.838,1.))
        setval('Transmission Weight',.935)
        setval('IOR',1.634)
        setval('Roughness',.022)
        setval('Emission Color',(.881,.609,.274,1.))
        setval('Emission Strength',.093)
        return mat
    if kind=='店灯':
        setval('Emission Color',(*base,1))
        setval('Emission Strength',2.5)
        return mat
    if kind=='暖灯':
        setval('Emission Color',(*base,1))
        setval('Emission Strength',{'#D9B07C':.185,'#FFE1AA':.36,'#FFE5AE':2.36}.get(key,2.85))
        return mat
    if kind=='乌木':
        setval('Roughness',.61)
        setval('Specular IOR Level',.155)
        return mat
    if kind=='暗部':
        return mat
    if kind in ('透玻','瓶玻璃'):
        # Thin glass; keep sight lines through the vestibule, including from inside.
        setval('Base Color',(*[.39+.66*v if kind=='瓶玻璃' else .811+.257*v for v in base],1))
        setval('Transmission Weight',.975)
        setval('IOR',1.514)
        setval('Coat Weight',.06)
        return mat
    if kind=='反射窗':
        setval('Metallic',.28)
        setval('IOR',1.50)
        setval('Coat Weight',.61)
        setval('Coat Roughness',.124)
    if kind=='金属':
        setval('Metallic',.43)
    if kind in ('抛光石','釉面','磨光地面'):
        setval('Coat Weight',.23)
    if kind=='叶':
        diffuse=new('BsdfTranslucent',-265,-409)
        diffuse.inputs[0].default_value=(*[v*1.26 for v in base],1)
        mix=new('MixShader',77,-66)
        mix.inputs[0].default_value=.245
        wire(bs.outputs[0],mix.inputs[1])
        wire(diffuse.outputs[0],mix.inputs[2])
        output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
        output.location=(330,17)
        wire(mix.outputs[0],output.inputs[0])
    tex=new('TexCoord',-1310,195).outputs['Object']
    def noise(y,scale,detail):
        n=new('TexNoise',-1090,y)
        n.inputs['Scale'].default_value=scale
        n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.639
        wire(tex,n.inputs['Vector'])
        return n.outputs['Fac']
    # Deliberately subtle. No baked occlusion or fake reflections.
    cloud=noise(478,1.14 if kind in ('石','灰浆','树干') else 3.3,5.3)
    vr=new('ValToRGB',-772,516)
    strength={'灰浆':.19,'叶':.29,'石':.27,'磨光地面':.156,'抛光石':.33,'木':.15,'草甸':.63,'树干':.38,'反射窗':.163}.get(kind,.078)
    for el,t,f in zip(vr.color_ramp.elements,(.217,.788),(1-strength,1+.74*strength)):
        el.position=t
        el.color=(*[min(1.,v*f) for v in base],1.)
    wire(cloud,vr.inputs[0])
    wire(vr.outputs[0],bs.inputs['Base Color'])
    micro=noise(-21,{'草甸':24.,'石':214.,'树干':42.,'金属':32.,'反射窗':1.5,'织物':376.,'抛光石':189.}.get(kind,103.),3.4)
    scale=new('MapRange',-798,47)
    delta=.08 if kind in ('金属','反射窗') else .187
    scale.inputs['To Min'].default_value=rough-delta
    scale.inputs['To Max'].default_value=min(1.,rough+delta)
    wire(micro,scale.inputs[0])
    wire(scale.outputs[0],bs.inputs['Roughness'])
    if kind not in ('反射窗','金属','釉面'):
        bump=new('Bump',-558,-211)
        bump.inputs['Strength'].default_value=.32 if kind in ('石','树干') else .21
        bump.inputs['Distance'].default_value={'石':.0028,'磨光地面':.00016,'抛光石':.00065,'叶':.00028,'草甸':.046,'树干':.0044}.get(kind,.0016)
        wire(micro,bump.inputs['Height'])
        wire(bump.outputs[0],bs.inputs['Normal'])
    return mat


def dress(obj):
    label=obj['part']
    key=obj['swatch']
    kind=classify(label,key)
    if obj['site']=='ts-shop-13' and key.lower() in ('#fff3c7','#fff4ce'):
        kind='店灯'
    obj.data.materials.append(material(kind,key))
    if kind in ('透玻','叶','暖灯','织物','反射窗','树干','暗部') or len(obj.data.vertices)>30000:
        return
    if any(k in label for k in ('缝','独立字','标字','字形','上色','题字','笔画','条纹','标线','草地','纹理','贴花','阴角')):
        return
    # Modifiers stay editable. Thin sections remain below the bevel width limit.
    if not any(s in label for s in ('柱','檐','窗','墙','板','外机','顶','栏杆','花台','楼梯','扶手','梁','雨棚','石','踏步','百叶','空调','勒脚','格栅','台阶','挑边','门套','框','横肋','竖肋','楼层')):
        return
    edge=obj.modifiers.new('棱边倒角 · 毫米','BEVEL')
    edge.width=.0024 if kind=='金属' else (.009 if kind in ('石','抛光石') else .0061)
    edge.segments=2
    edge.limit_method='ANGLE'
    edge.angle_limit=.716
    edge.use_clamp_overlap=True
    edge.harden_normals=True
