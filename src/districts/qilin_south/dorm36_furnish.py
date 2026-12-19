# SPDX-License-Identifier: GPL-3.0-only
"""启林南 36 栋近景精装与程序材质。严格复用 R60/R74.4 既有 40 个泰九共享网格，零新增贴图。"""
from importlib.util import module_from_spec, spec_from_file_location
from math import atan2, pi
from pathlib import Path
import random
import bpy

HERE = Path(__file__).resolve().parent


def _load_mod(name, filename):
    spec = spec_from_file_location(name, HERE / filename)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_shared(furnish_mod, keys):
    """复用 furnish.py 的 40 个无贴图共享网格，保留其安全校验。"""
    return furnish_mod.load(keys)


def finishes36(pack):
    """连续局部坐标的褐砖、蓝灰马赛克、坡地台基与散水程序着色。"""
    brick_names = {
        '首层褐砖外贴层', '首层承重体', '首层窄窗窗裙', '首层窄窗上楣',
        '底层砖面柱', '西连廊首层砖墙', '中段红褐体量',
    }
    mosaic = {
        '北立面蓝灰边框肢', '北边框顶横梁', '阳台实体分墙', '浅蓝灰墙身', '侧向山墙', '东西山墙整面饰层',
        '端部接墙', '阳台门头墙', '阳台下窗墙', '背墙侧肢', '阳台矮墙', '角部凹阳台矮裙',
        '南段外廊墙', '南外廊东段素墙', '南廊端墙', '南蓝色栏板', '首层南廊柱',
        '西南小阳台白栏板', '西南小阳台侧栏',
        '西连廊东侧墙', '西连廊方柱', '西连廊白实心栏板', '西连廊顶白栏板',
        '西连廊蓝裙墙', '西连廊顶蓝裙墙', '西连廊错层护栏',
        '东连廊立柱', '东连廊首层柱', '东连廊蓝裙墙', '东连廊女儿墙',
    }
    yaw36 = atan2(215.871 - 216.159, 983.530 - 876.370)
    for ob in pack.objects:
        label = ob.get('part', '')
        if ob.type != 'MESH' or not ob.data.materials:
            continue
        if label in brick_names or label in mosaic:
            brick = label in brick_names
            key = '启林南 36 / ' + ('褐砖 ' if brick else '蓝灰砖 ') + ob.get('swatch', '')
            if key in bpy.data.materials:
                ob.data.materials[0] = bpy.data.materials[key]
                continue
            mat = ob.data.materials[0].copy()
            mat.name = key
            ob.data.materials[0] = mat
            tree = mat.node_tree
            bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')

            def node(kind, x, y):
                n = tree.nodes.new('ShaderNode' + kind)
                n.location = (x, y)
                return n

            wire = tree.links.new
            source = node('TexCoord', -2125, 1167)
            turn = node('VectorRotate', -1870, 1167)
            turn.rotation_type = 'Z_AXIS'
            turn.inputs['Angle'].default_value = -yaw36
            wire(source.outputs['Object'], turn.inputs['Vector'])
            sep = node('SeparateXYZ', -1630, 1167)
            wire(turn.outputs[0], sep.inputs[0])
            hor = node('Math', -1430, 1282)
            hor.operation = 'ADD'
            wire(sep.outputs[0], hor.inputs[0])
            wire(sep.outputs[1], hor.inputs[1])
            coord = node('CombineXYZ', -1232, 1167)
            wire(hor.outputs[0], coord.inputs[0])
            wire(sep.outputs[2], coord.inputs[1])
            tile = node('TexBrick', -1008, 1167)
            tile.offset = 0
            tile.offset_frequency = 2
            values = {
                'Color1': (0.783, 0.753, 0.737, 1) if brick else (0.795, 0.838, 0.858, 1),
                'Color2': (0.988, 0.969, 0.951, 1) if brick else (0.942, 0.964, 0.982, 1),
                'Mortar': (0.378, 0.354, 0.334, 1) if brick else (0.618, 0.664, 0.702, 1),
                'Scale': 1.0,
                'Mortar Size': 0.0027 if brick else 0.00102,
                'Mortar Smooth': 0.021,
                'Brick Width': 0.293 if brick else 0.113,
                'Row Height': 0.294 if brick else 0.052,
            }
            for k, v in values.items():
                tile.inputs[k].default_value = v
            wire(coord.outputs[0], tile.inputs['Vector'])
            dirt = node('TexNoise', -984, 718)
            dirt.inputs['Scale'].default_value = 1.634
            dirt.inputs['Roughness'].default_value = 0.743
            dirt.inputs['Detail'].default_value = 4.719
            wire(turn.outputs[0], dirt.inputs[0])
            stains = node('ValToRGB', -725, 717)
            for el, pos, col in zip(
                stains.color_ramp.elements,
                (0.268, 0.59),
                ((0.485, 0.460, 0.430, 1.0), (0.985, 0.978, 0.955, 1.0)),
            ):
                el.position = pos
                el.color = col
            wire(dirt.outputs[0], stains.inputs[0])
            age = node('MixRGB', -428, 826)
            age.blend_type = 'MULTIPLY'
            age.inputs[0].default_value = 0.383 if brick else 0.420
            wire(tile.outputs[0], age.inputs[1])
            wire(stains.outputs[0], age.inputs[2])
            mix = node('MixRGB', -212, 456)
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 0.800
            if bs.inputs['Base Color'].is_linked:
                wire(bs.inputs['Base Color'].links[0].from_socket, mix.inputs[1])
            else:
                mix.inputs[1].default_value = bs.inputs['Base Color'].default_value
            wire(age.outputs[0], mix.inputs[2])
            wire(mix.outputs[0], bs.inputs['Base Color'])
            bump = node('Bump', -449, -562)
            bump.invert = True
            bump.inputs['Distance'].default_value = 0.00117 if brick else 0.00056
            bump.inputs['Strength'].default_value = 0.40
            wire(tile.outputs['Fac'], bump.inputs['Height'])
            if bs.inputs['Normal'].is_linked:
                wire(bs.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
            wire(bump.outputs[0], bs.inputs['Normal'])


def paving36(pack):
    """顺坡散水、坡地混凝土台基与土缘的微表面斑驳与凹凸。"""
    labels = (
        '北墙散水', '西墙散水', '西连廊棚下硬地', '南廊散水',
        '北墙土缘', '西墙土缘', '西连廊棚土缘', '南廊土缘',
        '坡地台基体', '西连廊基座',
    )
    for ob in pack.objects:
        label = ob.get('part', '')
        if label not in labels or ob.type != 'MESH' or not ob.data.materials:
            continue
        soil = '土' in label
        name = '启林南 36 / ' + ('土缘 ' if soil else '地坪 ') + ob.get('swatch', '')
        if name in bpy.data.materials:
            ob.data.materials[0] = bpy.data.materials[name]
            continue
        mat = ob.data.materials[0].copy()
        mat.name = name
        ob.data.materials[0] = mat
        tree = mat.node_tree
        add = tree.nodes.new
        wire = tree.links.new
        bs = next(v for v in tree.nodes if v.type == 'BSDF_PRINCIPLED')
        tex = next((v for v in tree.nodes if v.type == 'TEX_COORD'), None)
        if tex is None:
            tex = add('ShaderNodeTexCoord')
            tex.location = (-1350, -400)
        weather = add('ShaderNodeTexNoise')
        weather.location = (-1090, -535)
        weather.inputs['Scale'].default_value = 13.6 if soil else 3.45
        weather.inputs['Roughness'].default_value = 0.756
        weather.inputs['Detail'].default_value = 6.1
        wire(tex.outputs['Object'], weather.inputs['Vector'])
        tint = add('ShaderNodeValToRGB')
        tint.location = (-794, -514)
        for i, (pos, val) in enumerate(((0.286, (0.207, 0.184, 0.141, 1)), (0.647, (0.948, 0.951, 0.976, 1)))):
            elem = tint.color_ramp.elements[i]
            elem.position = pos
            elem.color = val
        wire(weather.outputs['Fac'], tint.inputs[0])
        mix = add('ShaderNodeMixRGB')
        mix.location = (-351, 304)
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 0.873 if soil else 0.52
        if bs.inputs['Base Color'].is_linked:
            wire(bs.inputs['Base Color'].links[0].from_socket, mix.inputs[1])
        else:
            mix.inputs[1].default_value = bs.inputs['Base Color'].default_value
        wire(tint.outputs['Color'], mix.inputs[2])
        wire(mix.outputs[0], bs.inputs['Base Color'])
        relief = add('ShaderNodeBump')
        relief.location = (-309, -336)
        relief.inputs['Distance'].default_value = 0.0098 if soil else 0.0035
        relief.inputs['Strength'].default_value = 0.438 if soil else 0.24
        wire(weather.outputs['Fac'], relief.inputs['Height'])
        if bs.inputs['Normal'].is_linked:
            wire(bs.inputs['Normal'].links[0].from_socket, relief.inputs['Normal'])
        wire(relief.outputs[0], bs.inputs['Normal'])


def apply_glass(pack, furnish_mod, mesh):
    mat = next(q for q in mesh.materials if q.name.startswith(furnish_mod.SOURCE + '清玻'))
    glass_parts = {'高侧玻璃', '推拉玻璃', '微开气窗', '背窗玻璃'}
    for o in pack.objects:
        if o.get('part', '') not in glass_parts:
            continue
        if len(o.data.materials):
            o.data.materials[0] = mat
        else:
            o.data.materials.append(mat)


class Plan36:
    def __init__(self, pack, sid='qilin-south-36'):
        self.sid = sid
        self.code = '36'
        self.furnish = _load_mod('qilin_furnish_shared36', 'furnish.py')
        self.data = _load_mod('qilin_dorm36_shell', 'dorm36.py')
        self.front = self.data.Local(None, self.data.B36)
        keys = (
            self.furnish.SHARED
            + [self.furnish.WINDOW, self.furnish.DOOR, self.furnish.PLANT]
            + self.furnish.VARIANTS
            + self.furnish.FABRICS
        )
        self.meshes = load_shared(self.furnish, keys)
        apply_glass(pack, self.furnish, self.meshes[self.furnish.WINDOW])
        root = next(
            ob for ob in pack.objects
            if ob.type == 'EMPTY' and ob.get('site') == sid and ob.get('parcel') == '1159609640'
        )
        self.root = bpy.data.collections.new('启林南 36 / 近景门窗与共享组件')
        pack.children.link(self.root)
        self.base = bpy.data.objects.new('启林南 36 / 立面局部基准', None)
        self.root.objects.link(self.base)
        self.base.parent = root
        self.base.location = (self.front.x - root.location.x, self.front.y - root.location.y, 0.0)
        self.base.rotation_euler.z = self.front.yaw
        self.base.empty_display_size = 0.19
        self.groups = {}
        self.rng = random.Random(656)
        self.counts = {}

    def put(self, group, label, mesh, xyz, yaw=0.0, parent=None):
        if group not in self.groups:
            c = bpy.data.collections.new('启林南 36 / ' + group)
            self.root.children.link(c)
            self.groups[group] = c
        if isinstance(mesh, str):
            mesh = self.meshes[mesh]
        o = bpy.data.objects.new('36 / ' + label, mesh)
        self.groups[group].objects.link(o)
        o.parent = self.base if parent is None else parent
        o.location = xyz
        o.rotation_euler.z = yaw
        o['site'] = self.sid
        o['part'] = label
        if mesh is None:
            o.empty_display_size = 0.065
            o.empty_display_type = 'PLAIN_AXES'
        self.counts[group] = self.counts.get(group, 0) + 1
        return o

    def north_room(self, x, z, i, k):
        """36 栋北立面 33 跨阳台门扇、近窗首段家具、2022 外机与晾晒盆栽（面向 +y 主干道）。"""
        rng = self.rng
        fm = self.furnish
        d = self.front.depth
        wy = d - 1.60  # 8.679 m
        tag = f'北 {k + 1} 排 {i + 1} 跨'

        # 阳台门沿东侧门框铰链向楼内（-y）开启，yaw = pi + angle。
        angle = rng.choice((0.0, 0.002, 0.065, 0.140, 0.34, 0.72, 1.12, 1.26))
        hinge = (x - 0.073, wy - 0.003, z)
        ob = self.put('01 门扇与执手', tag + ' 门扇', fm.WINDOW, hinge, pi + angle)
        ob['设计开启角'] = angle
        ob['铰链轴'] = 'Local Z'

        # 窗内靠窗第一组钢床与组合柜（位于东侧窗下，背靠东分户墙，避开西侧内开门扇与 core_y1=5.40）。
        ref = self.put('02 窗内近段', tag + ' 窗内第一段', None, (x + 0.925, wy - 1.88, z + 0.001), -pi / 2)
        for title, part in (('上铺与钢架', fm.RACK), ('组合柜', fm.DESK), ('床单与枕被', rng.choice(fm.BED))):
            self.put('02 窗内近段', title, part, (0, 0, 0), parent=ref)
        self.put('02 窗内近段', '木椅', fm.CHAIR, (-0.404, -0.741, 0), rng.uniform(-0.1, 0.1), parent=ref)
        if rng.random() < 0.56:
            self.put('03 窗帘及床帘', '床帘或蚊帐', rng.choice(fm.CURTAINS), (0, 0, 0), parent=ref)
        if rng.random() < 0.58:
            idx = rng.randrange(6)
            width = (0.211, 0.273, 0.458, 0.551, 0.827, 0.899)[idx]
            self.put('03 窗帘及床帘', tag + ' 窗后软帘', fm.veil(idx), (x + 0.990 - width * 0.5, wy - 0.285, z + 0.817))

        active = (5 * i + 3 * k) % 17 in (0, 3, 8)
        px, py = x - 0.30, wy - 1.65
        group = '06 室内灯具与日用灯光'
        self.put(group, tag + ' 顶灯', fm.fixture(active), (px, py, z + 2.773))
        if active:
            lamp = bpy.data.lights.new('36 / ' + tag + ' 顶灯', 'AREA')
            lamp.color = (0.962, 0.932, 0.807)
            lamp.energy = 12.0
            lamp.shape = 'RECTANGLE'
            lamp.size = 0.156
            lamp.size_y = 0.92
            lo = self.put(group, tag + ' 室内照明', lamp, (px, py, z + 2.732))
            lo.visible_glossy = False

        # 2022 空调改造外机（朝北 +y，yaw = pi，稳坐于外机承托挑板上）。
        side = -1 if i % 2 == 0 else 1
        anchor = (x + 0.515 * side, d + 0.256, z + 0.556)
        if k < 3:
            model = fm.VARIANTS[1] if (i + 3 * k + 1) % 5 else fm.VARIANTS[(i + k) % 4]
        else:
            model = rng.choices(fm.VARIANTS, weights=(2, 4, 1, 1))[0]
        self.put('04 空调与托架', tag + ' 分体外机', model, anchor, pi)
        self.put('04 空调与托架', tag + ' 包边进风孔', fm.array34(model == fm.VARIANTS[1]), anchor, pi)

        # 阳台晾晒衣物与窗台盆栽（场景尺度推定）。
        qty = rng.choice([0, 0, 0, 1, 1, 1, 2, 2, 2, 3])
        order = rng.sample(fm.FABRICS, qty)
        cloth = [fm.DRY + '1', fm.DRY + '1.002', fm.DRY + '3', fm.DRY + '3.002', fm.DRY + '3.003', fm.DRY + '4', fm.DRY + '2.004']
        if qty > 1 and not set(order) & set(cloth):
            order[0] = cloth[(i * 7 + k * 5) % len(cloth)]
        rod_y = d - 0.62
        for j, key in enumerate(order):
            u = (j - (qty - 1) * 0.5) * 0.495 + rng.uniform(-0.036, 0.036)
            if qty == 1:
                u += rng.uniform(-0.36, 0.36)
            yaw = rng.uniform(1.28, 1.54) if qty > 1 else rng.uniform(0.25, 1.32)
            self.put('05 晾晒和盆栽', tag + ' 挂衣', key, (x + u, rod_y, z + 2.347), yaw)
        if rng.random() < 0.14:
            pot = self.put('05 晾晒和盆栽', tag + ' 窗台盆栽', fm.PLANT, (x + 0.69, wy + 0.233, z + 0.8775), rng.uniform(-0.43, 0.43))
            pot.scale = (0.711, 0.711, 0.711)

    def south_room(self, door_x, z, j, k):
        """36 栋南外廊西庭院段（面向 34 栋中庭）入户门扇与近窗首段家具（与 33 栋南外廊同朝向）。"""
        rng = self.rng
        fm = self.furnish
        tag = f'南 {k + 1} 排 {j + 1} 跨'
        wy = 2.06
        angle = rng.choice((0.0, 0.0, 0.0, 0.004, 0.16, 0.36, 0.58))
        hinge = (door_x - 0.459, wy + 0.006, z)
        ob = self.put('01 门扇与执手', tag + ' 门扇', fm.DOOR, hinge, angle)
        ob['设计开启角'] = angle
        ob['铰链轴'] = 'Local Z'

        ref = self.put('02 窗内近段', tag + ' 窗内第一段', None, (door_x + 1.18, wy + 1.78, z + 0.001), -pi / 2)
        for title, part in (('上铺与钢架', fm.RACK), ('组合柜', fm.DESK), ('床单与枕被', rng.choice(fm.BED))):
            self.put('02 窗内近段', title, part, (0, 0, 0), parent=ref)
        self.put('02 窗内近段', '木椅', fm.CHAIR, (-0.404, -0.741, 0), rng.uniform(-0.1, 0.1), parent=ref)
        if rng.random() < 0.55:
            self.put('03 窗帘及床帘', '床帘或蚊帐', rng.choice(fm.CURTAINS), (0, 0, 0), parent=ref)

        active = (j * 3 + k) % 11 in (0, 5)
        px, py = door_x - 0.16, wy + 1.62
        group = '06 室内灯具与日用灯光'
        self.put(group, tag + ' 顶灯', fm.fixture(active), (px, py, z + 2.773))
        if active:
            lamp = bpy.data.lights.new('36 / ' + tag + ' 顶灯', 'AREA')
            lamp.color = (0.962, 0.932, 0.807)
            lamp.energy = 11.2
            lamp.shape = 'RECTANGLE'
            lamp.size = 0.156
            lamp.size_y = 0.92
            lo = self.put(group, tag + ' 室内照明', lamp, (px, py, z + 2.732))
            lo.visible_glossy = False

    def build(self):
        left = self.data.LEFT_MARGIN
        pitch = self.front.pitch
        north_bays = [left + (i + 0.5) * pitch for i in range(self.data.BAYS)]
        south_doors = [
            self.data.SOUTH_OPEN_START + 1.28 + j * self.data.SOUTH_OPEN_STEP
            for j in range(self.data.SOUTH_OPEN_COUNT)
        ]
        for k, z in enumerate(self.data.UPPER):
            for i, x in enumerate(north_bays):
                self.north_room(x, z, i, k)
            for j, dx in enumerate(south_doors):
                self.south_room(dx, z, j, k)
        self.root['site'] = self.sid
        self.root['source'] = '复用 R60/R74.4 泰九共享网格（零贴图），北立面开间取自 qln2007.jpg，2022 外机与晾晒按 qln247.jpg 与 nf5.jpg 推定。'
        self.root['door_count'] = (len(north_bays) + len(south_doors)) * len(self.data.UPPER)
        self.root['ac_count'] = len(north_bays) * len(self.data.UPPER)
        self.root['source_meshes'] = len(self.meshes)
        print('QLN36', self.sid, self.counts, flush=True)
        return self.root


def build(pack, sid='qilin-south-36'):
    if sid != 'qilin-south-36':
        raise ValueError(sid)
    finishes36(pack)
    paving36(pack)
    return Plan36(pack, sid).build()
