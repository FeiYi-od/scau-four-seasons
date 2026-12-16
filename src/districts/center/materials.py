# SPDX-License-Identifier: GPL-3.0-only
"""Materials for the hotel only. Object-space metres, no images of the real building."""
from functools import lru_cache
import bpy
from surfaces import linear
from scene import color


@lru_cache(None)
def finish(kind,tint):
    base=tuple(map(linear,color(tint)))
    mat=bpy.data.materials.new('竹园 · '+kind+' '+tint)
    mat.diffuse_color=(*base,1)
    mat.use_nodes=True
    tree=mat.node_tree
    link=tree.links.new
    def node(name,x,y,title):
        n=tree.nodes.new('ShaderNode'+name)
        n.location=(x,y)
        n.label=title
        return n
    out=tree.nodes.get('Material Output')
    out.location=(955,444)
    bs=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    bs.location=(625,426)
    spec=bs.inputs
    tex=node('TexCoord',-1541,254,'与构件同动 · 米').outputs['Object']
    def plug(o,s):
        if hasattr(o,'is_output'): link(o,s)
        else:s.default_value=o
    def noise(x,y,frequency,title,detail=4.,stretch=None):
        v=tex
        if stretch:
            n=node('VectorMath',x-235,y,title+' · 纹向')
            n.operation='MULTIPLY'
            link(tex,n.inputs[0]);n.inputs[1].default_value=stretch
            v=n.outputs[0]
        n=node('TexNoise',x,y,title)
        n.noise_dimensions='3D'
        link(v,n.inputs['Vector'])
        n.inputs['Scale'].default_value=frequency
        n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.637
        return n.outputs['Fac']
    def ramp(src,x,y,title,pairs):
        n=node('ValToRGB',x,y,title)
        cr=n.color_ramp
        for i,(v,f) in enumerate(pairs):
            el=cr.elements[i] if i<2 else cr.elements.new(v)
            el.position=v
            if isinstance(f,(tuple,list)):t=f
            else:t=(f,f,f)
            el.color=(*t,1)
        link(src,n.inputs['Fac'])
        return n.outputs[0]
    def amount(t):
        return tuple(min(v*t,1.)for v in base)
    def mul(top,bottom,x,y,title):
        n=node('MixRGB',x,y,title)
        n.blend_type='MULTIPLY'
        n.inputs[0].default_value=1.
        plug(top,n.inputs[1])
        plug(bottom,n.inputs[2])
        return n.outputs[0]
    def rough(src,lo,hi):
        n=node('MapRange',227,-115,'微表面粗糙度')
        n.inputs[3].default_value=lo
        n.inputs[4].default_value=hi
        link(src,n.inputs[0]);link(n.outputs[0],spec['Roughness'])
    def bump(v,amount,d):
        n=node('Bump',329,-403,'微凸度 · 米')
        link(v,n.inputs['Height'])
        n.inputs['Strength'].default_value=amount
        n.inputs['Distance'].default_value=d
        link(n.outputs[0],spec['Normal'])
    if kind=='薄玻璃':
        spec['Base Color'].default_value=(.89,.951,.955,1.)
        spec['Transmission Weight'].default_value=.993
        spec['IOR'].default_value=1.506
        r=noise(-918,291,8.24,'清洁痕',3.,(1.,1.,.39))
        rough(r,.005,.063)
        return mat
    if kind=='榉木清漆':
        v=noise(-969,346,3.81,'木纹走向',4.6,(1.36,1.28,13.07))
        r=noise(-966,-34,47.3,'细直纹',3.,(1.,.9,3.78))
        col=ramp(v,-549,416,'深浅木芯',[(.249,amount(.476)),(.729,amount(1.33))])
        col=mul(col,ramp(r,-545,36,'细纹',[(.35,.731),(.677,1.21)]),4,372,'木胎')
        rough(r,.27,.54);bump(r,.296,.00048)
        spec['Coat Weight'].default_value=.26
        spec['Coat Roughness'].default_value=.243
    elif kind in ('红褐色面漆','金属边沿'):
        vertical=noise(-1028,675,1.72,'檐水竖痕',4.1,(5.12,5.24,.573))
        fine=noise(-1028,315,128.,'细砂面与细划痕',2.9)
        faded=noise(-1028,-49,1.724,'局部褪色',3.9)
        r=ramp(vertical,-598,674,'抹痕',[(.259,.735),(.447,.979),(.755,1.046)])
        col=ramp(faded,-598,109,'涂膜',[(.21,amount(.762)),(.715,amount(1.083))])
        col=mul(col,r,-191,445,'风化')
        rough(fine,.469,.828);bump(fine,.254,.00078)
        if kind=='金属边沿':
            spec['Metallic'].default_value=.48
            spec['Coat Weight'].default_value=.187
    else:
        dark=kind=='红麻石'
        polished=kind in ('红麻石','金线米黄')
        coarse=noise(-1028,676,1.163 if not polished else 2.055,'雨痕与石斑',4.45,(1.6,1.6,.62))
        small=noise(-1028,319,39.7 if dark else 67.8,'石英晶粒',2.8)
        tiny=noise(-1028,-37,204.3 if dark else 261.4,'长石与云母',2.1)
        macro=ramp(coarse,-600,742,'自然明暗',[(.191,.661 if not polished else .781),(.447,.908),(.762,1.153)])
        opacity=.61 if polished else .506
        crystal=ramp(small,-600,362,'粒径',[(.228,amount(.42)),(.387,amount(opacity)),(.521,amount(.978)),(.736,amount(1.49))])
        mica=ramp(tiny,-599,-22,'碎斑',[(.296,.434),(.405,.741),(.519,1.124),(.756,1.568)])
        col=mul(mul(crystal,mica,-230,257,'碎晶'),macro,63,563,'石色')
        if polished:
            rough(tiny,.115,.34)
            spec['Coat Weight'].default_value=.358
            spec['Coat Roughness'].default_value=.159
            bump(tiny,.12,.00022)
        else:
            rough(coarse,.367,.822)
            bump(tiny,.332,.0031)
    link(col,spec['Base Color'])
    return mat


