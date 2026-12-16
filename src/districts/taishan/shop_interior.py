# SPDX-License-Identifier: GPL-3.0-only
"""泰山 13 栋局部精装。Blender 5.2 中调用 build(collection, source_dir)。"""
from pathlib import Path
from math import atan2, sin, cos, pi, tau
from importlib import import_module
from importlib.util import module_from_spec, spec_from_file_location
from mathutils import Vector
import bpy
import json
import sys

HERE = Path(__file__).resolve().parent
SUPPORT = ('shopgeom62', 'flex62', 'merch62', 'fixtures62', 'checkout62')
ORIGIN = (1013.320,-499.156,-4.77)
YAW = atan2(-21.164, .082)


def support(source_dir):
    folders = [Path(source_dir)] if source_dir else [HERE/'shop_super62',
        HERE.parents[3]/'scau_studio/newcampus/day60/super62',
        HERE.parents[2]/'campus/day60/super62']
    folder = next((p for p in folders if (p/'shopgeom62.py').is_file()), None)
    if folder is None:
        raise FileNotFoundError('需要 S62.3 共用货品库，详见 shop.md。')
    files = [n+'.py' for n in SUPPORT]+['glyph62.json.gz']
    for name in files:
        if not (folder/name).is_file():
            raise FileNotFoundError(folder/name)
    # 复用自带的网格缓存，不污染奇康等其他场景的模块和配色表。
    old = {k:sys.modules.pop(k,None) for k in SUPPORT}
    no_cache = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    sys.path.insert(0,str(folder))
    try:
        api=import_module('checkout62')
        return api, sys.modules['shopgeom62']
    finally:
        sys.path.pop(0)
        sys.dont_write_bytecode = no_cache
        for k,mod in old.items():
            if mod is not None:
                sys.modules[k]=mod
            else:
                sys.modules.pop(k,None)


def component(name):
    spec = spec_from_file_location('ts13_'+name,HERE/('shop_'+name+'.py'))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# 灯罩、层板、卷边与玻璃分开。前场地板和木纹另配可调方向的纹理节点。
PALETTE = {
    '13店铜':('866541',.347,.248,.11), '13红字':('E07E56',.322,.11,.033,.893),
    '13墙漆':('545653',.63), '13门洞':('313532',.54), '13灰缝':('54595A',.52),
    '13雨石':('8E8C87',.22,.04,.32), '13沿边':('797A73',.33,.06,.12),
    '13水磨':('95938D',.31,.02,.15), '13石砖':('A49B8D',.27,.06,.14),
    '13深砖':('736F65',.31,.03,.14), '13墙砖':('E9EBDE',.31,.04,.15),
    '13浅木':('D3AF76',.37,.0,.09), '13木口':('B6834F',.39,.0,.14),
    '13木纹':('A88863',.37,.0,.12), '13奶白':('F0EBDA',.36,.02,.11),
    '13漆黑':('232626',.34,.23,.1), '13桦木':('BE945C',.42,.0,.13),
    '13顶暗':('383635',.68), '13管红':('A53322',.31,.26,.19),
    '13钛黑':('404748',.29,.53,.16), '13钛银':('B6B9B6',.26,.74,.24),
    '13钢镜':('C4CAC8',.18,.88,.24), '13喷砂':('919590',.43,.56,.14),
    '13灯铜':('B78846',.28,.63,.11), '13黑胶':('181D1E',.58),
    '13橱窗':('CCD8DD',.051,.16,.43), '13透片':('C8D9DE',.066,.2,.48), '13亚克力':('BDCED4',.108,.13,.22),
    '13乳罩':('FFEDB9',.28,.02,.21,3.9), '13筒芯':('FFF7DE',.3,0,0,6.4),
    '13黄芯':('FFD076',.25,.01,.13,4.7), '13白芯':('F2FCFF',.28,.0,.0,5.1),
    '13小字':('FFF5D2',.33,.04,.0,1.3), '13玉白':('F7F8F0',.24,.08,.26),
    '13漆黄':('E5B334',.26,.16,.33), '13漆白':('E6E5DE',.269,.19,.29),
    '13台灰':('AEACA4',.284,.28,.19), '13棚面':('EFE1CD',.78),
    '13棚边':('BDA991',.73), '13伞灰':('BFC0B8',.77), '13伞米':('D4D1C4',.78),
    '13麦黄':('E9BD65',.41), '13珊瑚':('D68665',.53), '13湛蓝':('4180A7',.35),
    '13青天':('87C8DF',.38), '13洋红':('C64D6F',.36), '13草青':('71AD72',.39),
    '13陶红':('8E3E35',.48), '13酒红':('773329',.45),
    '13叶缘':('AFB74C',.43), '13蒲绿':('6F953E',.46), '13青叶':('527036',.45),
    '13深叶':('385032',.51), '13朱叶':('A74D42',.47), '13黄叶':('D99749',.49),
    '13花泥':('473930',.77), '13帆布':('E2DECD',.63)
}


