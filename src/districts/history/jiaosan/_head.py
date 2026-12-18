# SPDX-License-Identifier: GPL-3.0-only
"""华南农业大学第三教学楼。程序化材质、网格和标识。"""
import bpy, math, os, sys, random
from math import sin, cos, pi, atan2, hypot, radians
from mathutils import Vector


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

# ----------------------------------------------------------------------------
# 写实级程序化材质
# ----------------------------------------------------------------------------
def srgb(h):
    return tuple(((int(h[k:k+2], 16) / 255 + .055) / 1.055) ** 2.4 for k in (0, 2, 4)) + (1.,)

MAT_SPEC = {
    # 建筑砖石与瓷砖（对照实拍白天照片精准校色：暖砖红/粉陶红面砖 + 淡灰绿腰线砖 + 暖白釉条砖）
    'white_plaster': dict(kind='plain', c='E9E6DD', rough=0.72, bump=0.14),
    'white_frame': dict(kind='plain', c='EFEDE6', rough=0.55, bump=0.06),
    'glass_block': dict(kind='glass', c='C8D6D2', rough=0.22, trans=0.75),
    'floor_border': dict(kind='plain', c='3E4446', rough=0.35, bump=0.05),
    'door_blue': dict(kind='plain', c='9FB2B0', rough=0.42, bump=0.06),
    'door_grey': dict(kind='plain', c='B9BEBB', rough=0.45, bump=0.06),
    'steel_rail': dict(kind='metal', c='A1A2A0', rough=0.235, metal=0.83),
    'desk_wood': dict(kind='plain', c='945929', rough=0.42, bump=0.15),
    'desk_wood2': dict(kind='plain', c='814825', rough=0.45, bump=0.15),
    'chalkboard': dict(kind='plain', c='1E3A30', rough=0.62, bump=0.05),
    'screen_white': dict(kind='emit', c='DDE8E4', strength=0.6),
    'asphalt_dry':  dict(kind='plain', c='4A4C50', rough=0.86, bump=0.25, dirt=True),
    'curtain_grey': dict(kind='plain', c='9AA3A8', rough=0.9, bump=0.1),
    'pipe_red': dict(kind='plain', c='B5352C', rough=0.42),
    'pipe_blue': dict(kind='plain', c='2E5FA8', rough=0.42),
    'round_lamp': dict(kind='emit', c='FFF3DA', strength=9),
    'glass_strip': dict(kind='glass', c='728A93', rough=0.055, trans=0.44),
    'glass_green': dict(kind='glass', c='9CC4AA', rough=0.06, trans=0.7),
    'sign_gold': dict(kind='plain', c='C9A24A', rough=0.5, bump=0.05),
    'stone_beige': dict(kind='plain', c='B9A98E', rough=0.8, bump=0.3),
    # ---- v3 精细化新增 ----
    'glass_blue':    dict(kind='glass', c='A9BBC0', rough=0.055, trans=0.84),
    'glassblock':    dict(kind='glassblock', c='C6D6D0', rough=0.08, trans=0.8),
    'green_frame':   dict(kind='plain', c='3D6A4C', rough=0.40, bump=0.05),
    'nosing_dark':   dict(kind='plain', c='26282A', rough=0.62, bump=0.08),
    'tile_beige':    dict(kind='brick', c1='D9CFB8', c2='CFC5AD', mortar='B8AE97', bw=0.06, rh=0.06, rough=0.22, bump=0.30, coat=0.30, ao=0.28),
    'granite_white': dict(kind='plain', c='D6D2C8', rough=0.42, bump=0.22, dirt=True),
    'scooter_blue':  dict(kind='plain', c='2F6FC4', rough=0.30),
    'scooter_yellow':dict(kind='plain', c='F0C01E', rough=0.30),
    'scooter_grey':  dict(kind='plain', c='8C9195', rough=0.32),
    'bin_blue':      dict(kind='plain', c='2456A8', rough=0.45),
    'bin_green':     dict(kind='plain', c='2E8B57', rough=0.45),
    'pole_dark':     dict(kind='metal', c='3C4044', rough=0.42, metal=0.6),
    'lamp_lens':     dict(kind='plain', c='F2F4F0', rough=0.2),
    'hedge':         dict(kind='plain', c='3A5E2A', rough=0.92, bump=0.6, dirt=True),
    'road_white':    dict(kind='plain', c='D8D6CE', rough=0.6),
    'road_yellow':   dict(kind='plain', c='D8B52A', rough=0.6),
    'tank_steel':    dict(kind='plain', c='9EA6AA', rough=0.5, bump=0.1),
    'fan_blade':     dict(kind='plain', c='6B4A2E', rough=0.5),
    'pvc_white':     dict(kind='plain', c='E6E6E2', rough=0.35),
    'brick_tile': dict(kind='brick', c1='A6574A', c2='8E463A', mortar='6B5147', bw=0.075, rh=0.075, rough=0.5, bump=0.4, ao=0.3),
    'red_brick':    dict(kind='brick', c1='BC7964', c2='99594A', mortar='C9C0B7', bw=0.198, rh=0.062, rough=0.38, bump=0.42, coat=0.16, ao=0.32, tile_var=0.04, mortar_sz=0.0016),
    'white_tile':   dict(kind='brick', c1='DFDDD4', c2='D2CFC6', mortar='7E7B74', bw=0.055, rh=0.105, rough=0.16, bump=0.42, coat=0.45, ao=0.30, tile_var=0.07, mortar_sz=0.00165),
    'white_mosaic': dict(kind='brick', c1='DDDAD0', c2='D0CCC1', mortar='A6A299', bw=0.055, rh=0.055, rough=0.17, bump=0.42, coat=0.42, ao=0.32, tile_var=0.08, mortar_sz=0.0016),
    'sage_tile':    dict(kind='brick', c1='789488', c2='688378', mortar='9BA59E', bw=0.06, rh=0.06, rough=0.18, bump=0.36, coat=0.42, ao=0.28, mortar_sz=0.0016),
    'court_brick':  dict(kind='brick', c1='65483B', c2='765749', mortar='8B837D', bw=0.22, rh=0.11, rough=0.58, bump=0.45, coat=0.06, ao=0.38),
    'plaza_tile':   dict(kind='brick', c1='CCC7BE', c2='B8B1A8', mortar='6E6962', bw=0.14, rh=0.14, rough=0.52, bump=0.38, coat=0.08, ao=0.34),
    'plaza_red':    dict(kind='brick', c1='B46C62', c2='9E5A50', mortar='6E625B', bw=0.14, rh=0.14, rough=0.52, bump=0.38, coat=0.08, ao=0.34),
    'amber_glass':  dict(kind='glass', c='B89A52', rough=0.32, trans=0.68),
    'floor_tile':   dict(kind='wet_tile', c1='D6D1C2', c2='D0C9BB', mortar='787267', bw=0.60, rh=0.60, rough=0.134, bump=0.06, coat=0.63, ao=0.32, wet=0.07),
    'floor_grey':   dict(kind='wet_tile', c1='C8C6BE', c2='BAB8AF', mortar='7A7870', bw=0.50, rh=0.50, rough=0.34, bump=0.22, coat=0.20, ao=0.30, wet=0.30),
    'room_floor':   dict(kind='brick', c1='D6D1C2', c2='CBC6B5', mortar='847E70', bw=0.60, rh=0.60, rough=0.28, bump=0.18, ao=0.25),
    'bath_tile':    dict(kind='brick', c1='E4E0D2', c2='D8D3C2', mortar='8A8678', bw=0.15, rh=0.15, rough=0.22, bump=0.30, coat=0.30),
    'bath_floor':   dict(kind='brick', c1='B5AF9E', c2='A59F8E', mortar='746E60', bw=0.10, rh=0.10, rough=0.42, bump=0.30),
    'terrazzo':     dict(kind='terrazzo', c='CEC4AE', rough=0.20, bump=0.10, ao=0.30),
    'plaster':      dict(kind='plain', c='ECEAE2', rough=0.80, bump=0.14, ao=0.36),
    'plaster_old':  dict(kind='plain', c='E8E5DC', rough=0.84, bump=0.16, dirt=True, ao=0.38),
    'ceiling':      dict(kind='plain', c='EEEDE6', rough=0.85, bump=0.10, ao=0.34),
    'concrete':     dict(kind='plain', c='ACA9A1', rough=0.86, bump=0.25, dirt=True, ao=0.42),
    'paving':       dict(kind='wet_paver', c1='8E8980', c2='7A756D', mortar='524E49', bw=0.20, rh=0.10, rough=0.55, bump=0.40, ao=0.35),
    'asphalt':      dict(kind='wet_asphalt', c='383A3E', rough=0.55, bump=0.35),
    'grass':        dict(kind='plain', c='385728', rough=0.95, bump=0.45, dirt=True),
    'foliage':      dict(kind='plain', c='2D4D22', rough=0.82, bump=0.55, dirt=True, ao=0.30),
    'foliage_lt':   dict(kind='plain', c='43682D', rough=0.80, bump=0.55, dirt=True, ao=0.25),
    'bark':         dict(kind='plain', c='524335', rough=0.92, bump=0.45),
    'bark_white':   dict(kind='plain', c='DCDAD2', rough=0.88, bump=0.38, dirt=True),
    # 金属与栏杆
    'rail_dark':    dict(kind='metal', c='272B2E', rough=0.36, metal=0.68),
    'galvanized':   dict(kind='galvanized', c='B0B5B8', rough=0.34, metal=0.88),
    'metal_white':  dict(kind='metal', c='DFDDD4', rough=0.38, metal=0.22),
    'pvc_white':    dict(kind='plain', c='E4E2D8', rough=0.32, bump=0.05, dirt=True, ao=0.35),
    'aluminium':    dict(kind='metal', c='D6D7D0', rough=0.28, metal=0.78),
    'steel':        dict(kind='metal', c='C4C8CB', rough=0.20, metal=0.94),
    'fire_pipe':    dict(kind='plain', c='A63434', rough=0.42, bump=0.12, dirt=True, ao=0.35),
    'mirror':       dict(kind='metal', c='D8DCDE', rough=0.03, metal=1.0),
    # 玻璃
    'glass':        dict(kind='glass', c='D6E6E8', rough=0.015, trans=1.0),
    'clear_day': dict(kind='glass',c='E8F0F6',rough=.04,trans=.99),
    'glass_room':   dict(kind='glass', c='C5D1CF', rough=0.06, trans=0.92),
    'glass_frosted':dict(kind='glass', c='DCE4E2', rough=0.38, trans=0.86),
    'glass_dark':   dict(kind='glass', c='3A4B52', rough=0.05, trans=0.42),
    # 门窗与木塑家具
    'door_white':   dict(kind='plain', c='E0DDD3', rough=0.48, bump=0.08, ao=0.30),
    'door_cream':   dict(kind='plain', c='D8CCB4', rough=0.42, bump=0.10, dirt=True, ao=0.35),
    'door_wood':    dict(kind='plain', c='D5BF96', rough=0.44, bump=0.14),
    'wood':         dict(kind='plain', c='BC966A', rough=0.50, bump=0.18),
    'wood_dark':    dict(kind='plain', c='826342', rough=0.52),
    'drawer_blue':  dict(kind='plain', c='78A2C2', rough=0.42),
    'bed_white':    dict(kind='metal', c='E2E0D8', rough=0.38, metal=0.2),
    'fabric_blue':  dict(kind='plain', c='4E7CA8', rough=0.9),
    'fabric_grey':  dict(kind='plain', c='B8BCC0', rough=0.9),
    'fabric_white': dict(kind='plain', c='E6E4DC', rough=0.9),
    'fabric_dark':  dict(kind='plain', c='2E3A48', rough=0.9),
    'fabric_green': dict(kind='plain', c='2E9E7A', rough=0.9),
    'mattress':     dict(kind='plain', c='DCD8CC', rough=0.9),
    # 发光材质
    'emit_warm':    dict(kind='emit', c='FFE8C2', strength=0.68),
    'emit_cool':    dict(kind='emit', c='EBF4FF', strength=5),
    'emit_lobby':   dict(kind='emit', c='F5F9FF', strength=44),
    'emit_green':   dict(kind='emit', c='1FE05E', strength=16),
    'emit_shed':    dict(kind='emit', c='F4FFF7', strength=26),
    'emit_bg_win':  dict(kind='emit', c='FFE0B2', strength=4.5),
    # 标识与海报
    'sign_red':     dict(kind='plain', c='B2222C', rough=0.38),
    'sign_white':   dict(kind='plain', c='EFECE4', rough=0.40),
    'sign_blue':    dict(kind='plain', c='1C569C', rough=0.38),
    'sign_yellow':  dict(kind='plain', c='DFBE42', rough=0.42),
    'sign_green':   dict(kind='plain', c='337D4C', rough=0.42),
    'planter_blue': dict(kind='plain', c='52668A', rough=0.52, bump=0.14, dirt=True),
    'poster_mix':   dict(kind='poster', c='EAE4D8', rough=0.22),
    'poster_pink':  dict(kind='plain', c='DFB8C0', rough=0.28, dirt=True),
    'blue_plastic': dict(kind='glass', c='4695D4', rough=0.12, trans=0.72),
    'red_plastic':  dict(kind='plain', c='BD261C', rough=0.34, dirt=True),
    'green_shed':   dict(kind='corrugated', c='268E52', rough=0.38),
    'appliance':    dict(kind='plain', c='C8CCCE', rough=0.32, bump=0.05),
    'black':        dict(kind='plain', c='16181A', rough=0.55),
    'tire':         dict(kind='plain', c='141517', rough=0.78, bump=0.25),
    'tv_black':     dict(kind='plain', c='101214', rough=0.12),
    'curtain':      dict(kind='curtain', c1='D8C2C2', c2='B9999C', rough=0.88),
    'screen':       dict(kind='plain', c='2B3138', rough=0.18),
}

