# SPDX-License-Identifier: GPL-3.0-only
"""Materials for the hotel, gymnasium and archives. Object-space metres, no images of the real building."""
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
    if kind=='清晰幕墙玻':
        # Clear low-iron architectural glass so interior switchback staircase & foyer read crisply
        tint_n=noise(-918,291,2.2,'清晰玻微差',2.2,(1.2,1.2,.45))
        col=ramp(tint_n,-540,360,'清透浅青玻',[(.22,amount(.88)),(.78,amount(1.06))])
        link(col,spec['Base Color'])
        spec['Transmission Weight'].default_value=.92
        spec['IOR'].default_value=1.505
        spec['Coat Weight'].default_value=.24
        spec['Coat Roughness'].default_value=.025
        rough(tint_n,.008,.035)
        return mat
    if kind=='幕墙通透玻':
        tint_n=noise(-918,291,2.6,'玻璃微色差',2.5,(1.2,1.2,.45))
        col=ramp(tint_n,-540,360,'青蓝玻色',[(.22,amount(.82)),(.78,amount(1.18))])
        link(col,spec['Base Color'])
        spec['Transmission Weight'].default_value=.68
        spec['IOR'].default_value=1.515
        spec['Coat Weight'].default_value=.58
        spec['Coat Roughness'].default_value=.03
        rough(tint_n,.012,.055)
        return mat
    if kind in ('白瓷砖墙面','墨绿釉面瓷砖','红砖条砖墙','白色马赛克瓷砖'):
        is_teal=(kind=='墨绿釉面瓷砖')
        is_brick=(kind=='红砖条砖墙')
        is_mosaic=(kind=='白色马赛克瓷砖')
        # Procedural architectural masonry/tile grid in object-space metres
        sep=node('SeparateXYZ',-1320,380,'拆坐标')
        link(tex,sep.inputs['Vector'])
        add_xy=node('Math',-1120,440,'展平水平轴')
        add_xy.operation='ADD'
        link(sep.outputs['X'],add_xy.inputs[0])
        link(sep.outputs['Y'],add_xy.inputs[1])
        comb=node('CombineXYZ',-940,420,'砖缝平面')
        link(add_xy.outputs['Value'],comb.inputs['X'])
        link(sep.outputs['Z'],comb.inputs['Y'])
        brk=node('TexBrick',-740,420,'方砖网格')
        brk.offset=0.5 if is_brick else 0.0
        brk.squash=1.0
        link(comb.outputs['Vector'],brk.inputs['Vector'])
        if is_brick:
            # Narrow horizontal Lingnan terracotta strip bricks (~24 cm x 6 cm running bond)
            brk.inputs['Scale'].default_value=4.1
            brk.inputs['Brick Width'].default_value=0.96
            brk.inputs['Row Height'].default_value=0.25
            brk.inputs['Mortar Size'].default_value=0.016
            brk.inputs['Mortar Smooth'].default_value=0.20
            brk.inputs['Color1'].default_value=(*amount(.76),1.)
            brk.inputs['Color2'].default_value=(*amount(1.16),1.)
            brk.inputs['Mortar'].default_value=(.22,.20,.18,1.)
        elif is_mosaic:
            # Crisp ~5 cm x 5 cm square white ceramic mosaic tiles
            brk.inputs['Scale'].default_value=18.5
            brk.inputs['Brick Width'].default_value=1.0
            brk.inputs['Row Height'].default_value=1.0
            brk.inputs['Mortar Size'].default_value=0.068
            brk.inputs['Mortar Smooth'].default_value=0.16
            brk.inputs['Color1'].default_value=(*amount(.92),1.)
            brk.inputs['Color2'].default_value=(*amount(1.04),1.)
            brk.inputs['Mortar'].default_value=(.30,.31,.30,1.)
        else:
            brk.inputs['Scale'].default_value=6.2 if is_teal else 5.8
            brk.inputs['Brick Width'].default_value=1.0
            brk.inputs['Row Height'].default_value=1.0
            brk.inputs['Mortar Size'].default_value=0.055 if is_teal else 0.050
            brk.inputs['Mortar Smooth'].default_value=0.20
            brk.inputs['Color1'].default_value=(*amount(.90),1.)
            brk.inputs['Color2'].default_value=(*amount(1.06),1.)
            brk.inputs['Mortar'].default_value=(*(amount(.42) if is_teal else (.36,.38,.36)),1.)
        weath=noise(-1020,60,1.4,'外墙雨渍',4.2,(3.5,3.5,.55))
        w_ramp=ramp(weath,-640,60,'雨渍系数',[(.24,.84),(.55,.98),(.82,1.03)])
        col=mul(brk.outputs['Color'],w_ramp,-220,380,'瓷砖风化')
        link(col,spec['Base Color'])
        spec['Specular IOR Level'].default_value=.42 if is_teal else (.32 if is_mosaic else .24)
        spec['Coat Weight'].default_value=.50 if is_teal else (.28 if is_mosaic else (.08 if is_brick else .16))
        spec['Coat Roughness'].default_value=.14 if is_teal else (.22 if is_mosaic else .32)
        rough(weath,.20 if is_teal else (.32 if is_mosaic else (.48 if is_brick else .36)),
              .40 if is_teal else (.50 if is_mosaic else (.74 if is_brick else .58)))
        bump(brk.outputs['Fac'],.34 if is_brick else (.24 if is_mosaic else .28),
             .0038 if is_brick else (.0018 if is_mosaic else .0026))
        return mat
    if kind=='不锈钢金属':
        fine=noise(-1028,315,180.,'不锈钢拉丝',2.4,(1.0,1.0,10.0))
        macro=noise(-1028,-40,2.2,'金属微差',3.0)
        col=ramp(macro,-598,120,'不锈钢色',[(.22,amount(.88)),(.78,amount(1.08))])
        link(col,spec['Base Color'])
        spec['Metallic'].default_value=.88
        spec['Coat Weight'].default_value=.15
        rough(fine,.18,.34)
        bump(fine,.06,.0002)
        return mat
    if kind=='白门框面板':
        fine=noise(-1028,315,120.,'铝塑板细纹',2.4)
        macro=noise(-1028,-40,1.1,'板面柔和明暗',3.0,(2.5,2.5,.6))
        col=ramp(macro,-598,120,'哑白饰面板',[(.20,amount(.93)),(.78,amount(1.04))])
        link(col,spec['Base Color'])
        spec['Specular IOR Level'].default_value=.36
        spec['Coat Weight'].default_value=.12
        spec['Coat Roughness'].default_value=.28
        rough(fine,.34,.52)
        bump(fine,.06,.0003)
        return mat
    if kind=='块石挡墙':
        # Rubble stone retaining skirt matching lakeside masonry retaining wall
        vor=node('TexVoronoi',-960,460,'毛石块分格')
        vor.feature='DISTANCE_TO_EDGE'
        link(tex,vor.inputs['Vector'])
        vor.inputs['Scale'].default_value=2.6
        vor.inputs['Randomness'].default_value=0.85
        vor_c=node('TexVoronoi',-960,260,'石块色差')
        vor_c.feature='F1'
        link(tex,vor_c.inputs['Vector'])
        vor_c.inputs['Scale'].default_value=2.6
        vor_c.inputs['Randomness'].default_value=0.85
        grain=noise(-960,-20,18.0,'石面粗粒',4.5)
        stone_var=ramp(vor_c.outputs['Distance'],-580,260,'毛石明暗',[(.15,amount(.62)),(.55,amount(.96)),(.88,amount(1.24))])
        seam=ramp(vor.outputs['Distance'],-580,460,'石缝灰浆',[(.045,(.14,.135,.125)),(.095,(1.,1.,1.))])
        col=mul(mul(stone_var,seam,-240,400,'块石拼缝'),ramp(grain,-580,-20,'石面颗粒',[(.22,.78),(.78,1.15)]),-40,380,'毛石表面')
        link(col,spec['Base Color'])
        spec['Specular IOR Level'].default_value=.26
        rough(grain,.68,.92)
        bump(vor.outputs['Distance'],.52,.018)
        return mat
    if kind=='清水白混凝土':
        drip=noise(-1028,675,1.35,'雨痕微纹',4.0,(4.2,4.2,.52))
        grit=noise(-1028,315,92.,'砂浆微粒',3.0)
        col=mul(ramp(grit,-598,120,'混凝土基色',[(.22,amount(.90)),(.78,amount(1.04))]),
                ramp(drip,-598,640,'微风化',[(.22,.84),(.55,.97),(.82,1.03)]),-191,445,'白混凝土')
        link(col,spec['Base Color'])
        spec['Specular IOR Level'].default_value=.28
        rough(grit,.58,.86)
        bump(grit,.18,.0008)
        return mat
    if kind=='钢构金属':
        fine=noise(-1028,315,110.,'喷漆细纹',2.8)
        macro=noise(-1028,-40,1.6,'漆面明暗',3.4)
        col=ramp(macro,-598,120,'金属漆色',[(.22,amount(.84)),(.78,amount(1.10))])
        link(col,spec['Base Color'])
        spec['Metallic'].default_value=.58
        spec['Coat Weight'].default_value=.20
        rough(fine,.28,.48)
        bump(fine,.08,.0003)
        return mat
    if kind=='透光弧棚':
        # Ribbed translucent warm polycarbonate sheet on steel arches
        rib=noise(-940,340,24.,'波纹筋',2.5,(8.5,1.2,1.2))
        dust=noise(-940,-20,2.2,'棚面雨尘',4.2,(1.4,1.4,.6))
        col=ramp(dust,-540,380,'阳光透片',[(.22,amount(.78)),(.76,amount(1.12))])
        link(col,spec['Base Color'])
        spec['Transmission Weight'].default_value=.58
        spec['IOR'].default_value=1.58
        spec['Coat Weight'].default_value=.32
        spec['Coat Roughness'].default_value=.18
        rough(dust,.26,.46)
        bump(rib,.16,.0018)
        return mat
    if kind=='浅绿磨砂玻':
        mist=noise(-940,320,4.8,'磨砂微纹',3.4,(1.5,1.5,.8))
        col=ramp(mist,-540,360,'青绿玻色',[(.24,amount(.86)),(.78,amount(1.08))])
        link(col,spec['Base Color'])
        spec['Transmission Weight'].default_value=.38
        spec['IOR'].default_value=1.52
        spec['Coat Weight'].default_value=.48
        spec['Coat Roughness'].default_value=.09
        rough(mist,.20,.34)
        bump(mist,.08,.0004)
        return mat
    if kind=='屋顶金字':
        patina=noise(-940,300,3.2,'金字微斑',3.6)
        fine=noise(-940,-40,96.,'拉丝金面',2.6)
        col=ramp(patina,-540,360,'鎏金色',[(.22,amount(.76)),(.75,amount(1.16))])
        link(col,spec['Base Color'])
        spec['Metallic'].default_value=.88
        spec['Coat Weight'].default_value=.22
        rough(fine,.19,.36)
        bump(fine,.10,.0003)
        return mat
    if kind=='檐下深风化':
        drip=noise(-1028,675,2.4,'重檐雨痕',4.6,(6.2,6.2,.45))
        grit=noise(-1028,315,112.,'粗混凝土砂面',3.2)
        col=ramp(drip,-598,420,'暗渍红檐',[(.20,amount(.48)),(.52,amount(.82)),(.82,amount(1.04))])
        link(col,spec['Base Color'])
        rough(grit,.62,.92)
        bump(grit,.34,.0018)
        return mat
    if kind=='坡棚红瓦':
        streak=noise(-1028,500,3.4,'瓦面雨痕',3.8,(5.0,1.2,1.2))
        col=ramp(streak,-598,360,'陶瓦色',[(.22,amount(.78)),(.76,amount(1.10))])
        link(col,spec['Base Color'])
        spec['Coat Weight'].default_value=.18
        rough(streak,.36,.58)
        bump(streak,.18,.0012)
        return mat
    if kind=='青瓷':
        spec['Base Color'].default_value=(*base,1.)
        spec['Coat Weight'].default_value=.53
        spec['Coat Roughness'].default_value=.107
        spec['Roughness'].default_value=.235
        return mat
    if kind=='织面坐垫':
        fine=noise(-920,300,735.,'布纹',2.3,(1.,1.38,1.))
        col=ramp(fine,-540,360,'棕色织面',[(.19,amount(.59)),(.8,amount(.92))])
        link(col,spec['Base Color'])
        spec['Sheen Weight'].default_value=.19
        spec['Roughness'].default_value=.79
        bump(fine,.16,.00043)
        return mat
    if kind=='榉木清漆':
        v=noise(-969,346,3.81,'木纹走向',4.6,(1.36,1.28,13.07))
        r=noise(-966,-34,47.3,'细直纹',3.,(1.,.9,3.78))
        col=ramp(v,-549,416,'深浅木芯',[(.249,amount(.476)),(.729,amount(1.33))])
        col=mul(col,ramp(r,-545,36,'细纹',[(.35,.731),(.677,1.21)]),4,372,'木胎')
        rough(r,.27,.54);bump(r,.296,.00048)
        spec['Coat Weight'].default_value=.26
        spec['Coat Roughness'].default_value=.243
    elif kind in ('红褐色面漆','陶红面漆','金属边沿'):
        vertical=noise(-1028,675,1.72,'檐水竖痕',4.1,(5.12,5.24,.573))
        fine=noise(-1028,315,128.,'细砂面与细划痕',2.9)
        faded=noise(-1028,-49,1.724,'局部褪色',3.9)
        r=ramp(vertical,-598,674,'抹痕',[(.259,.735),(.447,.979),(.755,1.046)])
        col=ramp(faded,-598,109,'涂膜',[(.21,amount(.762)),(.715,amount(1.083))])
        col=mul(col,r,-191,445,'风化')
        rough(fine,.469 if kind!='陶红面漆' else .56,.828 if kind!='陶红面漆' else .88)
        bump(fine,.254,.00078)
        if kind=='陶红面漆':
            spec['Specular IOR Level'].default_value=.30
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
    site=o.get('site')
    if site not in ('center-zhuyuan','center-zhuyuan-east','center-tianjiabing','center-archives'):
        return
    label=o['part']
    def match(keys):
        return any(k in label for k in keys.split())
    if site=='center-archives':
        if match('采光玻璃顶 玻璃雨棚板'):
            kind='透光弧棚'
        elif match('铝框 竖框 横框 面板暗缝 挂牌刻线 玻璃雨棚框 雨棚钢挑梁'):
            kind='钢构金属'
        elif match('玻璃门扇'):
            kind='清晰幕墙玻'
        elif match('玻璃'):
            kind='幕墙通透玻'
        elif match('不锈钢 护栏柱 护栏管 护栏立柱 护栏横杆 扶手立柱 挂牌 银铝门楣横梁 墙装设备盒 排风帽'):
            kind='不锈钢金属'
        elif '白门框' in label and '顶压条' in label:
            kind='不锈钢金属'
        elif match('红砖 窗洞侧壁 东檐花架'):
            kind='红砖条砖墙'
        elif match('马赛克 顶压条 窗间梁'):
            kind='白色马赛克瓷砖'
        elif match('右主墩面板 左主墩面板 上部幕屏 露台侧壁 白色边框底座 铝格构 端封板'):
            kind='白门框面板'
        elif match('花岗岩下级台阶 花岗岩上级平台'):
            kind='红麻石'
        elif match('基座 石缘 平屋面隔热层') or label=='东凸翼 · 屋面':
            kind='火烧花岗岩'
        elif match('门厅红地垫 红色防撞条'):
            kind='红褐色面漆'
        elif match('悬挑底板 露台内底板 露台地面 露台顶盖 阳台楼板 首层廊地 室内 设备风箱'):
            kind='清水白混凝土'
        else:
            return
        o.data.materials[0]=finish(kind,o['swatch'])
        if kind in ('红砖条砖墙','白色马赛克瓷砖','白门框面板','清水白混凝土','火烧花岗岩','红麻石') and not o.modifiers and len(o.data.polygons)<=1800:
            mod=o.modifiers.new('建筑微倒角','BEVEL')
            mod.width=.009 if kind not in ('火烧花岗岩','红麻石') else .007
            mod.segments=2
            mod.limit_method='ANGLE'
            mod.harden_normals=True
            mod.use_clamp_overlap=True
        return
    if site=='center-tianjiabing':
        if match('半透明阳光板'):
            kind='透光弧棚'
        elif match('二层浅绿磨砂玻'):
            kind='浅绿磨砂玻'
        elif match('通高幕墙玻璃 顶斜幕墙玻 玻璃门扇 外推气窗玻'):
            kind='清晰幕墙玻'
        elif match('三层通透窗玻 首层窗玻 北立面窗玻 侧缝竖窗玻 高窗暗玻 底层通风窗玻'):
            kind='幕墙通透玻'
        elif match('白色面砖凸板'):
            kind='白瓷砖墙面'
        elif match('墨绿瓷砖 墨绿窗裙 首层墨绿墙'):
            kind='墨绿釉面瓷砖'
        elif match('坡地毛石勒脚'):
            kind='块石挡墙'
        elif match('花岗岩平台 无障碍坡道 压顶 垫石 平台侧护坎 坡道前护坎 场馆石铭牌 铭牌刻线'):
            kind='火烧花岗岩'
        elif match('波浪金属屋面 暗灰封边 雨棚深灰收边 悬挑雨棚板 连廊雨棚 钢挑梁 钢斜撑 副撑杆 桁架 钢檩条 钢次梁 跨中次梁 悬挑钢梁 悬挑斜撑 立边肋 斜拉钢杆 斜拉墙锚座 不锈钢拉手 拉手支座 栏杆扶手 平台栏杆 内护栏 幕墙竖框 幕墙横框 顶斜收边梁 绿色百叶 绿框'):
            kind='钢构金属'
        elif match('红色防撞条 暖色内墙 首层室内地坪'):
            kind='红褐色面漆'
        elif match('主柱墩 柱面凸线 压顶梁 下梁 横梁 门间中柱 白色腰线 退进背墙 面板暗缝 门套 门扇铝框 侧缝横框 窗白框 外推气窗扇 平台板 休息平台 折返楼梯 内柱 门厅 内衬 侧墙 背墙 顶板'):
            kind='清水白混凝土'
        else:
            return
        o.data.materials[0]=finish(kind,o['swatch'])
        if kind in ('清水白混凝土','白瓷砖墙面','墨绿釉面瓷砖','火烧花岗岩') and not o.modifiers and len(o.data.polygons)<=1800:
            mod=o.modifiers.new('建筑微倒角','BEVEL')
            mod.width=.010 if kind!='火烧花岗岩' else .008
            mod.segments=2
            mod.limit_method='ANGLE'
            mod.harden_normals=True
            mod.use_clamp_overlap=True
        return
    if site=='center-zhuyuan-east':
        if match('透光弧形顶板'):
            kind='透光弧棚'
        elif match('浅绿饰板 浅绿磨砂玻'):
            kind='浅绿磨砂玻'
        elif label.startswith('屋顶金字 · ') and label[-1] in '竹園賓館':
            kind='屋顶金字'
        elif match('深挑檐底板 挑檐暗边 顶板滴水 雨棚滴水沿 滴水暗槽 挑檐立边'):
            kind='檐下深风化'
        elif match('小红坡雨棚 雨棚瓦肋'):
            kind='坡棚红瓦'
        elif match('客房玻璃 窗下固定玻 推拉窗玻璃 下固定玻璃 廊下小窗玻 西门玻璃门 大窗玻璃 东端窗玻 底层窗玻璃 桌面转盘'):
            kind='薄玻璃'
        elif match('石裙 石地 石踏步 石面 石窗台 东端窗台 落地石阶 石座 勒脚石压条 砌石灰缝 砌石竖缝 石阶北护墙 外梯下平台 铺地垫层 砌石驳岸 驳岸石压顶 窗台压板 门廊地面 屋顶隔热层 屋面防水层 屋顶砂面'):
            kind='火烧花岗岩'
        elif match('铝 钢 铁栏 百叶 白框 窗框 窗扇细框 外墙爬梯 爬梯踏棍 爬梯撑脚 外梯扶手 扶手墙托 落水管 管箍 排水管 排水弯头 外露灰管 排风扇 灯杆 灯帽 庭园灯座 底座 泛光灯头 圆桶水箱 圆桶顶盖 空调 外机 设备柜 横条 竖条 竖撑 斜撑 压条 檩条 桁架 支柱 拉杆 托架'):
            kind='金属边沿'
        elif match('墙 格构 檐 压顶 烟道 排风墩 门廊方柱 砖砌 夹层砖柱 门头挑板 西门挑板雨棚 返边 窗侧 梯间 栏墙 扶墙 实体 出挑顶板 门楣过梁 屋面结构 外梯上平台 台下一层主体 分格带 分格缝'):
            kind='陶红面漆'
        else:
            return
        o.data.materials[0]=finish(kind,o['swatch'])
        if kind in ('陶红面漆','火烧花岗岩','檐下深风化') and not o.modifiers and len(o.data.polygons)<=1800:
            mod=o.modifiers.new('建筑微倒角','BEVEL')
            mod.width=.012 if kind!='火烧花岗岩' else .008
            mod.segments=2
            mod.limit_method='ANGLE'
            mod.harden_normals=True
            mod.use_clamp_overlap=True
        return
    if match('石踏面 立石板 斜墙身 灰石压顶 歇台面层 平台压石 落地墙压顶 道路衔接 平缘石 侧廊路面 铺地石'):
        kind='火烧花岗岩'
    elif match('花岗岩圆柱 柱脚'):
        kind='红麻石'
    elif match('石地 石材门套 柜台边墩 浅石门梃 石材横楣'):
        kind='金线米黄'
    elif match('陶红 上檐带 红山墙 靠门竖肋 背墙窗下砖带 排水挑边 端部封墙 屋顶女儿墙'):
        kind='红褐色面漆'
    elif match('青瓷杯'):
        kind='青瓷'
    elif match('候客') and match('底垫'):
        kind='织面坐垫'
    elif match('内廊木门 木门竖边 木门上框'):
        kind='榉木清漆'
    elif match('门锁执手 门锁面板 不锈钢垫圈 不锈钢螺钉 金属压圈 金属颈座 金属轴套 门镜金属'):
        kind='不锈钢金属'
    elif match('铝梁 封口 百叶铝槽 雨棚封檐 窗挺 不锈钢包边 水平百叶'):
        kind='金属边沿'
    elif match('侧玻固定扇 推拉玻璃 高侧玻璃 窗下固定玻璃 微开气窗 深窗玻璃'):
        kind='薄玻璃'
    elif label.startswith('候客') and match('木 扶手 座板 靠背 嵌芯板 画框 桌面 桌腿 桌边 搭脑 压顶'):
        kind='榉木清漆'
    else:
        return
    o.data.materials[0]=finish(kind,o['swatch'])
    if kind=='青瓷':
        for poly in o.data.polygons:
            poly.use_smooth=len(poly.vertices)==4
    if kind in ('榉木清漆','织面坐垫') or match('门锁执手 门锁面板'):
        mod=next((m for m in o.modifiers if m.type=='BEVEL'),None)
        if not mod:
            mod=o.modifiers.new('细部圆角','BEVEL')
        mod.width=(.016 if kind=='织面坐垫' else .001 if match('木盘 木茶几')
                   else .009 if match('门锁执手') else .0045 if match('门锁面板')
                   else .003 if match('内廊木门 木门') else .006)
        mod.segments=4
        mod.harden_normals=True
        mod.limit_method='ANGLE'
    if kind=='红麻石':
        for face in o.data.polygons:
            face.use_smooth=abs(face.normal.z)<.3