def finishes(sg):
    sg.PALETTE.update(PALETTE)
    for key in PALETTE:
        m=sg.material(key)
        if m.get('ts13'):
            continue
        m['ts13']=True
        nt=m.node_tree
        nd=nt.nodes
        wire=nt.links.new
        shader=nd.get('Principled BSDF')
        output=nd.get('Material Output')
        if key in ('13透片','13亚克力','13橱窗'):
            # 单片薄玻以视角控制镜面反射。透射视线不穿过厚铜色玻璃盒。
            passthrough=nd.new('ShaderNodeBsdfTransparent')
            passthrough.location=(-133,360)
            passthrough.inputs[0].default_value=(.991,.998,.995,1)
            f=nd.new('ShaderNodeFresnel')
            f.location=(-622,615)
            f.inputs['IOR'].default_value=1.516
            factor=nd.new('ShaderNodeMath')
            factor.location=(-377,615)
            factor.operation='MULTIPLY_ADD'
            factor.inputs[1].default_value=.251 if key=='13橱窗' else (.685 if key=='13透片' else .425)
            factor.inputs[2].default_value=.002 if key=='13橱窗' else (.017 if key=='13透片' else .011)
            glossy=nd.new('ShaderNodeBsdfAnisotropic')
            glossy.location=(-110,638)
            glossy.inputs['Color'].default_value=(.91,.952,.961,1.)
            glossy.inputs['Roughness'].default_value=.052 if key=='13透片' else .112
            mix=nd.new('ShaderNodeMixShader')
            mix.location=(138,440)
            wire(f.outputs[0],factor.inputs[0]);wire(factor.outputs[0],mix.inputs[0])
            wire(passthrough.outputs[0],mix.inputs[1]);wire(glossy.outputs[0],mix.inputs[2])
            wire(mix.outputs[0],output.inputs[0])
            if hasattr(m,'surface_render_method'):
                m.surface_render_method='DITHERED'
            continue
        lumber=key in ('13浅木','13木口','13木纹','13桦木')
        cloth=key in ('13伞米','13伞灰','13棚面','13棚边','13帆布')
        metal=key in ('13钛银','13钛黑','13台灰','13喷砂')
        stone=key in ('13沿边','13雨石','13水磨','13石砖','13深砖','13墙砖')
        if not (lumber or cloth or metal or stone):
            continue
        tex=nd.new('ShaderNodeTexCoord');tex.location=(-1150,20)
        stretch=nd.new('ShaderNodeVectorMath');stretch.location=(-930,36)
        stretch.operation='MULTIPLY'
        dims=((4.,168.,198.) if key in ('13木纹','13木口') else (130.,190.,3.45)) if lumber else (
            (430.,430.,537.) if cloth else ((570.,16.,445.) if metal else (88.,96.,72.)))
        stretch.inputs[1].default_value=dims
        wire(tex.outputs['Object'],stretch.inputs[0])
        noise=nd.new('ShaderNodeTexNoise');noise.location=(-705,33)
        noise.inputs['Scale'].default_value=1.38
        noise.inputs['Detail'].default_value=3.1
        noise.inputs['Roughness'].default_value=.661
        noise.inputs['Distortion'].default_value=.512 if lumber else .115
        wire(stretch.outputs[0],noise.inputs[0])
        shade=nd.new('ShaderNodeValToRGB');shade.location=(-462,253)
        base=sg.rgb(PALETTE[key][0]);change=.249 if lumber else (.112 if stone else .076)
        for k,t in enumerate((.246,.713)):
            e=shade.color_ramp.elements[k]
            e.position=t
            e.color=tuple(min(.985,(1+(2*k-1)*change)*q) for q in base[:3])+(1.,)
        wire(noise.outputs[0],shade.inputs[0]);wire(shade.outputs[0],shader.inputs['Base Color'])
        bump=nd.new('ShaderNodeBump');bump.location=(-275,-133)
        bump.inputs['Strength'].default_value=.21 if cloth else .129
        bump.inputs['Distance'].default_value=.00063 if cloth else (.00036 if lumber else .00018)
        wire(noise.outputs[0],bump.inputs['Height']);wire(bump.outputs[0],shader.inputs['Normal'])
        if cloth:
            shader.inputs['Sheen Weight'].default_value=.24