_mats = {}

def _node(nodes, links, kind, x, y, **kw):
    n = nodes.new(kind)
    n.location = (x, y)
    for k, v in kw.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
    return n

def _apply_ao(nodes, links, bsdf, col_out, ao_amt=0.35, ao_dist=0.45):
    if ao_amt <= 0:
        links.new(col_out, bsdf.inputs['Base Color'])
        return
    ao = _node(nodes, links, 'ShaderNodeAmbientOcclusion', -220, 320)
    ao.samples = 8
    ao.inputs['Distance'].default_value = ao_dist
    ramp = _node(nodes, links, 'ShaderNodeValToRGB', -40, 320)
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = (1.0 - ao_amt, 1.0 - ao_amt * 1.05, 1.0 - ao_amt * 1.08, 1)
    ramp.color_ramp.elements[1].position = 0.92
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(ao.outputs['AO'], ramp.inputs['Fac'])
    mix_ao = _node(nodes, links, 'ShaderNodeMixRGB', 140, 180)
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs['Fac'].default_value = 1.0
    links.new(col_out, mix_ao.inputs['Color1'])
    links.new(ramp.outputs['Color'], mix_ao.inputs['Color2'])
    links.new(mix_ao.outputs['Color'], bsdf.inputs['Base Color'])

def mat(name):
    if name in _mats:
        return _mats[name]
    spec = MAT_SPEC[name]
    m = bpy.data.materials.new('HS|' + name)
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    kind = spec['kind']
    c = srgb(spec['c']) if 'c' in spec else srgb(spec['c1'])
    m.diffuse_color = c
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = spec.get('rough', 0.5)
    bsdf.inputs['Metallic'].default_value = spec.get('metal', 0.0)

    if kind == 'emit':
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = spec.get('strength', 5)
        _mats[name] = m
        return m

    tc = _node(nodes, links, 'ShaderNodeTexCoord', -1400, 0)
    uvn = tc.outputs['UV']
    obj = tc.outputs['Object']

    if name=='plaza_red':
        # Rotate the street grid 45 degrees. Alternate two-cell pavers on diagonal pairs.
        def op(mode,a,b=0):
            n=nodes.new('ShaderNodeMath')
            n.operation=mode
            for socket,val in zip(n.inputs,[a,b]):
                if isinstance(val,(int,float)):socket.default_value=val
                else:links.new(val,socket)
            return n.outputs[0]
        sep=nodes.new('ShaderNodeSeparateXYZ')
        links.new(uvn,sep.inputs[0])
        x,y=sep.outputs[:2]
        u=op('MULTIPLY',op('ADD',x,y),7.071068)
        v=op('MULTIPLY',op('SUBTRACT',x,y),7.071068)
        i,j=op('FLOOR',u),op('FLOOR',v)
        k=op('FLOORED_MODULO',op('SUBTRACT',i,j),4)
        flag=op('LESS_THAN',k,2)
        def choose(a,b):return op('ADD',b,op('MULTIPLY',flag,op('SUBTRACT',a,b)))
        X=choose(op('ADD',u,j),op('ADD',v,i))
        # Even cell index aligns long edges regardless of row.
        X=op('ADD',X,op('SUBTRACT',1,flag))
        Y=choose(v,u)
        uv=nodes.new('ShaderNodeCombineXYZ')
        links.new(X,uv.inputs[0]);links.new(Y,uv.inputs[1])
        uvn=uv.outputs[0]
        spec=dict(spec,bw=2.,rh=1.,mortar_sz=.027,c1='A36550',c2='75483A',mortar='B1A18F')
    if kind in ('brick', 'wet_tile', 'wet_paver'):
        br = _node(nodes, links, 'ShaderNodeTexBrick', -920, 220)
        br.offset = 0.5 if name in ('red_brick','court_brick','paving') else 0.0
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value = spec['bw']
        br.inputs['Row Height'].default_value = spec['rh']
        br.inputs['Mortar Size'].default_value = spec.get('mortar_sz', 0.0038)
        br.inputs['Mortar Smooth'].default_value = 0.28
        br.inputs['Bias'].default_value = 0.0
        br.inputs['Color1'].default_value = srgb(spec['c1'])
        br.inputs['Color2'].default_value = srgb(spec['c2'])
        br.inputs['Mortar'].default_value = srgb(spec['mortar'])
        links.new(uvn, br.inputs['Vector'])

        # 宏观脏污/水渍噪波
        nz = _node(nodes, links, 'ShaderNodeTexNoise', -920, -240)
        nz.inputs['Scale'].default_value = 0.45 if kind == 'wet_paver' else 0.72
        nz.inputs['Detail'].default_value = 7.0
        nz.inputs['Roughness'].default_value = 0.62
        links.new(obj if kind == 'wet_paver' else uvn, nz.inputs['Vector'])

        # 细微表面质感噪波
        nz2 = _node(nodes, links, 'ShaderNodeTexNoise', -920, -480)
        nz2.inputs['Scale'].default_value = 6.5
        nz2.inputs['Detail'].default_value = 6.0
        links.new(uvn, nz2.inputs['Vector'])

        ramp = _node(nodes, links, 'ShaderNodeValToRGB', -650, -220)
        ramp.color_ramp.elements[0].position = 0.30
        ramp.color_ramp.elements[0].color = srgb('62584F')
        ramp.color_ramp.elements[1].position = 0.68
        ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        links.new(nz.outputs['Fac'], ramp.inputs['Fac'])

        mix = _node(nodes, links, 'ShaderNodeMixRGB', -400, 140)
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Fac'].default_value = 0.13 if kind in ('wet_tile', 'wet_paver') else 0.25
        links.new(br.outputs['Color'], mix.inputs['Color1'])
        links.new(ramp.outputs['Color'], mix.inputs['Color2'])

        if kind == 'wet_paver':
            # 雨后积水处略深且压暗色泽
            pud_ramp = _node(nodes, links, 'ShaderNodeValToRGB', -650, -480)
            pud_ramp.color_ramp.elements[0].position = 0.44
            pud_ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
            pud_ramp.color_ramp.elements[1].position = 0.56
            pud_ramp.color_ramp.elements[1].color = (0.62, 0.62, 0.64, 1)
            links.new(nz.outputs['Fac'], pud_ramp.inputs['Fac'])
            mix_p = _node(nodes, links, 'ShaderNodeMixRGB', -280, 140)
            mix_p.blend_type = 'MULTIPLY'
            mix_p.inputs['Fac'].default_value = 0.85
            links.new(mix.outputs['Color'], mix_p.inputs['Color1'])
            links.new(pud_ramp.outputs['Color'], mix_p.inputs['Color2'])
            col_final = mix_p.outputs['Color']
        else:
            col_final = mix.outputs['Color']

        _apply_ao(nodes, links, bsdf, col_final, spec.get('ao', 0.25), 0.45)

        # 砖缝凹凸 + 积水区域压平法线
        inv = _node(nodes, links, 'ShaderNodeMath', -660, 480)
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1.0
        links.new(br.outputs['Fac'], inv.inputs[1])

        bp_str = _node(nodes, links, 'ShaderNodeMath', -440, 480)
        if kind == 'wet_paver':
            # 积水区域平整无砖缝凹凸
            bp_ramp = _node(nodes, links, 'ShaderNodeMapRange', -660, 340)
            bp_ramp.inputs['From Min'].default_value = 0.44
            bp_ramp.inputs['From Max'].default_value = 0.56
            bp_ramp.inputs['To Min'].default_value = spec.get('bump', 0.35)
            bp_ramp.inputs['To Max'].default_value = 0.02
            links.new(nz.outputs['Fac'], bp_ramp.inputs['Value'])
            bp = _node(nodes, links, 'ShaderNodeBump', -220, 460)
            bp.inputs['Distance'].default_value = 0.005
            links.new(bp_ramp.outputs['Result'], bp.inputs['Strength'])
        else:
            bp = _node(nodes, links, 'ShaderNodeBump', -220, 460)
            bp.inputs['Strength'].default_value = spec.get('bump', 0.3)
            bp.inputs['Distance'].default_value = 0.004
        links.new(inv.outputs[0], bp.inputs['Height'])
        links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])

        # 粗糙度（wet_tile / wet_paver 含水渍高光变化）
        rr = _node(nodes, links, 'ShaderNodeMapRange', -440, -480)
        if kind == 'wet_paver':
            rr.inputs['From Min'].default_value = 0.42
            rr.inputs['From Max'].default_value = 0.56
            rr.inputs['To Min'].default_value = spec.get('rough', 0.58)
            rr.inputs['To Max'].default_value = 0.025
            links.new(nz.outputs['Fac'], rr.inputs['Value'])
            cw = _node(nodes, links, 'ShaderNodeMapRange', -440, -680)
            cw.inputs['From Min'].default_value = 0.42
            cw.inputs['From Max'].default_value = 0.56
            cw.inputs['To Min'].default_value = 0.08
            cw.inputs['To Max'].default_value = 0.85
            links.new(nz.outputs['Fac'], cw.inputs['Value'])
            links.new(cw.outputs['Result'], bsdf.inputs['Coat Weight'])
            bsdf.inputs['Coat Roughness'].default_value = 0.03
        elif kind == 'wet_tile':
            # 潮湿鞋印/拖把水渍（结合宏观与细微噪波）
            wet_mix = _node(nodes, links, 'ShaderNodeMath', -640, -340)
            wet_mix.operation = 'MULTIPLY'
            links.new(nz.outputs['Fac'], wet_mix.inputs[0])
            links.new(nz2.outputs['Fac'], wet_mix.inputs[1])
            rr.inputs['From Min'].default_value = 0.14
            rr.inputs['From Max'].default_value = 0.42
            rr.inputs['To Min'].default_value = spec.get('rough', 0.30) + 0.08
            rr.inputs['To Max'].default_value = 0.045
            links.new(wet_mix.outputs[0], rr.inputs['Value'])
            cw = _node(nodes, links, 'ShaderNodeMapRange', -440, -680)
            cw.inputs['From Min'].default_value = 0.16
            cw.inputs['From Max'].default_value = 0.42
            cw.inputs['To Min'].default_value = 0.15
            cw.inputs['To Max'].default_value = 0.72
            links.new(wet_mix.outputs[0], cw.inputs['Value'])
            links.new(cw.outputs['Result'], bsdf.inputs['Coat Weight'])
            bsdf.inputs['Coat Roughness'].default_value = 0.05
        else:
            rr.inputs['From Min'].default_value = 0.2
            rr.inputs['From Max'].default_value = 0.8
            rr.inputs['To Min'].default_value = max(0.03, spec.get('rough', 0.4) - 0.06)
            rr.inputs['To Max'].default_value = spec.get('rough', 0.4) + 0.10
            links.new(nz.outputs['Fac'], rr.inputs['Value'])
            if spec.get('coat', 0) > 0:
                bsdf.inputs['Coat Weight'].default_value = spec['coat']
                bsdf.inputs['Coat Roughness'].default_value = 0.08
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])

    elif kind == 'terrazzo':
        vor = _node(nodes, links, 'ShaderNodeTexVoronoi', -720, 120)
        vor.inputs['Scale'].default_value = 48.0
        links.new(uvn, vor.inputs['Vector'])
        ramp = _node(nodes, links, 'ShaderNodeValToRGB', -480, 120)
        ramp.color_ramp.elements[0].position = 0.15
        ramp.color_ramp.elements[0].color = srgb('A89F8B')
        ramp.color_ramp.elements[1].position = 0.45
        ramp.color_ramp.elements[1].color = c
        links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
        _apply_ao(nodes, links, bsdf, ramp.outputs['Color'], spec.get('ao', 0.3), 0.45)
        nz = _node(nodes, links, 'ShaderNodeTexNoise', -720, -160)
        nz.inputs['Scale'].default_value = 2.0
        links.new(uvn, nz.inputs['Vector'])
        rr = _node(nodes, links, 'ShaderNodeMapRange', -440, -160)
        rr.inputs['To Min'].default_value = 0.14
        rr.inputs['To Max'].default_value = 0.28
        links.new(nz.outputs['Fac'], rr.inputs['Value'])
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])
        bsdf.inputs['Coat Weight'].default_value = 0.25
        bsdf.inputs['Coat Roughness'].default_value = 0.14

    elif kind == 'wet_asphalt':
        nz_big = _node(nodes, links, 'ShaderNodeTexNoise', -720, -120)
        nz_big.inputs['Scale'].default_value = 0.22
        nz_big.inputs['Detail'].default_value = 6.0
        links.new(obj, nz_big.inputs['Vector'])
        nz_fine = _node(nodes, links, 'ShaderNodeTexNoise', -720, 140)
        nz_fine.inputs['Scale'].default_value = 35.0
        nz_fine.inputs['Detail'].default_value = 8.0
        links.new(obj, nz_fine.inputs['Vector'])
        rr = _node(nodes, links, 'ShaderNodeMapRange', -420, -120)
        rr.inputs['From Min'].default_value = 0.40
        rr.inputs['From Max'].default_value = 0.62
        rr.inputs['To Min'].default_value = 0.68
        rr.inputs['To Max'].default_value = 0.05
        links.new(nz_big.outputs['Fac'], rr.inputs['Value'])
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])
        bp = _node(nodes, links, 'ShaderNodeBump', -220, 200)
        bp.inputs['Strength'].default_value = 0.25
        bp.inputs['Distance'].default_value = 0.004
        links.new(nz_fine.outputs['Fac'], bp.inputs['Height'])
        links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
        bsdf.inputs['Coat Weight'].default_value = 0.35
        bsdf.inputs['Coat Roughness'].default_value = 0.08

    elif kind == 'plain':
        nz = _node(nodes, links, 'ShaderNodeTexNoise', -720, -100)
        nz.inputs['Scale'].default_value = 5.5 if spec.get('dirt') else 1.8
        nz.inputs['Detail'].default_value = 6.0
        links.new(uvn, nz.inputs['Vector'])
        ramp = _node(nodes, links, 'ShaderNodeValToRGB', -440, -100)
        if spec.get('dirt'):
            ramp.color_ramp.elements[0].position = 0.25
            ramp.color_ramp.elements[0].color = srgb('CCC6BA')
            ramp.color_ramp.elements[1].position = 0.72
            ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        else:
            ramp.color_ramp.elements[0].position = 0.30
            ramp.color_ramp.elements[0].color = (0.90, 0.90, 0.90, 1)
            ramp.color_ramp.elements[1].position = 0.70
            ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
        mix = _node(nodes, links, 'ShaderNodeMixRGB', -240, 80)
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Fac'].default_value = 0.22 if spec.get('dirt') else 0.16
        mix.inputs['Color1'].default_value = c
        links.new(ramp.outputs['Color'], mix.inputs['Color2'])
        _apply_ao(nodes, links, bsdf, mix.outputs['Color'], spec.get('ao', 0.0), 0.55)
        if spec.get('bump', 0) > 0:
            bp = _node(nodes, links, 'ShaderNodeBump', -200, 350)
            bp.inputs['Strength'].default_value = spec['bump']
            bp.inputs['Distance'].default_value = 0.003
            links.new(nz.outputs['Fac'], bp.inputs['Height'])
            links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])

    elif kind == 'metal':
        nz = _node(nodes, links, 'ShaderNodeTexNoise', -700, -100)
        nz.inputs['Scale'].default_value = 6.0
        links.new(uvn, nz.inputs['Vector'])
        rr = _node(nodes, links, 'ShaderNodeMapRange', -420, -100)
        rr.inputs['To Min'].default_value = max(0.05, spec.get('rough', 0.4) - 0.06)
        rr.inputs['To Max'].default_value = spec.get('rough', 0.4) + 0.12
        links.new(nz.outputs['Fac'], rr.inputs['Value'])
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])

    elif kind == 'galvanized':
        vor = _node(nodes, links, 'ShaderNodeTexVoronoi', -700, 80)
        vor.inputs['Scale'].default_value = 26.0
        links.new(uvn, vor.inputs['Vector'])
        ramp = _node(nodes, links, 'ShaderNodeValToRGB', -440, 80)
        ramp.color_ramp.elements[0].color = srgb('8A9094')
        ramp.color_ramp.elements[1].color = srgb('C6CBCF')
        links.new(vor.outputs['Color'], ramp.inputs['Fac'])
        _apply_ao(nodes, links, bsdf, ramp.outputs['Color'], 0.35, 0.35)
        rr = _node(nodes, links, 'ShaderNodeMapRange', -440, -160)
        rr.inputs['To Min'].default_value = 0.24
        rr.inputs['To Max'].default_value = 0.46
        links.new(vor.outputs['Distance'], rr.inputs['Value'])
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])

    elif kind == 'corrugated':
        wv = _node(nodes, links, 'ShaderNodeTexWave', -700, 120)
        wv.wave_type = 'BANDS'
        wv.inputs['Scale'].default_value = 6.0
        links.new(uvn, wv.inputs['Vector'])
        bp = _node(nodes, links, 'ShaderNodeBump', -300, 220)
        bp.inputs['Strength'].default_value = 0.55
        bp.inputs['Distance'].default_value = 0.015
        links.new(wv.outputs['Fac'], bp.inputs['Height'])
        links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
        rgb = _node(nodes, links, 'ShaderNodeRGB', -300, 80)
        rgb.outputs[0].default_value = c
        _apply_ao(nodes, links, bsdf, rgb.outputs[0], 0.35, 0.5)

    elif kind == 'poster':
        br = _node(nodes, links, 'ShaderNodeTexBrick', -720, 120)
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value = 0.38
        br.inputs['Row Height'].default_value = 0.22
        br.inputs['Mortar Size'].default_value = 0.012
        br.inputs['Color1'].default_value = c
        br.inputs['Color2'].default_value = srgb('F0ECE4')
        br.inputs['Mortar'].default_value = srgb('486488')
        links.new(uvn, br.inputs['Vector'])
        links.new(br.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Coat Weight'].default_value = 0.72
        bsdf.inputs['Coat Roughness'].default_value = 0.04

    elif kind == 'glassblock':
        # 玻璃砖：砌块纹理做分格，砖体透亮、灰缝哑光并凹陷
        br = _node(nodes, links, 'ShaderNodeTexBrick', -720, 220)
        br.offset = 0.5 if name in ('red_brick','court_brick','paving') else 0.0
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value = 0.15
        br.inputs['Row Height'].default_value = 0.15
        br.inputs['Mortar Size'].default_value = 0.012
        br.inputs['Color1'].default_value = srgb('C9D9D3')
        br.inputs['Color2'].default_value = srgb('BACCC6')
        br.inputs['Mortar'].default_value = srgb('EDF1EF')
        links.new(uvn, br.inputs['Vector'])
        links.new(br.outputs['Color'], bsdf.inputs['Base Color'])
        rr = _node(nodes, links, 'ShaderNodeMapRange', -440, 0)
        rr.inputs['To Min'].default_value = 0.06
        rr.inputs['To Max'].default_value = 0.5
        links.new(br.outputs['Fac'], rr.inputs['Value'])
        links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])
        inv = _node(nodes, links, 'ShaderNodeMath', -440, 300)
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1.0
        links.new(br.outputs['Fac'], inv.inputs[1])
        bp = _node(nodes, links, 'ShaderNodeBump', -220, 300)
        bp.inputs['Strength'].default_value = 0.7
        bp.inputs['Distance'].default_value = 0.012
        links.new(inv.outputs[0], bp.inputs['Height'])
        links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
        bsdf.inputs['Transmission Weight'].default_value = spec.get('trans', 0.8)
        bsdf.inputs['IOR'].default_value = 1.5
        bsdf.inputs['Coat Weight'].default_value = 0.4
        bsdf.inputs['Coat Roughness'].default_value = 0.03

    elif kind == 'glass':
        bsdf.inputs['Transmission Weight'].default_value = spec.get('trans', 1.0)
        bsdf.inputs['IOR'].default_value = 1.015 if name in ('clear_day','frosted_window') else 1.48
        bsdf.inputs['Coat Weight'].default_value = 0.55
        bsdf.inputs['Coat Roughness'].default_value = 0.025

    elif kind == 'curtain':
        wv = _node(nodes, links, 'ShaderNodeTexWave', -700, 100)
        wv.inputs['Scale'].default_value = 3.5
        wv.inputs['Distortion'].default_value = 2.0
        wv.inputs['Detail'].default_value = 2.0
        links.new(uvn, wv.inputs['Vector'])
        ramp = _node(nodes, links, 'ShaderNodeValToRGB', -420, 100)
        ramp.color_ramp.elements[0].color = srgb(spec['c2'])
        ramp.color_ramp.elements[1].color = srgb(spec['c1'])
        links.new(wv.outputs['Fac'], ramp.inputs['Fac'])
        links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Transmission Weight'].default_value = 0.14
        bsdf.inputs['Roughness'].default_value = spec.get('rough', 0.85)

    _mats[name] = m
    return m


