# SPDX-License-Identifier: GPL-3.0-only
"""Local material layers in metres for the administrative hall and Wushan gate.
Run after gate_finesse, planters and corrections. No mesh or camera edits.
"""
import bpy
from architecture import rgb

class Layer:
    def __init__(self, mat):
        self.bname=mat.name
        self.t = mat.node_tree
        self.nodes = self.t.nodes
        self.b = next((n for n in self.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        self.left = max(n.location.x for n in self.nodes) + 420
        self.rows = {}
        self.local = self.node('TexCoord', 0, '米制 · 局部').outputs['Object']
        xyz = self.node('SeparateXYZ', 1, '标高')
        self.link(self.local, xyz.inputs[0])
        self.x, self.y, self.z = xyz.outputs
        self.geo = self.node('NewGeometry', 0, '世界坐标与分片').outputs

    def node(self, kind, col, label=''):
        n = self.nodes.new('ShaderNode' + kind)
        n.label = label
        n.location = self.left + col * 255, 650 - self.rows.get(col, 0)
        self.rows[col] = self.rows.get(col, 0) + (460 if kind in ('TexNoise','NewGeometry') else 270)
        return n

    def link(self, val, socket):
        if hasattr(val, 'node'):
            self.t.links.new(val, socket)
        else:
            socket.default_value = val

    def calc(self, op, col, *values):
        n = self.node('Math', col)
        n.operation = op
        for i, value in enumerate(values):
            self.link(value, n.inputs[i])
        return n.outputs[0]

    def remap(self, f, a, b, lo, hi, col, label=''):
        n = self.node('MapRange', col, label)
        for i, value in enumerate((f,a,b,lo,hi)):
            self.link(value, n.inputs[i])
        n.clamp = True
        return n.outputs[0]

    def noise(self, scales, detail, col, label, world=False):
        vec = self.geo['Position'] if world else self.local
        scale = scales
        if isinstance(scales, tuple):
            mul = self.node('VectorMath', col-1)
            mul.operation = 'MULTIPLY'
            self.link(vec, mul.inputs[0])
            mul.inputs[1].default_value = scales
            vec, scale = mul.outputs[0], 1
        n = self.node('TexNoise', col, label)
        self.link(vec, n.inputs[0])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = .61
        return n.outputs['Fac']

    def ramp(self, f, points, col, label=''):
        n = self.node('ValToRGB', col, label)
        n.width = 224
        r = n.color_ramp
        start, end = r.elements
        for i, (pos, value) in enumerate(points):
            e = start if not i else end if i == len(points)-1 else r.elements.new(pos)
            e.position = pos
            e.color = rgb(value) if isinstance(value, str) else (*value, 1) if isinstance(value,tuple) else (value,)*3+(1,)
        self.link(f, n.inputs[0])
        return n.outputs[0]

    def coat(self, tint, factor, col, label, socket=None, mode='MULTIPLY'):
        slot = self.b.inputs['Base Color'] if socket is None else socket
        n = self.node('MixRGB', col, label)
        n.blend_type = mode
        self.link(factor, n.inputs[0])
        self.link(slot.links[0].from_socket if slot.is_linked else tuple(slot.default_value), n.inputs[1])
        self.link(rgb(tint) if isinstance(tint,str) else tint, n.inputs[2])
        self.link(n.outputs[0], slot)

    def grit(self, fac, amount, dist, col):
        n = self.node('Bump', col, '细粒起伏')
        s = self.b.inputs['Normal']
        if s.is_linked:
            self.link(s.links[0].from_socket, n.inputs['Normal'])
        self.link(fac,n.inputs['Height'])
        n.inputs['Strength'].default_value = amount
        n.inputs['Distance'].default_value = dist
        self.link(n.outputs[0], s)

    def finish(self):
        # Keep original node wiring editable, with the new layers before the closures.
        end = self.left + (max(self.rows)+1)*255
        final = [n for n in self.nodes if n.type.startswith('BSDF_') or
                 n.bl_idname.startswith('ShaderNodeBsdf') or n.type in ('MIX_SHADER','OUTPUT_MATERIAL')]
        shift = end - min(n.location.x for n in final)
        for n in final:
            n.location.x += shift

def roof(s):
    # Main roof runs from +40.92 to +48.21. Lower roofs retain a lighter glaze.
    patch = s.noise((.48,.19,.22), 3.3, 2, '修补釉色')
    roll = s.noise((3.7,.23,.4), 2.1, 2, '顺坡雨洗')
    tile = s.calc('MULTIPLY_ADD', 3, roll, .64, patch)
    tint = s.ramp(tile, [(.39,(.19,.25,.27)),(.65,(.28,.345,.39)),(.83,(.397,.46,.52)),(1.,(.65,.62,.55))],4,'青绿釉 · 阴阳面')
    s.coat(tint, s.remap(s.z,31,40.5,.68,1,3,'大屋面'),5,'主檐与副檐')
    s.link(s.remap(patch,.32,.67,.39,.28,3),s.b.inputs['Roughness'])
    s.link(s.remap(roll,.32,.71,.053,.17,4),s.b.inputs['Coat Weight'])
    s.b.inputs['Specular IOR Level'].default_value = .24
    s.b.inputs['Coat Roughness'].default_value = .32

def glass(s):
    spec = next(n for n in s.nodes if n.bl_idname == 'ShaderNodeBsdfAnisotropic')
    sheet = next(n for n in s.nodes if n.type == 'BSDF_TRANSPARENT')
    run = s.noise((7.3,6.4,1.15),2.6,2,'雨水细迹')
    dust = s.remap(run,.50,.70,0,.087,3,'浅尘')
    seed=s.geo['Random Per Island']
    fac = s.calc('MULTIPLY_ADD',4,seed,.278,dust)
    # Vary coating at pane boundaries, preserving the window's Fresnel response.
    fres=next(n for n in s.nodes if n.bl_idname=='ShaderNodeFresnel')
    combine=next(n for n in s.nodes if n.type=='MIX_SHADER')
    coat=s.ramp(seed,[(0,.06),(.22,.105),(.64,.185),(.9,.26),(1.,.4)],5,'镀膜批次')
    coeff=s.calc('MULTIPLY',6,coat,.33 if '厅门' in s.bname else 1.)
    s.link(s.calc('MULTIPLY_ADD',8,s.calc('SUBTRACT',7,1.,coeff),fres.outputs[0],coeff),combine.inputs[0])
    sky=s.ramp(seed,[(0,'e2e6df'),(.39,'c3e3ec'),(.72,'afcfee'),(1.,'d9e6fb')],4,'反射色')
    s.coat(sky,.81,5,'玻璃涂层',spec.inputs['Color'])
    s.coat('A4ADA3',fac,5,'分片透射',sheet.inputs[0])
    s.coat('909891',fac,5,'反射散射',spec.inputs['Color'])
    s.link(s.calc('MULTIPLY_ADD',5,fac,.41,spec.inputs['Roughness'].default_value),spec.inputs['Roughness'])

def plaza(s):
    patch = s.noise((.46,.30,.24), 4, 2, '石面旧水斑')
    edge = s.remap(s.calc('ABSOLUTE',2,s.x),7.6,11.3,.04,.52,3,'近路牙积尘')
    flag = s.calc('ABSOLUTE',3,s.calc('ADD',2,s.y,56))
    d = s.calc('MAXIMUM',5,s.calc('SUBTRACT',4,flag,2.05),
               s.calc('SUBTRACT',4,s.calc('ABSOLUTE',2,s.x),2.75))
    foot = s.remap(d,.015,.36,.65,0,6,'旗台底边')
    stone = s.ramp(patch,[(.22,'8A8170'),(.4,'CEC6B7'),(.53,'F5F4EC'),(.67,(1.13,1.12,1.1))],3,'边缘褪色')
    s.coat(stone,.54,4,'散斑')
    s.coat('9D9073',s.calc('MULTIPLY',8,s.calc('MAXIMUM',7,edge,foot),
                           s.remap(patch,.33,.69,1,.1,4)),9,'旗台与路牙下沿')

def gate(s, part):
    # Retain the earlier gate shader's real-scale mineral and run-off textures.
    patch = next(n for n in s.nodes if n.label=='石材底色').outputs[0]
    run = s.noise((4.5,5.3,.81),3.8,2,'铁质渗出')
    val = s.calc('MULTIPLY_ADD',3,patch,.56,run)
    oxide = s.ramp(val,[(.39,'84512E'),(.61,'A56130'),(.724,'BC884D'),(.80,'EFD7B0'),(.86,'FFFFFF')],4,'褐铁矿晕')
    if part=='柱':
        shifted = s.calc('SUBTRACT',2,s.z,1.276)
        # Distance below each joint, on shafts only.
        gap = s.calc('FLOORED_MODULO',4,s.calc('MULTIPLY',3,shifted,-1),1.5)
        crust = s.remap(gap,.004,.216,.78,0,5,'石缝下沿')
        crust = s.calc('MULTIPLY',6,crust,s.remap(s.z,1.08,1.276,0,1,3))
        soil = s.remap(s.z,.12,1.61,.94,0,3,'柱脚返潮')
        top = s.remap(s.z,6.65,10.28,.085,.36,3)
        amount = s.calc('MAXIMUM',7,crust,s.calc('MAXIMUM',5,soil,top))
    elif part=='梁':
        # Local height under the central plaque and below the two side canopies.
        x = s.calc('ABSOLUTE',2,s.x)
        h = s.calc('MULTIPLY_ADD',4,s.calc('GREATER_THAN',3,x,4.25),1.392,s.z)
        h = s.calc('MULTIPLY_ADD',5,s.calc('GREATER_THAN',3,x,9.30),1.242,h)
        amount = s.ramp(s.remap(h,8.1,11.4,0,1,6),[(0,.16),(.14,.39),(.224,.98),(.264,.35),
                          (.42,.115),(.561,.57),(.603,.29),(.746,.15),(.881,.6),(1,.23)],7,'线脚下方与额枋下沿')
    else:
        amount = s.remap(s.z,.25,1.96,.8,.24,3,'石座晕染')
    s.coat(oxide,amount,8,'局部氧化')
    if part == '梁':
        thin = s.noise((16,17,1.8),2,3,'沉积水线')
        s.coat('AC8A56',s.calc('MULTIPLY',9,amount,s.remap(thin,.53,.68,0,.46,4)),10,'不连续雨丝')

def paint(s):
    # Local loss of gloss in the gold lacquer. Preserve the darker return edges.
    flakes = s.noise(23.5,2.8,2,'漆层磨失')
    f = s.remap(flakes,.55,.755,0,1,3)
    s.coat('98652D',s.calc('MULTIPLY',4,f,.58),5,'旧金漆')
    s.link(s.remap(f,.02,.99,.795,.49,4),s.b.inputs['Metallic'])
    s.link(s.remap(f,.02,.99,.19,.03,4),s.b.inputs['Coat Weight'])

def stone(s, is_pot):
    # World noise varies across linked instances, the splash zone stays local.
    gran = s.noise(71 if is_pot else 48, 2.5, 1, '麻石晶粒',True)
    spot = s.noise((13.9,14.2,4.3) if is_pot else 7.6,3.2,2,'垂泪' if is_pot else '岩斑',True)
    clr = s.ramp(gran,[(.22,'3E362B'),(.37,'797062'),(.493,'A39D8F'),(.62,'CAC5B6'),(.82,'EEEDE3')],3,'花岗岩黑白斑晶')
    if is_pot:
        # Suppress the paving joints in the original concrete scan.
        s.coat('BAA481',.88,4,'米黄水磨石',mode='MIX')
        s.coat(clr,.21,5,'钵体石粒',mode='MIX')
        for bump in s.nodes:
            if bump.type=='BUMP': bump.inputs['Distance'].default_value=.0007
        splash = s.ramp(s.remap(s.z,0,.465,0,1,2),[(0,.88),(.178,.82),(.36,.28),(.642,.18),(.87,.41),(.96,.61),(1,.21)],3,'盆沿与钵足')
    else:
        s.coat(clr,.72,4,'石英与云母',mode='MIX')
        splash = s.remap(s.z,.044,.213,.95,.05,3,'接地积泥')
    s.coat(s.ramp(spot,[(.22,'74614D'),(.43,'D5CEBD'),(.65,(1.17,1.19,1.21))],4),.48,6,'矿脉')
    s.coat('795131',s.calc('MULTIPLY',5,splash,s.remap(spot,.28,.65,1,.18,4)),7,'泥水与尘土')
    s.link(s.remap(gran,.31,.69,.86,.54,5),s.b.inputs['Roughness'])
    s.b.inputs['Specular IOR Level'].default_value=.34
    s.grit(gran,.42,.0026 if not is_pot else .00102,6)

def apply(common):
    changed = {}
    for ob in common.all_objects:
        if ob.type!='MESH' or not ob.name.startswith(('行政楼｜','牌坊门｜','前庭 ·','圆形路障','翻沿花钵','石墩 · 南广场')):
            continue
        for i, src in enumerate(ob.data.materials):
            if not src or src.get('七轮材质'): continue
            key = src.name.split(' | ')[-1].split(' · 实景复校')[0]
            fn, args = None, ()
            if ob.name.startswith('行政楼｜'):
                if key in ('绿釉筒瓦','绿釉板瓦','压脊瓦','老化瓦'): fn=roof
                elif key in ('办公净窗','厅窗钴灰','厅窗暖灰','厅窗浅蓝','厅门净玻'): fn=glass
            elif ob.name.startswith('牌坊门｜'):
                if key=='金漆': fn=paint
                elif src.name.startswith('茶山 | ') and key in ('剁斧花岗石','带锈石','浮雕石','乳白石漆'):
                    part = '柱' if '石柱与柱础' in ob.name else '梁' if '梁与额枋' in ob.name else '座'
                    fn,args=gate,(part,)
            elif key=='花岗岩 · 浅色步道': fn=plaza
            elif key in ('花钵 · 米色石料','路障球 · 浅灰麻石','南广场 · 圆形石墩'):
                fn,args=stone,('花钵' in key,)
            if fn is None: continue
            k = (src.name,args)
            if k not in changed:
                m=src.copy()
                m.name='五山 · '+key+(' · '+args[0] if args and fn==gate else '')+' · 风化'
                m['七轮材质']=True
                shader=Layer(m)
                fn(shader,*args)
                shader.finish()
                changed[k]=m
            ob.data.materials[i]=changed[k]
    return changed