def dress(o):
    if o.get('site')!='center-zhuyuan':
        return
    label=o['part']
    def match(keys):
        return any(k in label for k in keys.split())
    if match('石踏面 立石板 斜墙身 灰石压顶 歇台面层 平台压石 落地墙压顶 道路衔接 平缘石 侧廊路面 铺地石'):
        kind='火烧花岗岩'
    elif match('花岗岩圆柱 柱脚'):
        kind='红麻石'
    elif match('石地 石材门套 柜台边墩 浅石门梃 石材横楣'):
        kind='金线米黄'
    elif match('陶红 上檐带 红山墙 靠门竖肋 背墙窗下砖带 排水挑边 端部封墙 屋顶女儿墙'):
        kind='红褐色面漆'
    elif match('铝梁 封口 百叶铝槽 雨棚封檐 窗挺 不锈钢包边 水平百叶'):
        kind='金属边沿'
    elif match('侧玻固定扇 推拉玻璃 高侧玻璃 窗下固定玻璃 微开气窗 深窗玻璃'):
        kind='薄玻璃'
    elif label.startswith('候客') and match('木 扶手 座板 靠背 嵌芯板 画框 桌面 桌腿 桌边 搭脑 压顶'):
        kind='榉木清漆'
    else:
        return
    o.data.materials[0]=finish(kind,o['swatch'])
    if kind=='榉木清漆' and not o.modifiers:
        mod=o.modifiers.new('家具圆边','BEVEL')
        mod.width=.007
        mod.segments=3
        mod.harden_normals=True
    if kind=='红麻石':
        for face in o.data.polygons:
            face.use_smooth=abs(face.normal.z)<.3