# ----------------------------------------------------------------------------
# 网格构建器
# ----------------------------------------------------------------------------
# ----------------------------------------------------------------------------
# 解耦：几何按 (区域, 楼层, 类别) 分桶 → 每个桶一个独立对象；
# 区域 / 楼层默认按坐标自动判定，类别由 K.tag(...) 标签（构件级 ktag）或默认 grp 映射给出
# ----------------------------------------------------------------------------
SEG_MUL = 1.0          # 曲面细分倍数（整体加面）
GRP_CAT = {'01_结构': '结构', '02_立面': '立面', '03_室内': '室内', '04_玻璃': '玻璃', '05_陈设': '陈设'}
ZONE_ORDER = ['南翼', '北翼', '西端块', '西天井', '方庭', '东天井', '北入口', '东连接体', '东圆厅', '场地']
LAYER_ORDER = ['1F', '2F', '3F', '4F', '5F', '6F', 'RF', '场地']
NO_BEVEL = {'绿化','玻璃','空调','家具','门窗','栏杆','设备','灯具','管线','场地设施'}
BIG_CATS = {'结构', '立面', '室内', '楼板', '屋面', '内墙', '外廊', '楼梯', '入口', '场地', '阳台', '屋面设备'}


def zone_of(x, y):
    if hypot(x - 109.85, y - 24.81) < 12.95:
        return '东圆厅'
    if 84.75 <= x < 100.3 and y >= 7.3:
        return '东连接体'
    if 44.6 <= x < 68.3:
        if y >= 30.08:
            return '北入口'
        if y >= 10.05:
            return '方庭'
    if 68.3 <= x < 84.75 and 10.05 <= y < 31.02:
        return '东天井'
    if 14.24 <= x < 44.6 and 10.05 <= y < 31.02:
        return '西天井'
    if 16.0 <= x < 98.3 and y >= 31.02:
        return '北翼'
    if 16.0 <= x < 84.75 and y < 10.05:
        return '南翼'
    if x < 16.0:
        return '西端块'
    return '场地'


