# SPDX-License-Identifier: GPL-3.0-only
"""启林南 32 栋近景精装与程序材质。直接复用 R60/R74.4 既有 40 个泰九共享网格，零新增贴图。"""
from importlib.util import module_from_spec, spec_from_file_location
from math import atan2, pi
import os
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


def finishes32(pack):
    """连续局部坐标的褐砖、蓝灰马赛克、陶土露台砖与旧地坪程序着色。"""
    brick_names = {
        '首层褐砖外贴层', '首层承重体', '首层窄窗窗裙', '首层窄窗上楣',
        '底层砖面柱', '西翼首层砖体', '连廊首层西砖墙', '核心筒首层砖墙',
    }
    mosaic = {
        '山墙翻边', '阳台实体分墙', '端部宽墙肢', '浅蓝灰墙身', '侧向山墙', '北段侧山墙', '东西山墙整面饰层',
        '阳台门头墙', '阳台下窗墙', '背墙侧肢', '阳台矮墙', '北段外廊墙', '北外廊东段素墙',
        '北廊端墙', '北蓝色栏板', '首层北廊柱', '西翼西侧白墙', '西翼内墙体', '西翼南向栏板',
        '西翼北槽白栏板', '露台女儿墙', '连廊东侧墙', '连廊接驳柱', '连廊接驳蓝裙墙',
        '核心筒主体', '核心筒西实墙', '核心筒方格墙裙', '核心筒方格墙楣', '核心筒方格横筋',
        '核心筒方格竖筋', '核心筒方格顶墙', '核心筒竖窗横梁', '核心筒竖窗顶墙', '核心筒女儿墙',
        '东连廊立柱', '东连廊首层柱', '东连廊蓝裙墙', '东连廊屋顶机房',
    }
    yaw32 = atan2(119.699 - 119.377, 983.040 - 911.698)
    for ob in pack.objects:
        label = ob.get('part', '')
        if ob.type != 'MESH' or not ob.data.materials:
            continue
        if label in brick_names or label in mosaic:
            brick = label in brick_names
            key = '启林南 32 / ' + ('褐砖 ' if brick else '蓝灰砖 ') + ob.get('swatch', '')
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
            turn.inputs['Angle'].default_value = -yaw32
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
                'Color1': (0.783, 0.753, 0.737, 1) if brick else (0.788, 0.833, 0.852, 1),
                'Color2': (0.988, 0.969, 0.951, 1) if brick else (0.937, 0.960, 0.980, 1),
                'Mortar': (0.378, 0.354, 0.334, 1) if brick else (0.609, 0.656, 0.694, 1),
                'Scale': 1.0,
                'Mortar Size': 0.0027 if brick else 0.00104,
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
                ((0.464, 0.439, 0.407, 1.0), (0.982, 0.974, 0.948, 1.0)),
            ):
                el.position = pos
                el.color = col
            wire(dirt.outputs[0], stains.inputs[0])
            age = node('MixRGB', -428, 826)
            age.blend_type = 'MULTIPLY'
            age.inputs[0].default_value = 0.383 if brick else 0.462
            wire(tile.outputs[0], age.inputs[1])
            wire(stains.outputs[0], age.inputs[2])
            mix = node('MixRGB', -212, 456)
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 0.825
            if bs.inputs['Base Color'].is_linked:
                wire(bs.inputs['Base Color'].links[0].from_socket, mix.inputs[1])
            else:
                mix.inputs[1].default_value = bs.inputs['Base Color'].default_value
            wire(age.outputs[0], mix.inputs[2])
            wire(mix.outputs[0], bs.inputs['Base Color'])
            bump = node('Bump', -449, -562)
            bump.invert = True
            bump.inputs['Distance'].default_value = 0.00117 if brick else 0.00059
            bump.inputs['Strength'].default_value = 0.43
            wire(tile.outputs['Fac'], bump.inputs['Height'])
            if bs.inputs['Normal'].is_linked:
                wire(bs.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
            wire(bump.outputs[0], bs.inputs['Normal'])


def paving32(pack):
    """顺坡散水与土缘、陶土露台砖的微表面斑驳与凹凸。"""
    labels = (
        '西墙散水', '西翼散水', '西翼南折返散水', '北廊散水', '西连廊接驳铺地',
        '西墙土缘', '西翼土缘', '西翼南土缘', '北廊土缘', '露台陶土砖',
    )
    for ob in pack.objects:
        label = ob.get('part', '')
        if label not in labels or ob.type != 'MESH' or not ob.data.materials:
            continue
        soil = '土' in label and '陶土' not in label
        name = '启林南 32 / ' + ('土缘 ' if soil else '地坪 ') + ob.get('swatch', '')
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
        weather.inputs['Scale'].default_value = 13.6 if soil else 3.63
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
        mix.inputs[0].default_value = 0.873 if soil else 0.56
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
    glass_parts = {'高侧玻璃', '推拉玻璃', '微开气窗', '背窗玻璃', '核心筒竖窗玻璃', '核心筒北窗玻璃'}
    for o in pack.objects:
        if o.get('part', '') not in glass_parts:
            continue
        if len(o.data.materials):
            o.data.materials[0] = mat
        else:
            o.data.materials.append(mat)


class Plan32:
    def __init__(self, pack, sid='qilin-south-32'):
        self.sid = sid
        self.code = '32'
        self.furnish = _load_mod('qilin_furnish_shared', 'furnish.py')
        self.data = _load_mod('qilin_dorm32_shell', 'dorm32.py')
        self.front = self.data.Local(None, self.data.B32)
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
            if ob.type == 'EMPTY' and ob.get('site') == sid and ob.get('parcel') == '1159609637'
        )
        self.root = bpy.data.collections.new('启林南 32 / 近景门窗与共享组件')
        pack.children.link(self.root)
        self.base = bpy.data.objects.new('启林南 32 / 立面局部基准', None)
        self.root.objects.link(self.base)
        self.base.parent = root
        self.base.location = (self.front.x - root.location.x, self.front.y - root.location.y, 0.0)
        self.base.rotation_euler.z = self.front.yaw
        self.base.empty_display_size = 0.19
        self.groups = {}
        self.rng = random.Random(652)
        self.counts = {}

    def put(self, group, label, mesh, xyz, yaw=0.0, parent=None):
        if group not in self.groups:
            c = bpy.data.collections.new('启林南 32 / ' + group)
            self.root.children.link(c)
            self.groups[group] = c
        if isinstance(mesh, str):
            mesh = self.meshes[mesh]
        o = bpy.data.objects.new('32 / ' + label, mesh)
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

    def south_room(self, x, z, i, k):
        rng = self.rng
        fm = self.furnish
        tag = f'南 {k + 1} 排 {i + 1} 跨'
        angle = rng.choice((0.0, 0.002, 0.068, 0.146, 0.36, 0.77, 1.15, 1.31))
        hinge = (x - 0.928, 1.722, z)
        ob = self.put('01 门扇与执手', tag + ' 门扇', fm.WINDOW, hinge, angle)
        ob['设计开启角'] = angle
        ob['铰链轴'] = 'Local Z'

        ref = self.put('02 窗内近段', tag + ' 窗内第一段', None, (x + 0.925, 3.609, z + 0.001), -pi / 2)
        for title, part in (('上铺与钢架', fm.RACK), ('组合柜', fm.DESK), ('床单与枕被', rng.choice(fm.BED))):
            self.put('02 窗内近段', title, part, (0, 0, 0), parent=ref)
        self.put('02 窗内近段', '木椅', fm.CHAIR, (-0.404, -0.741, 0), rng.uniform(-0.1, 0.1), parent=ref)
        if rng.random() < 0.58:
            self.put('03 窗帘及床帘', '床帘或蚊帐', rng.choice(fm.CURTAINS), (0, 0, 0), parent=ref)
        if rng.random() < 0.60:
            idx = rng.randrange(6)
            width = (0.211, 0.273, 0.458, 0.551, 0.827, 0.899)[idx]
            self.put('03 窗帘及床帘', tag + ' 窗后软帘', fm.veil(idx), (x + 0.935 - width * 0.5, 2.001, z + 0.817))

        active = (5 * i + 3 * k) % 13 in (0, 2, 6)
        px, py = x - 0.30, 3.424
        group = '06 室内灯具与日用灯光'
        self.put(group, tag + ' 顶灯', fm.fixture(active), (px, py, z + 2.773))
        if active:
            lamp = bpy.data.lights.new('32 / ' + tag + ' 顶灯', 'AREA')
            lamp.color = (0.962, 0.932, 0.807)
            lamp.energy = 12.2
            lamp.shape = 'RECTANGLE'
            lamp.size = 0.156
            lamp.size_y = 0.92
            lo = self.put(group, tag + ' 室内照明', lamp, (px, py, z + 2.732))
            lo.visible_glossy = False

        # 南侧阳台外机与晾晒、盆栽（航拍 247 号图与南方+近照同制式）。
        side = 1 if i % 2 == 0 else -1
        anchor = (x + 0.515 * side, -0.256, z + 0.556)
        if k < 3:
            model = fm.VARIANTS[1] if (i + 3 * k + 1) % 5 else fm.VARIANTS[(i + k) % 4]
        else:
            model = rng.choices(fm.VARIANTS, weights=(2, 4, 1, 1))[0]
        self.put('04 空调与托架', tag + ' 分体外机', model, anchor)
        self.put('04 空调与托架', tag + ' 包边进风孔', fm.array34(model == fm.VARIANTS[1]), anchor)

        qty = rng.choice([0, 0, 0, 1, 1, 1, 2, 2, 2, 3])
        order = rng.sample(fm.FABRICS, qty)
        cloth = [fm.DRY + '1', fm.DRY + '1.002', fm.DRY + '3', fm.DRY + '3.002', fm.DRY + '3.003', fm.DRY + '4', fm.DRY + '2.004']
        if qty > 1 and not set(order) & set(cloth):
            order[0] = cloth[(i * 9 + k * 5) % len(cloth)]
        for j, key in enumerate(order):
            u = (j - (qty - 1) * 0.5) * 0.495 + rng.uniform(-0.036, 0.036)
            if qty == 1:
                u += rng.uniform(-0.36, 0.36)
            yaw = rng.uniform(1.28, 1.54) if qty > 1 else rng.uniform(0.25, 1.32)
            self.put('05 晾晒和盆栽', tag + ' 挂衣', key, (x + u, 0.646, z + 2.347), yaw)
        if rng.random() < 0.16:
            pot = self.put('05 晾晒和盆栽', tag + ' 窗台盆栽', fm.PLANT, (x + 0.69, 1.495, z + 0.8775), rng.uniform(-0.43, 0.43))
            pot.scale = (0.711, 0.711, 0.711)

    def north_room(self, door_x, z, j, k):
        """32 栋北外廊西中段（面向 33 栋中庭）入户门扇与近窗首段家具。"""
        rng = self.rng
        fm = self.furnish
        tag = f'北 {k + 1} 排 {j + 1} 跨'
        wy = self.front.depth - 2.08
        # 门扇沿东侧铰链向南（楼内 -y）开启，朝向与 33 栋南外廊镜像对称（旋转 pi）。
        angle = rng.choice((0.0, 0.0, 0.0, 0.004, 0.18, 0.39, 0.64))
        hinge = (door_x + 0.459, wy - 0.006, z)
        ob = self.put('01 门扇与执手', tag + ' 门扇', fm.DOOR, hinge, pi + angle)
        ob['设计开启角'] = angle
        ob['铰链轴'] = 'Local Z'

        ref = self.put('02 窗内近段', tag + ' 窗内第一段', None, (door_x + 0.25, wy - 1.94, z + 0.001), pi / 2)
        for title, part in (('上铺与钢架', fm.RACK), ('组合柜', fm.DESK), ('床单与枕被', rng.choice(fm.BED))):
            self.put('02 窗内近段', title, part, (0, 0, 0), parent=ref)
        self.put('02 窗内近段', '木椅', fm.CHAIR, (-0.404, -0.741, 0), rng.uniform(-0.1, 0.1), parent=ref)
        if rng.random() < 0.55:
            self.put('03 窗帘及床帘', '床帘或蚊帐', rng.choice(fm.CURTAINS), (0, 0, 0), parent=ref)

        active = (j * 3 + k) % 9 in (0, 5)
        px, py = door_x - 0.15, wy - 1.63
        group = '06 室内灯具与日用灯光'
        self.put(group, tag + ' 顶灯', fm.fixture(active), (px, py, z + 2.773))
        if active:
            lamp = bpy.data.lights.new('32 / ' + tag + ' 顶灯', 'AREA')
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
        south_bays = [left + (i + 0.5) * pitch for i in range(self.data.BAYS)]
        north_doors = [5.45 + 1.25 + j * 3.50 for j in range(10)]
        for k, z in enumerate(self.data.UPPER):
            for i, x in enumerate(south_bays):
                self.south_room(x, z, i, k)
            for j, dx in enumerate(north_doors):
                self.north_room(dx, z, j, k)
        self.root['site'] = self.sid
        self.root['source'] = '复用 R60/R74.4 泰九共享网格（零贴图），摆位按 247 号航拍与南方+近照估算。'
        self.root['door_count'] = (len(south_bays) + len(north_doors)) * len(self.data.UPPER)
        self.root['ac_count'] = len(south_bays) * len(self.data.UPPER)
        self.root['source_meshes'] = len(self.meshes)
        print('QLN32', self.sid, self.counts, flush=True)
        return self.root


def build(pack, sid='qilin-south-32'):
    if sid != 'qilin-south-32':
        raise ValueError(sid)
    finishes32(pack)
    paving32(pack)
    return Plan32(pack, sid).build()