class Hall:
    def __init__(self, parent, source_dir):
        self.api, self.sg=support(source_dir)
        finishes(self.sg)
        self.site=self.api.Shop(parent,ORIGIN,YAW,1313)
        self.site.root.name='泰山 13 · 西亚兴安 · 入口、内装和外摆'
        self.site.anchor.name='泰山 13 · 西端基准 / +Y 朝超市内'
        self.G=self.sg.G
        self.service=component('service')
        self.rng=self.site.rng
        self.glyph=json.loads((HERE/'shop_type.json').read_text(encoding='utf8'))
        self.occupied=[]
        self.lights=[]
        self.goods=0

    def put(self, group, title, g, p=(0,0,0), yaw=0., key=None, parent=None, bevel=0):
        ob=self.site.put(group,title,g,p,yaw,parent,key)
        if bevel:
            edge=ob.modifiers.new('机加工圆边','BEVEL')
            edge.limit_method='ANGLE';edge.angle_limit=.608
            edge.segments=3;edge.width=bevel;edge.harden_normals=True
        return ob

    def text(self,g,string,p,h,k,width=None,depth=0):
        # 只生成可读文字。字形几何独立于原图，留白字符单独计算。
        advance=[.325 if c==' ' else (.615 if c.isascii() else 1.) for c in string]
        total=sum(advance)
        scale=min(h,width/total) if width else h
        x,y,z=p
        x-=total*scale*.5
        for ch,step in zip(string,advance):
            if ch!=' ':
                v,faces=self.glyph[ch]
                xy=[(x+(.063+.874*a*.0001)*scale*step,y,z+(.0001*b-.5)*scale*.917) for a,b in v]
                if depth:
                    g.piece(xy+[(u,v+depth,w) for u,v,w in xy],faces,k)
                else:
                    g.piece(xy,[f for f in faces if max(f)<len(v)],k)
            x+=step*scale
        g.labels.append(string)

    def panel(self,g,p,w,h,d,k,rad=.012):
        g.round(p,(w,h,d),rad,k,4,r=self.sg.FACE,ch=min(.0031,d*.28))

    def light(self, label, at, target, energy, size, tone=(1.,.866,.698), height=None):
        data=bpy.data.lights.new('泰山 13 · '+label,'AREA')
        data.energy=energy
        data.color=tone
        data.shape='RECTANGLE' if height else 'DISK'
        data.size=size
        if height:
            data.size_y=height
        ob=bpy.data.objects.new(data.name,data)
        self.site.group('90 · 店面照明').objects.link(ob)
        ob.parent=self.site.anchor
        ob.location=at
        ob.rotation_euler=(Vector(target)-Vector(at)).to_track_quat('-Z','Y').to_euler()
        ob.visible_glossy=False
        ob.visible_transmission=False
        self.lights.append(ob)

    def zone(self,label,xlo,xhi,ylo,yhi,height):
        self.occupied.append((label,xlo,xhi,ylo,yhi,height))

    def finish(self):
        s=self.site
        for key,group in s.groups.items():
            group.name='泰山13 / '+key
        for o in s.root.all_objects:
            if o.name.startswith('S62 · '):
                o.name='泰山13 / '+o.name[6:]
            o['site']='ts-shop-13'
        s.root['origin_m']=ORIGIN
        s.root['reference']='校方 2022 年导览 280/283/285，商品库 S62.3，价签和分区为陈列推定'
        s.root['shop_stock_units']=sum(item['units'] for item in s.stock)+self.goods
        s.root['shop_groups']=len(s.stock)
        s.root['shop_skus']=len(set(item['item'] for item in s.stock))
        s.root['lamp_count']=len(self.lights)
        s.root['envelopes']=json.dumps(self.occupied,ensure_ascii=False)
        s.root['headroom_mm']=round(min([item['headroom'] for item in s.stock],default=0)*1000,2)
        print('TS13',s.root.name,{k:v for k,v in s.root.items() if k not in ('envelopes','origin_m')},flush=True)
        return s.root


def build(parent, source_dir=None):
    """将现场细部加入 parent；避免重复调用。返回带统计信息的独立集合。"""
    hall=Hall(parent,source_dir)
    for name in ('space','stock','service','cafe','foyer'):
        component(name).build(hall)
    component('weather').apply(parent,hall.sg)
    # 共享网格跟随站点根移动。独立预览可以直接挂在世界坐标下。
    root=next((p for p in parent.objects if p.type=='EMPTY' and p.get('site')=='ts-shop-13' and p.get('parcel')),None)
    if root:
        bpy.context.view_layer.update()
        hall.site.anchor.parent=root
        hall.site.anchor.matrix_parent_inverse=root.matrix_world.inverted()
    return hall.finish()