def layer_of(cz):
    lv = int((cz + 0.25) // H)
    if lv < 0:
        lv = 0
    return 'RF' if lv >= 6 else '%dF' % (lv + 1)


class _Tag:
    __slots__ = ('k', 'v')
    def __init__(self, k, v):
        self.k, self.v = k, v
    def __enter__(self):
        self.k._stack.append(self.v)
        return self
    def __exit__(self, *a):
        self.k._stack.pop()


class Kit:
    def __init__(self):
        self.groups = {}       # (zone, layer, cat) -> bucket
        self._stack = []
        self._colls = {}

    def tag(self, cat=None, zone=None, layer=None):
        """with K.tag('门窗'): ...    /    with K.tag('绿化', zone='场地'): ..."""
        return _Tag(self, (cat, zone, layer))

    def g(self, key):
        return self.groups.setdefault(key, dict(verts=[], faces=[], uvs=[], mats=[], smooth=[], matmap={}, vmap={}))

    def _key(self, grp, cx, cy, cz):
        cat = zone = layer = None
        for t in reversed(self._stack):
            if cat is None and t[0] is not None:
                cat = t[0]
            if zone is None and t[1] is not None:
                zone = t[1]
            if layer is None and t[2] is not None:
                layer = t[2]
        if zone is None:
            zone = zone_of(cx, cy)
        if layer is None:
            layer = '场地' if zone == '场地' else layer_of(cz)
        if cat is None:
            cat = GRP_CAT.get(grp, grp)
        return (zone, layer, cat)

    def face(self, grp, pts, matname, uvs=None, smooth=False, key=None):
        if getattr(self,'east_offset',0):
            pts=[(x,y+self.east_offset,z) for x,y,z in pts]
        if key is None:
            n = len(pts)
            key = self._key(grp, sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n, sum(p[2] for p in pts) / n)
        G = self.g(key)
        vmap, V = G['vmap'], G['verts']
        idx = []
        for p in pts:
            k = (round(p[0], 4), round(p[1], 4), round(p[2], 4))
            i = vmap.get(k)
            if i is None:
                i = len(V)
                vmap[k] = i
                V.append((float(p[0]), float(p[1]), float(p[2])))
            idx.append(i)
        G['faces'].append(tuple(idx))
        G['uvs'].append(uvs if uvs is not None else self._auto_uv(pts))
        G['mats'].append(G['matmap'].setdefault(matname, len(G['matmap'])))
        G['smooth'].append(smooth)

    @staticmethod
    def _auto_uv(pts):
        n = Vector((0, 0, 0))
        for i in range(len(pts)):
            a = Vector(pts[i]); b = Vector(pts[(i + 1) % len(pts)])
            n.x += (a.y - b.y) * (a.z + b.z)
            n.y += (a.z - b.z) * (a.x + b.x)
            n.z += (a.x - b.x) * (a.y + b.y)
        if n.length == 0:
            return [(p[0], p[1]) for p in pts]
        n.normalize()
        if abs(n.z) > 0.7:
            return [(p[0], p[1]) for p in pts]
        tx, ty = -n.y, n.x
        l = hypot(tx, ty) or 1.0
        tx, ty = tx / l, ty / l
        return [(p[0] * tx + p[1] * ty, p[2]) for p in pts]

    def box(self, grp, cx, cy, z0, w, d, h, matname, ang=0.0):
        if w <= 0 or d <= 0 or h <= 0:
            return
        key = self._key(grp, cx, cy, z0 + h / 2)
        hw, hd = w / 2, d / 2
        if ang:
            c, s = cos(ang), sin(ang)
            P = lambda a, b: (cx + a * c - b * s, cy + a * s + b * c)
        else:
            P = lambda a, b: (cx + a, cy + b)
        ring = [P(-hw, -hd), P(hw, -hd), P(hw, hd), P(-hw, hd)]
        lo = [(x, y, z0) for x, y in ring]
        hi = [(x, y, z0 + h) for x, y in ring]
        self.face(grp, lo[::-1], matname, key=key)
        self.face(grp, hi, matname, key=key)
        for i in range(4):
            j = (i + 1) % 4
            self.face(grp, [lo[i], lo[j], hi[j], hi[i]], matname, key=key)

    def cyl(self, grp, cx, cy, z0, r, h, matname, segs=32, cap=True, smooth=True, r_top=None, a0=0.0, a1=2 * pi):
        r2 = r if r_top is None else r_top
        n = max(3, int(round(segs * SEG_MUL)))
        key = self._key(grp, cx, cy, z0 + h / 2)
        for i in range(n):
            b0 = a0 + (a1 - a0) * i / n
            b1 = a0 + (a1 - a0) * (i + 1) / n
            c0, s0, c1, s1 = cos(b0), sin(b0), cos(b1), sin(b1)
            p = [(cx + r * c0, cy + r * s0, z0), (cx + r * c1, cy + r * s1, z0),
                 (cx + r2 * c1, cy + r2 * s1, z0 + h), (cx + r2 * c0, cy + r2 * s0, z0 + h)]
            u0, u1 = b0 * r, b1 * r
            self.face(grp, p, matname, [(u0, z0), (u1, z0), (u1, z0 + h), (u0, z0 + h)], smooth, key=key)
        if cap:
            if r2>0:
                ring = [(cx + r2 * cos(a0 + (a1 - a0) * i / n), cy + r2 * sin(a0 + (a1 - a0) * i / n), z0 + h) for i in range(n)]
                self.face(grp, ring, matname, [(p[0], p[1]) for p in ring], key=key)
            ring = [(cx + r * cos(a0 + (a1 - a0) * i / n), cy + r * sin(a0 + (a1 - a0) * i / n), z0) for i in range(n)]
            self.face(grp, ring[::-1], matname, [(p[0], p[1]) for p in ring[::-1]], key=key)

    def arc_solid(self, grp, cx, cy, r_in, r_out, z0, z1, a0, a1, matname, segs=48, top_mat=None, bot_mat=None, smooth=True):
        n = max(6, int(round(segs * SEG_MUL)))
        key = self._key(grp, cx, cy, (z0 + z1) / 2)
        for i in range(n):
            b0 = a0 + (a1 - a0) * i / n
            b1 = a0 + (a1 - a0) * (i + 1) / n
            c0, s0, c1, s1 = cos(b0), sin(b0), cos(b1), sin(b1)
            p = [(cx + r_out * c0, cy + r_out * s0, z0), (cx + r_out * c1, cy + r_out * s1, z0),
                 (cx + r_out * c1, cy + r_out * s1, z1), (cx + r_out * c0, cy + r_out * s0, z1)]
            u0, u1 = b0 * r_out, b1 * r_out
            self.face(grp, p, matname, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], smooth, key=key)
            p = [(cx + r_in * c1, cy + r_in * s1, z0), (cx + r_in * c0, cy + r_in * s0, z0),
                 (cx + r_in * c0, cy + r_in * s0, z1), (cx + r_in * c1, cy + r_in * s1, z1)]
            u0, u1 = b0 * r_in, b1 * r_in
            self.face(grp, p, matname, [(u1, z0), (u0, z0), (u0, z1), (u1, z1)], smooth, key=key)
            tm = top_mat or matname
            bm = bot_mat or matname
            p = [(cx + r_in * c0, cy + r_in * s0, z1), (cx + r_out * c0, cy + r_out * s0, z1),
                 (cx + r_out * c1, cy + r_out * s1, z1), (cx + r_in * c1, cy + r_in * s1, z1)]
            self.face(grp, p, tm, [(x, y) for x, y, _ in p], key=key)
            p = [(cx + r_in * c0, cy + r_in * s0, z0), (cx + r_in * c1, cy + r_in * s1, z0),
                 (cx + r_out * c1, cy + r_out * s1, z0), (cx + r_out * c0, cy + r_out * s0, z0)]
            self.face(grp, p, bm, [(x, y) for x, y, _ in p], key=key)
        if abs(a1-a0-2*pi)<1e-6: return
        for a, flip in ((a0, False), (a1, True)):
            c, s = cos(a), sin(a)
            p = [(cx + r_in * c, cy + r_in * s, z0), (cx + r_out * c, cy + r_out * s, z0),
                 (cx + r_out * c, cy + r_out * s, z1), (cx + r_in * c, cy + r_in * s, z1)]
            self.face(grp, p[::-1] if flip else p, matname, key=key)

    def tube(self, grp, p0, p1, r, matname, segs=10, smooth=True, caps=True):
        a, b = Vector(p0), Vector(p1)
        v = b - a
        if v.length < 1e-6:
            return
        key = self._key(grp, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
        v.normalize()
        u = v.orthogonal().normalized()
        w = v.cross(u)
        ns = max(3, int(round(segs * SEG_MUL)))
        ring = [u * cos(2 * pi * i / ns) + w * sin(2 * pi * i / ns) for i in range(ns)]
        for i in range(ns):
            j = (i + 1) % ns
            p = [tuple(a + ring[i] * r), tuple(a + ring[j] * r), tuple(b + ring[j] * r), tuple(b + ring[i] * r)]
            self.face(grp, p, matname, None, smooth, key=key)
        if caps:
            self.face(grp, [tuple(a + q * r) for q in ring][::-1], matname, key=key)
            self.face(grp, [tuple(b + q * r) for q in ring], matname, key=key)

    def quad(self, grp, p0, p1, p2, p3, matname, uvs=None, smooth=False):
        self.face(grp, [p0, p1, p2, p3], matname, uvs, smooth)

    def disc(self, grp, cx, cy, z, r, matname, segs=48):
        n = max(8, int(round(segs * SEG_MUL)))
        ring = [(cx + r * cos(2 * pi * i / n), cy + r * sin(2 * pi * i / n), z) for i in range(n)]
        self.face(grp, ring, matname, [(p[0], p[1]) for p in ring], key=self._key(grp, cx, cy, z))

    def puff(self, grp, cx, cy, cz, rx, ry, rz, matname, u_segs=10, v_segs=6, seed=0, amp=0.16):
        """平滑有机的不规则叶簇球体（替代生硬的几何圆锥树冠）"""
        rng_p = random.Random(seed)
        U = max(6, int(round(u_segs * SEG_MUL)))
        V = max(4, int(round(v_segs * SEG_MUL)))
        key = self._key(grp, cx, cy, cz)
        rings = []
        for iv in range(1, V):
            phi = pi * iv / V
            sp, cp = sin(phi), cos(phi)
            row = []
            for iu in range(U):
                th = 2 * pi * iu / U
                jit = 1.0 - amp + 2 * amp * rng_p.random()
                x = cx + rx * sp * cos(th) * jit
                y = cy + ry * sp * sin(th) * jit
                z = cz + rz * cp * jit
                row.append((x, y, z))
            rings.append(row)
        top = (cx, cy, cz + rz * (0.90 + 0.16 * rng_p.random()))
        bot = (cx, cy, cz - rz * (0.88 + 0.16 * rng_p.random()))
        for iu in range(U):
            j = (iu + 1) % U
            self.face(grp, [top, rings[0][j], rings[0][iu]], matname, [(0, 1), (1, 0), (0, 0)], True, key=key)
            self.face(grp, [bot, rings[-1][iu], rings[-1][j]], matname, [(0, 0), (0, 1), (1, 1)], True, key=key)
        for iv in range(len(rings) - 1):
            for iu in range(U):
                j = (iu + 1) % U
                self.face(grp, [rings[iv][iu], rings[iv][j], rings[iv + 1][j], rings[iv + 1][iu]],
                          matname, [(iu / U, iv / V), (j / U, iv / V),
                                    (j / U, (iv + 1) / V), (iu / U, (iv + 1) / V)], True, key=key)

    @staticmethod
    def _stadium_pts(cx_w, cx_e, cy, r, segs=24):
        pts = []
        # 东半圆（-pi/2 -> +pi/2）
        for i in range(segs + 1):
            a = -pi / 2 + pi * i / segs
            pts.append((cx_e + r * cos(a), cy + r * sin(a)))
        # 西半圆（+pi/2 -> 3*pi/2）
        for i in range(segs + 1):
            a = pi / 2 + pi * i / segs
            pts.append((cx_w + r * cos(a), cy + r * sin(a)))
        return pts

    def stadium_solid(self, grp, cx_w, cx_e, cy, r, z0, z1, matname, top_mat=None, bot_mat=None, segs=24, smooth=True):
        ring = self._stadium_pts(cx_w, cx_e, cy, r, segs)
        n = len(ring)
        u = 0.0
        for i in range(n):
            x0, y0 = ring[i]
            x1, y1 = ring[(i + 1) % n]
            du = hypot(x1 - x0, y1 - y0)
            if du < 1e-6:
                continue
            p = [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)]
            self.face(grp, p, matname, [(u, z0), (u + du, z0), (u + du, z1), (u, z1)], smooth)
            u += du
        tm = top_mat or matname
        bm = bot_mat or matname
        top_pts = [(x, y, z1) for x, y in ring]
        bot_pts = [(x, y, z0) for x, y in ring][::-1]
        self.face(grp, top_pts, tm, [(x, y) for x, y, _ in top_pts])
        self.face(grp, bot_pts, bm, [(x, y) for x, y, _ in bot_pts])

    def stadium_ring(self, grp, cx_w, cx_e, cy, r_in, r_out, z0, z1, matname, top_mat=None, bot_mat=None, segs=24, smooth=True):
        ro = self._stadium_pts(cx_w, cx_e, cy, r_out, segs)
        ri = self._stadium_pts(cx_w, cx_e, cy, r_in, segs)
        n = len(ro)
        uo = ui = 0.0
        tm = top_mat or matname
        bm = bot_mat or matname
        for i in range(n):
            j = (i + 1) % n
            xo0, yo0 = ro[i]; xo1, yo1 = ro[j]
            xi0, yi0 = ri[i]; xi1, yi1 = ri[j]
            duo = hypot(xo1 - xo0, yo1 - yo0)
            dui = hypot(xi1 - xi0, yi1 - yi0)
            if duo < 1e-6:
                continue
            self.face(grp, [(xo0, yo0, z0), (xo1, yo1, z0), (xo1, yo1, z1), (xo0, yo0, z1)],
                      matname, [(uo, z0), (uo + duo, z0), (uo + duo, z1), (uo, z1)], smooth)
            self.face(grp, [(xi1, yi1, z0), (xi0, yi0, z0), (xi0, yi0, z1), (xi1, yi1, z1)],
                      matname, [(ui + dui, z0), (ui, z0), (ui, z1), (ui + dui, z1)], smooth)
            p_top = [(xi0, yi0, z1), (xo0, yo0, z1), (xo1, yo1, z1), (xi1, yi1, z1)]
            p_bot = [(xi0, yi0, z0), (xi1, yi1, z0), (xo1, yo1, z0), (xo0, yo0, z0)]
            self.face(grp, p_top, tm, [(x, y) for x, y, _ in p_top])
            self.face(grp, p_bot, bm, [(x, y) for x, y, _ in p_bot])
            uo += duo
            ui += dui

    def _coll(self, zone, layer):
        ck = (zone, layer)
        if ck not in self._colls:
            root = self._colls.get((zone, None))
            if root is None:
                root = bpy.data.collections.new(zone)
                coll.children.link(root)
                self._colls[(zone, None)] = root
            c = bpy.data.collections.new('%s_%s' % (zone, layer))
            root.children.link(c)
            self._colls[ck] = c
        return self._colls[ck]

    def finish(self, collection):
        obs = []
        zord = {z: i for i, z in enumerate(ZONE_ORDER)}
        lord = {l: i for i, l in enumerate(LAYER_ORDER)}
        keys = sorted(self.groups, key=lambda k: (zord.get(k[0], 99), lord.get(k[1], 99), k[2]))
        for (zone, layer, cat) in keys:
            G = self.groups[(zone, layer, cat)]
            if not G['verts']:
                continue
            V = G['verts']
            ox = (min(p[0] for p in V) + max(p[0] for p in V)) / 2
            oy = (min(p[1] for p in V) + max(p[1] for p in V)) / 2
            oz = (min(p[2] for p in V) + max(p[2] for p in V)) / 2
            V[:] = [(p[0] - ox, p[1] - oy, p[2] - oz) for p in V]
            name = '%s_%s_%s' % (zone, layer, cat)
            me = bpy.data.meshes.new('M_' + name)
            me.from_pydata(V, [], G['faces'])
            inv = {v: k for k, v in G['matmap'].items()}
            for i in range(len(G['matmap'])):
                me.materials.append(mat(inv[i]))
            me.polygons.foreach_set('material_index', G['mats'])
            me.polygons.foreach_set('use_smooth', G['smooth'])
            uvl = me.uv_layers.new(name='UVMap')
            li = 0
            for f, uv in zip(G['faces'], G['uvs']):
                for k in range(len(f)):
                    uvl.data[li].uv = uv[k]
                    li += 1
            me.update()
            ob = bpy.data.objects.new(name, me)
            ob.location = (ox, oy, oz)
            self._coll(zone, layer).objects.link(ob)
            if cat not in NO_BEVEL:
                bev = ob.modifiers.new('Bevel', 'BEVEL')
                bev.width = 0.008 if cat in BIG_CATS else 0.004
                bev.segments = 2
                bev.limit_method = 'ANGLE'
                bev.angle_limit = radians(32)
                bev.use_clamp_overlap = True
                bev.harden_normals = False
            obs.append(ob)
        return obs


PARA_H = 1.08


def ktag(cat, fn):
    """构件级类别标签：给辅助构件函数套一个 with K.tag(cat) 外壳"""
    def w(*a, **k):
        with K.tag(cat):
            return fn(*a, **k)
    w.__name__ = getattr(fn, '__name__', 'fn')
    return w


def window_unit(grp, cx, cy, z, w, h, ang, frame_mat='aluminium', glass_mat='glass', sill=True, depth=0.07, grid=(2, 1), open_deg=0.0):
    c, s = cos(ang), sin(ang)
    def P(a, b):
        return cx + a * c - b * s, cy + a * s + b * c
    fw = 0.048
    for a in (-w / 2 + fw / 2, w / 2 - fw / 2):
        x, y = P(a, 0)
        K.box(grp, x, y, z, fw, depth, h, frame_mat, ang)
    for zz in (z, z + h - fw):
        x, y = P(0, 0)
        K.box(grp, x, y, zz, w, depth, fw, frame_mat, ang)
    # 若带开启扇角度，整体向走廊外侧倾开
    if abs(open_deg) > 1.0:
        oa = radians(open_deg)
        # 绕左侧或顶部铰链旋转的简化平开窗扇
        hx, hy = P(-w / 2 + fw, 0)
        vx = Vector((c, s, 0))
        vn = Vector((-s, c, 0))
        ld = vx * cos(oa) + vn * sin(oa)
        la = atan2(ld.y, ld.x)
        sw = w - 2 * fw
        lx, ly = hx + ld.x * sw / 2, hy + ld.y * sw / 2
        K.box(grp, lx, ly, z + fw, sw, 0.032, 0.035, frame_mat, la)
        K.box(grp, lx, ly, z + h - fw - 0.035, sw, 0.032, 0.035, frame_mat, la)
        K.box(grp, hx + ld.x * sw, hy + ld.y * sw, z + fw, 0.035, 0.032, h - 2 * fw, frame_mat, la)
        K.quad(grp, (hx, hy, z + fw), (hx + ld.x * sw, hy + ld.y * sw, z + fw),
               (hx + ld.x * sw, hy + ld.y * sw, z + h - fw), (hx, hy, z + h - fw), glass_mat,
               [(0, 0), (sw, 0), (sw, h), (0, h)])
    else:
        nx, ny = grid
        for k in range(1, nx):
            x, y = P(-w / 2 + w * k / nx, 0)
            K.box(grp, x, y, z, 0.036, depth * 0.85, h, frame_mat, ang)
        for k in range(1, ny):
            x, y = P(0, 0)
            K.box(grp, x, y, z + h * k / ny - 0.018, w, depth * 0.85, 0.036, frame_mat, ang)
        x, y = P(0, 0)
        K.quad(grp, (x - c * w / 2, y - s * w / 2, z), (x + c * w / 2, y + s * w / 2, z),
               (x + c * w / 2, y + s * w / 2, z + h), (x - c * w / 2, y - s * w / 2, z + h), glass_mat,
               [(0, 0), (w, 0), (w, h), (0, h)])
    if sill:
        x, y = P(0, depth * 0.75)
        K.box(grp, x, y, z - 0.045, w + 0.12, depth * 1.7, 0.045, 'white_tile', ang)


def sliding_door(grp, cx, cy, z, w, h, ang, glass_mat='glass', frame_mat='aluminium', panes=2):
    c, s = cos(ang), sin(ang)
    def P(a, b):
        return cx + a * c - b * s, cy + a * s + b * c
    fw = 0.055
    for a in (-w / 2 + fw / 2, w / 2 - fw / 2):
        x, y = P(a, 0)
        K.box(grp, x, y, z, fw, 0.09, h, frame_mat, ang)
    for zz in (z, z + h - fw, z + h * 0.72):
        x, y = P(0, 0)
        K.box(grp, x, y, zz, w, 0.09, fw, frame_mat, ang)
    for k in range(1, panes):
        x, y = P(-w / 2 + w * k / panes, 0)
        K.box(grp, x, y, z, 0.045, 0.08, h, frame_mat, ang)
    x, y = P(0, 0.005)
    K.quad(grp, (x - c * w / 2, y - s * w / 2, z), (x + c * w / 2, y + s * w / 2, z),
           (x + c * w / 2, y + s * w / 2, z + h), (x - c * w / 2, y - s * w / 2, z + h), glass_mat,
           [(0, 0), (w, 0), (w, h), (0, h)])


def door_unit(grp, cx, cy, z, ang, mat_leaf='door_cream', w=0.92, h=2.02, open_deg=0.0, pair=False):
    c, s = cos(ang), sin(ang)
    def P(a, b):
        return cx + a * c - b * s, cy + a * s + b * c
    for a in ((-w/2-.035,) if pair else (-w/2-.035,w/2+.035)):
        x, y = P(a, 0)
        K.box(grp, x, y, z, 0.07, 0.22, h + 0.07, 'door_cream', ang)
    x, y = P(0, 0)
    K.box(grp, x, y, z + h, w + 0.14, 0.22, 0.07, 'door_cream', ang)
    oa = radians(open_deg)
    hx, hy = P(-w / 2, 0)
    vx = Vector((c, s, 0))
    vn = Vector((-s, c, 0))
    leaf_dir = vx * cos(oa) + vn * sin(oa)
    la = atan2(leaf_dir.y, leaf_dir.x)
    lx, ly = hx + leaf_dir.x * w / 2, hy + leaf_dir.y * w / 2
    def panel(u,zz,width,height,m):
        K.box(grp,lx+u*cos(la),ly+u*sin(la),z+zz,width,.044,height,m,la)
    panel(0,.015,w-.02,1.13,mat_leaf)
    panel(0,1.68,w-.02,h-1.695,mat_leaf)
    for sg in (-1,1): panel(sg*(w/4+.04),1.145,w/2-.10,.535,mat_leaf)
    panel(0,1.145,.18,.535,'glass_room')

    kx, ky = hx + leaf_dir.x * (w - 0.11), hy + leaf_dir.y * (w - 0.11)
    K.box(grp, kx, ky, z + 0.98, 0.035, 0.09, 0.15, 'steel', la)
    K.box(grp, kx + leaf_dir.x * 0.02, ky + leaf_dir.y * 0.02, z + 1.03, 0.13, 0.025, 0.025, 'steel', la)


def railing(grp, p0, p1, z, h=PARA_H, post_step=1.0, matname='steel'):
    """横向不锈钢圆管栏杆（对比实拍图 422f2181 / 00408001）"""
    x0, y0 = p0; x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    L = hypot(dx, dy)
    if L < 0.05:
        return
    ang = atan2(dy, dx)
    n = max(1, int(round(L / post_step)))
    for i in range(n + 1):
        t = i / n
        K.box(grp, x0 + dx * t, y0 + dy * t, z, 0.042, 0.042, h, matname, ang)
    for frac in (0.95, 0.77, 0.57, 0.37, 0.17):
        K.tube(grp, (x0, y0, z + h * frac), (x1, y1, z + h * frac), 0.018, matname, segs=8)


def arc_railing(grp, cx, cy, r, a0, a1, z, h=PARA_H, step=1.1, matname='steel'):
    n = max(1, int(round((a1 - a0) * r / step)))
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        K.box(grp, cx + r * cos(a), cy + r * sin(a), z, 0.045, 0.045, h, matname, a)
    for frac in (0.95, 0.77, 0.57, 0.37, 0.17):
        K.arc_solid(grp, cx, cy, r - 0.018, r + 0.018, z + h * frac - 0.018, z + h * frac + 0.018, a0, a1, matname, segs=max(10, n * 3))


def tube_pipe(grp, pts, r, matname, segs=8):
    for a, b in zip(pts, pts[1:]):
        K.tube(grp, a, b, r, matname, segs)


def ceiling_dome_light(grp, x, y, z_ceil, mat_emit='emit_cool'):
    """实拍走廊/圆塔标配圆形吸顶灯（对比 422f2181 / 1e67dbb0 / 7c97ddd2）"""
    K.cyl(grp, x, y, z_ceil - 0.035, 0.16, 0.035, 'metal_white', segs=18)
    K.cyl(grp, x, y, z_ceil - 0.060, 0.135, 0.025, mat_emit, segs=18)


def cable_tray_run(grp, p0, p1, z_tray, z_ceil, w=0.26):
    """镀锌钢制电缆桥架 + 细吊杆（对比 422f2181 / 5d94ded1 / 789e6103 / 9a184819）"""
    x0, y0 = p0; x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    L = hypot(dx, dy)
    if L < 0.1:
        return
    ang = atan2(dy, dx)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # 底板与两侧立边（U 型槽）
    K.box(grp, cx, cy, z_tray, L, w, 0.012, 'galvanized', ang)
    nx, ny = -sin(ang), cos(ang)
    for s in (-1, 1):
        K.box(grp, cx + nx * s * (w / 2 - 0.008), cy + ny * s * (w / 2 - 0.008), z_tray, L, 0.014, 0.065, 'galvanized', ang)
    # 吊杆与横担每隔 2.4m 一组
    n = max(1, int(L / 2.4))
    rod_h = max(0.05, z_ceil - z_tray)
    for i in range(n + 1):
        t = (i + 0.5) / (n + 1)
        px, py = x0 + dx * t, y0 + dy * t
        K.box(grp, px, py, z_tray - 0.018, 0.03, w + 0.07, 0.018, 'rail_dark', ang)
        for s in (-1, 1):
            K.tube(grp, (px + nx * s * (w / 2 + 0.02), py + ny * s * (w / 2 + 0.02), z_tray - 0.01),
                   (px + nx * s * (w / 2 + 0.02), py + ny * s * (w / 2 + 0.02), z_ceil), 0.006, 'steel', 6)


def fire_hydrant_box(grp, x, y, z, facing, recessed=False):
    """消火栓箱（对比 789e6103 / b8ea5904）"""
    th = facing
    T = (sin(th), -cos(th))
    N = (cos(th), sin(th))
    ang = th - pi / 2
    def P(a, b):
        return x + a * T[0] + b * N[0], y + a * T[1] + b * N[1]
    bx, by = P(0, 0.05 if not recessed else 0.02)
    K.box(grp, bx, by, z, 0.72, 0.14, 0.88, 'aluminium', ang)
    px, py = P(0, 0.12 if not recessed else 0.09)
    K.box(grp, px, py, z + 0.05, 0.64, 0.015, 0.78, 'sign_white', ang)
    rx, ry = P(0, 0.128 if not recessed else 0.098)
    K.box(grp, rx, ry, z + 0.56, 0.60, 0.012, 0.22, 'sign_red', ang)
    tx, ty = P(0, 0.138 if not recessed else 0.108)
    add_text('消火栓', 0.11, (tx, ty, z + 0.67), th, 'sign_white')
    add_text('H·R 火警119', 0.055, (tx, ty, z + 0.44), th, 'sign_red')


# ----------------------------------------------------------------------------
# 文字 / 标识
# ----------------------------------------------------------------------------
_fonts = {}
def _font(path):
    if path not in _fonts:
        _fonts[path] = bpy.data.fonts.load(path)
    return _fonts[path]

text_objs = []

def add_text(txt, size, loc, facing, matname, font=None, align='CENTER', extrude=0.004, tilt=None):
    if getattr(K,'east_offset',0):loc=(loc[0],loc[1]+K.east_offset,loc[2])
    cu = bpy.data.curves.new('HS_txt', 'FONT')
    cu.body = txt
    cu.size = size
    font = font or os.getenv('JIAOSAN_FONT') or os.path.join(os.getenv('WINDIR', ''), 'Fonts', 'Deng.ttf')
    if os.path.isfile(font):
        cu.font = _font(font)
    elif not _fonts:
        print('Set JIAOSAN_FONT to a local CJK font to render Chinese labels.')
        _fonts[None] = cu.font
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.extrude = extrude
    cu.resolution_u = 3
    tmp = bpy.data.objects.new('tmp_txt', cu)
    scene.collection.objects.link(tmp)
    tmp.location = loc
    if tilt is None:
        rot = (pi / 2, 0, facing + pi / 2)
    else:
        rot = tilt
    tmp.rotation_euler = rot
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp, do_unlink=True)
    me.materials.append(mat(matname))
    ob = bpy.data.objects.new('TXT_' + txt[:12], me)
    ob.location = loc
    ob.rotation_euler = rot
    _z = zone_of(loc[0], loc[1])
    K._coll(_z, '场地' if _z == '场地' else layer_of(loc[2])).objects.link(ob)
    text_objs.append(ob)
    return ob


def poster_board(cx, cy, z, facing, w=1.7, h=1.05, title=None, seed=0):
    G = '05_陈设'
    th = facing
    T = (sin(th), -cos(th))
    N = (cos(th), sin(th))
    ang = th - pi / 2
    def P(a, b):
        return cx + a * T[0] + b * N[0], cy + a * T[1] + b * N[1]
    x, y = P(0, 0.025)
    K.box(G, x, y, z, w + 0.09, 0.055, h + 0.09, 'aluminium', ang)
    x, y = P(0, 0.058)
    K.box(G, x, y, z + 0.045, w, 0.015, h, 'sign_white', ang)
    if title:
        hx, hy = P(0, 0.04)
        K.box(G, hx, hy, z + h + 0.11, w + 0.09, 0.04, 0.22, 'sign_white', ang)
        K.box(G, hx, hy, z + h + 0.10, w + 0.10, 0.045, 0.02, 'aluminium', ang)
        K.box(G, hx, hy, z + h + 0.32, w + 0.10, 0.045, 0.02, 'aluminium', ang)
        tx, ty = P(0, 0.068)
        add_text(title, 0.095, (tx, ty, z + h + 0.21), th, 'sign_blue')
    cols = ['poster_mix', 'sign_blue', 'sign_green', 'sign_yellow', 'poster_pink', 'sign_white', 'poster_mix', 'sign_red']
    n = 4
    pw = (w - 0.12) / n
    for row in range(2):
        for i in range(n):
            px = -w / 2 + 0.06 + (i + 0.5) * pw
            ph = (h - 0.16) * 0.46
            pz = z + 0.08 + row * (ph + 0.06)
            m = cols[(i + row * 3 + seed) % len(cols)]
            x, y = P(px, 0.072)
            K.box(G, x, y, pz, pw - 0.06, 0.008, ph, m, ang)
            x, y = P(px, 0.078)
            K.box(G, x, y, pz + ph * 0.62, pw - 0.11, 0.004, ph * 0.22, 'sign_white', ang)
    # 外层亚克力反光罩
    gx, gy = P(0, 0.086)
    K.box(G, gx, gy, z + 0.045, w, 0.004, h, 'glass', ang)


K = Kit()


# ============================================================================
# v3 精细化辅助构件
# ============================================================================
def win(grp, grp_in, cx, cy, z, w, h, ang, frame='white_frame', glass='glass_blue', depth=0.08,
        nx=3, ny=2, sill='white_tile', curtain=False, handle=True, v_in=0.16):
    """精细窗：外框 + 竖梃 + 横档 + 每格内扇细框 + 把手 + 整块玻璃 + 外挑窗台板 + 可选内帘。
    局部坐标：窗在 v=0 平面，v<0 为室外，v>0 为室内。"""
    c, s = cos(ang), sin(ang)

    def B(a, b, z0, du, dv, dh, m, g=None):
        x, y = cx + a * c - b * s, cy + a * s + b * c
        K.box(grp if g is None else g, x, y, z0, du, dv, dh, m, ang)

    fw, mw, tw, sw = 0.06, 0.05, 0.05, 0.028
    for a in (-w / 2 + fw / 2, w / 2 - fw / 2):
        B(a, 0, z, fw, depth, h, frame)
    for zz in (z, z + h - fw):
        B(0, 0, zz, w, depth, fw, frame)
    for k in range(1, nx):
        B(-w / 2 + w * k / nx, 0, z + fw, mw, depth * 0.9, h - 2 * fw, frame)
    for k in range(1, ny):
        B(0, 0, z + h * k / ny - tw / 2, w - 2 * fw, depth * 0.9, tw, frame)
    for i in range(nx):
        for j in range(ny):
            a0, a1 = -w / 2 + w * i / nx + fw, -w / 2 + w * (i + 1) / nx - fw
            z0, z1 = z + fw + h * j / ny, z + h * (j + 1) / ny - fw
            ac, zc = (a0 + a1) / 2, (z0 + z1) / 2
            if j < ny - 1:
                continue
            B(ac, 0.014, z0, a1 - a0, 0.02, sw, frame)
            B(ac, 0.014, z1 - sw, a1 - a0, 0.02, sw, frame)
            B(a0, 0.014, z0, sw, 0.02, z1 - z0, frame)
            B(a1 - sw, 0.014, z0, sw, 0.02, z1 - z0, frame)
            if handle and j == ny - 1:
                B(a1 - sw / 2 if i < nx / 2 else a0 + sw / 2, -0.03, zc - 0.07, 0.016, 0.03, 0.14, 'steel_rail')
    x, y = cx + s * 0.004, cy - c * 0.004
    K.quad(grp, (x - c * w / 2, y - s * w / 2, z), (x + c * w / 2, y + s * w / 2, z),
           (x + c * w / 2, y + s * w / 2, z + h), (x - c * w / 2, y - s * w / 2, z + h), glass,
           [(0, 0), (w, 0), (w, h), (0, h)])
    if sill:
        B(0, -depth * 0.5 - 0.05, z - 0.07, w + 0.16, 0.22, 0.07, sill)
        B(0, -depth * 0.5 - 0.145, z - 0.1, w + 0.2, 0.03, 0.03, sill)
    if curtain and grp_in:
        B(0, v_in, z + 0.08, w * 0.9, 0.03, h * 0.8, 'curtain_grey', grp_in)


def scooter(grp, x, y, ang, col='scooter_blue'):
    """共享电单车：两轮 + 踏板 + 电池座 + 座垫 + 立管 + 车把 + 车篮"""
    c, s = cos(ang), sin(ang)
    nx, ny = -s, c
    for a in (-0.58, 0.58):
        wx, wy = x + a * c, y + a * s
        K.tube(grp, (wx - nx * 0.05, wy - ny * 0.05, 0.23), (wx + nx * 0.05, wy + ny * 0.05, 0.23), 0.23, 'tire', 16)
        K.tube(grp, (wx - nx * 0.06, wy - ny * 0.06, 0.23), (wx + nx * 0.06, wy + ny * 0.06, 0.23), 0.09, 'rail_dark', 10)
    K.box(grp, x + 0.08 * c, y + 0.08 * s, 0.2, 0.9, 0.26, 0.08, col, ang)
    K.box(grp, x - 0.22 * c, y - 0.22 * s, 0.26, 0.55, 0.28, 0.3, col, ang)
    K.box(grp, x - 0.22 * c, y - 0.22 * s, 0.56, 0.52, 0.3, 0.07, 'black', ang)
    hx, hy = x + 0.5 * c, y + 0.5 * s
    K.box(grp, hx, hy, 0.3, 0.07, 0.07, 0.78, 'rail_dark', ang)
    K.box(grp, hx, hy, 1.06, 0.05, 0.64, 0.05, 'rail_dark', ang)
    def p(a,b,h):return (x+a*c-b*s,y+a*s+b*c,h)
    K.box(grp,*p(.63,0,.747),.33,.395,.029,'rail_dark',ang)
    K.box(grp,*p(.77,0,.92),.052,.21,.075,'white_frame',ang)
    K.box(grp,*p(-.66,0,.39),.19,.285,.105,col,ang)
    K.box(grp,*p(-.76,0,.4),.043,.162,.065,'sign_red',ang)
    for side in (-1,1):
        K.tube(grp,p(.59,side*.078,.23),p(.49,side*.079,.65),.033,col,6)
        K.tube(grp,p(-.59,side*.078,.23),p(-.28,side*.118,.46),.035,col,6)
        K.tube(grp,p(.48,side*.235,1.05),p(.43,side*.326,1.14),.032,'tire',6)
        K.box(grp,*p(.63,side*.19,.949),.34,.019,.018,'rail_dark',ang)
        for a in (.49,.59,.68,.79):K.box(grp,*p(a,side*.19,.765),.015,.016,.19,'rail_dark',ang)
    K.box(grp,*p(.79,0,.948),.02,.39,.018,'rail_dark',ang)


def street_lamp(grp, x, y, h=6.0, ang=0.0):
    K.cyl(grp, x, y, -0.03, 0.09, 0.5, 'pole_dark', segs=10, r_top=0.075)
    K.cyl(grp, x, y, 0.47, 0.06, h, 'pole_dark', segs=10, r_top=0.045)
    ax_, ay_ = x + 1.3 * cos(ang), y + 1.3 * sin(ang)
    K.tube(grp, (x, y, h + 0.4), (ax_, ay_, h + 0.55), 0.035, 'pole_dark', 8)
    K.box(grp, ax_, ay_, h + 0.5, 0.6, 0.28, 0.1, 'metal_white', ang)
    K.box(grp, ax_, ay_, h + 0.48, 0.52, 0.22, 0.02, 'lamp_lens', ang)


def bench(grp, x, y, ang, z=0.0):
    c, s = cos(ang), sin(ang)
    for v in (-0.16, 0.0, 0.16):
        K.box(grp, x - v * s, y + v * c, z + 0.42, 1.8, 0.12, 0.04, 'wood', ang)
    for a in (-0.75, 0.75):
        K.box(grp, x + a * c, y + a * s, z, 0.06, 0.44, 0.42, 'rail_dark', ang)
    for v in (0.2, 0.3):
        K.box(grp, x - v * s, y + v * c, z + 0.72, 1.8, 0.04, 0.1, 'wood', ang)
    for a in (-0.75, 0.75):
        K.box(grp, x + a * c - 0.24 * s, y + a * s + 0.24 * c, z + 0.42, 0.05, 0.05, 0.5, 'rail_dark', ang)


def trash_bin(grp, x, y, col='bin_blue', z=0.0, ang=0.0):
    K.box(grp, x, y, z, 0.42, 0.38, 0.78, col, ang)
    K.box(grp, x, y, z + 0.78, 0.46, 0.42, 0.05, 'rail_dark', ang)
    K.box(grp, x + 0.19 * sin(ang), y - 0.19 * cos(ang), z + 0.5, 0.3, 0.02, 0.16, 'black', ang)


def ceiling_fan(grp, x, y, zc):
    K.cyl(grp, x, y, zc - 0.45, 0.015, 0.45, 'pole_dark', segs=8)
    K.cyl(grp, x, y, zc - 0.5, 0.12, 0.08, 'pole_dark', segs=12)
    for k in range(3):
        a = k * 2 * pi / 3
        K.box(grp, x + 0.42 * cos(a), y + 0.42 * sin(a), zc - 0.47, 0.72, 0.14, 0.012, 'fan_blade', a)


def downpipe(grp, x, y, z0, z1, r=0.05):
    K.tube(grp, (x, y, z0), (x, y, z1), r, 'pvc_white', 10)
    zz = z0 + 1.0
    while zz < z1:
        K.box(grp, x, y, zz, r * 2.6, r * 2.6, 0.03, 'galvanized')
        zz += 2.0
